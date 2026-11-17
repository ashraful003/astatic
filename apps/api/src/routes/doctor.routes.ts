import {Router,Request,Response,NextFunction} from 'express';
import {auth} from '../middleware/auth';
import {allRecords,createRecord,HttpError} from '../services/record.service';
import {runAction} from '../services/action.service';
import {clinicToday,clinicNow} from '../services/clock';
import {audit} from '../services/audit.service';
import {Actor} from '../services/store';

// Doctor portal: "my patients" and a one-screen visit (notes + treatment + prescription).
const router=Router();router.use(auth);
const wrap=(fn:(req:Request,res:Response)=>Promise<any>)=>(req:Request,res:Response,next:NextFunction)=>fn(req,res).catch((e:any)=>{
 if(e instanceof HttpError)return res.status(e.status).json({message:e.message});
 console.error(e);res.status(500).json({message:'Internal server error'});
});
const lc=(v:any)=>String(v??'').trim().toLowerCase();
const same=(a:any,b:any)=>lc(a)!==''&&lc(a)===lc(b);
// the doctor themself; an admin may look at a doctor's portal with ?doctor=Name
function who(req:Request):{actor:Actor;name:string}{
 const u=req.user!;
 if(u.role==='doctor')return {actor:u as any,name:String(u.name||'')};
 if(['super_admin','clinic_admin','branch_manager'].includes(u.role)){const n=String(req.query.doctor||req.body?.doctor||'');if(!n)throw new HttpError(400,'Choose a doctor');return {actor:u as any,name:n};}
 throw new HttpError(403,'This page is for doctors');
}
// "Consultant Dermatologist · MBBS, FCPS · BMDC 12345" printed under the signature
async function docInfo(actor:Actor,name:string){
 const st=(await allRecords('staff',actor)).find(s=>s.payload.role==='doctor'&&same(s.payload.name,name));
 return st?[st.payload.designation,st.payload.qualifications,st.payload.licenseNo?`Reg. ${st.payload.licenseNo}`:''].filter(Boolean).join(' · '):'';
}
const age=(dob:any)=>{const d=String(dob||'').slice(0,10);if(!d)return null;const b=new Date(d+'T00:00');return isNaN(+b)?null:Math.floor((Date.now()-+b)/31557600000);};

router.get('/patients',wrap(async(req,res)=>{
 const {actor,name}=who(req);const today=clinicToday();
 const [patients,appts,enc]=await Promise.all([allRecords('patients',actor),allRecords('appointments',actor),allRecords('encounters',actor)]);
 const mineAppts=appts.filter(a=>same(a.payload.doctor,name)&&a.status!=='cancelled');
 const list=patients.filter(p=>p.status!=='archived'&&(actor.role==='doctor'||same(p.payload.assignedDoctor,name)||mineAppts.some(a=>same(a.payload.patient||a.payload.customer,p.payload.name)))).map(p=>{
  const todays=mineAppts.filter(a=>same(a.payload.patient||a.payload.customer,p.payload.name)&&String(a.payload.dateTime||'').slice(0,10)===today).sort((a,b)=>String(a.payload.dateTime).localeCompare(String(b.payload.dateTime)));
  const visits=enc.filter(e=>same(e.payload.patient,p.payload.name)).sort((a,b)=>String(b.payload.visitDate||b.created_at).localeCompare(String(a.payload.visitDate||a.created_at)));
  const t=todays[0];
  return {id:p.id,name:p.payload.name,code:p.payload.patientCode||'',age:age(p.payload.dateOfBirth),gender:p.payload.gender||'',phone:p.payload.phone||'',allergies:p.payload.allergies||'',alerts:p.payload.alerts||'',
   assignedDoctor:p.payload.assignedDoctor||'',today:t?{time:String(t.payload.dateTime||'').slice(11,16),service:t.payload.service||'',status:t.status}:null,visits:visits.length,lastVisit:visits[0]?String(visits[0].payload.visitDate||visits[0].created_at).slice(0,10):''};
 });
 // today's patients first (by time), then the rest by name
 list.sort((a,b)=>a.today&&b.today?a.today.time.localeCompare(b.today.time):a.today?-1:b.today?1:String(a.name).localeCompare(String(b.name)));
 res.json({doctor:name,date:today,patients:list});
}));

// every active doctor, for an admin previewing a doctor's portal (no list-size limit)
router.get('/doctors',wrap(async(req,res)=>{
 if(!['super_admin','clinic_admin','branch_manager'].includes(req.user!.role))throw new HttpError(403,'Admins only');
 const staff=await allRecords('staff',req.user as any);
 res.json({doctors:[...new Set(staff.filter(s=>s.payload.role==='doctor'&&s.status==='active').map(s=>String(s.payload.name||'')).filter(Boolean))].sort((x,y)=>x.localeCompare(y))});
}));

// names only, for the medicine and treatment pick-lists
router.get('/lookups',wrap(async(req,res)=>{
 const {actor}=who(req);
 const [prods,svcs]=await Promise.all([allRecords('products',actor),allRecords('services',actor)]);
 const uniq=(a:string[])=>[...new Set(a.map(x=>String(x||'').trim()).filter(Boolean))].sort((x,y)=>x.localeCompare(y));
 res.json({medicines:uniq(prods.filter(p=>p.status==='active').map(p=>p.payload.name)),services:uniq(svcs.filter(s=>s.status==='active').map(s=>s.payload.name))});
}));

