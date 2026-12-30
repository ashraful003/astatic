import {Router,Request,Response,NextFunction} from 'express';
import {auth} from '../middleware/auth';
import {allRecords,createRecord,getRecord,HttpError} from '../services/record.service';
import {can} from '../services/permissions';
import {patchRow,sys,sendMessage,smsNote} from '../services/hooks.service';
import {ensureRxTerms,RX_SECTIONS} from '../services/rxterms';
import {runAction} from '../services/action.service';
import {clinicToday,clinicNow} from '../services/clock';
import {audit} from '../services/audit.service';
import {Actor,forgetDoctorPatients} from '../services/store';

const router=Router();router.use(auth);
const wrap=(fn:(req:Request,res:Response)=>Promise<any>)=>(req:Request,res:Response,next:NextFunction)=>fn(req,res).catch((e:any)=>{
 if(e instanceof HttpError)return res.status(e.status).json({message:e.message});
 next(e);
});
const lc=(v:any)=>String(v??'').trim().toLowerCase();
const same=(a:any,b:any)=>lc(a)!==''&&lc(a)===lc(b);
function who(req:Request):{actor:Actor;name:string}{
 const u=req.user!;
 if(u.role==='doctor')return {actor:u as any,name:String(u.name||'')};
 if(['super_admin','clinic_admin','branch_manager'].includes(u.role)){const n=String(req.query.doctor||req.body?.doctor||'');if(!n)throw new HttpError(400,'Choose a doctor');return {actor:u as any,name:n};}
 throw new HttpError(403,'This page is for doctors');
}
async function docInfo(actor:Actor,name:string){
 const st=(await allRecords('staff',actor)).find(s=>s.payload.role==='doctor'&&same(s.payload.name,name));
 return st?[st.payload.designation,st.payload.qualifications,st.payload.licenseNo?`Reg. ${st.payload.licenseNo}`:''].filter(Boolean).join(' · '):'';
}
// prescription letterhead: five lines in Bangla (left) and five in English (right), kept on the doctor's record
const HDR_KEYS=['name','degree','specialty','designation','institution'];
function cleanHeader(h:any){if(!h||typeof h!=='object')return null;const side=(x:any)=>Object.fromEntries(HDR_KEYS.map(k=>[k,String(x?.[k]??'').trim().slice(0,160)]));
 const out={bn:side(h.bn),en:side(h.en)};return Object.values(out.bn).some(Boolean)||Object.values(out.en).some(Boolean)?out:null;}
async function docProfile(actor:Actor,name:string){
 const st=(await allRecords('staff',actor)).find(s=>s.payload.role==='doctor'&&same(s.payload.name,name));const p=st?.payload||{};
 const clean=(v:any)=>{const s=String(v??'').trim();return /^(Qualifications|License No|Languages)\s*\d*$/i.test(s)?'':s;};
 return {name:p.name||name,designation:clean(p.designation),qualifications:clean(p.qualifications),specialty:clean(p.specialty),licenseNo:clean(p.licenseNo),phone:clean(p.phone),email:clean(p.email),header:cleanHeader(p.rxHeader)};
}
// "None known", "No allergies", "N/A" mean there is no allergy: do not raise a red alert for them
const allergy=(v:any)=>{const t=String(v||'').trim();return /^(none( known)?|no( known)?( allerg(y|ies))?|nil|n\/a|na|-+)$/i.test(t)?'':t;};
const ageOf=(p:any)=>{const a=age(p?.dateOfBirth);if(a!=null)return a;const n=Number(p?.age);return p?.age!==''&&p?.age!=null&&Number.isFinite(n)?n:null;};
const age=(dob:any)=>{const d=String(dob||'').slice(0,10);if(!d)return null;const b=new Date(d+'T00:00');return isNaN(+b)?null:Math.floor((Date.now()-+b)/31557600000);};

router.get('/patients',wrap(async(req,res)=>{
 const {actor,name}=who(req);const today=clinicToday();
 const [patients,appts,enc]=await Promise.all([allRecords('patients',actor),allRecords('appointments',actor),allRecords('encounters',actor)]);
 const mineAppts=appts.filter(a=>same(a.payload.doctor,name)&&a.status!=='cancelled');
 const list=patients.filter(p=>p.status!=='archived'&&(actor.role==='doctor'||same(p.payload.assignedDoctor,name)||mineAppts.some(a=>same(a.payload.patient||a.payload.customer,p.payload.name)))).map(p=>{
  const todays=mineAppts.filter(a=>same(a.payload.patient||a.payload.customer,p.payload.name)&&String(a.payload.dateTime||'').slice(0,10)===today).sort((a,b)=>String(a.payload.dateTime).localeCompare(String(b.payload.dateTime)));
  const visits=enc.filter(e=>same(e.payload.patient,p.payload.name)).sort((a,b)=>String(b.payload.visitDate||b.created_at).localeCompare(String(a.payload.visitDate||a.created_at)));
  const t=todays[0];
  return {id:p.id,name:p.payload.name,code:p.payload.patientCode||'',age:ageOf(p.payload),gender:p.payload.gender||'',phone:p.payload.phone||'',allergies:allergy(p.payload.allergies),alerts:p.payload.alerts||'',
   assignedDoctor:p.payload.assignedDoctor||'',today:t?{time:String(t.payload.dateTime||'').slice(11,16),service:t.payload.service||'',status:t.status}:null,visits:visits.length,lastVisit:visits[0]?String(visits[0].payload.visitDate||visits[0].created_at).slice(0,10):''};
 });
 list.sort((a,b)=>a.today&&b.today?a.today.time.localeCompare(b.today.time):a.today?-1:b.today?1:String(a.name).localeCompare(String(b.name)));
 res.json({doctor:name,date:today,patients:list});
}));

