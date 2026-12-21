// The host's checks on what a device sends in: what may only happen once, and what two devices were each allowed to do but
// that needs a person's eye when both are put together. host.ts calls these.
import {loadAll,Actor} from '../services/store';
import {resourceByKey} from '../modules/registry';
import type {RecState} from '../db/tx';
import {canon,eq,titleOf,Clash,RecChange,SyncTx} from './merge';

export type HostDevice={id:string;name:string;code:string;status:string};
export type Problem={kind:string;severity:'high'|'normal'|'info';title:string;detail:string;module?:string;recordId?:string;label?:string;field?:string;base?:any;kept?:any;other?:any;keptFrom?:'host'|'device';data?:any;tell?:string};
/** nothing of the transaction counts. held: its content is kept so a person can enter it again */
export class Drop extends Error{constructor(public p:Problem,public held=false){super(p.title);}}

export const SYS:Actor={id:'system',role:'super_admin',branchId:null,email:'system'};
export const lc=(v:any)=>String(v??'').trim().toLowerCase();
export const same=(a:any,b:any)=>lc(a)!==''&&lc(a)===lc(b);
export const money=(n:any)=>Math.round((Number(n)||0)*100)/100;
const taka=(n:any)=>`৳${money(n).toLocaleString('en-IN')}`;
export const words=(s:any)=>String(s??'').replace(/_/g,' ');
export const label=(m:string)=>(resourceByKey(m) as any)?.singular||(resourceByKey(m) as any)?.label||m;

// steps that happen once: when the host's record has already been through it, a second one does not count again
const VISIT=['confirmed','checked_in','in_progress','completed','no_show','cancelled'];
const ONCE:Record<string,string[]|'*'>={payments:['verified','voided','failed','refunded'],refunds:['approved','rejected','processed'],transfers:'*',productionruns:'*',batches:['expired','blocked'],
 customerpackages:['refunded','cancelled'],expenses:['approved','paid','rejected'],cashsessions:['closed','approved','pending_review'],appointments:VISIT,onlinebookings:'*',
 purchaseorders:['submitted','approved','ordered','cancelled'],leads:['converted']};
// money and goods documents: a step taken from a status the host has already left is not applied at all
const STRICT=new Set(['payments','refunds','transfers','productionruns','cashsessions','expenses']);
export const ISSUED=['finalized','partially_paid','paid','overdue','refunded'];
export const MONEY=new Set(['invoices','payments','refunds','expenses','cashsessions','customerpackages']);

export const byWhom=(tx:SyncTx)=>tx.actor?.name||tx.actor?.email||'the system';
export const describe=(tx:SyncTx,dev:HostDevice)=>`Done by ${byWhom(tx)} on ${dev.name} at ${new Date(tx.at).toLocaleString('en-GB',{timeZone:process.env.CLINIC_TZ||'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'})}.`;
export function where(tx:SyncTx,recs:RecChange[]){
 const c=recs.find(x=>tx.target&&x.id===tx.target.id)||recs.find(x=>MONEY.has(x.m))||recs[0];
 return c?{module:c.m,recordId:c.id,label:'title' in c&&c.title?c.title:'p' in c?titleOf(c.p):''}:{};
}
export const notAllowed=(c:RecChange,dev:HostDevice,tx:SyncTx):Problem=>({kind:'not_allowed',severity:'high',title:`A change to ${label(c.m).toLowerCase()} was refused`,
 detail:`${describe(tx,dev)} Only an admin may change who can sign in or what they may do.`,module:c.m,recordId:c.id,tell:'super_admin'});

