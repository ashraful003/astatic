import {ResourceDef} from '../modules/registry';
import {clinicNow} from './clock';
import {Actor,Row,loadAll,saveRow} from './store';
import {createRecord,HttpError,normalizePhone,normalizeEmail,today,nowIso,money,addActivity} from './record.service';
import {exclusive,seeded,txStore} from '../db/tx';
import {state as node,link} from '../sync/state';
import {deviceNumber} from '../sync/numbers';

export const SYSTEM:Actor={id:'system',role:'super_admin',branchId:null,email:'system'};
const lc=(v:any)=>String(v??'').trim().toLowerCase();
const same=(a:any,b:any)=>lc(a)!==''&&lc(a)===lc(b);
export const ACTIVE_APPT=['pending','confirmed','checked_in','in_progress','rescheduled'];
// clinical notes and prescriptions carry the writing doctor's name: a doctor writes them under their own name and
// changes or signs only their own. A colleague's note on a shared patient stays readable and printable.
export const DOCTOR_OWN=['encounters','prescriptions'];
export const notDoctorsOwn=(key:string,row:{payload:Record<string,any>}|null,actor:Actor)=>actor.role==='doctor'&&DOCTOR_OWN.includes(key)&&!!row&&lc(row.payload.doctor)!==''&&!same(row.payload.doctor,actor.name);
import {sendSmsNow} from './sms';
import {hospitalAdmin,HOSPITAL_ONLY} from './permissions';
export const PROVIDER_NOTE='Provider not configured — message logged and queued, nothing left the system.';
export const sys=(key:string,payload:Record<string,any>,status?:string,actor:Actor=SYSTEM)=>createRecord(key,payload,actor,{system:true,status});
export async function find(key:string,pred:(r:Row)=>boolean,actor:Actor=SYSTEM){return (await loadAll(key,actor)).find(pred)||null;}
export async function findAll(key:string,pred:(r:Row)=>boolean=()=>true,actor:Actor=SYSTEM){return (await loadAll(key,actor)).filter(pred);}
export async function patchRow(row:Row,patch:Record<string,any>,actor:Actor,activity?:[string,string?],status?:string){
 row.payload={...row.payload,...patch};if(status){row.status=status;}row.payload.status=row.status;
 if(activity)addActivity(row.payload,actor,activity[0],activity[1]||'');
 return saveRow(row,actor);
}
export async function notify(actor:Actor,recipient:string,title:string,message:string,type='system',priority='normal'){
 return sys('notifications',{title,type,recipient,message,priority},'unread',actor);
}
export async function logDelivery(actor:Actor,channel:string,recipient:string,subject:string,error=PROVIDER_NOTE,status='queued',providerId=''){
 return sys('deliverylog',{channel,recipient,subject,providerId,error,sentAt:nowIso()},status,actor);
}
export async function isSuppressed(contact:string,channel:string){
 const c=lc(contact);const n=normalizePhone(contact);
 return !!(await find('suppression',r=>r.status==='suppressed'&&(same(r.payload.contact,c)||normalizePhone(r.payload.contact)===n&&n!=='')&&['All',channel,'',undefined].includes(r.payload.channel)));
}
export async function sendMessage(actor:Actor,o:{channel:string;to:string;name:string;message:string;marketing?:boolean;consent?:boolean;subject?:string}){
 if(!o.to)throw new HttpError(400,`No ${o.channel==='Email'?'email address':'phone number'} on record for ${o.name}`);
 if(await isSuppressed(o.to,o.channel))throw new HttpError(409,`${o.name} is on the suppression list (opted out). Message blocked.`);
 if(o.marketing&&!o.consent)throw new HttpError(409,`No recorded marketing consent for ${o.name}. Message blocked.`);
 let conv=await find('conversations',r=>same(r.payload.customer,o.name)&&r.payload.channel===o.channel&&['open','pending'].includes(r.status),actor);
 // SMS goes out through the saved gateway when there is one; otherwise it is only logged and queued
 const sms=o.channel==='SMS'?await sendSmsNow(actor,o.to,o.message):null;const attempted=!!sms?.attempted;const delivered=!!sms?.ok;
 const msg={dir:'out',text:o.message,at:new Date().toISOString(),by:actor.email||actor.id,status:delivered?'sent':attempted?'failed':'queued'};
 if(!conv){const c=await sys('conversations',{customer:o.name,channel:o.channel,subject:o.subject||'Outbound message',lastMessage:o.message,assignedTo:actor.email||'',consent:!!o.consent,messages:[msg]},'open',actor);
  conv=c;}
 else{conv.payload.messages=[msg,...(conv.payload.messages||[])];
  conv=await patchRow(conv,{lastMessage:o.message},actor,[delivered?'Message sent':attempted?'Message failed':'Message queued',o.channel]);}
 await logDelivery(actor,o.channel,o.to,o.subject||o.message.slice(0,60),delivered?'':attempted?String(sms?.detail||'Failed'):PROVIDER_NOTE,delivered?'delivered':attempted?'failed':'queued',sms?.providerId||'');
 if(attempted&&!delivered)throw new HttpError(502,`SMS could not be sent: ${sms?.detail||'the gateway refused it'}`);
 return {conv,delivered,attempted};
}
export const smsNote=(r:{delivered:boolean},phone:string)=>r.delivered?`SMS sent to ${phone}.`:`SMS queued to ${phone}. ${PROVIDER_NOTE}`;

