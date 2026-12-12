/**
 * Puts the client of every existing appointment on the Clients (patient) list, the same way the app now does when a booking is saved.
 * An appointment whose Patient ID names no client is linked to the client with the same name and phone, or to the one client with its
 * name (an old booking's phone may be out of date); when there is none, the client is registered from the booking. A linked booking
 * also takes its client's phone, so the calendar card shows the right number. Bookings already linked to a client are left as they are.
 * What changed is written to storage/demo-data/link-booking-clients-<date>.json, so it can be undone.
 *
 * Run from apps/api:  ../../node_modules/.bin/tsx src/db/link-booking-clients.ts [--dry]
 */
import dotenv from 'dotenv'; dotenv.config();
import fs from 'fs';
import path from 'path';
import { pool } from './pool';
import { ensurePatient, findAll, patchRow } from '../services/hooks.service';
import type { Actor } from '../services/store';

const DRY = process.argv.includes('--dry');

async function main() {
  const [[u]]: any = await pool.query("SELECT id,name,email,role,branch_id FROM users WHERE role='super_admin' AND status='active' ORDER BY created_at LIMIT 1");
  if (!u) throw new Error('No active super admin to act as');
  const admin: Actor = { id: u.id, role: u.role, branchId: u.branch_id, email: u.email, name: u.name };
  const live = await findAll('patients', r => r.status !== 'archived', admin);
  const codes = new Set(live.map(r => String(r.payload.patientCode || '')));
  const loose = await findAll('appointments', r => r.status !== 'archived' && !!String(r.payload.customer || '').trim() && !codes.has(String(r.payload.patientId || '')), admin);
  console.log(`${loose.length} appointment(s) name a client who is not on the Clients list${DRY ? ' (dry run: nothing is saved)' : ''}.`);
  const done: any[] = [], skipped: string[] = [];
  for (const row of loose) {
    const b = row.payload;
    if (DRY) {
      const named = live.filter(r => String(r.payload.name).trim().toLowerCase() === String(b.customer).trim().toLowerCase());
      console.log(`  - ${b.customer} (${String(b.dateTime || '').replace('T', ' ')}): ${named.length === 1 ? `would link to ${named[0].payload.patientCode}` : named.length ? `${named.length} clients have this name: would register a new one unless the phone matches` : 'would register a new client'}`);
      continue;
    }
    const p: Record<string, any> = { ...b }, ctx = { warnings: [] as string[] };
    try { await ensurePatient(p, admin, ctx, false); }
    catch (e: any) { skipped.push(`${b.customer}: ${e.message || e}`); continue; }
    if (!p.patientId || p.patientId === b.patientId) { skipped.push(`${b.customer}: no client could be matched or registered`); continue; }
    const registered = ctx.warnings.some(w => w.startsWith('New patient registered'));
    const [client] = await findAll('patients', r => r.status !== 'archived' && r.payload.patientCode === p.patientId, admin);
    const phone = client?.payload.phone || b.phone;
    await patchRow(row, { patientId: p.patientId, patient: client?.payload.name || b.patient, phone }, admin,
      ['Linked to client', `${b.customer} — ${p.patientId}${registered ? ' (registered from this booking)' : ''}`]);
    done.push({ appointmentId: row.id, customer: b.customer, before: { patientId: b.patientId || '', phone: b.phone || '' }, after: { patientId: p.patientId, phone }, registered });
    console.log(`  - ${b.customer}: ${registered ? 'registered as' : 'linked to'} ${p.patientId}`);
  }
  if (!DRY) {
    const dir = path.join(process.cwd(), 'storage', 'demo-data');
    fs.mkdirSync(dir, { recursive: true });
    let file = path.join(dir, `link-booking-clients-${new Date().toISOString().slice(0, 10)}.json`);
    for (let n = 2; fs.existsSync(file); n++) file = file.replace(/(-run\d+)?\.json$/, `-run${n}.json`);
    fs.writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), done, skipped }, null, 1));
    console.log(`Linked ${done.filter(d => !d.registered).length} booking(s) to existing clients; registered ${done.filter(d => d.registered).length} new client(s). Record: ${path.relative(process.cwd(), file)}`);
  }
  if (skipped.length) { console.log('Not done:'); for (const s of skipped) console.log('  -', s); }
}
main().then(() => pool.end()).catch(e => { console.error(e.message || e); pool.end(); process.exit(1); });