/** the same one-time step was already done on another device: throws Drop */
export async function onlyOnce(tx:SyncTx,recs:RecChange[],before:Map<string,RecState|null>){
 const c=tx.target?recs.find(x=>x.op==='u'&&x.id===tx.target!.id):undefined;
 if(c&&c.op==='u'){const was=before.get(c.id);const name=c.title||'';
  if(was&&c.s&&was.status!==c.s[0]){const to=c.s[1];const once=ONCE[c.m];
   const p={kind:'done_twice',module:c.m,recordId:c.id,label:name,kept:words(was.status),other:words(to)};
   if(was.status===to&&once&&(once==='*'||once.includes(to)))
    throw new Drop({...p,severity:'info',title:`${label(c.m)} ${name}: “${words(to)}” was done on two devices`,detail:`${words(to)} was already saved by another device, so this one was not counted again. Stock and money changed once.`});
   if(STRICT.has(c.m))
    throw new Drop({...p,severity:'high',title:`${label(c.m)} ${name} is already ${words(was.status)}, so “${words(to)}” was not applied`,detail:'Another device moved it on first. Nothing of this step was counted. Please check whether anything still has to be done.',tell:MONEY.has(c.m)?'accountant':'inventory_manager'});}
  // a payment or refund that was corrected in two places: the amounts on the invoice would no longer add up
  if(was&&(c.m==='payments'||c.m==='refunds'))for(const k of ['amount','method','invoiceNo'])if(c.f[k]&&!eq(was.payload[k],c.f[k].o)&&!eq(was.payload[k],c.f[k].n))
   throw new Drop({kind:'money_changed_twice',severity:'high',title:`${label(c.m)} ${name} was corrected on two devices`,detail:`The host keeps the first correction (${words(k)}: ${was.payload[k]}). The other one said ${c.f[k].n}. Please check which is right.`,module:c.m,recordId:c.id,label:name,field:k,kept:was.payload[k],other:c.f[k].n,tell:'accountant'});}
 // more goods received than were ordered or sent: the same delivery entered twice
 for(const x of recs)if(x.op==='u'&&(x.m==='purchaseorders'||x.m==='transfers')&&x.f.lines){const h=before.get(x.id)?.payload.lines,o=x.f.lines.o,n=x.f.lines.n;
  if(![o,n,h].every(Array.isArray)||o.length!==n.length||n.length!==h.length)continue;
  for(let i=0;i<n.length;i++){const more=Number(n[i].received||0)-Number(o[i].received||0);
   if(more>0&&!eq(o[i],h[i])&&Number(h[i].received||0)+more>Number(h[i].quantity||0)+1e-6)
    throw new Drop({kind:'received_twice',severity:'high',title:`${x.title||label(x.m)}: ${n[i].product} was already received`,detail:`Another device had received ${h[i].received} of ${h[i].quantity}. This one added ${more} more, which is more than was ordered, so it was taken as the same delivery and not counted again. If it really was extra, use Adjust Stock.`,module:x.m,recordId:x.id,label:x.title,kept:h[i].received,other:more,tell:'inventory_manager'});}}
 // the same visit taken off the same package
 for(const x of recs)if(x.op==='i'&&x.m==='packageledger'&&x.p.entryType==='redeem'&&String(x.p.reference||'').startsWith('APT:')){
  const mine=(await loadAll('packageledger',SYS)).filter(l=>l.id!==x.id&&l.payload.customerPackage===x.p.customerPackage);
  const used=mine.filter(l=>l.payload.entryType==='redeem'&&same(l.payload.reference,x.p.reference)).length,undone=mine.filter(l=>same(l.payload.reference,`UNDO:${x.p.reference}`)).length;
  if(used>undone)throw new Drop({kind:'done_twice',severity:'info',title:`Package session for ${x.p.customer} was already counted`,detail:'Two devices took the same visit off the package. It counts once.',module:'customerpackages',recordId:x.p.customerPackage,label:x.p.customer});}
}

