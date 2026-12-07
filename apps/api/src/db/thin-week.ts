// 1) Removes 70% of each day's appointments for the next 7 days, taken only from the bulk "Week booking" ones
//    (appointments that existed before stay). 2) Sets every doctor available 9:00 AM – 9:00 PM, every day:
//    old "available" schedule rows are archived (not deleted) and one 09:00–21:00 row per weekday is added.
// Run: npx tsx src/db/thin-week.ts   (add --dry to only count)
import dotenv from 'dotenv'; dotenv.config();
import { randomUUID } from 'crypto';
import { pool } from './pool';
import { clinicToday } from '../services/clock';

const DRY = process.argv.includes('--dry');
const BY = 'admin@revere.local';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const addDay = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
let seed = 20261206;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

async function rows(key: string) {
  const [r]: any = await pool.query('SELECT id,branch_id,status,payload FROM resource_records WHERE module_key=?', [key]);
  return r.map((x: any) => ({ id: x.id, branch: x.branch_id, status: x.status, p: typeof x.payload === 'string' ? JSON.parse(x.payload) : x.payload }));
}

async function main() {
  const today = clinicToday(), last = addDay(today, 6);
  const appts = (await rows('appointments')).filter((a: any) => !['cancelled', 'no_show', 'archived'].includes(a.status) && String(a.p.dateTime).slice(0, 10) >= today && String(a.p.dateTime).slice(0, 10) <= last);
  const remove: string[] = [];
  for (let d = 0; d < 7; d++) {
    const day = addDay(today, d);
    const all = appts.filter((a: any) => String(a.p.dateTime).slice(0, 10) === day);
    const bulk = all.filter((a: any) => (a.p.activity || []).some((x: any) => x.note === 'Week booking'));
    const n = Math.min(bulk.length, Math.round(all.length * 0.7));
    const shuffled = bulk.map((a: any) => [rnd(), a] as const).sort((x: any, y: any) => x[0] - y[0]).map((x: any) => x[1]);
    remove.push(...shuffled.slice(0, n).map((a: any) => a.id));
    console.log(`${day}: ${all.length} booked → remove ${n} → ${all.length - n} left`);
  }

  const doctors = (await rows('staff')).filter((s: any) => s.status !== 'archived' && s.status !== 'inactive' && String(s.p.role).toLowerCase() === 'doctor');
  const names = doctors.map((d: any) => String(d.p.name));
  const oldAvail = (await rows('schedules')).filter((s: any) => s.status === 'active' && s.p.type === 'available' && names.includes(String(s.p.doctor)));
  console.log(`Doctors: ${names.join(', ')} · old availability rows to archive: ${oldAvail.length} · new rows: ${names.length * 7}`);
  if (DRY) return;

  const [[admin]]: any = await pool.query('SELECT id FROM users WHERE email=?', [BY]);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (let i = 0; i < remove.length; i += 300) await conn.query('DELETE FROM resource_records WHERE module_key=? AND id IN (?)', ['appointments', remove.slice(i, i + 300)]);
    const at = new Date().toISOString();
    for (const s of oldAvail) {
      const p = { ...s.p, status: 'archived', activity: [{ at, by: BY, action: 'Archived', note: 'Replaced by 09:00–21:00 every day' }, ...(s.p.activity || [])] };
      await conn.query('UPDATE resource_records SET status=?,payload=?,updated_at=NOW() WHERE id=?', ['archived', JSON.stringify(p), s.id]);
    }
    const ins: any[][] = [];
    for (const d of doctors) for (const day of DAYS) {
      const p = { doctor: d.p.name, type: 'available', day, startTime: '09:00', endTime: '21:00', slotMinutes: 30, branch: d.p.branch || '', reason: '', status: 'active', activity: [{ at, by: BY, action: 'Created', note: 'Available 9 AM – 9 PM' }] };
      ins.push([randomUUID(), 'schedules', d.branch, JSON.stringify(p), 'active', admin?.id || null, admin?.id || null]);
    }
    await conn.query('INSERT INTO resource_records(id,module_key,branch_id,payload,status,created_by,updated_by) VALUES ?', [ins]);
    await conn.commit();
    console.log(`Removed ${remove.length} appointments · archived ${oldAvail.length} old hours · added ${ins.length} new hours.`);
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}
main().then(() => pool.end()).catch(e => { console.error(e.message || e); pool.end(); process.exit(1); });