router.get('/doctors',wrap(async(req,res)=>{
 if(!['super_admin','clinic_admin','branch_manager'].includes(req.user!.role))throw new HttpError(403,'Admins only');
 const staff=await allRecords('staff',req.user as any);
 res.json({doctors:[...new Set(staff.filter(s=>s.payload.role==='doctor'&&s.status==='active').map(s=>String(s.payload.name||'')).filter(Boolean))].sort((x,y)=>x.localeCompare(y))});
}));

router.get('/lookups',wrap(async(req,res)=>{
 const {actor}=who(req);
 const [prods,svcs]=await Promise.all([allRecords('products',actor),allRecords('services',actor)]);
 const uniq=(a:string[])=>[...new Set(a.map(x=>String(x||'').trim()).filter(Boolean))].sort((x,y)=>x.localeCompare(y));
 res.json({medicines:uniq(prods.filter(p=>p.status==='active').map(p=>p.payload.name)),services:uniq(svcs.filter(s=>s.status==='active').map(s=>s.payload.name))});
}));

// "My day": today's queue, who is waiting, who was seen, follow-ups that are due, and this week's numbers
router.get('/summary',wrap(async(req,res)=>{
 const {actor,name}=who(req);const today=clinicToday();const wk=new Date(Date.now()-6*864e5).toISOString().slice(0,10);const soon=new Date(Date.now()+14*864e5).toISOString().slice(0,10);
 const [patients,appts,enc,plans,rx]=await Promise.all([allRecords('patients',actor),allRecords('appointments',actor),allRecords('encounters',actor),allRecords('treatmentplans',actor),allRecords('prescriptions',actor)]);
 const pid=(n:any)=>patients.find(p=>p.status!=='archived'&&same(p.payload.name,n))?.id||null;
 const mineAppts=appts.filter(a=>same(a.payload.doctor,name)&&String(a.payload.dateTime||'').slice(0,10)===today&&!['cancelled','rescheduled'].includes(a.status));
 const queue=mineAppts.sort((a,b)=>String(a.payload.dateTime).localeCompare(String(b.payload.dateTime))).map(a=>{const n=a.payload.patient||a.payload.customer;const pt=patients.find(p=>same(p.payload.name,n));
  return {id:a.id,time:String(a.payload.dateTime||'').slice(11,16),minutes:Number(a.payload.duration)||30,patient:n,patientId:pid(n),status:a.status,service:a.payload.service||'',notes:a.payload.notes||'',allergies:allergy(pt?.payload.allergies),age:age(pt?.payload.dateOfBirth),gender:pt?.payload.gender||''};});
 const mineEnc=enc.filter(e=>same(e.payload.doctor,name));
 const seen=mineEnc.filter(e=>String(e.payload.visitDate||e.created_at).slice(0,10)===today).sort((a,b)=>String(b.payload.visitDate).localeCompare(String(a.payload.visitDate))).map(e=>({id:e.id,patient:e.payload.patient,patientId:pid(e.payload.patient),at:String(e.payload.visitDate||'').slice(11,16),diagnosis:e.payload.diagnosis&&e.payload.diagnosis!=='Not recorded'?e.payload.diagnosis:''}));
 const followUps=plans.filter(p=>same(p.payload.doctor,name)&&!['completed','cancelled'].includes(p.status)&&p.payload.followUpDate&&String(p.payload.followUpDate)<=soon).sort((a,b)=>String(a.payload.followUpDate).localeCompare(String(b.payload.followUpDate))).slice(0,30).map(p=>({id:p.id,patient:p.payload.patient,patientId:pid(p.payload.patient),procedure:p.payload.procedure||'',date:String(p.payload.followUpDate),overdue:String(p.payload.followUpDate)<today}));
 const recent=mineEnc.filter(e=>String(e.payload.visitDate||e.created_at).slice(0,10)<today).sort((a,b)=>String(b.payload.visitDate).localeCompare(String(a.payload.visitDate))).slice(0,6).map(e=>({id:e.id,patient:e.payload.patient,patientId:pid(e.payload.patient),date:String(e.payload.visitDate||'').slice(0,10),diagnosis:e.payload.diagnosis&&e.payload.diagnosis!=='Not recorded'?e.payload.diagnosis:''}));
 const weekEnc=mineEnc.filter(e=>String(e.payload.visitDate||e.created_at).slice(0,10)>=wk);
 const weekPatients=new Set(weekEnc.map(e=>lc(e.payload.patient)));
 const myPatients=patients.filter(p=>p.status!=='archived'&&(actor.role==='doctor'||same(p.payload.assignedDoctor,name)||appts.some(a=>same(a.payload.doctor,name)&&same(a.payload.patient||a.payload.customer,p.payload.name)))).length;
 const dayStr=(n:number)=>new Date(Date.parse(today+'T00:00:00Z')-n*864e5).toISOString().slice(0,10);
 const visitsOn=(d:string)=>mineEnc.filter(e=>String(e.payload.visitDate||e.created_at).slice(0,10)===d).length;
 const daily=Array.from({length:14},(_,i)=>{const d=dayStr(13-i);return {date:d,visits:visitsOn(d)};});
 res.json({doctor:name,date:today,queue,seen,followUps,recent,daily,
  counts:{today:queue.length,waiting:queue.filter(q=>['checked_in','in_progress'].includes(q.status)).length,seen:seen.length,left:queue.filter(q=>!['completed','follow_up','no_show'].includes(q.status)&&!seen.some(s=>same(s.patient,q.patient))).length,followUps:followUps.length,patients:myPatients},
  week:{visits:weekEnc.length,patients:weekPatients.size,prescriptions:rx.filter(r=>same(r.payload.doctor,name)&&String(r.created_at).slice(0,10)>=wk&&(r.payload.lineNo||1)===1).length}});
}));

