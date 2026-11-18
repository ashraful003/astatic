// Business lists the screens use (call outcomes, prescription options, payment methods, currencies …).
// They live in MySQL as `settings` records (group "lists", key "list.<name>", value = JSON). The defaults below are only
// used once, to create the record the first time a list is read; after that the database copy is the single source.
import {Actor} from './store';
import {HttpError} from './record.service';
import {sys,findAll,patchRow} from './hooks.service';

export const DEFAULT_LISTS:Record<string,any>={
 // call center: outcome buttons [value, label, tone]
 callSpoke:[['Connected - Interested','Interested','good'],['Connected - Needs time','Needs time','teal'],['Appointment booked','Appointment booked','good'],['Connected - Not interested','Not interested','bad']],
 callMissed:[['No answer','No answer'],['Busy','Busy'],['Switched off','Switched off'],['Call back later','Asked to call later'],['Wrong number','Wrong number']],
 callChat:[['WhatsApp - Replied','Replied'],['WhatsApp - No reply','No reply yet']],
 callPhrases:{
  'Connected - Interested':['Asked about price','Wants weekend slot','Wants doctor consultation','Will decide with family','Price list sent'],
  'Connected - Needs time':['Will decide with family','Waiting for salary','Comparing other clinics','Call after a few days','Busy right now'],
  'Appointment booked':['Booked consultation','Booked patch test','Date and time confirmed','Asked to arrive 10 min early'],
  'Connected - Not interested':['Price too high','Not needed right now','Chose another clinic','Too far from home','Just enquiring'],
  'WhatsApp - Replied':['Sent price list','Sent photos','Asked me to call','Wants more details']},
 callTags:['Price shared','Services explained','Brochure / photos sent','Invited to visit the clinic','Consultation requested','Spoke to the decision maker'],
 callMinutes:[['Under 1 min',1],['About 2 min',2],['About 5 min',5],['10 min +',10]],
 // leads
 leadJourney:[['new','Lead'],['contacted','Contacted'],['interested','Interested'],['consultation_requested','Consultation'],['appointment_booked','Booked'],['visited','Visited'],['converted','Sale']],
 leadStages:[['contacted','Contacted'],['interested','Interested'],['consultation_requested','Consultation requested'],['appointment_booked','Appointment booked'],['visited','Visited']],
 lostReasons:['Price','Not interested','No response','Chose competitor','Location','Timing','Other'],
 // doctor prescriptions
 rxFrequency:['Once daily','Twice daily (1+0+1)','Three times daily (1+1+1)','At night','Every 8 hours','As needed'],
 rxDuration:['3 days','5 days','7 days','10 days','14 days','1 month','Ongoing'],
 rxHow:['After meal','Before meal','With water','Apply thin layer','Apply at night'],
 // billing: [value, label, icon]
 paymentMethods:[['cash','Cash','Banknote'],['card','Card','CreditCard'],['bkash','bKash','Smartphone'],['nagad','Nagad','Smartphone'],['bank_transfer','Bank transfer','Landmark'],['online_gateway','Online gateway','Globe']],
 // organization setup
 currencies:[['BDT','Bangladeshi Taka (৳)'],['USD','US Dollar ($)'],['EUR','Euro (€)'],['GBP','British Pound (£)'],['INR','Indian Rupee (₹)'],['AED','UAE Dirham']],
 timezones:['Asia/Dhaka','Asia/Kolkata','Asia/Dubai','Asia/Singapore','Europe/London','America/New_York'],
 brandSwatches:[['Deep teal','#17343B','#B89A63'],['Ocean','#1F4E79','#E0A100'],['Forest','#1E5B3A','#C9A24B'],['Plum','#5B2A5E','#D4A15A'],['Rose','#8E3B52','#E2B07A'],['Charcoal','#2B2F36','#C8A15B']],
 // forms: quick-pick numbers per field
 quickNumbers:{duration:[15,20,30,45,60,75,90,120]},
 // login screen
 loginModes:[
  {key:'staff',label:'Admin & staff',hint:'Owner, admin, reception, accounts',icon:'ShieldCheck',title:'Sign in',text:'Use your authorized clinic account.',placeholder:'name@revere.local'},
  {key:'doctor',label:'Doctor',hint:'Your patients and prescriptions',icon:'Stethoscope',title:'Doctor sign in',text:'Use the email and password your clinic admin gave you. You will see your own patients.',placeholder:'dr.name@revere.local'},
  {key:'cc',label:'Call center',hint:'Leads, calls and follow-ups',icon:'Headset',title:'Call center sign in',text:'Use the email and password your admin gave you.',placeholder:'your.name@revere.local'}],
 // moved from the web app: import samples, menu, notification links, social inbox
 importSamples:{"leads":{"keys":["name","phone","email","source","interestedService","priority","notes"],"rows":[["Ayesha Rahman","01711000001","ayesha@example.com","Facebook","Hydrafacial","high","Asked about price and packages"],["Tahmina Akter","01811000002","tahmina@example.com","Instagram","Laser Hair Removal","medium","Wants a weekend slot"],["Nusrat Jahan","01911000003","nusrat@example.com","Website","Chemical Peel, Microneedling","medium","Filled the contact form"],["Farhana Islam","01611000004","","WhatsApp","PRP Hair Therapy","low","Messaged about hair fall"],["Sadia Karim","01511000005","sadia@example.com","Referral","Dermal Filler","high","Referred by an existing customer"]]},"customers":{"keys":["name","phone","email","source","notes"],"rows":[["Rubina Yasmin","01712000001","rubina@example.com","Facebook","Prefers evening appointments"],["Mim Akter","01812000002","mim@example.com","Instagram","Allergic to fragrance"],["Lamia Tasnim","01912000003","","Walk-in","Came with her sister"],["Shirin Sultana","01612000004","shirin@example.com","Referral","VIP, books monthly"],["Popy Das","01512000005","popy@example.com","Website","Interested in packages"]]},"patients":{"keys":["name","phone","email","dateOfBirth","gender","bloodGroup","address","allergies"],"rows":[["Ayesha Rahman","01711000001","ayesha@example.com","1992-04-18","Female","B+","House 12, Road 5, Dhanmondi, Dhaka","None known"],["Kamal Uddin","01811000010","","1985-11-02","Male","O+","Uttara Sector 7, Dhaka","Penicillin"],["Tahmina Akter","01911000011","tahmina@example.com","1996-01-25","Female","A+","Gulshan 2, Dhaka",""],["Imran Hossain","01611000012","imran@example.com","1990-07-09","Male","AB+","Mirpur 10, Dhaka","Latex"],["Sadia Karim","01511000013","sadia@example.com","1999-12-30","Female","O-","Banani, Dhaka",""]]},"services":{"keys":["name","category","duration","price","discountPercent","description"],"rows":[["Hydrafacial","Facial","60","4500","0","Deep cleansing and hydration facial"],["Chemical Peel","Skin treatment","45","3500","10","Light peel for tone and texture"],["Laser Hair Removal (Underarm)","Laser","30","2500","0","Single session, underarm"],["PRP Hair Therapy","Hair","60","8000","0","Platelet-rich plasma for hair fall"],["Skin Consultation","Consultation","30","1000","0","First visit consultation with a doctor"]]},"products":{"keys":["name","sku","category","unit","quantity","reorderLevel","unitCost","sellingPrice"],"rows":[["Vitamin C Serum 30ml","VITC-30","Skin care","bottle","20","5","700","1200"],["Sunscreen SPF50","SUN-50","Skin care","tube","35","10","450","850"],["Hyaluronic Acid Gel","HYA-10","Treatment","vial","15","4","1800","3200"],["Numbing Cream","NUM-15","Treatment","tube","12","3","300","600"],["Disposable Gloves (box)","GLV-100","Supplies","box","40","10","250","400"]]},"suppliers":{"keys":["name","contactPerson","phone","email","address","paymentTerms"],"rows":[["Dhaka Derma Supplies","Mr. Rahim","01711223344","orders@dhakaderma.example","Motijheel, Dhaka","Net 15"],["Skin Science BD","Ms. Nabila","01811223355","sales@skinscience.example","Banani, Dhaka","Net 30"],["Medi Care Traders","Mr. Habib","01911223366","info@medicare.example","Chattogram","Cash on delivery"],["Glow Imports","Ms. Farzana","01611223377","hello@glow.example","Gulshan, Dhaka","Net 7"],["Clinic Essentials","Mr. Sohel","01511223388","sales@clinicessentials.example","Mirpur, Dhaka","Net 15"]]},"expenses":{"keys":["title","category","payee","date","amount","method","notes"],"rows":[["Clinic rent - November","Rent","Landlord","2026-11-01","60000","bank_transfer","Monthly rent"],["Electricity bill","Utilities","DESCO","2026-11-05","8500","cash","October bill"],["Cleaning supplies","Supplies","Mr. Karim","2026-11-07","2300","cash",""],["Staff snacks","Office","Local shop","2026-11-08","1200","cash",""],["Facebook ads","Marketing","Meta","2026-11-10","15000","card","Eid offer campaign"]]}},
 menuLabels:{"campaigns":"Marketing","leads":"Leads","customers":"Customers","tasks":"Tasks","conversations":"Messages","social":"Social Channels","encounters":"Clinical Records","staff":"Doctors","packages":"Packages","products":"Inventory","suppliers":"Suppliers","invoices":"Billing","expenses":"Expenses","reports":"Reports","branches":"Branches","integrations":"Settings"},
 menuGroups:[{"name":"Overview","items":["dashboard"]},{"name":"Growth & Relationships","items":["leads","customers","tasks"]},{"name":"Clinic Operations","items":["appointments","patients","encounters","staff","services","packages"]},{"name":"Stock & Finance","items":["products","suppliers","invoices"]},{"name":"Insights & Control","items":["reports","users","integrations"]}],
 notificationLinks:{"lead":"/module/leads/lead-list","assignment":"/module/leads/lead-list","follow-up":"/module/tasks/overdue-tasks","appointment":"/module/appointments/appointment-list","payment":"/module/invoices/payments","inventory":"/module/products/low-stock"},
 socialChannels:["Messenger","Instagram","WhatsApp","Facebook"],
 inboxQuickActions:[["assign","Assign Employee"],["create_lead","Create Lead"],["convert_customer","Convert to Customer"],["add_note","Add Note"],["add_tag","Add Tag"],["create_followup","Create Follow-up"],["book_appointment","Book Appointment"],["update_contact","Customer Info"],["use_template","Use Template"],["close","Close Conversation"],["reopen","Reopen"]]
};
const PUBLIC=['loginModes'];
const KEY=(n:string)=>`list.${n}`;
let cache:{at:number;lists:Record<string,any>}|null=null;