export async function vatRate(){const s=await find('settings',r=>r.payload.key==='vat_rate');return Number(s?.payload.value)||0;}
export async function recalcInvoice(p:Record<string,any>){
 const lines=Array.isArray(p.lines)?p.lines:[];
 p.subtotal=money(lines.reduce((s:number,l:any)=>s+Number(l.amount||0),0));
 // lines edited with their own tax rate are taxed line by line; older invoices use the clinic VAT rate
 const perLine=lines.some((l:any)=>l.taxRate!==undefined&&l.taxRate!==null&&l.taxRate!=='');
 if(perLine){for(const l of lines)l.tax=money(Number(l.amount||0)*Number(l.taxRate||0)/100);p.tax=money(lines.reduce((s:number,l:any)=>s+Number(l.tax||0),0));}
 else{const taxable=Math.max(0,p.subtotal-Number(p.discount||0));p.tax=money(taxable*(await vatRate())/100);}
 const credit=Array.isArray(p.creditNotes)?p.creditNotes.reduce((s:number,c:any)=>s+Number(c.amount||0),0):0;
 p.total=money(p.subtotal-Number(p.discount||0)+p.tax-credit);p.paid=money(p.paid||0);p.balance=money(p.total-p.paid);
}
export async function refundedSoFar(invoiceNo:string,exceptId?:string){
 const rs=await findAll('refunds',r=>same(r.payload.invoiceNo,invoiceNo)&&r.id!==exceptId&&['requested','approved','processed'].includes(r.status));
 return money(rs.reduce((s,r)=>s+Number(r.payload.amount||0),0));
}
export async function applyPayment(inv:Row,amount:number,actor:Actor,ref=''){
 const p=inv.payload;p.paid=money(Number(p.paid||0)+amount);await recalcInvoice(p);
 const status=p.balance<=0.005?'paid':'partially_paid';
 await patchRow(inv,{},actor,['Payment applied',`৳${amount} ${ref}`.trim()],status);
 const cust=await find('customers',r=>same(r.payload.name,p.customer));
 if(cust)await patchRow(cust,{lifetimeValue:money(Number(cust.payload.lifetimeValue||0)+amount)},actor);
 if(status==='paid')await onInvoicePaid(inv,actor);
 await emit('payment_received',inv,actor);
}
/** what an invoice gives once it is fully paid: its packages, memberships, gift cards and points */
export async function onInvoicePaid(inv:Row,actor:Actor){
  const p=inv.payload;
  const waiting=await findAll('customerpackages',r=>r.payload.awaitingPayment===true&&same(r.payload.invoiceNo,p.invoiceNo));
  for(const w of waiting)await patchRow(w,{awaitingPayment:false},actor,['Activated','Invoice paid'],'active');
  // memberships and gift cards bought on this invoice take effect once it is paid
  let fulfilled=false;
  for(const l of (Array.isArray(p.lines)?p.lines:[])){if(l.fulfilled)continue;
   if(l.itemType==='membership'){const end=new Date();end.setMonth(end.getMonth()+(Number(l.durationMonths)||12));
    await sys('memberships',{customer:p.customer,tier:l.tier||'Silver',points:Number(l.points)||0,benefits:`Plan: ${l.description} (invoice ${p.invoiceNo})`,startDate:today(),endDate:end.toISOString().slice(0,10)},'active',actor);l.fulfilled=true;fulfilled=true;}
   else if(l.itemType==='giftcard'){const g=await find('giftcards',r=>lc(r.payload.name)===lc(l.description));
    if(g)await patchRow(g,{sold:(Number(g.payload.sold)||0)+(Number(l.quantity)||1)},actor);l.fulfilled=true;fulfilled=true;}}
  if(fulfilled)await patchRow(inv,{lines:p.lines},actor,['Fulfilled','Memberships and gift cards on this invoice are now active']);
  try{await (await import('./loyalty.service')).earnForInvoice(p,actor);}catch(e:any){console.error('[loyalty] could not post points',e?.message||e);}
}
export async function syncOverdue(actor:Actor){
 const rows=await findAll('invoices',r=>['finalized','partially_paid'].includes(r.status)&&!!r.payload.dueDate&&String(r.payload.dueDate)<today()&&Number(r.payload.balance)>0,actor);
 for(const r of rows)await seeded(`overdue|${r.id}|${r.payload.dueDate}|${Number(r.payload.paid||0)}`,async()=>{await patchRow(r,{},SYSTEM,['Marked overdue','Due date passed'],'overdue');await emit('invoice_overdue',r,SYSTEM);});
}
export async function syncExpiry(actor:Actor){
 const rows=await findAll('customerpackages',r=>r.status==='active'&&!!r.payload.expiryDate,actor);
 for(const r of rows)await seeded(`expiry|${r.id}|${r.payload.expiryDate}|${String(r.payload.expiryDate)<today()}`,async()=>{const exp=String(r.payload.expiryDate);
  if(exp<today()){
   await patchRow(r,{},SYSTEM,['Expired','Validity ended — unused sessions locked until an admin extends validity'],'expired');}
  else if(Date.parse(exp)-Date.now()<7*864e5&&Number(r.payload.available)>0){
   if(!r.payload.expiryNotified){await notify(SYSTEM,'receptionist','Package expiring soon',`${r.payload.customer}: ${r.payload.available} session(s) of ${r.payload.package} left, expires ${exp}`,'follow-up','high');
    const who=await personOf(r.payload.customer);if(who.owner)await followTask(`Package expiring ${exp}: book remaining ${r.payload.available} session(s) of ${r.payload.package}`,r.payload.customer,who.owner,clinicNow(),SYSTEM,{priority:'high'});
    await patchRow(r,{expiryNotified:true},SYSTEM);
    // fire automations once, when the package is first flagged — not on every list view
    await emit('package_expiring',r,SYSTEM);}}});
}
export async function applyDuePrices(actor:Actor){
 const due=await findAll('pricehistory',r=>r.status==='scheduled'&&String(r.payload.effectiveFrom)<=today(),actor);
 for(const h of due)await seeded(`price|${h.id}`,async()=>{const s=await find('services',r=>same(r.payload.name,h.payload.service));if(s)await patchRow(s,{price:h.payload.newPrice},SYSTEM,['Price changed',`${h.payload.oldPrice} → ${h.payload.newPrice}`]);await patchRow(h,{},SYSTEM,undefined,'applied');});
}
const lastList=new Map<string,number>();
/** the host does these checks for every device; a device does them itself only while it cannot reach the host */
export async function dailyChecks(actor:Actor=SYSTEM){
 for(const f of [syncOverdue,syncExpiry,applyDuePrices])await exclusive(()=>f(actor)).catch(e=>console.error('[daily check]',e?.message||e));
}
export async function beforeList(key:string,actor:Actor){
 if(process.env.NODE_ENV==='test'||(node.role==='device'&&link.online))return;
 // these checks are about whole days, so once every 30 seconds is plenty (they used to run on every single list request)
 if(Date.now()-(lastList.get(key)||0)<30000)return;lastList.set(key,Date.now());
 // through the write gate, so a sale being saved at the same moment and this check never work from each other's old numbers
 if(key==='invoices'||key==='customerpackages'||key==='notifications'||key==='services')
  await (txStore.getStore()?(x:Promise<any>[])=>x[0]:(x:Promise<any>[])=>Promise.race(x))([exclusive(async()=>{if(key==='invoices')await syncOverdue(actor);else if(key==='services')await applyDuePrices(actor);else await syncExpiry(actor);})
    .catch(e=>console.error('[daily check]',key,e?.message||e)),new Promise(r=>setTimeout(r,1500))]); // a list never waits long for it
}

const TRIGGER_FIELDS=(r:Row):Record<string,any>=>({...r.payload,status:r.status});
function condOk(conds:any,r:Row){
 const f=TRIGGER_FIELDS(r);
 for(const c of (Array.isArray(conds)?conds:[])){const m=String(c).match(/^(\S+)\s+(=|!=|contains)\s+(.*)$/);if(!m)continue;const [,k,op,v]=m;const val=lc(f[k]);
  if(op==='='&&val!==lc(v))return false;if(op==='!='&&val===lc(v))return false;if(op==='contains'&&!val.includes(lc(v)))return false;}
 return true;
}
export async function emit(event:string,row:Row,actor:Actor){
 try{
  const rules=await findAll('automations',r=>r.status==='active'&&r.payload.trigger===event);
  for(const rule of rules){
   const ref=`${row.module_key}:${row.id}`;const runs=await findAll('automationruns',r=>r.payload.rule===rule.payload.name);
   const log=(outcome:string,detail:string)=>sys('automationruns',{rule:rule.payload.name,event,recordRef:ref,outcome,detail,ranAt:nowIso()},outcome);
   if(!condOk(rule.payload.conditions,row)){await log('skipped','Conditions not met');continue;}
   if(runs.some(r=>r.payload.recordRef===ref&&r.payload.event===event&&r.status==='success')){await log('skipped','Duplicate prevented (idempotency)');continue;}
   const cap=Number(rule.payload.frequencyCapPerDay)||100;if(runs.filter(r=>r.status==='success'&&String(r.payload.ranAt).slice(0,10)===today()).length>=cap){await log('skipped','Daily frequency cap reached');continue;}
   const q=String(rule.payload.quietHours||'').match(/^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/);
   if(q){const mins=new Date().getHours()*60+new Date().getMinutes(),a=+q[1]*60+ +q[2],b=+q[3]*60+ +q[4];if(a<=b?mins>=a&&mins<b:mins>=a||mins<b){await log('skipped','Quiet hours');continue;}}
   try{
    const target=String(rule.payload.actionTarget||'');const label=row.payload.name||row.payload.customer||row.payload.invoiceNo||row.payload.title||row.id;
    if(rule.payload.actionType==='notify')await notify(actor,target||'branch_manager',`${rule.payload.name}`,`${event}: ${label}`,'system');
    else if(rule.payload.actionType==='create_task')await sys('tasks',{title:target||`Follow up: ${label}`,type:'Call',relatedType:'Lead',relatedTo:String(label),assignee:row.payload.owner||'',dueDate:clinicNow(Date.now()+(Number(rule.payload.delayMinutes)||60)*6e4),priority:'medium'},'pending',actor);
    else if(rule.payload.actionType==='send_message'){const to=row.payload.phone||row.payload.email||'';if(await isSuppressed(to,'WhatsApp')){await log('skipped','Recipient suppressed');continue;}
     if(!(row.payload.consent||row.payload.marketingConsent)){await log('skipped','No consent recorded');continue;}await logDelivery(actor,'WhatsApp',to,target||rule.payload.name);}
    await log('success',`Action ${rule.payload.actionType} executed`);await patchRow(rule,{lastRunAt:nowIso()},SYSTEM);
   }catch(e:any){await log('failed',e.message);}
  }
 }catch(e){console.error('automation emit failed',e);}
}