// One-page report from the day the doctor joined: patients, visits, services done and what was sold to their patients
router.get('/report',wrap(async(req,res)=>{
 const {actor,name}=who(req);const today=clinicToday();
 const period=['all','year','month','30d','custom'].includes(String(req.query.period))?String(req.query.period):'all';
 const [staff,patients,appts,enc,plans,rx,invoices,services]=await Promise.all([allRecords('staff',actor),allRecords('patients',actor),allRecords('appointments',actor),allRecords('encounters',actor),allRecords('treatmentplans',actor),allRecords('prescriptions',actor),allRecords('invoices',actor),allRecords('services',actor)]);
 const st=staff.find(x=>x.payload.role==='doctor'&&same(x.payload.name,name));
 const mineEncAll=enc.filter(e=>same(e.payload.doctor,name));const mineApptAll=appts.filter(a=>same(a.payload.doctor,name));
 const dOf=(r:any,k:string)=>String(r.payload[k]||r.created_at||'').slice(0,10);
 // onboarding: the joining date on the doctor's record, or the first thing they did here
 const firsts=[st?.payload.joinDate,...mineEncAll.map(e=>dOf(e,'visitDate')),...mineApptAll.map(a=>dOf(a,'dateTime'))].filter(Boolean).map((x:any)=>String(x).slice(0,10)).sort();
 const joined=firsts[0]||String(st?.created_at||'').slice(0,10)||today; // the earliest of: joining date, first visit, first booking
 let from=period==='all'?joined:period==='year'?today.slice(0,4)+'-01-01':period==='month'?today.slice(0,7)+'-01':new Date(Date.now()-29*864e5).toISOString().slice(0,10);let to=today;
 if(period==='custom'){ // the doctor picks any dates on the calendar
  const isD=(x:any)=>/^\d{4}-\d{2}-\d{2}$/.test(String(x||''));
  if(!isD(req.query.from)||!isD(req.query.to))throw new HttpError(400,'Choose a start date and an end date.');
  from=String(req.query.from);to=String(req.query.to)>today?today:String(req.query.to); // the future has no data
  if(from<'2000-01-01')throw new HttpError(400,'That start date is too early.');
  if(from>to)throw new HttpError(400,'The start date must be on or before the end date.');
 }
 const inR=(d:string)=>d>=from&&d<=to;
 const encs=mineEncAll.filter(e=>inR(dOf(e,'visitDate')));
 const apps=mineApptAll.filter(a=>inR(dOf(a,'dateTime'))&&String(a.payload.dateTime||'').slice(0,10)<=to);
 const count=(st:string)=>apps.filter(a=>a.status===st).length;
 // patients
 const seenNames=new Set([...encs.map(e=>lc(e.payload.patient)),...apps.filter(a=>a.status==='completed'||a.status==='follow_up').map(a=>lc(a.payload.patient||a.payload.customer))].filter(Boolean));
 const firstVisit:Record<string,string>={};for(const e of [...mineEncAll].sort((x,y)=>dOf(x,'visitDate').localeCompare(dOf(y,'visitDate'))))if(!firstVisit[lc(e.payload.patient)])firstVisit[lc(e.payload.patient)]=dOf(e,'visitDate');
 const newN=[...seenNames].filter(n=>firstVisit[n]&&inR(firstVisit[n])).length;
 const myPatientNames=new Set([...patients.filter(p=>p.status!=='archived'&&(actor.role==='doctor'||same(p.payload.assignedDoctor,name))).map(p=>lc(p.payload.name)),...seenNames,...mineApptAll.map(a=>lc(a.payload.patient||a.payload.customer))].filter(Boolean));
 const visitsBy:Record<string,number>={};for(const e of encs)visitsBy[lc(e.payload.patient)]=(visitsBy[lc(e.payload.patient)]||0)+1;
 const returning=Object.values(visitsBy).filter(n=>n>1).length;
 // services done: completed bookings + treatment plans
 const svc:Record<string,{name:string;times:number;value:number}>={};
 const price=(n:string)=>{const sv=services.find(x=>same(x.payload.name,n));return sv?Number(sv.payload.price||0)*(1-Number(sv.payload.discountPercent||0)/100):0;};
 for(const a of apps.filter(a=>a.status==='completed'||a.status==='follow_up')){const n=String(a.payload.service||'Other');const k=lc(n);svc[k]=svc[k]||{name:n,times:0,value:0};svc[k].times++;svc[k].value+=price(n);}
 const myPlans=plans.filter(p=>same(p.payload.doctor,name)&&inR(dOf(p,'created_at')));
 const planStats={total:myPlans.length,completed:myPlans.filter(p=>p.status==='completed').length,inProgress:myPlans.filter(p=>p.status==='in_progress').length,planned:myPlans.filter(p=>p.status==='planned').length,sessionsDone:myPlans.reduce((n,p)=>n+Number(p.payload.completedSessions||0),0)};
 // sold to this doctor's patients
 const sold:Record<string,{count:number;amount:number}>={};const items:Record<string,{name:string;type:string;qty:number;amount:number}>={};let billed=0,collected=0,outstanding=0,invN=0;
 for(const inv of invoices){if(!['finalized','paid','partially_paid','overdue'].includes(inv.status))continue;if(!myPatientNames.has(lc(inv.payload.customer||inv.payload.patient)))continue;if(!inR(dOf(inv,'issueDate')))continue;
  invN++;billed+=Number(inv.payload.total||0);collected+=Number(inv.payload.paid||0);outstanding+=Number(inv.payload.balance||0);
  for(const l of (Array.isArray(inv.payload.lines)?inv.payload.lines:[])){const t=String(l.itemType||'charge');const amt=Number(l.amount??Number(l.quantity||1)*Number(l.unitPrice||0));sold[t]=sold[t]||{count:0,amount:0};sold[t].count+=Number(l.quantity||1);sold[t].amount+=amt;
   const k=t+':'+lc(l.description);items[k]=items[k]||{name:String(l.description||''),type:t,qty:0,amount:0};items[k].qty+=Number(l.quantity||1);items[k].amount+=amt;}}
 // medicines
 const med:Record<string,{name:string;n:number}>={};for(const r of rx.filter(r=>same(r.payload.doctor,name)&&inR(dOf(r,'created_at')))){const k=lc(r.payload.medicine);med[k]=med[k]||{name:String(r.payload.medicine),n:0};med[k].n++;}
 const rxEnc=new Set(rx.filter(r=>same(r.payload.doctor,name)&&inR(dOf(r,'created_at'))).map(r=>String(r.payload.encounter||r.id)));
 // visits per month (last 12 months of the period)
 // visits over time: one point per day (short periods), per week, or per month, with empty days filled in so the line is honest
 const spanDays=Math.round((Date.parse(to)-Date.parse(from))/864e5)+1;const unit=spanDays<=45?'day':spanDays<=200?'week':'month';
 const bucketOf=(d:string)=>{if(unit==='day')return d;if(unit==='month')return d.slice(0,7);const t=new Date(d+'T00:00:00Z');const dow=(t.getUTCDay()+6)%7;return new Date(t.getTime()-dow*864e5).toISOString().slice(0,10);};
 const counts:Record<string,number>={};for(const e of encs){const k=bucketOf(dOf(e,'visitDate'));counts[k]=(counts[k]||0)+1;}
 const keys:string[]=[];{let t=Date.parse(from+'T00:00:00Z');const end=Date.parse(to+'T00:00:00Z');while(t<=end){const k=bucketOf(new Date(t).toISOString().slice(0,10));if(keys[keys.length-1]!==k)keys.push(k);t+=864e5;}}
 const points=keys.slice(-60).map(k=>({key:k,visits:counts[k]||0}));
 const top=<T,>(o:Record<string,T>,key:(x:T)=>number,n:number)=>Object.values(o).sort((x,y)=>key(y)-key(x)).slice(0,n);
 const days=Math.max(1,Math.round((Date.parse(today)-Date.parse(joined))/864e5)+1);
 res.json({doctor:name,designation:st?.payload.designation||'',qualifications:st?.payload.qualifications||'',period,from,to,joined,days,
  patients:{seen:seenNames.size,newPatients:newN,returning,assigned:myPatientNames.size},
  visits:{total:encs.length,appointmentsDone:count('completed')+count('follow_up'),cancelled:count('cancelled'),noShow:count('no_show'),upcoming:mineApptAll.filter(a=>String(a.payload.dateTime||'').slice(0,10)>today&&!['cancelled','rescheduled'].includes(a.status)).length,prescriptions:rxEnc.size},
  services:top(svc,x=>x.times,12),treatments:planStats,
  sold:{invoices:invN,billed,collected,outstanding,byType:Object.entries(sold).map(([type,v])=>({type,...v})).sort((x,y)=>y.amount-x.amount),topItems:top(items,x=>x.amount,10)},
  medicines:top(med,x=>x.n,8),series:{unit,points}});
}));

