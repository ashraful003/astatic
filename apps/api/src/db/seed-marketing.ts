// Adds data for the Marketing, Money and Activities screens (gift cards, loyalty, promotions, referrals,
// activity boards, capture forms, review replies). Safe to run again: it only fills what is empty.
// Run: npm run db:seed:marketing -w apps/api
import dotenv from 'dotenv'; dotenv.config();
import { randomUUID } from 'crypto';
import { pool } from './pool';
import { clinicToday } from '../services/clock';

const BY = 'admin@revere.local';
const TODAY = clinicToday();
const day = (n: number) => new Date(Date.parse(TODAY + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
let seed = 20261202;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ri = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];

let branchId = ''; let adminId: string | null = null; const added: Record<string, number> = {};
async function rows(key: string) {
  const [r]: any = await pool.query('SELECT id,status,payload FROM resource_records WHERE module_key=?', [key]);
  return r.map((x: any) => ({ id: x.id, status: x.status, p: typeof x.payload === 'string' ? JSON.parse(x.payload) : x.payload }));
}
async function insert(key: string, p: Record<string, any>, status: string, daysAgo = 0) {
  const at = new Date(Date.now() - daysAgo * 864e5 - ri(0, 36e6));
  const payload = { ...p, status, activity: [{ at: at.toISOString(), by: BY, action: 'Created', note: '' }] };
  await pool.query('INSERT INTO resource_records(id,module_key,branch_id,payload,status,created_by,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
    [randomUUID(), key, branchId, JSON.stringify(payload), status, adminId, adminId, at, at]);
  added[key] = (added[key] || 0) + 1;
}
const GOOD = ['Very professional team and a spotless clinic. My skin looks great.', 'The doctor explained every step clearly. Highly recommended.', 'Loved the results after the first session. Staff were so kind.', 'Quick booking, no waiting and a really caring doctor.'];
const OK = ['Good treatment but I had to wait a little at reception.', 'Results are fine so far. Hoping for more improvement after the next session.', 'Nice clinic. Pricing could be clearer before the session.'];
const BAD = ['Waited more than an hour past my appointment time.', 'The treatment did not give the result I was promised.', 'Hard to reach the front desk on the phone. Needs improvement.'];
const REPLY = ['Thank you for your kind words. We look forward to seeing you again.', 'Thank you for the feedback. We are sorry about the wait and have spoken with our front desk team.', 'We appreciate you taking the time to share this. Our manager will call you shortly.'];

async function main() {
  const [b]: any = await pool.query('SELECT id FROM branches LIMIT 1'); branchId = b[0]?.id;
  if (!branchId) throw new Error('No branch found — run npm run db:seed first.');
  const [a]: any = await pool.query('SELECT id FROM users WHERE email=?', [BY]); adminId = a[0]?.id || null;
  const customers = (await rows('customers')).filter((r: any) => r.status !== 'archived').map((r: any) => String(r.p.name));
  const staff = (await rows('staff')).map((r: any) => String(r.p.name)).filter(Boolean);
  const services = (await rows('services')).filter((r: any) => r.status !== 'archived').map((r: any) => String(r.p.name));
  if (!customers.length) throw new Error('No customers found — run npm run db:seed first.');
  const person = () => pick(customers);

  if (!(await rows('giftcards')).length) {
    const cards: [string, number, number, string, string, string][] = [
      ['Birthday Treat Gift Card', 1500, 12, 'orange', 'on_sale', 'A small treat for a special day.'],
      ['Spa Day Gift Card', 3000, 12, 'purple', 'on_sale', 'A relaxing day of skin care.'],
      ['With Love Gift Card', 5000, 12, 'blue', 'on_sale', 'Share the glow with someone you love.'],
      ['Bridal Glow Voucher', 10000, 6, 'pink', 'on_sale', 'Pre-wedding skin and hair care.'],
      ['Hair Fall Care Voucher', 8000, 6, 'green', 'on_sale', 'A course of hair therapy sessions.'],
      ['Eid Special Voucher', 2500, 3, 'orange', 'not_on_sale', 'Seasonal voucher for the Eid offer.'],
      ['Standard Voucher', 2000, 12, 'purple', 'on_sale', 'Spend it on any service.'],
      ['Premium Laser Voucher', 15000, 12, 'blue', 'not_on_sale', 'Laser sessions for hair and skin.']];
    let n = 1;
    for (const [name, amount, validityMonths, theme, status, description] of cards)
      await insert('giftcards', { name, amount, validityMonths, theme, description, services: [], code: `GC-${String(n++).padStart(4, '0')}`, sold: ri(0, 14), redeemed: 0 }, status, ri(10, 90));
  }

  if (!(await rows('loyaltyevents')).length) {
    for (let i = 0; i < 42; i++) {
      const earned = rnd() > 0.28; const c = person();
      await insert('loyaltyevents', { customer: c, type: earned ? 'earned' : 'redeemed', points: earned ? ri(20, 120) : ri(40, 200), reason: earned ? pick(['Service purchase', 'Product purchase', 'Package purchase', 'Left a review', 'Referred a friend']) : pick(['Redeemed on invoice', 'Redeemed against a service']), reference: earned ? `INV-${ri(100, 160)}` : '', eventDate: day(-ri(0, 330)) }, 'posted', ri(0, 330));
    }
  }

  if (!(await rows('promotions')).length) {
    const promos: [string, string, string, number, number, number, string][] = [
      ['Winter Glow 20% off', 'WINTER20', 'percent', 20, -20, 40, 'active'], ['First visit 10% off', 'FIRST10', 'percent', 10, -90, 270, 'active'],
      ['Eid Beauty offer', 'EID500', 'amount', 500, 25, 40, 'draft'], ['Bridal season', 'BRIDE15', 'percent', 15, -120, -10, 'expired'],
      ['Friends & family', 'FRIEND5', 'percent', 5, -60, 120, 'paused'], ['Laser week', 'LASER1000', 'amount', 1000, -5, 25, 'active']];
    for (const [name, code, discountType, discountValue, from, to, status] of promos)
      await insert('promotions', { name, code, discountType, discountValue, startDate: day(from), endDate: day(to), usageLimit: 100, used: status === 'draft' ? 0 : ri(3, 60), services: [], description: `${name}. Applied at checkout with the code ${code}.` }, status, ri(5, 60));
  }

  if (!(await rows('referrals')).length) {
    const goals = ['client_created', 'first_booking', 'first_purchase'];
    for (let i = 0; i < 10; i++) {
      const st = pick(['pending', 'pending', 'qualified', 'rewarded', 'rewarded', 'void']);
      await insert('referrals', { referrer: person(), referred: `${pick(['Sadia', 'Nafisa', 'Rubel', 'Tania', 'Arif', 'Mitu', 'Imran', 'Lamia'])} ${pick(['Rahman', 'Akter', 'Hossain', 'Khan', 'Begum'])}`, referredPhone: `+88017${ri(10000000, 99999999)}`, goal: pick(goals), reward: pick([200, 300, 500]), rewardStatus: st === 'rewarded' ? 'paid' : 'pending', notes: '' }, st, ri(1, 120));
    }
  }

  if (!(await rows('activityboards')).length) {
    await insert('activityboards', { name: 'Follow-ups for the front desk', description: 'Calls, recalls and reminders the reception team owns.', groups: 3 }, 'active', 30);
    await insert('activityboards', { name: 'Marketing team to-do', description: 'Campaign tasks, content and review replies.', groups: 2 }, 'active', 20);
  }

  if (!(await rows('captureforms')).length) {
    const forms: [string, string, string, string][] = [['Website enquiry form', 'Lead form', 'Website', 'published'], ['Facebook lead ad form', 'Lead form', 'Facebook', 'published'], ['Treatment consent form', 'Consent', 'QR code', 'published'],
      ['Patient intake questionnaire', 'Questionnaire', 'Website', 'draft'], ['Post-visit feedback form', 'Feedback', 'WhatsApp', 'published']];
    for (const [name, type, channel, status] of forms)
      await insert('captureforms', { name, type, channel, fields: ri(5, 12), submissions: status === 'published' ? ri(8, 140) : 0, publicUrl: `https://forms.revere.local/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` }, status, ri(10, 80));
  }

  if(!(await rows('commissionsheets')).length){
    const sellers=[...new Set((await rows('invoices')).map((r:any)=>String(r.p.salesperson||'').trim()).filter(Boolean))];
    const team=[...new Set([...sellers,...staff])];const half=Math.ceil(sellers.length/2)||1;
    await insert('commissionsheets',{name:'Standard 5%',rate:5,appliesTo:['Services','Products','Packages'],members:team.slice(half),notes:'Default rate for the front desk and support team.'},'active',40);
    await insert('commissionsheets',{name:'Senior practitioners 10%',rate:10,appliesTo:['Services','Packages'],members:team.slice(0,half),notes:'Higher rate for doctors and senior therapists.'},'active',40);
    await insert('commissionsheets',{name:'No commission',rate:0,appliesTo:[],members:[],notes:'Team members on this sheet do not earn sales commission.'},'inactive',40);
  }

  if (!(await rows('ads')).length) {
    const ads: [string, string, string, number, number, string][] = [
      ['Winter glow facial — Facebook leads', 'Facebook', 'Leads', 30000, 21400, 'active'], ['Laser hair removal — Instagram reels', 'Instagram', 'Bookings', 45000, 38250, 'active'],
      ['Bridal package — Google search', 'Google', 'Leads', 60000, 12000, 'paused'], ['Hair fall clinic — Facebook', 'Facebook', 'Leads', 25000, 25000, 'ended'],
      ['Clinic awareness — YouTube', 'YouTube', 'Awareness', 20000, 0, 'draft'], ['Skin consultation offer — Instagram', 'Instagram', 'Bookings', 18000, 9100, 'active']];
    for (const [name, platform, objective, budget, spent, status] of ads) {
      const clicks = Math.round(spent / ri(9, 18)); const leads = Math.round(clicks * (ri(6, 14) / 100));
      await insert('ads', { name, platform, objective, budget, spent, impressions: clicks * ri(18, 40), clicks, leads, startDate: day(-ri(10, 60)), endDate: day(ri(5, 40)), creative: 'Before-and-after photos with a book-now button.' }, status, ri(5, 60));
    }
  }

  if (!(await rows('recipes')).length) {
    const prods = (await rows('products')).filter((r: any) => r.status !== 'archived').map((r: any) => String(r.p.name));
    if (prods.length >= 3) {
      const out = prods.slice(0, 3);
      await insert('recipes', { name: `${out[0]} — house blend`, outputProduct: out[0], outputQty: 10, ingredients: prods.slice(3, 6), method: 'Mix the ingredients in a clean container, rest for ten minutes, then fill and label.' }, 'active', 30);
      await insert('recipes', { name: `${out[1]} — travel pack`, outputProduct: out[1], outputQty: 20, ingredients: prods.slice(4, 7), method: 'Portion into travel sachets and seal.' }, 'active', 25);
      await insert('recipes', { name: `${out[2]} — post-care kit`, outputProduct: out[2], outputQty: 5, ingredients: prods.slice(5, 8), method: 'Assemble the kit in a branded box.' }, 'inactive', 20);
    }
  }
  if (!(await rows('productionruns')).length) {
    const rec = (await rows('recipes')).filter((r: any) => r.status === 'active');
    for (const r of rec) {
      await insert('productionruns', { recipe: r.p.name, outputProduct: r.p.outputProduct, quantity: r.p.outputQty, location: 'Revere Main Branch', runDate: day(ri(1, 6)), notes: '' }, 'planned', ri(0, 5));
    }
  }

  if (!(await rows('membershipplans')).length) {
    await insert('membershipplans', { name: 'Silver Glow', tier: 'Silver', price: 5000, durationMonths: 12, points: 500, benefits: '5% off every service, birthday treatment, priority booking.' }, 'active', 40);
    await insert('membershipplans', { name: 'Gold Radiance', tier: 'Gold', price: 12000, durationMonths: 12, points: 1500, benefits: '10% off every service, one free facial each quarter, priority booking.' }, 'active', 38);
    await insert('membershipplans', { name: 'Platinum Elite', tier: 'Platinum', price: 25000, durationMonths: 12, points: 4000, benefits: '15% off every service, monthly complimentary treatment, private suite, concierge booking.' }, 'active', 36);
  }

  // Reviews: make each comment match its star rating, answer some, hide a couple, and give them an owner
  const fb = (await rows('feedback')).filter((r: any) => !r.p.toneFixed);
  let i = 0;
  for (const r of fb) {
    const rating = Number(r.p.rating) || 5; const pool_ = rating >= 4 ? GOOD : rating === 3 ? OK : BAD;
    const p = { ...r.p, comment: pool_[i % pool_.length], toneFixed: true, assignedTo: r.p.assignedTo || pick(staff.length ? staff : ['Reception']) };
    let status = r.status;
    if (r.status === 'new' && i % 4 === 1) { p.reply = REPLY[i % REPLY.length]; p.respondedBy = p.assignedTo; status = 'replied'; }
    if (i % 11 === 7) status = 'hidden';
    p.status = status;
    await pool.query('UPDATE resource_records SET payload=?, status=? WHERE id=?', [JSON.stringify(p), status, r.id]);
    i++;
  }
  const live = (await rows('feedback')).filter((r: any) => r.status !== 'archived').length;
  for (let k = live; k < 26; k++) {
    const rating = pick([5, 5, 5, 4, 4, 3, 2, 1]); const pool_ = rating >= 4 ? GOOD : rating === 3 ? OK : BAD;
    await insert('feedback', { customer: person(), rating, comment: pick(pool_), branch: 'Revere Main Branch', service: services.length ? pick(services) : '', doctor: '', source: pick(['Google', 'Facebook', 'In-clinic', 'Instagram', 'Website']), respondedBy: '', toneFixed: true, assignedTo: pick(staff.length ? staff : ['Reception']) }, 'new', ri(0, 60));
  }

  console.log('Added:', added, fb.length ? `· updated ${fb.length} reviews` : '');
  await pool.end();
}
main().catch(e => { console.error(e); process.exit(1); });
