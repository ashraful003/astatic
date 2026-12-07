// Calendar → appointment → "Consent form": the clinic's Client Treatment Consent Form, filled in on screen,
// saved as a consents record (with the full answers) and listed on the client's card.
import {Actor,loadOne} from './store';
import {HttpError,normalizePhone} from './record.service';
import {sys,find,findAll} from './hooks.service';
import {can} from './permissions';

const CATEGORIES=['Device-Based Treatment','Injectable Treatment','Wellness Treatment'];
const t=(v:any,max=300)=>String(v??'').trim().slice(0,max);
const doctors=async()=>(await findAll('staff',r=>r.status!=='archived'&&String(r.payload.role||'').toLowerCase()==='doctor')).map(r=>String(r.payload.name)).filter(Boolean).sort();

async function patientFor(appt:any,actor:Actor){
 const p=appt.payload;const ph=normalizePhone(p.phone);
 return (p.patientId&&await loadOne('patients',String(p.patientId),actor))
  ||(p.patientId&&await find('patients',r=>r.status!=='archived'&&String(r.payload.patientCode||'')===String(p.patientId),actor))
  ||await find('patients',r=>r.status!=='archived'&&(String(r.payload.name)===String(p.customer||p.patient)||(!!ph&&normalizePhone(r.payload.phone)===ph)),actor);
}
const ageOf=(dob:string)=>{const t=Date.parse(dob);return isNaN(t)?'':String(Math.floor((Date.now()-t)/(365.25*864e5)));};
// what the consent form can fill in from the client's profile
const clientInfo=(pt:any,a:any)=>{const p=pt.payload;const lines=(s:any)=>String(s||'').split('\n').map((x:string)=>x.trim()).filter(Boolean).join('; ');
 return {id:pt.id,name:p.name||'',code:p.patientCode||'',age:p.age?String(p.age):ageOf(p.dateOfBirth)||(a?.payload.age?String(a.payload.age):''),gender:['Male','Female'].includes(p.gender)?p.gender:'',
  phone:p.phone||a?.payload.phone||'',email:p.email||a?.payload.email||'',preferredContact:p.phone?'Phone':p.email?'Email':'',
  allergies:lines(p.allergies),conditions:lines(p.medicalHistory),other:lines(p.alerts)};};

export async function consentMeta(appointmentId:string,actor:Actor){
 const a=appointmentId?await loadOne('appointments',appointmentId,actor):null;if(appointmentId&&!a)throw new HttpError(404,'Appointment not found');
 const pt=a?await patientFor(a,actor):null;
 return {appointment:a?{id:a.id,customer:a.payload.customer||a.payload.patient||'',service:a.payload.service||'',doctor:a.payload.doctor||'',dateTime:a.payload.dateTime||''}:null,
  patient:pt?clientInfo(pt,a):null,doctors:await doctors(),categories:CATEGORIES,canSubmit:await can(actor.role,'consents','create')};
}

export async function submitConsent(input:any,actor:Actor){
 if(!(await can(actor.role,'consents','create')))throw new HttpError(403,'You cannot add consent forms.');
 const a=input.appointmentId?await loadOne('appointments',String(input.appointmentId),actor):null;if(input.appointmentId&&!a)throw new HttpError(404,'Appointment not found');
 const pt=a?await patientFor(a,actor):input.patientId?await loadOne('patients',String(input.patientId),actor):null;
 if(!pt)throw new HttpError(400,'This appointment is not linked to a client record, so the form has nowhere to go.');
 const d=input.data||{};const docs=await doctors();
 const f:Record<string,any>={name:t(d.name,120),age:t(d.age,3),gender:['Male','Female'].includes(d.gender)?d.gender:'',date:t(d.date,16),phone:t(d.phone,30),preferredContact:t(d.preferredContact,60),
  categories:(Array.isArray(d.categories)?d.categories:[]).filter((c:string)=>CATEGORIES.includes(c)),area:t(d.area,300),doctor:t(d.doctor,120),
  allergies:t(d.allergies,500),medications:t(d.medications,500),conditions:t(d.conditions,500),previous:t(d.previous,500),pregnant:['Yes','No'].includes(d.pregnant)?d.pregnant:'',other:t(d.other,500),
  agreeHistory:!!d.agreeHistory,agreeConsent:!!d.agreeConsent,clientName:t(d.clientName,120),clientDate:t(d.clientDate,16),contactId:t(d.contactId,60),doctorName:t(d.doctorName,120),doctorDate:t(d.doctorDate,16),
  clientSignature:typeof d.clientSignature==='string'&&d.clientSignature.startsWith('data:image/png;base64,')&&d.clientSignature.length<400000?d.clientSignature:'',
  doctorSignature:typeof d.doctorSignature==='string'&&d.doctorSignature.startsWith('data:image/png;base64,')&&d.doctorSignature.length<400000?d.doctorSignature:''};
 const miss=[[f.name,'Name'],[f.categories.length,'Treatment category'],[f.doctor,'Treating doctor'],[f.clientName,'Client name (declaration)'],[f.clientSignature,'Client signature'],[f.clientDate,'Date (declaration)']].filter(x=>!x[0]).map(x=>x[1]);
 if(miss.length)throw new HttpError(400,`Please fill in: ${miss.join(', ')}.`);
 if(f.age&&!/^\d{1,3}$/.test(f.age))throw new HttpError(400,'Age must be a number.');
 if(docs.length&&!docs.includes(f.doctor))throw new HttpError(400,'Pick the treating doctor from the list.');
 if(!d.agreeHistory||!d.agreeConsent)throw new HttpError(400,'The client must tick both declarations.');
 const now=new Date().toISOString();
 const r=await sys('consents',{patient:pt.payload.name,patientId:pt.id,appointmentId:a?.id||'',type:'treatment',form:'Client Treatment Consent Form',
  details:[f.categories.join(', '),f.area].filter(Boolean).join(' — '),signedBy:f.clientName,signedAt:now,formData:f},'granted',actor);
 return {ok:true,id:r.id,message:`Consent form saved to ${pt.payload.name}'s profile`};
}

export async function patientConsentForms(patientId:string,actor:Actor){
 const p=await loadOne('patients',patientId,actor);if(!p)throw new HttpError(404,'Client not found');
 const rows=await findAll('consents',r=>!!r.payload.formData&&(r.payload.patientId===p.id||(!r.payload.patientId&&r.payload.patient===p.payload.name)),actor);
 return {forms:rows.sort((x,y)=>String(y.created_at).localeCompare(String(x.created_at))).map(r=>({id:r.id,status:r.status,createdAt:r.created_at,appointmentId:r.payload.appointmentId||'',data:r.payload.formData}))};
}