router.get('/patients/:id',wrap(async(req,res)=>{
 const {actor}=who(req);
 const patients=await allRecords('patients',actor);const p=patients.find(x=>x.id===req.params.id);if(!p)throw new HttpError(404,'Patient not found');
 const n=p.payload.name;const mineOf=(r:any)=>same(r.payload.patient,n);
 const [enc,rx,plans,files,consents]=await Promise.all([allRecords('encounters',actor),allRecords('prescriptions',actor),allRecords('treatmentplans',actor),allRecords('patientfiles',actor),allRecords('consents',actor)]);
 const encounters=enc.filter(mineOf).sort((a,b)=>String(b.payload.visitDate||b.created_at).localeCompare(String(a.payload.visitDate||a.created_at))).map(e=>({id:e.id,status:e.status,...e.payload,activity:undefined}));
 const pres=rx.filter(mineOf).map(r=>({id:r.id,status:r.status,...r.payload,activity:undefined})).sort((x:any,y:any)=>(x.lineNo||0)-(y.lineNo||0));
 res.json({doctorInfo:await docInfo(actor,who(req).name),doctorProfile:await docProfile(actor,who(req).name),patient:{id:p.id,...p.payload,activity:undefined,age:age(p.payload.dateOfBirth)},encounters,prescriptions:pres,
  plans:plans.filter(mineOf).map(r=>({id:r.id,status:r.status,...r.payload,activity:undefined})),files:files.filter(mineOf).length,consents:consents.filter(mineOf).map(r=>({id:r.id,status:r.status,...r.payload,activity:undefined}))});
}));