async function nextNumber(def:ResourceDef){
 const {field,prefix}=def.autoNumber!;const rows=await loadAll(def.key,SYSTEM);
 // a clinic computer that syncs with a host numbers with its own letter (INV-B-00012), so two computers that are both
 // offline can never give out the same number
 if(node.role==='device')return deviceNumber(def.key,prefix,rows.map(r=>String(r.payload[field]||'')),today());
 // Patient ID = clinic date as DDMMYY + a 3-digit number for that day, e.g. 231126001 (older PT-xxxxx codes are kept)
 if(def.key==='patients'){const [y,m,d]=today().split('-');const day=`${d}${m}${y.slice(2)}`;
  const max=rows.reduce((n,r)=>{const c=String(r.payload[field]||'');return c.length>=9&&c.startsWith(day)&&/^\d+$/.test(c)?Math.max(n,Number(c.slice(6))):n;},0);
  return `${day}${String(max+1).padStart(3,'0')}`;}
 const max=rows.reduce((m,r)=>Math.max(m,/^[A-Za-z]+-\d+$/.test(String(r.payload[field]||''))?Number(String(r.payload[field]).split('-').pop())||0:0),0);
 return `${prefix}-${String(max+1).padStart(5,'0')}`;
}
// a walk-in is someone booked for right now (the last 30 minutes up to the next hour); an older time is not a walk-in,
// so it still meets the "already passed" check instead of slipping through as one
const deskSource=(dt:string)=>{const t=Date.parse(dt);return t>=Date.now()-30*6e4&&t<=Date.now()+60*6e4?'Walk-in':'CRM';};
/** whole years since a birth date, or '' when unknown */
export const ageOf=(dob:any)=>{const d=new Date(String(dob||''));if(!dob||isNaN(+d))return '';const n=new Date();const a=n.getFullYear()-d.getFullYear()-(n<new Date(n.getFullYear(),d.getMonth(),d.getDate())?1:0);return a>=0?a:'';};
async function checkAppointment(p:Record<string,any>,old:Row|null,actor:Actor,ctx:{warnings:string[]}){
 // Patient ID is not editable: it keeps its saved value, and a new one must belong to a real patient
 if(old)p.patientId=old.payload.patientId||'';
 else if(p.patientId){const pt=await find('patients',r=>same(r.payload.patientCode,p.patientId)&&r.status!=='archived');if(!pt)p.patientId='';else p.patientId=pt.payload.patientCode;}
 // the form only asks for "Patient Name" (customer); keep the hidden patient field in step with it
 if(p.customer&&(!p.patient||(old&&same(old.payload.patient,old.payload.customer))))p.patient=p.customer;
 // Source is not asked on the form: booked for within the hour = Walk-in, later = CRM
 if(!old&&!p.source&&p.dateTime)p.source=deskSource(String(p.dateTime));
 const svc=await find('services',r=>same(r.payload.name,p.service));
 if(old&&['dateTime','doctor','service','customer','duration'].every(f=>String(old.payload[f]??'')===String(p[f]??''))){delete p.override;if(!p.duration)p.duration=Number(svc?.payload.duration)||30;return;}
 if(svc&&svc.status!=='active')throw new HttpError(400,`Service "${p.service}" is ${svc.status} and cannot be booked`);
 if(p.service&&!svc&&(!old||!same(old.payload.service,p.service)))throw new HttpError(400,`Service "${p.service}" is not in the service list. Pick one from the list or add it under Services first.`);
 if(p.doctor&&(!old||!same(old.payload.doctor,p.doctor))){const dr=await find('staff',r=>same(r.payload.name,p.doctor));
  if(!dr)throw new HttpError(400,`"${p.doctor}" is not on the staff list`);
  if(dr.status!=='active')throw new HttpError(409,`${p.doctor} is ${String(dr.status).replace(/_/g,' ')} and cannot take bookings`);}
 if(!p.duration)p.duration=Number(svc?.payload.duration)||30;
 const start=Date.parse(p.dateTime);if(isNaN(start))throw new HttpError(400,'Date and time are required');
 const dur=Number(p.duration)+(Number(svc?.payload.bufferMinutes)||0),end=start+dur*6e4;
 const override=p.override===true&&['super_admin','clinic_admin','branch_manager'].includes(actor.role);
 delete p.override;
 if(!override&&!old&&start<Date.now()-30*6e4&&p.source!=='Walk-in')throw new HttpError(409,'That date and time has already passed. Pick a time from now on (walk-ins can be booked for now).');
 if(!override&&p.doctor&&svc&&(!old||!same(old.payload.doctor,p.doctor)||!same(old.payload.service,p.service))){
  const dr=await find('staff',r=>same(r.payload.name,p.doctor));
  const byService=(Array.isArray(svc.payload.doctors)?svc.payload.doctors:[]).map(lc),byDoctor=(Array.isArray(dr?.payload.services)?dr!.payload.services:[]).map(lc);
  if((byService.length||byDoctor.length)&&!byService.includes(lc(p.doctor))&&!byDoctor.includes(lc(p.service)))
   throw new HttpError(409,`${p.doctor} does not provide "${p.service}". Choose a doctor who offers this service (Services → ${p.service}).`);}
 if(!override&&p.customer){const mine=await findAll('appointments',r=>r.id!==old?.id&&ACTIVE_APPT.includes(r.status)&&same(r.payload.customer,p.customer));
  const clash=mine.find(o=>{const s0=Date.parse(o.payload.dateTime),e0=s0+(Number(o.payload.duration)||30)*6e4;return start<e0&&s0<end;});
  if(clash)throw new HttpError(409,`${p.customer} already has an appointment at ${String(clash.payload.dateTime).replace('T',' ')}${clash.payload.doctor?` with ${clash.payload.doctor}`:''}. One person cannot be in two places at once.`);}
 // a client may see the same doctor only once a day (another time is fine with a different doctor)
 if(p.customer&&p.doctor){const d=String(p.dateTime).slice(0,10);
  const twice=await find('appointments',r=>r.id!==old?.id&&ACTIVE_APPT.includes(r.status)&&same(r.payload.doctor,p.doctor)&&String(r.payload.dateTime||'').slice(0,10)===d&&(p.patientId&&r.payload.patientId?same(r.payload.patientId,p.patientId):same(r.payload.customer,p.customer)));
  if(twice)throw new HttpError(409,`${p.customer} already has an appointment with ${p.doctor} on ${d} at ${String(twice.payload.dateTime).slice(11,16)}. A client can book the same doctor only once a day — pick another day or another doctor.`);}
 if(!override&&p.doctor){
  const dow=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(String(p.dateTime).slice(0,10)+'T00:00').getDay()];
  const rows=await findAll('schedules',r=>r.status==='active'&&r.payload.type==='available'&&same(r.payload.doctor,p.doctor)&&(r.payload.day||!r.payload.dateFrom||(String(r.payload.dateFrom)<=String(p.dateTime).slice(0,10)&&String(p.dateTime).slice(0,10)<=String(r.payload.dateTo||r.payload.dateFrom))));
  const dayRows=rows.filter(r=>!r.payload.day||r.payload.day===dow);
  if(rows.length&&!dayRows.length)throw new HttpError(409,`${p.doctor} does not work on ${dow}. See their working hours on the Doctors page.`);
  const wins=dayRows.length?dayRows.map(r=>[String(r.payload.startTime||'10:00'),String(r.payload.endTime||'18:00')]):[['10:00','19:00']];
  const mins=(t:string)=>t.slice(0,5)==='23:59'?1440:+t.slice(0,2)*60+ +t.slice(3,5);const sm=+String(p.dateTime).slice(11,13)*60+ +String(p.dateTime).slice(14,16),em=sm+Number(p.duration);
  if(!wins.some(([a,b])=>sm>=mins(a)&&em<=mins(b)))throw new HttpError(409,`${String(p.dateTime).slice(11,16)} is outside ${p.doctor}'s working hours (${wins.map(w=>w.join('–')).join(', ')}).`);}
 if(p.doctor&&!override){
  const others=await findAll('appointments',r=>r.id!==old?.id&&ACTIVE_APPT.includes(r.status)&&same(r.payload.doctor,p.doctor));
  const hit=others.find(o=>{const s=Date.parse(o.payload.dateTime),e=s+(Number(o.payload.duration)||30)*6e4;return start<e&&s<end;});
  if(hit)throw new HttpError(409,`${p.doctor} already has an appointment at ${String(hit.payload.dateTime).replace('T',' ')}. Choose another slot or ask an admin to override.`);
  const blocks=await findAll('schedules',r=>['blocked','leave','holiday'].includes(r.payload.type)&&r.status==='active'&&same(r.payload.doctor,p.doctor));
  const d=String(p.dateTime).slice(0,10);const b=blocks.find(x=>String(x.payload.dateFrom||'')<=d&&d<=String(x.payload.dateTo||x.payload.dateFrom||''));
  if(b)throw new HttpError(409,`${p.doctor} is unavailable (${b.payload.type}${b.payload.reason?': '+b.payload.reason:''}) on ${d}`);
 }
 if(old&&String(old.payload.dateTime)!==String(p.dateTime)&&old.status!=='pending')ctx.warnings.push('Date/time changed — use Reschedule to keep history.');
}
// Everyone who books is on the Clients (patient) list. The booking keeps the client its Patient ID names; without one it takes the client
// with the same name and phone, or the same name when there is no phone to tell two people apart; anyone else is registered as a new
// client and booked with that ID. A new booking also makes an inactive client active again. Runs after all booking checks passed.
export async function ensurePatient(p:Record<string,any>,actor:Actor,ctx:{warnings:string[]},isNew=true){
 const name=String(p.customer||'').trim();if(!name)return;
 const live=(r:Row)=>r.status!=='archived';const phone=p.phone?normalizePhone(p.phone):'';
 let pt=p.patientId?await find('patients',r=>live(r)&&r.payload.patientCode===p.patientId):null;
 if(!pt&&phone)pt=await find('patients',r=>live(r)&&normalizePhone(r.payload.phone)===phone&&same(r.payload.name,name));
 if(!pt)pt=await find('patients',r=>live(r)&&same(r.payload.name,name)&&(!phone||!normalizePhone(r.payload.phone)));
 // an older booking saved again may carry an out-of-date phone: it is the one client with its name, when there is only one
 if(!pt&&!isNew){const named=await findAll('patients',r=>live(r)&&same(r.payload.name,name));if(named.length===1)pt=named[0];}
 if(pt){
  if(p.patientId!==pt.payload.patientCode){p.patientId=pt.payload.patientCode;ctx.warnings.push(`Booked for existing patient ${pt.payload.patientCode}.`);}
  if(isNew&&pt.status==='inactive'){await patchRow(pt,{},actor,['Active again','Booked an appointment'],'active');ctx.warnings.push(`${pt.payload.name} was inactive and is active again.`);}
  return;
 }
 const made=await sys('patients',{name,phone:p.phone,email:p.email||'',address:p.area||'',age:p.age===''||p.age===undefined?'':Number(p.age),
  assignedDoctor:p.doctor||'',interestedService:p.service?[p.service]:[],...(p.source==='Walk-in'?{leadSource:'Walk-in'}:{})},'active',actor);
 p.patientId=made.payload.patientCode;p.patient=made.payload.name;
 ctx.warnings.push(`New patient registered: ${made.payload.patientCode} — ${made.payload.name}. They now show in the patient list.`);
}

