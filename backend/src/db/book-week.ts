// Fills every doctor's calendar for the next 7 days, 9:00 AM – 9:00 PM, in 30-minute appointments.
// Clients are taken in turn from the active client list; each doctor gets one of their own services.
// Slots a doctor already has booked are left alone. No notifications are sent (rows are written directly).
// Run: npx tsx src/db/book-week.ts   (add --dry to only count)
import dotenv from 'dotenv'; dotenv.config();
import { randomUUID } from 'crypto';
import { pool } from './pool';
import { clinicToday, clinicNow } from '../services/clock';

const DRY = process.argv.includes('--dry');
const BY = 'admin@revere.local';
const SLOT = 30, START = 9 * 60, END = 21 * 60, DAYS = 7;
const pad = (n: number) => String(n).padStart(2, '0');
const addDay = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const ageOf = (dob: string) => { const t = Date.parse(dob); if (isNaN(t)) return 0; return Math.floor((Date.now() - t) / (365.25 * 864e5)); };

async function rows(key: string) {
  const [r]: any = await pool.query('SELECT id,branch_id,status,payload FROM resource_records WHERE module_key=?', [key]);
  return r.map((x: any) => ({ id: x.id, branch: x.branch_id, status: x.status, p: typeof x.payload === 'string' ? JSON.parse(x.payload) : x.payload }));
}

async function main() {
  const [[admin]]: any = await pool.query('SELECT id FROM users WHERE email=?', [BY]);
  const [[mainBranch]]: any = await pool.query('SELECT id FROM branches ORDER BY created_at LIMIT 1');
  const branches: any[] = (await pool.query('SELECT id,name FROM branches'))[0] as any;
  const doctors = (await rows('staff')).filter((s: any) => s.status !== 'archived' && String(s.p.role).toLowerCase() === 'doctor' && s.status !== 'inactive');
  const patients = (await rows('patients')).filter((p: any) => p.status === 'active' && p.p.name && p.p.phone);
  const services = (await rows('services')).filter((s: any) => s.status !== 'archived').map((s: any) => String(s.p.name));
  const appts = (await rows('appointments')).filter((a: any) => !['cancelled', 'no_show', 'archived'].includes(a.status));
  if (!doctors.length || !patients.length) throw new Error('Need at least one doctor and one active client.');

  const today = clinicToday(), now = clinicNow();
  const busy = new Map<string, [number, number][]>();
  for (const a of appts) {
    const dt = String(a.p.dateTime || ''); if (dt.length < 16) continue;
    const k = `${a.p.doctor}|${dt.slice(0, 10)}`; const m = Number(dt.slice(11, 13)) * 60 + Number(dt.slice(14, 16));
    busy.set(k, [...(busy.get(k) || []), [m, m + (Number(a.p.duration) || SLOT)]]);
  }

  let pi = 0, made = 0, skipped = 0; const per: Record<string, number> = {};
  const batch: any[][] = [];
  for (let d = 0; d < DAYS; d++) {
    const date = addDay(today, d);
    for (const doc of doctors) {
      const name = String(doc.p.name);
      const own = (Array.isArray(doc.p.services) ? doc.p.services : []).filter((s: string) => services.includes(s));
      const pool2 = own.length ? own : services;
      const branchId = branches.find((b: any) => b.name === doc.p.branch)?.id || doc.branch || mainBranch.id;
      for (let m = START; m + SLOT <= END; m += SLOT) {
        const dt = `${date}T${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
        if (dt <= now) continue;
        if ((busy.get(`${name}|${date}`) || []).some(([s, e]) => m < e && m + SLOT > s)) { skipped++; continue; }
        const pt = patients[pi++ % patients.length];
        const service = pool2[(pi + d) % pool2.length];
        const at = new Date().toISOString();
        const payload = {
          customer: pt.p.name, patientId: pt.p.patientCode || pt.id, age: Number(pt.p.age) || ageOf(pt.p.dateOfBirth) || 30, phone: pt.p.phone, area: '', email: pt.p.email || '',
          doctor: name, service, patient: pt.p.name, branch: doc.p.branch || '', dateTime: dt, duration: SLOT, source: 'CRM', notes: '', status: 'confirmed',
          activity: [{ at, by: BY, action: 'Created', note: 'Week booking' }],
        };
        batch.push([randomUUID(), 'appointments', branchId, JSON.stringify(payload), 'confirmed', admin?.id || null, admin?.id || null]);
        made++; per[name] = (per[name] || 0) + 1;
      }
    }
  }
  console.log(`From ${now} to ${addDay(today, DAYS - 1)} 21:00 · doctors: ${doctors.length} · new: ${made} · already booked slots kept: ${skipped}`);
  console.log(per);
  if (DRY) return;
  for (let i = 0; i < batch.length; i += 200)
    await pool.query('INSERT INTO resource_records(id,module_key,branch_id,payload,status,created_by,updated_by) VALUES ?', [batch.slice(i, i + 200)]);
  console.log(`Saved ${batch.length} appointments.`);
}
main().then(() => pool.end()).catch(e => { console.error(e.message || e); pool.end(); process.exit(1); });
