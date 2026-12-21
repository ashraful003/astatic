// Demo data for the days around today, so that no screen, tab or filter of the CRM is empty and each demo login
// (admin, the doctor Dr. Tareq Hasan, the call-centre agent Nusrat Jahan) sees its own work. About 12 records per
// screen, spread over today, tomorrow and the day after; what can only lie in the past (payments, expenses,
// attendance, stock movements) is dated today.
// Every record goes through the app's own create path and actions: validation, numbers like INV-/RCPT-, the
// activity log and the usual follow-ups and notifications inside the app.
// Nothing is sent out of the clinic: no e-mail, SMS or WhatsApp; new stock items have no supplier, so no reorder
// e-mail; no price change is scheduled; no connection is marked connected; new automations are paused.
// The ids of every record added are written to storage/demo-data/, so the demo data can be taken out again.
// Run from apps/api:  npx tsx src/db/seed-days.ts [--dry] [--only=section,section] [--force]
import dotenv from 'dotenv'; dotenv.config();
import fs from 'fs';
import path from 'path';
import { randomBytes } from 'crypto';
import { pool } from './pool';
import { createRecord } from '../services/record.service';
import { ensurePatient, findAll, patchRow } from '../services/hooks.service';
import { createSale, runAction, voidInvoicePayment } from '../services/action.service';
import { syncVip, vipRule } from '../services/vip.service';
import { audit } from '../services/audit.service';
import { clinicNow, clinicToday } from '../services/clock';
import type { Actor, Row } from '../services/store';