router.post('/visit',wrap(async(req,res)=>{
 if(req.user!.role!=='doctor')throw new HttpError(403,'Only doctors can write prescriptions.');
 const {actor,name}=who(req);const b=req.body||{};
 const patients=await allRecords('patients',actor);const p=patients.find(x=>x.id===b.patientId);if(!p)throw new HttpError(404,'Patient not found');
 const meds=(Array.isArray(b.medicines)?b.medicines:[]).filter((m:any)=>String(m?.medicine||'').trim());
 const proc=String(b.procedure||'').trim();
 const txt=(k:string)=>String(b[k]||'').trim();
 if(!['diagnosis','symptoms','notes','advice','history','observations','investigations'].some(k=>txt(k))&&!meds.length&&!proc)throw new HttpError(400,'Write at least a diagnosis, a treatment or a medicine.');
 if(meds.length>20)throw new HttpError(400,'Too many medicines in one prescription (20 maximum).');
 if(p.status!=='active')throw new HttpError(409,'This patient record is not active.');
 for(const k of ['symptoms','diagnosis','observations','advice','notes','planNotes','history','investigations','followUpNote'])if(String(b[k]||'').length>4000)throw new HttpError(400,`The ${k} text is too long (4000 characters maximum).`);
 const patient=p.payload.name;let visitDate=clinicNow();let enc:any;
 // today's booking of this patient with this doctor (if any): the visit is linked to it and moves it forward
 const replaceId=String(b.replaceEncounterId||'');const nextVisit=/^\d{4}-\d{2}-\d{2}$/.test(txt('followUpDate'))?txt('followUpDate'):'';
 const todayAppt=b.encounterId||replaceId?undefined:(await allRecords('appointments',actor)).filter(a=>same(a.payload.doctor,name)&&same(a.payload.patient||a.payload.customer,patient)&&String(a.payload.dateTime||'').slice(0,10)===clinicToday()&&!['cancelled','rescheduled','no_show','completed'].includes(a.status)).sort((x,y)=>String(x.payload.dateTime).localeCompare(String(y.payload.dateTime)))[0];
 if(replaceId){
  enc=await getRecord('encounters',replaceId,actor);if(!enc)throw new HttpError(404,'Visit not found');
  if(!same(enc.payload.patient,patient))throw new HttpError(409,'This visit belongs to a different patient.');
  if(!same(enc.payload.doctor,name))throw new HttpError(409,'This visit belongs to a different doctor.');
  visitDate=String(enc.payload.visitDate||visitDate);
  for(const r of (await allRecords('prescriptions',actor)).filter(r=>String(r.payload.encounter||'')===enc.id&&r.status!=='cancelled'))await patchRow(r,{},actor,['Replaced by the updated prescription'],'cancelled');
  for(const t of (await allRecords('treatmentplans',actor)).filter(t=>String(t.payload.encounter||'')===enc.id&&!['cancelled','completed'].includes(t.status)))await patchRow(t,{},actor,['Replaced by the updated prescription'],'cancelled');
  enc=await patchRow(enc,{symptoms:txt('symptoms')||'Not recorded',diagnosis:txt('diagnosis')||'Not recorded',observations:txt('observations'),history:txt('history'),investigations:txt('investigations'),notes:String(b.advice||b.notes||''),
   followUpDate:/^\d{4}-\d{2}-\d{2}$/.test(txt('followUpDate'))?txt('followUpDate'):'',followUpNote:txt('followUpNote'),pad:b.pad&&typeof b.pad==='object'?JSON.stringify(b.pad).slice(0,20000):'',
   treatmentPlan:proc?`${proc}${b.sessions?` · ${b.sessions} session(s)`:''}`:''},actor,['Prescription updated',`${meds.length} medicine(s)${proc?' + treatment':''}`]);
 }
 else if(b.encounterId){
  enc=await getRecord('encounters',String(b.encounterId),actor);if(!enc)throw new HttpError(404,'Visit not found');
  if(!same(enc.payload.patient,patient))throw new HttpError(409,'This visit belongs to a different patient.');
  if(enc.payload.doctor&&!same(enc.payload.doctor,name))throw new HttpError(409,'This visit belongs to a different doctor.');
  visitDate=String(enc.payload.visitDate||visitDate);const adv=String(b.advice||b.notes||'').trim();
  const patch:any={};const treat=proc?`${proc}${b.sessions?` · ${b.sessions} session(s)`:''}`:'';
  if(enc.status==='draft'){if(String(b.symptoms||'').trim())patch.symptoms=String(b.symptoms).trim();if(String(b.diagnosis||'').trim())patch.diagnosis=String(b.diagnosis).trim();
   if(!String(enc.payload.symptoms||'').trim()&&!patch.symptoms)patch.symptoms='Not recorded';if(!String(enc.payload.diagnosis||'').trim()&&!patch.diagnosis)patch.diagnosis='Not recorded';}
  if(treat)patch.treatmentPlan=[enc.payload.treatmentPlan,treat].filter(Boolean).join('; ');
  if(adv)patch.notes=[enc.payload.notes,adv].filter(Boolean).join(String.fromCharCode(10));
  enc=await patchRow(enc,patch,actor,['Prescription added',`${meds.length} medicine(s)${proc?' + treatment':''}`]);
 }
 else enc=await createRecord('encounters',{patient,doctor:name,visitDate,symptoms:String(b.symptoms||'').trim()||'Not recorded',diagnosis:String(b.diagnosis||'').trim()||'Not recorded',observations:txt('observations'),history:txt('history'),investigations:txt('investigations'),followUpDate:/^\d{4}-\d{2}-\d{2}$/.test(txt('followUpDate'))?txt('followUpDate'):'',followUpNote:txt('followUpNote'),pad:b.pad&&typeof b.pad==='object'?JSON.stringify(b.pad).slice(0,20000):'',treatmentPlan:proc?`${proc}${b.sessions?` · ${b.sessions} session(s)`:''}`:'',notes:String(b.advice||b.notes||''),...(todayAppt?{appointment:todayAppt.id}:{})},actor,{system:true});
 const doctorName=String(enc.payload.doctor||name);
 const startLine=b.encounterId?(await allRecords('prescriptions',actor)).filter(r=>String(r.payload.encounter||'')===enc.id).length:0;
 const rxRows:any[]=[];
 for(const [i,m] of meds.entries())rxRows.push(await createRecord('prescriptions',{patient,doctor:doctorName,medicine:String(m.medicine).slice(0,120),dose:String(m.dose||'').slice(0,60),frequency:String(m.frequency||'').slice(0,60),duration:String(m.duration||'').slice(0,60),instructions:String(m.instructions||'').slice(0,300),encounter:enc.id,lineNo:startLine+i+1},actor,{system:true}));
 let plan:any=null;
 if(proc)plan=await createRecord('treatmentplans',{patient,doctor:doctorName,procedure:proc.slice(0,160),sessions:Number(b.sessions)||1,instructions:String(b.planNotes||'').slice(0,500),followUpDate:/^\d{4}-\d{2}-\d{2}$/.test(String(b.followUpDate||''))?b.followUpDate:undefined,encounter:enc.id},actor);
 let finalized=enc.status!=='draft';if(!finalized){try{await runAction('encounters',enc.id,'finalize',{},actor);finalized=true;}catch{}}
 // the booked appointment follows the doctor's work: check in -> consultation -> completed (each step only when it applies)
 if(todayAppt){let st=todayAppt.status;const next:Record<string,string>={check_in:'checked_in',start_consultation:'in_progress',complete:'completed'};
  for(const step of ['check_in','start_consultation','complete']){const need=step==='check_in'?['pending','confirmed','rescheduled']:step==='start_consultation'?['checked_in']:['in_progress'];if(!need.includes(st))continue;try{await runAction('appointments',todayAppt.id,step,{},actor);st=next[step];}catch{break;}}
  if(st==='completed'&&nextVisit)await patchRow(todayAppt,{followUpDate:nextVisit},actor,['Follow-up planned',nextVisit],'follow_up');}
 else if(replaceId&&enc.payload.appointment){ // the same pad saved again: keep the booking's status in step with the follow-up date
  const ap=await getRecord('appointments',String(enc.payload.appointment),actor);
  if(ap&&ap.status==='completed'&&nextVisit)await patchRow(ap,{followUpDate:nextVisit},actor,['Follow-up planned',nextVisit],'follow_up');
  else if(ap&&ap.status==='follow_up'&&!nextVisit)await patchRow(ap,{followUpDate:''},actor,['Follow-up removed'],'completed');
  else if(ap&&ap.status==='follow_up'&&String(ap.payload.followUpDate||'')!==nextVisit)await patchRow(ap,{followUpDate:nextVisit},actor,['Follow-up date changed',nextVisit]);}
 await audit(actor.id,actor.branchId,'DOCTOR_VISIT','encounters',enc.id,{patient,medicines:meds.length,treatment:!!proc});
 res.status(201).json({ok:true,finalized,encounterId:enc.id,visitDate,doctor:doctorName,doctorInfo:await docInfo(actor,doctorName),doctorProfile:await docProfile(actor,doctorName),patient:{id:p.id,name:patient,code:p.payload.patientCode||'',age:ageOf(p.payload),gender:p.payload.gender||'',phone:p.payload.phone||'',address:p.payload.address||'',bloodGroup:p.payload.bloodGroup||'',allergies:allergy(p.payload.allergies)},
  history:String(enc.payload.history||''),observations:String(enc.payload.observations||''),investigations:String(enc.payload.investigations||''),followUpNote:String(enc.payload.followUpNote||''),
  diagnosis:String(enc.payload.diagnosis||b.diagnosis||''),symptoms:String(enc.payload.symptoms||b.symptoms||''),advice:String(enc.payload.notes||b.advice||b.notes||''),followUpDate:b.followUpDate||'',treatment:proc?{procedure:proc,sessions:Number(b.sessions)||1}:null,
  medicines:rxRows.map(r=>({id:r.id,medicine:r.payload.medicine,dose:r.payload.dose,frequency:r.payload.frequency,duration:r.payload.duration,instructions:r.payload.instructions})),planId:plan?.id||null});
}));
router.get('/rx/:kind/:id',wrap(async(req,res)=>{
 const kind=String(req.params.kind);if(!['prescriptions','encounters'].includes(kind))throw new HttpError(404,'Unknown record type');
 const actor=req.user! as Actor;if(!(await can(actor.role,kind,'view')))throw new HttpError(403,'Your role cannot open prescriptions');
 const rec=await getRecord(kind,String(req.params.id),actor);if(!rec)throw new HttpError(404,'Record not found');
 const encId=kind==='encounters'?rec.id:String(rec.payload.encounter||'');
 const enc=encId?(kind==='encounters'?rec:await getRecord('encounters',encId,actor)):null;
 const all=await allRecords('prescriptions',actor);
 const meds=(encId?all.filter(r=>String(r.payload.encounter||'')===encId&&r.status!=='cancelled'):[rec]).sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)));
 const patientName=String(enc?.payload.patient||rec.payload.patient||'');const doctor=String(enc?.payload.doctor||rec.payload.doctor||'');
 const pat=(await allRecords('patients',actor)).find(p=>same(p.payload.name,patientName));const pp=pat?.payload||{};
 const plan=encId?(await allRecords('treatmentplans',actor)).find(t=>String(t.payload.encounter||'')===encId):null;
 res.json({doctor,doctorInfo:await docInfo(actor,doctor),doctorProfile:await docProfile(actor,doctor),visitDate:String(enc?.payload.visitDate||rec.created_at),
  patient:{name:patientName,code:pp.patientCode||'',age:ageOf(pp),gender:pp.gender||'',phone:pp.phone||'',address:pp.address||'',bloodGroup:pp.bloodGroup||'',allergies:pp.allergies||''},
  symptoms:String(enc?.payload.symptoms||''),diagnosis:String(enc?.payload.diagnosis||''),advice:String(enc?.payload.notes||''),
  history:String(enc?.payload.history||''),observations:String(enc?.payload.observations||''),investigations:String(enc?.payload.investigations||''),followUpNote:String(enc?.payload.followUpNote||''),
  followUpDate:String(plan?.payload.followUpDate||enc?.payload.followUpDate||''),treatment:plan?{procedure:plan.payload.procedure,sessions:Number(plan.payload.sessions)||1}:null,
  medicines:(kind==='prescriptions'&&!meds.length?[rec]:meds).map(r=>({medicine:r.payload.medicine||'',dose:r.payload.dose||'',frequency:r.payload.frequency||'',duration:r.payload.duration||'',instructions:r.payload.instructions||''})),
  rxNo:String(encId||rec.id).slice(0,8).toUpperCase()});
}));

