// Cross-cutting business rules: validation hooks, derived data, automation events and shared helpers.
import {ResourceDef} from '../modules/registry';
import {clinicToday,clinicNow} from './clock';
import {Actor,Row,loadAll,saveRow,insertRow} from './store';
import {createRecord,HttpError,normalizePhone,normalizeEmail,today,nowIso,money,addActivity} from './record.service';

export const SYSTEM:Actor={id:'system',role:'super_admin',branchId:null,email:'system'};
const lc=(v:any)=>String(v??'').trim().toLowerCase();
const same=(a:any,b:any)=>lc(a)!==''&&lc(a)===lc(b);
export const ACTIVE_APPT=['pending','confirmed','checked_in','in_progress','rescheduled'];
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
export async function logDelivery(actor:Actor,channel:string,recipient:string,subject:string,error=PROVIDER_NOTE){
 return sys('deliverylog',{channel,recipient,subject,providerId:'',error,sentAt:nowIso()},'queued',actor);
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
 const msg={dir:'out',text:o.message,at:new Date().toISOString(),by:actor.email||actor.id,status:'queued'};
 if(!conv){const c=await sys('conversations',{customer:o.name,channel:o.channel,subject:o.subject||'Outbound message',lastMessage:o.message,assignedTo:actor.email||'',consent:!!o.consent,messages:[msg]},'open',actor);
  await logDelivery(actor,o.channel,o.to,o.subject||o.message.slice(0,60));return c;}
 conv.payload.messages=[msg,...(conv.payload.messages||[])];
 await patchRow(conv,{lastMessage:o.message},actor,['Message queued',o.channel]);
 await logDelivery(actor,o.channel,o.to,o.subject||o.message.slice(0,60));return conv;
}

// ───────────── finance helpers
export async function vatRate(){const s=await find('settings',r=>r.payload.key==='vat_rate');return Number(s?.payload.value)||0;}
export async function recalcInvoice(p:Record<string,any>){
 const lines=Array.isArray(p.lines)?p.lines:[];
 p.subtotal=money(lines.reduce((s:number,l:any)=>s+Number(l.amount||0),0));
 const taxable=Math.max(0,p.subtotal-Number(p.discount||0));p.tax=money(taxable*(await vatRate())/100);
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
 if(status==='paid'){
  const waiting=await findAll('customerpackages',r=>r.payload.awaitingPayment===true&&same(r.payload.invoiceNo,p.invoiceNo));
  for(const w of waiting)await patchRow(w,{awaitingPayment:false},actor,['Activated','Invoice paid'],'active');
 }
 await emit('payment_received',inv,actor);
}
export async function syncOverdue(actor:Actor){
 const rows=await findAll('invoices',r=>['finalized','partially_paid'].includes(r.status)&&!!r.payload.dueDate&&String(r.payload.dueDate)<today()&&Number(r.payload.balance)>0,actor);
 for(const r of rows){await patchRow(r,{},SYSTEM,['Marked overdue','Due date passed'],'overdue');await emit('invoice_overdue',r,SYSTEM);}
}
export async function syncExpiry(actor:Actor){
 const rows=await findAll('customerpackages',r=>r.status==='active'&&!!r.payload.expiryDate,actor);
 for(const r of rows){const exp=String(r.payload.expiryDate);
  if(exp<today()){ // sessions stay on the balance but cannot be used unless an admin extends validity or overrides
   await patchRow(r,{},SYSTEM,['Expired','Validity ended — unused sessions locked until an admin extends validity'],'expired');}
  else if(Date.parse(exp)-Date.now()<7*864e5&&Number(r.payload.available)>0){
   if(!r.payload.expiryNotified){await notify(SYSTEM,'receptionist','Package expiring soon',`${r.payload.customer}: ${r.payload.available} session(s) of ${r.payload.package} left, expires ${exp}`,'follow-up','high');await patchRow(r,{expiryNotified:true},SYSTEM);}
   await emit('package_expiring',r,SYSTEM);}}
}
export async function applyDuePrices(actor:Actor){
 const due=await findAll('pricehistory',r=>r.status==='scheduled'&&String(r.payload.effectiveFrom)<=today(),actor);
 for(const h of due){const s=await find('services',r=>same(r.payload.name,h.payload.service));if(s)await patchRow(s,{price:h.payload.newPrice},SYSTEM,['Price changed',`${h.payload.oldPrice} → ${h.payload.newPrice}`]);await patchRow(h,{},SYSTEM,undefined,'applied');}
}
export async function beforeList(key:string,actor:Actor){
 if(process.env.NODE_ENV==='test')return;
 if(key==='invoices')await syncOverdue(actor);else if(key==='customerpackages'||key==='notifications')await syncExpiry(actor);else if(key==='services')await applyDuePrices(actor);
}