const DRY = process.argv.includes('--dry');
const FORCE = process.argv.includes('--force');
const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const TODAY = clinicToday();
const day = (n: number) => new Date(Date.parse(TODAY + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const at = (n: number, h: number, m = 0) => `${day(n)}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
const pick = <T,>(a: T[], i: number): T => a[((i % a.length) + a.length) % a.length];
const code = (p: string) => `${p}${randomBytes(4).toString('hex').toUpperCase()}`;
const OUT_DIR = path.resolve(process.cwd(), 'storage', 'demo-data');
// a run of named sections keeps its own record, so the day's main record is never overwritten
const OUT_FILE = path.join(OUT_DIR, `seed-days-${TODAY}${ONLY.length ? '-' + ONLY.join('+') : ''}.json`);

let A: Actor, DOC: Actor, AG: Actor;
const made: Record<string, number> = {};
const failed: string[] = [];
// records changed in place (not created), so the run's record can name them too
const changed: string[] = [];
const count = (k: string) => { made[k] = (made[k] || 0) + 1; };

// one record through the normal create path; a failure is noted and the run goes on
async function mk(key: string, data: Record<string, any>, status?: string, who?: Actor): Promise<Row | null> {
  if (DRY) { count(key); return null; }
  try { const r = await createRecord(key, data, who || A, { system: true, status }); count(key); return r; }
  catch (e: any) { failed.push(`${key} "${data.name || data.title || data.customer || data.patient || data.staff || ''}": ${e.message || e}`); return null; }
}
async function act(key: string, row: Row | null, action: string, input: Record<string, any> = {}, who?: Actor): Promise<any> {
  if (DRY || !row) return null;
  try { return await runAction(key, row.id, action, input, who || A); }
  catch (e: any) { failed.push(`${key}.${action} on ${row.payload.name || row.payload.invoiceNo || row.payload.title || row.id}: ${e.message || e}`); return null; }
}
async function pageAct(key: string, action: string, input: Record<string, any>, who?: Actor): Promise<any> {
  if (DRY) return null;
  try { return await runAction(key, null, action, input, who || A); }
  catch (e: any) { failed.push(`${key}.${action}: ${e.message || e}`); return null; }
}
async function fresh(key: string, id: string): Promise<Row | null> { return (await findAll(key, r => r.id === id, A))[0] || null; }
// a state the app reaches only over time (for example "cancelled before it was used"), set on a record made above
async function setStatus(row: Row | null, status: string, patch: Record<string, any>, note: [string, string?]) {
  if (DRY || !row) return;
  try { const r = await fresh(row.module_key, row.id); if (r) await patchRow(r, patch, A, note, status); }
  catch (e: any) { failed.push(`${row.module_key} → ${status}: ${e.message || e}`); }
}

type Person = { name: string; patientCode: string; phone: string; email: string; age: number; doctor: string; gender: string };
const ageOf = (dob: any) => { const d = String(dob || ''); if (!/^\d{4}-\d{2}-\d{2}/.test(d)) return 30; return Math.max(1, Number(TODAY.slice(0, 4)) - Number(d.slice(0, 4))); };
// clients with a proper name; the few test clients made by hand while building the app are left out
const SKIP = new Set(['ashraful alam']);
const realName = (n: any) => /^[A-Z][a-z]+( [A-Z][a-z.]+)+$/.test(String(n || '').trim()) && !SKIP.has(String(n).trim().toLowerCase());
// a lab test, the result it came back with, and the flag that result gets
const LABRES: Record<string, [string, string]> = {
  'Full blood count': ['Haemoglobin 12.8 g/dL; white cells and platelets within normal limits', 'Normal'],
  'Thyroid profile (TSH, T3, T4)': ['TSH 5.8 mIU/L (slightly high); T3 and T4 normal', 'Abnormal'],
  'Serum ferritin': ['Ferritin 11 ng/mL (low)', 'Abnormal'],
  'Vitamin D (25-OH)': ['Vitamin D 14 ng/mL (deficient)', 'Abnormal'],
  'Fasting blood sugar': ['5.2 mmol/L (normal)', 'Normal'],
  'Lipid profile': ['Total cholesterol 182 mg/dL, LDL 108 mg/dL (normal)', 'Normal'],
  'Liver function test': ['ALT 32 U/L, AST 28 U/L (normal)', 'Normal'],
  'Hormone panel (FSH, LH, testosterone)': ['Testosterone 0.9 ng/mL (high for a woman); LH:FSH 2.6', 'Abnormal'],
  'Skin scraping for fungus': ['KOH mount: no fungal elements seen', 'Normal'],
  'Patch test': ['Positive to nickel sulphate (++)', 'Abnormal'],
  'HbA1c': ['HbA1c 10.6% (very high — diabetes not controlled)', 'Critical'],
  'Serum zinc': ['Zinc 58 µg/dL (low)', 'Abnormal'],
};
// what the doctor prescribes for a diagnosis, and the course of treatment that goes with it, so prescriptions and treatment plans follow the visit
const RXFOR: Record<string, [string, string, string, string, string]> = {
  'Acne vulgaris, moderate': ['Clindamycin 1% gel', 'Thin layer', 'Twice daily', '8 weeks', 'On the spots after washing; oil-free sunscreen in the day'],
  'Melasma': ['Hydroquinone 4% cream', 'Pea-sized amount', 'At night', '8 weeks', 'Strict sunscreen in the day; stop if the skin burns'],
  'Telogen effluvium': ['Minoxidil 5% solution', '1 ml', 'Twice daily', '6 months', 'On a dry scalp; shedding may rise in the first weeks'],
  'Dehydration and low vitamin D': ['Vitamin D3 40,000 IU', '1 capsule', 'Once weekly', '8 weeks', 'With a fatty meal'],
  'Localized adiposity': ['Arnica gel', 'Thin layer', 'Twice daily', '7 days', 'On any bruising after the session'],
  'Contact dermatitis (perfume)': ['Hydrocortisone 1% cream', 'Thin layer', 'Twice daily', '7 days', 'Not on the face for more than 7 days'],
  'Early photoageing': ['Tretinoin 0.025% cream', 'Pea-sized amount', 'At night', '12 weeks', 'May peel at first; daily sunscreen'],
  'Seborrhoea with enlarged pores': ['Niacinamide 10% serum', '3 drops', 'Morning', '8 weeks', 'Before sunscreen'],
};
const PROC_FOR: Record<string, string> = { 'Acne vulgaris, moderate': 'Acne Treatment', 'Melasma': 'Chemical Peel', 'Telogen effluvium': 'PRP Hair Therapy', 'Dehydration and low vitamin D': 'Wellness IV Drip',
  'Localized adiposity': 'Body Contouring', 'Early photoageing': 'Dermal Filler', 'Seborrhoea with enlarged pores': 'Hydrafacial' };
const DX_FOR: Record<string, string> = { ...Object.fromEntries(Object.entries(PROC_FOR).map(([d, p]) => [p, d])), 'Microneedling': 'Atrophic acne scars', 'Laser Hair Removal': 'Hirsutism (unwanted facial hair)',
  'Botox Consultation': 'Dynamic forehead and frown lines', 'Skin Consultation': 'Dry, sensitive skin' };
const baseDx = (d: any) => String(d || '').replace(/ \(provisional\)$/, '');

async function main() {
  const user = async (email: string): Promise<Actor> => {
    const [[u]]: any = await pool.query('SELECT id,name,email,role,branch_id FROM users WHERE email=?', [email]);
    if (!u) throw new Error(`${email} not found`);
    return { id: u.id, role: u.role, branchId: u.branch_id, email: u.email, name: u.name };
  };
  A = await user('admin@revere.local');
  DOC = await user('dr.tareq.hasan@revere.local');
  AG = await user('nusrat.jahan@revere.local');
  if (!DRY && fs.existsSync(OUT_FILE) && !FORCE) throw new Error(`Demo data for ${TODAY} was already added (${OUT_FILE}). Use --force to add it again.`);
  const [[{ startedAt }]]: any = await pool.query('SELECT NOW() startedAt');

  const run = (s: string) => !ONLY.length || ONLY.includes(s);
  const staff = await findAll('staff', r => r.status === 'active', A);
  const doctors = staff.filter(r => r.payload.role === 'doctor').map(r => String(r.payload.name));
  const others = doctors.filter(d => d !== DOC.name);
  const agents = staff.filter(r => r.payload.role === 'call_center_agent').map(r => String(r.payload.name));
  const services = (await findAll('services', r => r.status === 'active', A)).map(r => r.payload as any);
  const svc = (n: string) => services.find(s => s.name === n) || services[0];
  const SV = (i: number) => pick(services, i).name as string;
  const packages = [...new Map((await findAll('packages', r => r.status === 'published', A)).map(r => [r.payload.name, r.payload as any])).values()];
  const people = async (): Promise<Person[]> => (await findAll('patients', r => r.status === 'active' && realName(r.payload.name), A))
    .map(r => ({ name: r.payload.name, patientCode: String(r.payload.patientCode || ''), phone: String(r.payload.phone || ''), email: String(r.payload.email || ''), age: Number(r.payload.age) || ageOf(r.payload.dateOfBirth), doctor: String(r.payload.assignedDoctor || ''), gender: String(r.payload.gender || '') }));
  console.log(`${DRY ? 'DRY RUN — nothing is saved. ' : ''}Today is ${TODAY}; adding for ${day(0)}, ${day(1)} and ${day(2)}.`);
  console.log(`Doctor login: ${DOC.name}; call-centre login: ${AG.name}; ${doctors.length} doctors, ${agents.length} agents, ${services.length} services.`);

  // ── New clients: 12 active (half of them Dr. Tareq's), 10 inactive. Each gets a customer record from the app.
  const NEW_ACTIVE: [string, string, string][] = [['Nadia Rahman', 'Female', DOC.name!], ['Sabbir Hossain', 'Male', DOC.name!], ['Farzana Haque', 'Female', 'Dr. Mahbuba Sultana'], ['Rakibul Islam', 'Male', 'Dr. Anik Rahman'],
    ['Tasnia Ahmed', 'Female', DOC.name!], ['Mahfuz Rahman', 'Male', 'Dr. Nabila Khan'], ['Shamima Nasrin', 'Female', 'Dr. Samira Chowdhury'], ['Arifa Sultana', 'Female', DOC.name!],
    ['Jubayer Hasan', 'Male', 'Dr. Anik Rahman'], ['Moumita Saha', 'Female', 'Dr. Mahbuba Sultana'], ['Fahim Chowdhury', 'Male', DOC.name!], ['Rokeya Begum', 'Female', DOC.name!]];
  const NEW_INACTIVE: [string, string, string][] = [['Sharmin Akhter', 'Female', 'Dr. Nabila Khan'], ['Monir Hossain', 'Male', 'Dr. Anik Rahman'], ['Popy Akter', 'Female', 'Dr. Samira Chowdhury'], ['Habibur Rahman', 'Male', 'Dr. Mahbuba Sultana'],
    ['Sanjida Islam', 'Female', DOC.name!], ['Towhid Ahmed', 'Male', 'Dr. Nabila Khan'], ['Nasrin Sultana', 'Female', 'Dr. Samira Chowdhury'], ['Abdul Kader', 'Male', 'Dr. Anik Rahman'], ['Rina Das', 'Female', 'Dr. Mahbuba Sultana'], ['Kawsar Ahmed', 'Male', DOC.name!]];
  const AREAS = ['Dhanmondi, Dhaka', 'Gulshan 2, Dhaka', 'Banani, Dhaka', 'Mirpur 10, Dhaka', 'Uttara Sector 7, Dhaka', 'Mohammadpur, Dhaka', 'Bashundhara R/A, Dhaka', 'Badda, Dhaka'];
  const phone = (i: number) => `01${pick(['7', '8', '9', '5', '6', '3'], i)}${String(52100000 + i * 7919).slice(-8)}`;
  if (run('patients')) {
    const existing = new Set((await findAll('patients', () => true, A)).map(r => String(r.payload.name).toLowerCase()));
    const all = [...NEW_ACTIVE.map(x => [...x, 'active'] as const), ...NEW_INACTIVE.map(x => [...x, 'inactive'] as const)];
    for (const [i, [name, gender, doctor, status]] of all.entries()) {
      if (existing.has(name.toLowerCase())) continue;
      const svcName = SV(i * 5 + 2);
      await mk('patients', {
        name, gender, phone: phone(i), email: `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`, dateOfBirth: `${1972 + (i * 7) % 30}-${String(1 + i % 12).padStart(2, '0')}-${String(3 + (i * 5) % 25).padStart(2, '0')}`,
        address: pick(AREAS, i), leadSource: pick(['Facebook', 'Instagram', 'Website', 'WhatsApp', 'Phone Call', 'Walk-in', 'Messenger'], i), interestedService: [svcName], assignedDoctor: doctor,
        bloodGroup: pick(['A+', 'B+', 'O+', 'AB+', 'O-', 'B-'], i), allergies: pick(['Penicillin', 'None known', 'Latex', 'Sulfa drugs', 'None known', 'Lidocaine'], i),
        alerts: pick(['', 'Keloid tendency', '', 'Diabetic — check sugar before procedures', '', 'Pregnant — no retinoids or lasers'], i),
        medicalHistory: pick(['Mild asthma', 'No major illness', 'Hypothyroidism on levothyroxine', 'PCOS', 'No major illness', 'Hypertension, controlled'], i),
        emergencyContact: `${pick(['Husband', 'Wife', 'Mother', 'Brother', 'Sister', 'Father'], i)}, ${phone(i + 40)}`,
        // six of the new clients are made VIP by an admin (the app's own "Added by an admin" rule); others become VIP by spending
        ...(status === 'active' && i >= 6 ? { vipManual: true } : {}),
      }, status);
    }
    // the same admin VIP mark on the customer record the app made for each of them
    for (const [name] of NEW_ACTIVE.slice(6)) {
      const c = (await findAll('customers', r => r.payload.name === name && r.status === 'active', A))[0];
      if (c && !DRY) await patchRow(c, { vipManual: true }, A, ['Marked VIP', 'Added by an admin']);
    }
  }
  const ppl = DRY ? [] : await people();
  const byDoc = (d: string) => ppl.filter(p => p.doctor === d);
  const mine = byDoc(DOC.name!).length ? byDoc(DOC.name!) : ppl;
  const P = (i: number) => pick(ppl.length ? ppl : [{ name: 'Demo Client', patientCode: '', phone: '01700000000', email: '', age: 30, doctor: '', gender: '' } as Person], i);
  const PM = (i: number) => pick(mine.length ? mine : [P(i)], i);
  // a package bought about 11 months ago that runs out on day d with `left` sessions unused: 'active' (still running),
  // 'expired' (ran out, the unused sessions written off) or 'locked' (ran out, sessions kept until an admin extends it, as the app's own nightly check leaves them)
  const oldPackage = async (i: number, d: number, left: number, kind: string) => {
    const pk = pick(packages, i + 3), b = P(i + 10), n = Number(pk?.sessions) || 6, off = kind === 'expired';
    const cp = await mk('customerpackages', { customer: b.name, package: pk?.name || 'Hydrafacial 3-Session Pack', purchased: n, redeemed: Math.max(0, n - left), adjustments: 0, expired: off ? left : 0, refunded: 0, available: off ? 0 : left,
      purchaseDate: day(d - 330), expiryDate: day(d), invoiceNo: '', awaitingPayment: false, expiryNotified: d <= 7 }, kind === 'active' ? 'active' : 'expired');
    if (cp && off) await mk('packageledger', { customerPackage: cp.id, customer: b.name, entryType: 'expire', sessions: -left, balanceAfter: 0, reference: `Expired on ${day(d)}`, actor: 'system', entryDate: at(d + 1, 0, 5) }, 'posted');
  };
  // who a campaign reached (clients with an e-mail address, or with a phone number for SMS and WhatsApp) and its delivery records:
  // most delivered, one failed and one still with the provider. These are records only; nothing is sent.
  const reach = (channel: string, i: number) => {
    const ok = ppl.filter(p => channel === 'Email' ? /@/.test(p.email) : p.phone.replace(/\D/g, '').length >= 10);
    return [...new Set(Array.from({ length: Math.min(12, ok.length) }, (_, k) => pick(ok, i * 3 + k)).map(p => channel === 'Email' ? p.email : p.phone))];
  };
  const logSends = async (subject: string, channel: string, to: string[]) => {
    for (const [k, recipient] of to.entries()) {
      const st = k === 3 ? 'failed' : k === 7 ? 'queued' : 'delivered';
      await mk('deliverylog', { channel, recipient, subject, providerId: st === 'failed' ? '' : `DEMO-${randomBytes(5).toString('hex').toUpperCase()}`,
        error: st === 'failed' ? (channel === 'Email' ? 'Mailbox full' : channel === 'SMS' ? 'Phone switched off for 48 hours' : 'This number is not on WhatsApp') : st === 'queued' ? 'Waiting for the provider to confirm delivery' : '',
        sentAt: at(0, 9, k) }, st);
    }
  };
  // lab orders the doctor marks as sample taken and then resulted, with the result that belongs to the test
  const resultLabs = async (rows: Row[]) => {
    for (const r of rows) {
      const [result, flag] = LABRES[r.payload.test] || [String(r.payload.result || 'Within normal limits'), String(r.payload.flag || 'Normal')];
      await act('labs', r, 'sample', {}, DOC);
      await act('labs', r, 'result', { result, flag, resultDate: day(0) }, DOC);
    }
  };

  // ── Customers that were merged into another record, and old customers that were archived
  if (run('customers')) {
    const MERGED: [string, string][] = [['Tahmina Akhter', 'Tahmina Akter'], ['Farhana Rahaman', 'Farhana Rahman'], ['Ayesha Siddiqa', 'Ayesha Siddika'], ['Imran Hosain', 'Imran Hossain'], ['Sumaiya Khanom', 'Sumaiya Khan'],
      ['Rumana Parveen', 'Rumana Parvin'], ['Kamal Uddin Ahmed', 'Kamal Uddin'], ['Lamia Chowdhuri', 'Lamia Chowdhury'], ['Mitu Rani Das', 'Mitu Rani'], ['Nafisa Kareem', 'Nafisa Karim']];
    for (const [i, [name, into]] of MERGED.entries())
      await mk('customers', { name, phone: phone(i + 100), email: '', source: pick(['Facebook', 'Website', 'WhatsApp', 'Instagram', 'Walk-in'], i), tags: ['duplicate'], vip: false, lifetimeValue: 0, marketingConsent: false, branchVisits: 0, mergedInto: into, notes: `Duplicate profile, merged into "${into}" on ${TODAY}.` }, 'merged');
    const ARCHIVED = ['Masud Rana', 'Shapla Khatun', 'Delwar Hossain', 'Afroza Begum', 'Rashed Khan', 'Mousumi Akter', 'Tanjila Islam', 'Zahid Hasan', 'Parvin Akter', 'Rubel Mia'];
    for (const [i, name] of ARCHIVED.entries())
      await mk('customers', { name, phone: phone(i + 120), email: '', source: pick(['Facebook', 'Referral', 'Walk-in', 'Google Ads', 'Instagram'], i), tags: ['former client'], vip: false, lifetimeValue: 4500 + i * 1500, marketingConsent: i % 2 === 0, branchVisits: 1 + i % 3, notes: pick(['Moved abroad', 'Asked not to be contacted', 'No visit for over two years', 'Moved to Chattogram'], i) }, 'archived');
  }

  // ── Leads: 10 of Nusrat Jahan's own, 3 for the other agents, 4 new ones still waiting to be handed out
  const LEADS: [string, string, string][] = [['Sharmin Nahar', 'assigned', AG.name!], ['Rafsan Kabir', 'contacted', AG.name!], ['Tanzila Haque', 'interested', AG.name!], ['Mostafa Kamal', 'follow_up', AG.name!],
    ['Ishrat Jahan', 'consultation_completed', AG.name!], ['Nayeem Islam', 'offered', AG.name!], ['Fariha Tasnim', 'not_interested', AG.name!], ['Saiful Islam', 'no_response', AG.name!], ['Mehnaz Rahman', 'cancelled', AG.name!], ['Asif Iqbal', 'follow_up', AG.name!],
    ['Sabrina Yasmin', 'consultation_completed', 'Farzana Akter'], ['Rezwan Ahmed', 'offered', 'Sumaiya Rahman'], ['Lubna Akter', 'no_response', 'Tania Sultana'],
    ['Shuvo Das', 'new', ''], ['Priya Saha', 'new', ''], ['Mahi Chowdhury', 'new', ''], ['Tamim Hasan', 'new', '']];
  const leadRows: Row[] = [];
  if (run('leads')) {
    const OPEN = ['assigned', 'contacted', 'interested', 'follow_up', 'consultation_completed', 'offered', 'no_response', 'new'];
    for (const [i, [name, stage, owner]] of LEADS.entries()) {
      const s = SV(i * 3 + 1), pk = packages.find(p => String(p.name).startsWith(s)) || pick(packages, i);
      const row = await mk('leads', {
        name, phone: phone(i + 200), email: i % 3 === 0 ? `${name.toLowerCase().replace(/ /g, '.')}@example.com` : '', gender: /a$|Nahar|Jahan|Tasnim|Yasmin|Priya|Lubna/.test(name) ? 'Female' : 'Male',
        source: pick(['Facebook', 'Instagram', 'Website', 'WhatsApp', 'Phone Call', 'Google Ads', 'Messenger', 'Walk-in', 'Google Maps'], i), campaign: i % 4 === 0 ? 'Winter Glow Offer' : '',
        interestedService: [s], priority: pick(['high', 'medium', 'low'], i), score: 40 + (i * 13) % 55, owner: owner || undefined,
        nextFollowUp: OPEN.includes(stage) ? at(i % 3, 10 + (i * 2) % 8, i % 2 ? 30 : 0) : '', lastContactedAt: ['new', 'assigned'].includes(stage) ? '' : at(0, 9 + i % 3, 15),
        offeredPackage: stage === 'offered' ? pk?.name || '' : '', estimatedValue: Number(pk?.price) || Number(svc(s).price) || 5000, consent: i % 2 === 0,
        lostReason: stage === 'not_interested' ? 'Not interested' : '',
        notes: pick(['Asked about price and available slots', 'Wants a female doctor', 'Prefers evening appointments', 'Saw our Facebook post about the winter offer', 'Referred by a friend', 'Will discuss with family first'], i),
      }, stage === 'new' ? 'assigned' : stage, owner === AG.name ? AG : A);
      if (row) leadRows.push(row);
      if (row && stage === 'new') await setStatus(row, 'new', { owner: '', assignedAt: '', originalOwner: '', assignmentHistory: [] }, ['Back in the queue', 'Waiting to be handed to an agent']);
    }
    // calls Nusrat made this morning (they show in the call log and on her dashboard)
    const OUT: [string, string, number][] = [['Connected - Needs time', 'follow_up', 1], ['No answer', '', 1], ['Connected - Interested', 'interested', 2], ['Busy', '', 0], ['Switched off', '', 2], ['Connected - Needs time', 'follow_up', 0]];
    const hers = leadRows.filter(r => r.payload.owner === AG.name && ['assigned', 'contacted', 'interested', 'follow_up'].includes(r.status));
    for (const [i, row] of hers.entries()) {
      const [outcome, nextStage, d] = pick(OUT, i);
      await act('leads', row, 'log_call', { outcome, channel: i % 3 === 2 ? 'WhatsApp' : 'Phone', summary: pick(['Discussed the package price; will confirm after salary', 'Asked for photos of results', 'Wants a slot after 5 pm', 'Call dropped, try again'], i), durationMin: 2 + i % 6, nextStage: nextStage || undefined, nextFollowUp: at(d, 11 + i % 6, 0) }, AG);
    }
  }

  // ── Saved lead views for the people who work the leads list
  if (run('leadviews') && !DRY) {
    const START = { tab: 'all', q: '', group: 'all', stage: '', owner: '', source: '', range: 'all', from: '', to: '', priority: '', service: '', campaign: '', follow: '', sort: 'created_at', dir: 'desc' };
    const [users]: any = await pool.query("SELECT id,name,role,preferences FROM users WHERE status='active' AND role IN ('super_admin','clinic_admin','branch_manager','marketing_manager','call_center_agent')");
    for (const u of users) {
      const prefs = typeof u.preferences === 'string' ? JSON.parse(u.preferences || '{}') : (u.preferences || {});
      if (Array.isArray(prefs.leadViews) && prefs.leadViews.length) continue;
      const own = u.role === 'call_center_agent' ? { owner: u.name } : {};
      const leadViews = [
        { name: 'Follow-ups due today', state: { ...START, ...own, follow: 'today' } },
        { name: 'Overdue follow-ups', state: { ...START, ...own, follow: 'overdue' } },
        { name: 'Facebook leads', state: { ...START, ...own, source: 'Facebook' } },
        { name: 'High priority', state: { ...START, ...own, priority: 'high', sort: 'score' } },
        { name: 'Offered, not yet converted', state: { ...START, ...own, stage: 'offered' } },
      ];
      await pool.query('UPDATE users SET preferences=? WHERE id=?', [JSON.stringify({ ...prefs, leadViews }), u.id]);
      made.leadViews = (made.leadViews || 0) + leadViews.length;
    }
  }

  // ── Follow-ups and tasks: Nusrat's own, the admin's own ("mine"), and the other agents'; today, tomorrow, the day after and next week
  if (run('tasks')) {
    const T: [string, string, string, number, number, string][] = [
      [AG.name!, 'Call', 'Call back about Hydrafacial price', 0, 11, 'pending'], [AG.name!, 'WhatsApp', 'Send before/after photos on WhatsApp', 0, 15, 'pending'], [AG.name!, 'First Lead Call', 'First call to new Facebook lead', 0, 10, 'completed'],
      [AG.name!, 'Recall', 'Recall: 6-month check after laser course', 1, 12, 'pending'], [AG.name!, 'Call', 'Confirm tomorrow\'s appointment', 1, 17, 'unreachable'], [AG.name!, 'Email', 'Email the package brochure', 2, 11, 'pending'],
      [AG.name!, 'Meeting', 'Weekly call-centre huddle', 2, 9, 'pending'], [AG.name!, 'Call', 'Unhappy client asked for a manager', 0, 16, 'escalated'], [AG.name!, 'Recall', 'Recall: acne review after 4 weeks', 4, 12, 'pending'],
      [A.name!, 'Meeting', 'Monthly review with doctors', 0, 17, 'pending'], [A.name!, 'Visit', 'Visit Banani branch for the stock count', 1, 11, 'pending'], [A.name!, 'Other', 'Approve December marketing budget', 2, 14, 'pending'],
      [A.name!, 'Recall', 'Recall VIP clients for the winter offer', 3, 12, 'pending'], [A.name!, 'Email', 'Reply to the insurance company about claims', 0, 10, 'completed'],
      ['Farzana Akter', 'Call', 'Call new Instagram leads', 0, 13, 'pending'], ['Sumaiya Rahman', 'WhatsApp', 'Share offer with interested leads', 1, 15, 'pending'], ['Tania Sultana', 'Meeting', 'Training on the new lead form', 2, 10, 'escalated'], ['Tania Sultana', 'Recall', 'Recall clients due for a booster', 5, 11, 'pending'],
    ];
    for (const [i, [assignee, type, title, d, h, st]] of T.entries()) {
      const lead = pick(LEADS, i)[0], person = P(i + 3).name;
      await mk('tasks', {
        title, type, assignee, dueDate: at(d, h, i % 2 ? 30 : 0), priority: pick(['high', 'medium', 'low'], i), relatedType: type === 'Meeting' || type === 'Other' ? 'Campaign' : i % 2 ? 'Customer' : 'Lead',
        relatedTo: type === 'Meeting' || type === 'Other' ? 'Winter Glow Offer' : i % 2 ? person : lead,
        outcome: st === 'completed' ? 'Spoke with the client, booked a visit' : st === 'unreachable' ? 'Phone switched off three times' : '', completedAt: st === 'completed' ? at(0, Math.min(h + 1, 12), 5) : '',
        nextAction: st === 'escalated' ? 'Manager to call back today' : '',
      }, st, assignee === AG.name ? AG : A);
    }
  }

  // ── Appointments: Dr. Tareq's own list (today, tomorrow, the day after) and the other doctors'
  const apptRows: Row[] = [];
  if (run('appointments')) {
    type Ap = [string, number, number, number, string, string, string];
    const AP: Ap[] = [
      [DOC.name!, 0, 9, 30, 'Chemical Peel', 'completed', 'Phone'], [DOC.name!, 0, 10, 30, 'Acne Treatment', 'follow_up', 'Website'], [DOC.name!, 0, 11, 30, 'Body Contouring', 'in_progress', 'Facebook'],
      [DOC.name!, 0, 12, 15, 'Skin Consultation', 'checked_in', 'Walk-in'], [DOC.name!, 0, 15, 0, 'Wellness IV Drip', 'confirmed', 'WhatsApp'], [DOC.name!, 0, 16, 30, 'Dermal Filler', 'pending', 'CRM'],
      [DOC.name!, 1, 10, 0, 'Acne Treatment', 'confirmed', 'Instagram'], [DOC.name!, 1, 11, 30, 'Chemical Peel', 'pending', 'CRM'], [DOC.name!, 1, 14, 0, 'Body Contouring', 'rescheduled', 'Phone'],
      [DOC.name!, 1, 16, 0, 'Wellness IV Drip', 'pending', 'Website'], [DOC.name!, 1, 17, 0, 'Dermal Filler', 'confirmed', 'CRM'],
      [DOC.name!, 2, 10, 0, 'Skin Consultation', 'pending', 'Facebook'], [DOC.name!, 2, 11, 0, 'Body Contouring', 'confirmed', 'WhatsApp'], [DOC.name!, 2, 15, 0, 'Acne Treatment', 'pending', 'CRM'], [DOC.name!, 2, 16, 30, 'Wellness IV Drip', 'confirmed', 'Instagram'],
      ['Dr. Samira Chowdhury', 0, 10, 0, 'Laser Hair Removal', 'completed', 'Phone'], ['Dr. Anik Rahman', 0, 11, 0, 'Hydrafacial', 'no_show', 'Facebook'], ['Dr. Nabila Khan', 0, 12, 0, 'PRP Hair Therapy', 'checked_in', 'Walk-in'],
      ['Dr. Mahbuba Sultana', 0, 14, 0, 'Microneedling', 'confirmed', 'CRM'], ['Dr. Samira Chowdhury', 0, 16, 0, 'Botox Consultation', 'pending', 'Website'],
      ['Dr. Anik Rahman', 1, 10, 30, 'Dermal Filler', 'confirmed', 'Instagram'], ['Dr. Nabila Khan', 1, 12, 0, 'Hydrafacial', 'pending', 'WhatsApp'], ['Dr. Mahbuba Sultana', 1, 15, 0, 'Chemical Peel', 'rescheduled', 'Phone'], ['Dr. Samira Chowdhury', 1, 16, 30, 'Laser Hair Removal', 'confirmed', 'CRM'],
      ['Dr. Anik Rahman', 2, 11, 30, 'PRP Hair Therapy', 'pending', 'Website'], ['Dr. Nabila Khan', 2, 14, 30, 'Microneedling', 'confirmed', 'Facebook'], ['Dr. Mahbuba Sultana', 2, 16, 0, 'Botox Consultation', 'pending', 'CRM'], ['Dr. Samira Chowdhury', 2, 17, 0, 'Laser Hair Removal', 'cancelled', 'Phone'],
      ['Dr. Anik Rahman', 0, 17, 30, 'Wellness IV Drip', 'cancelled', 'WhatsApp'], ['Dr. Nabila Khan', 1, 17, 30, 'Skin Consultation', 'follow_up', 'Walk-in'],
    ];
    const used = new Set<string>();
    for (const [i, [doctor, d, h, m, service, st, source]] of AP.entries()) {
      const pool_ = doctor === DOC.name ? [...mine, ...ppl] : [...byDoc(doctor), ...ppl];
      let row: Row | null = null;
      for (let k = 0; k < pool_.length && !row; k++) {
        const p = pool_[(i * 5 + k) % pool_.length];
        const key = `${doctor}|${d}|${p.name}`;
        if (used.has(key)) continue;
        used.add(key);
        const before = failed.length;
        row = await mk('appointments', {
          customer: p.name, patient: p.name, patientId: p.patientCode, phone: p.phone || phone(i + 300), age: p.age || 30, email: p.email, doctor, service, dateTime: at(d, h, m), source,
          room: pick(['Room 1', 'Room 2', 'Room 3', 'Consultation room', 'Procedure room'], i), override: true,
          notes: pick(['First visit', 'Follow-up from last session', 'Asked for a female assistant', 'Bring previous prescription', 'Package session'], i),
          cancelReason: st === 'cancelled' ? pick(['Client is travelling', 'Feeling unwell'], i) : '',
          rescheduleHistory: st === 'rescheduled' ? [{ from: at(0, h, m), to: at(d, h, m), reason: 'Client asked for a later day', by: A.email, at: new Date().toISOString() }] : undefined,
        }, st);
        if (row || DRY) break;
        // the same client may see a doctor only once a day: try the next client; any other problem stops this booking
        if (failed.length > before && /once a day|already has an appointment/i.test(failed[failed.length - 1])) { failed.pop(); continue; }
        break;
      }
      if (row) apptRows.push(row);
    }
  }

  // ── Doctors' time off, holidays and blocked time this week (kept off today, tomorrow and the day after so bookings stay open)
  if (run('schedules')) {
    const S: [string, string, number, number, string, string, string][] = [
      ...doctors.map(d => [d, 'holiday', 4, 4, '00:00', '23:59', 'Victory Day — clinic closed'] as [string, string, number, number, string, string, string]),
      ['Dr. Samira Chowdhury', 'leave', 5, 6, '00:00', '23:59', 'Family wedding'], ['Dr. Mahbuba Sultana', 'leave', 3, 3, '00:00', '23:59', 'Personal leave'], ['Dr. Anik Rahman', 'leave', 8, 10, '00:00', '23:59', 'Conference in Kolkata'],
      [DOC.name!, 'leave', 12, 14, '00:00', '23:59', 'Annual leave'], ['Dr. Nabila Khan', 'leave', 5, 5, '00:00', '23:59', 'Sick leave'],
      [DOC.name!, 'blocked', 3, 3, '13:00', '14:00', 'Training: new body contouring device'], ['Dr. Nabila Khan', 'blocked', 3, 3, '15:00', '16:00', 'Staff meeting'], ['Dr. Anik Rahman', 'blocked', 5, 5, '12:00', '13:00', 'Supplier demo'],
    ];
    for (const [doctor, type, f, t, s, e, reason] of S)
      await mk('schedules', { doctor, type, startTime: s, endTime: e, branch: 'Revere Main Branch', dateFrom: day(f), dateTo: day(t), reason, slotMinutes: 30 }, 'active');
    // every doctor works today, tomorrow and the day after, 10:00–19:00 (the same hours the booking check uses when none are set)
    for (const d of doctors) for (const n of [0, 1, 2])
      await mk('schedules', { doctor: d, type: 'available', startTime: '10:00', endTime: '19:00', branch: 'Revere Main Branch', dateFrom: day(n), dateTo: day(n), reason: '', slotMinutes: 30 }, 'active');
  }

  // ── Staff at the other branches (two each), working today and tomorrow there; they show under each Location
  if (run('branchstaff')) {
    const BR = ['Revere Banani Branch', 'Revere Mirpur Branch', 'Revere Uttara Branch', 'Revere Dhanmondi Branch', 'Revere Chattogram Branch', 'Revere Sylhet Branch', 'Revere Rajshahi Branch', 'Revere Khulna Branch'];
    const NAMES: [string, string][] = [['Shathi Akter', 'Female'], ['Rasel Mahmud', 'Male'], ['Jesmin Nahar', 'Female'], ['Kamrul Islam', 'Male'], ['Sultana Razia', 'Female'], ['Biplob Das', 'Male'], ['Nazma Begum', 'Female'], ['Rony Barua', 'Male'],
      ['Sumi Chakma', 'Female'], ['Anwar Hossain', 'Male'], ['Laila Arjumand', 'Female'], ['Mizanur Rahman', 'Male'], ['Ruma Khatun', 'Female'], ['Sohel Rana', 'Male'], ['Tahsina Ferdous', 'Female'], ['Babul Mia', 'Male']];
    const have = new Set((await findAll('staff', () => true, A)).map(r => String(r.payload.name).toLowerCase()));
    for (const [b, branch] of BR.entries()) for (const k of [0, 1]) {
      const [name, gender] = NAMES[b * 2 + k];
      if (have.has(name.toLowerCase())) continue;
      const role = k === 0 ? 'receptionist' : pick(['therapist', 'nurse'], b);
      await mk('staff', { name, gender, role, designation: role === 'receptionist' ? 'Front desk executive' : role === 'nurse' ? 'Staff nurse' : 'Skin therapist', branch, phone: phone(600 + b * 2 + k), email: `${name.toLowerCase().replace(/ /g, '.')}@example.com`, joinDate: day(-(90 + b * 40 + k * 15)), experienceYears: 2 + (b + k) % 6, languages: 'Bangla, English' }, 'active');
      for (const n of k === 0 ? [0, 1] : [0, 2])
        await mk('schedules', { doctor: name, type: 'available', startTime: '09:00', endTime: '17:00', branch, dateFrom: day(n), dateTo: day(n), reason: '', slotMinutes: 30 }, 'active');
    }
  }

  // ── Visit notes (encounters), prescriptions and treatment plans: Dr. Tareq's own patients, and some for the other doctors
  const NOTES: [string, string, string, string, string][] = [
    ['Acne on cheeks and jaw for 6 months', 'Inflammatory papules and pustules, mild scarring', 'Acne vulgaris, moderate', 'Topical retinoid with antibiotic gel; review in 6 weeks', 'Avoid picking; oil-free sunscreen'],
    ['Dark patches on both cheeks', 'Symmetrical brown macules on malar area', 'Melasma', 'Hydroquinone 4% at night for 8 weeks; strict sun protection', 'Stop scented cosmetics'],
    ['Hair fall for 3 months', 'Diffuse thinning at the crown, pull test positive', 'Telogen effluvium', 'PRP x4 sessions, biotin, check ferritin and thyroid', 'Gentle shampoo, no tight hairstyles'],
    ['Tired, low energy, dull skin', 'Dry skin, normal vitals', 'Dehydration and low vitamin D', 'Wellness IV drip and vitamin D 40,000 IU weekly for 8 weeks', 'Drink 2.5 litres of water a day'],
    ['Wants fat reduction on the abdomen', 'Pinchable fat on lower abdomen, BMI 26', 'Localized adiposity', 'Body contouring x6 sessions, 2 weeks apart', 'Light diet and walking'],
    ['Itchy red rash on the neck', 'Erythematous scaly plaque', 'Contact dermatitis (perfume)', 'Mild steroid cream for 7 days, antihistamine at night', 'Avoid perfume on the neck'],
    ['Fine lines around the eyes', 'Dynamic wrinkles, good skin quality', 'Early photoageing', 'Retinol at night, consider filler consultation', 'Daily SPF 50'],
    ['Open pores and oily skin', 'Enlarged pores on T-zone', 'Seborrhoea with enlarged pores', 'Chemical peel monthly x3, niacinamide serum', 'Use gel cleanser'],
  ];
  // a visit's diagnosis without "(provisional)"; a visit only just started has none yet, so its symptoms say which it will be
  const dxOf = (e: Row | null | undefined) => !e ? '' : baseDx(e.payload.diagnosis) || (NOTES.find(n => n[0] === e.payload.symptoms)?.[2] ?? '');
  const encRows: Row[] = [];
  if (run('clinical')) {
    const plan: [string, number, string][] = [[DOC.name!, 0, 'draft'], [DOC.name!, 1, 'draft'], [DOC.name!, 2, 'draft'], [DOC.name!, 3, 'draft'], [DOC.name!, 4, 'finalized'], [DOC.name!, 5, 'finalized'], [DOC.name!, 6, 'finalized'], [DOC.name!, 7, 'finalized'],
      [DOC.name!, 8, 'amended'], [DOC.name!, 9, 'amended'], [DOC.name!, 10, 'amended'],
      ['Dr. Samira Chowdhury', 11, 'finalized'], ['Dr. Nabila Khan', 12, 'draft'], ['Dr. Mahbuba Sultana', 13, 'amended'], ['Dr. Anik Rahman', 14, 'finalized'], ['Dr. Nabila Khan', 15, 'draft']];
    for (const [doctor, i, st] of plan) {
      const p = doctor === DOC.name ? PM(i) : (byDoc(doctor)[i % Math.max(1, byDoc(doctor).length)] || P(i));
      const [sym, obs, dx, tp, notes] = pick(NOTES, i);
      const ap = apptRows.find(a => a.payload.customer === p.name && a.payload.doctor === doctor);
      // drafts carry a provisional diagnosis, except two that were only just started
      const row = await mk('encounters', { patient: p.name, doctor, appointment: ap?.id || '', visitDate: at(0, 9 + i % 9, (i * 10) % 60), symptoms: sym, observations: i % 3 === 2 && st === 'draft' ? '' : obs, diagnosis: st === 'draft' && (i === 0 || i === 12) ? '' : st === 'draft' ? `${dx} (provisional)` : dx, assessment: st === 'draft' ? '' : `${dx}. Explained the plan and expected results.`, treatmentPlan: st === 'draft' ? '' : tp, notes }, undefined, doctor === DOC.name ? DOC : A);
      if (!row) continue;
      encRows.push(row);
      if (st !== 'draft') await act('encounters', row, 'finalize', {}, doctor === DOC.name ? DOC : A);
      if (st === 'amended') await act('encounters', row, 'amend', { reason: 'Lab result received', amendment: pick(['Ferritin 11 ng/mL — iron added to the plan', 'Thyroid normal — no change to plan', 'Vitamin D 14 ng/mL — dose confirmed'], i) }, doctor === DOC.name ? DOC : A);
    }
    // prescriptions written by Dr. Tareq today: 6 still to hand over, 3 dispensed, 3 cancelled
    const RX: [string, string, string, string, string][] = [['Tretinoin 0.025% cream', 'Pea-sized amount', 'At night', '8 weeks', 'Start every other night'], ['Clindamycin 1% gel', 'Thin layer', 'Twice daily', '6 weeks', 'On acne spots only'],
      ['Doxycycline 100 mg', '1 capsule', 'Once daily after food', '6 weeks', 'Avoid sun, do not lie down for 30 min'], ['Hydroquinone 4% cream', 'Thin layer', 'At night', '8 weeks', 'Only on dark patches'],
      ['Sunscreen SPF 50+', 'Generous layer', 'Every 3 hours outdoors', 'Ongoing', 'Reapply after sweating'], ['Minoxidil 5% solution', '1 ml', 'Twice daily', '6 months', 'On dry scalp'],
      ['Biotin 10,000 mcg', '1 tablet', 'Once daily', '3 months', 'After breakfast'], ['Cetirizine 10 mg', '1 tablet', 'At night', '7 days', 'May cause drowsiness'],
      ['Hydrocortisone 1% cream', 'Thin layer', 'Twice daily', '7 days', 'Not on the face for more than 7 days'], ['Vitamin D3 40,000 IU', '1 capsule', 'Once weekly', '8 weeks', 'With a fatty meal'],
      ['Azelaic acid 15% gel', 'Thin layer', 'Twice daily', '12 weeks', 'May tingle at first'], ['Niacinamide 10% serum', '3 drops', 'Morning', '8 weeks', 'Before sunscreen']];
    const tareqEnc = encRows.filter(r => r.payload.doctor === DOC.name);
    for (const [i, rx] of RX.entries()) {
      const e = pick(tareqEnc.length ? tareqEnc : [null as any], i);
      // the medicine that goes with the visit's diagnosis
      const [medicine, dose, frequency, duration, instructions] = RXFOR[dxOf(e)] || rx;
      const row = await mk('prescriptions', { patient: e?.payload.patient || PM(i).name, doctor: DOC.name, medicine, dose, frequency, duration, instructions, encounter: e?.id || '' }, undefined, DOC);
      if (i >= 6 && i < 9) await act('prescriptions', row, 'dispense', {});
      if (i >= 9) await act('prescriptions', row, 'cancel', {}, DOC);
    }
    // treatment plans with a follow-up today, tomorrow or the day after
    const TP: [string, string, number, number, string][] = [['Acne Treatment', 'planned', 6, 0, DOC.name!], ['Chemical Peel', 'in_progress', 6, 2, DOC.name!], ['Body Contouring', 'in_progress', 6, 3, DOC.name!], ['Wellness IV Drip', 'completed', 3, 3, DOC.name!],
      ['Skin Consultation', 'cancelled', 1, 0, DOC.name!], ['Acne Treatment', 'completed', 6, 6, DOC.name!], ['PRP Hair Therapy', 'planned', 4, 0, 'Dr. Nabila Khan'], ['Laser Hair Removal', 'in_progress', 8, 5, 'Dr. Samira Chowdhury'],
      ['Hydrafacial', 'completed', 3, 3, 'Dr. Anik Rahman'], ['Microneedling', 'cancelled', 4, 1, 'Dr. Mahbuba Sultana'], ['Dermal Filler', 'planned', 2, 0, 'Dr. Anik Rahman'], ['Chemical Peel', 'in_progress', 3, 1, 'Dr. Mahbuba Sultana']];
    for (const [i, [proc, st, sessions, done, doctor]] of TP.entries()) {
      const p = doctor === DOC.name ? PM(i + 2) : P(i + 5);
      // a plan made at today's visit follows that visit's diagnosis; any other plan gets the diagnosis that goes with its procedure
      const e = encRows.find(r => r.payload.patient === p.name), fromVisit = st === 'planned' && !!PROC_FOR[dxOf(e)], procedure = fromVisit ? PROC_FOR[dxOf(e)] : proc;
      await mk('treatmentplans', { patient: p.name, procedure, doctor, diagnosis: fromVisit ? e!.payload.diagnosis || dxOf(e) : DX_FOR[procedure] || pick(NOTES, i)[2], description: `${procedure} course`, sessions, frequency: pick(['Every 2 weeks', 'Monthly', 'Weekly'], i), completedSessions: done,
        followUpDate: st === 'completed' || st === 'cancelled' ? '' : day(i % 3), instructions: pick(['No sun exposure 48 hours after each session', 'Stop retinoids 5 days before', 'Come with clean skin, no makeup'], i), encounter: fromVisit ? e!.id : '',
        notes: st === 'cancelled' ? 'Client chose to stop after the first session' : '' }, st);
    }
    // treatment sessions today, tomorrow and the day after
    const TS: [number, number, string][] = [[0, 9, 'completed'], [0, 11, 'completed'], [0, 12, 'in_progress'], [0, 16, 'cancelled'], [1, 10, 'scheduled'], [1, 12, 'pending'], [1, 15, 'scheduled'], [1, 17, 'cancelled'], [2, 10, 'pending'], [2, 12, 'scheduled'], [2, 14, 'scheduled'], [2, 16, 'pending']];
    for (const [i, [d, h, st]] of TS.entries()) {
      const doctor = i % 2 === 0 ? DOC.name! : pick(others, i);
      const p = doctor === DOC.name ? PM(i + 1) : P(i + 7);
      await mk('treatmentsessions', { patient: p.name, procedure: pick(['Chemical Peel', 'Body Contouring', 'Laser Hair Removal', 'PRP Hair Therapy', 'Hydrafacial', 'Wellness IV Drip'], i), therapist: doctor, sessionDate: at(d, h, 0), packageRef: '', notes: st === 'cancelled' ? 'Client rescheduled by phone' : pick(['Session 2 of 6', 'Session 3 of 6', 'First session', 'Last session'], i) }, st);
    }
    // consents: signed today, waiting for a signature, and withdrawn
    const CT: [string, string, string][] = [['treatment', 'granted', 'Laser treatment consent'], ['photo', 'granted', 'Clinical photography consent'], ['data', 'granted', 'Data protection consent'], ['procedure', 'pending', 'Dermal filler procedure consent'],
      ['treatment', 'granted', 'Chemical peel consent'], ['photo', 'revoked', 'Clinical photography consent'], ['procedure', 'granted', 'Body contouring consent'], ['data', 'pending', 'Marketing messages consent'],
      ['treatment', 'granted', 'PRP therapy consent'], ['photo', 'granted', 'Clinical photography consent'], ['procedure', 'pending', 'Microneedling consent'], ['data', 'revoked', 'Marketing messages consent']];
    for (const [i, [type, st, form]] of CT.entries()) {
      const p = i % 2 === 0 ? PM(i) : P(i + 4);
      await mk('consents', { patient: p.name, patientId: p.patientCode, type, form, details: `${form}, explained in Bangla and English.`, signedBy: st === 'pending' ? '' : p.name, signedAt: st === 'pending' ? '' : at(0, 9 + i % 8, 10), expiresAt: type === 'treatment' ? day(1 + i % 2) : day(365) }, st);
    }
    // clients who came in to show reports to the doctor today
    for (let i = 0; i < 10; i++) {
      const doctor = i < 6 ? DOC.name! : pick(others, i);
      const p = doctor === DOC.name ? PM(i + 3) : P(i + 9);
      const st = pick(['waiting', 'reviewed', 'waiting', 'reviewed', 'cancelled'], i);
      await mk('reportvisits', { patient: p.name, patientCode: p.patientCode, doctor, reportNote: pick(['Blood test results (CBC, ferritin)', 'Thyroid profile', 'Hormone panel', 'Vitamin D report', 'Skin biopsy report'], i), arrivedAt: at(0, 9 + i % 8, 20), reviewedAt: st === 'reviewed' ? at(0, 10 + i % 7, 0) : '', reviewedBy: st === 'reviewed' ? doctor : '' }, st);
    }
  }

  // ── Staff attendance today
  if (run('attendance')) {
    const ST = ['present', 'present', 'late', 'present', 'leave', 'present', 'absent', 'present', 'late', 'present', 'leave', 'present'];
    for (const [i, s] of staff.slice(0, 12).entries()) {
      const st = ST[i % ST.length];
      await mk('attendance', { staff: s.payload.name, date: day(0), checkIn: st === 'present' ? '09:0' + (i % 6) : st === 'late' ? '10:2' + (i % 6) : '', checkOut: '', notes: st === 'leave' ? 'Approved annual leave' : st === 'absent' ? 'Did not inform' : st === 'late' ? 'Traffic on Airport Road' : '' }, st);
    }
  }

  // ── The "More" screens: labs, vaccines, video consults, online bookings, claims, cases, letters, referrals, AI scribe notes, quotes
  if (run('more')) {
    const LAB = ['Full blood count', 'Thyroid profile (TSH, T3, T4)', 'Serum ferritin', 'Vitamin D (25-OH)', 'Fasting blood sugar', 'Lipid profile', 'Liver function test', 'Hormone panel (FSH, LH, testosterone)', 'Skin scraping for fungus', 'Patch test', 'HbA1c', 'Serum zinc'];
    const LST = ['ordered', 'sample_taken', 'resulted', 'cancelled', 'ordered', 'sample_taken', 'reviewed', 'cancelled', 'ordered', 'resulted', 'reviewed', 'cancelled'];
    for (let i = 0; i < 12; i++) {
      const st = LST[i], p = i % 2 === 0 ? PM(i) : P(i + 2), done = ['resulted', 'reviewed'].includes(st);
      await mk('labs', { patient: p.name, test: LAB[i], lab: pick(['Popular Diagnostic', 'Ibn Sina Diagnostic', 'Labaid Diagnostic', 'Praava Health'], i), orderedBy: i % 2 === 0 ? DOC.name : pick(others, i), orderDate: day(0), sampleTaken: st === 'ordered' || st === 'cancelled' ? '' : day(0),
        resultDate: done ? day(0) : st === 'cancelled' ? '' : day(1 + i % 2), result: done ? LABRES[LAB[i]][0] : '',
        flag: done ? LABRES[LAB[i]][1] : undefined, notes: st === 'cancelled' ? pick(['Client could not fast', 'Ordered twice by mistake', 'Client will test at a lab near home'], i) : '' }, st);
    }
    const VST = ['given', 'scheduled', 'cancelled', 'scheduled', 'given', 'cancelled', 'scheduled', 'scheduled', 'missed', 'scheduled', 'cancelled', 'scheduled'];
    for (let i = 0; i < 12; i++) {
      const st = VST[i], d = i % 3, p = i % 2 === 0 ? PM(i + 1) : P(i + 6);
      await mk('vaccines', { patient: p.name, vaccine: pick(['Hepatitis B', 'HPV (Gardasil 9)', 'Influenza 2026', 'Tetanus toxoid', 'Typhoid conjugate'], i), dose: pick(['1st dose', '2nd dose', 'Booster', '3rd dose'], i), batchNo: `VB${7100 + i * 17}`, site: pick(['Left arm', 'Right arm'], i),
        scheduledFor: st === 'missed' ? day(-1) : day(d), givenOn: st === 'given' ? day(0) : '', givenBy: st === 'given' ? DOC.name : '', nextDue: st === 'given' ? day(30 + i) : '', notes: st === 'cancelled' ? pick(['Client has fever, postponed', 'Out of stock that day', 'Client cancelled'], i) : '' }, st);
    }
    const VC: [number, number, string][] = [[0, 9, 'completed'], [0, 10, 'missed'], [0, 12, 'in_progress'], [0, 15, 'scheduled'], [0, 17, 'cancelled'], [1, 11, 'scheduled'], [1, 14, 'scheduled'], [1, 16, 'cancelled'], [1, 18, 'scheduled'], [2, 10, 'scheduled'], [2, 15, 'cancelled'], [2, 17, 'scheduled']];
    for (const [i, [d, h, st]] of VC.entries()) {
      const doctor = i % 2 === 0 ? DOC.name! : pick(others, i), p = doctor === DOC.name ? PM(i + 2) : P(i + 8);
      await mk('videoconsults', { patient: p.name, doctor, scheduledAt: at(d, h, i % 2 ? 30 : 0), duration: pick([15, 20, 30], i), meetingLink: `https://meet.revere.local/vc-${code('')}`.toLowerCase(), notes: st === 'cancelled' ? 'Client asked to come in person instead' : pick(['Review progress photos', 'Follow-up after peel', 'Discuss lab results', 'Check reaction to new cream'], i) }, st);
    }
    const OB = ['requested', 'confirmed', 'cancelled', 'requested', 'declined', 'confirmed', 'requested', 'cancelled', 'confirmed', 'requested', 'declined', 'cancelled'];
    for (let i = 0; i < 12; i++) {
      const st = OB[i], name = pick(['Sumona Akter', 'Rifat Hasan', 'Tahsin Rahman', 'Nabila Islam', 'Ashik Mahmud', 'Puja Roy', 'Sakib Khan', 'Mim Akter', 'Rahat Chowdhury', 'Tania Islam', 'Ovi Rahman', 'Liza Begum'], i);
      await mk('onlinebookings', { name, phone: phone(i + 400), email: `${name.toLowerCase().replace(/ /g, '.')}@example.com`, service: SV(i * 2), preferredDate: day(i % 3), preferredTime: `${String(10 + (i * 2) % 8).padStart(2, '0')}:${i % 2 ? '30' : '00'}`, doctor: i % 2 === 0 ? DOC.name : '', source: pick(['Website', 'Facebook', 'Instagram', 'Google', 'WhatsApp', 'Other'], i),
        message: st === 'cancelled' ? 'Sorry, I cannot come that day' : pick(['First time, please call me', 'Is parking available?', 'I want a female doctor', 'Please confirm the price'], i) }, st);
    }
    const invs = (await findAll('invoices', r => ['paid', 'partially_paid', 'finalized', 'overdue'].includes(r.status), A)).map(r => r.payload);
    const CL = ['draft', 'submitted', 'rejected', 'approved', 'paid', 'rejected', 'submitted', 'draft', 'rejected', 'approved', 'submitted', 'paid'];
    for (let i = 0; i < 12; i++) {
      const st = CL[i], inv = pick(invs.length ? invs : [{} as any], i * 3 + 1), amt = Number(inv.total) || 8000;
      await mk('claims', { patient: inv.customer || P(i).name, insurer: pick(['Green Delta Insurance', 'MetLife Bangladesh', 'Pragati Life', 'Guardian Life', 'Delta Life'], i), policyNo: `POL-${61200 + i * 41}`, invoiceNo: inv.invoiceNo || '', claimAmount: amt,
        approvedAmount: ['approved', 'paid'].includes(st) ? Math.round(amt * 0.8) : 0, paidAmount: st === 'paid' ? Math.round(amt * 0.8) : 0, submittedOn: st === 'draft' ? '' : day(0), reference: st === 'draft' ? '' : code('CLM-'),
        notes: st === 'rejected' ? pick(['Cosmetic treatment is not covered by the policy', 'Policy expired before the treatment date', 'Missing doctor\'s prescription'], i) : '' }, st);
    }
    const CS: [string, string][] = [['Billing query about package price', 'Billing'], ['Redness after laser session', 'Clinical'], ['Refund request for unused sessions', 'Billing'], ['Waiting time complaint', 'Complaint'], ['Insurance documents needed', 'Insurance'], ['Lost receipt, needs a copy', 'Admin']];
    for (let i = 0; i < 12; i++) {
      const [title, category] = pick(CS, i), st = pick(['open', 'in_progress', 'waiting', 'closed'], i), p = i % 2 === 0 ? PM(i + 4) : P(i + 1);
      await mk('cases', { title, patient: p.name, category, owner: pick(['Nilufar Yasmin', A.name!, AG.name!, 'Sharmin Sultana'], i), priority: pick(['Normal', 'High', 'Low', 'Urgent'], i), openedOn: day(0), dueDate: day(i % 3), summary: `${title}, raised by ${p.name} today.`, resolution: st === 'closed' ? 'Explained and resolved with the client' : '' }, st);
    }
    const LT: [string, string][] = [['Referral letter', 'Referral to a dermatology consultant'], ['Fit note', 'Rest for 2 days after the procedure'], ['Results', 'Your blood test results'], ['Treatment summary', 'Treatment summary — acne course'], ['Appointment', 'Appointment reminder letter'], ['Results', 'Your thyroid test results']];
    for (let i = 0; i < 12; i++) {
      const [letterType, subject] = pick(LT, i), st = i % 3 === 1 ? 'draft' : 'sent', p = i % 2 === 0 ? PM(i + 5) : P(i + 3);
      await mk('letters', { subject, patient: p.name, letterType, recipient: letterType === 'Referral letter' ? 'Dr. Rezaul Karim, Square Hospital' : p.name, recipientEmail: '', author: i % 2 === 0 ? DOC.name : pick(others, i), body: `Dear ${letterType === 'Referral letter' ? 'Doctor' : p.name},\n\n${subject}.\n\nRegards,\nRevere Clinic`, sentOn: st === 'sent' ? day(0) : '' }, st);
    }
    const CRF: [string, string, string, string][] = [['Outgoing', 'Square Hospital — Endocrinology', 'Endocrinology', 'Hormonal acne, check PCOS'], ['Incoming', 'Dr. Farida Yasmin (GP)', 'General practice', 'Melasma not improving on creams'], ['Outgoing', 'Evercare Hospital — Dermatology', 'Dermatology', 'Suspicious mole, needs biopsy'], ['Incoming', 'United Hospital', 'Plastic surgery', 'Scar revision after surgery']];
    for (let i = 0; i < 12; i++) {
      const [direction, fromTo, specialty, reason] = pick(CRF, i), p = i % 2 === 0 ? PM(i + 6) : P(i + 2);
      await mk('carereferrals', { patient: p.name, direction, fromTo, specialty, reason, urgency: pick(['Routine', 'Soon', 'Urgent'], i), referralDate: day(0), notes: '' }, pick(['new', 'accepted', 'completed', 'declined'], i));
    }
    for (let i = 0; i < 12; i++) {
      const [sym, obs, dx, tp] = pick(NOTES, i), doctor = i % 2 === 0 ? DOC.name! : pick(others, i), p = doctor === DOC.name ? PM(i + 7) : P(i + 5);
      await mk('scribenotes', { patient: p.name, doctor, visitDate: day(0), transcript: `Patient says: ${sym.toLowerCase()}. Doctor examined and discussed options.`, subjective: sym, objective: obs, assessment: dx, plan: tp }, pick(['draft', 'reviewed', 'signed'], i));
    }
    for (let i = 0; i < 12; i++) {
      const a = svc(SV(i)), b = svc(SV(i + 4)), qa = 1 + i % 3, amount = qa * Number(a.price) + Number(b.price), st = pick(['draft', 'sent', 'accepted', 'declined', 'expired', 'sent'], i);
      await mk('quotes', { customer: P(i + 2).name, items: `${qa} × ${a.name} @ ${a.price}\n1 × ${b.name} @ ${b.price}`, amount, discount: i % 2 ? Math.round(amount * 0.1 / 100) * 100 : 0, validUntil: st === 'expired' ? day(-1) : day(i % 3), preparedBy: pick([A.name!, AG.name!, 'Sharmin Sultana'], i), notes: i % 2 ? '10% off when booked this week' : '' }, st);
    }
  }

  // ── Money today: invoices in every state, payments (verified, pending, failed, refunded, voided) and refunds
  const vip = await vipRule();
  if (run('money')) {
    const big = Math.max(vip.spend || 0, 0);
    // [client, lines, what happens]
    type Plan = { who: Person; lines: [string, number][]; flow: string; method: string };
    const flows = ['draft', 'draft', 'finalized', 'finalized', 'partial', 'partial', 'partial', 'paid', 'paid', 'paid', 'paid', 'paid', 'paid', 'cancelled', 'cancelled', 'refunded', 'refunded', 'refund_requested', 'refund_approved', 'refund_rejected', 'pending', 'failed', 'voided'];
    const methods = ['cash', 'bkash', 'card', 'nagad', 'bank_transfer', 'cash'];
    let paidN = 0;
    const plans: Plan[] = flows.map((flow, i) => {
      // six different clients pay big invoices (the newest six are already VIP by the admin mark, so start after them)
      const who = flow === 'paid' ? P(6 + (paidN++) * 2) : i % 2 === 0 ? PM(i) : P(i + 1);
      const main = SV(i * 3), extra = SV(i * 3 + 5);
      const lines: [string, number][] = [[main, 1 + (i % 2)], [extra, 1]];
      // the paid ones are big enough to make these clients VIP under the clinic's own rule
      if (flow === 'paid' && big > 0) { const unit = Number(svc('Dermal Filler').price) || 15000; lines.push(['Dermal Filler', Math.max(1, Math.ceil(big / unit))]); }
      return { who, lines, flow, method: pick(methods, i) };
    });
    for (const [i, p] of plans.entries()) {
      const inv = await mk('invoices', { customer: p.who.name, patient: p.who.name, dueDate: day(p.flow === 'finalized' ? 1 + (i % 2) : 0), notes: pick(['', 'Paid at the front desk', 'Package discount explained'], i) });
      if (!inv) continue;
      for (const [description, quantity] of p.lines) await act('invoices', inv, 'add_item', { description, itemType: 'service', quantity });
      if (p.flow === 'draft') continue;
      if (p.flow === 'cancelled') { await act('invoices', inv, 'cancel', {}); continue; }
      await act('invoices', inv, 'finalize', {});
      if (p.flow === 'finalized') continue;
      const total = Number((await fresh('invoices', inv.id))?.payload.total) || 0;
      const pay = (amount: number, method: string) => act('invoices', inv, 'collect_payment', { amount, method, reference: ['bkash', 'nagad', 'card', 'bank_transfer'].includes(method) ? code(method === 'card' ? 'CARD-' : method === 'bank_transfer' ? 'BT-' : 'TX') : '' });
      if (p.flow === 'partial') { await pay(Math.round(total * 0.4), p.method); continue; }
      if (p.flow === 'pending' || p.flow === 'failed') {
        await pay(total, 'online_gateway');
        if (p.flow === 'failed') { const pr = (await findAll('payments', r => r.payload.invoiceNo === inv.payload.invoiceNo && r.status === 'pending', A))[0] || null; await act('payments', pr, 'mark_failed', { reason: 'Card declined by the bank' }); }
        continue;
      }
      if (p.flow === 'voided') {
        await pay(Math.round(total / 2), 'cash');
        const pr = (await findAll('payments', r => r.payload.invoiceNo === inv.payload.invoiceNo && r.status === 'verified', A))[0];
        if (pr && !DRY) { try { await voidInvoicePayment(A, inv.id, pr.id, 'Entered twice by mistake'); count('payments(voided)'); } catch (e: any) { failed.push(`void payment: ${e.message || e}`); } }
        continue;
      }
      await pay(total, p.method);
      if (p.flow.startsWith('refund')) {
        const amount = p.flow === 'refunded' ? total : Math.round(total * 0.3);
        const r = await act('invoices', inv, 'request_refund', { amount, reason: pick(['Client moved abroad before the sessions', 'Reaction after the first session, doctor advised to stop', 'Charged twice by mistake'], i) });
        const ref = r?.created?.[0]?.id ? await fresh('refunds', r.created[0].id) : null;
        if (p.flow === 'refund_rejected') await act('refunds', ref, 'reject', { reason: 'Sessions already used' });
        if (p.flow === 'refund_approved' || p.flow === 'refunded') await act('refunds', ref, 'approve', {});
        if (p.flow === 'refunded') await act('refunds', ref, 'process', {});
      }
    }
    // client packages sold today: active ones, two cancelled before use, two refunded
    const buyers = ppl.slice(0, 12);
    for (const [i, b] of buyers.entries()) {
      const pk = pick(packages, i);
      if (!pk) break;
      const r = await pageAct('customerpackages', 'assign', { package: pk.name, customer: b.name, paymentMethod: pick(['cash', 'card', 'bkash', 'cash'], i) });
      const cp = r?.created?.[0]?.id ? await fresh('customerpackages', r.created[0].id) : null;
      if (i === 3 || i === 7) await act('customerpackages', cp, 'cancel_refund', { reason: 'Client moved to Chattogram' });
      if (i === 5 || i === 9) await setStatus(cp, 'cancelled', { available: 0, notes: 'Cancelled at the desk before the first session' }, ['Cancelled', 'Before the first session']);
      // a goodwill session added, or the expiry date moved, on some of today's packages (session history "Adjusted")
      if (i === 0 || i === 4 || i === 8) await act('customerpackages', cp, 'add_session', { sessions: 1, reason: 'Goodwill: session was cut short' });
      if (i === 1 || i === 6) await act('customerpackages', cp, 'extend', { days: 30, reason: 'Client was abroad for a month' });
    }
    // older packages that run out in the next few days, two that ran out and had their unused sessions written off
    // (session history "Expired") and three that ran out with sessions still unused (Expiring packages, "Expired")
    const EXP: [number, number, string][] = [[1, 2, 'active'], [1, 1, 'active'], [2, 3, 'active'], [2, 1, 'active'], [4, 2, 'active'], [6, 4, 'active'], [9, 1, 'active'], [12, 2, 'active'], [20, 3, 'active'], [27, 1, 'active'],
      [-1, 2, 'expired'], [-3, 3, 'expired'], [-2, 2, 'locked'], [-5, 1, 'locked'], [-8, 3, 'locked']];
    for (const [i, [d, left, kind]] of EXP.entries()) await oldPackage(i, d, left, kind);
    // expenses today
    const cats = (await findAll('expensecategories', r => r.status === 'active', A)).map(r => r.payload.name as string);
    const EX: [string, string, number][] = [['Electricity bill — November', 'Bijoy Power Ltd', 18500], ['Facebook ads — December week 2', 'Meta Platforms', 25000], ['Cleaning supplies', 'Shwapno', 3200], ['Staff lunch for the training day', 'Kacchi Bhai', 4800],
      ['Generator fuel', 'Padma Oil', 6500], ['Printer toner', 'Computer Source', 5200], ['Courier for lab samples', 'Pathao Courier', 950], ['Internet bill — December', 'Link3 Technologies', 4000],
      ['AC servicing', 'Cool Care Services', 7500], ['Tea, coffee and water', 'Unimart', 2600], ['Uniform laundry', 'Clean & Press', 1800], ['Parking for client event', 'Gulshan Club', 3000]];
    for (const [i, [title, payee, amount]] of EX.entries())
      await mk('expenses', { title, category: pick(cats.length ? cats : ['General'], i), payee, date: day(0), amount, method: pick(['cash', 'bank_transfer', 'bkash', 'card'], i), branch: 'Revere Main Branch', notes: '' }, pick(['pending', 'approved', 'paid', 'rejected'], i));
  }

  // ── Stock: items without a supplier (so no reorder e-mail), stock in and out today, blocked items, expired and used-up batches,
  //    transfers in every state, purchase orders (one cancelled set) and goods received today
  if (run('stock')) {
    const DEMO: [string, string, string, number][] = [['Saline 0.9% 100ml', 'SAL-100', 'Consumables', 400], ['Cotton Pads (pack of 100)', 'COT-100', 'Consumables', 300], ['Disposable Face Mask', 'MSK-DSP', 'Consumables', 600]];
    const demo: Row[] = [];
    for (const [i, [name, sku, category, quantity]] of DEMO.entries()) {
      const r = await mk('products', { name, sku, category, unit: 'pcs', quantity, reorderLevel: 20, reorderQty: 100, unitCost: pick([45, 120, 8], i), sellingPrice: pick([80, 200, 15], i), taxRate: 0, supplier: '', location: 'Revere Main Branch' }, 'active');
      if (r) demo.push(r);
    }
    for (const [i, p] of demo.entries()) {
      await act('products', p, 'stock_in', { quantity: 100 + i * 50, batchNo: code('LOT-'), expiryDate: day(600 + i * 30), reason: 'Monthly stock' });
      await act('products', p, 'stock_out', { quantity: 12 + i * 3, reason: 'internal use' });
      await act('products', p, 'stock_out', { quantity: 4 + i, reason: 'dispense' });
      if (i === 0) await act('products', p, 'stock_out', { quantity: 3, reason: 'damage' });
    }
    const BLOCKED = ['Glycolic Acid Peel 30%', 'Lidocaine Spray 10%', 'Botulinum Toxin 100U', 'Hyaluronic Filler 1ml', 'PRP Tube Kit', 'IV Vitamin C 500mg', 'Tranexamic Acid Serum', 'Kojic Acid Soap', 'Salicylic Acid Peel 20%', 'Mandelic Acid Serum'];
    for (const [i, name] of BLOCKED.entries())
      await mk('products', { name, sku: `BLK-${String(i + 1).padStart(2, '0')}`, category: pick(['Peels', 'Injectables', 'Skincare', 'Consumables'], i), unit: 'pcs', quantity: 30 + i * 5, reorderLevel: 5, reorderQty: 20, unitCost: 500 + i * 120, sellingPrice: 900 + i * 200, taxRate: 0, supplier: '', location: 'Revere Main Branch' }, 'blocked');
    // short-dated stock that ran out of date today and was written off (stock movement type "expiry")
    for (const [i, p] of demo.slice(0, 2).entries()) {
      const batchNo = code('SHORT-');
      await act('products', p, 'stock_in', { quantity: 6 + i * 2, batchNo, expiryDate: day(0), reason: 'Short-dated stock from the Banani branch' });
      const b = DRY ? null : (await findAll('batches', r => r.payload.batchNo === batchNo, A))[0] || null;
      await act('batches', b, 'mark_expired', {});
    }
    // items out of stock (no supplier, so the reorder e-mail is not triggered)
    const OUTS: [string, string][] = [['Vitamin E Capsules', 'VTE-OUT'], ['Glycerin Soap', 'GLY-OUT'], ['Rose Water Toner', 'RSW-OUT'], ['Surgical Cap', 'CAP-OUT']];
    for (const [i, [name, sku]] of OUTS.entries())
      await mk('products', { name, sku, category: pick(['Supplements', 'Skincare', 'Consumables'], i), unit: 'pcs', quantity: 0, reorderLevel: 10, reorderQty: 50, unitCost: 60 + i * 40, sellingPrice: 120 + i * 60, taxRate: 0, supplier: '', location: 'Revere Main Branch' }, 'active');
    const named = demo.map(r => r.payload.name as string);
    for (let i = 0; i < 4; i++)
      await mk('batches', { product: pick(named.length ? named : ['Saline 0.9% 100ml'], i), batchNo: code('HOLD-'), quantity: 20 + i * 5, initialQuantity: 50, expiryDate: day(300 + i * 30), supplier: '', receivedDate: day(-(10 + i * 4)), location: 'Revere Main Branch' }, 'blocked');
    for (let i = 0; i < 12; i++) {
      const expired = i < 6;
      await mk('batches', { product: pick(named.length ? named : ['Saline 0.9% 100ml'], i), batchNo: code(expired ? 'EXP-' : 'USED-'), quantity: expired ? 5 + i : 0, initialQuantity: 50 + i * 10, expiryDate: expired ? day(-(3 + i * 9)) : day(200 + i * 20), supplier: '', receivedDate: day(-(120 + i * 7)), location: 'Revere Main Branch' }, expired ? 'expired' : 'depleted');
    }
    // transfers of the no-supplier items between branches. All are raised before any is moved on: when a new transfer is raised the app
    // checks the stock of the first product of that name it finds, which can be a branch's small received copy once a transfer has arrived.
    const TR: [string, string][] = [['Revere Banani Branch', 'draft'], ['Revere Mirpur Branch', 'requested'], ['Revere Uttara Branch', 'approved'], ['Revere Dhanmondi Branch', 'dispatched'], ['Revere Banani Branch', 'received'], ['Revere Mirpur Branch', 'variance'],
      ['Revere Chattogram Branch', 'cancelled'], ['Revere Sylhet Branch', 'requested'], ['Revere Uttara Branch', 'dispatched'], ['Revere Khulna Branch', 'received'], ['Revere Rajshahi Branch', 'cancelled'], ['Revere Dhanmondi Branch', 'approved']];
    const raised: [Row | null, string, number][] = [];
    for (const [i, [to, st]] of TR.entries()) {
      const product = pick(named.length ? named : ['Saline 0.9% 100ml'], i), quantity = 10 + (i % 4) * 5;
      if (st === 'draft') { await mk('transfers', { product, quantity, fromBranch: 'Revere Main Branch', toBranch: to, lines: [{ product, quantity }], estArrival: day(1 + i % 2), notes: 'Draft — waiting for the branch manager' }); continue; }
      raised.push([await mk('transfers', { product, quantity, fromBranch: 'Revere Main Branch', toBranch: to, estArrival: day(i % 3), notes: '' }), st, quantity]);
    }
    for (const [t, st, quantity] of raised) {
      if (st === 'requested') continue;
      if (st === 'cancelled') { await act('transfers', t, 'cancel', {}); continue; }
      await act('transfers', t, 'approve', {});
      if (st === 'approved') continue;
      await act('transfers', t, 'dispatch', {});
      if (st === 'dispatched') continue;
      await act('transfers', t, 'receive', { receivedQty: st === 'variance' ? quantity - 2 : quantity });
    }
    // purchase orders: today's orders (expected tomorrow and the day after) and a set that was cancelled.
    // Nothing is e-mailed: only "Email supplier" sends a PO, and it is not used here.
    const sups = (await findAll('suppliers', r => r.status === 'active', A)).map(r => r.payload.name as string);
    const prods = (await findAll('products', r => r.status === 'active' && !!r.payload.supplier, A)).map(r => r.payload as any);
    const PO = ['cancelled', 'cancelled', 'cancelled', 'cancelled', 'draft', 'submitted', 'approved', 'cancelled', 'cancelled', 'received', 'cancelled', 'cancelled', 'cancelled', 'approved'];
    for (const [i, st] of PO.entries()) {
      const pr = pick(prods, i), supplier = pr?.supplier || pick(sups, i);
      const po = await mk('purchaseorders', { supplier, orderDate: day(0), expectedDate: day(1 + i % 2), notes: st === 'cancelled' ? pick(['Supplier price went up', 'Ordered from another supplier', 'Duplicate order'], i) : '' });
      if (!po || !pr) continue;
      await act('purchaseorders', po, 'add_item', { product: pr.name, quantity: 20 + (i % 3) * 10, unitCost: Number(pr.unitCost) || 100 });
      if (st === 'draft') continue;
      if (st === 'cancelled') { await act('purchaseorders', po, 'cancel', {}); continue; }
      await act('purchaseorders', po, 'submit', {});
      if (st === 'submitted') continue;
      await act('purchaseorders', po, 'approve', {});
      if (st === 'received') await act('purchaseorders', po, 'receive_stock', { product: pr.name, quantity: 20 + (i % 3) * 10, batchNo: code('GRN-'), expiryDate: day(540) });
    }
  }

  // ── Memberships: suspended ones (payment overdue) and new ones today
  if (run('memberships')) {
    const custs = (await findAll('customers', r => r.status === 'active' && realName(r.payload.name), A)).map(r => r.payload.name as string);
    for (let i = 0; i < 12; i++) {
      const st = i < 10 ? 'suspended' : 'active';
      await mk('memberships', { customer: pick(custs, i + 2), tier: pick(['Silver', 'Gold', 'Platinum'], i), points: 200 + i * 75, benefits: pick(['10% off facials', '15% off all services and a free consultation', '20% off, priority booking'], i), startDate: day(st === 'active' ? 0 : -(40 + i * 9)), endDate: day(st === 'active' ? 365 : 320 - i * 9) }, st);
    }
  }

  // ── Catalogue: suppliers no longer used, service categories switched off, and the price changes made this year.
  //    Price changes are added as already applied, with the newest one matching today's price; none is scheduled.
  if (run('catalog')) {
    const SUP: [string, string][] = [['Dhaka Medical Traders', 'Mr. Habib'], ['Rupsha Pharma', 'Ms. Lipi'], ['BeautyLine Imports', 'Mr. Arif'], ['Karnaphuli Surgicals', 'Mr. Saiful'], ['Green Leaf Herbals', 'Ms. Nipa']];
    for (const [i, [name, contactPerson]] of SUP.entries())
      await mk('suppliers', { name, contactPerson, phone: phone(700 + i), email: '', address: pick(['Mitford, Dhaka', 'Agrabad, Chattogram', 'Tejgaon, Dhaka', 'Khulna Sadar', 'Zindabazar, Sylhet'], i), paymentTerms: pick(['Cash on delivery', '30 days', '15 days'], i), notes: pick(['Prices went up, stopped ordering in 2026', 'Late deliveries', 'Closed their Dhaka office', 'Replaced by MediSource BD', 'Only seasonal items'], i) }, 'inactive');
    const CAT: [string, string][] = [['Tattoo Removal', 'Paused until the new laser arrives'], ['Dental Aesthetics', 'Planned for 2027'], ['Spa & Massage', 'Stopped after the renovation'], ['Slimming Wraps', 'Replaced by Body contouring'], ['Bridal Packages', 'Seasonal, opens in February']];
    for (const [name, description] of CAT) await mk('servicecategories', { name, description }, 'inactive');
    for (const [i, s] of services.entries()) {
      const price = Number(s.price) || 0, up = i % 3 !== 0, old = up ? Math.round(price * 0.9 / 100) * 100 : Math.round(price * 1.15 / 100) * 100;
      if (!price || old === price) continue;
      await mk('pricehistory', { service: s.name, oldPrice: old, newPrice: price, effectiveFrom: day(-pick([3, 12, 25, 45, 80, 150, 240], i)), changedBy: A.email, reason: up ? pick(['Supplier cost went up', 'New device, longer session', 'Yearly price review'], i) : pick(['Competitor price match', 'Winter offer made permanent', 'Lower product cost'], i) }, 'applied');
    }
  }

  // ── Reviews and feedback today, the inbox, bulk messages, the opt-out list and paused automations
  if (run('engage')) {
    const FB: [number, string, string][] = [[5, 'new', 'Very happy with my peel, skin feels fresh'], [4, 'reviewed', 'Good service but I waited 20 minutes'], [2, 'replied', 'Reception was not helpful on the phone'], [5, 'resolved', 'Dr. Tareq explained everything clearly'],
      [1, 'hidden', 'Spam message with a link'], [3, 'replied', 'Price is a bit high for me'], [5, 'new', 'Hydrafacial was amazing'], [4, 'replied', 'Clean clinic and friendly staff'], [2, 'hidden', 'Wrong clinic — review meant for another place'],
      [5, 'reviewed', 'Hair fall has reduced after PRP'], [3, 'new', 'Parking is hard to find'], [4, 'resolved', 'Got my refund quickly']];
    for (const [i, [rating, st, comment]] of FB.entries()) {
      const p = i % 2 === 0 ? PM(i) : P(i + 3), replied = ['replied', 'resolved'].includes(st);
      await mk('feedback', { customer: p.name, rating, comment, branch: 'Revere Main Branch', service: SV(i), doctor: i % 2 === 0 ? DOC.name : pick(others, i), source: pick(['In-clinic', 'Google', 'Facebook', 'Instagram', 'Website', 'WhatsApp'], i),
        respondedBy: replied ? A.name : '', reply: replied ? pick(['Thank you for your kind words!', 'Sorry about the wait, we have added a second receptionist.', 'We will call you to explain the package prices.'], i) : '', assignedTo: pick([A.name!, AG.name!], i) }, st);
    }
    const CV: [string, string, string][] = [['WhatsApp', 'new', 'Is the winter offer still on?'], ['Messenger', 'open', 'Can I book Hydrafacial for tomorrow?'], ['Instagram', 'pending', 'What is the price of laser hair removal?'], ['WhatsApp', 'replied', 'Thanks, see you tomorrow'],
      ['Email', 'pending', 'Please send my invoice'], ['SMS', 'closed', 'STOP'], ['Facebook', 'new', 'Do you have a female doctor?'], ['WhatsApp', 'pending', 'Can I pay with bKash?'], ['Messenger', 'resolved', 'Got the report, thanks'],
      ['Instagram', 'closed', 'Wrong number'], ['WhatsApp', 'open', 'I want to reschedule my session'], ['Email', 'replied', 'Question about my claim']];
    for (const [i, [channel, st, text]] of CV.entries()) {
      const p = P(i + 2), t = at(0, 8 + i % 5, (i * 7) % 60), iso = new Date(Date.parse(t + ':00+06:00')).toISOString();
      const messages: any[] = [{ dir: 'in', text, at: iso, by: p.name }];
      if (['replied', 'resolved', 'closed'].includes(st)) messages.push({ dir: 'out', text: pick(['Yes, it is on until 31 December.', 'Booked for you — see you soon!', 'Sent to your e-mail.'], i), at: new Date(Date.parse(iso) + 15 * 6e4).toISOString(), by: i % 2 ? AG.email : A.email, status: 'queued' });
      await mk('conversations', { customer: p.name, channel, subject: text.slice(0, 40), lastMessage: messages[messages.length - 1].text, assignedTo: i % 2 === 0 ? AG.email : A.email, linkedCustomer: p.name, consent: true, profileName: p.name, simulated: true, lastInboundAt: t, windowExpiresAt: at(1, 8 + i % 5, (i * 7) % 60), messages, tags: [pick(['price', 'booking', 'billing', 'follow-up'], i)], starred: i % 4 === 0 }, st);
    }
    const segs = (await findAll('segments', r => r.status === 'active', A)).map(r => r.payload.name as string);
    const tpls = (await findAll('templates', r => r.status === 'active', A)).map(r => r.payload.name as string);
    const BM: [string, string, number][] = [['Winter Glow Offer — VIP clients', 'sent', 0], ['Winter skincare tips — newsletter', 'sent', 0], ['Hydrafacial weekend slots', 'sent', 0], ['Reminder: free skin check-up', 'sent', 0], ['New doctor joining — Dr. Tareq', 'cancelled', 0],
      ['Laser hair removal 20% off', 'cancelled', 0], ['Victory Day greetings', 'scheduled', 1], ['Year-end package offer', 'scheduled', 2], ['Recall: 6-month skin review', 'scheduled', 1], ['January membership renewal', 'draft', 2], ['PRP hair therapy awareness', 'cancelled', 0], ['Referral reward reminder', 'draft', 1]];
    for (const [i, [name, st, d]] of BM.entries()) {
      const channel = pick(['WhatsApp', 'Email', 'SMS'], i), to = st === 'sent' ? reach(channel, i) : [], skipped = st === 'sent' ? 2 + i % 3 : 0;
      const row = await mk('bulkmessages', { name, channel, template: pick(tpls.length ? tpls : [''], i), segment: pick(segs.length ? segs : [''], i), audience: st === 'sent' ? to.length + skipped : 14 + i * 3, sent: to.length, skipped, scheduledAt: at(d, st === 'sent' ? 9 : 10 + i % 6, 0) }, st);
      if (row && to.length) await logSends(name, channel, to);
    }
    for (let i = 0; i < 10; i++)
      await mk('suppression', { contact: i % 2 ? `client${i + 31}@example.com` : phone(i + 500), channel: pick(['WhatsApp', 'Email', 'SMS', 'All'], i), reason: pick(['Asked to stop, then opted in again', 'Number changed hands — removed', 'Added by mistake'], i), addedBy: A.email }, 'removed');
    const AU: [string, string, string, string][] = [['Thank-you message after a visit', 'appointment_completed', 'notify', 'Front desk'], ['Remind agent: new Facebook lead', 'lead_created', 'create_task', 'Lead owner'], ['Payment received — notify accounts', 'payment_received', 'notify', 'Accounts'],
      ['Overdue invoice reminder task', 'invoice_overdue', 'create_task', 'Accounts'], ['Confirmed booking — notify doctor', 'appointment_confirmed', 'notify', 'Doctor'], ['Stage changed to offered — follow-up', 'lead_stage_changed', 'create_task', 'Lead owner'],
      ['New appointment — prepare room', 'appointment_created', 'notify', 'Front desk'], ['Lost lead — manager review', 'lead_stage_changed', 'notify', 'Clinic admin'], ['VIP payment — thank-you call', 'payment_received', 'create_task', 'Call centre'], ['No-show follow-up call', 'appointment_completed', 'create_task', 'Call centre']];
    for (const [i, [name, trigger, actionType, actionTarget]] of AU.entries())
      await mk('automations', { name, trigger, conditions: [], delayMinutes: pick([0, 15, 60, 1440], i), actionType, actionTarget, stopCondition: 'Client replied', frequencyCapPerDay: 2, quietHours: '22:00-08:00', version: 1 }, 'paused');
  }

  // ── Top-up for a day seeded before the fixes above (only with --only=topup): the letters, report visits, transfers,
  //    campaign deliveries and locked packages that the first run of the day missed
  if (ONLY.includes('topup')) {
    for (const p of [PM(5), PM(11)])
      await mk('letters', { subject: 'Referral to a dermatology consultant', patient: p.name, letterType: 'Referral letter', recipient: 'Dr. Rezaul Karim, Square Hospital', recipientEmail: '', author: DOC.name, body: 'Dear Doctor,\n\nReferral to a dermatology consultant.\n\nRegards,\nRevere Clinic', sentOn: day(0) }, 'sent');
    // more clients who brought reports today, none of them already waiting for that doctor
    const waiting = new Set((await findAll('reportvisits', r => r.status === 'waiting', A)).map(r => `${r.payload.patient}|${r.payload.doctor}`));
    const RV: [string, string][] = [[DOC.name!, 'waiting'], [DOC.name!, 'reviewed'], [pick(others, 1), 'waiting'], [pick(others, 2), 'reviewed']];
    for (const [i, [doctor, st]] of RV.entries()) {
      const p = pick((doctor === DOC.name ? mine : ppl.filter(x => x.doctor !== DOC.name)).filter(x => !waiting.has(`${x.name}|${doctor}`)), i + 7);
      if (!p) continue;
      await mk('reportvisits', { patient: p.name, patientCode: p.patientCode, doctor, reportNote: pick(['Lipid profile', 'Blood sugar (HbA1c)', 'Patch test result', 'Liver function test'], i), arrivedAt: at(0, 11 + i % 2, 15 + i * 10), reviewedAt: st === 'reviewed' ? at(0, 12, 30 + i * 5) : '', reviewedBy: st === 'reviewed' ? doctor : '' }, st);
      waiting.add(`${p.name}|${doctor}`);
    }
    // the three transfers that were turned down, with amounts the branch copies can cover
    const TR2: [string, string, string, number][] = [['Revere Sylhet Branch', 'requested', 'Cotton Pads (pack of 100)', 6], ['Revere Rajshahi Branch', 'cancelled', 'Cotton Pads (pack of 100)', 5], ['Revere Dhanmondi Branch', 'approved', 'Disposable Face Mask', 8]];
    for (const [i, [to, st, product, quantity]] of TR2.entries()) {
      const t = await mk('transfers', { product, quantity, fromBranch: 'Revere Main Branch', toBranch: to, estArrival: day(1 + i % 2), notes: '' });
      if (st === 'cancelled') await act('transfers', t, 'cancel', {});
      if (st === 'approved') await act('transfers', t, 'approve', {});
    }
    // today's sent campaigns: real-sized counts and their delivery records (one is renamed; "last year" did not fit a send today)
    const OLD = new Set(['Winter Glow Offer — VIP clients', 'Eid-ul-Fitr greetings (last year)', 'Hydrafacial weekend slots', 'Reminder: free skin check-up']);
    const logged = new Set((await findAll('deliverylog', () => true, A)).map(r => String(r.payload.subject)));
    const sentToday = await findAll('bulkmessages', r => r.status === 'sent' && OLD.has(String(r.payload.name)) && String(r.payload.scheduledAt || '').startsWith(day(0)), A);
    for (const [i, c] of sentToday.entries()) {
      const name = c.payload.name === 'Eid-ul-Fitr greetings (last year)' ? 'Winter skincare tips — newsletter' : String(c.payload.name), channel = String(c.payload.channel);
      if (logged.has(name) || DRY) continue;
      const to = reach(channel, i), skipped = 2 + i % 3, r = await fresh('bulkmessages', c.id);
      if (r) await patchRow(r, { name, audience: to.length + skipped, sent: to.length, skipped }, A);
      await logSends(name, channel, to);
    }
    for (const [k, [d, left]] of ([[-2, 2], [-5, 1], [-8, 3]] as [number, number][]).entries()) await oldPackage(15 + k, d, left, 'locked');
  }

  // ── Second top-up (only with --only=topup2): lab results that match their test, a doctor on leave and one who left,
  //    Friday evening chambers, and files imported from the Data Hub by the call-centre agent and by the doctor
  if (ONLY.includes('topup2')) {
    const firstRun = path.join(OUT_DIR, `seed-days-${TODAY}.json`);
    const ours = new Set<string>(fs.existsSync(firstRun) ? JSON.parse(fs.readFileSync(firstRun, 'utf8')).ids?.labs || [] : []);
    if (!DRY) for (const r of await findAll('labs', x => ours.has(x.id) && ['resulted', 'reviewed'].includes(x.status) && !!LABRES[x.payload.test], A)) {
      const [result, flag] = LABRES[r.payload.test];
      if (r.payload.result !== result || r.payload.flag !== flag) { await patchRow(r, { result, flag }, A); count('labs (result fixed)'); }
    }
    const haveStaff = new Set((await findAll('staff', () => true, A)).map(r => String(r.payload.name).toLowerCase()));
    const DOCS: [Record<string, any>, string][] = [
      [{ name: 'Dr. Farhana Islam', gender: 'Female', designation: 'Consultant Dermatologist', specialty: 'Skin', qualifications: 'MBBS, DDV (BSMMU)', licenseNo: 'BMDC A-61234', experienceYears: 9, consultationFee: 2500, bio: 'On maternity leave until March 2027.', services: ['Acne Treatment', 'Chemical Peel', 'Hydrafacial'], joinDate: '2024-03-01' }, 'on_leave'],
      [{ name: 'Dr. Shahriar Kabir', gender: 'Male', designation: 'Laser Specialist', specialty: 'Laser', qualifications: 'MBBS, MD (Dermatology)', licenseNo: 'BMDC A-55870', experienceYears: 11, consultationFee: 3500, bio: 'Left the clinic in October 2026; his clients now see Dr. Anik Rahman.', services: ['Laser Hair Removal'], joinDate: '2023-06-15' }, 'inactive']];
    for (const [i, [d, st]] of DOCS.entries()) if (!haveStaff.has(String(d.name).toLowerCase()))
      await mk('staff', { ...d, role: 'doctor', branch: 'Revere Main Branch', phone: phone(650 + i), email: `${String(d.name).toLowerCase().replace(/^dr\. /, '').replace(/ /g, '.')}@example.com`, languages: 'Bangla, English', consultationMinutes: 30 }, st);
    await mk('schedules', { doctor: 'Dr. Farhana Islam', type: 'leave', startTime: '10:00', endTime: '19:00', branch: 'Revere Main Branch', dateFrom: day(-20), dateTo: day(80), reason: 'Maternity leave', slotMinutes: 30 }, 'active');
    for (const doctor of ['Dr. Mahbuba Sultana', 'Dr. Nabila Khan'])
      await mk('schedules', { doctor, type: 'available', day: 'Fri', startTime: '16:00', endTime: '20:00', branch: 'Revere Main Branch', reason: 'Friday evening chamber', slotMinutes: 30 }, 'active');
    // the Data Hub's import, as its Import button saves it: each row through the normal create path as that user, then one IMPORT entry in the audit log
    const importFile = async (key: string, rows: Record<string, any>[], who: Actor, file: string): Promise<Row[]> => {
      if (DRY) { for (const _ of rows) count(key); return []; }
      const made: Row[] = [];
      for (const r of rows) { try { made.push(await createRecord(key, { ...r, status: r.status }, who)); count(key); } catch (e: any) { failed.push(`import ${key} "${r.name || r.patient || ''}": ${e.message || e}`); } }
      await audit(who.id, who.branchId || null, 'IMPORT', key, null, { created: made.length, failed: rows.length - made.length, skipped: 0, file, batch: randomBytes(6).toString('hex') });
      return made;
    };
    const FBL: [string, string][] = [['Tanjila Akter', 'Female'], ['Rakib Hossain', 'Male'], ['Sharmin Jahan', 'Female'], ['Imtiaz Ahmed', 'Male'], ['Lamisa Rahman', 'Female'], ['Faisal Kabir', 'Male'], ['Afroza Begum', 'Female'], ['Naimul Islam', 'Male'], ['Sumaiya Khan', 'Female'], ['Tanvir Alam', 'Male'], ['Jannatul Ferdous', 'Female'], ['Arif Mahmud', 'Male']];
    await importFile('leads', FBL.map(([name, gender], i) => {
      const s = SV(i + 1);
      return { name, gender, phone: phone(i + 800), email: i % 4 === 0 ? `${name.toLowerCase().replace(/ /g, '.')}@example.com` : '', source: 'Facebook', campaign: 'Winter Glow Offer', interestedService: [s], priority: pick(['high', 'medium', 'low'], i), score: 45 + (i * 11) % 45,
        owner: AG.name, nextFollowUp: at(i % 3, 11 + i % 6, i % 2 ? 30 : 0), estimatedValue: Number(svc(s).price) || 5000, consent: true, notes: pick(['Filled in the Facebook form for the winter offer', 'Asked for a call after 5 pm', 'Wants to know the package price'], i) };
    }), AG, 'facebook-lead-form-winter-glow-2026-12-12.csv');
    const tests = Object.keys(LABRES);
    const labs = await importFile('labs', Array.from({ length: 10 }, (_, i) => {
      const test = pick(tests, i + 3), [result, flag] = LABRES[test], p = PM(i + 2);
      return { patient: p.name, test, lab: 'Popular Diagnostic', orderedBy: DOC.name, orderDate: day(-2), sampleTaken: day(-2), resultDate: day(0), result, flag, notes: 'From the diagnostic centre\'s results file' };
    }), DOC, 'popular-diagnostic-results-2026-12-12.csv');
    await resultLabs(labs);
  }

  // ── Third top-up (only with --only=topup3): the lab results the doctor imported in the second top-up came in as new orders,
  //    as the import makes them; they are moved on to "resulted" the way the doctor would
  if (ONLY.includes('topup3')) {
    const second = path.join(OUT_DIR, `seed-days-${TODAY}-topup2.json`);
    const theirs = new Set<string>(fs.existsSync(second) ? JSON.parse(fs.readFileSync(second, 'utf8')).ids?.labs || [] : []);
    await resultLabs(await findAll('labs', x => theirs.has(x.id) && x.status === 'ordered' && !!x.payload.result, A));
  }

  // ── Fifth top-up (only with --only=topup5): the first run's prescriptions and treatment plans made to follow the visit's diagnosis,
  //    and finished treatment courses for two clients who came through the call-centre agent's leads
  if (ONLY.includes('topup5')) {
    const firstRun = path.join(OUT_DIR, `seed-days-${TODAY}.json`);
    const ids = fs.existsSync(firstRun) ? JSON.parse(fs.readFileSync(firstRun, 'utf8')).ids || {} : {};
    const rxIds = new Set<string>(ids.prescriptions || []), tpIds = new Set<string>(ids.treatmentplans || []);
    const encs = new Map((await findAll('encounters', () => true, A)).map(r => [r.id, r] as [string, Row]));
    if (!DRY) for (const r of await findAll('prescriptions', x => rxIds.has(x.id), A)) {
      const rx = RXFOR[dxOf(encs.get(String(r.payload.encounter)))];
      if (!rx || r.payload.medicine === rx[0]) continue;
      const [medicine, dose, frequency, duration, instructions] = rx;
      await patchRow(r, { medicine, dose, frequency, duration, instructions }, A); count('prescriptions (fit to the visit)');
    }
    if (!DRY) for (const r of await findAll('treatmentplans', x => tpIds.has(x.id), A)) {
      const e = encs.get(String(r.payload.encounter)), dx = dxOf(e);
      const patch: Record<string, any> = PROC_FOR[dx] && r.status === 'planned' ? { procedure: PROC_FOR[dx], description: `${PROC_FOR[dx]} course`, diagnosis: e!.payload.diagnosis || dx } : { diagnosis: DX_FOR[r.payload.procedure] || r.payload.diagnosis, encounter: '' };
      if (Object.entries(patch).some(([k, v]) => r.payload[k] !== v)) { await patchRow(r, patch, A); count('treatmentplans (fit to the visit)'); }
    }
    const NJ: [string, string, string, number][] = [['Kamal Uddin', 'Chemical Peel', 'Dr. Mahbuba Sultana', 3], ['Shakib Hasan', 'Acne Treatment', DOC.name!, 6]];
    for (const [i, [name, procedure, doctor, sessions]] of NJ.entries()) {
      const pt = (await findAll('patients', r => r.payload.name === name && r.status !== 'archived', A))[0];
      if (!pt || (await findAll('treatmentplans', r => r.payload.patient === name && r.payload.procedure === procedure && r.status === 'completed', A)).length) continue;
      await mk('treatmentplans', { patient: name, patientCode: pt.payload.patientCode || '', procedure, doctor, diagnosis: DX_FOR[procedure], description: `${procedure} course`, sessions, frequency: i ? 'Every 2 weeks' : 'Monthly', completedSessions: sessions,
        followUpDate: '', instructions: 'Course finished; review in 3 months', encounter: '', notes: 'All sessions done' }, 'completed');
    }
  }

  // ── Fourth top-up (only with --only=topup4): yesterday's visits, so "Yesterday" in the reports has something for each doctor
  if (ONLY.includes('topup4')) {
    const Y: [string, number, number, string, string][] = [[DOC.name!, 10, 0, 'Chemical Peel', 'completed'], [DOC.name!, 11, 30, 'Acne Treatment', 'completed'], [DOC.name!, 15, 0, 'Wellness IV Drip', 'completed'], [DOC.name!, 16, 30, 'Skin Consultation', 'no_show'],
      ['Dr. Samira Chowdhury', 10, 30, 'Laser Hair Removal', 'completed'], ['Dr. Nabila Khan', 12, 0, 'Hydrafacial', 'completed'], ['Dr. Mahbuba Sultana', 14, 30, 'Botox Consultation', 'completed'], ['Dr. Anik Rahman', 17, 0, 'PRP Hair Therapy', 'completed']];
    const busy = new Set((await findAll('appointments', r => String(r.payload.dateTime || '').startsWith(day(-1)), A)).map(r => `${r.payload.customer}|${r.payload.doctor}`));
    for (const [i, [doctor, h, m, service, st]] of Y.entries()) {
      const from = (doctor === DOC.name ? mine : byDoc(doctor).length ? byDoc(doctor) : ppl).filter(p => !busy.has(`${p.name}|${doctor}`));
      const p = pick(from.length ? from : ppl, i + 4);
      if (!p) continue;
      busy.add(`${p.name}|${doctor}`);
      await mk('appointments', { customer: p.name, patient: p.name, patientId: p.patientCode, phone: p.phone || phone(i + 900), age: p.age || 30, email: p.email, doctor, service, dateTime: at(-1, h, m), source: pick(['Phone', 'Walk-in', 'Website', 'CRM'], i),
        room: pick(['Room 1', 'Room 2', 'Procedure room'], i), override: true, notes: st === 'no_show' ? 'Did not come; called twice, no answer' : 'Visit done' }, st);
    }
  }

  // ── Sixth top-up (only with --only=topup6): the leads that came with the first demo data sit at a stage but have an empty timeline.
  // Each gets the history that brought it there, in the app's own wording; an open lead ends with today's call and a follow-up tomorrow.
  if (ONLY.includes('topup6')) {
    const FLOW = ['assigned', 'contacted', 'interested', 'follow_up', 'appointment_booked', 'visited'];
    const words = (s: string) => s.replace(/_/g, ' ');
    const iso = (t: number) => new Date(t).toISOString();
    const clinic = (d: string, h: number, m: number) => Date.parse(`${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+06:00`);
    const bare = await findAll('leads', r => r.status !== 'archived' && !(Array.isArray(r.payload.activity) && r.payload.activity.length), A);
    for (const [i, l] of bare.entries()) {
      const p = l.payload as any, owner = String(p.owner || pick(agents, i)), by = owner === AG.name ? AG.email! : owner;
      const want = String((Array.isArray(p.interestedService) ? p.interestedService[0] : p.interestedService) || SV(i));
      const H: { at: string; by: string; action: string; note: string }[] = [];
      let t = new Date(l.created_at as any).getTime();
      const add = (action: string, note: string, gapH = 0, who = by) => { t = Math.min(t + gapH * 36e5, clinic(day(0), 9, 0)); H.push({ at: iso(t), by: who, action, note }); };
      add('Created', `${p.source || 'Website'} enquiry — ${want}`, 0, A.email!);
      add('Assigned', `Distributed to ${owner}`, 0.4, A.email!);
      const reach = l.status === 'converted' ? FLOW.length - 1 : l.status === 'lost' ? 1 + (i % 3) : Math.max(0, FLOW.indexOf(l.status));
      for (let k = 1; k <= reach; k++) {
        const to = FLOW[k];
        if (to === 'contacted') add('Call — Connected - Interested', `${owner} · Phone · ${3 + (i % 4)} min: Asked about the price and number of sessions for ${want}`, 20 + (i % 5));
        if (to === 'interested') add('Note', `Wants ${want}; prefers an evening slot after work`, 26);
        if (to === 'follow_up') add('Call — Connected - Needs time', `${owner} · WhatsApp · 2 min: Will confirm after talking to the family`, 30);
        if (to === 'appointment_booked') add('Call — Connected - Interested', `${owner} · Phone · 4 min: Agreed to come in for a consultation`, 22);
        if (to === 'visited') add('Note', `Came in for the consultation; the doctor explained the ${want} plan`, 40);
        add('Stage changed', `${words(FLOW[k - 1])} → ${words(to)}`, 0.2);
      }
      const patch: Record<string, any> = {};
      if (l.status === 'converted') add('Converted', `Sale — first payment received for ${want}`, 24);
      else if (l.status === 'lost') { add('Call — No answer', `${owner} · Phone · 1 min: Did not pick up after two tries`, 48); add('Marked lost', String(p.lostReason || pick(['Price too high', 'Chose another clinic', 'Not reachable'], i)), 24); }
      else {
        // still being worked on: today's call, and the next one tomorrow
        t = clinic(day(0), 10 + (i % 4), 15 * (i % 4));
        H.push({ at: iso(t), by, action: l.status === 'assigned' ? 'Call — No answer' : 'Call — Busy', note: `${owner} · Phone · 1 min: ${l.status === 'assigned' ? 'No answer, will try again' : 'Call dropped, try again'} · next call ${day(1)} ${11 + (i % 5)}:00` });
        patch.lastContactedAt = iso(t);
        if (!p.nextFollowUp || String(p.nextFollowUp).slice(0, 10) < day(0)) patch.nextFollowUp = `${day(1)}T${11 + (i % 5)}:00`;
      }
      if (DRY) { count('lead histories'); continue; }
      try { const r = await fresh('leads', l.id); if (r) { await patchRow(r, { ...patch, activity: H }, A); changed.push(l.id); count('lead histories'); } }
      catch (e: any) { failed.push(`lead history for ${p.name}: ${e.message || e}`); }
    }
  }

  // ── Seventh top-up (only with --only=topup7): a confirmed online booking is a booked client, so each one is on the Clients list (as
  // confirming now does). The first demo data left some as "Name N" with another client's phone: those get a real name, phone and email first.
  if (ONLY.includes('topup7')) {
    const lc = (s: any) => String(s || '').trim().toLowerCase().replace(/ \(new\)$/, '');
    const digits = (s: any) => String(s || '').replace(/\D/g, '').slice(-10);
    const NAMES = ['Mahiya Islam', 'Raihan Kabir', 'Sabrina Akter', 'Shathi Begum', 'Nahid Hasan', 'Farjana Yasmin', 'Tahsin Rahman', 'Lubna Akter', 'Mehnaz Kabir', 'Shuvo Das', 'Afroza Khanam', 'Saiful Islam'];
    const everyone: Row[] = [];
    for (const k of ['patients', 'leads', 'customers', 'onlinebookings', 'appointments', 'staff']) everyone.push(...await findAll(k, r => r.status !== 'archived', A));
    const taken = new Set(everyone.map(r => lc(r.payload.name || r.payload.customer || r.payload.patient)));
    const phones = new Set(everyone.map(r => digits(r.payload.phone)).filter(Boolean));
    const conf = await findAll('onlinebookings', r => r.status === 'confirmed' && !r.payload.patientId, A);
    for (const [i, b] of conf.entries()) {
      let p: Record<string, any> = { ...b.payload };
      if (/^Name \d+$/.test(String(p.name || '').trim())) {
        const name = NAMES.find(x => !taken.has(lc(x)));
        if (!name) { failed.push(`no free name left for ${p.name}`); continue; }
        taken.add(lc(name));
        let k = 950 + i; while (phones.has(digits(phone(k)))) k++;
        phones.add(digits(phone(k)));
        p = { ...p, name, phone: phone(k), email: `${name.toLowerCase().replace(/ /g, '.')}@example.com` };
        if (DRY) { console.log(`  ${b.payload.name} → ${name}`); count('online bookings renamed'); }
        else { const r = await fresh('onlinebookings', b.id); if (!r) continue; await patchRow(r, { name: p.name, phone: p.phone, email: p.email }, A, ['Details corrected', `${b.payload.name} → ${p.name}`]); changed.push(b.id); count('online bookings renamed'); }
      }
      if (DRY) { count('online booking clients'); continue; }
      const q: Record<string, any> = { customer: p.name, phone: p.phone, email: p.email || '', doctor: p.doctor || '', service: p.service || '' }, ctx = { warnings: [] as string[] };
      try {
        await ensurePatient(q, A, ctx);
        const r = await fresh('onlinebookings', b.id);
        if (r && q.patientId) { await patchRow(r, { patientId: q.patientId }, A, ['Linked to client', `${p.name} — ${q.patientId}`]); if (!changed.includes(b.id)) changed.push(b.id); count('online booking clients'); }
      } catch (e: any) { failed.push(`client for online booking ${p.name}: ${e.message || e}`); }
    }
  }

  // ── Eighth top-up (only with --only=topup8): Ashraful Alam's client card had nothing under Packages, Activities and Gift Cards.
  // Packages are sold with "Assign Package" (invoice and payment included) and sessions used with "Use session"; gift cards are sold at the
  // point of sale from three new on-sale vouchers and paid; activities are follow-ups from yesterday to the day after tomorrow.
  if (ONLY.includes('topup8')) {
    const WHO = 'Ashraful Alam';
    const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
    // packages: [package, payment method, sessions to use, what each session was]
    const PK: [string, string, number, string][] = [
      ['Hydrafacial 3-Session Pack', 'cash', 1, 'Deep cleanse and hydration'],
      ['Acne Treatment 6-Session Pack', 'card', 2, 'Blue-light and extraction'],
      ['Wellness IV Drip 3-Session Pack', 'cash', 3, 'Vitamin C and hydration drip'],
      ['Chemical Peel 6-Session Pack', 'card', 0, '']];
    for (const [pkg, method, use, what] of PK) {
      const r = await pageAct('customerpackages', 'assign', { package: pkg, customer: WHO, paymentMethod: method });
      const cp = r?.created?.[0]?.id ? await fresh('customerpackages', r.created[0].id) : null;
      if (DRY) { count('packages sold'); continue; }
      if (!cp) continue;
      count('packages sold');
      for (let k = 1; k <= use; k++) {
        if (k > 1) await wait(8500); // the app blocks two sessions on one package within a few seconds
        const now = await fresh('customerpackages', cp.id);
        if (await act('customerpackages', now, 'redeem', { note: `Session ${k}: ${what}` })) count('package sessions used');
      }
    }
    // gift cards: three vouchers on sale, each bought at the point of sale and paid
    const GC: [string, number, number, string, string, string][] = [
      ['Glow Up Gift Card', 5000, 12, 'purple', 'Any facial or skin treatment', 'cash'],
      ['Spa Day Voucher', 3000, 6, 'pink', 'Hydrafacial or a wellness drip', 'card'],
      ['Birthday Pamper Card', 10000, 12, 'orange', 'Any treatment, a birthday treat', 'cash']];
    for (const [name, amount, validityMonths, theme, description, method] of GC) {
      const have = (await findAll('giftcards', r => r.status !== 'archived' && String(r.payload.name).toLowerCase() === name.toLowerCase(), A))[0];
      if (!have) await mk('giftcards', { name, amount, validityMonths, theme, description }, 'on_sale');
      if (DRY) { count('gift cards bought'); continue; }
      try {
        const inv = await createSale(A, { customer: WHO, lines: [{ kind: 'giftcard', name }] });
        const fin = await act('invoices', inv, 'finalize');
        const paid = fin ? await act('invoices', await fresh('invoices', inv.id), 'collect_payment', { amount: Number(fin.record?.payload?.total ?? amount), method, reference: method === 'card' ? `POS-${Date.now().toString(36).toUpperCase()}` : '' }) : null;
        if (paid) count('gift cards bought');
      } catch (e: any) { failed.push(`gift card ${name} for ${WHO}: ${e.message || e}`); }
    }
    // activities: [day, hour, minute, type, title, assignee, priority, end state, outcome or note]
    const AC: [number, number, number, string, string, string, string, string, string][] = [
      [-1, 11, 0, 'Call', 'Welcome call after the first visit', AG.name!, 'medium', 'completed', 'Happy with the consultation; asked about package prices'],
      [-1, 15, 0, 'WhatsApp', 'Share Hydrafacial aftercare tips', AG.name!, 'low', 'completed', 'Aftercare tips shared; client replied with thanks'],
      [-1, 17, 30, 'Call', 'Confirm the next Hydrafacial session', AG.name!, 'medium', 'unreachable', 'Phone switched off twice'],
      [0, 9, 30, 'Email', 'Email the package price list', AG.name!, 'low', 'completed', 'Price list for acne and peel packages shared'],
      [0, 10, 30, 'Visit', 'Hydrafacial session check-in', DOC.name!, 'high', 'completed', 'Session done; skin responded well'],
      [0, 12, 0, 'Meeting', `Treatment plan review with ${DOC.name}`, DOC.name!, 'high', 'completed', 'Agreed on a six-session acne course'],
      [0, 14, 0, 'Call', 'Payment query about the gift card invoice', 'Sultana Razia', 'high', 'escalated', 'Wants the card total split into two payments'],
      [0, 18, 0, 'Call', 'Call about the acne course start date', AG.name!, 'high', 'pending', ''],
      [0, 19, 0, 'Other', 'Keep the gift cards ready at reception', 'Sultana Razia', 'medium', 'pending', ''],
      [1, 11, 0, 'WhatsApp', 'Reminder to book the first acne session', AG.name!, 'medium', 'pending', ''],
      [1, 16, 0, 'Email', 'Send the photo consent copy', AG.name!, 'low', 'pending', ''],
      [2, 10, 0, 'Recall', 'Recall: second Hydrafacial session', AG.name!, 'medium', 'pending', ''],
      [2, 15, 30, 'Meeting', 'Follow-up consult on acne progress', DOC.name!, 'high', 'pending', '']];
    for (const [d, h, m, type, title, assignee, priority, end, note] of AC) {
      const t = await mk('tasks', { title, type, relatedType: 'Customer', relatedTo: WHO, assignee, dueDate: at(d, h, m), priority });
      if (!t) continue;
      if (end === 'completed') await act('tasks', t, 'complete', { outcome: note, nextAction: '' });
      else if (end === 'unreachable') await act('tasks', t, 'unreachable', { note });
      else if (end === 'escalated') await act('tasks', t, 'escalate', {});
    }
  }

  // ── Ninth top-up (only with --only=topup9): today's end-of-day report was empty: no visit had been finished, nothing sold or
  // paid and no register opened. The front desk opens its register; the visits already past are done and paid at the desk (one
  // only in part) and the last of them, who never came, is a no-show; the client due now is checked in; two clients pay off
  // older bills; package sessions are used; a package and skin-care products are sold; an online payment waits for the gateway;
  // a double charge from an earlier day is paid back; petty cash leaves the drawer. All through the app's own actions, at the
  // time the script runs, so every record is dated today.
  if (ONLY.includes('topup9')) {
    const ref = (method: string) => ['bkash', 'nagad', 'card', 'bank_transfer'].includes(method) ? code(method === 'card' ? 'CARD-' : method === 'bank_transfer' ? 'BT-' : 'TX') : '';
    const pay = (inv: Row | null, amount: number, method: string) => amount > 0 ? act('invoices', inv, 'collect_payment', { amount, method, reference: ref(method) }) : Promise.resolve(null);
    const totalOf = async (inv: Row | null) => inv ? Number((await fresh('invoices', inv.id))?.payload.total) || 0 : 0;
    const made1 = async (key: string, r: any) => r?.created?.[0]?.id ? await fresh(key, r.created[0].id) : null;
    // the register first, so the cash taken below lands in its drawer
    const drawer = await made1('cashsessions', await pageAct('cashsessions', 'open', { register: 'Front desk 1', openingFloat: 5000 }));
    if (drawer) count('cash register opened');
    // today's appointments with a service: past ones are done, the last of them was missed, the one due now is in the clinic
    const appts = (await findAll('appointments', r => String(r.payload.dateTime || '').slice(0, 10) === TODAY && ['pending', 'confirmed'].includes(r.status) && !!r.payload.service, A))
      .sort((x, y) => String(x.payload.dateTime).localeCompare(String(y.payload.dateTime)));
    const doneBy = clinicNow(Date.now() - 45 * 6e4), dueBy = clinicNow(Date.now() + 30 * 6e4);
    const past = appts.filter(a => String(a.payload.dateTime) <= doneBy);
    const missed = past.length > 1 ? past[past.length - 1] : null;
    const visits = past.filter(a => a !== missed);
    const nowIn = appts.filter(a => String(a.payload.dateTime) > doneBy && String(a.payload.dateTime) <= dueBy).slice(0, 1);
    const ways: [string, number][] = [['cash', 1], ['card', 1], ['bkash', 0.5], ['nagad', 1]];
    for (const [i, a] of visits.entries()) {
      if (!(await act('appointments', a, 'check_in'))) continue;
      await act('appointments', a, 'start_consultation');
      await act('appointments', a, 'complete');
      const inv = await made1('invoices', await act('appointments', a, 'checkout'));
      if (!inv || !(await act('invoices', inv, 'finalize'))) continue;
      count('visits done and billed');
      const [method, share] = pick(ways, i);
      if (await pay(inv, Math.round((await totalOf(inv)) * share), method)) count(share < 1 ? 'visits paid in part' : 'visits paid');
    }
    if (missed && await act('appointments', missed, 'no_show')) count('no-shows');
    for (const a of nowIn) if (await act('appointments', a, 'check_in')) count('checked in now');
    // older bills paid at the desk, first by the clients who came in today (Account collections)
    const came = new Set([...visits, ...nowIn].map(a => String(a.payload.customer).trim().toLowerCase()));
    const owing = (await findAll('invoices', r => ['finalized', 'partially_paid', 'overdue'].includes(r.status) && Number(r.payload.balance) > 0 && String(r.payload.issueDate || r.created_at).slice(0, 10) < TODAY, A))
      .sort((x, y) => Number(came.has(String(y.payload.customer).trim().toLowerCase())) - Number(came.has(String(x.payload.customer).trim().toLowerCase())));
    for (const [i, r] of owing.slice(0, 2).entries()) { const bal = Number(r.payload.balance) || 0; if (await pay(r, i === 0 ? bal : Math.round(bal / 2), i === 0 ? 'cash' : 'card')) count('older bills paid'); }
    // package sessions used today, one each for three clients (Package redemptions)
    const left = (p: any) => Number(p.purchased || 0) + Number(p.adjustments || 0) - Number(p.redeemed || 0) - Number(p.expired || 0) - Number(p.refunded || 0);
    const seen = new Set<string>();
    const use = (await findAll('customerpackages', r => r.status === 'active' && !r.payload.awaitingPayment && left(r.payload) > 0, A))
      .filter(r => { const k = String(r.payload.customer).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 3);
    for (const cp of use) if (await act('customerpackages', cp, 'redeem', { note: `Session used at today's visit (${cp.payload.package})` })) count('package sessions used');
    // sold at the desk: a package paid by Nagad, and skin-care products paid in cash
    const pk = packages.find(p => /hydrafacial/i.test(p.name)) || packages[0];
    if (pk && await pageAct('customerpackages', 'assign', { package: pk.name, customer: P(3).name, paymentMethod: 'nagad' })) count('packages sold');
    const retail = (await findAll('products', r => r.status === 'active' && Number(r.payload.sellingPrice) > 0 && Number(r.payload.quantity) >= 3, A))
      .sort((x, y) => Number(/serum|sunscreen|cream|cleanser|moistur|lotion/i.test(y.payload.name)) - Number(/serum|sunscreen|cream|cleanser|moistur|lotion/i.test(x.payload.name))).slice(0, 2);
    if (!DRY && retail.length) {
      const sale = await createSale(A, { customer: P(8).name, lines: retail.map((g, i) => ({ kind: 'product', name: g.payload.name, quantity: i === 0 ? 2 : 1 })) }).catch((e: any) => { failed.push(`product sale: ${e.message || e}`); return null; });
      if (sale && await act('invoices', sale, 'finalize') && await pay(sale, await totalOf(sale), 'cash')) count('product sales paid');
    }
    // a consultation paid online that the gateway has not confirmed yet
    if (!DRY) {
      const s = await createSale(A, { customer: P(11).name, lines: [{ kind: 'service', name: 'Skin Consultation' }] }).catch((e: any) => { failed.push(`online sale: ${e.message || e}`); return null; });
      if (s && await act('invoices', s, 'finalize') && await act('invoices', s, 'collect_payment', { amount: await totalOf(s), method: 'online_gateway' })) count('online payments waiting');
    }
    // a consultation fee charged twice on an earlier day is paid back (Refunds, Audit corrections)
    const twice = (await findAll('invoices', r => r.status === 'paid' && Number(r.payload.paid) >= 3000 && String(r.payload.issueDate || r.created_at).slice(0, 10) < TODAY && !(r.payload.creditNotes || []).length, A))[0] || null;
    const back = await made1('refunds', await act('invoices', twice, 'request_refund', { amount: 1500, reason: 'Consultation fee charged twice by mistake' }));
    if (back && await act('refunds', back, 'approve') && await act('refunds', back, 'process')) count('refunds paid back');
    // petty cash out of the drawer
    if (drawer && await act('cashsessions', drawer, 'cash_out', { amount: 650, reason: 'Tea and snacks for waiting clients' })) count('cash taken out');
  }

  // ── VIP clients follow the clinic's own rule from the payments above; then the summary
  let vipChanged = 0;
  if (!DRY && (run('money') || run('vip') || ONLY.includes('topup9'))) vipChanged = await syncVip();
  console.log('VIP rule:', JSON.stringify(vip), DRY ? '' : `— ${vipChanged} client record(s) updated`);
  console.log('Added:', made);
  if (failed.length) { console.log(`${failed.length} step(s) did not go through:`); for (const f of failed) console.log('  -', f); }
  if (DRY) return;
  const [rows]: any = await pool.query('SELECT id,module_key FROM resource_records WHERE created_at>=? ORDER BY module_key', [startedAt]);
  const ids: Record<string, string[]> = {};
  for (const r of rows) (ids[r.module_key] ||= []).push(r.id);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  // a forced re-run keeps the earlier record and writes its own next to it
  let out = OUT_FILE; for (let n = 2; fs.existsSync(out); n++) out = OUT_FILE.replace(/\.json$/, `-run${n}.json`);
  fs.writeFileSync(out, JSON.stringify({ date: TODAY, startedAt, made, failed, ids, changed }, null, 1));
  console.log(`${rows.length} records in MySQL were added; their ids are in ${out}`);
}
main().then(() => pool.end()).catch(e => { console.error(e.message || e); pool.end(); process.exit(1); });