router.get('/patients/:id',wrap(async(req,res)=>{
 const {actor}=who(req);
 const patients=await allRecords('patients',actor);const p=patients.find(x=>x.id===req.params.id);if(!p)throw new HttpError(404,'Patient not found');
 const n=p.payload.name;const mineOf=(r:any)=>same(r.payload.patient,n);
 const [enc,rx,plans,files,consents]=await Promise.all([allRecords('encounters',actor),allRecords('prescriptions',actor),allRecords('treatmentplans',actor),allRecords('patientfiles',actor),allRecords('consents',actor)]);
 const encounters=enc.filter(mineOf).sort((a,b)=>String(b.payload.visitDate||b.created_at).localeCompare(String(a.payload.visitDate||a.created_at))).map(e=>({id:e.id,status:e.status,...e.payload,activity:undefined}));
 const pres=rx.filter(mineOf).map(r=>({id:r.id,status:r.status,...r.payload,activity:undefined})).sort((x:any,y:any)=>(x.lineNo||0)-(y.lineNo||0));
 res.json({doctorInfo:await docInfo(actor,who(req).name),patient:{id:p.id,...p.payload,activity:undefined,age:age(p.payload.dateOfBirth)},encounters,prescriptions:pres,
  plans:plans.filter(mineOf).map(r=>({id:r.id,status:r.status,...r.payload,activity:undefined})),files:files.filter(mineOf).length,consents:consents.filter(mineOf).map(r=>({id:r.id,status:r.status,...r.payload,activity:undefined}))});
}));

// One save = visit notes + treatment plan + prescription (one line per medicine), all linked to the same visit.
router.post('/visit',wrap(async(req,res)=>{
 const {actor,name}=who(req);const b=req.body||{};
 const patients=await allRecords('patients',actor);const p=patients.find(x=>x.id===b.patientId);if(!p)throw new HttpError(404,'Patient not found');
 const meds=(Array.isArray(b.medicines)?b.medicines:[]).filter((m:any)=>String(m?.medicine||'').trim());
 const proc=String(b.procedure||'').trim();
 if(!String(b.diagnosis||'').trim()&&!String(b.symptoms||'').trim()&&!String(b.notes||'').trim()&&!meds.length&&!proc)throw new HttpError(400,'Write at least a diagnosis, a treatment or a medicine.');
 if(meds.length>20)throw new HttpError(400,'Too many medicines in one prescription (20 maximum).');
 if(p.status!=='active')throw new HttpError(409,'This patient record is not active.');
 for(const k of ['symptoms','diagnosis','observations','advice','notes','planNotes'])if(String(b[k]||'').length>4000)throw new HttpError(400,`The ${k} text is too long (4000 characters maximum).`);
 const patient=p.payload.name;const visitDate=clinicNow();
 const enc=await createRecord('encounters',{patient,doctor:name,visitDate,symptoms:String(b.symptoms||'').trim()||'Not recorded',diagnosis:String(b.diagnosis||'').trim()||'Not recorded',observations:String(b.observations||''),treatmentPlan:proc?`${proc}${b.sessions?` · ${b.sessions} session(s)`:''}`:'',notes:String(b.advice||b.notes||'')},actor,{system:true}); // system: lets the read-only advice/notes field be stored (every other field is built here, not taken from the request)
 const rxRows:any[]=[];
 for(const [i,m] of meds.entries())rxRows.push(await createRecord('prescriptions',{patient,doctor:name,medicine:String(m.medicine).slice(0,120),dose:String(m.dose||'').slice(0,60),frequency:String(m.frequency||'').slice(0,60),duration:String(m.duration||'').slice(0,60),instructions:String(m.instructions||'').slice(0,300),encounter:enc.id,lineNo:i+1},actor,{system:true})); // lineNo keeps the order the doctor wrote them in
 let plan:any=null;
 if(proc)plan=await createRecord('treatmentplans',{patient,doctor:name,procedure:proc.slice(0,160),sessions:Number(b.sessions)||1,instructions:String(b.planNotes||'').slice(0,500),followUpDate:/^\d{4}-\d{2}-\d{2}$/.test(String(b.followUpDate||''))?b.followUpDate:undefined,encounter:enc.id},actor);
 // sign the visit so it is part of the medical record
 let finalized=false;try{await runAction('encounters',enc.id,'finalize',{},actor);finalized=true;}catch{/* stays a draft the doctor can finish from Clinical Records */}
 await audit(actor.id,actor.branchId,'DOCTOR_VISIT','encounters',enc.id,{patient,medicines:meds.length,treatment:!!proc});
 res.status(201).json({ok:true,finalized,encounterId:enc.id,visitDate,doctor:name,doctorInfo:await docInfo(actor,name),patient:{id:p.id,name:patient,code:p.payload.patientCode||'',age:age(p.payload.dateOfBirth),gender:p.payload.gender||'',phone:p.payload.phone||''},
  diagnosis:String(b.diagnosis||''),symptoms:String(b.symptoms||''),advice:String(b.advice||b.notes||''),followUpDate:b.followUpDate||'',treatment:proc?{procedure:proc,sessions:Number(b.sessions)||1}:null,
  medicines:rxRows.map(r=>({id:r.id,medicine:r.payload.medicine,dose:r.payload.dose,frequency:r.payload.frequency,duration:r.payload.duration,instructions:r.payload.instructions})),planId:plan?.id||null});
}));
export default router;