export async function getLists():Promise<Record<string,any>>{
 if(cache&&Date.now()-cache.at<15000)return cache.lists;
 const rows=await findAll('settings',r=>String(r.payload.key||'').startsWith('list.'));const out:Record<string,any>={};
 for(const name of Object.keys(DEFAULT_LISTS)){
  const r=rows.find(x=>x.payload.key===KEY(name));
  if(!r){await sys('settings',{key:KEY(name),value:JSON.stringify(DEFAULT_LISTS[name]),group:'lists',description:`List: ${name}`},'active');out[name]=DEFAULT_LISTS[name];continue;}
  try{out[name]=JSON.parse(String(r.payload.value));}catch{out[name]=DEFAULT_LISTS[name];console.warn(`[lists] ${name} has invalid JSON in the database; using the built-in list`);}
 }
 cache={at:Date.now(),lists:out};return out;
}
export async function publicLists(){const all=await getLists();return Object.fromEntries(PUBLIC.map(k=>[k,all[k]]));}

export async function saveList(name:string,value:any,actor:Actor){
 if(!(name in DEFAULT_LISTS))throw new HttpError(404,'Unknown list');
 const same=Array.isArray(DEFAULT_LISTS[name])?Array.isArray(value):(value&&typeof value==='object'&&!Array.isArray(value));
 if(!same)throw new HttpError(400,`${name} must be ${Array.isArray(DEFAULT_LISTS[name])?'a list':'an object'}`);
 const json=JSON.stringify(value);if(json.length>20000)throw new HttpError(400,'The list is too long');
 await getLists();const [r]=await findAll('settings',x=>x.payload.key===KEY(name));
 if(r)await patchRow(r,{value:json},actor,['Updated',`list ${name}`]);
 cache=null;return {name,value};
}