// ── prescription pad ──
router.put('/header',wrap(async(req,res)=>{
 const {actor,name}=who(req);
 const st=(await allRecords('staff',actor)).find(s=>s.payload.role==='doctor'&&same(s.payload.name,name));if(!st)throw new HttpError(404,'Doctor record not found');
 const b=req.body||{};for(const side of ['bn','en'])for(const k of HDR_KEYS)if(String(b?.[side]?.[k]??'').length>160)throw new HttpError(400,'Each header line can be at most 160 characters.');
 const header=cleanHeader(b);
 await patchRow(st,{rxHeader:header||null},actor,['Prescription header updated']);
 res.json({ok:true,header});
}));
router.get('/profile',wrap(async(req,res)=>{const {actor,name}=who(req);res.json({doctor:name,doctorProfile:await docProfile(actor,name)});}));

// words for each pad section, saved groups, and this doctor's templates (all from MySQL)
router.get('/rxterms',wrap(async(req,res)=>{
 const {actor,name}=who(req);const rows=(await ensureRxTerms(actor)).filter(r=>r.status==='active').sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at))||Number(a.payload.sort||0)-Number(b.payload.sort||0));
 res.json({terms:rows.filter(r=>r.payload.kind!=='template').map(r=>({id:r.id,section:r.payload.section,name:r.payload.name,tab:r.payload.tab||'',kind:r.payload.kind||'term',items:Array.isArray(r.payload.items)?r.payload.items:[]})),
  templates:rows.filter(r=>r.payload.kind==='template'&&same(r.payload.doctor,name)).map(r=>{let pad={};try{pad=JSON.parse(String(r.payload.pad||'{}'));}catch{}return {id:r.id,name:r.payload.name,pad};}).sort((a,b)=>String(a.name).localeCompare(String(b.name)))});
}));
router.post('/rxterms',wrap(async(req,res)=>{
 const {actor,name}=who(req);const b=req.body||{};const kind=['term','group','template'].includes(b.kind)?b.kind:'term';
 const nm=String(b.name||'').trim();if(!nm)throw new HttpError(400,'Write a name first.');if(nm.length>300)throw new HttpError(400,'That name is too long (300 characters maximum).');
 const section=kind==='template'?'template':String(b.section||'');if(kind!=='template'&&!RX_SECTIONS.includes(section))throw new HttpError(400,'Unknown section.');
 const all=(await ensureRxTerms(actor)).filter(r=>r.status==='active');
 const twin=all.find(r=>r.payload.section===section&&(r.payload.kind||'term')===kind&&same(r.payload.name,nm)&&(kind!=='template'||same(r.payload.doctor,name))&&(kind!=='term'||lc(r.payload.tab)===lc(b.tab)));
 if(twin&&kind==='term')return res.json({id:twin.id,section,name:twin.payload.name,tab:twin.payload.tab||'',kind,items:[],existing:true});
 if(twin)throw new HttpError(409,'A '+kind+' named "'+twin.payload.name+'" already exists.');
 const items=kind==='group'?(Array.isArray(b.items)?b.items:[]).map((x:any)=>String(x||'').trim()).filter(Boolean).slice(0,60):[];
 if(kind==='group'&&!items.length)throw new HttpError(400,'Select the words to keep in this group first.');
 const pad=kind==='template'?JSON.stringify(b.pad||{}):'';if(pad.length>20000)throw new HttpError(400,'This template is too large.');
 const row=await createRecord('rxterms',{section,name:nm,tab:kind==='term'?String(b.tab||''):'',kind,items,doctor:kind==='template'?name:'',pad},actor,{system:true,status:'active'});
 res.status(201).json({id:row.id,section,name:nm,tab:row.payload.tab||'',kind,items,pad:b.pad||{}});
}));
router.delete('/rxterms/:id',wrap(async(req,res)=>{
 const {actor,name}=who(req);const row=await getRecord('rxterms',String(req.params.id),actor);if(!row||row.status!=='active')throw new HttpError(404,'Not found');
 if(row.payload.kind==='template'&&!same(row.payload.doctor,name))throw new HttpError(403,'This template belongs to another doctor.');
 await patchRow(row,{},actor,['Removed from the prescription pad'],'archived');res.json({ok:true});
}));