const LEAD_DONE=['archived','lost','converted','not_interested','no_response','cancelled'];
export type AgentLoad={name:string;open:number;total:number;limit:number;paused:boolean;full:boolean};
export async function leadDistSettings(){
 const all=await findAll('settings',r=>['lead_auto_assign','lead_distribution_mode','lead_agent_limits'].includes(String(r.payload.key)));
 const get=(k:string)=>all.find(r=>r.payload.key===k)?.payload.value;
 let agents:Record<string,{limit?:number;paused?:boolean}>={};try{agents=JSON.parse(String(get('lead_agent_limits')||'{}'))||{};}catch{agents={};}
 return {auto:String(get('lead_auto_assign')||'on').toLowerCase()!=='off',mode:String(get('lead_distribution_mode'))==='equal'?'equal':'least_open',agents};
}
export async function agentLoads():Promise<AgentLoad[]>{
 const cfg=await leadDistSettings();
 const [staff,leads]=await Promise.all([findAll('staff',r=>r.status==='active'&&r.payload.role==='call_center_agent'),findAll('leads',r=>r.status!=='archived')]);
 return staff.map(s=>{const name=String(s.payload.name);const c=Object.entries(cfg.agents).find(([k])=>same(k,name))?.[1]||{};
  const open=leads.filter(l=>!LEAD_DONE.includes(l.status)&&same(l.payload.owner,name)).length,limit=Math.max(0,Math.floor(Number(c.limit)||0));
  return {name,open,total:leads.filter(l=>same(l.payload.owner,name)).length,limit,paused:!!c.paused,full:limit>0&&open>=limit};});
}
export async function pickAgent(force=false):Promise<string>{
 const cfg=await leadDistSettings();if(!cfg.auto&&!force)return '';
 const ok=(await agentLoads()).filter(a=>!a.paused&&!a.full);if(!ok.length)return '';
 const k:'open'|'total'=cfg.mode==='equal'?'total':'open';
 return ok.sort((a,b)=>a[k]-b[k]||a.open-b.open||a.name.localeCompare(b.name))[0].name;
}
// a lead belongs to an active call-center agent, or to the signed-in user who takes it themself (so an admin's own leads land in My leads)
export async function leadOwner(name:string,actor:Actor):Promise<string>{
 const ag=await find('staff',r=>r.status==='active'&&r.payload.role==='call_center_agent'&&same(r.payload.name,name));if(ag)return String(ag.payload.name);
 if(actor.name&&same(actor.name,name))return String(actor.name);
 throw new HttpError(400,`Leads can only be given to an active call-center agent or to yourself. "${name}" is neither.`);
}
export function assignPatch(lead:{payload:Record<string,any>}|null,to:string,actor:Actor,how:'auto'|'manual'|'handover'|'distribution'|'reassign'|'self'){
 const prev=String(lead?.payload.owner||'');const hist=Array.isArray(lead?.payload.assignmentHistory)?lead!.payload.assignmentHistory:[];
 return {owner:to,assignedAt:nowIso(),originalOwner:lead?.payload.originalOwner||prev||to,assignmentHistory:[...hist,{at:nowIso(),from:prev,to,by:actor.email||actor.name||'system',how}].slice(-50)};
}
export async function beforeSave(def:ResourceDef,p:Record<string,any>,old:Row|null,actor:Actor,ctx:{warnings:string[]},status:string):Promise<string|void>{
 const k=def.key;
 // only a doctor writes a prescription: nobody else, whatever their role or permissions (the system itself is exempt for imports)
 if(k==='prescriptions'&&!old&&actor.role!=='doctor'&&actor.id!=='system')throw new HttpError(403,'Only doctors can write prescriptions.');
 // the hospital's details (name, logo, contact, billing, bank, VIP limits) are an admin's to add or change, from Settings
 if(k==='settings'&&actor.id!=='system'&&!hospitalAdmin(actor.role)){const {ORG_FIELDS}=await import('./orgsettings');
  if(ORG_FIELDS.some(f=>f.key===String(p.key??'')||f.key===String(old?.payload.key??'')))throw new HttpError(403,HOSPITAL_ONLY);}
 if(actor.role==='doctor'&&DOCTOR_OWN.includes(k)){
  if(notDoctorsOwn(k,old,actor))throw new HttpError(403,`This ${def.singular.toLowerCase()} was written by ${old!.payload.doctor}. Only they can change it.`);
  if(actor.name)p.doctor=actor.name;}
 if(!old&&def.autoNumber&&!p[def.autoNumber.field])p[def.autoNumber.field]=await nextNumber(def);
 if(['leads','customers','patients','staff','suppliers','branches'].includes(k)&&p.phone)p.phone=normalizePhone(p.phone);
 if(p.email)p.email=normalizeEmail(p.email);
 if(k==='staff'&&!old){if(!String(p.role||'').trim())p.role='doctor';if(!String(p.accessRole||'').trim())p.accessRole=String(p.role);}
 if(k==='leads'&&!old){const typed=String(p.owner||'').trim();
  if(typed){const to=await leadOwner(typed,actor);Object.assign(p,assignPatch(null,to,actor,same(to,actor.name)?'self':'manual'));}
  else{const self=actor.role==='call_center_agent'&&actor.name;const o=self?String(actor.name):await pickAgent();if(o)Object.assign(p,assignPatch(null,o,actor,self?'self':'auto'));}}
 if(k==='leads'||k==='customers'||k==='patients'){
  const others=await findAll(k,r=>r.id!==old?.id&&r.status!=='archived'&&r.status!=='merged'&&((p.phone&&normalizePhone(r.payload.phone)===p.phone)||(p.email&&normalizeEmail(r.payload.email)===p.email)));
  if(others.length)ctx.warnings.push(`Possible duplicate of "${others[0].payload.name}" (same phone/email). Use Duplicate Review to merge.`);
 }
 if(k==='services'&&p.discountPercent!==undefined&&(Number(p.discountPercent)<0||Number(p.discountPercent)>100))throw new HttpError(400,'Discount must be between 0 and 100%');
 if(k==='packages'){
  const was=(f:string)=>old?Number(old.payload[f])||0:0,now=(f:string)=>Number(p[f])||0,moved=(f:string)=>!!old&&now(f)!==was(f);
  const m=now('validityMonths');
  if(moved('validityDays')){const dd=now('validityDays');if(dd%30===0&&dd)p.validityMonths=dd/30;else delete p.validityMonths;}
  else if(m&&(moved('validityMonths')||!now('validityDays')))p.validityDays=m*30;
  let d=now('discountPercent');if(d<0||d>100)throw new HttpError(400,'Discount must be between 0 and 100%');
  if(!Number(p.listPrice)&&Array.isArray(p.services)&&p.services.length){
   let sum=0;for(const n of p.services){const s=await find('services',r=>same(r.payload.name,n));sum+=Number(s?.payload.price||0);}
   if(sum)p.listPrice=money(sum*Number(p.sessions||1)/p.services.length);
  }
  const lp=now('listPrice');
  if(moved('price')&&!moved('listPrice')&&!moved('discountPercent')&&now('price')>0){
   d=lp>0&&now('price')<lp?Math.round((1-now('price')/lp)*10000)/100:0;p.discountPercent=d;
   if(lp>0&&now('price')>lp)p.listPrice=now('price');
  }
  else if(d>0&&lp)p.price=money(lp*(1-d/100));
  if(!(Number(p.price)>0))throw new HttpError(400,'Package price is required (or add services/list price with a discount so it can be calculated)');
 }
 if(k==='leads'&&!old&&!p.phone&&!p.email&&!p.platformUserId)throw new HttpError(400,'Phone or email is required (social leads may carry a platform user id instead)');
 if(k==='leads'&&old&&String(p.owner||'').trim()&&!same(old.payload.owner,p.owner)){
  const to=await leadOwner(String(p.owner),actor);
  Object.assign(p,assignPatch(old,to,actor,same(to,actor.name)?'self':actor.role==='call_center_agent'?'handover':'reassign'));}
 if(k==='leads'&&!old&&String(p.owner||'').trim()&&status==='new')return 'assigned';
 if(k==='campaigns'&&p.startDate&&p.endDate&&p.endDate<p.startDate)throw new HttpError(400,'End date cannot be before start date');
if(k==='reportvisits'&&!old){
  const pt=await find('patients',x=>x.status!=='archived'&&same(x.payload.name,p.patient));if(!pt)throw new HttpError(400,'Choose a patient who is registered here.');
  const dr=await find('staff',x=>x.status==='active'&&x.payload.role==='doctor'&&same(x.payload.name,p.doctor));if(!dr)throw new HttpError(400,'Choose one of the clinic doctors.');
  const dup=await find('reportvisits',x=>x.status==='waiting'&&same(x.payload.patient,pt.payload.name)&&same(x.payload.doctor,dr.payload.name));if(dup)throw new HttpError(409,`${pt.payload.name} is already waiting for ${dr.payload.name}.`);
  p.patient=pt.payload.name;p.patientCode=pt.payload.patientCode||'';p.doctor=dr.payload.name;p.arrivedAt=nowIso();}
 if(k==='appointments'&&!old&&actor.role==='doctor'&&actor.name)p.doctor=actor.name; // a doctor books into their own diary
 if(k==='appointments'){await checkAppointment(p,old,actor,ctx);
  // a new booking is linked to its client (registered when new); an older one whose Patient ID names no client is linked when it is
  // next saved, as far as its details allow (an old booking with no phone cannot register a client), and that never stops the edit
  if(!old)await ensurePatient(p,actor,ctx);
  else if(!(p.patientId&&await find('patients',r=>r.status!=='archived'&&r.payload.patientCode===p.patientId)))await ensurePatient(p,actor,ctx,false).catch(()=>{});
  // the booking carries the patient's contact details, so the calendar card can show them
  if(!p.email||!p.phone){const nm=p.customer||p.patient;const pt=await find('patients',r=>r.status!=='archived'&&((!!p.patientId&&r.payload.patientCode===p.patientId)||(!!nm&&same(r.payload.name,nm))));
   if(pt){if(!p.email&&pt.payload.email)p.email=pt.payload.email;if(!p.phone&&pt.payload.phone)p.phone=pt.payload.phone;if(!p.patientId&&pt.payload.patientCode)p.patientId=pt.payload.patientCode;}}}
 if(k==='patients'&&p.name&&(!old||!same(old.payload.name,p.name))){const twin=await find('patients',r=>r.id!==old?.id&&r.status!=='archived'&&same(r.payload.name,p.name));if(twin)throw new HttpError(409,`A patient named "${twin.payload.name}" already exists (${twin.payload.patientCode||'no code'}). Add a middle name or initial so their records do not get mixed up.`);}
 if(k==='patients'&&old&&actor.role==='doctor')throw new HttpError(403,'Patient details are filled in by the clinic admin. You can add a note or write a visit instead.');
 if(k==='users'&&(p.role==='super_admin'||old?.payload.role==='super_admin')&&actor.role!=='super_admin'&&actor.id!=='system')throw new HttpError(403,'Only the Owner can create, promote or change an Owner login.');
 if((k==='services'||k==='suppliers')&&p.name&&(!old||!same(old.payload.name,p.name))){
  const dupe=await find(k,r=>r.id!==old?.id&&r.status!=='archived'&&same(r.payload.name,p.name));
  if(dupe)throw new HttpError(409,`${k==='services'?'A service':'A supplier'} called “${p.name}” already exists.`);
 }
 if(k==='branches'||k==='products'||k==='settings'){
  const f=k==='branches'?'code':k==='products'?'sku':'key';
  // a product's SKU is unique per branch/location: the same item can be stocked at several branches
  // (receiving a stock transfer creates the product at the destination with the same SKU)
  const sameLoc=(r:Row)=>k!=='products'||same(r.payload.location||'',p.location||'');
  if(p[f]&&(await find(k,r=>r.id!==old?.id&&r.status!=='archived'&&same(r.payload[f],p[f])&&sameLoc(r))))throw new HttpError(409,`${def.fields.find(x=>x.key===f)?.label} "${p[f]}" already exists${k==='products'&&p.location?` at ${p.location}`:''}`);
 }
 if(k==='products'){
  if(old&&p.quantity!==undefined&&Number(p.quantity)!==Number(old.payload.quantity))throw new HttpError(409,'Stock quantity cannot be overwritten. Use Adjust Stock (reason required).');
  if(!old){p.quantity=Number(p.quantity)||0;if(p.quantity<0)throw new HttpError(400,'Quantity cannot be negative');}
 }
 if(k==='patients'&&!old){
  const phone=p.phone;
  const lead=await find('leads',r=>r.status!=='archived'&&!r.payload.patientId&&((!!phone&&normalizePhone(r.payload.phone)===phone)||(!!p.email&&normalizeEmail(r.payload.email)===p.email)||same(r.payload.name,p.name)));
  if(lead){p.leadId=lead.id;p.leadCode=lead.payload.leadCode||'';if(!p.leadSource&&lead.payload.source)p.leadSource=lead.payload.source;
   if(!(Array.isArray(p.interestedService)&&p.interestedService.length)&&lead.payload.interestedService)p.interestedService=Array.isArray(lead.payload.interestedService)?lead.payload.interestedService:[lead.payload.interestedService];
   ctx.warnings.push(`Linked to lead ${lead.payload.leadCode||''} "${lead.payload.name}" (salesperson: ${lead.payload.owner||'none'}).`.replace('  ',' '));}
  p.registeredAt=nowIso();
  const existing=(lead?.payload.customerId?await find('customers',r=>r.id===lead.payload.customerId&&r.status!=='merged'):null)||await find('customers',r=>r.status!=='merged'&&(normalizePhone(r.payload.phone)===phone||(p.email&&normalizeEmail(r.payload.email)===p.email)));
  if(existing){p.customerId=existing.id;ctx.warnings.push(`Linked to existing customer "${existing.payload.name}".`);}
  else{const c=await sys('customers',{name:p.name,phone,email:p.email||'',source:p.leadSource||lead?.payload.source||'Patient registration',tags:[],vip:false,lifetimeValue:0,marketingConsent:!!lead?.payload.consent,branchVisits:1},'active',actor);p.customerId=c.id;ctx.warnings.push('A linked CRM customer was created.');}
  if(p.appointmentDate){
   if(!String(p.assignedDoctor||'').trim())throw new HttpError(400,'Choose the doctor for this appointment.');
   const svc=Array.isArray(p.interestedService)?p.interestedService[0]:p.interestedService;
   if(!String(svc||'').trim())throw new HttpError(400,'Choose the service (Interested Service) for this appointment.');
   await checkAppointment({customer:p.name,patient:p.name,doctor:p.assignedDoctor,service:svc,dateTime:p.appointmentDate,source:deskSource(p.appointmentDate)},null,actor,ctx);
  }
  if(p.assignedDoctor&&!(await find('staff',r=>r.payload.role==='doctor'&&r.status==='active'&&same(r.payload.name,p.assignedDoctor))))throw new HttpError(400,'Choose an active doctor from the list.');
 }
 if(k==='treatmentplans'&&!old){
  const pat=await find('patients',r=>r.status!=='archived'&&same(r.payload.name,p.patient));if(pat)p.patientCode=pat.payload.patientCode||'';
  if(p.encounter&&!String(p.diagnosis||'').trim()){const e=await find('encounters',r=>r.id===p.encounter);if(e?.payload.diagnosis)p.diagnosis=e.payload.diagnosis;}
  if(p.encounter){const rx=await findAll('prescriptions',r=>r.payload.encounter===p.encounter&&r.status!=='cancelled');if(rx.length)p.prescription=rx.map(r=>[r.payload.medicine,r.payload.dose,r.payload.frequency,r.payload.duration].filter(Boolean).join(' · ')).join('\n');}
 }
 if(k==='invoices'&&!old){const who=await personOf(p.patient||p.customer);if(!String(p.salesperson||'').trim()&&who.owner)p.salesperson=who.owner;if(who.patient)p.patientCode=who.patient.payload.patientCode||'';}
 if(k==='invoices'&&!old){p.lines=[];p.discount=0;p.paid=0;p.issueDate=p.issueDate||today();await recalcInvoice(p);return 'draft';}
 if(k==='encounters'&&!old){p.visitDate=p.visitDate||nowIso();return 'draft';}
 if(k==='payments'&&!old){
  if(status==='refunded'){p.paidAt=p.paidAt||nowIso();return 'refunded';}
  p.paidAt=p.paidAt||nowIso();if(Number(p.amount)<=0)throw new HttpError(400,'Amount must be greater than zero');
  if(['bkash','nagad','card','bank_transfer'].includes(p.method)){
   const ref=String(p.reference||'').trim();if(!ref)throw new HttpError(400,`Enter the ${String(p.method).replace('_',' ')} transaction ID or reference, so the payment can be matched with the statement`);
   const dupe=await find('payments',r=>r.status!=='failed'&&r.payload.method===p.method&&same(r.payload.reference,ref));
   if(dupe)throw new HttpError(409,`A ${String(p.method).replace('_',' ')} payment with reference “${ref}” is already recorded (${dupe.payload.receiptNo}). Check you are not entering the same payment twice.`);}
  if(p.invoiceNo){const inv=await find('invoices',r=>same(r.payload.invoiceNo,p.invoiceNo));
   if(!inv)throw new HttpError(404,`Invoice ${p.invoiceNo} not found`);
   if(!['finalized','partially_paid','overdue'].includes(inv.status))throw new HttpError(409,`Invoice ${p.invoiceNo} is ${inv.status} and cannot take payments`);
   if(Number(p.amount)>inv.payload.balance+0.005)throw new HttpError(400,`Amount exceeds invoice balance (৳${inv.payload.balance})`);
   p.customer=inv.payload.customer||p.customer;}
  if(p.method==='online_gateway')return 'pending';
  p.verifiedBy=actor.email||actor.id;return 'verified';
 }
 if(k==='refunds'&&!old){
  const inv=await find('invoices',r=>same(r.payload.invoiceNo,p.invoiceNo));if(!inv)throw new HttpError(404,`Invoice ${p.invoiceNo} not found`);
  const refundable=money(Number(inv.payload.paid||0)-await refundedSoFar(p.invoiceNo));
  if(Number(p.amount)<=0||Number(p.amount)>refundable+0.005)throw new HttpError(400,`Refund cannot exceed the refundable captured amount (৳${refundable})`);
  p.customer=p.customer||inv.payload.customer;p.requestedBy=actor.email||actor.id;return 'requested';
 }
 if(k==='transfers'&&!old){
  if(Array.isArray(p.lines)&&p.lines.length){if(same(p.fromBranch,p.toBranch))throw new HttpError(400,'Choose a different location to send the stock to.');p.createdBy=p.createdBy||actor.email||actor.id;return 'draft';}
  if(same(p.fromBranch,p.toBranch))throw new HttpError(400,'Source and destination branch must be different');
  if(Number(p.quantity)<=0)throw new HttpError(400,'Quantity must be greater than zero');
  // the product at the sending branch, the same one dispatch takes it from
  const named=(r:Row)=>same(r.payload.name,p.product)||same(r.payload.sku,p.product);
  const prod=await find('products',r=>named(r)&&(!r.payload.location||same(r.payload.location,p.fromBranch)))||await find('products',named);
  if(!prod)throw new HttpError(404,`Product "${p.product}" not found`);
  if(Number(prod.payload.quantity)<Number(p.quantity))throw new HttpError(409,`Insufficient stock (${prod.payload.quantity} available)`);
  p.requestedBy=actor.email||actor.id;p.received=0;return 'requested';
 }
 if(k==='purchaseorders'&&!old){p.lines=[];p.total=0;p.orderDate=p.orderDate||today();p.createdBy=p.createdBy||actor.email||actor.id;return 'draft';}
 if(k==='tasks'&&!old&&String(p.dueDate||'')==='')throw new HttpError(400,'Due date is required');
 if(k==='memberships'&&p.endDate&&p.startDate&&p.endDate<p.startDate)throw new HttpError(400,'End date cannot be before start date');
 if(k==='feedback'&&p.rating!==undefined&&(Number(p.rating)<1||Number(p.rating)>5))throw new HttpError(400,'Rating must be between 1 and 5');
}
export async function cashExpected(s:Row){
 const since=String(s.payload.openedAt||'');
 const sales=(await findAll('payments',r=>r.status==='verified'&&r.payload.method==='cash'&&Number(r.payload.amount)>0&&String(r.payload.paidAt)>=since)).reduce((a,r)=>a+Number(r.payload.amount),0);
 const refunds=(await findAll('payments',r=>r.status==='refunded'&&r.payload.method==='cash'&&String(r.payload.paidAt)>=since)).reduce((a,r)=>a+Math.abs(Number(r.payload.amount)),0);
 return money(Number(s.payload.openingFloat||0)+Number(s.payload.cashIn||0)-Number(s.payload.cashOut||0)+sales-refunds);
}
export async function refreshRegisters(actor:Actor){try{for(const s of await findAll('cashsessions',r=>r.status==='open'))await patchRow(s,{expected:await cashExpected(s)},actor);}catch(e){console.error('register refresh failed',e);}}

