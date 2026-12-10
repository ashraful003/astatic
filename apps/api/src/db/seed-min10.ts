// Makes sure every screen has at least 10 demo records. Safe to run again: it only adds what is missing.
// Run: npm run db:seed:min10 -w apps/api
import dotenv from 'dotenv'; dotenv.config();
import { randomUUID } from 'crypto';
import { pool } from './pool';

const MIN = 10;
const iso = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 16);
type Gen = (i: number) => { payload: Record<string, any>; status: string };
const pick = <T,>(a: T[], i: number) => a[i % a.length];
const PHONE = (i: number) => `+88018${String(10000000 + i * 137).slice(0, 8)}`;

const GEN: Record<string, Gen> = {
  branches: i => ({ status: 'active', payload: { name: `Revere ${pick(['Dhanmondi', 'Uttara', 'Banani', 'Mirpur', 'Chattogram', 'Sylhet', 'Rajshahi', 'Khulna'], i)} Branch`, code: `REV-B${100 + i}`, phone: PHONE(i), email: `branch${100 + i}@demo.revere.local`, address: `House ${i + 20}, Road ${i + 4}, Bangladesh`, manager: pick(['Dr. Samira Chowdhury', 'Dr. Tanvir Ahmed', 'Nusrat Jahan'], i), timezone: 'Asia/Dhaka', openingHours: 'Sat–Thu 10:00–20:00', holidays: 'Fri', services: ['Hydrafacial', 'Chemical Peel', 'Laser Hair Removal'], invoicePrefix: `B${i + 10}`, status: 'active' } }),
  automations: i => ({ status: 'active', payload: { name: pick(['Birthday greeting', 'No-show follow-up', 'Package expiry reminder', 'Review request after visit', 'Lead not contacted in 24h', 'Invoice overdue reminder', 'Welcome new customer'], i) + ` (${i + 1})`, trigger: pick(['customer_birthday', 'appointment_no_show', 'package_expiring', 'appointment_completed', 'lead_created', 'invoice_overdue'], i), conditions: [], delayMinutes: 30 * (i + 1), actionType: pick(['notify', 'create_task', 'send_message'], i), actionTarget: pick(['receptionist', 'Follow-up call', 'WhatsApp'], i), stopCondition: `Stop Condition ${i + 3}`, frequencyCapPerDay: 100, quietHours: '22:00-07:00', version: 1, lastRunAt: iso(i), status: 'active' } }),
  socialaccounts: i => ({ status: 'disconnected', payload: { platform: pick(['Facebook Lead Ads', 'Messenger', 'Instagram DM', 'WhatsApp', 'Instagram', 'Facebook Lead Ads'], i), accountName: `Revere ${pick(['Skin', 'Hair', 'Laser', 'Wellness', 'Beauty', 'Clinic'], i)} Page`, accountId: '', pageId: `Page Id ${i + 10}`, wabaId: `Waba Id ${i + 10}`, phoneNumber: PHONE(i), verifyToken: `rv_${randomUUID().replace(/-/g, '').slice(0, 17)}`, webhookStatus: 'not_subscribed', lastSync: iso(i), lastEventAt: iso(i), permissionStatus: 'Not connected', lastError: '', simulated: true, status: 'disconnected' } }),
  jobs: i => ({ status: pick(['success', 'failed', 'success', 'running'], i), payload: { jobName: pick(['Nightly backup', 'Reminder SMS batch', 'Report export', 'Stock level check', 'Sync Meta metrics', 'Cleanup temp files'], i) + ` #${i + 1}`, type: 'background', error: i % 4 === 1 ? 'Timeout' : '', attempts: 1 + (i % 3), lastRunAt: iso(i), status: pick(['success', 'failed', 'success', 'running'], i) } }),
  segments: i => ({ status: 'active', payload: { name: pick(['Inactive 90 days', 'High spenders', 'Birthday this month', 'Package holders', 'New this month', 'Laser clients', 'Hair clients'], i) + ` ${i + 1}`, type: pick(['Dynamic', 'Static'], i), rule: pick(['last_visit>90d', 'spend>50000', 'birthday=this_month', 'has_package=true'], i), members: 5 + i * 3, refreshedAt: iso(i), status: 'active' } }),
  servicecategories: i => ({ status: 'active', payload: { name: pick(['Hair', 'Laser', 'Body', 'Injectables', 'Wellness', 'Dental', 'Nails', 'Massage'], i) + (i >= 8 ? ` ${i}` : ''), description: `Demo description note ${i + 20}`, status: 'active' } }),
  suppliers: i => ({ status: 'active', payload: { name: pick(['Aesthetic Supplies Ltd', 'PharmaLink BD', 'Glow Labs Trading', 'SkinPro Importers', 'Dhaka Medical Traders', 'CareLine Distributors'], i) + ` ${i + 1}`, contactPerson: pick(['Rafiq Hasan', 'Maliha Rahman', 'Imran Khan', 'Sadia Islam'], i), phone: PHONE(i + 30), email: `supplier${i + 20}@demo.revere.local`, address: `House ${i + 30}, Road ${i + 5}, Dhaka`, paymentTerms: pick(['Net 30', 'COD', 'Net 15', 'Net 45'], i), notes: `Demo notes note ${i + 20}`, status: 'active' } }),
  automationruns: i => ({ status: pick(['success', 'skipped', 'failed'], i), payload: { rule: pick(['Low stock alert', 'New lead — notify owner', 'Birthday greeting', 'No-show follow-up'], i), event: pick(['low_stock', 'lead_created', 'customer_birthday', 'appointment_no_show'], i), recordRef: `seed:${i + 30}`, outcome: pick(['success', 'skipped', 'failed'], i), detail: pick(['Seed history', 'Quiet hours', 'Provider error'], i), ranAt: iso(i), status: pick(['success', 'skipped', 'failed'], i) } }),
  expensecategories: i => ({ status: 'active', payload: { name: pick(['Marketing', 'Salaries', 'Supplies', 'Maintenance', 'Software', 'Travel', 'Insurance', 'Training'], i) + (i >= 8 ? ` ${i}` : ''), description: `Demo description note ${i + 20}`, status: 'active' } }),
  tags: i => ({ status: 'active', payload: { name: pick(['Hair', 'Laser', 'New client', 'Referral', 'Corporate', 'Priority', 'Seasonal', 'Follow-up'], i) + (i >= 8 ? ` ${i}` : ''), color: pick(['#17343B', '#258653', '#B8860B', '#8B3A62', '#2F5D8A'], i), usage: 0, status: 'active' } }),
  templates: i => ({ status: 'active', payload: { name: pick(['Payment receipt', 'Birthday wish', 'Review request', 'Package expiry', 'Welcome message', 'Offer announcement'], i) + ` ${i + 1}`, channel: pick(['WhatsApp', 'SMS', 'Email'], i), category: pick(['Appointment', 'Marketing', 'Billing', 'Feedback'], i), language: 'English', subject: pick(['Thank you', 'Special offer', 'Your receipt'], i), body: 'Hello {{name}}, thank you for choosing {{clinic}}.', providerApproval: pick(['Approved', 'Not required'], i), status: 'active' } }),
  webhookevents: i => ({ status: pick(['processed', 'received', 'ignored', 'duplicate', 'failed'], i), payload: { platform: pick(['facebook', 'messenger', 'instagram', 'whatsapp'], i), eventType: pick(['leadgen', 'message', 'comment', 'status'], i), eventKey: `evt_demo_${1000 + i}`, signatureValid: true, outcome: pick(['processed', 'received', 'ignored', 'duplicate', 'failed'], i), detail: 'Demo webhook event', payload: '{"demo":true}', receivedAt: iso(i) } }),
  integrationlogs: i => ({ status: 'logged', payload: { platform: pick(['facebook', 'messenger', 'instagram', 'whatsapp'], i), level: pick(['info', 'warn', 'error'], i), action: pick(['connect', 'sync', 'send_message', 'refresh_token'], i), message: pick(['Account connected (demo)', 'Sync finished', 'Message queued', 'Token refresh skipped'], i), detail: 'Demo log entry', at: iso(i) } }),
};

async function main() {
  const [b]: any = await pool.query('SELECT id FROM branches LIMIT 1');
  const branchId = b[0]?.id ?? null;
  const [u]: any = await pool.query("SELECT id FROM users WHERE email='admin@revere.local' LIMIT 1");
  const by = u[0]?.id ?? null;
  for (const [key, gen] of Object.entries(GEN)) {
    const [c]: any = await pool.query('SELECT COUNT(*) n FROM resource_records WHERE module_key=?', [key]);
    const have = Number(c[0].n);
    let added = 0;
    for (let i = have; i < MIN; i++) {
      const { payload, status } = gen(i);
      await pool.query('INSERT INTO resource_records(id,module_key,branch_id,payload,status,created_by,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
        [randomUUID(), key, branchId, JSON.stringify(payload), status, by, by, new Date(Date.now() - i * 864e5), new Date(Date.now() - i * 864e5)]);
      added++;
    }
    if (added) console.log(`${key}: ${have} -> ${have + added}`);
  }
  console.log('Every screen now has at least', MIN, 'records.');
  await pool.end();
}
main().catch(e => { console.error(e); process.exit(1); });
