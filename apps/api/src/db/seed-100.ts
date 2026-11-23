// Tops every screen up to at least 100 records in MySQL (resource_records).
// Safe to run again: it only adds what is missing. Run: npm run db:seed:100 -w apps/api
import dotenv from 'dotenv'; dotenv.config();
import { randomUUID } from 'crypto';
import { pool } from './pool';
import { clinicToday } from '../services/clock';

const N = 100;
const BRANCH = 'Revere Main Branch';
const BY = 'admin@revere.local';
const SKIP_STATUS = 'archived';

// ── deterministic random ──
let seed = 20261122;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ri = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
const chance = (p: number) => rnd() < p;
const round = (v: number, step = 50) => Math.round(v / step) * step;

// ── dates in clinic time ──
const TODAY = clinicToday();
const day = (n: number) => new Date(Date.parse(TODAY + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const hm = (h: number, m = 0) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
const dt = (n: number, h = ri(10, 19), m = pick([0, 15, 30, 45])) => `${day(n)}T${hm(h, m)}`;
const num5 = (n: number) => String(n).padStart(5, '0');
const slug = (s: string) => s.toLowerCase().replace(/^dr\.\s*/, '').replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');

// ── names ──
const FEMALE = ['Ayesha', 'Fatema', 'Nusrat', 'Tahmina', 'Farhana', 'Sadia', 'Jannatul', 'Sumaiya', 'Rumana', 'Nafisa', 'Lamia', 'Mitu', 'Orpita', 'Tasnim', 'Habiba', 'Shirin', 'Anika', 'Nowshin', 'Rokeya', 'Sharmin', 'Moushumi', 'Tania', 'Mehjabin', 'Sabrina', 'Israt', 'Maliha', 'Tanjila', 'Afroza', 'Nazia', 'Raisa', 'Sanjida', 'Fariha', 'Sharmila', 'Bushra', 'Zarin', 'Samia', 'Lubna', 'Rubina', 'Kaniz', 'Mahmuda', 'Tamanna', 'Sonia', 'Shathi', 'Nadia', 'Priyanka'];
const MALE = ['Mehedi', 'Rafiq', 'Tanvir', 'Imran', 'Kamal', 'Zubayer', 'Shakib', 'Rezaul', 'Arif', 'Sabbir', 'Fahad', 'Parvez', 'Jahid', 'Tuhin', 'Rakib', 'Nayeem', 'Sohel', 'Rashed', 'Mahfuz', 'Shahriar', 'Asif', 'Rifat', 'Sajid', 'Tareq', 'Nahid', 'Rubel', 'Shuvo', 'Masud', 'Faisal', 'Saiful', 'Habib', 'Riyad', 'Ovi', 'Ashik', 'Mamun'];
const LAST = ['Rahman', 'Islam', 'Hossain', 'Ahmed', 'Akter', 'Khan', 'Chowdhury', 'Sultana', 'Begum', 'Karim', 'Hasan', 'Alam', 'Uddin', 'Siddika', 'Haque', 'Kabir', 'Mahmud', 'Zaman', 'Sarker', 'Talukder', 'Mollah', 'Bhuiyan', 'Mia', 'Das', 'Roy', 'Saha', 'Biswas', 'Parvin', 'Nahar', 'Ferdous', 'Jahan', 'Noor', 'Sheikh', 'Majumder', 'Sikder'];
const usedNames = new Set<string>();
const usedPhones = new Set<string>();
function newPerson(gender?: 'Female' | 'Male') {
  for (let t = 0; t < 5000; t++) {
    const g = gender || (chance(0.7) ? 'Female' : 'Male');
    const name = `${pick(g === 'Female' ? FEMALE : MALE)} ${pick(LAST)}`;
    if (!usedNames.has(name.toLowerCase())) { usedNames.add(name.toLowerCase()); return { name, gender: g }; }
  }
  throw new Error('ran out of names');
}
let phoneN = 0;
function newPhone() {
  for (;;) { phoneN++; const p = `+8801${pick(['3', '5', '6', '7', '8', '9'])}${String(ri(10000000, 99999999))}`; if (!usedPhones.has(p)) { usedPhones.add(p); return p; } }
}

// ── catalogue words ──
const SERVICE_BASE: [string, string, number, number][] = [
  ['Hydrafacial', 'Facial', 60, 4500], ['Oxygen Facial', 'Facial', 60, 3800], ['Gold Facial', 'Facial', 60, 3500], ['Chemical Peel', 'Skin', 45, 3500], ['Glycolic Peel', 'Skin', 45, 3000],
  ['Acne Treatment', 'Skin', 30, 2500], ['Acne Scar Treatment', 'Skin', 45, 5500], ['Microneedling', 'Skin', 45, 5500], ['Pigmentation Treatment', 'Laser', 45, 5000], ['Melasma Treatment', 'Skin', 45, 4800],
  ['Carbon Laser Peel', 'Laser', 45, 6000], ['Laser Hair Removal Underarm', 'Laser', 30, 2500], ['Laser Hair Removal Upper Lip', 'Laser', 15, 1500], ['Laser Hair Removal Back', 'Laser', 60, 9000], ['Tattoo Removal', 'Tattoo', 45, 6500],
  ['PRP Hair Therapy', 'Hair', 60, 8000], ['Hair Fall Treatment', 'Hair', 45, 4000], ['Scalp Dandruff Treatment', 'Scalp', 45, 3000], ['Hair Transplant Consultation', 'Hair', 30, 1500], ['Mesotherapy Hair', 'Hair', 45, 6000],
  ['Botox Forehead', 'Injectables', 30, 18000], ['Botox Crow\'s Feet', 'Injectables', 30, 15000], ['Dermal Filler Lips', 'Injectables', 45, 22000], ['Dermal Filler Cheeks', 'Injectables', 60, 28000], ['Skin Booster', 'Injectables', 45, 16000],
  ['Body Contouring', 'Body', 90, 12000], ['Fat Freezing', 'Slimming', 60, 14000], ['Cellulite Treatment', 'Body', 60, 7000], ['Wellness IV Drip', 'Wellness', 45, 4000], ['Glutathione IV', 'Wellness', 45, 5500],
  ['Detox Drip', 'Detox', 45, 4500], ['Under-eye Dark Circle Treatment', 'Eye care', 30, 3500], ['Lip Pigmentation Treatment', 'Lip care', 30, 3000], ['Bridal Glow Package Session', 'Bridal', 90, 9000], ['Men\'s Facial', 'Men\'s grooming', 45, 2500],
  ['Anti-aging Facial', 'Anti-aging', 60, 5000], ['HIFU Face Lift', 'Anti-aging', 90, 25000], ['Thread Lift', 'Anti-aging', 60, 30000], ['Skin Consultation', 'Consultation', 30, 1000], ['Post-procedure Care Visit', 'Post-procedure care', 30, 800],
];
const VARIANTS: [string, number, number][] = [['', 1, 1], [' – Express', 0.7, 0.6], [' – Premium', 1.4, 1.2]];
const PRODUCT_BASE: [string, string, string, number, number][] = [
  ['Hyaluronic Acid Serum', 'HAS', 'Skincare', 850, 1450], ['Niacinamide Serum', 'NIA', 'Skincare', 700, 1200], ['Vitamin C Serum', 'VTC', 'Skincare', 900, 1600], ['Retinol Night Cream', 'RNC', 'Skincare', 780, 1350], ['Ceramide Moisturizer', 'CER', 'Skincare', 650, 1150],
  ['Sunscreen SPF 50 Gel', 'SPF', 'Skincare', 420, 780], ['Tinted Sunscreen', 'TSN', 'Skincare', 520, 950], ['Salicylic Face Wash', 'SFW', 'Skincare', 300, 550], ['Gentle Cleanser', 'GCL', 'Skincare', 280, 520], ['Peptide Eye Cream', 'PEC', 'Skincare', 950, 1650],
  ['Azelaic Acid Cream', 'AZA', 'Pharmacy', 380, 690], ['Tranexamic Acid Serum', 'TXA', 'Skincare', 880, 1500], ['Kojic Acid Soap', 'KOJ', 'Skincare', 120, 250], ['Aloe Soothing Gel', 'ALO', 'Skincare', 260, 480], ['Lip Repair Balm', 'LRB', 'Skincare', 150, 320],
  ['Hair Growth Serum', 'HGS', 'Hair care', 1100, 1900], ['Biotin Shampoo', 'BSH', 'Hair care', 450, 820], ['Anti-dandruff Shampoo', 'ADS', 'Hair care', 380, 690], ['Minoxidil Solution', 'MNX', 'Pharmacy', 650, 1100], ['Scalp Tonic', 'SCT', 'Hair care', 520, 900],
  ['Biotin Supplements', 'BIO', 'Supplement', 520, 890], ['Collagen Powder', 'COL', 'Supplement', 1400, 2300], ['Zinc Supplements', 'ZNC', 'Supplement', 220, 420], ['Omega-3 Capsules', 'OMG', 'Supplement', 600, 1050], ['Glutathione Tablets', 'GLT', 'Supplement', 1500, 2500],
  ['Numbing Cream', 'NUM', 'Pharmacy', 350, 650], ['Lidocaine Gel', 'LID', 'Pharmacy', 280, 0], ['Antiseptic Solution', 'ANT', 'Pharmacy', 150, 260], ['Mupirocin Ointment', 'MUP', 'Pharmacy', 180, 340], ['Hydrocortisone Cream', 'HYC', 'Pharmacy', 160, 300],
  ['Disposable Syringe 1ml', 'SY1', 'Consumable', 5, 0], ['Disposable Syringe 3ml', 'SY3', 'Consumable', 6, 0], ['Sterile Gloves', 'GLV', 'Consumable', 180, 0], ['Gauze Pack', 'GAU', 'Consumable', 35, 0], ['Cotton Pads', 'CTP', 'Consumable', 60, 0],
  ['Microneedle Cartridge', 'MNC', 'Consumable', 300, 0], ['Laser Cooling Gel', 'LCG', 'Consumable', 450, 0], ['Ultrasound Gel', 'USG', 'Consumable', 320, 0], ['Disposable Face Masks', 'DFM', 'Consumable', 250, 0], ['Alcohol Swabs', 'ALS', 'Consumable', 90, 0],
  ['Hydrating Sheet Mask', 'HSM', 'Skincare', 120, 320], ['Clay Purifying Mask', 'CPM', 'Skincare', 340, 620], ['Peeling Solution 30%', 'PSL', 'Consumable', 1200, 0], ['PRP Kit', 'PRP', 'Consumable', 1800, 0], ['Filler Cannula 25G', 'CAN', 'Consumable', 400, 0],
];
const SIZES = ['30 ml', '50 ml', '100 ml', 'Large'];
const SUPPLIER_A = ['Apex', 'Delta', 'Sunrise', 'Meghna', 'Padma', 'Jamuna', 'Royal', 'Crescent', 'Silverline', 'Evergreen', 'Unity', 'Horizon', 'Prime', 'Metro', 'Bengal', 'Golden', 'Blue Ocean', 'Lotus', 'Star', 'Summit'];
const SUPPLIER_B = ['Medical Supplies', 'Pharma Distributors', 'Cosmetics Ltd', 'Healthcare', 'Surgicals', 'Traders', 'Beauty Imports'];
const CAT_AREA = ['Face', 'Neck', 'Scalp', 'Body', 'Underarm', 'Back', 'Hands', 'Legs', 'Lips', 'Eye area', 'Chest', 'Feet'];
const CAT_KIND = ['Care', 'Laser', 'Rejuvenation', 'Therapy', 'Aesthetics', 'Peel', 'Contouring', 'Whitening', 'Hydration'];
const EXP_AREA = ['Clinic', 'Office', 'Medical', 'Marketing', 'Staff', 'IT', 'Facility', 'Vehicle', 'Front desk', 'Laboratory'];
const EXP_KIND = ['Supplies', 'Maintenance', 'Services', 'Equipment', 'Fees', 'Travel', 'Training', 'Subscriptions', 'Repairs', 'Insurance'];
const SPECIALTY: [string, string][] = [['Dermatologist', 'Skin'], ['Aesthetic Physician', 'Injectables'], ['Cosmetic Surgeon', 'Body'], ['Trichologist', 'Hair'], ['Laser Specialist', 'Laser'], ['Wellness Physician', 'Wellness']];
const DIAG = ['Melasma', 'Acne vulgaris', 'Post-inflammatory hyperpigmentation', 'Androgenic alopecia', 'Photodamage', 'Seborrheic dermatitis', 'Telogen effluvium', 'Hirsutism', 'Dark circles', 'Dry skin (xerosis)', 'Fine lines and wrinkles', 'Rosacea'];
const SYMPTOMS = ['Dark patches on cheeks', 'Breakouts on forehead and chin', 'Hair fall for 3 months', 'Uneven skin tone', 'Dull skin', 'Itchy flaky scalp', 'Unwanted facial hair', 'Fine lines around eyes', 'Acne scars', 'Dark circles under eyes'];
const MEDS: [string, string, string][] = [['Sunscreen SPF 50 Gel', 'Apply thin layer', 'Every 3 hours in daytime'], ['Azelaic Acid Cream', 'Pea-sized amount', 'Once daily at night'], ['Minoxidil Solution 5%', '1 ml on scalp', 'Twice daily'], ['Biotin Supplements', '1 tablet', 'Once daily after meal'], ['Tranexamic Acid Serum', '2–3 drops', 'Twice daily'], ['Mupirocin Ointment', 'Apply on area', 'Three times daily'], ['Zinc Supplements', '1 tablet', 'Once daily'], ['Retinol Night Cream', 'Pea-sized amount', 'Alternate nights'], ['Ceramide Moisturizer', 'Apply generously', 'Twice daily'], ['Hydrocortisone Cream 1%', 'Thin layer', 'Twice daily for 5 days']];
const LEAD_SOURCES = ['Facebook', 'Messenger', 'Instagram', 'Website', 'WhatsApp', 'Phone Call', 'Walk-in', 'Google Maps', 'Google Ads', 'Referral'];
const CAMPAIGN_NAMES = ['Winter Glow', 'Laser Hair Free', 'Hair Fall Stop', 'Bridal Season', 'Acne Clear', 'Eid Beauty', 'Anti-aging Week', 'New Year Skin', 'Monsoon Care', 'Men\'s Grooming', 'Puja Glow', 'Valentine Lips', 'Summer Shield', 'Spotless Skin', 'Wellness Month', 'Referral Rewards', 'Student Offer', 'Corporate Care', 'Mother\'s Day', 'Detox Drive'];

type Rec = { id: string; status: string; p: Record<string, any> };
const db: Record<string, Rec[]> = {};
let branchId = '';
let adminId: string | null = null;
let added = 0;
const report: Record<string, number> = {};

async function load(key: string) {
  if (db[key]) return db[key];
  const [rows]: any = await pool.query('SELECT id,status,payload FROM resource_records WHERE module_key=?', [key]);
  db[key] = rows.map((r: any) => ({ id: r.id, status: r.status, p: typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload }));
  return db[key];
}
const live = (key: string) => (db[key] || []).filter(r => r.status !== SKIP_STATUS);
const need = (key: string, n = N) => Math.max(0, n - live(key).length);

async function insert(key: string, p: Record<string, any>, status: string, daysAgo = ri(0, 75)) {
  const id = randomUUID();
  const at = new Date(Date.now() - daysAgo * 864e5 - ri(0, 36e6));
  const payload = { ...p, status, activity: [{ at: at.toISOString(), by: BY, action: 'Created', note: '' }, ...(p.activity || [])] };
  await pool.query('INSERT INTO resource_records(id,module_key,branch_id,payload,status,created_by,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
    [id, key, branchId, JSON.stringify(payload), status, adminId, adminId, at, at]);
  (db[key] = db[key] || []).push({ id, status, p: payload });
  added++; report[key] = (report[key] || 0) + 1;
  return id;
}
const maxNo = (key: string, field: string) => (db[key] || []).reduce((m, r) => Math.max(m, Number(String(r.p[field] || '').split('-').pop()) || 0), 0);

async function main() {
  const [b]: any = await pool.query('SELECT id FROM branches WHERE name=? LIMIT 1', [BRANCH]);
  const [b2]: any = b.length ? [b] : await pool.query('SELECT id FROM branches LIMIT 1');
  branchId = b2[0]?.id; if (!branchId) throw new Error('No branch found — run npm run db:seed first.');
  const [a]: any = await pool.query('SELECT id FROM users WHERE email=?', [BY]); adminId = a[0]?.id || null;
  const [users]: any = await pool.query("SELECT name,role FROM users WHERE status='active'");

  const keys = ['servicecategories', 'expensecategories', 'suppliers', 'staff', 'services', 'pricehistory', 'packages', 'products', 'batches', 'stockmovements', 'transfers', 'purchaseorders', 'goodsreceipts',
    'patients', 'customers', 'leads', 'calllogs', 'tasks', 'campaigns', 'schedules', 'appointments', 'encounters', 'treatmentplans', 'prescriptions', 'treatmentsessions', 'consents', 'patientfiles',
    'customerpackages', 'packageledger', 'memberships', 'invoices', 'payments', 'refunds', 'expenses', 'cashsessions', 'reconciliations', 'attendance'];
  for (const k of keys) await load(k);
  for (const k of ['patients', 'customers', 'leads', 'staff']) for (const r of db[k]) { if (r.p.name) usedNames.add(String(r.p.name).replace(/^Dr\.\s*/, '').toLowerCase()); if (r.p.phone) usedPhones.add(String(r.p.phone)); }
  for (const u of users) usedNames.add(String(u.name).replace(/^Dr\.\s*/, '').toLowerCase());

  // ── Lookups: categories ──
  {
    const have = new Set(db.servicecategories.map(r => String(r.p.name).toLowerCase()));
    const cand = CAT_AREA.flatMap(x => CAT_KIND.map(y => `${x} ${y}`)).filter(n => !have.has(n.toLowerCase()));
    for (let i = 0, n = need('servicecategories'); i < n; i++) await insert('servicecategories', { name: cand[i], description: `${cand[i]} treatments` }, 'active');
  }
  {
    const have = new Set(db.expensecategories.map(r => String(r.p.name).toLowerCase()));
    const cand = EXP_AREA.flatMap(x => EXP_KIND.map(y => `${x} ${y}`)).filter(n => !have.has(n.toLowerCase()));
    for (let i = 0, n = need('expensecategories'); i < n; i++) await insert('expensecategories', { name: cand[i], description: `${cand[i]} costs` }, 'active');
  }
  // ── Suppliers ──
  {
    const have = new Set(db.suppliers.map(r => String(r.p.name).toLowerCase()));
    const cand = SUPPLIER_A.flatMap(x => SUPPLIER_B.map(y => `${x} ${y}`)).filter(n => !have.has(n.toLowerCase()));
    for (let i = 0, n = need('suppliers'); i < n; i++) {
      const c = newPerson();
      await insert('suppliers', { name: cand[i], contactPerson: c.name, phone: newPhone(), email: '', address: `${ri(1, 120)} ${pick(['Motijheel', 'Dhanmondi', 'Banani', 'Uttara', 'Mirpur', 'Tejgaon', 'Gulshan', 'Mohakhali'])}, Dhaka`, paymentTerms: pick(['Net 15', 'Net 30', 'COD', 'Net 45']), notes: '' }, chance(0.08) ? 'inactive' : 'active');
    }
  }
  const SUPPLIERS = live('suppliers').filter(r => r.status === 'active').map(r => String(r.p.name));
  const NO_EMAIL_SUPPLIERS = live('suppliers').filter(r => r.status === 'active' && !r.p.email).map(r => String(r.p.name));

  // ── Doctors (staff with role doctor) ──
  const loginDocs: string[] = users.filter((u: any) => u.role === 'doctor').map((u: any) => String(u.name)).filter((n: string) => db.staff.some(s => s.p.name === n && s.p.role === 'doctor'));
  const docCount = () => live('staff').filter(r => r.p.role === 'doctor').length;
  {
    const svcNames = live('services').map(r => String(r.p.name));
    for (let i = docCount(); i < N; i++) {
      const person = newPerson(chance(0.55) ? 'Female' : 'Male');
      const [designation, specialty] = pick(SPECIALTY);
      const name = `Dr. ${person.name}`;
      await insert('staff', {
        name, email: `${slug(name)}@revere.local`, phone: newPhone(), designation, role: 'doctor', specialty, gender: person.gender,
        qualifications: pick(['MBBS, FCPS (Dermatology)', 'MBBS, DDV', 'MBBS, MD (Dermatology)', 'MBBS, FCPS (Plastic Surgery)', 'MBBS, Diploma in Aesthetic Medicine', 'MBBS, MCPS (Skin & VD)']),
        licenseNo: `A-${ri(30000, 99999)}`, experienceYears: ri(2, 25), consultationFee: pick([800, 1000, 1200, 1500, 2000]), languages: pick(['Bangla, English', 'Bangla, English, Hindi']),
        bio: `${designation} focused on ${specialty.toLowerCase()} treatments.`, branch: BRANCH, consultationMinutes: pick([20, 30, 30, 45]),
        services: svcNames.length ? [pick(svcNames), pick(svcNames)].filter((v, k, s) => s.indexOf(v) === k) : [], joinDate: day(-ri(30, 1500)), accessRole: 'doctor',
      }, chance(0.06) ? 'on_leave' : 'active');
    }
  }
  const DOCS = live('staff').filter(r => r.p.role === 'doctor' && r.status === 'active').map(r => String(r.p.name));
  const doc = () => (loginDocs.length && chance(0.45) ? pick(loginDocs) : pick(DOCS));
  const AGENTS: string[] = users.filter((u: any) => u.role === 'call_center_agent').map((u: any) => String(u.name));
  const STAFF = live('staff').filter(r => r.p.role !== 'doctor').map(r => String(r.p.name));

  // ── Services ──
  {
    const have = new Set(db.services.map(r => String(r.p.name).toLowerCase()));
    const cand = VARIANTS.flatMap(([suf, pm, dm]) => SERVICE_BASE.map(([n, c, d, p]) => [n + suf, c, round(d * dm, 5), round(p * pm, 100)] as [string, string, number, number])).filter(s => !have.has(s[0].toLowerCase()));
    for (let i = 0, n = need('services'); i < n; i++) {
      const [name, category, duration, price] = cand[i];
      await insert('services', { name, category, description: `${name} at Revere Clinic`, duration, bufferMinutes: pick([5, 10, 15]), price, discountPercent: pick([0, 0, 0, 5, 10]), taxRate: 0, branches: [BRANCH], doctors: [doc(), doc()].filter((v, k, s) => s.indexOf(v) === k), requiresConsultation: category === 'Injectables' || category === 'Anti-aging', preparation: pick(['Arrive with clean skin', 'Avoid sun exposure 48 hours before', 'Wash hair the night before', 'No preparation needed']) }, chance(0.05) ? 'inactive' : 'active');
    }
  }
  const SVC = live('services').filter(r => r.status === 'active').map(r => ({ name: String(r.p.name), price: Number(r.p.price) || 3000, duration: Number(r.p.duration) || 30 }));
  const svc = () => pick(SVC);
  for (let i = 0, n = need('pricehistory'); i < n; i++) {
    const s = svc(); const old = round(s.price * (0.8 + rnd() * 0.15), 100); const future = chance(0.15);
    await insert('pricehistory', { service: s.name, oldPrice: old, newPrice: s.price, effectiveFrom: future ? day(ri(3, 30)) : day(-ri(5, 200)), changedBy: BY, reason: pick(['Supplier cost increase', 'Annual price review', 'Market adjustment', 'New equipment']) }, future ? 'scheduled' : 'applied');
  }
  {
    const have = new Set(db.packages.map(r => String(r.p.name).toLowerCase()));
    const cand = [3, 6, 10, 4, 8].flatMap(k => SVC.map(s => ({ s, k }))).filter(x => !have.has(`${x.s.name} ${x.k}-session pack`.toLowerCase()));
    for (let i = 0, n = need('packages'); i < n; i++) {
      const { s, k } = cand[i]; const list = s.price * k; const disc = pick([10, 15, 20]); const price = round(list * (1 - disc / 100), 50); const name = `${s.name} ${k}-Session Pack`;
      await insert('packages', { name, services: [s.name], sessions: k, listPrice: list, discountPercent: disc, price, validityDays: k <= 4 ? 90 : k <= 6 ? 180 : 365, terms: 'Non-transferable. Sessions expire after validity.', version: 1, publishedTerms: JSON.stringify({ name, sessions: k, price, version: 1 }) }, chance(0.1) ? 'draft' : 'published');
    }
  }
  const PKGS = live('packages').filter(r => r.status === 'published').map(r => r.p);

  // ── Products: Low Stock screen needs 100 at/below reorder level ──
  {
    const have = new Set(db.products.map(r => String(r.p.name).toLowerCase()));
    const skus = new Set(db.products.map(r => String(r.p.sku)));
    const cand = SIZES.flatMap((sz, si) => PRODUCT_BASE.map(p => ({ p, name: si === 0 ? p[0] : `${p[0]} ${sz}`, sku: `${p[1]}-${String(si + 1).padStart(2, '0')}` }))).filter(x => !have.has(x.name.toLowerCase()) && !skus.has(x.sku));
    const isLow = (r: Rec) => Number(r.p.reorderLevel) > 0 && Number(r.p.quantity) <= Number(r.p.reorderLevel);
    let k = 0;
    const addProduct = async (low: boolean) => {
      const { p, name, sku } = cand[k++]; const lvl = pick([10, 15, 20, 25, 30]);
      await insert('products', { name, sku, category: p[2], unit: p[2] === 'Consumable' ? 'pcs' : 'unit', quantity: low ? ri(0, lvl) : ri(lvl + 10, lvl * 6), reorderLevel: lvl, reorderQty: lvl * 3, unitCost: p[3], sellingPrice: p[4], taxRate: 0, supplier: low && NO_EMAIL_SUPPLIERS.length ? pick(NO_EMAIL_SUPPLIERS) : pick(SUPPLIERS), location: BRANCH, expiryDate: day(ri(60, 720)) }, 'active');
    };
    while (live('products').filter(isLow).length < N) await addProduct(true);
    while (need('products') > 0) await addProduct(false);
  }
  const PROD = live('products').map(r => r.p);
  // ── Batches: Expiry Alerts needs 100 expiring within 60 days ──
  {
    let bn = maxNo('batches', 'batchNo') || 1000;
    const exp60 = day(60);
    const expiring = (r: Rec) => ['available', 'blocked', 'expired'].includes(r.status) && Number(r.p.quantity) > 0 && String(r.p.expiryDate || '') <= exp60;
    while (live('batches').filter(expiring).length < N) {
      const p = pick(PROD); const past = chance(0.15);
      await insert('batches', { product: p.name, batchNo: `B2026-${num5(++bn)}`, quantity: ri(3, 60), expiryDate: past ? day(-ri(1, 20)) : day(ri(3, 60)), supplier: p.supplier, receivedDate: day(-ri(120, 300)) }, past ? 'expired' : 'available');
    }
    while (need('batches') > 0) { const p = pick(PROD); await insert('batches', { product: p.name, batchNo: `B2026-${num5(++bn)}`, quantity: ri(10, 120), expiryDate: day(ri(90, 700)), supplier: p.supplier, receivedDate: day(-ri(5, 90)) }, 'available'); }
  }
  for (let i = 0, n = need('stockmovements'); i < n; i++) {
    const p = pick(PROD); const t = pick(['receipt', 'receipt', 'sale', 'dispense', 'dispense', 'adjustment', 'return', 'damage', 'expiry']); const q = ['receipt', 'adjustment'].includes(t) ? ri(5, 60) : -ri(1, 6);
    await insert('stockmovements', { product: p.name, movementType: t, quantity: q, balanceAfter: Math.max(0, Number(p.quantity) || 0), reason: t === 'adjustment' ? 'Cycle count correction' : t === 'damage' ? 'Damaged in storage' : '', reference: `REF-${num5(ri(1000, 99999))}`, actor: BY, movedAt: dt(-ri(0, 60)) }, 'posted');
  }
  {
    let tn = maxNo('transfers', 'transferNo');
    for (let i = 0, n = need('transfers'); i < n; i++) {
      const p = pick(PROD); const s = pick(['requested', 'approved', 'dispatched', 'received', 'received', 'variance', 'cancelled']); const q = ri(3, 30);
      await insert('transfers', { transferNo: `TR-${num5(++tn)}`, product: p.name, quantity: q, fromBranch: BRANCH, toBranch: 'Revere Gulshan Branch', requestedBy: 'Parvez Alam', received: s === 'received' ? q : s === 'variance' ? q - ri(1, 2) : 0, notes: '' }, s);
    }
  }
  // ── Purchase orders: Purchase History needs 100 received / partially received ──
  {
    let po = maxNo('purchaseorders', 'poNumber');
    const mk = async (s: string) => {
      const sup = pick(SUPPLIERS); const lines = Array.from({ length: ri(1, 4) }, () => { const p = pick(PROD); const q = pick([10, 20, 30, 50, 100]); return { product: p.name, quantity: q, unitCost: Number(p.unitCost) || 100, received: s === 'received' ? q : s === 'partially_received' ? Math.floor(q / 2) : 0 }; });
      const od = -ri(5, 120);
      await insert('purchaseorders', { poNumber: `PO-${num5(++po)}`, supplier: sup, orderDate: day(od), expectedDate: day(od + ri(5, 20)), total: lines.reduce((t, l) => t + l.quantity * l.unitCost, 0), lines, emailedAt: s === 'draft' ? '' : dt(od), supplierInvoiceNo: ['received', 'partially_received'].includes(s) ? `SI-${ri(1000, 9999)}` : '', notes: '' }, s, -od);
    };
    while (live('purchaseorders').filter(r => ['received', 'partially_received'].includes(r.status)).length < N) await mk(chance(0.75) ? 'received' : 'partially_received');
    while (need('purchaseorders') > 0) await mk(pick(['draft', 'submitted', 'approved', 'ordered']));
    const recv = live('purchaseorders').filter(r => ['received', 'partially_received'].includes(r.status));
    for (let i = 0, n = need('goodsreceipts'); i < n; i++) {
      const o = recv[i % recv.length].p; const l = pick(o.lines as any[]);
      await insert('goodsreceipts', { poNumber: o.poNumber, supplier: o.supplier, product: l.product, quantity: l.received || l.quantity, batchNo: `GR-${num5(ri(1000, 99999))}`, expiryDate: day(ri(120, 720)), receivedBy: 'Parvez Alam', receivedAt: `${o.expectedDate}T${hm(ri(10, 17))}` }, 'posted');
    }
  }

  // ── Patients & customers ──
  {
    let pc = maxNo('patients', 'patientCode');
    for (let i = 0, n = need('patients'); i < n; i++) {
      const person = newPerson(); const s = svc();
      await insert('patients', {
        patientCode: `PT-${num5(++pc)}`, name: person.name, phone: newPhone(), email: `${slug(person.name)}${ri(1, 99)}@mail.demo`, dateOfBirth: `${ri(1970, 2006)}-${String(ri(1, 12)).padStart(2, '0')}-${String(ri(1, 28)).padStart(2, '0')}`,
        gender: person.gender, address: `House ${ri(1, 99)}, Road ${ri(1, 30)}, ${pick(['Dhanmondi', 'Gulshan', 'Banani', 'Uttara', 'Mirpur', 'Mohammadpur', 'Bashundhara', 'Baridhara', 'Lalmatia'])}, Dhaka`,
        leadSource: pick([...LEAD_SOURCES, 'Other']), interestedService: [s.name], assignedDoctor: doc(), medicalHistory: pick(['No significant history', 'No significant history', 'Hypertension (controlled)', 'Diabetes type 2', 'Thyroid (on medication)', 'Asthma']),
        allergies: pick(['None known', 'None known', 'None known', 'Penicillin', 'Sulfa drugs', 'Latex']), alerts: chance(0.1) ? pick(['Keloid tendency', 'Pregnant', 'On blood thinners']) : '', bloodGroup: pick(['A+', 'B+', 'O+', 'AB+', 'A-', 'B-', 'O-']),
        emergencyContact: newPhone(), registeredAt: dt(-ri(1, 120)),
      }, chance(0.05) ? 'inactive' : 'active');
    }
  }
  const PATS = live('patients').map(r => r.p);
  const pat = () => pick(PATS);
  {
    const have = new Set(db.customers.map(r => String(r.p.name).toLowerCase()));
    const pool2 = PATS.filter(p => !have.has(String(p.name).toLowerCase()));
    for (let i = 0, n = need('customers'); i < n; i++) {
      const p = pool2[i] || { ...newPerson(), phone: newPhone() };
      await insert('customers', { name: p.name, phone: p.phone, email: `${slug(p.name)}@mail.demo`, source: pick(LEAD_SOURCES), branchVisits: ri(1, 12), tags: [pick(['Skincare', 'Wellness', 'Hair', 'Laser', 'VIP', 'Bridal'])], vip: chance(0.15), lifetimeValue: round(ri(0, 120000), 100), marketingConsent: chance(0.8), preferences: '', notes: '' }, chance(0.05) ? 'inactive' : 'active');
    }
  }
  const CUST = live('customers').map(r => r.p);

  // ── Leads & call log ──
  const CAMPS = live('campaigns').map(r => String(r.p.name));
  {
    let lc = maxNo('leads', 'leadCode');
    const OPEN = ['new', 'assigned', 'contacted', 'interested', 'follow_up', 'appointment_booked', 'visited', 'consultation_completed', 'offered'];
    for (let i = 0, n = need('leads'); i < n; i++) {
      const person = newPerson(); const s = chance(0.8) ? pick(OPEN) : pick(['converted', 'not_interested', 'no_response', 'lost']);
      const owner = s === 'new' ? '' : pick(AGENTS.length ? AGENTS : STAFF); const created = ri(0, 45);
      await insert('leads', {
        leadCode: `LD-${num5(++lc)}`, name: person.name, phone: newPhone(), email: `${slug(person.name)}${ri(1, 99)}@mail.demo`, gender: person.gender, source: pick(LEAD_SOURCES),
        campaign: CAMPS.length && chance(0.7) ? pick(CAMPS) : '', interestedService: [svc().name], priority: pick(['low', 'medium', 'medium', 'high']), score: ri(10, 95), owner,
        assignedAt: owner ? dt(-created) : '', nextFollowUp: ['converted', 'not_interested', 'lost', 'no_response'].includes(s) ? '' : dt(ri(-3, 7)), lastContactedAt: ['new', 'assigned'].includes(s) ? '' : dt(-ri(0, created)),
        lostReason: s === 'lost' ? pick(['Price', 'Chose competitor', 'Timing', 'Location too far']) : '', consent: chance(0.85), notes: '',
      }, s, created);
    }
  }
  {
    const L = live('leads').filter(r => !['new'].includes(r.status) && r.p.owner);
    const OUT: [string, string, boolean][] = [['Connected - Interested', 'Asked about price and sessions, wants consultation', true], ['No answer', 'Phone rang, no answer', false], ['Connected - Needs time', 'Wants to think, call back next week', true], ['Appointment booked', 'Booked consultation for this week', true], ['Busy', 'Line busy', false], ['Call back later', 'Asked to call in the evening', false], ['Connected - Not interested', 'Not interested right now', true]];
    for (let i = 0, n = need('calllogs'); i < n; i++) {
      const l = pick(L); const [outcome, summary, ok] = pick(OUT);
      await insert('calllogs', { lead: l.p.name, phone: l.p.phone, agent: l.p.owner, channel: pick(['Phone', 'Phone', 'WhatsApp']), outcome, tags: [], summary, durationMin: ok ? ri(1, 9) : 0, stageAfter: l.status, nextFollowUp: ok ? '' : dt(ri(1, 4)), calledAt: dt(-ri(0, 30)), leadId: l.id }, ok ? 'connected' : 'not_connected');
    }
  }
  // ── Tasks: Overdue screen needs 100 pending past due ──
  {
    const L = live('leads').filter(r => r.p.owner && !['converted', 'lost', 'not_interested'].includes(r.status));
    const mk = async (overdue: boolean) => {
      const l = pick(L); const completed = !overdue && chance(0.4);
      await insert('tasks', { title: pick(['Call back for consultation', 'Send price list', 'Confirm appointment', 'Post-treatment check', 'Package renewal reminder', 'Share before/after photos', 'Follow up on offer']), type: pick(['Call', 'Call', 'WhatsApp', 'Email']), relatedType: 'Lead', relatedTo: l.p.name, assignee: l.p.owner, dueDate: overdue ? dt(-ri(1, 20)) : dt(completed ? -ri(1, 15) : ri(1, 14)), priority: pick(['low', 'medium', 'high']), outcome: completed ? 'Spoke with customer' : '', nextAction: '', completedAt: completed ? dt(-ri(0, 10)) : '' }, completed ? 'completed' : 'pending');
    };
    const now = `${TODAY}T00:00`;
    while (live('tasks').filter(r => r.status === 'pending' && String(r.p.dueDate || '') < now).length < N) await mk(true);
    while (need('tasks') > 0) await mk(false);
  }
  for (let i = 0, n = need('campaigns'); i < n; i++) {
    const name = `${pick(CAMPAIGN_NAMES)} ${pick(['2026', 'Offer', 'Drive', 'Special', 'Week', 'Fest'])} ${ri(1, 99)}`; const budget = round(ri(10000, 150000), 500); const leads = ri(10, 250);
    const s = pick(['draft', 'scheduled', 'active', 'active', 'paused', 'completed']); const conv = Math.round(leads * (0.08 + rnd() * 0.15)); const start = ri(-90, 10);
    await insert('campaigns', { name, objective: pick(['Awareness', 'Lead generation', 'Conversion', 'Retention', 'Promotion']), channel: pick(['Facebook', 'Instagram', 'Google Ads', 'WhatsApp', 'Website', 'Email', 'SMS', 'Offline']), service: svc().name, audience: pick(['Women 20-40 Dhaka', 'Men 25-45', 'Existing customers', 'Brides-to-be', 'Students']), budget, spent: s === 'draft' || s === 'scheduled' ? 0 : round(budget * (0.3 + rnd() * 0.7), 100), leads, qualifiedLeads: Math.round(leads * 0.6), appointments: Math.round(leads * 0.3), conversions: conv, revenue: conv * round(ri(3000, 12000), 500), owner: 'Sharmin Sultana', startDate: day(start), endDate: day(start + ri(14, 60)), utmCampaign: slug(name).replace(/\./g, '_'), adId: '', landingPage: '', metricsSource: pick(['Platform-reported', 'Manual estimate']), notes: '' }, s);
  }
  // ── Doctor schedules ──
  {
    const DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'];
    const has = new Set(db.schedules.map(r => `${r.p.doctor}|${r.p.day}`));
    for (let i = 0, n = need('schedules'); i < n; i++) {
      let d = '', dy = '';
      for (let t = 0; t < 200; t++) { d = pick(DOCS); dy = pick(DAYS); if (!has.has(`${d}|${dy}`)) break; }
      has.add(`${d}|${dy}`); const st = pick([9, 10, 11, 14, 15]);
      await insert('schedules', { doctor: d, type: 'available', day: dy, startTime: hm(st), endTime: hm(Math.min(st + pick([4, 6, 8]), 21)), slotMinutes: pick([15, 20, 30]), branch: BRANCH }, 'active');
    }
  }
  // ── Appointments: Check-in Queue (today) needs 100 confirmed / checked in / with doctor ──
  {
    const busy = new Set(db.appointments.map(r => `${r.p.doctor}|${r.p.dateTime}`));
    const ROOMS = ['Room 1', 'Room 2', 'Room 3', 'Consultation room', 'Procedure room'];
    const mk = async (dayN: number, s: string) => {
      const p = pat(); const sv = svc(); let d = '', t = '';
      for (let k = 0; k < 200; k++) { d = doc(); t = `${day(dayN)}T${hm(ri(9, 19), pick([0, 15, 30, 45]))}`; if (!busy.has(`${d}|${t}`)) break; }
      busy.add(`${d}|${t}`);
      const act: any[] = [];
      if (['checked_in', 'in_progress', 'completed'].includes(s)) act.push({ at: new Date(Date.now() - ri(5, 90) * 6e4).toISOString(), by: BY, action: 'Check-in', note: '' });
      if (s === 'in_progress') act.push({ at: new Date(Date.now() - ri(1, 20) * 6e4).toISOString(), by: BY, action: 'Start consultation', note: '' });
      await insert('appointments', { customer: p.name, patient: p.name, service: sv.name, doctor: d, branch: BRANCH, dateTime: t, duration: sv.duration, source: pick(['Phone', 'Walk-in', 'Website', 'WhatsApp', 'Facebook', 'Instagram', 'CRM']), room: pick(ROOMS), cancelReason: s === 'cancelled' ? pick(['Customer request', 'Doctor unavailable', 'Feeling unwell']) : '', rescheduleHistory: [], notes: '', activity: act }, s, dayN < 0 ? -dayN + ri(1, 5) : ri(1, 14));
    };
    const inQueue = () => live('appointments').filter(r => ['confirmed', 'checked_in', 'in_progress'].includes(r.status) && String(r.p.dateTime || '').slice(0, 10) === TODAY).length;
    let queued = 0;
    while (inQueue() < N) { queued++; await mk(0, pick(['confirmed', 'confirmed', 'confirmed', 'checked_in', 'checked_in', 'in_progress'])); }
    // when today's queue was topped up, add a spread of past and upcoming visits too
    for (let i = 0; i < (queued ? 60 : 0); i++) { const n = ri(-45, 21); await mk(n, n < 0 ? pick(['completed', 'completed', 'completed', 'no_show', 'cancelled']) : pick(['pending', 'confirmed', 'confirmed'])); }
  }
  // ── Clinical ──
  {
    const mk = async (draft: boolean) => {
      const p = pat(); const d = p.assignedDoctor || doc(); const sv = svc(); const n = draft ? 0 : -ri(1, 60);
      await insert('encounters', { patient: p.name, doctor: d, appointment: '', visitDate: dt(n), symptoms: pick(SYMPTOMS), observations: pick(['Skin type III, mild pigmentation', 'Oily T-zone, active comedones', 'Diffuse thinning at crown', 'Dehydrated skin, fine lines', 'Normal skin, no active lesions']), diagnosis: draft ? '' : pick(DIAG), assessment: draft ? '' : 'Suitable for planned procedure', treatmentPlan: draft ? '' : `${sv.name} · ${ri(1, 6)} session(s)`, notes: '', amendments: [], finalizedBy: draft ? '' : BY, finalizedAt: draft ? '' : dt(n) }, draft ? 'draft' : 'finalized', -n);
    };
    while (live('encounters').filter(r => r.status === 'draft').length < N) await mk(true);
    while (need('encounters') > 0) await mk(false);
  }
  for (let i = 0, n = need('treatmentplans'); i < n; i++) {
    const p = pat(); const sessions = ri(3, 8); const done = ri(0, sessions); const s = done >= sessions ? 'completed' : done ? 'in_progress' : chance(0.1) ? 'cancelled' : 'planned';
    await insert('treatmentplans', { patient: p.name, patientCode: p.patientCode, procedure: svc().name, doctor: p.assignedDoctor || doc(), diagnosis: pick(DIAG), description: '', sessions, frequency: pick(['Every 2 weeks', 'Every 4 weeks', 'Weekly', 'Every 6 weeks']), completedSessions: done, followUpDate: day(ri(3, 45)), instructions: pick(['Avoid sun exposure for 48 hours', 'Use sunscreen daily', 'No makeup for 24 hours', 'Keep the area clean and dry']), prescription: '', notes: '' }, s);
  }
  for (let i = 0, n = need('prescriptions'); i < n; i++) {
    const p = pat(); const [m, dose, freq] = pick(MEDS);
    await insert('prescriptions', { patient: p.name, doctor: p.assignedDoctor || doc(), medicine: m, dose, frequency: freq, duration: `${ri(1, 8)} weeks`, instructions: pick(['Avoid direct sunlight', 'Stop if irritation occurs', 'Take after meals', '']) }, pick(['active', 'active', 'dispensed', 'cancelled']));
  }
  for (let i = 0, n = need('treatmentsessions'); i < n; i++) {
    const p = pat(); const fut = chance(0.35);
    await insert('treatmentsessions', { patient: p.name, procedure: svc().name, therapist: pick([...STAFF.filter(s => /Shapla|Rokeya|Mitali/.test(s)), ...DOCS.slice(0, 5)]), sessionDate: dt(fut ? ri(1, 30) : -ri(1, 60)), packageRef: '', notes: '' }, fut ? pick(['scheduled', 'pending']) : pick(['completed', 'completed', 'cancelled']));
  }
  for (let i = 0, n = need('consents'); i < n; i++) {
    const p = pat(); const s = pick(['granted', 'granted', 'granted', 'pending', 'revoked']);
    await insert('consents', { patient: p.name, type: pick(['treatment', 'photo', 'data', 'procedure']), details: 'Patient informed of risks, benefits and alternatives.', signedBy: s === 'pending' ? '' : p.name, signedAt: s === 'pending' ? '' : dt(-ri(1, 90)), expiresAt: day(ri(90, 365)) }, s);
  }
  for (let i = 0, n = need('patientfiles'); i < n; i++) {
    const p = pat(); const photo = chance(0.6);
    await insert('patientfiles', { patient: p.name, fileName: `${slug(p.name)}_${photo ? 'photo' : 'report'}_${i + 1}.${photo ? 'jpg' : 'pdf'}`, kind: photo ? 'photo' : 'document', category: photo ? pick(['Before', 'After', 'Progress']) : pick(['Lab report', 'ID', 'Consent form', 'Prescription']), treatment: svc().name, sizeKb: ri(80, 2400), mimeType: photo ? 'image/jpeg' : 'application/pdf', uploadedBy: BY }, 'active');
  }

  // ── Invoices, payments, refunds ──
  {
    let inv = maxNo('invoices', 'invoiceNo');
    for (let i = 0, n = need('invoices'); i < n; i++) {
      const p = pat(); const lines: any[] = Array.from({ length: ri(1, 3) }, () => { const s = svc(); return { description: s.name, itemType: 'service', quantity: 1, unitPrice: s.price, amount: s.price }; });
      if (chance(0.3)) { const pr = pick(PROD.filter(x => Number(x.sellingPrice) > 0)); const q = ri(1, 3); lines.push({ description: pr.name, itemType: 'product', quantity: q, unitPrice: pr.sellingPrice, amount: q * pr.sellingPrice }); }
      const subtotal = lines.reduce((t, l) => t + l.amount, 0); const discount = chance(0.25) ? round(subtotal * 0.05, 10) : 0; const total = subtotal - discount;
      const s = pick(['paid', 'paid', 'paid', 'partially_paid', 'finalized', 'draft', 'overdue']); const issue = -ri(0, 90);
      const paid = s === 'paid' ? total : s === 'partially_paid' || s === 'overdue' ? round(total / 2, 10) : 0;
      await insert('invoices', { invoiceNo: `INV-${num5(++inv)}`, customer: p.name, patient: p.name, patientCode: p.patientCode, salesperson: pick(AGENTS.length ? AGENTS : STAFF), branch: BRANCH, issueDate: day(issue), dueDate: s === 'overdue' ? day(-ri(1, 10)) : day(issue + 7), lines, subtotal, discount, tax: 0, total, paid, balance: total - paid, notes: '' }, s, -issue);
    }
    let rc = maxNo('payments', 'receiptNo');
    const paidInv = live('invoices').filter(r => Number(r.p.paid) > 0);
    const havePay = new Set(db.payments.map(r => String(r.p.invoiceNo)));
    const queue = [...paidInv.filter(r => !havePay.has(String(r.p.invoiceNo))), ...paidInv];
    for (let i = 0, n = need('payments'); i < n && queue.length; i++) {
      const v = queue[i % queue.length].p; const split = havePay.has(String(v.invoiceNo)); havePay.add(String(v.invoiceNo));
      await insert('payments', { receiptNo: `RC-${num5(++rc)}`, invoiceNo: v.invoiceNo, customer: v.customer, amount: split ? round(Number(v.paid) / 2, 10) : Number(v.paid), method: pick(['cash', 'cash', 'bkash', 'nagad', 'card', 'bank_transfer']), reference: `TX${ri(10000, 99999)}`, paidAt: `${v.issueDate}T${hm(ri(10, 19), pick([0, 30]))}`, verifiedBy: BY }, 'verified' /* the invoice already counts this money as paid */);
    }
    let rf = maxNo('refunds', 'refundNo');
    for (let i = 0, n = need('refunds'); i < n; i++) {
      const v = pick(paidInv).p; const s = pick(['requested', 'approved', 'rejected', 'processed']);
      await insert('refunds', { refundNo: `RF-${num5(++rf)}`, invoiceNo: v.invoiceNo, customer: v.customer, amount: Math.min(Number(v.paid), round(ri(500, 5000), 100)), reason: pick(['Service not performed', 'Duplicate charge', 'Customer cancelled', 'Doctor unavailable']), method: pick(['cash', 'bkash', 'bank_transfer']), requestedBy: pick(STAFF), approvedBy: ['approved', 'processed'].includes(s) ? BY : '', processedAt: s === 'processed' ? dt(-ri(0, 20)) : '' }, s);
    }
  }
  // ── Packages sold: Redemption + Expiring Packages need 100 active expiring within 30 days ──
  {
    const INV = live('invoices').map(r => r.p);
    const expiring = (r: Rec) => ['active', 'expired'].includes(r.status) && Number(r.p.available) > 0 && String(r.p.expiryDate || '') <= day(30);
    const mk = async (soon: boolean) => {
      const c = pick(CUST); const pk = pick(PKGS); const purchased = Number(pk.sessions) || 3; const redeemed = ri(0, purchased - 1); const inv = INV.find(v => v.customer === c.name);
      const bought = -ri(soon ? 60 : 1, soon ? 300 : 60);
      const id = await insert('customerpackages', { customer: c.name, package: pk.name, purchased, redeemed, adjustments: 0, expired: 0, refunded: 0, available: purchased - redeemed, purchaseDate: day(bought), expiryDate: soon ? day(ri(1, 30)) : day(ri(45, 300)), invoiceNo: inv?.invoiceNo || '', awaitingPayment: false, expiryNotified: false, terms: pk.publishedTerms || '' }, 'active', -bought);
      await insert('packageledger', { customerPackage: id, customer: c.name, entryType: 'purchase', sessions: purchased, balanceAfter: purchased, reference: inv?.invoiceNo || '', actor: BY, entryDate: `${day(bought)}T${hm(ri(10, 18))}` }, 'posted', -bought);
      for (let r = 1; r <= redeemed; r++) await insert('packageledger', { customerPackage: id, customer: c.name, entryType: 'redeem', sessions: -1, balanceAfter: purchased - r, reference: `Session ${r}`, actor: BY, entryDate: `${day(bought + r * 14)}T${hm(ri(10, 18))}` }, 'posted', Math.max(0, -bought - r * 14));
    };
    while (live('customerpackages').filter(expiring).length < N) await mk(true);
    while (live('customerpackages').filter(r => r.status === 'active').length < N) await mk(false);
  }
  for (let i = 0, n = need('memberships'); i < n; i++) {
    const c = pick(CUST); const tier = pick(['Silver', 'Silver', 'Gold', 'Platinum']); const st = -ri(10, 400); const s = st < -365 ? 'expired' : chance(0.05) ? 'suspended' : 'active';
    await insert('memberships', { customer: c.name, tier, points: ri(50, 5000), benefits: tier === 'Platinum' ? '20% off services, free consultation, priority booking' : tier === 'Gold' ? '15% off services, priority booking' : '10% off retail, priority booking', startDate: day(st), endDate: day(st + 365) }, s);
  }

  // ── Accounts ──
  {
    const CATS = live('expensecategories').map(r => String(r.p.name));
    for (let i = 0, n = need('expenses'); i < n; i++) {
      const cat = pick(CATS); const s = pick(['paid', 'paid', 'approved', 'pending', 'rejected']);
      await insert('expenses', { title: `${cat} – ${pick(['monthly', 'invoice', 'bill', 'purchase', 'payment'])} ${ri(1, 999)}`, category: cat, payee: cat.includes('Inventory') ? pick(SUPPLIERS) : pick(['Landlord', 'DESCO', 'Meta Platforms', 'Link3 Internet', 'ServiceCo', 'Pathao', 'Office Mart', 'CleanPro Services']), date: day(-ri(0, 90)), amount: round(ri(500, 60000), 50), method: pick(['cash', 'bank_transfer', 'bkash', 'card']), branch: BRANCH, notes: '' }, s);
    }
  }
  for (let i = 0, n = need('cashsessions'); i < n; i++) {
    const d = -ri(1, 120); const cin = round(ri(5000, 60000), 10); const cout = round(ri(0, 5000), 10); const expected = 5000 + cin - cout; const counted = expected + (chance(0.2) ? -pick([50, 100, 200, 500]) : 0);
    const s = pick(['closed', 'approved', 'approved', 'pending_review']);
    await insert('cashsessions', { register: pick(['Front desk 1', 'Front desk 2', 'Pharmacy counter']), openedBy: pick(STAFF), openingFloat: 5000, cashIn: cin, cashOut: cout, expected, counted, variance: counted - expected, openedAt: dt(d, 9, 0), closedAt: dt(d, 20, 30), branch: BRANCH, notes: '' }, s, -d);
  }
  for (let i = 0, n = need('reconciliations'); i < n; i++) {
    const amt = round(ri(5000, 150000), 10); const diff = chance(0.2) ? -pick([100, 250, 500]) : 0;
    await insert('reconciliations', { method: pick(['bkash', 'nagad', 'card', 'bank_transfer', 'cash']), statementDate: day(-ri(1, 120)), statementAmount: amt, systemAmount: amt - diff, difference: diff, notes: '' }, diff ? 'variance' : 'matched');
  }
  {
    const PEOPLE = [...STAFF, ...DOCS.slice(0, 20)];
    for (let i = 0, n = need('attendance'); i < n; i++) {
      const s = pick(['present', 'present', 'present', 'late', 'absent', 'leave']);
      await insert('attendance', { staff: pick(PEOPLE), date: day(-ri(0, 30)), checkIn: ['absent', 'leave'].includes(s) ? '' : hm(s === 'late' ? 10 : 9, ri(0, 59)), checkOut: ['absent', 'leave'].includes(s) ? '' : hm(18, ri(0, 59)), notes: '' }, s);
    }
  }

  console.log(`Added ${added} record(s).`);
  for (const [k, v] of Object.entries(report)) console.log(`  ${k.padEnd(18)} +${v}  (now ${live(k).length})`);
  await pool.end();
}
main().catch(async e => { console.error(e); await pool.end().catch(() => {}); process.exit(1); });