const LEAD_ORDER=['new','assigned','contacted','interested','follow_up','appointment_booked','visited','consultation_completed','offered'];
const leadOpen=(r:Row)=>!['archived','lost','converted'].includes(r.status);
async function leadFor(name:any,phone?:any){const ph=normalizePhone(String(phone||''));return find('leads',r=>leadOpen(r)&&(same(r.payload.name,name)||(ph!==''&&normalizePhone(r.payload.phone)===ph)));}
export async function personOf(name:any){
 const pat=await find('patients',r=>r.status!=='archived'&&same(r.payload.name,name));
 const byId=pat?.payload.leadId?await find('leads',r=>r.id===pat.payload.leadId):null;
 const ph=normalizePhone(String(pat?.payload.phone||''));
 const lead=byId||await find('leads',r=>r.status!=='archived'&&(same(r.payload.name,name)||(ph!==''&&normalizePhone(r.payload.phone)===ph)));
 return {lead,owner:String(lead?.payload.owner||''),patient:pat};
}
export async function followTask(title:string,relatedTo:string,assignee:string,dueDate:string,actor:Actor,o:{type?:string;relatedType?:string;priority?:string}={}){
 if(!assignee)return null;
 const dupe=await find('tasks',r=>['pending','escalated'].includes(r.status)&&same(r.payload.title,title)&&same(r.payload.relatedTo,relatedTo));if(dupe)return dupe;
 const t=await sys('tasks',{title,type:o.type||'Call',relatedType:o.relatedType||'Customer',relatedTo,assignee,dueDate,priority:o.priority||'medium'},'pending',actor);
 await notify(actor,assignee,'New follow-up',`${title} — due ${String(dueDate).replace('T',' ')}`,'follow-up');
 return t;
}
const at10=(d:string)=>`${String(d).slice(0,10)}T10:00`;
async function advanceLead(l:Row,to:string,why:string,actor:Actor){if(LEAD_ORDER.indexOf(l.status)>=LEAD_ORDER.indexOf(to))return;await patchRow(l,{},actor,['Stage changed',`${l.status.replace(/_/g,' ')} → ${to.replace(/_/g,' ')} (${why})`],to);await emit('lead_stage_changed',{...l,status:to},actor);}
export async function syncJourney(key:string,row:Row,before:string|null,actor:Actor){
 try{
  if(key==='appointments'){
   if(before===null){const l=await leadFor(row.payload.customer);if(l)await advanceLead(l,'appointment_booked',`booked for ${String(row.payload.dateTime||'').replace('T',' ')}`,actor);}
   else if(row.status!==before&&['checked_in','in_progress','completed'].includes(row.status)){const l=await leadFor(row.payload.customer);if(l)await advanceLead(l,'visited','customer came to the clinic',actor);}
  }
  if(key==='encounters'&&row.status==='finalized'&&before!=='finalized'){const l=await leadFor(row.payload.patient);if(l)await advanceLead(l,'consultation_completed',`consultation with ${row.payload.doctor||'the doctor'} completed`,actor);}
  if(key==='invoices'&&row.status!=='draft'&&row.status!=='cancelled'&&(before===null||before==='draft')){const l=await leadFor(row.payload.customer);if(l)await advanceLead(l,'offered',`invoice ${row.payload.invoiceNo} issued`,actor);}
  if(key==='payments'&&row.status==='verified'&&before!=='verified'&&row.payload.invoiceNo){
   const inv=await find('invoices',r=>same(r.payload.invoiceNo,row.payload.invoiceNo));if(!inv)return;
   const l=await leadFor(inv.payload.customer);if(!l)return;
   let cust=l.payload.customerId?await find('customers',r=>r.id===l.payload.customerId):await find('customers',r=>r.status!=='merged'&&(same(r.payload.name,l.payload.name)||(!!l.payload.phone&&normalizePhone(r.payload.phone)===normalizePhone(l.payload.phone))));
   if(!cust){const spent=(await findAll('payments',r=>r.status==='verified'&&same(r.payload.customer,inv.payload.customer))).reduce((t,r)=>t+Number(r.payload.amount||0),0);cust=await sys('customers',{name:l.payload.name,phone:l.payload.phone,email:l.payload.email||'',source:l.payload.source||'Lead conversion',tags:[],vip:false,lifetimeValue:money(spent),marketingConsent:!!l.payload.consent,branchVisits:0,notes:`Converted from lead ${l.id} after first payment`},'active',actor);}
   await patchRow(l,{customerId:cust.id},actor,['Converted',`Sale — first payment ${row.payload.receiptNo||row.payload.invoiceNo} received`],'converted');await emit('lead_stage_changed',{...l,status:'converted'},actor);
  }
 }catch(e){console.error('journey sync failed',e);}
}
export async function afterSave(def:ResourceDef,row:Row,old:Row|null,actor:Actor,ctx:{warnings:string[]}){
 const k=def.key;
 if(k==='leads'&&!old){await emit('lead_created',row,actor);if(row.payload.owner){if(!same(row.payload.owner,actor.name))await notify(actor,row.payload.owner,'New lead assigned',`${row.payload.leadCode?row.payload.leadCode+' · ':''}${row.payload.name} (${row.payload.source||'manual'})`,'lead');}
  else{const cfg=await leadDistSettings();await notify(actor,'admin','Unassigned lead waiting',`${row.payload.leadCode||''} ${row.payload.name} (${row.payload.source||'manual'}) — ${cfg.auto?'no call-center agent is available (all paused, full or inactive)':'automatic distribution is off'}. Assign it from Leads → Distribute.`,'assignment','high');
   ctx.warnings.push(cfg.auto?'No call-center agent is available, so this lead is Unassigned. Admins have been notified.':'Automatic distribution is off, so this lead is Unassigned until an admin distributes it.');}}
 // a patient's name, phone or email was corrected: keep the linked CRM customer in step. Only fields that still
 // held the old value change, so a customer detail someone set on purpose is never overwritten.
 if(k==='patients'&&old&&row.payload.customerId){const c=await find('customers',r=>r.id===row.payload.customerId&&r.status!=='merged');
  if(c){const patch:Record<string,any>={};for(const f of ['name','phone','email']){const was=String(old.payload[f]??''),now=String(row.payload[f]??'');if(now!==was&&String(c.payload[f]??'')===was)patch[f]=now;}
   if(Object.keys(patch).length)await patchRow(c,patch,actor,['Updated from patient',`${row.payload.patientCode||''} ${Object.keys(patch).join(', ')} changed`.trim()]);}}
 if(k==='leads'&&old&&row.payload.owner&&!same(old.payload.owner,row.payload.owner))await notify(actor,row.payload.owner,'New lead assigned',`${row.payload.leadCode?row.payload.leadCode+' · ':''}${row.payload.name} (${row.payload.source||'manual'})`,'lead');
 if(k==='patients'&&!old){const p=row.payload;
  if(p.leadId){const l=await find('leads',r=>r.id===p.leadId);
   if(l){await patchRow(l,{patientId:row.id,customerId:l.payload.customerId||p.customerId},actor,['Registered as patient',`${p.patientCode} at the front desk`]);
    if(!p.appointmentDate||String(p.appointmentDate).slice(0,10)<=today())await advanceLead({...l,status:l.status},'visited','registered as a patient at the clinic',actor);}}
  if(p.appointmentDate&&p.assignedDoctor){const svc=Array.isArray(p.interestedService)?p.interestedService[0]:p.interestedService;
   const a=await createRecord('appointments',{customer:p.name,patient:p.name,patientId:p.patientCode||'',phone:p.phone||'',age:ageOf(p.dateOfBirth),email:p.email||'',doctor:p.assignedDoctor,service:svc,dateTime:p.appointmentDate,branch:'',source:deskSource(p.appointmentDate),notes:`Booked at registration (${p.patientCode})`},actor,{system:true,status:'confirmed',skipRequired:true});
   ctx.warnings.push(`Appointment booked with ${p.assignedDoctor} on ${String(a.payload.dateTime).replace('T',' ')} — the patient now shows in the doctor's portal.`);}
  else if(p.assignedDoctor){await notify(actor,p.assignedDoctor,'New patient assigned',`${p.name} (${p.patientCode})`,'appointment');ctx.warnings.push(`${p.name} now shows in ${p.assignedDoctor}'s portal.`);}
 }
 if(k==='treatmentplans'&&!old){const who=await personOf(row.payload.patient);const p=row.payload;
  const what=`${p.procedure}${p.sessions?` ×${p.sessions}`:''}`;
  if(who.owner)await followTask(`Offer recommended treatment: ${what}`,p.patient,who.owner,clinicNow(Date.now()+2*36e5),actor,{relatedType:'Customer',priority:'high'});
  if(p.followUpDate)await followTask(`Treatment follow-up: ${p.procedure}`,p.patient,who.owner||String(p.doctor||''),at10(p.followUpDate),actor,{relatedType:'Customer'});
 }
 if(k==='reportvisits'&&!old&&row.payload.doctor)await notify(actor,row.payload.doctor,'Patient waiting with reports',`${row.payload.patient} has come to show reports${row.payload.reportNote?` (${String(row.payload.reportNote).slice(0,60)})`:''}`,'appointment');
 if(k==='appointments'&&!old){await emit('appointment_created',row,actor);if(row.payload.doctor)await notify(actor,row.payload.doctor,'New appointment',`${row.payload.customer}${row.payload.service?` – ${row.payload.service}`:""} at ${String(row.payload.dateTime).replace('T',' ')}`,'appointment');}
 if(k==='payments'&&!old&&row.status==='verified'&&row.payload.invoiceNo){const inv=await find('invoices',r=>same(r.payload.invoiceNo,row.payload.invoiceNo));if(inv)await applyPayment(inv,Number(row.payload.amount),actor,row.payload.receiptNo);}
 if(k==='schedules'&&['blocked','leave','holiday'].includes(row.payload.type)){
  const from=String(row.payload.dateFrom||''),to=String(row.payload.dateTo||from);
  const hits=await findAll('appointments',r=>ACTIVE_APPT.includes(r.status)&&same(r.payload.doctor,row.payload.doctor)&&String(r.payload.dateTime).slice(0,10)>=from&&String(r.payload.dateTime).slice(0,10)<=to);
  if(hits.length)ctx.warnings.push(`${hits.length} existing booking(s) fall in this period and need rescheduling: ${hits.slice(0,5).map(h=>`${h.payload.customer} (${String(h.payload.dateTime).replace('T',' ')})`).join(', ')}`);
 }
 if(!old&&(k==='appointments'||k==='payments'||k==='invoices'))await syncJourney(k,row,null,actor);
 if(k==='payments'&&row.payload.method==='cash')await refreshRegisters(actor);
 if(k==='notifications'&&old===null)void 0;
}

