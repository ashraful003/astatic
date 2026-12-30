// Fills one client's card (every tab) with realistic records, saved in MySQL through the same services the
// screens use: a real sale (invoice → package, membership, gift card, product), finalize + payments, package
// sessions, EMR visits with prescriptions and treatment plans, treatment sessions, files, tasks, calls, cases, claims.
// Everything is linked by the client's name, so it also shows in the module screens (Invoices, Packages, EMR…).
// Run: npx tsx src/db/seed-client.ts "Ashraful"
import dotenv from 'dotenv'; dotenv.config();
import { pool } from './pool';
import { createRecord, normalizePhone } from '../services/record.service';
import { find, findAll } from '../services/hooks.service';
import { createSale, runAction } from '../services/action.service';
import { clinicToday } from '../services/clock';
import type { Actor } from '../services/store';

const NAME = process.argv[2] || 'Ashraful';
const TODAY = clinicToday();
const day = (n: number) => new Date(Date.parse(TODAY + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const at = (n: number, h: number, m = 0) => `${day(n)}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

async function main() {
  const [[u]]: any = await pool.query('SELECT id,name,email,role,branch_id FROM users WHERE email=?', ['admin@revere.local']);
  const actor: Actor = { id: u.id, role: u.role || 'super_admin', branchId: u.branch_id, email: u.email, name: u.name };
  const pt = await find('patients', r => r.status !== 'archived' && String(r.payload.name) === NAME, actor);
  if (!pt) throw new Error(`Client "${NAME}" not found`);
  const p: any = pt.payload;
  const mine = (r: any) => [r.payload.patient, r.payload.customer, r.payload.relatedTo, r.payload.lead].includes(NAME);
  // each part is skipped when the client already has it, so the script can be run again safely
  const hasSale = (await findAll('customerpackages', mine, actor)).length > 0;
  const hasEmr = (await findAll('encounters', mine, actor)).length > 0;
  const hasMore = (await findAll('patientfiles', mine, actor)).length > 0;
  const docActor = async (name: string): Promise<Actor> => { const [[d]]: any = await pool.query('SELECT id,name,email,role,branch_id FROM users WHERE name=? AND role=?', [name, 'doctor']); if (!d) throw new Error(`No login for ${name}`); return { id: d.id, role: 'doctor', branchId: d.branch_id || actor.branchId, email: d.email, name: d.name }; };
  const doc = 'Dr. Mahbuba Sultana', doc2 = 'Dr. Nabila Khan';
  const made: Record<string, number> = {};
  const add = async (key: string, data: any, status?: string) => { const r = await createRecord(key, data, actor, { system: true, status }); made[key] = (made[key] || 0) + 1; return r; };

  if (!hasSale) {
  // 1) sale: package + membership + gift card + product + service, finalized and paid in two parts
  const sale = await createSale(actor, { customer: NAME, lines: [
    { kind: 'package', name: 'PRP Hair Therapy 3-Session Pack', quantity: 1 },
    { kind: 'membership', name: 'Gold Radiance' },
    { kind: 'giftcard', name: 'Spa Day Gift Card', quantity: 1 },
    { kind: 'product', name: 'Ceramide Moisturizer', quantity: 1 },
  ] });
  await runAction('invoices', sale.id, 'finalize', {}, actor);
  let inv: any = (await find('invoices', r => r.id === sale.id, actor))!;
  const total = Number(inv.payload.total);
  await runAction('invoices', sale.id, 'collect_payment', { amount: Math.round(total * 0.6), method: 'bkash', reference: 'BK7Q2X91' }, actor);
  await runAction('invoices', sale.id, 'collect_payment', { amount: total - Math.round(total * 0.6), method: 'cash' }, actor);
  made.invoices = (made.invoices || 0) + 1;
  // a second, smaller sale left part-paid, so Financials shows an open balance too
  const sale2 = await createSale(actor, { customer: NAME, lines: [{ kind: 'package', name: 'Scalp Dandruff Treatment 3-Session Pack', quantity: 1 }] });
  await runAction('invoices', sale2.id, 'finalize', {}, actor);
  inv = (await find('invoices', r => r.id === sale2.id, actor))!;
  await runAction('invoices', sale2.id, 'collect_payment', { amount: Math.round(Number(inv.payload.total) / 2), method: 'cash' }, actor);
  made.invoices++;

  // 2) package sessions: one PRP session done
  const prp0 = await find('customerpackages', r => r.payload.customer === NAME && /PRP Hair Therapy/.test(r.payload.package), actor);
  if (prp0) { await runAction('customerpackages', prp0.id, 'redeem', { note: 'Session 1 — scalp PRP, tolerated well' }, actor); made.packageSessions = 1; }

  }
  const prp = await find('customerpackages', r => r.payload.customer === NAME && /PRP Hair Therapy/.test(r.payload.package), actor);
  if (!hasEmr) {
  // 3) EMR: three visits, two finalized, with prescriptions and treatment plans
  const visits = [
    { n: -21, doc, symptoms: 'Hair fall for 3 months, thinning at the crown', observations: 'Diffuse thinning at vertex, pull test positive', diagnosis: 'Androgenetic alopecia (early)', assessment: 'Suitable for PRP therapy', plan: 'PRP Hair Therapy — 3 session(s)', status: 'finalized',
      rx: [['Minoxidil 5% Solution', '1 ml', 'Twice daily', '3 months', 'Apply on dry scalp, leave on 4 hours'], ['Biotin 10,000 mcg', '1 tablet', 'Once daily', '3 months', 'After breakfast']] },
    { n: -9, doc: doc2, symptoms: 'Itchy, flaky scalp', observations: 'White flakes, mild erythema', diagnosis: 'Seborrhoeic dermatitis', assessment: 'Treat dandruff before next PRP session', plan: 'Scalp Dandruff Treatment — 3 session(s)', status: 'finalized',
      rx: [['Ketoconazole 2% Shampoo', '', 'Twice a week', '1 month', 'Leave on 5 minutes, then rinse'], ['Anti-dandruff Shampoo', '', 'Alternate days', '1 month', '']] },
    { n: -1, doc, symptoms: 'Follow-up after first PRP session', observations: 'Less shedding, scalp healthy', diagnosis: 'Androgenetic alopecia — improving', assessment: 'Continue course', plan: 'Second PRP session in 4 weeks', status: 'draft', rx: [] as string[][] },
  ];
  for (const v of visits) {
    const da = await docActor(v.doc);
    const e = await createRecord('encounters', { patient: NAME, doctor: v.doc, visitDate: at(v.n, 12, 30), symptoms: v.symptoms, observations: v.observations, diagnosis: v.diagnosis, assessment: v.assessment, treatmentPlan: v.plan }, da, { system: true });
    made.encounters = (made.encounters || 0) + 1;
    await runAction('encounters', e.id, 'add_note', { note: 'Wash hair with mild shampoo; avoid hair colour for 2 weeks.' }, da);
    for (const r of v.rx) { await runAction('encounters', e.id, 'add_prescription', { medicine: r[0], dose: r[1], frequency: r[2], duration: r[3], instructions: r[4] }, da); made.prescriptions = (made.prescriptions || 0) + 1; }
    if (v.status === 'finalized') {
      await runAction('encounters', e.id, 'add_treatment_plan', { procedure: v.n < -15 ? 'PRP Hair Therapy' : 'Scalp Dandruff Treatment', sessions: 3, frequency: v.n < -15 ? 'Every 4 weeks' : 'Every 2 weeks', description: v.plan, instructions: 'No hair wash for 24 hours after the session', followUpDate: day(v.n < -15 ? 7 : 5) }, da);
      made.treatmentplans = (made.treatmentplans || 0) + 1;
      await runAction('encounters', e.id, 'finalize', {}, da);
    }
  }
  }

  // 4) treatment sessions
  for (const [n, h, proc, st] of [[-20, 15, 'PRP Hair Therapy', 'completed'], [8, 16, 'PRP Hair Therapy', 'scheduled'], [5, 11, 'Scalp Dandruff Treatment', 'scheduled']] as [number, number, string, string][])
    await add('treatmentsessions', { patient: NAME, procedure: proc, therapist: doc, sessionDate: at(n, h), packageRef: prp?.id || '', notes: st === 'completed' ? 'Session went well, no side effects' : '' }, st);

  if (!hasMore) {
  // 5) files, tasks, calls, cases, claims
  for (const [f, k, c] of [['ashraful_scalp_before.jpg', 'photo', 'Before'], ['ashraful_scalp_after_1.jpg', 'photo', 'After'], ['ashraful_blood_report.pdf', 'document', 'Lab report']])
    await add('patientfiles', { patient: NAME, fileName: f, kind: k, category: c, treatment: 'PRP Hair Therapy', sizeKb: k === 'photo' ? 1240 : 320, mimeType: k === 'photo' ? 'image/jpeg' : 'application/pdf', uploadedBy: 'admin@revere.local' }, 'active');
  for (const [t, ty, n, pr, st] of [['Remind about 2nd PRP session', 'Call', 7, 'high', 'pending'], ['Send aftercare instructions on WhatsApp', 'WhatsApp', -19, 'medium', 'completed'], ['Collect balance for dandruff package', 'Call', 2, 'medium', 'pending']] as [string, string, number, string, string][])
    await add('tasks', { title: t, type: ty, relatedType: 'Customer', relatedTo: NAME, assignee: 'Tania Sultana', dueDate: at(n, 11), priority: pr, ...(st === 'completed' ? { outcome: 'Done', completedAt: at(n, 12) } : {}) }, st);
  for (const [n, out, sum, st] of [[-23, 'Booked appointment', 'Asked about hair fall treatment, booked consultation', 'connected'], [-2, 'Call back later', 'Busy, asked to call in the evening', 'not_connected']] as [number, string, string, string][])
    await add('calllogs', { lead: NAME, phone: p.phone, agent: 'Nusrat Jahan', channel: 'Phone', outcome: out, tags: [], summary: sum, durationMin: st === 'connected' ? 4 : 0, calledAt: at(n, 18, 15) }, st);
  await add('cases', { title: 'Asked to split payment of dandruff package', patient: NAME, category: 'Billing', owner: 'Tania Sultana', priority: 'Normal', openedOn: day(-3), dueDate: day(4), summary: 'Client paid half and will pay the rest on the next visit.' }, 'waiting');
  const pay1 = await find('invoices', r => r.payload.invoiceNo === prp?.payload.invoiceNo, actor);
  await add('claims', { patient: NAME, insurer: 'Green Delta Insurance', policyNo: 'POL-55120', invoiceNo: pay1?.payload.invoiceNo || '', claimAmount: Number(pay1?.payload.total) || 0, approvedAmount: 0, paidAmount: 0, submittedOn: day(-2), reference: 'CLM-7411' }, 'submitted');

  }
  console.log(`Added for ${NAME} (${normalizePhone(p.phone)}):`, made);
}
main().then(() => pool.end()).catch(e => { console.error(e.message || e); pool.end(); process.exit(1); });
