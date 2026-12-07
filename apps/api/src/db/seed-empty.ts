// Fills the screens that have no data yet with 10 records each, saved in MySQL through the normal create path
// (validation, auto numbers like CS-/QT-, activity log). A module that already has live rows is left alone.
// Scheduled reports are added paused, so nothing is e-mailed. Run: npx tsx src/db/seed-empty.ts   (add --dry to only count)
import dotenv from 'dotenv'; dotenv.config();
import { pool } from './pool';
import { createRecord } from '../services/record.service';
import { findAll } from '../services/hooks.service';
import { create as createSchedule } from '../services/scheduled.service';
import { catalog } from '../services/reports';
import { clinicToday } from '../services/clock';
import type { Actor } from '../services/store';

const DRY = process.argv.includes('--dry');
const N = 10;
const TODAY = clinicToday();
const day = (n: number) => new Date(Date.parse(TODAY + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const at = (n: number, h: number, m = 0) => `${day(n)}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
const pick = <T,>(a: T[], i: number): T => a[i % a.length];

const EMPTY = ['carereferrals', 'cases', 'claims', 'datasets', 'labs', 'letters', 'onlinebookings', 'quotes', 'referralprograms', 'scheduledreports', 'scribenotes', 'videoconsults', 'vaccines'];

async function main() {
  const [[u]]: any = await pool.query('SELECT id,name,email,role,branch_id FROM users WHERE email=?', ['admin@revere.local']);
  if (!u) throw new Error('admin@revere.local not found');
  const actor: Actor = { id: u.id, role: u.role || 'super_admin', branchId: u.branch_id, email: u.email, name: u.name };

  const live: Record<string, number> = {};
  for (const k of EMPTY) live[k] = (await findAll(k, r => r.status !== 'archived', actor)).length;
  const todo = EMPTY.filter(k => live[k] === 0);
  console.log('Live rows now:', live);
  console.log('Will add 10 each to:', todo.join(', ') || '(nothing)');
  if (DRY || !todo.length) return;

  const patients = (await findAll('patients', r => r.status === 'active', actor)).map(r => r.payload as any).filter(p => p.name);
  const doctors = (await findAll('staff', r => r.status !== 'archived' && String(r.payload.role).toLowerCase() === 'doctor', actor)).map(r => String(r.payload.name));
  const staff = (await findAll('staff', r => r.status !== 'archived', actor)).map(r => String(r.payload.name));
  const services = (await findAll('services', r => r.status !== 'archived', actor)).map(r => r.payload as any);
  const invoices = (await findAll('invoices', r => !['cancelled', 'draft'].includes(r.status), actor)).map(r => r.payload as any);
  const P = (i: number) => pick(patients, i * 7 + 3);
  const D = (i: number) => pick(doctors, i);
  const S = (i: number) => pick(services, i * 3 + 1);
  const made: Record<string, number> = {};
  const add = async (key: string, data: any, status: string) => { await createRecord(key, data, actor, { system: true, status }); made[key] = (made[key] || 0) + 1; };

  for (let i = 0; i < N; i++) {
    const p = P(i), doc = D(i), svc = S(i);
    if (todo.includes('cases')) {
      const t = [['Billing query about package', 'Billing'], ['Redness after laser session', 'Clinical'], ['Request for refund of unused sessions', 'Billing'], ['Complaint about waiting time', 'Complaint'], ['Insurance documents needed', 'Insurance'], ['Allergic reaction follow-up', 'Clinical'], ['Change of treating doctor', 'Admin'], ['Wrong amount on receipt', 'Billing'], ['Results not as expected', 'Complaint'], ['Medical certificate for office', 'Admin']][i];
      await add('cases', { title: t[0], patient: p.name, category: t[1], owner: pick(staff, i + 2), priority: pick(['Normal', 'High', 'Low', 'Urgent'], i), openedOn: day(-i * 2), dueDate: day(5 - i), summary: `${t[0]} raised by ${p.name}.`, resolution: i % 4 === 3 ? 'Explained to the client and closed.' : '' }, pick(['open', 'in_progress', 'waiting', 'closed'], i));
    }
    if (todo.includes('labs')) {
      const t = [['Full blood count', 'Normal', 'All values in range'], ['Thyroid profile (TSH, T3, T4)', 'Abnormal', 'TSH slightly raised'], ['Serum ferritin', 'Abnormal', 'Low ferritin, 11 ng/mL'], ['Vitamin D (25-OH)', 'Abnormal', 'Deficient, 14 ng/mL'], ['Fasting blood sugar', 'Normal', '5.2 mmol/L'], ['Hormone panel (DHEA-S, testosterone)', 'Normal', 'Within range'], ['Liver function test', 'Normal', 'Normal enzymes'], ['Skin patch test', 'Normal', 'No reaction at 48 h'], ['Vitamin B12', 'Normal', '410 pg/mL'], ['HbA1c', 'Critical', '9.8% — refer to physician']][i];
      const st = pick(['ordered', 'sample_taken', 'resulted', 'reviewed', 'resulted'], i);
      const done = st === 'resulted' || st === 'reviewed';
      await add('labs', { patient: p.name, test: t[0], lab: pick(['Popular Diagnostic', 'Ibn Sina Diagnostic', 'Labaid Diagnostic', 'City Lab'], i), orderedBy: doc, orderDate: day(-i - 1), sampleTaken: st === 'ordered' ? '' : day(-i), resultDate: done ? day(-i + 1 > 0 ? 0 : -i + 1) : '', result: done ? t[2] : '', flag: done ? t[1] : '', notes: '' }, st);
    }
    if (todo.includes('letters')) {
      const t = [['Referral letter', 'Referral to dermatology consultant'], ['Fit note', 'Fit note — rest after procedure'], ['Results', 'Your blood test results'], ['Treatment summary', 'Treatment summary — hair restoration'], ['Appointment', 'Appointment confirmation'], ['General', 'Thank you for visiting Revere'], ['Treatment summary', 'Laser course completed'], ['Results', 'Patch test result'], ['Fit note', 'Fit note — 2 days rest'], ['Referral letter', 'Referral to endocrinologist']][i];
      const st = pick(['sent', 'draft', 'sent', 'sent', 'sent'], i);
      await add('letters', { subject: t[1], patient: p.name, letterType: t[0], recipient: i % 3 === 0 ? 'Dr. Rezaul Karim, Square Hospital' : p.name, recipientEmail: p.email || '', author: doc, body: `Dear ${i % 3 === 0 ? 'Doctor' : p.name},\n\n${t[1]} for ${p.name}${svc?.name ? `, who is under treatment for ${svc.name}` : ''}.\n\nKind regards,\n${doc}\nRevere Aesthetic & Wellness Clinic` }, st);
    }
    if (todo.includes('vaccines')) {
      const t = [['Hepatitis B', '1st dose'], ['Hepatitis B', '2nd dose'], ['HPV (Gardasil 9)', '1st dose'], ['Influenza 2026', 'Booster'], ['Tetanus toxoid', 'Booster'], ['HPV (Gardasil 9)', '2nd dose'], ['Typhoid conjugate', '1st dose'], ['Hepatitis B', '3rd dose'], ['COVID-19', 'Booster'], ['Influenza 2026', 'Booster']][i];
      const st = pick(['given', 'scheduled', 'given', 'missed', 'scheduled'], i);
      await add('vaccines', { patient: p.name, vaccine: t[0], dose: t[1], batchNo: `B${2600 + i * 13}`, site: pick(['Left arm', 'Right arm'], i), scheduledFor: day(st === 'scheduled' ? i + 2 : -i - 3), givenOn: st === 'given' ? day(-i - 3) : '', givenBy: st === 'given' ? doc : '', nextDue: t[1] === 'Booster' ? '' : day(30 + i * 5), notes: '' }, st);
    }
    if (todo.includes('carereferrals')) {
      const t = [['Outgoing', 'Square Hospital — Endocrinology', 'Endocrinology', 'Hormonal acne, check PCOS'], ['Incoming', 'Dr. Farida Yasmin (GP)', 'General practice', 'Melasma not improving on creams'], ['Outgoing', 'Evercare Hospital — Dermatology', 'Dermatology', 'Suspicious mole, needs biopsy'], ['Incoming', 'United Hospital', 'Plastic surgery', 'Scar revision after surgery'], ['Outgoing', 'Labaid Specialized — Trichology', 'Trichology', 'Severe hair loss, rule out alopecia areata'], ['Incoming', 'Dr. Kamrul Hasan (GP)', 'General practice', 'Acne scarring treatment'], ['Outgoing', 'BIRDEM — Diabetology', 'Diabetology', 'High HbA1c before procedure'], ['Incoming', 'Ibn Sina Hospital', 'Dermatology', 'Laser hair removal for PCOS'], ['Outgoing', 'Apollo Imperial — Allergy clinic', 'Allergy', 'Reaction after filler'], ['Incoming', 'Dr. Shirin Akter (Gynae)', 'Gynaecology', 'Post-pregnancy pigmentation']][i];
      await add('carereferrals', { patient: p.name, direction: t[0], fromTo: t[1], specialty: t[2], reason: t[3], urgency: pick(['Routine', 'Soon', 'Urgent'], i), referralDate: day(-i * 3), notes: '' }, pick(['new', 'accepted', 'completed', 'declined', 'accepted'], i));
    }
    if (todo.includes('videoconsults')) {
      const st = pick(['scheduled', 'completed', 'scheduled', 'missed', 'completed'], i);
      const dt = st === 'scheduled' ? at(i % 5 + 1, 11 + (i % 6), i % 2 ? 30 : 0) : at(-i - 1, 12 + (i % 6));
      await add('videoconsults', { patient: p.name, doctor: doc, scheduledAt: dt, duration: pick([15, 20, 30], i), meetingLink: `https://meet.revere.local/vc-${1000 + i}`, notes: pick(['Follow-up after laser session', 'Review of skin progress photos', 'Discuss lab results', 'Pre-procedure consultation'], i) }, st);
    }
    if (todo.includes('scribenotes')) {
      const c = [['Hair fall for 3 months', 'Diffuse thinning at crown', 'Telogen effluvium', 'PRP x4 sessions, biotin, review in 6 weeks'], ['Dark patches on cheeks', 'Bilateral malar pigmentation', 'Melasma', 'Sunscreen SPF 50, tranexamic acid cream, chemical peel'], ['Active acne', 'Comedones and papules on T-zone', 'Acne vulgaris grade 2', 'Salicylic peel, adapalene gel'], ['Fine lines around eyes', 'Dynamic crow’s feet', 'Photo-ageing', 'Botox 12 units, review in 2 weeks'], ['Unwanted facial hair', 'Coarse hair upper lip and chin', 'Hirsutism', 'Diode laser 6 sessions, check hormones']][i % 5];
      await add('scribenotes', { patient: p.name, doctor: doc, visitDate: day(-i), transcript: `Patient says: ${c[0].toLowerCase()}. Doctor examined and discussed options.`, subjective: c[0], objective: c[1], assessment: c[2], plan: c[3] }, pick(['draft', 'reviewed', 'signed'], i));
    }
    if (todo.includes('onlinebookings')) {
      await add('onlinebookings', { name: p.name, phone: p.phone, email: p.email || '', service: svc?.name || 'Consultation', preferredDate: day(i % 7 + 1), preferredTime: `${String(10 + (i % 9)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`, doctor: i % 3 ? doc : '', source: pick(['Website', 'Facebook', 'Instagram', 'Google', 'WhatsApp'], i), message: pick(['Please call before confirming.', 'First visit.', 'Evening slot preferred.', '', 'Coming with my sister.'], i) }, pick(['requested', 'confirmed', 'requested', 'declined', 'confirmed'], i));
    }
    if (todo.includes('quotes')) {
      const a = svc, b = S(i + 5);
      const qa = 1 + (i % 3), pa = Number(a?.price) || 3000, pb = Number(b?.price) || 2500;
      const amount = qa * pa + pb, disc = i % 2 ? Math.round(amount * 0.1 / 100) * 100 : 0;
      await add('quotes', { customer: p.name, items: `${qa} × ${a?.name || 'Consultation'} @ ${pa}\n1 × ${b?.name || 'Follow-up'} @ ${pb}`, amount, discount: disc, validUntil: day(14 - i), preparedBy: pick(staff, i + 1), notes: disc ? '10% package discount included.' : '' }, pick(['draft', 'sent', 'accepted', 'declined', 'sent'], i));
    }
    if (todo.includes('claims')) {
      const inv = pick(invoices, i * 5 + 2);
      const amt = Number(inv?.total) || 5000;
      const st = pick(['draft', 'submitted', 'approved', 'paid', 'rejected'], i);
      const appr = ['approved', 'paid'].includes(st) ? Math.round(amt * 0.8) : 0;
      await add('claims', { patient: inv?.customer || p.name, insurer: pick(['Green Delta Insurance', 'MetLife Bangladesh', 'Pragati Life', 'Guardian Life', 'Delta Life'], i), policyNo: `POL-${48210 + i * 37}`, invoiceNo: inv?.invoiceNo || '', claimAmount: amt, approvedAmount: appr, paidAmount: st === 'paid' ? appr : 0, submittedOn: st === 'draft' ? '' : day(-i * 2), reference: st === 'draft' ? '' : `CLM-${7300 + i}`, notes: st === 'rejected' ? 'Cosmetic treatment not covered.' : '' }, st);
    }
    if (todo.includes('referralprograms')) {
      const t = [['Refer a friend — ৳500 each', 'first_purchase', 500, 500, 'credit'], ['Bring a friend for a facial', 'first_booking', 300, 300, 'discount'], ['Family referral', 'client_created', 200, 200, 'credit'], ['Hair care buddy offer', 'first_purchase', 1000, 500, 'credit'], ['Bride & bridesmaid referral', 'first_booking', 1500, 1000, 'discount'], ['Laser buddy programme', 'first_purchase', 800, 800, 'credit'], ['Corporate team referral', 'client_created', 500, 300, 'gift'], ['Student referral', 'first_booking', 200, 300, 'discount'], ['Winter glow referral', 'first_purchase', 600, 600, 'credit'], ['VIP member referral', 'first_purchase', 2000, 1000, 'gift']][i];
      await add('referralprograms', { name: t[0], goal: t[1], referrerReward: t[2], friendReward: t[3], rewardType: t[4], message: `Share Revere with a friend — you get ৳${t[2]} and they get ৳${t[3]}.`, channel: pick(['Link', 'WhatsApp', 'Email', 'SMS'], i), shareLink: `https://revere.local/r/${String(t[0]).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}` }, pick(['active', 'draft', 'active', 'paused', 'active'], i));
    }
    if (todo.includes('datasets')) {
      const t = [['Facebook leads', 'Leads', 'source', 'is', 'Facebook'], ['Female clients', 'Clients', 'gender', 'is', 'Female'], ['Clients with allergies', 'Clients', 'allergies', 'is not empty', ''], ['Unpaid invoices', 'Invoices', 'status', 'is', 'unpaid'], ['Big invoices', 'Invoices', 'total', 'greater than', '20000'], ['Cash payments', 'Payments', 'method', 'is', 'cash'], ['No-show appointments', 'Appointments', 'status', 'is', 'no_show'], ['Hair services', 'Services', 'category', 'contains', 'Hair'], ['Low price products', 'Products', 'price', 'less than', '1000'], ['Doctors', 'Team', 'role', 'is', 'doctor']][i];
      await add('datasets', { name: t[0], object: t[1], field: t[2], operator: t[3], value: t[4], description: `${t[1]} where ${t[2]} ${t[3]} ${t[4]}`.trim(), createdBy: actor.email }, 'active');
    }
  }

  if (todo.includes('scheduledreports')) {
    const reps = (await catalog(actor.role)).flatMap((c: any) => c.reports).slice(0, 40);
    for (let i = 0; i < N && reps.length; i++) {
      const rep = reps[(i * 3) % reps.length];
      const row = await createSchedule({ report: rep.key, frequency: pick(['Daily', 'Weekly', 'Monthly'], i), sendTime: pick(['08:00', '09:30', '18:00', '21:00'], i), recipients: [pick(['manager@revere.local', 'owner@revere.local', 'accounts@revere.local'], i)] }, actor);
      const id = (row as any).id;
      const [[r]]: any = await pool.query('SELECT payload FROM resource_records WHERE id=?', [id]);
      const p = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
      await pool.query('UPDATE resource_records SET status=?,payload=? WHERE id=?', ['paused', JSON.stringify({ ...p, status: 'paused' }), id]);
      made.scheduledreports = (made.scheduledreports || 0) + 1;
    }
  }
  console.log('Added:', made);
}
main().then(() => pool.end()).catch(e => { console.error(e.message || e); pool.end(); process.exit(1); });
