import {allRecords,createRecord} from './record.service';
import {Actor} from './store';

// Starter words for the prescription pad. They are written to MySQL (module "rxterms") the first time the pad
// opens; after that the clinic's own list in the database is used, and doctors add or remove words there.
const T=(section:string,tab:string,names:string[])=>names.map(name=>({section,tab,name}));
const STARTER=[
 ...T('complaint','',['Acute Urticaria','Cracked skin','Hair loss','Erosive Ulcerative Lesion','Itching','Seb. Dermatitis','Rough Skin','Seb. Capitis','Dermatophytosis','Fever','Weakness','Cough','Generalized Itching','Skin Lesion','Contact Dermatitis','Vomiting','Boils Scalp','Pain','High fever','Hip pain','Alopecia Areata','Tiny red spot','Acne','Rashes','Headache','Runny Nose','Cold sores']),
 ...T('history','General',['Dust Allergy','Br Asthma','Varicose vein','PED','Psoriasis','PEM','Allergy on Cold','IHD/CAD','CKD','DM','PUD','HTN','Eczema']),
 ...T('history','Drug',['Antihistamine','Steroid','Antifungal','Antibiotic','Isotretinoin']),
 ...T('history','Personal',['Smoker','Non-smoker','Alcohol','Vegetarian']),
 ...T('history','Family',['Family H/O DM','Family H/O HTN','Family H/O Psoriasis','Family H/O Asthma']),
 ...T('history','Others',['Pregnant','Lactating mother']),
 ...T('exam','Observation',['Whitish Affected Area','Pruritis','Ulcerative lesion seen','Lungs','Abdomen','Jaundice','Erosion','Gynaecomastia','Periodontitis','Clubbing','Splenomegaly']),
 ...T('exam','General Examination',['BP: 120/80 mmHg','Pulse: 72 BPM','Temp: 98.4 °F','Weight: kg','Anaemia: absent','Oedema: absent']),
 ...T('diagnosis','',['Atopic Dermatitis','Scabies','Eczema','Tinea Corporis','Nail fungus','Latex allergy','Carbuncle','Keratosis pilaris','Actinic keratosis','Rosacea','Hives','Blister','Diaper rash','Impetigo','Melasma','Ringworm','Seborrheic eczema','Chickenpox','Cold sore','Wart','Vitiligo','Contact dermatitis','Lupus','Melanoma','Squamous cell carcinoma','Basal cell carcinoma','Measles','Cellulitis','Psoriasis','Acne Vulgaris','Allergic Rhinitis','Diabetes','Hypertension','Dyslipidaemia','Fever - Viral','Tonsilitis']),
 ...T('investigation','',['IgE Level','CBC','S. Creatinine','Random Blood Sugar','CT Scan','Blood Grouping & Rh Factor','RBC Count','USG - Upper Abdomen','USG - Whole Abdomen','ESR','TSH','Vitamin B12','S. Uric Acid','FNAC','RBS/FBS & 2h abf','USG - Lower Abdomen','EEG','HbA1c','LFT','Vitamin D','Fasting Blood Sugar','ECG','Hb','Endoscopy','Echo Cardiogram - 2D','Dengue NS1 Ag','Skin scraping for fungus','KOH test']),
 ...T('advice','',['Eat a healthy diet','Drink plenty of water','Avoid contact with harsh chemicals or other irritants','Avoid environmental and dietary allergens','Use moisturizer','Protect your skin from excessive cold, heat, and wind','Wash your hands with soap and warm water frequently','ঠাণ্ডা, ধুলাবালি এড়িয়ে চলবেন','আক্রান্ত স্থান ভিজাবেন না।','বেশি করে পানি পান করুন','তেল ও মসলা যুক্ত খাবার এড়িয়ে চলুন','পরিবারের আক্রান্ত সকলের চিকিৎসা করাবেন']),

 ...T('followup','',['তারিখে টেস্ট রিপোর্ট নিয়ে আসবেন।','টেস্ট রিপোর্ট নিয়ে আসবেন','ব্যথা বাড়লে আসবেন','জ্বর বাড়লে আসবেন','সমস্যা বাড়লে আসবেন','ওষুধ শেষ হলে আসবেন','খালি পেটে রিপোর্টসহ আসবেন','চিকিৎসার ফলাফলসহ আসবেন','প্রয়োজনে যোগাযোগ করবেন']),
];

let seeding:Promise<void>|null=null;
// fill the list once, the first time any doctor opens the pad
export async function ensureRxTerms(actor:Actor){
 const rows=await allRecords('rxterms',actor);
 const have=new Set(rows.map(r=>String(r.payload.section)));
 if(STARTER.every(t=>have.has(t.section)))return rows;
 if(!seeding)seeding=(async()=>{for(const [i,t] of STARTER.entries())if(!have.has(t.section))await createRecord('rxterms',{...t,kind:'term',sort:i},actor,{system:true,status:'active'});})().finally(()=>{seeding=null;});
 await seeding;return allRecords('rxterms',actor);
}
export const RX_SECTIONS=['complaint','history','exam','diagnosis','investigation','advice','followup'];
