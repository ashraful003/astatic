import dotenv from 'dotenv'; dotenv.config();
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { pool } from './pool';
import { RESOURCES, ResourceDef, FieldDef } from '../modules/registry';
import { DEFAULT_MATRIX } from '../services/permissions';

const reset=process.argv.includes('--reset');
const PEOPLE=['Nusrat Jahan','Tahmina Akter','Farhana Rahman','Sadia Islam','Mehedi Hasan','Rafiq Ahmed','Shirin Sultana','Jannatul Ferdous','Tanvir Alam','Ayesha Siddika','Imran Hossain','Sumaiya Khan','Rumana Parvin','Kamal Uddin','Nafisa Karim','Zubayer Ahmed','Lamia Chowdhury','Shakib Hasan','Mitu Rani','Orpita Das','Rezaul Karim','Tasnim Zaman','Habiba Noor','Arif Mahmud'];
const DOCTORS=['Dr. Samira Chowdhury','Dr. Anik Rahman','Dr. Nabila Khan','Dr. Tareq Hasan','Dr. Mahbuba Sultana'];
const AGENTS=['Nusrat Jahan','Farzana Akter','Sumaiya Rahman','Tania Sultana'];
const STAFF=['Rina Das','Sabbir Ahmed','Moushumi Akter','Fahad Hossain','Nilufar Yasmin','Parvez Alam','Sharmin Sultana'];
const SERVICES:[string,string,number,number][]=[['Hydrafacial','Facial',60,4500],['Chemical Peel','Skin',45,3500],['Laser Hair Removal','Laser',45,6000],['PRP Hair Therapy','Hair',60,8000],['Acne Treatment','Skin',30,2500],['Botox Consultation','Injectables',30,1500],['Dermal Filler','Injectables',60,15000],['Body Contouring','Body',90,12000],['Microneedling','Skin',45,5500],['Wellness IV Drip','Wellness',45,4000],['Skin Consultation','Consultation',30,1000],['Pigmentation Treatment','Laser',45,5000]];
const PRODUCTS:[string,string,string,number,number,number][]=[['Hyaluronic Acid Serum','HA-SER-01','Skincare',45,850,1450],['Sunscreen SPF50','SUN-50','Skincare',60,420,780],['Vitamin C Serum','VITC-02','Skincare',8,900,1600],['Numbing Cream','NUM-03','Pharmacy',30,350,650],['Disposable Syringe 3ml','SYR-3ML','Consumable',500,6,12],['Sterile Gloves (M)','GLV-M','Consumable',9,180,260],['Retinol Cream','RET-04','Skincare',25,780,1350],['Hydrating Mask','MSK-05','Skincare',70,120,320],['Aloe Soothing Gel','ALO-06','Skincare',4,260,480],['Biotin Supplements','BIO-07','Supplement',55,520,890],['Collagen Powder','COL-08','Supplement',18,1400,2300],['Antiseptic Solution','ANT-09','Pharmacy',40,150,260],['Gauze Pack','GAU-10','Consumable',200,35,70],['Microneedle Cartridge','MN-11','Consumable',12,300,0]];
const SUPPLIERS=['DermaCare Distributors','MediSource BD','Aesthetic Supply Co.','Glow Pharma Ltd','CleanPro Medical','BioHealth Traders'];
const BRANCH='Revere Main Branch';
const CHANNELS=['Facebook','Instagram','Google Ads','WhatsApp','Website','Email','SMS','Offline'];
const day=(n:number)=>new Date(Date.now()+n*864e5).toISOString().slice(0,10);
const dt=(n:number,h=10,m=0)=>`${day(n)}T${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
const pick=<T,>(a:T[],i:number)=>a[i%a.length];
const phone=(i:number)=>`+8801${7+(i%3)}${String(10000000+i*7919).slice(-8)}`;
const COUNT:Record<string,number>={dropdownoptions:0,socialaccounts:4,webhookevents:0,integrationlogs:0,roles:13,users:12,integrations:13,settings:12,templates:8,automations:4,jobs:5,backups:10,servicecategories:6,expensecategories:8,tags:8,segments:6,customers:24,leads:24,calllogs:0,staff:12,services:12,products:14,suppliers:6,branches:2,schedules:12,automationruns:8,deliverylog:12};
const skip=new Set(['roles','users']); void skip;

function generic(f:FieldDef,i:number,key:string):any{
 const k=f.key;const lk=k.toLowerCase();
 switch(f.type){
  case 'select':return pick(f.options||[''],i);
  case 'boolean':return i%3!==0;
  case 'date':return day(((i%9)-4)*3);
  case 'datetime':return dt((i%9)-4,10+(i%7),(i%2)*30);
  case 'time':return '10:00';
  case 'email':return `${key}${i}@demo.revere.local`;
  case 'phone':return phone(i);
  case 'list':return [];
  case 'file':case 'secret':return undefined;
  case 'currency':return Math.round(((i*1250)%48000+500)/50)*50;
  case 'number':return (i*3)%40+1;
  case 'textarea':return `Demo ${k} note ${i}`;
 }
 if(['customer','patient','linkedcustomer','payee','signedby','contact','recipient','relatedto'].includes(lk))return pick(PEOPLE,i);
 if(['doctor','owner','assignee','assignedto','openedby','requestedby','therapist','respondedby','addedby','changedby','receivedby','manager','staff','createdby'].includes(lk))return lk==='doctor'||lk==='manager'?pick(DOCTORS,i):pick([...DOCTORS,...STAFF],i);
 if(lk==='branch'||lk==='frombranch'||lk==='location')return BRANCH;
 if(lk==='service'||lk==='interestedservice'||lk==='procedure')return pick(SERVICES,i)[0];
 if(lk==='product')return pick(PRODUCTS,i)[0];
 if(lk==='supplier')return pick(SUPPLIERS,i);
 if(lk==='category')return pick(['Skin','Hair','Laser','Wellness','Consumable'],i);
 if(lk==='source')return pick(['Facebook','Instagram','Website','WhatsApp','Google Ads','Manual','Referral'],i);
 if(lk==='channel')return pick(CHANNELS,i);
 if(lk==='method')return pick(['cash','bkash','nagad','card','bank_transfer'],i);
 if(lk==='address')return `House ${10+i}, Road ${(i%9)+1}, Dhaka`;
 if(lk==='subject')return pick(['Appointment inquiry','Price question','Follow-up on treatment','Package details'],i);
 if(lk==='reason'||lk==='notes')return '';
 return `${f.label} ${i}`;
}
const statusFor=(def:ResourceDef,i:number)=>{const ok=def.statuses.filter(s=>!['archived','cancelled','merged','rejected','blocked'].includes(s));return i%7===6?def.statuses[(i/7|0)%def.statuses.length]:ok[i%ok.length];};

async function main(){
 const [brows]:any = await pool.query('SELECT id FROM branches LIMIT 1');
 let branchId = brows[0]?.id;
 if(!branchId){ branchId=randomUUID(); await pool.query('INSERT INTO branches(id,name,code,address) VALUES(?,?,?,?)',[branchId,BRANCH,'REV-MAIN','Dhaka, Bangladesh']); }
 const email='admin@revere.local';
 const [urows]:any=await pool.query('SELECT id FROM users WHERE email=?',[email]);
 if(!urows.length){ await pool.query('INSERT INTO users(id,name,email,password_hash,role,branch_id) VALUES(?,?,?,?,?,?)',[randomUUID(),'Revere System Admin',email,await bcrypt.hash('Revere@12345',12),'super_admin',branchId]); }
 if(reset){await pool.query('DELETE FROM resource_records');await pool.query('DELETE FROM audit_logs');console.log('Existing demo records cleared.');}
 const data:Record<string,{p:any;s:string}[]>={};
 const add=(key:string,p:any,s:string)=>{(data[key]=data[key]||[]).push({p:{...p,status:s},s});};
 const custName=(i:number)=>PEOPLE[i%PEOPLE.length];
 const num=(n:number)=>String(n).padStart(5,'0');

 // base generic generation
 for(const def of RESOURCES){
  const n=COUNT[def.key]??20;
  for(let i=1;i<=n;i++){
   const p:any={};for(const f of def.fields){const v=generic(f,i,def.key);if(v!==undefined)p[f.key]=v;}
   add(def.key,p,statusFor(def,i));
  }
 }
 const setAll=(key:string,fn:(p:any,i:number,s:string)=>string|void)=>{(data[key]||[]).forEach((r,i)=>{const s=fn(r.p,i+1,r.s);if(s){r.s=s;}r.p.status=r.s;});};

 setAll('branches',(p,i)=>{p.name=i===1?BRANCH:'Revere Gulshan (planned)';p.code=i===1?'REV-MAIN':'REV-GUL';p.manager=DOCTORS[0];p.timezone='Asia/Dhaka';p.openingHours='Sat–Thu 10:00–20:00';p.holidays='Fri';p.invoicePrefix=i===1?'INV':'GUL';p.services=SERVICES.slice(0,5).map(s=>s[0]);return i===1?'active':'inactive';});
 setAll('staff',(p,i)=>{const doc=i<=5;const ag=!doc&&i>=6&&i<=9;p.name=doc?DOCTORS[i-1]:ag?AGENTS[i-6]:STAFF[(i-6)%STAFF.length];p.role=doc?'doctor':ag?'call_center_agent':pick(['nurse','therapist','receptionist','accountant','inventory_manager','marketing_manager','marketing_executive'],i);p.designation=doc?pick(['Dermatologist','Aesthetic Physician','Cosmetic Surgeon','Trichologist','Wellness Physician'],i):p.role.replace('_',' ');p.specialty=doc?pick(['Skin','Injectables','Laser','Hair','Wellness'],i):'';p.branch=BRANCH;p.consultationMinutes=doc?30:0;p.services=doc?SERVICES.slice(i%3,(i%3)+4).map(s=>s[0]):[];p.email=`${p.name.toLowerCase().replace(/[^a-z]+/g,'.').replace(/^\.|\.$/g,'')}@revere.local`;p.accessRole=p.role;return 'active';});
 setAll('customers',(p,i)=>{p.name=custName(i-1);p.phone=phone(i);p.email=`${p.name.toLowerCase().replace(/[^a-z]+/g,'.')}@mail.demo`;p.tags=i%3===0?['VIP','Skincare']:i%2?['Skincare']:['Wellness'];p.vip=i%6===0;p.marketingConsent=i%5!==0;p.lifetimeValue=0;p.branchVisits=1+(i%4);return i===24?'inactive':'active';});
 setAll('leads',(p,i)=>{p.name=`${['Lead','Inquiry'][i%2]} ${pick(PEOPLE,i+7)}`;p.name=pick(PEOPLE,i+9)+(i>PEOPLE.length-9?' (new)':'');p.phone=phone(i===23?103:100+i);p.email=`lead${i}@mail.demo`;p.source=pick(['Facebook','Instagram','Website','WhatsApp','Google Ads','Manual','Referral'],i);p.priority=pick(['low','medium','high'],i);p.owner=pick(AGENTS,i);p.score=20+(i*7)%80;p.consent=i%4!==0;p.nextFollowUp=dt((i%6)-2,11+(i%5));p.campaign=pick(['Summer Glow Facial','PRP Hair Fall','Laser Hair Removal Offer','Eid Skin Care','New Year Wellness'],i);return ['new','contacted','interested','consultation_requested','appointment_booked','visited','converted','lost'][i%8];});
 setAll('leads',(p,i,s)=>{if(s==='lost')p.lostReason=pick(['Price','Not interested','No response','Chose competitor','Timing'],i);});
 { const OUT=['Connected - Interested','No answer','Connected - Needs time','Appointment booked','Busy','Connected - Not interested','Call back later','Connected - Interested'];const SUM=['Asked about price and sessions, wants consultation','Phone rang, no answer','Wants to think, call back next week','Booked consultation for this week','Line busy','Not interested right now','Asked to call in the evening','Interested in package, sending details on WhatsApp'];
  (data.leads||[]).forEach((l,i)=>{if(l.s==='new')return;const n=1+(i%3);l.p.callCount=n;for(let c=0;c<n;c++){const k=(i+c)%OUT.length;add('calllogs',{lead:l.p.name,phone:l.p.phone,agent:l.p.owner,outcome:OUT[k],summary:SUM[k],durationMin:['No answer','Busy','Call back later'].includes(OUT[k])?0:2+((i+c)%7),stageAfter:l.s,calledAt:dt(-(n-c)-(i%4),10+((i+c)%8)),nextFollowUp:''},['No answer','Busy','Call back later'].includes(OUT[k])?'not_connected':'connected');}});
 }
 setAll('campaigns',(p,i)=>{const names=['Summer Glow Facial','PRP Hair Fall','Laser Hair Removal Offer','Eid Skin Care','New Year Wellness','Acne Clear Month','Botox Awareness','Bridal Package','Referral Rewards','Winter Hydration'];p.name=names[(i-1)%names.length]+(i>10?' II':'');p.channel=pick(CHANNELS.slice(0,5),i);p.budget=20000+i*3500;p.spent=Math.round(p.budget*(0.3+(i%6)*0.1));p.leads=10+i*3;p.qualifiedLeads=Math.round(p.leads*0.6);p.appointments=Math.round(p.leads*0.35);p.conversions=Math.round(p.leads*0.18);p.revenue=p.conversions*6500;p.startDate=day(-30+i);p.endDate=day(15+i);p.metricsSource=i%2?'Platform-reported':'Manual estimate';p.owner='Rina Das';p.utmCampaign=`utm_${i}`;p.service=pick(SERVICES,i)[0];return ['active','scheduled','paused','completed','draft','active'][i%6];});
 setAll('channels',(p,i)=>{const prov=['Meta','Instagram','Google Ads','Google Analytics','WhatsApp Business','Email','SMS','Website'];p.provider=pick(prov,i);p.name=`${p.provider} account`;p.accountId='';return 'disconnected';});
 setAll('services',(p,i)=>{const s=SERVICES[i-1];p.name=s[0];p.category=s[1];p.duration=s[2];p.price=s[3];p.discountPercent=i%4===0?10:0;p.bufferMinutes=10;p.taxRate=0;p.branches=[BRANCH];p.doctors=DOCTORS.slice(i%3,i%3+2);p.requiresConsultation=s[1]==='Injectables';p.description=`${s[0]} treatment`;p.preparation='Arrive with clean skin';return i===12?'inactive':'active';});
 setAll('servicecategories',(p,i)=>{p.name=['Facial','Skin','Laser','Hair','Injectables','Wellness'][i-1];return 'active';});
 setAll('pricehistory',(p,i)=>{const s=pick(SERVICES,i);p.service=s[0];p.oldPrice=s[3]-500;p.newPrice=s[3];p.effectiveFrom=day(-20+i);p.changedBy='admin@revere.local';return 'applied';});
 setAll('packages',(p,i)=>{const s=pick(SERVICES,i);p.name=`${s[0]} ${[3,6,10][i%3]}-Session Pack`;p.services=[s[0]];p.sessions=[3,6,10][i%3];p.listPrice=s[3]*p.sessions;p.discountPercent=15;p.price=Math.round(s[3]*p.sessions*0.85);p.validityDays=[90,180,365][i%3];p.terms='Non-transferable. Sessions expire after validity.';p.version=1;p.publishedTerms=JSON.stringify({name:p.name,sessions:p.sessions,price:p.price,version:1});return i%5===0?'draft':'published';});
 // customer packages + ledger
 data.customerpackages=[];data.packageledger=[];
 for(let i=1;i<=20;i++){const pk=data.packages[(i-1)%data.packages.length].p;const redeemed=i%4===0?pk.sessions:i%3;const purchased=pk.sessions;const available=purchased-redeemed;const status=available===0?'completed':i%9===0?'suspended':i%11===0?'expired':'active';
  const id=randomUUID();(data.customerpackages as any).push({p:{customer:custName(i),package:pk.name,purchased,redeemed,adjustments:0,expired:0,refunded:0,available:available,purchaseDate:day(-40+i),expiryDate:status==='expired'?day(-5):i%5===1?day(8+i):day(120-i*3),invoiceNo:`INV-${num(i)}`,status},s:status,id});
  (data.packageledger as any).push({p:{customerPackage:id,customer:custName(i),entryType:'purchase',sessions:purchased,balanceAfter:purchased,reference:`INV-${num(i)}`,actor:'admin@revere.local',entryDate:dt(-40+i,10),status:'posted'},s:'posted'});
  for(let r=1;r<=redeemed&&data.packageledger.length<60;r++)(data.packageledger as any).push({p:{customerPackage:id,customer:custName(i),entryType:'redeem',sessions:-1,balanceAfter:purchased-r,reference:`APT-${i}-${r}`,actor:'admin@revere.local',entryDate:dt(-30+i+r,11),status:'posted'},s:'posted'});}
 setAll('memberships',(p,i)=>{p.customer=custName(i);p.tier=pick(['Silver','Gold','Platinum'],i);p.points=i*120;p.startDate=day(-100);p.endDate=day(265);p.benefits='10% off retail, priority booking';return i%8===0?'expired':'active';});
 // appointments: unique doctor slots
 setAll('appointments',(p,i)=>{p.customer=custName(i);p.patient=custName(i);p.doctor=DOCTORS[i%5];p.service=pick(SERVICES,i+3)[0];const svc=SERVICES.find(s=>s[0]===p.service)!;p.duration=svc[2];p.dateTime=dt((i%9)-4,10+(Math.floor(i/5)%7),0);p.branch=BRANCH;p.source=pick(['Phone','Walk-in','Website','WhatsApp','CRM'],i);const past=(i%9)-4<0;return past?pick(['completed','completed','no_show','cancelled','completed'],i):pick(['pending','confirmed','confirmed','checked_in'],i);});
 setAll('appointments',(p,i,s)=>{if(s==='cancelled')p.cancelReason='Customer request';});
 setAll('schedules',(p,i)=>{p.doctor=DOCTORS[(i-1)%5];p.type=i>9?'blocked':'available';p.day=pick(['Sat','Sun','Mon','Tue','Wed','Thu'],i);p.startTime='10:00';p.endTime='18:00';p.slotMinutes=30;p.branch=BRANCH;if(p.type==='blocked'){p.dateFrom=day(20+i);p.dateTo=day(21+i);p.reason='Conference leave';delete p.day;}return 'active';});
 setAll('attendance',(p,i)=>{p.staff=pick([...DOCTORS,...STAFF],i);p.date=day(-(i%10));p.checkIn='09:5'+(i%9);p.checkOut='18:0'+(i%9);return pick(['present','present','late','present','absent'],i);});
 setAll('patients',(p,i)=>{p.patientCode=`PT-${num(i)}`;p.name=custName(i-1);p.phone=phone(i);p.email=`${p.name.toLowerCase().replace(/[^a-z]+/g,'.')}@mail.demo`;p.gender=i%4===0?'Male':'Female';p.dateOfBirth=`19${80+(i%20)}-0${1+(i%9)}-1${i%9}`;p.allergies=i%5===0?'Penicillin':'None known';p.alerts=i%7===0?'Keloid tendency':'';p.medicalHistory=i%3===0?'Hypertension (controlled)':'No significant history';p.bloodGroup=pick(['A+','B+','O+','AB+'],i);p.emergencyContact=phone(300+i);return 'active';});
 setAll('consents',(p,i)=>{p.patient=custName(i-1);p.type=pick(['treatment','photo','data','procedure'],i);p.signedBy=p.patient;p.signedAt=dt(-i,10);return i%9===0?'pending':'granted';});
 setAll('patientfiles',(p,i)=>{p.patient=custName(i-1);p.kind=i%2?'photo':'document';p.category=i%2?pick(['Before','After','Progress'],i):pick(['Lab report','ID','Form'],i);p.fileName=`${i%2?'photo':'doc'}_${i}.${i%2?'jpg':'pdf'}`;p.sizeKb=120+i*13;p.treatment=pick(SERVICES,i)[0];return 'active';});
 setAll('encounters',(p,i)=>{p.patient=custName(i-1);p.doctor=DOCTORS[i%5];p.visitDate=dt(-(i%12),11);p.symptoms='Skin concern / cosmetic consultation';p.observations='Skin type III, mild pigmentation';p.diagnosis=pick(['Melasma','Acne vulgaris','Photodamage','Androgenic alopecia'],i);p.assessment='Suitable for planned procedure';p.treatmentPlan=`${pick(SERVICES,i)[0]} ×${3+(i%3)}`;p.notes='';const s=i%3===0?'draft':'finalized';if(s==='draft'){p.diagnosis='';}else{p.finalizedBy='admin@revere.local';p.finalizedAt=dt(-(i%12),12);}return s;});
 setAll('treatmentplans',(p,i)=>{p.patient=custName(i-1);p.procedure=pick(SERVICES,i)[0];p.sessions=3+(i%4);p.completedSessions=i%3;p.doctor=DOCTORS[i%5];p.followUpDate=day(10+i);return p.completedSessions>=p.sessions?'completed':p.completedSessions?'in_progress':'planned';});
 setAll('prescriptions',(p,i)=>{p.patient=custName(i-1);p.doctor=DOCTORS[i%5];p.medicine=pick(['Sunscreen SPF50','Retinol Cream','Vitamin C Serum','Biotin Supplements'],i);p.dose='Apply thin layer';p.frequency='Once daily';p.duration=`${2+(i%4)} weeks`;return pick(['active','dispensed','active'],i);});
 setAll('treatmentsessions',(p,i)=>{p.patient=custName(i-1);p.procedure=pick(SERVICES,i)[0];p.therapist=pick(STAFF,i);p.sessionDate=dt(-(i%10),14);return i%4===0?'scheduled':'completed';});
 setAll('tasks',(p,i)=>{p.title=pick(['Call back for consultation','Send price list','Confirm appointment','Post-treatment check','Package renewal reminder'],i);p.relatedType=pick(['Lead','Customer','Appointment'],i);p.relatedTo=custName(i+4);p.assignee=pick(STAFF,i);p.dueDate=dt((i%8)-3,9+(i%8));p.priority=pick(['low','medium','high'],i);p.type=pick(['Call','WhatsApp','Email','Visit'],i);if(i%5===0){p.outcome='Spoke with customer';p.completedAt=dt(-1,12);}return i%5===0?'completed':'pending';});
 setAll('tasks',(p,i,st)=>{if(p.relatedType==='Lead'||i%2===0){const L=(data.leads||[]).filter(l=>!['converted','lost'].includes(l.s));const l=L[i%Math.max(L.length,1)];if(l){p.relatedType='Lead';p.relatedTo=l.p.name;p.assignee=l.p.owner;p.type='Call';p.title=pick(['Call back for consultation','Send price list and call','Confirm interest on call'],i);}}});
 setAll('segments',(p,i)=>{const rules=['vip=true','tag=Skincare','tag=Wellness','consent=true','source=Instagram','tag=VIP&consent=true'];p.name=['VIP customers','Skincare buyers','Wellness clients','Marketing opted-in','Instagram leads','VIP + opted-in'][i-1];p.type='Dynamic';p.rule=rules[i-1];p.members=0;p.refreshedAt=dt(0,9);return 'active';});
 setAll('tags',(p,i)=>{p.name=['VIP','Skincare','Wellness','Hair','Laser','Bridal','Referral','Corporate'][i-1];p.color=pick(['#B89A63','#17343B','#258653','#C58A22'],i);p.usage=0;return 'active';});
 setAll('feedback',(p,i)=>{p.customer=custName(i);p.source=pick(['In-clinic','Google','Facebook','Instagram','Website','WhatsApp'],i);p.doctor=DOCTORS[i%5];p.rating=i%6===0?2:i%7===0?1:3+(i%3);p.comment=pick(['Very professional team','Wait time was long','Great results!','Clean and calm clinic'],i);p.service=pick(SERVICES,i)[0];return pick(['new','reviewed','resolved'],i);});
 setAll('conversations',(p,i)=>{p.customer=custName(i);p.channel=pick(['WhatsApp','Email','SMS'],i);p.subject=pick(['Appointment inquiry','Price question','Package details','Follow-up'],i);p.lastMessage=pick(['Hi, do you have a slot tomorrow?','Please share the price list','Thank you!','Can I reschedule?'],i);p.assignedTo=pick(STAFF,i);p.consent=i%4!==0;p.messages=[{dir:'in',text:p.lastMessage,at:new Date(Date.now()-i*36e5).toISOString(),by:p.customer,status:'received'}];return pick(['open','open','pending','resolved'],i);});
 setAll('templates',(p,i)=>{const t=[['Appointment confirmation','Appointment','WhatsApp','Hello {{name}}, your appointment at {{clinic}} is confirmed. Reply 1 to confirm.'],['Appointment reminder','Appointment','SMS','Reminder: {{name}}, you have an appointment at {{clinic}} tomorrow.'],['Post-treatment care','Follow-up','WhatsApp','Hi {{name}}, please avoid sun exposure for 48 hours after your treatment.'],['Package expiring','Marketing','Email','Dear {{name}}, your package at {{clinic}} expires soon. Book your remaining sessions.'],['Payment receipt','Payment','Email','Thank you {{name}}. Your payment has been received.'],['Welcome offer','Marketing','WhatsApp','Welcome to {{clinic}}, {{name}}! Enjoy 10% off your first facial.'],['Feedback request','Follow-up','SMS','How was your visit, {{name}}? Reply with a rating 1-5.'],['Birthday wishes','Marketing','Email','Happy birthday {{name}} from all of us at {{clinic}}!']][i-1];p.name=t[0];p.category=t[1];p.channel=t[2];p.body=t[3];p.language='English';p.providerApproval=t[2]==='WhatsApp'?(i%3===0?'Pending':'Approved'):'Not required';return t[2]==='WhatsApp'&&p.providerApproval==='Pending'?'pending_approval':i===8?'draft':'active';});
 setAll('bulkmessages',(p,i)=>{p.name=`Broadcast ${i}`;p.channel=pick(['WhatsApp','Email','SMS'],i);p.template=pick(['Welcome offer','Package expiring','Feedback request'],i);p.segment=pick(['VIP customers','Skincare buyers','Marketing opted-in'],i);p.audience=0;p.sent=0;p.skipped=0;return i%4===0?'scheduled':'draft';});
 setAll('socialaccounts',(p,i)=>{const t=[['Facebook Lead Ads','Revere Facebook Page'],['Messenger','Revere Facebook Page'],['Instagram DM','@revere.clinic'],['WhatsApp Business','Revere WhatsApp Number']][i-1];p.platform=t[0];p.accountName=t[1];p.accountId='';p.verifyToken='rv_'+Math.random().toString(36).slice(2,14)+Math.random().toString(36).slice(2,8);p.webhookStatus='not_subscribed';p.lastError='';p.permissionStatus='Not connected';return 'disconnected';});
 setAll('conversations',(p,i)=>{const ch=pick(['Messenger','WhatsApp','Instagram','Facebook','Email','SMS','Messenger','WhatsApp'],i);p.channel=ch;const social=['Messenger','Instagram','WhatsApp','Facebook'].includes(ch);
  const inAt=new Date(Date.now()-((i%5)*3+1)*36e5).toISOString();const msgs:any[]=[{dir:'in',text:p.lastMessage,at:inAt,by:p.customer,status:'received'}];
  if(i%3!==0){msgs.unshift({dir:'out',text:'Thank you for contacting Revere. How can we help?',at:new Date(Date.parse(inAt)+(5+i*7)*60000).toISOString(),by:pick(['rina.das@revere.local','sabbir.ahmed@revere.local'],i),status:'sent'});p.lastMessage=msgs[0].text;}
  p.messages=msgs;if(social){p.platformUserId=`seed${i}`;p.account='Revere';p.lastInboundAt=inAt;p.windowExpiresAt=new Date(Date.parse(inAt)+864e5).toISOString().slice(0,16);}
  return i%3===0?'new':i%3===1?'replied':'resolved';});
 setAll('suppression',(p,i)=>{p.contact=phone(900+i);p.channel='All';p.reason=pick(['Customer opted out','Replied STOP','Complaint'],i);p.addedBy='admin@revere.local';return 'suppressed';});
 setAll('automations',(p,i)=>{const t=[['New lead — notify owner','lead_created','notify','receptionist'],['Appointment completed — follow-up task','appointment_completed','create_task','Post-treatment check'],['Low stock alert','low_stock','notify','inventory_manager'],['Payment received — thank you','payment_received','send_message','Payment receipt']][i-1];p.name=t[0];p.trigger=t[1];p.actionType=t[2];p.actionTarget=t[3];p.conditions=[];p.delayMinutes=0;p.frequencyCapPerDay=200;p.quietHours='22:00-07:00';p.version=1;return i===4?'draft':'active';});
 setAll('automationruns',(p,i)=>{p.rule=pick(['New lead — notify owner','Low stock alert'],i);p.event=pick(['lead_created','low_stock'],i);p.recordRef=`seed:${i}`;p.outcome=pick(['success','success','skipped','test'],i);p.detail=p.outcome==='skipped'?'Quiet hours':'Seed history';p.ranAt=dt(-i,9);return p.outcome;});
 setAll('deliverylog',(p,i)=>{p.channel=pick(['WhatsApp','Email','SMS'],i);p.recipient=phone(i);p.subject=pick(['Appointment confirmation','Payment receipt','Appointment reminder','Welcome offer','Birthday wishes','Follow-up care'],i);p.providerId=i%3===0?'':`prov-${1000+i}`;p.error=i%4===0?'Provider not configured':'';p.sentAt=dt(-i,10);return i%4===0?'failed':i%3===0?'queued':'delivered';});
 setAll('notifications',(p,i)=>{p.title=pick(['New lead assigned','Appointment confirmed','Payment received','Low stock: Vitamin C Serum','Follow-up due'],i);p.type=pick(['lead','appointment','payment','inventory','follow-up'],i);p.recipient=pick(['receptionist','admin@revere.local','branch_manager'],i);p.message=`Demo notification ${i}`;p.priority=i%7===0?'high':'normal';return i%3===0?'read':'unread';});
 setAll('products',(p,i)=>{const s=PRODUCTS[i-1];p.name=s[0];p.sku=s[1];p.category=s[2];p.quantity=s[3];p.reorderLevel=15;p.unitCost=s[4];p.sellingPrice=s[5];p.unit='pcs';p.supplier=pick(SUPPLIERS,i);p.location=BRANCH;p.taxRate=0;p.expiryDate=day(90+i*20);return 'active';});
 setAll('batches',(p,i)=>{const pr=PRODUCTS[(i-1)%PRODUCTS.length];p.product=pr[0];p.batchNo=`B${2026}${num(i)}`;p.quantity=Math.min(pr[3],20+i*3);p.expiryDate=day(i===3||i===9?-15:i%6===0?20:60+i*25);p.supplier=pick(SUPPLIERS,i);p.receivedDate=day(-30+i);return i%11===0?'blocked':'available';});
 setAll('stockmovements',(p,i)=>{const pr=PRODUCTS[(i-1)%PRODUCTS.length];p.product=pr[0];p.movementType=pick(['receipt','sale','dispense','adjustment','receipt','return','damage'],i);p.quantity=['dispense','sale','return','damage'].includes(p.movementType)?-(1+i%4):10+i;p.balanceAfter=pr[3];p.reason=p.movementType==='adjustment'?'Cycle count correction':'';p.reference=`REF-${num(i)}`;p.actor='admin@revere.local';p.movedAt=dt(-i,12);return 'posted';});
 setAll('transfers',(p,i)=>{p.transferNo=`TR-${num(i)}`;const pr=pick(PRODUCTS,i);p.product=pr[0];p.quantity=5+i;p.fromBranch=BRANCH;p.toBranch='Revere Gulshan (planned)';p.requestedBy='inventory';p.received=0;return pick(['requested','approved','requested'],i);});
 setAll('suppliers',(p,i)=>{p.name=SUPPLIERS[i-1];p.contactPerson=pick(PEOPLE,i+5);p.paymentTerms=pick(['Net 15','Net 30','COD'],i);return 'active';});
 setAll('purchaseorders',(p,i,s)=>{p.poNumber=`PO-${num(i)}`;p.supplier=pick(SUPPLIERS,i);const st=['draft','submitted','approved','ordered','partially_received','received'][i%6];const a=pick(PRODUCTS,i),b=pick(PRODUCTS,i+3);
  p.lines=[{product:a[0],quantity:50,unitCost:a[4],received:st==='received'?50:st==='partially_received'?20:0},{product:b[0],quantity:30,unitCost:b[4],received:st==='received'?30:0}];
  p.total=50*a[4]+30*b[4];p.orderDate=day(-20+i);p.expectedDate=day(i);return st;});
 setAll('goodsreceipts',(p,i)=>{p.poNumber=`PO-${num(((i*2)%20)+1)}`;p.supplier=pick(SUPPLIERS,i);p.product=pick(PRODUCTS,i)[0];p.quantity=20+i;p.batchNo=`B2026${num(i)}`;p.expiryDate=day(200+i*10);p.receivedBy='Parvez Alam';p.receivedAt=dt(-i,15);return 'posted';});
 // invoices & payments
 data.payments=[];
 setAll('invoices',(p,i)=>{const n=1+(i%3);const lines=Array.from({length:n},(_,k)=>{const s=pick(SERVICES,i+k);return {description:s[0],itemType:'service',quantity:1,unitPrice:s[3],amount:s[3]};});
  p.invoiceNo=`INV-${num(i)}`;p.customer=custName(i);p.patient=p.customer;p.branch=BRANCH;if(i%3===0)lines.push({description:'Sunscreen SPF50',itemType:'product',quantity:2,unitPrice:780,amount:1560} as any);if(i%4===0)lines.push({description:'Hydrafacial 3-Session Pack',itemType:'package',quantity:1,unitPrice:11475,amount:11475} as any);p.lines=lines;p.subtotal=lines.reduce((s,l)=>s+l.amount,0);p.discount=i%4===0?Math.round(p.subtotal*0.05):0;p.tax=0;p.total=p.subtotal-p.discount;p.issueDate=day(-45+i*2);p.dueDate=day(-30+i*2+(i%3?7:-12));
  const st=['paid','paid','partially_paid','finalized','draft','paid','overdue','finalized'][i%8];p.paid=st==='paid'?p.total:st==='partially_paid'||st==='overdue'?Math.round(p.total/2):0;p.balance=p.total-p.paid;if(st==='overdue'){p.dueDate=day(-5);}
  if(p.paid>0)(data.payments as any).push({p:{receiptNo:`RC-${num(data.payments.length+1)}`,invoiceNo:p.invoiceNo,customer:p.customer,amount:p.paid,method:pick(['cash','bkash','nagad','card','bank_transfer'],i),reference:`TX${1000+i}`,paidAt:`${p.issueDate}T12:00`,verifiedBy:'admin@revere.local',status:'verified'},s:'verified'});
  return st;});
 data.payments=(data.payments as any).slice(0,40);
 setAll('refunds',(p,i)=>{const inv=(data.invoices as any).filter((x:any)=>x.p.paid>0)[i%6];p.refundNo=`RF-${num(i)}`;p.invoiceNo=inv.p.invoiceNo;p.customer=inv.p.customer;p.amount=Math.min(500,inv.p.paid);p.reason=pick(['Service not performed','Duplicate charge','Customer cancelled'],i);p.requestedBy='receptionist';return pick(['requested','approved','rejected'],i);});
 setAll('expenses',(p,i)=>{p.title=pick(['Rent','Electricity','Staff snacks','Cleaning supplies','Facebook ads','Equipment maintenance','Internet'],i);p.category=pick(['Rent','Utilities','Marketing','Maintenance','Supplies','Inventory purchase','Inventory purchase'],i);p.payee=pick(['Landlord','DESCO','Meta','ServiceCo'],i);if(p.category==='Inventory purchase'){p.payee=pick(SUPPLIERS,i);p.title=`Supplier bill ${i}`;}p.date=day(-i);p.amount=1500+i*900;p.method=pick(['cash','bank_transfer','bkash'],i);p.branch=BRANCH;return pick(['paid','paid','approved','pending'],i);});
 setAll('expensecategories',(p,i)=>{p.name=['Rent','Utilities','Marketing','Maintenance','Supplies','Salaries','Inventory purchase','Miscellaneous'][i-1];return 'active';});
 setAll('cashsessions',(p,i)=>{p.register=`Front desk ${1+(i%2)}`;p.openedBy=pick(STAFF,i);p.openingFloat=5000;p.cashIn=i*100;p.cashOut=i*50;p.expected=5000+p.cashIn-p.cashOut+i*1800;p.openedAt=dt(-i,9);p.branch=BRANCH;
  if(i===1){p.expected=5000+p.cashIn-p.cashOut;return 'open';}p.counted=p.expected+(i%4===0?-200:0);p.variance=p.counted-p.expected;p.closedAt=dt(-i,20);return i%4===0?'pending_review':i%2?'approved':'closed';});
 setAll('reconciliations',(p,i)=>{p.method=pick(['bkash','nagad','card','bank_transfer','cash'],i);p.statementDate=day(-i);p.statementAmount=12000+i*500;p.systemAmount=p.statementAmount+(i%5===0?-300:0);p.difference=p.statementAmount-p.systemAmount;return p.difference?'variance':'matched';});
 setAll('roles',(p,i)=>{const keys=Object.keys(DEFAULT_MATRIX);const k=keys[i-1];p.roleKey=k;p.label=k.replace(/_/g,' ');p.description=`${p.label} role`;p.permissions=DEFAULT_MATRIX[k];return 'active';});
 setAll('users',(p,i)=>{const keys=Object.keys(DEFAULT_MATRIX);p.role=keys[i-1];p.name=i===1?'Revere System Admin':`${pick([...DOCTORS,...STAFF],i)}`;p.email=i===1?email:`${p.role}@demo.revere.local`;p.branch=BRANCH;p.mfaEnabled=i<3;p.lastLogin=i===1?dt(0,9):'';return i===1?'active':i%4===0?'invited':'active';});
 setAll('integrations',(p,i)=>{const t=[['Meta Lead Ads','Meta','Lead capture'],['Instagram','Meta','Lead capture'],['Website form','Website','Lead capture'],['WhatsApp Business','WhatsApp','Messaging'],['Google Ads','Google Ads','Advertising'],['Google Analytics','Google Analytics','Analytics'],['Email provider','Email','Messaging'],['SMS gateway','SMS','Messaging'],['bKash merchant','bKash','Payments'],['Nagad merchant','Nagad','Payments'],['Card gateway','Card gateway','Payments'],['Bank reconciliation','Bank','Payments'],['Cloud storage','S3-compatible','Storage']][i-1];p.name=t[0];p.provider=t[1];p.category=t[2];p.enabled=false;p.environment='sandbox';p.accountId='';p.webhookUrl='';return 'disconnected';});
 setAll('settings',(p,i)=>{const s=[['org_name','Revere Aesthetic & Wellness Clinic','organization'],['currency','BDT','currency'],['timezone','Asia/Dhaka','organization'],['vat_rate','0','tax'],['invoice_prefix','INV','numbering'],['lead_response_sla_minutes','30','organization'],['discount_approval_threshold_pct','10','security'],['session_timeout_minutes','60','security'],['refund_approval_threshold','5000','payments'],['quiet_hours','22:00-07:00','notifications'],['commission_rate_doctor','10','payments'],['commission_rate_sales','2','payments']][i-1];p.key=s[0];p.value=s[1];p.group=s[2];p.description=`${s[0].replace(/_/g,' ')}`;return 'active';});
 setAll('jobs',(p,i)=>{p.jobName=pick(['Lead webhook retry','Email batch send','Sync Meta metrics','Nightly report','SMS delivery poll'],i);p.type='background';p.error=pick(['Provider not configured','Timeout','401 Unauthorized'],i);p.attempts=1+i%3;p.lastRunAt=dt(-i,2);return i===5?'resolved':'failed';});
 setAll('backups',(p,i)=>{p.backupId=`BK-${num(i)}`;p.type=i%7===0?'full':'incremental';p.sizeMb=420+i*3;p.completedAt=dt(-i,2);p.location='private-object-storage';return 'succeeded';});

 let total=0;
 for(const def of RESOURCES){
  const [c]:any=await pool.query('SELECT COUNT(*) n FROM resource_records WHERE module_key=?',[def.key]);
  if(Number(c[0].n)>0&&!reset)continue;
  for(const [i,r] of (data[def.key]||[]).entries()){
   const id=(r as any).id||randomUUID();const created=new Date(Date.now()-(40-(i%40))*864e5).toISOString().slice(0,19).replace('T',' ');
   await pool.query('INSERT INTO resource_records(id,module_key,branch_id,payload,status,created_at) VALUES(?,?,?,?,?,?)',[id,def.key,branchId,JSON.stringify({...r.p,status:r.s}),r.s,created]);total++;
  }
 }
 // link ledger rows to real customer-package ids (they were generated with the same ids)
 // keep customer lifetime value in sync with seeded payments
 const [cust]:any=await pool.query("SELECT id,payload FROM resource_records WHERE module_key='customers'");
 for(const c of cust){const p=typeof c.payload==='string'?JSON.parse(c.payload):c.payload;const sum=(data.payments as any).filter((x:any)=>x.p.customer===p.name).reduce((s:number,x:any)=>s+x.p.amount,0);p.lifetimeValue=sum;await pool.query('UPDATE resource_records SET payload=? WHERE id=?',[JSON.stringify(p),c.id]);}
 console.log(`Seed complete: ${total} records across ${RESOURCES.length} data sources; demo admin ${email} / Revere@12345`);
 await pool.end();
}
main().catch(e=>{console.error(e);process.exit(1)});