// quick registration from the pad: same patient ID rules as the front desk
router.post('/patients',wrap(async(req,res)=>{
 const {actor,name}=who(req);const b=req.body||{};const nm=String(b.name||'').trim();const phone=String(b.phone||'').trim();
 if(!nm)throw new HttpError(400,'Write the patient name.');if(!phone)throw new HttpError(400,'Write a phone number.');
 const ag=String(b.age??'').trim();if(ag&&!(Number(ag)>=0&&Number(ag)<=130))throw new HttpError(400,'Age must be between 0 and 130.');
 const pt=await sys('patients',{name:nm,phone,age:ag===''?'':Number(ag),gender:['Female','Male','Other'].includes(b.gender)?b.gender:'',address:String(b.address||'').trim(),assignedDoctor:name},'active',actor);forgetDoctorPatients(actor.id);
 res.status(201).json({id:pt.id,name:pt.payload.name,code:pt.payload.patientCode||'',phone:pt.payload.phone||'',age:ageOf(pt.payload),gender:pt.payload.gender||''});
}));

// prescription by SMS (queued; the clinic has no SMS provider connected yet)
router.post('/visit/:id/sms',wrap(async(req,res)=>{
 const {actor}=who(req);const enc=await getRecord('encounters',String(req.params.id),actor);if(!enc)throw new HttpError(404,'Visit not found');
 const pt=(await allRecords('patients',actor)).find(p=>same(p.payload.name,enc.payload.patient));
 const meds=(await allRecords('prescriptions',actor)).filter(r=>String(r.payload.encounter||'')===enc.id&&r.status!=='cancelled').sort((x,y)=>(x.payload.lineNo||0)-(y.payload.lineNo||0));
 const s=(v:any)=>{const t=String(v??'').trim();return t&&t!=='Not recorded'?t:'';};const one=(v:any)=>s(v).split(String.fromCharCode(10)).join(', ');
 const parts=['Dear '+enc.payload.patient+', your prescription from '+enc.payload.doctor+' ('+String(enc.payload.visitDate||'').slice(0,10)+').',
  s(enc.payload.diagnosis)?'Diagnosis: '+one(enc.payload.diagnosis)+'.':'',
  meds.length?'Rx: '+meds.map((m,i)=>(i+1)+'. '+[m.payload.medicine,m.payload.dose,m.payload.frequency,m.payload.duration].filter(Boolean).join(' ')).join('; ')+'.':'',
  s(enc.payload.investigations)?'Tests: '+one(enc.payload.investigations)+'.':'',
  s(enc.payload.followUpDate)?'Next visit: '+enc.payload.followUpDate+'.':''].filter(Boolean);
 const text=parts.join(' ').slice(0,900);
 const out=await sendMessage(actor,{channel:'SMS',to:String(pt?.payload.phone||''),name:String(enc.payload.patient||''),message:text,subject:'Prescription'});
 await patchRow(enc,{smsSentAt:clinicNow()},actor,[out.delivered?'Prescription SMS sent':'Prescription SMS queued',String(pt?.payload.phone||'')]);
 res.json({ok:true,message:smsNote(out,String(pt?.payload.phone||''))});
}));
export default router;