const short=(v:any)=>{if(v===undefined)return null;const s=canon(v);return s.length>4000?`${s.slice(0,4000)}…`:v;};
export function clashOf(k:Clash,c:RecChange,dev:HostDevice,tx:SyncTx):Problem{
 const name='title' in c?c.title||'':'';const top=k.field.split(/[.[]/)[0];
 const f=(resourceByKey(c.m) as any)?.fields?.find((x:any)=>x.key===top)?.label||words(top.replace(/([A-Z])/g,' $1').toLowerCase());
 const mine=k.kept==='mine';
 return {kind:'field',severity:MONEY.has(c.m)?'high':'normal',title:`${label(c.m)} ${name}: ${f} was changed in two places`,detail:`The later change was kept. ${describe(tx,dev)}`,module:c.m,recordId:c.id,label:name,
  field:k.field,base:short(k.base),kept:short(mine?k.mine:k.theirs),other:short(mine?k.theirs:k.mine),keptFrom:mine?'device':'host',tell:MONEY.has(c.m)?'accountant':undefined};
}

/** values that follow from other values, worked out again now both sides are in */
export async function settle(c:RecChange,next:RecState,was:RecState,problems:Problem[],dev:HostDevice):Promise<RecState>{
 const p=next.payload;const to=c.op==='u'?c.s?.[1]:undefined;
 const solved=(f:string)=>{for(let i=problems.length-1;i>=0;i--)if(problems[i].kind==='field'&&problems[i].recordId===c.id&&problems[i].field===f)problems.splice(i,1);};
 if(c.m==='invoices'&&c.op==='u'){
  const {recalcInvoice}=await import('../services/hooks.service');await recalcInvoice(p);
  if(was.status==='cancelled'||to==='cancelled'){next.status='cancelled';
   if(p.paid>0.005){solved('status');problems.push({kind:'paid_cancelled',severity:'high',title:`${p.invoiceNo} was cancelled, and a payment was taken on it`,detail:`Two devices worked on it while they could not see each other (${dev.name} was offline). ${taka(p.paid)} is recorded on a cancelled invoice. Refund it or issue a new invoice.`,module:'invoices',recordId:c.id,label:p.invoiceNo,tell:'accountant'});}}
  else if(ISSUED.includes(next.status)||ISSUED.includes(was.status)){solved('status');
   const back=(p.creditNotes||[]).some((x:any)=>x.refund)&&[was.status,to].includes('refunded'),late=[was.status,to].includes('overdue');
   next.status=p.balance<=0.005&&p.paid>0.005||p.total<=0.005&&!back?'paid':p.paid<=0.005?(back?'refunded':late?'overdue':'finalized'):'partially_paid';
   if(p.balance<-0.005&&p.balance<Number(was.payload.balance||0)-0.005)problems.push({kind:'overpaid',severity:'high',title:`${p.invoiceNo} is overpaid by ${taka(-p.balance)}`,detail:'Two devices took payment for it while they could not see each other. Both payments are recorded. Refund or credit the extra amount.',module:'invoices',recordId:c.id,label:p.invoiceNo,kept:p.paid,other:p.total,tell:'accountant'});}
 }
 if(c.m==='customerpackages'&&c.op==='u'){
  p.available=Number(p.purchased||0)+Number(p.adjustments||0)-Number(p.redeemed||0)-Number(p.expired||0)-Number(p.refunded||0);
  if(['active','completed'].includes(next.status)){next.status=p.available<=0?'completed':'active';solved('status');}
  if(p.available<0&&p.available<Number(was.payload.available||0))problems.push({kind:'over_used',severity:'high',title:`${p.customer}: ${-p.available} session(s) more than the package has`,detail:`Two devices used ${p.package} while they could not see each other. The visits really happened, so both are counted. Sell or add the missing session(s).`,module:'customerpackages',recordId:c.id,label:p.customer,kept:p.available,tell:'receptionist'});
 }
 if(c.m==='purchaseorders'&&Array.isArray(p.lines)){
  p.total=money(p.lines.reduce((s:number,l:any)=>s+Number(l.quantity||0)*Number(l.unitCost||0),0));
  if(p.lines.some((l:any)=>Number(l.received)>0)&&!['cancelled','archived'].includes(next.status)){next.status=p.lines.every((l:any)=>Number(l.received||0)>=Number(l.quantity||0))?'received':'partially_received';solved('status');}}
 if(c.m==='transfers'&&Array.isArray(p.lines)&&p.lines.length)p.received=p.lines.reduce((s:number,l:any)=>s+Number(l.received||0),0);
 if(c.m==='products'&&Number(p.quantity)<0&&Number(was.payload.quantity)>=0)problems.push({kind:'stock_negative',severity:'high',title:`${p.name}: stock is ${p.quantity}`,detail:'More was sold than the count shows, because two devices sold it while they could not see each other. Count the shelf and use Adjust Stock.',module:'products',recordId:c.id,label:p.name,kept:p.quantity,tell:'inventory_manager'});
 if('status' in p)p.status=next.status;
 return next;
}

const ACTIVE_VISIT=['pending','confirmed','checked_in','in_progress','rescheduled'];
/** new records that both devices were allowed to make, but that do not go together */
export async function look(id:string,m:string,status:string,p:any,dev:HostDevice,out:Problem[]){
 const at={module:m,recordId:id,label:titleOf(p)};const others=async()=>(await loadAll(m,SYS)).filter(r=>r.id!==id);
 if(m==='payments'&&p.method!=='cash'&&String(p.reference||'').trim()&&status!=='refunded'){
  const d=(await others()).find(r=>!['failed','voided'].includes(r.status)&&r.payload.method===p.method&&same(r.payload.reference,p.reference));
  if(d)out.push({kind:'payment_twice',severity:'high',title:`Payment ${p.reference} is recorded twice`,detail:`${d.payload.receiptNo} and ${p.receiptNo} have the same ${words(p.method)} reference (${taka(p.amount)}). If it is one payment, remove one of them on the invoice.`,...at,kept:d.payload.receiptNo,other:p.receiptNo,tell:'accountant'});}
 if(m==='invoices'&&p.appointment&&status!=='cancelled'){
  const d=(await others()).find(r=>String(r.payload.appointment||'')===String(p.appointment)&&!['cancelled','refunded'].includes(r.status));
  if(d)out.push({kind:'invoice_twice',severity:'high',title:`${p.customer} has two invoices for one appointment`,detail:`${d.payload.invoiceNo} and ${p.invoiceNo} were made on different devices. Cancel the one that is not needed.`,...at,kept:d.payload.invoiceNo,other:p.invoiceNo,tell:'accountant'});}
 if(m==='appointments'&&p.doctor&&ACTIVE_VISIT.includes(status)){const s=Date.parse(p.dateTime),e=s+(Number(p.duration)||30)*6e4;
  const d=(await others()).find(r=>{if(!ACTIVE_VISIT.includes(r.status)||!same(r.payload.doctor,p.doctor))return false;const s0=Date.parse(r.payload.dateTime);return s<s0+(Number(r.payload.duration)||30)*6e4&&s0<e;});
  if(d)out.push({kind:'double_booking',severity:'high',title:`${p.doctor} is booked twice at ${String(p.dateTime).slice(0,16).replace('T',' ')}`,detail:`${d.payload.customer} and ${p.customer} were booked on different devices. Reschedule one of them.`,...at,kept:d.payload.customer,other:p.customer,tell:'receptionist'});}
 if(m==='patients'&&lc(p.phone).length>=10){
  const d=(await others()).find(r=>r.status!=='archived'&&same(r.payload.name,p.name)&&lc(r.payload.phone).slice(-10)===lc(p.phone).slice(-10));
  if(d)out.push({kind:'client_twice',severity:'normal',title:`${p.name} was registered twice`,detail:`${d.payload.patientCode} and ${p.patientCode} have the same name and phone. Merge them from the Clients list.`,...at,kept:d.payload.patientCode,other:p.patientCode,tell:'receptionist'});}
 if(m==='cashsessions'&&status==='open'&&(await others()).some(r=>r.status==='open'&&same(r.payload.register,p.register)))
  out.push({kind:'register_twice',severity:'normal',title:`Register “${p.register}” is open twice`,detail:`It was opened on ${dev.name} and somewhere else. Close one of them.`,...at,tell:'accountant'});
}