// ───────────── automation runtime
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

// ───────────── per-resource hooks
async function nextNumber(def:ResourceDef){
 const {field,prefix}=def.autoNumber!;const rows=await loadAll(def.key,SYSTEM);
 const max=rows.reduce((m,r)=>Math.max(m,Number(String(r.payload[field]||'').split('-').pop())||0),0);
 return `${prefix}-${String(max+1).padStart(5,'0')}`;
}
async function checkAppointment(p:Record<string,any>,old:Row|null,actor:Actor,ctx:{warnings:string[]}){
 const svc=await find('services',r=>same(r.payload.name,p.service));
 // Editing an appointment without moving it (notes, phone, status details…) must always save: the booking rules below were
 // met when it was booked, and the doctor's hours or the service may have changed since. Re-check only a new or moved booking.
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
 if(!override&&p.customer){const mine=await findAll('appointments',r=>r.id!==old?.id&&ACTIVE_APPT.includes(r.status)&&same(r.payload.customer,p.customer));
  const clash=mine.find(o=>{const s0=Date.parse(o.payload.dateTime),e0=s0+(Number(o.payload.duration)||30)*6e4;return start<e0&&s0<end;});
  if(clash)throw new HttpError(409,`${p.customer} already has an appointment at ${String(clash.payload.dateTime).replace('T',' ')}${clash.payload.doctor?` with ${clash.payload.doctor}`:''}. One person cannot be in two places at once.`);}
 if(!override&&p.doctor){
  const dow=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(String(p.dateTime).slice(0,10)+'T00:00').getDay()];
  const rows=await findAll('schedules',r=>r.status==='active'&&r.payload.type==='available'&&same(r.payload.doctor,p.doctor));
  const dayRows=rows.filter(r=>!r.payload.day||r.payload.day===dow);
  if(rows.length&&!dayRows.length)throw new HttpError(409,`${p.doctor} does not work on ${dow}. See their working hours on the Doctors page.`);
  const wins=dayRows.length?dayRows.map(r=>[String(r.payload.startTime||'10:00'),String(r.payload.endTime||'18:00')]):[['10:00','19:00']];
  const mins=(t:string)=>+t.slice(0,2)*60+ +t.slice(3,5);const sm=+String(p.dateTime).slice(11,13)*60+ +String(p.dateTime).slice(14,16),em=sm+Number(p.duration);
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

// ── call-center distribution: new leads go to the active call-center agent with the fewest open leads
export async function pickAgent():Promise<string>{
 {const st=await find('settings',r=>r.payload.key==='lead_auto_assign');if(String(st?.payload.value||'on').toLowerCase()==='off')return '';}
 const all=await findAll('staff',r=>r.status==='active');
 const agents=all.filter(r=>r.payload.role==='call_center_agent');
 const pool=agents.length?agents:all.filter(r=>['marketing_executive','receptionist'].includes(r.payload.role));
 if(!pool.length)return '';
 const open=await findAll('leads',r=>!['archived','lost','converted'].includes(r.status));
 const load=(n:string)=>open.filter(l=>same(l.payload.owner,n)).length;
 return pool.map(s=>String(s.payload.name)).sort((a,b)=>load(a)-load(b)||a.localeCompare(b))[0];
}
export async function beforeSave(def:ResourceDef,p:Record<string,any>,old:Row|null,actor:Actor,ctx:{warnings:string[]},status:string):Promise<string|void>{
 const k=def.key;
 if(!old&&def.autoNumber&&!p[def.autoNumber.field])p[def.autoNumber.field]=await nextNumber(def);
 if(['leads','customers','patients','staff','suppliers','branches'].includes(k)&&p.phone)p.phone=normalizePhone(p.phone);
 if(p.email)p.email=normalizeEmail(p.email);
 // staff are registered from the Doctors page, so a new staff record without a role is a doctor
 if(k==='staff'&&!old){if(!String(p.role||'').trim())p.role='doctor';if(!String(p.accessRole||'').trim())p.accessRole=String(p.role);}
 if(k==='leads'&&!old&&!String(p.owner||'').trim()){const o=actor.role==='call_center_agent'&&actor.name?actor.name:await pickAgent();if(o)p.owner=o;}
 if(k==='leads'||k==='customers'||k==='patients'){
  const others=await findAll(k,r=>r.id!==old?.id&&r.status!=='archived'&&r.status!=='merged'&&((p.phone&&normalizePhone(r.payload.phone)===p.phone)||(p.email&&normalizeEmail(r.payload.email)===p.email)));
  if(others.length)ctx.warnings.push(`Possible duplicate of "${others[0].payload.name}" (same phone/email). Use Duplicate Review to merge.`);
 }
 if(k==='services'&&p.discountPercent!==undefined&&(Number(p.discountPercent)<0||Number(p.discountPercent)>100))throw new HttpError(400,'Discount must be between 0 and 100%');
 if(k==='packages'){
  // Days and months describe the same validity, and price follows list price and discount.
  // On edit, the value the user changed wins and the linked one follows it, so an edit is never undone on save.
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
  // the price was typed in (list price and discount untouched): work the discount out from it instead of overwriting it
  if(moved('price')&&!moved('listPrice')&&!moved('discountPercent')&&now('price')>0){
   d=lp>0&&now('price')<lp?Math.round((1-now('price')/lp)*10000)/100:0;p.discountPercent=d;
   if(lp>0&&now('price')>lp)p.listPrice=now('price');
  }
  else if(d>0&&lp)p.price=money(lp*(1-d/100));
  if(!(Number(p.price)>0))throw new HttpError(400,'Package price is required (or add services/list price with a discount so it can be calculated)');
 }
 if(k==='leads'&&!old&&!p.phone&&!p.email&&!p.platformUserId)throw new HttpError(400,'Phone or email is required (social leads may carry a platform user id instead)');
 if(k==='campaigns'&&p.startDate&&p.endDate&&p.endDate<p.startDate)throw new HttpError(400,'End date cannot be before start date');
 if(k==='appointments')await checkAppointment(p,old,actor,ctx);
 // clinical records are linked to a patient by name, so two active patients may not share one name (otherwise histories and prescriptions would mix)
 if(k==='patients'&&p.name&&(!old||!same(old.payload.name,p.name))){const twin=await find('patients',r=>r.id!==old?.id&&r.status!=='archived'&&same(r.payload.name,p.name));if(twin)throw new HttpError(409,`A patient named "${twin.payload.name}" already exists (${twin.payload.patientCode||'no code'}). Add a middle name or initial so their records do not get mixed up.`);}
 if(k==='patients'&&old&&actor.role==='doctor')throw new HttpError(403,'Patient details are filled in by the clinic admin. You can add a note or write a visit instead.');
 if(k==='users'&&(p.role==='super_admin'||old?.payload.role==='super_admin')&&actor.role!=='super_admin'&&actor.id!=='system')throw new HttpError(403,'Only the Owner can create, promote or change an Owner login.');
 if((k==='services'||k==='suppliers')&&p.name&&(!old||!same(old.payload.name,p.name))){
  const dupe=await find(k,r=>r.id!==old?.id&&r.status!=='archived'&&same(r.payload.name,p.name));
  if(dupe)throw new HttpError(409,`${k==='services'?'A service':'A supplier'} called “${p.name}” already exists.`);
 }
 if(k==='branches'||k==='products'||k==='settings'){
  const f=k==='branches'?'code':k==='products'?'sku':'key';
  if(p[f]&&(await find(k,r=>r.id!==old?.id&&same(r.payload[f],p[f]))))throw new HttpError(409,`${def.fields.find(x=>x.key===f)?.label} "${p[f]}" already exists`);
 }
 if(k==='products'){
  if(old&&p.quantity!==undefined&&Number(p.quantity)!==Number(old.payload.quantity))throw new HttpError(409,'Stock quantity cannot be overwritten. Use Adjust Stock (reason required).');
  if(!old){p.quantity=Number(p.quantity)||0;if(p.quantity<0)throw new HttpError(400,'Quantity cannot be negative');}
 }
 if(k==='patients'&&!old){
  const phone=p.phone;const existing=await find('customers',r=>r.status!=='merged'&&(normalizePhone(r.payload.phone)===phone||(p.email&&normalizeEmail(r.payload.email)===p.email)));
  if(existing){p.customerId=existing.id;ctx.warnings.push(`Linked to existing customer "${existing.payload.name}".`);}
  else{const c=await sys('customers',{name:p.name,phone,email:p.email||'',source:'Patient registration',tags:[],vip:false,lifetimeValue:0,marketingConsent:false,branchVisits:1},'active',actor);p.customerId=c.id;ctx.warnings.push('A linked CRM customer was created.');}
 }
 if(k==='invoices'&&!old){p.lines=[];p.discount=0;p.paid=0;p.issueDate=p.issueDate||today();await recalcInvoice(p);return 'draft';}
 if(k==='encounters'&&!old){p.visitDate=p.visitDate||nowIso();return 'draft';}
 if(k==='payments'&&!old){
  if(status==='refunded'){p.paidAt=p.paidAt||nowIso();return 'refunded';} // negative ledger row written by the refund workflow
  p.paidAt=p.paidAt||nowIso();if(Number(p.amount)<=0)throw new HttpError(400,'Amount must be greater than zero');
  if(['bkash','nagad','card','bank_transfer'].includes(p.method)){
   const ref=String(p.reference||'').trim();if(!ref)throw new HttpError(400,`Enter the ${String(p.method).replace('_',' ')} transaction ID or reference, so the payment can be matched with the statement`);
   const dupe=await find('payments',r=>r.status!=='failed'&&r.payload.method===p.method&&same(r.payload.reference,ref));
   if(dupe)throw new HttpError(409,`A ${String(p.method).replace('_',' ')} payment with reference “${ref}” is already recorded (${dupe.payload.receiptNo}). Check you are not entering the same payment twice.`);}
  if(p.invoiceNo){const inv=await find('invoices',r=>same(r.payload.invoiceNo,p.invoiceNo));
   if(!inv)throw new HttpError(404,`Invoice ${p.invoiceNo} not found`);
   if(!['finalized','partially_paid','overdue'].includes(inv.status))throw new HttpError(409,`Invoice ${p.invoiceNo} is ${inv.status} and cannot take payments`);
   if(Number(p.amount)>inv.payload.balance+0.005)throw new HttpError(400,`Amount exceeds invoice balance (৳${inv.payload.balance})`);
   p.customer=p.customer||inv.payload.customer;}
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
  if(same(p.fromBranch,p.toBranch))throw new HttpError(400,'Source and destination branch must be different');
  if(Number(p.quantity)<=0)throw new HttpError(400,'Quantity must be greater than zero');
  const prod=await find('products',r=>(same(r.payload.name,p.product)||same(r.payload.sku,p.product))&&(!r.payload.location||same(r.payload.location,p.fromBranch)||true));
  if(!prod)throw new HttpError(404,`Product "${p.product}" not found`);
  if(Number(prod.payload.quantity)<Number(p.quantity))throw new HttpError(409,`Insufficient stock (${prod.payload.quantity} available)`);
  p.requestedBy=actor.email||actor.id;p.received=0;return 'requested';
 }
 if(k==='purchaseorders'&&!old){p.lines=[];p.total=0;p.orderDate=p.orderDate||today();return 'draft';}
 if(k==='tasks'&&!old&&String(p.dueDate||'')==='')throw new HttpError(400,'Due date is required');
 if(k==='memberships'&&p.endDate&&p.startDate&&p.endDate<p.startDate)throw new HttpError(400,'End date cannot be before start date');
 if(k==='feedback'&&p.rating!==undefined&&(Number(p.rating)<1||Number(p.rating)>5))throw new HttpError(400,'Rating must be between 1 and 5');
}
// ── Cash drawer: what should be in it right now (float + cash in − cash out + cash sales − cash refunds since opening)
export async function cashExpected(s:Row){
 const since=String(s.payload.openedAt||'');
 const sales=(await findAll('payments',r=>r.status==='verified'&&r.payload.method==='cash'&&Number(r.payload.amount)>0&&String(r.payload.paidAt)>=since)).reduce((a,r)=>a+Number(r.payload.amount),0);
 const refunds=(await findAll('payments',r=>r.status==='refunded'&&r.payload.method==='cash'&&String(r.payload.paidAt)>=since)).reduce((a,r)=>a+Math.abs(Number(r.payload.amount)),0);
 return money(Number(s.payload.openingFloat||0)+Number(s.payload.cashIn||0)-Number(s.payload.cashOut||0)+sales-refunds);
}
export async function refreshRegisters(actor:Actor){try{for(const s of await findAll('cashsessions',r=>r.status==='open'))await patchRow(s,{expected:await cashExpected(s)},actor);}catch(e){console.error('register refresh failed',e);}}

// ── Keeps a lead's journey in step with what really happens: booking, visit, first payment.
const LEAD_ORDER=['new','contacted','interested','consultation_requested','appointment_booked','visited'];
const leadOpen=(r:Row)=>!['archived','lost','converted'].includes(r.status);
async function leadFor(name:any,phone?:any){const ph=normalizePhone(String(phone||''));return find('leads',r=>leadOpen(r)&&(same(r.payload.name,name)||(ph!==''&&normalizePhone(r.payload.phone)===ph)));}
async function advanceLead(l:Row,to:string,why:string,actor:Actor){if(LEAD_ORDER.indexOf(l.status)>=LEAD_ORDER.indexOf(to))return;await patchRow(l,{},actor,['Stage changed',`${l.status.replace(/_/g,' ')} → ${to.replace(/_/g,' ')} (${why})`],to);await emit('lead_stage_changed',{...l,status:to},actor);}
export async function syncJourney(key:string,row:Row,before:string|null,actor:Actor){
 try{
  if(key==='appointments'){
   if(before===null){const l=await leadFor(row.payload.customer);if(l)await advanceLead(l,'appointment_booked',`booked for ${String(row.payload.dateTime||'').replace('T',' ')}`,actor);}
   else if(row.status!==before&&['checked_in','in_progress','completed'].includes(row.status)){const l=await leadFor(row.payload.customer);if(l)await advanceLead(l,'visited','customer came to the clinic',actor);}
  }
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
 if(k==='leads'&&!old){await emit('lead_created',row,actor);if(row.payload.owner)await notify(actor,row.payload.owner,'New lead assigned',`${row.payload.name} (${row.payload.source||'manual'})`,'lead');}
 if(k==='appointments'&&!old){await emit('appointment_created',row,actor);if(row.payload.doctor)await notify(actor,row.payload.doctor,'New appointment',`${row.payload.customer} – ${row.payload.service} at ${String(row.payload.dateTime).replace('T',' ')}`,'appointment');}
 if(k==='payments'&&!old&&row.status==='verified'&&row.payload.invoiceNo){const inv=await find('invoices',r=>same(r.payload.invoiceNo,row.payload.invoiceNo));if(inv)await applyPayment(inv,Number(row.payload.amount),actor,row.payload.receiptNo);}
 if(k==='schedules'&&['blocked','leave','holiday'].includes(row.payload.type)){
  const from=String(row.payload.dateFrom||''),to=String(row.payload.dateTo||from);
  const hits=await findAll('appointments',r=>ACTIVE_APPT.includes(r.status)&&same(r.payload.doctor,row.payload.doctor)&&String(r.payload.dateTime).slice(0,10)>=from&&String(r.payload.dateTime).slice(0,10)<=to);
  if(hits.length)ctx.warnings.push(`${hits.length} existing booking(s) fall in this period and need rescheduling: ${hits.slice(0,5).map(h=>`${h.payload.customer} (${String(h.payload.dateTime).replace('T',' ')})`).join(', ')}`);
 }
 if(!old&&(k==='appointments'||k==='payments'))await syncJourney(k,row,null,actor);
 if(k==='payments'&&row.payload.method==='cash')await refreshRegisters(actor);
 if(k==='notifications'&&old===null)void 0;
}

