import {randomBytes,randomUUID} from 'crypto';
import {checkFile,checkUploads} from './uploads';
import {clinicToday,clinicNow} from './clock';
import jwt from 'jsonwebtoken';
import {loadOptionOverrides} from './options.service';
import bcrypt from 'bcryptjs';
import {ActionDef} from '../modules/registry';
import {getOrg} from './orgsettings';
import {smsNote} from './hooks.service';
import {pool} from '../db/pool';
import {itemTx} from '../db/tx';
import {trackUser,trackNewUser} from '../sync/capture';
import {audit} from './audit.service';
import {Actor,Row,loadAll,loadOne,saveRow} from './store';
import {HttpError,res,validate,normalizePhone,normalizeEmail,today,nowIso,money,maskRow} from './record.service';
import {ACTIVE_APPT,SYSTEM,sys,find,findAll,patchRow,notify,logDelivery,isSuppressed,sendMessage,recalcInvoice,applyPayment,refundedSoFar,emit,syncJourney,followTask,personOf,pickAgent,agentLoads,leadOwner,assignPatch,cashExpected,PROVIDER_NOTE,ageOf,notDoctorsOwn,ensurePatient} from './hooks.service';
import {createRecord} from './record.service';
import {canDeliver,deliverInvoice} from './invoicesend.service';
import {sendSocial,SOCIAL_CHANNELS,captureLead,platformOfLabel,handleWebhook,buildTestPayload,graph,subscribeAccount,checkPermissions,newVerifyToken,socialLog} from './social.service';
type Ctx={rec:Row;input:any;actor:Actor;def:ActionDef};
type Out=void|{patch?:Record<string,any>;status?:string;message?:string;data?:any;created?:{resource:string;id:string}[];activity?:[string,string?]};
const lc=(v:any)=>String(v??'').trim().toLowerCase();
const same=(a:any,b:any)=>lc(a)!==''&&lc(a)===lc(b);
const who=(a:Actor)=>a.email||a.id;
const view=(title:string,rows:[string,any][])=>({view:{title,rows:rows.map(([label,value])=>({label,value:String(value)}))}});
const tempPassword=()=>randomBytes(6).toString('base64url')+'#7';
const link=(r:Row)=>({resource:r.module_key,id:r.id});
const inTest=()=>process.env.NODE_ENV==='test';
async function syncUser(email:string,patch:{status?:string;role?:string;branchName?:string;password?:string;resetMfa?:boolean}){
 if(inTest()||!email)return false;
 const sets:string[]=[];const vals:any[]=[];
 if(patch.status){sets.push('status=?');vals.push(patch.status);}
 if(patch.role){sets.push('role=?');vals.push(patch.role);}
 if(patch.password){sets.push('password_hash=?','must_change_password=1','token_epoch=token_epoch+1');vals.push(await bcrypt.hash(patch.password,12));}
 if(patch.resetMfa){sets.push('mfa_enabled=0','mfa_secret=NULL','token_epoch=token_epoch+1');}
 if(patch.branchName){const [b]:any=await pool.query('SELECT id FROM branches WHERE name=? OR code=? LIMIT 1',[patch.branchName,patch.branchName]);if(b[0]){sets.push('branch_id=?');vals.push(b[0].id);}}
 if(!sets.length)return false;
 await trackUser({email});
 const [r]:any=await pool.query(`UPDATE users SET ${sets.join(',')} WHERE email=?`,[...vals,email]);return r.affectedRows>0;
}
const contactOf=async(name:string,channel:string)=>{
 const c=(await find('customers',r=>same(r.payload.name,name)))||(await find('leads',r=>same(r.payload.name,name)))||(await find('patients',r=>same(r.payload.name,name)));
 return {rec:c,to:c?(channel==='Email'?c.payload.email:c.payload.phone):''};
};
const fileMeta=(f:any)=>{const o=typeof f==='object'&&f?f:{};checkFile(o);return {sizeKb:Math.round((Number(o.size)||0)/1024),mimeType:o.type||'',file:o.dataUrl?{name:o.name,type:o.type,size:o.size,dataUrl:o.dataUrl}:o.name?{name:o.name,type:o.type,size:o.size}:undefined};};
function segmentMatch(rule:string,c:Row){
 const p=c.payload;const parts=String(rule||'').split('&').map(s=>s.trim()).filter(Boolean);
 return parts.every(part=>{const [k,...v]=part.split('=');const val=v.join('=').trim();switch(k.trim()){
  case 'tag':return (p.tags||[]).map(lc).includes(lc(val));case 'vip':return !!p.vip===(val==='true');case 'source':return same(p.source,val);
  case 'consent':return !!p.marketingConsent===(val==='true');case 'id':return c.id===val;default:return true;}});
}
async function ledger(rec:Row,type:string,sessions:number,balance:number,ref:string,actor:Actor){
 return sys('packageledger',{customerPackage:rec.id,customer:rec.payload.customer,entryType:type,sessions,balanceAfter:balance,reference:ref,actor:who(actor),entryDate:nowIso(),at:Date.now()},'posted',actor);
}
const avail=(p:any)=>Number(p.purchased||0)+Number(p.adjustments||0)-Number(p.redeemed||0)-Number(p.expired||0)-Number(p.refunded||0);
export async function stockMove(prod:Row,type:string,qty:number,reason:string,ref:string,actor:Actor){
 const next=Number(prod.payload.quantity||0)+qty;if(next<0)throw new HttpError(409,`Stock cannot go negative (${prod.payload.quantity} on hand)`);
 await patchRow(prod,{quantity:next},actor);
 await sys('stockmovements',{product:prod.payload.name,movementType:type,quantity:qty,balanceAfter:next,reason,reference:ref,actor:who(actor),movedAt:nowIso()},'posted',actor);
 if(next<=Number(prod.payload.reorderLevel||0)&&qty<0)await notify(actor,'inventory_manager',`Low stock: ${prod.payload.name}`,`${next} left (reorder at ${prod.payload.reorderLevel})`,'inventory','high');
 return next;
}
const findProduct=(name:string)=>find('products',r=>same(r.payload.name,name)||same(r.payload.sku,name));
// Point of sale: one invoice for a basket of services and packages (packages start once the invoice is paid)
type SaleLine={kind?:string;name?:string;quantity?:any;unitPrice?:any;discount?:any;employee?:string};
const SALE_KINDS=['service','package','product','membership','giftcard'];
async function priceLine(l:SaleLine){
 const kind=SALE_KINDS.includes(String(l.kind))?String(l.kind):'service';const name=String(l.name||'').trim();if(!name)throw new HttpError(400,'Every item needs a name.');
 const cat=kind==='package'?await find('packages',r=>r.status==='published'&&same(r.payload.name,name))
  :kind==='product'?await find('products',r=>r.status==='active'&&(same(r.payload.name,name)||same(r.payload.sku,name)))
  :kind==='membership'?await find('membershipplans',r=>r.status==='active'&&same(r.payload.name,name))
  :kind==='giftcard'?await find('giftcards',r=>r.status==='on_sale'&&same(r.payload.name,name))
  :await find('services',r=>r.status==='active'&&same(r.payload.name,name));
 if(!cat)throw new HttpError(400,`"${name}" is not available as a ${kind==='giftcard'?'gift card':kind} in the catalogue.`);
 const q=kind==='membership'?1:Math.max(1,Math.min(50,Math.floor(Number(l.quantity)||1)));
 const listed=Number(kind==='product'?cat.payload.sellingPrice:kind==='giftcard'?cat.payload.amount:cat.payload.price)||0;
 if(kind==='product'){const onHand=Number(cat.payload.quantity||0);if(q>onHand)throw new HttpError(409,`Not enough stock for ${cat.payload.name}: ${onHand} on hand.`);}
 const u=l.unitPrice===''||l.unitPrice===undefined||l.unitPrice===null||!Number.isFinite(Number(l.unitPrice))?listed:Math.max(0,Number(l.unitPrice));
 const d=Math.min(q*u,Math.max(0,Number(l.discount)||0));
 return {cat,line:{description:String(cat.payload.name),itemType:kind,quantity:q,unitPrice:money(u),discount:money(d),amount:money(q*u-d),employee:String(l.employee||'').slice(0,80),category:String(cat.payload.category||''),
  ...(kind==='package'?{sessions:Number(cat.payload.sessions)||0}:{}),
  ...(kind==='membership'?{tier:String(cat.payload.tier||'Silver'),durationMonths:Number(cat.payload.durationMonths)||12,points:Number(cat.payload.points)||0}:{}),
  ...(kind==='giftcard'?{voucherValue:Number(cat.payload.amount)||0,validityMonths:Number(cat.payload.validityMonths)||12}:{})}};
}
export async function createSale(actor:Actor,body:any){
 const customer=String(body?.customer||'').trim();if(!customer)throw new HttpError(400,'Choose the patient first.');
 const items:SaleLine[]=Array.isArray(body?.lines)?body.lines:[];if(!items.length)throw new HttpError(400,'Add at least one item.');if(items.length>50)throw new HttpError(400,'Too many items in one sale (50 maximum).');
 const priced=[];for(const l of items)priced.push(await priceLine(l));
 const pt=await find('patients',r=>same(r.payload.name,customer));
 const inv=await sys('invoices',{customer,patient:customer,patientCode:pt?.payload.patientCode||'',branch:'',issueDate:today(),dueDate:today(),salesperson:who(actor),...(body.appointment?{appointment:String(body.appointment)}:{})},undefined,actor);
 inv.payload.lines=priced.map(x=>x.line);await recalcInvoice(inv.payload);await patchRow(inv,{},actor,['Sale',`${priced.length} item(s)`]);
 for(const {cat,line} of priced)if(line.itemType==='package')for(let i=0;i<line.quantity;i++){const n=Number(cat.payload.sessions)||0;
  const cp=await sys('customerpackages',{customer,package:cat.payload.name,purchased:n,redeemed:0,adjustments:0,expired:0,refunded:0,available:n,purchaseDate:today(),expiryDate:clinicToday(Date.now()+(Number(cat.payload.validityDays)||365)*864e5),invoiceNo:inv.payload.invoiceNo,awaitingPayment:true,terms:cat.payload.publishedTerms||''},'suspended',actor);
  await ledger(cp,'purchase',n,n,inv.payload.invoiceNo,actor);}
 await syncJourney('invoices',inv,'draft',actor);
 return inv;
}
// a draft invoice's service lines can still change (packages already sold stay as they are)
export async function replaceInvoiceLines(actor:Actor,id:string,body:any){
 const inv=await loadOne('invoices',id,actor);if(!inv)throw new HttpError(404,'Invoice not found');
 if(inv.status!=='draft')throw new HttpError(409,'Only a draft invoice can be edited. Finalized invoices change through payments, credit notes or refunds.');
 const keep=(Array.isArray(inv.payload.lines)?inv.payload.lines:[]).filter((l:any)=>l.itemType==='package'||l.itemType==='charge');
 const items:SaleLine[]=(Array.isArray(body?.lines)?body.lines:[]).filter((l:SaleLine)=>l.kind!=='package');if(items.length+keep.length>50)throw new HttpError(400,'Too many items (50 maximum).');
 const priced=[];for(const l of items)priced.push((await priceLine(l)).line);
 const p:any={...inv.payload,lines:[...keep,...priced]};await recalcInvoice(p);
 return patchRow(inv,p,actor,['Items updated',`${p.lines.length} item(s)`]);
}
// Edit Invoice → Items: change employee, price, quantity, discount (with reason) and tax per line, add
// services, custom charges and tips. Sold package sessions and stock already taken out stay as they are.
export const TAX_RATES=[0,5,7.5,10,15];
export async function saveInvoiceItems(actor:Actor,id:string,body:any){
 const inv=await loadOne('invoices',id,actor);if(!inv)throw new HttpError(404,'Invoice not found');
 if(!['draft','finalized','partially_paid','overdue'].includes(inv.status))throw new HttpError(409,`This invoice is ${inv.status.replace('_',' ')}, so its items can no longer change. Use a credit note or refund instead.`);
 const draft=inv.status==='draft';const old:any[]=Array.isArray(inv.payload.lines)?inv.payload.lines:[];
 const input:any[]=Array.isArray(body?.lines)?body.lines:[];if(!input.length)throw new HttpError(400,'An invoice needs at least one item.');if(input.length>50)throw new HttpError(400,'Too many items (50 maximum).');
 const kept=new Set<number>();const lines:any[]=[];
 const num=(v:any,lbl:string)=>{const x=Number(v);if(!Number.isFinite(x)||x<0)throw new HttpError(400,`${lbl} must be zero or more.`);return x;};
 for(const l of input){
  const rate=Number(l.taxRate??0);if(!TAX_RATES.includes(rate))throw new HttpError(400,'Choose a valid tax rate.');
  const employee=String(l.employee||'').trim().slice(0,80);const reason=String(l.discountReason||'').trim().slice(0,120);
  let base:any;let qty=Math.floor(num(l.quantity??1,'Quantity'));if(qty<1||qty>50)throw new HttpError(400,'Quantity must be between 1 and 50.');
  if(l.ref!==undefined&&l.ref!==null&&l.ref!==''){const i=Number(l.ref);const o=old[i];if(!o||kept.has(i))throw new HttpError(400,'An item on this invoice changed. Reload and try again.');kept.add(i);base={...o};
   const lockQty=o.itemType==='package'||(o.itemType==='product'&&!draft);if(lockQty&&qty!==(Number(o.quantity)||1))throw new HttpError(409,`The quantity of “${o.description}” cannot change — ${o.itemType==='package'?'its sessions are already sold':'its stock is already taken out'}.`);}
  else{const kind=String(l.kind||'service');const name=String(l.name||'').trim();
   if(kind==='service'){const cat=await find('services',r=>r.status==='active'&&same(r.payload.name,name));if(!cat)throw new HttpError(400,`“${name||'This item'}” is not an active service.`);base={description:String(cat.payload.name),itemType:'service',category:String(cat.payload.category||''),unitPrice:Number(cat.payload.price)||0};}
   else if(kind==='product'){if(!draft)throw new HttpError(409,'Products can only be added to a draft invoice, because stock is taken out when it is finalized.');const prod=await find('products',r=>r.status==='active'&&same(r.payload.name,name));if(!prod)throw new HttpError(400,`“${name||'This product'}” is not an active product.`);base={description:String(prod.payload.name),itemType:'product',unitPrice:Number(prod.payload.sellingPrice)||0};}
   else if(kind==='tip'){if(!employee)throw new HttpError(400,'Choose who the tip is for.');base={description:'Tip',itemType:'charge',tip:true};}
   else if(kind==='charge'){if(!name)throw new HttpError(400,'Give the charge a description.');base={description:name.slice(0,120),itemType:'charge'};}
   else throw new HttpError(400,'Packages are sold from New Sale, so their sessions are set up.');}
  const u=l.unitPrice===''||l.unitPrice===undefined||l.unitPrice===null?Number(base.unitPrice)||0:num(l.unitPrice,'Unit price');
  const gross=money(u*qty);const disc=money(Math.min(gross,num(l.discount??0,'Discount')));
  if(disc>0&&base.tip)throw new HttpError(400,'Tips cannot be discounted.');
  lines.push({...base,quantity:qty,unitPrice:money(u),discount:disc,discountReason:disc>0?reason:'',amount:money(gross-disc),taxRate:base.tip?0:rate,employee});
 }
 old.forEach((o,i)=>{if(kept.has(i))return;if(o.itemType==='package')throw new HttpError(409,`“${o.description}” cannot be removed — its sessions are already sold. Use a refund instead.`);if(o.itemType==='product'&&!draft)throw new HttpError(409,`“${o.description}” cannot be removed — its stock is already taken out. Use a refund instead.`);});
 const p:any={...inv.payload,lines};await recalcInvoice(p);
 const paid=Number(inv.payload.paid)||0;if(p.total<paid-0.005)throw new HttpError(409,`The new total (৳${p.total}) is less than what the patient has already paid (৳${paid}). Use a refund or credit note instead.`);
 const was=inv.status;
 const status=draft?'draft':paid>0&&p.balance<=0.005?'paid':paid>0?'partially_paid':inv.status==='overdue'?'overdue':'finalized';
 const saved=await patchRow(inv,{lines:p.lines,subtotal:p.subtotal,tax:p.tax,total:p.total,balance:p.balance},actor,['Items edited',`${lines.length} item(s), total ৳${p.total}`],status);
 if(status==='paid'&&was!=='paid'){for(const w of await findAll('customerpackages',r=>r.payload.awaitingPayment===true&&same(r.payload.invoiceNo,inv.payload.invoiceNo)))await patchRow(w,{awaitingPayment:false},actor,['Activated','Invoice paid'],'active');}
 return saved;
}
// Edit Invoice → Payments: list, add, correct (who took it, method, date) and void the payments on one invoice
const PAY_METHODS=['cash','bank_transfer','bkash','nagad','card','online_gateway'];
const NEEDS_REF=['bkash','nagad','card','bank_transfer'];
const LIVE_PAY=['verified','pending'];
async function invoicePaymentsOf(inv:Row){return (await findAll('payments',r=>same(r.payload.invoiceNo,inv.payload.invoiceNo)&&LIVE_PAY.includes(r.status))).sort((a,b)=>String(a.payload.paidAt||a.created_at).localeCompare(String(b.payload.paidAt||b.created_at)));}
const dt=(v:any)=>{const s=String(v||'').trim();if(!s)return '';const d=new Date(s);if(isNaN(+d))throw new HttpError(400,'Enter a valid payment date');if(+d>Date.now()+5*60000)throw new HttpError(400,'The payment date cannot be in the future');return d.toISOString();};
export async function invoicePayments(actor:Actor,id:string){
 const inv=await loadOne('invoices',id,actor);if(!inv)throw new HttpError(404,'Invoice not found');
 const pays=await invoicePaymentsOf(inv);
 const staff=(await findAll('staff',r=>r.status!=='inactive')).map(r=>String(r.payload.name||'')).filter(Boolean).sort((a,b)=>a.localeCompare(b));
 const branches=(await findAll('branches',r=>r.status==='active')).map(r=>String(r.payload.name||'')).filter(Boolean);
 const services=(await findAll('services',r=>r.status==='active')).map(r=>({name:String(r.payload.name||''),price:Number(r.payload.price)||0,category:String(r.payload.category||'')})).sort((x,y)=>x.name.localeCompare(y.name));
 const products=(await findAll('products',r=>r.status==='active')).map(r=>({name:String(r.payload.name||''),price:Number(r.payload.sellingPrice)||0,stock:Number(r.payload.quantity)||0})).sort((x,y)=>x.name.localeCompare(y.name));
 return {invoice:{id:inv.id,status:inv.status,...inv.payload,activity:undefined,payToken:undefined},activity:(Array.isArray(inv.payload.activity)?inv.payload.activity:[]).slice(0,40),hasPayLink:!!inv.payload.payToken,payments:pays.map(r=>({id:r.id,status:r.status,...r.payload,activity:undefined})),staff,branches,services,products,taxRates:TAX_RATES};
}
// Payment link: a private page for one invoice that the client can open. Made once per invoice and
// reused; "send" also logs the delivery on the chosen channel.
const PAYABLE=['finalized','partially_paid','overdue'];
export async function invoicePayLink(actor:Actor,id:string,channel?:string){
 const inv=await loadOne('invoices',id,actor);if(!inv)throw new HttpError(404,'Invoice not found');
 if(!PAYABLE.includes(inv.status))throw new HttpError(409,inv.status==='draft'?'Finalize the invoice before sharing a payment link.':'This invoice has nothing left to pay.');
 let token=String(inv.payload.payToken||'');const fresh=!/^[a-f0-9]{32}$/.test(token);if(fresh)token=randomBytes(16).toString('hex');
 const web=String(process.env.WEB_ORIGIN||'http://localhost:3001').split(',')[0].replace(/\/$/,'');const url=`${web}/pay/${token}`;
 let message='Payment link ready.';
 if(channel){if(!['Email','WhatsApp','SMS'].includes(channel))throw new HttpError(400,'Choose Email, WhatsApp or SMS');const c=await contactOf(inv.payload.customer,channel);
  if(!c.to)throw new HttpError(409,`${inv.payload.customer} has no ${channel==='Email'?'email address':'phone number'} on file.`);
  await logDelivery(actor,channel,c.to,`Pay invoice ${inv.payload.invoiceNo}: ${url}`);
  await patchRow(inv,{payToken:token,lastSentAt:nowIso()},actor,['Payment link sent',`${channel} to ${c.to}`]);message=`Payment link queued on ${channel} to ${c.to}. ${PROVIDER_NOTE}`;}
 else if(fresh)await patchRow(inv,{payToken:token},actor,['Payment link created','']);
 // the client's own number and address, for sharing the link from this computer
 const people=[];for(const key of ['customers','patients','leads']){const r=await find(key,x=>same(x.payload.name,inv.payload.customer));if(r)people.push(r.payload);}
 return {url,message,phone:normalizePhone(people.find(p=>p.phone)?.phone),email:String(people.find(p=>p.email)?.email||'')};
}
// what the client sees on the payment page — no login, only this invoice, only what they need
export async function publicInvoice(token:string){
 if(!/^[a-f0-9]{32}$/.test(token))throw new HttpError(404,'This payment link is not valid.');
 const inv=await find('invoices',r=>r.payload.payToken===token);if(!inv)throw new HttpError(404,'This payment link is not valid.');
 const gw=await find('integrations',r=>r.payload.category==='Payments'&&r.status==='configured');
 const p=inv.payload;
 return {invoiceNo:p.invoiceNo,customer:String(p.customer||'').split(/\s+/)[0],issueDate:p.issueDate||'',dueDate:p.dueDate||'',status:inv.status,
  lines:(p.lines||[]).map((l:any)=>({description:l.description,quantity:Number(l.quantity)||1,amount:Number(l.amount)||0})),subtotal:Number(p.subtotal)||0,discount:Number(p.discount)||0,tax:Number(p.tax)||0,total:Number(p.total)||0,paid:Number(p.paid)||0,balance:Number(p.balance)||0,
  gateway:gw?String(gw.payload.provider):''};
}
export async function addInvoicePayment(actor:Actor,id:string,body:any){
 const inv=await loadOne('invoices',id,actor);if(!inv)throw new HttpError(404,'Invoice not found');
 if(['cancelled','refunded'].includes(inv.status))throw new HttpError(409,`This invoice is ${inv.status} and cannot take payments.`);
 if(inv.status==='paid'||Number(inv.payload.balance)<=0.005)throw new HttpError(409,'This invoice is already fully paid.');
 const amount=money(Number(body?.amount));if(!(amount>0))throw new HttpError(400,'Enter the amount being paid.');
 const method=String(body?.method||'');if(!PAY_METHODS.includes(method))throw new HttpError(400,'Choose how the patient paid.');
 if(inv.status==='draft'){if(!(inv.payload.lines||[]).length)throw new HttpError(400,'Add at least one item before taking a payment.');await runAction('invoices',inv.id,'finalize',{},actor);}
 const fresh=await loadOne('invoices',id,actor);if(fresh&&amount>Number(fresh.payload.balance)+0.005)throw new HttpError(400,`Amount exceeds the outstanding balance (৳${fresh.payload.balance}).`);
 const p=await createRecord('payments',{invoiceNo:inv.payload.invoiceNo,customer:inv.payload.customer,amount,method,reference:String(body?.reference||'').trim(),takenBy:String(body?.takenBy||'').trim(),paidAt:dt(body?.paidAt)||undefined},actor,{system:true});
 return p;
}
export async function editInvoicePayment(actor:Actor,id:string,pid:string,body:any){
 const inv=await loadOne('invoices',id,actor);if(!inv)throw new HttpError(404,'Invoice not found');
 const pay=await loadOne('payments',pid,actor);if(!pay||!same(pay.payload.invoiceNo,inv.payload.invoiceNo)||!LIVE_PAY.includes(pay.status))throw new HttpError(404,'Payment not found on this invoice');
 const patch:Record<string,any>={};const said:string[]=[];
 if(body?.takenBy!==undefined&&String(body.takenBy).trim()!==String(pay.payload.takenBy||'')){patch.takenBy=String(body.takenBy).trim();said.push(`paid by ${patch.takenBy||'—'}`);}
 if(body?.method!==undefined&&body.method!==pay.payload.method){if(!PAY_METHODS.includes(body.method))throw new HttpError(400,'Unknown payment method');patch.method=body.method;said.push(`method ${pay.payload.method} → ${body.method}`);}
 if(body?.reference!==undefined&&String(body.reference).trim()!==String(pay.payload.reference||'')){patch.reference=String(body.reference).trim();said.push('reference');}
 if(body?.note!==undefined&&String(body.note).trim().slice(0,500)!==String(pay.payload.note||'')){patch.note=String(body.note).trim().slice(0,500);said.push('note');}
 if(body?.paidAt!==undefined&&body.paidAt&&body.paidAt!==pay.payload.paidAt){patch.paidAt=dt(body.paidAt);said.push(`date ${String(patch.paidAt).replace('T',' ').slice(0,16)}`);}
 if(!said.length)return pay;
 const method=patch.method??pay.payload.method;const ref=String(patch.reference??pay.payload.reference??'').trim();
 if(NEEDS_REF.includes(method)&&!ref)throw new HttpError(400,`Enter the ${String(method).replace('_',' ')} transaction ID or reference.`);
 const out=await patchRow(pay,patch,actor,['Payment corrected',said.join(', ')]);
 await patchRow(inv,{},actor,['Payment corrected',`${pay.payload.receiptNo}: ${said.join(', ')}`]);
 return out;
}
export async function voidInvoicePayment(actor:Actor,id:string,pid:string,reason:string){
 const inv=await loadOne('invoices',id,actor);if(!inv)throw new HttpError(404,'Invoice not found');
 const pay=await loadOne('payments',pid,actor);if(!pay||!same(pay.payload.invoiceNo,inv.payload.invoiceNo)||!LIVE_PAY.includes(pay.status))throw new HttpError(404,'Payment not found on this invoice');
 const why=String(reason||'').trim()||'Removed from the invoice';const amt=Number(pay.payload.amount)||0;const wasVerified=pay.status==='verified';
 await patchRow(pay,{voidReason:why,voidedBy:who(actor)},actor,['Voided',why],'voided');
 if(wasVerified){
  const p:any={...inv.payload,paid:money(Math.max(0,Number(inv.payload.paid)-amt))};await recalcInvoice(p);
  const status=p.paid<=0.005?'finalized':p.balance<=0.005?'paid':'partially_paid';
  await patchRow(inv,{paid:p.paid,balance:p.balance,total:p.total},actor,['Payment voided',`${pay.payload.receiptNo} ৳${amt}: ${why}`],status);
  const cust=await find('customers',r=>same(r.payload.name,inv.payload.customer));if(cust)await patchRow(cust,{lifetimeValue:Math.max(0,money(Number(cust.payload.lifetimeValue||0)-amt))},actor);
  if(status!=='paid'){const held=await findAll('customerpackages',r=>r.status==='active'&&same(r.payload.invoiceNo,inv.payload.invoiceNo)&&!Number(r.payload.redeemed));
   for(const h of held)await patchRow(h,{awaitingPayment:true},actor,['On hold','Invoice payment was voided'],'suspended');}
 }
 return {ok:true};
}
async function sellPackage(pkg:Row,customer:string,method:string|undefined,actor:Actor){
 const price=Number(pkg.payload.price)||0;
 const inv=await sys('invoices',{customer,branch:'',dueDate:today()},undefined,actor);
 const line:any={description:`${pkg.payload.name} (v${pkg.payload.version||1})`,itemType:'package',quantity:1,unitPrice:price,amount:price};if(Number(pkg.payload.taxRate)>0)line.taxRate=Number(pkg.payload.taxRate);
 inv.payload.lines=[line];await recalcInvoice(inv.payload);await patchRow(inv,{},actor,['Package sold',pkg.payload.name],'finalized');
 await syncJourney('invoices',inv,'draft',actor);
 const cp=await sys('customerpackages',{customer,package:pkg.payload.name,purchased:Number(pkg.payload.sessions)||0,redeemed:0,adjustments:0,expired:0,refunded:0,available:Number(pkg.payload.sessions)||0,purchaseDate:today(),
  expiryDate:clinicToday(Date.now()+(Number(pkg.payload.validityDays)||365)*864e5),invoiceNo:inv.payload.invoiceNo,awaitingPayment:true,terms:pkg.payload.publishedTerms||''},'suspended',actor);
 await ledger(cp,'purchase',Number(pkg.payload.sessions)||0,Number(pkg.payload.sessions)||0,inv.payload.invoiceNo,actor);
 let paid=false;
 if(method&&method!=='online_gateway'){await sys('payments',{invoiceNo:inv.payload.invoiceNo,customer,amount:inv.payload.total,method,reference:`PKG-${inv.payload.invoiceNo}`},undefined,actor);paid=true;}
 return {cp,inv,paid};
}
async function invoiceOf(no:string){const i=await find('invoices',r=>same(r.payload.invoiceNo,no));if(!i)throw new HttpError(404,`Invoice ${no} not found`);return i;}

const H:Record<string,(c:Ctx)=>Promise<Out>>={};
H['*.add_note']=async({input})=>({activity:['Note',input.note],message:'Note added'});
H['*.duplicate']=async({rec,actor})=>{
 const d=res(rec.module_key);const p:Record<string,any>={};
 for(const f of d.fields){if(f.readOnly||f.hidden||rec.payload[f.key]===undefined)continue;p[f.key]=rec.payload[f.key];}
 const tf=d.titleField;p[tf]=`${rec.payload[tf]} (Copy)`;if(rec.module_key==='campaigns'){p.spent=0;p.leads=0;p.qualifiedLeads=0;p.appointments=0;p.conversions=0;p.revenue=0;}
 const c=await createRecord(rec.module_key,p,actor,{system:true,status:d.statuses[0]});
 return {message:`Duplicated as "${p[tf]}" (${c.status})`,created:[link(c)]};
};
H['channels.sync']=async()=>({message:'Sync adapter is not configured, so no remote data was pulled and the last-sync time is unchanged.'});
H['channels.connect']=async({input})=>({patch:{accountId:input.accountId,lastSync:undefined},message:'Connection details saved. Live API verification needs Revere-owned provider credentials.'});
H['leads.change_stage']=async({rec,input,actor})=>{await emit('lead_stage_changed',{...rec,status:input.stage},actor);return {status:input.stage,activity:['Stage changed',`${rec.status.replace(/_/g,' ')} → ${String(input.stage).replace(/_/g,' ')}${input.note?' — '+input.note:''}`]};};
H['leads.assign']=async({rec,input,actor})=>{
 const typed=String(input.owner||'').trim();if(!typed)throw new HttpError(400,'Choose who takes this lead');
 const name=await leadOwner(typed,actor);const self=same(name,actor.name);
 if(same(rec.payload.owner,name))throw new HttpError(409,`This lead already belongs to ${name}.`);
 const handover=actor.role==='call_center_agent'&&!self;
 if(handover){const load=(await agentLoads()).find(a=>same(a.name,name));if(load?.paused)throw new HttpError(409,`${name} is not taking new leads right now.`);if(load?.full)throw new HttpError(409,`${name} already has the maximum number of open leads (${load.limit}).`);}
 const created:any[]=[];
 if(input.nextFollowUp){const t=await followTask(`Call ${rec.payload.name}`,rec.payload.name,name,input.nextFollowUp,actor,{relatedType:'Lead',priority:input.priority||rec.payload.priority||'medium'});if(t)created.push(link(t));}
 if(!self)await notify(actor,name,'New lead assigned',`${rec.payload.leadCode?rec.payload.leadCode+' · ':''}${rec.payload.name} — ${(Array.isArray(rec.payload.interestedService)?rec.payload.interestedService.join(', '):rec.payload.interestedService)||'service not set'}${input.priority==='high'?' · HIGH priority':''}`,'lead',input.priority==='high'?'high':'normal');
 const from=String(rec.payload.owner||'');
 return {patch:{...assignPatch(rec,name,actor,self?'self':handover?'handover':from?'reassign':'manual'),...(input.priority?{priority:input.priority}:{}),...(input.nextFollowUp?{nextFollowUp:input.nextFollowUp}:{})},status:rec.status==='new'?'assigned':undefined,created,
  activity:[self?'Taken':handover?'Handed over':from?'Reassigned':'Assigned',`${from?`${from} → `:''}${name}${input.priority?` · priority ${input.priority}`:''}${input.nextFollowUp?` · follow-up ${String(input.nextFollowUp).replace('T',' ')}`:''}`],message:self?'This lead is yours now.':`${handover?'Handed over to':'Assigned to'} ${name}. They have been notified.`};
};
H['leads.offer']=async({input})=>({patch:{offeredPackage:`${input.package}${input.price?` @ ৳${input.price}`:''}`},status:'offered',activity:['Treatment / package offered',`${input.package}${input.price?` — ৳${input.price}`:''}${input.note?' · '+input.note:''}`],message:'Offer recorded. The sale completes when the customer pays the invoice.'});
const ORDER=['new','assigned','contacted','interested','follow_up','appointment_booked','visited','consultation_completed','offered'];
const NOT_CONNECTED=['No answer','Busy','Switched off','Wrong number','Call back later','WhatsApp - No reply'];
H['leads.log_call']=async({rec,input,actor})=>{
 const connected=!NOT_CONNECTED.includes(input.outcome);
 const target=input.nextStage||(input.outcome==='Appointment booked'?'appointment_booked':input.outcome==='Connected - Interested'?'interested':'contacted');
 const cur=ORDER.indexOf(rec.status);const next=input.outcome==='Connected - Not interested'?'not_interested':ORDER.indexOf(target)>cur?target:(['new','assigned'].includes(rec.status)?'contacted':rec.status);
 const agent=rec.payload.owner||who(actor);const created:any[]=[];
 let followUp=input.nextFollowUp||'';
 if(!followUp&&NOT_CONNECTED.includes(input.outcome)&&input.outcome!=='Wrong number'){const d=new Date(Date.now()+864e5);d.setHours(10,0,0,0);followUp=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}T10:00`;}
 if(connected&&String(input.summary||'').trim().length<5)throw new HttpError(400,'Write what you talked about with the customer (a few words is enough)');
 const channel=input.channel==='WhatsApp'||String(input.outcome).startsWith('WhatsApp')?'WhatsApp':'Phone';const tags:string[]=Array.isArray(input.tags)?input.tags.map(String):String(input.tags||'').split(',').map((x:string)=>x.trim()).filter(Boolean);
 const summary=String(input.summary||'').trim()||`${channel==='WhatsApp'?'WhatsApp chat':'Phone call'} — ${input.outcome}${tags.length?'. '+tags.join(', '):''}${followUp?'. Call back '+String(followUp).replace('T',' '):''}.`;
 const log=await sys('calllogs',{lead:rec.payload.name,phone:rec.payload.phone||'',agent,channel,outcome:input.outcome,tags,summary,durationMin:Number(input.durationMin)||0,stageAfter:next,nextFollowUp:followUp||'',calledAt:nowIso(),leadId:rec.id},connected?'connected':'not_connected',actor);created.push(link(log));
 if(followUp){const t=await sys('tasks',{title:`Call back ${rec.payload.name}`,type:'Call',relatedType:'Lead',relatedTo:rec.payload.name,assignee:agent,dueDate:followUp,priority:'medium'},'pending',actor);created.push(link(t));}
 return {patch:{lastContactedAt:nowIso(),callCount:(Number(rec.payload.callCount)||0)+1,nextFollowUp:followUp||rec.payload.nextFollowUp},status:next!==rec.status?next:undefined,created,
  activity:[`Call — ${input.outcome}`,`${agent} · ${channel}${input.durationMin?` · ${input.durationMin} min`:''}: ${summary}${tags.length&&String(input.summary||'').trim()?` [${tags.join(', ')}]`:''}${followUp?` · next call ${String(followUp).replace('T',' ')}`:''}`],message:`Call logged${next!==rec.status?` · stage → ${next.replace(/_/g,' ')}`:''}`};
};
H['leads.distribute']=async({actor})=>{
 const un=(await findAll('leads',r=>!['archived','lost','converted'].includes(r.status)&&!String(r.payload.owner||'').trim())).sort((a,b)=>a.created_at.localeCompare(b.created_at));
 if(!un.length)return {message:'No unassigned leads — everything already has an owner.'};
 let n=0;for(const l of un){const to=await pickAgent(true);if(!to)break;await patchRow(l,assignPatch(l,to,actor,'distribution'),actor,['Assigned',`Distributed to ${to}`],l.status==='new'?'assigned':undefined);await notify(actor,to,'New lead assigned',`${l.payload.leadCode?l.payload.leadCode+' · ':''}${l.payload.name}`,'lead');n++;}
 if(!n)throw new HttpError(409,'No call-center agent can take leads right now (none active, all paused or at their limit).');
 return {message:`${n} lead(s) distributed.${un.length>n?` ${un.length-n} stay unassigned because every agent is paused or at their limit.`:''}`};
};
H['leads.schedule_followup']=async({rec,input,actor})=>{
 const t=await sys('tasks',{title:input.title,type:'Call',relatedType:'Lead',relatedTo:rec.payload.name,assignee:rec.payload.owner||who(actor),dueDate:input.dueDate,priority:input.priority||'medium'},'pending',actor);
 return {patch:{nextFollowUp:input.dueDate},created:[link(t)],activity:['Follow-up scheduled',`${input.title} — ${String(input.dueDate).replace('T',' ')}`],message:'Follow-up task created'};
};
H['leads.send_message']=async({rec,input,actor})=>{
 const to=input.channel==='Email'?rec.payload.email:rec.payload.phone;
 const out=await sendMessage(actor,{channel:input.channel,to,name:rec.payload.name,message:input.message,marketing:true,consent:!!rec.payload.consent});
 return {patch:{lastContactedAt:nowIso()},status:['new','assigned'].includes(rec.status)?'contacted':undefined,activity:['Message sent',`${input.channel}: ${input.message.slice(0,80)}`],message:out.delivered?`Message sent on ${input.channel}.`:`Message queued on ${input.channel}. ${PROVIDER_NOTE}`};
};
H['leads.convert']=async({rec,actor})=>{
 const p=rec.payload;const phone=normalizePhone(p.phone);
 let cust=rec.payload.customerId?await loadOne('customers',rec.payload.customerId,SYSTEM):await find('customers',r=>r.status!=='merged'&&(normalizePhone(r.payload.phone)===phone||(!!p.email&&normalizeEmail(r.payload.email)===normalizeEmail(p.email))));
 const names=[p.name,cust?.payload.name].filter(Boolean);
 const paid=await find('payments',r=>r.status==='verified'&&Number(r.payload.amount)>0&&names.some(n=>same(r.payload.customer,n)));
 if(!paid)throw new HttpError(409,'A sale is complete only after an invoice is paid. Create the invoice and collect the payment — the lead then converts automatically.');
 let created:any[]=[];
 if(!cust){cust=await sys('customers',{name:p.name,phone:p.phone,email:p.email||'',source:p.source||'Lead conversion',tags:[],vip:false,lifetimeValue:0,marketingConsent:!!p.consent,branchVisits:0,notes:`Converted from lead ${rec.id}`},'active',actor);created=[link(cust)];}
 await emit('lead_stage_changed',{...rec,status:'converted'},actor);
 return {patch:{customerId:cust.id},status:'converted',created,activity:['Converted',`Linked to customer ${cust.payload.name}`],message:`Converted. Customer "${cust.payload.name}" ${created.length?'created':'linked'}; lead history and source preserved.`};
};
// a confirmed online booking is a booked client, so they are on the Clients list: linked to the client with the same name and phone, or
// registered from the booking. A booking that cannot register a client (no phone) is still confirmed, and says so.
H['onlinebookings.confirm']=async({rec,actor})=>{
 const b=rec.payload;const p:Record<string,any>={customer:b.name,phone:b.phone,email:b.email||'',doctor:b.doctor||'',service:b.service||''};const ctx={warnings:[] as string[]};
 try{await ensurePatient(p,actor,ctx);}catch(e:any){ctx.warnings.push(`Not added to the client list: ${e.message||e}`);}
 return {patch:p.patientId?{patientId:p.patientId}:{},message:['Confirmed.',...ctx.warnings].join(' ')};
};
H['leads.mark_lost']=async({input})=>({patch:{lostReason:input.lostReason},status:'lost',activity:['Marked lost',`${input.lostReason}${input.note?': '+input.note:''}`]});
H['tasks.reschedule']=async({rec,input})=>({patch:{dueDate:input.dueDate},status:'pending',activity:['Rescheduled',`${String(rec.payload.dueDate).replace('T',' ')} → ${String(input.dueDate).replace('T',' ')} (${input.reason})`]});
const taskContact=(kind:'call'|'whatsapp'|'email')=>async({rec,input}:Ctx)=>{
 const name=rec.payload.relatedTo;const c=await contactOf(name,kind==='email'?'Email':'Phone');
 if(!c.to)throw new HttpError(404,`No ${kind==='email'?'email':'phone'} found for "${name}"`);
 const url=kind==='call'?`tel:${c.to}`:kind==='whatsapp'?`https://wa.me/${String(normalizePhone(c.to)).replace(/\D/g,'')}`:`mailto:${c.to}`;
 return {activity:[`${kind[0].toUpperCase()+kind.slice(1)} initiated`,input.note||c.to] as [string,string],data:{url,...view('Contact',[['Name',name],['Contact',c.to]])},message:`Opening ${kind}…`};
};
H['tasks.call']=taskContact('call');H['tasks.whatsapp']=taskContact('whatsapp');H['tasks.email']=taskContact('email');
H['tasks.complete']=async({rec,input,actor})=>{
 const created:any[]=[];
 if(input.nextAction){const t=await sys('tasks',{title:input.nextAction,type:rec.payload.type||'Call',relatedType:rec.payload.relatedType,relatedTo:rec.payload.relatedTo,assignee:rec.payload.assignee,dueDate:clinicNow(Date.now()+864e5),priority:rec.payload.priority||'medium'},'pending',actor);created.push(link(t));}
 return {patch:{outcome:input.outcome,nextAction:input.nextAction||'',completedAt:nowIso()},status:'completed',created,activity:['Completed',input.outcome]};
};
H['tasks.escalate']=async({rec,actor})=>{await notify(actor,'branch_manager','Task escalated',`${rec.payload.title} (${rec.payload.assignee||'unassigned'}) needs attention`,'follow-up','high');return {activity:['Escalated','Manager notified'],message:'Manager notified'};};
H['customers.make_patient']=async({rec,actor})=>{
 if(await find('patients',r=>r.payload.customerId===rec.id||(normalizePhone(r.payload.phone)===normalizePhone(rec.payload.phone)&&r.status!=='archived')))throw new HttpError(409,'This customer already has a patient record.');
 const p=await createRecord('patients',{name:rec.payload.name,phone:rec.payload.phone,email:rec.payload.email||''},actor);
 return {created:[link(p)],activity:['Registered as patient',String(p.payload.patientCode||'')],message:`Patient record ${p.payload.patientCode||''} created and linked. Fill in the medical details under Patients.`};
};
H['customers.add_tag']=async({rec,input})=>{
 const tags=[...new Set([...(rec.payload.tags||[]),input.tag])];
 const t=await find('tags',r=>same(r.payload.name,input.tag));if(!t)await sys('tags',{name:input.tag,color:'#B89A63',usage:1},'active');else await patchRow(t,{usage:(await findAll('customers',r=>(r.payload.tags||[]).map(lc).includes(lc(input.tag)))).length+1},SYSTEM);
 return {patch:{tags},activity:['Tag added',input.tag]};
};
H['customers.create_segment']=async({rec,input,actor})=>{const s=await sys('segments',{name:input.segmentName,type:'Static',rule:`id=${rec.id}`,members:1,refreshedAt:nowIso()},'active',actor);return {created:[link(s)],message:`Segment "${input.segmentName}" created`,activity:['Segment created',input.segmentName]};};
H['customers.send_message']=async({rec,input,actor})=>{
 const to=input.channel==='Email'?rec.payload.email:rec.payload.phone;
 const out=await sendMessage(actor,{channel:input.channel,to,name:rec.payload.name,message:input.message,marketing:true,consent:!!rec.payload.marketingConsent});
 return {activity:['Message sent',`${input.channel}: ${input.message.slice(0,80)}`],message:out.delivered?`Message sent on ${input.channel}.`:`Message queued on ${input.channel}. ${PROVIDER_NOTE}`};
};
H['customers.add_feedback']=async({rec,input,actor})=>{
 const r=Number(input.rating);if(r<1||r>5)throw new HttpError(400,'Rating must be between 1 and 5');
 const f=await sys('feedback',{customer:rec.payload.name,rating:r,comment:input.comment||'',branch:rec.branch_id||''},'new',actor);return {created:[link(f)],activity:['Feedback added',`${r}/5`]};
};
// VIP is automatic (vip.service); an admin can also add someone by hand, and take that back
const toggleVip=async({rec}:{rec:Row})=>{const on=!rec.payload.vipManual;return {patch:{vipManual:on,vip:on,vipReason:on?'Added by an admin':''},activity:['VIP',on?'Added by hand':'Manual VIP removed'] as [string,string],message:on?'Marked as VIP':'Manual VIP removed. They stay VIP only if they meet the limits.'};};
H['customers.toggle_vip']=toggleVip;H['patients.toggle_vip']=toggleVip;
H['customers.merge']=async({rec,input,actor})=>{
 const t=await find('customers',r=>r.id!==rec.id&&r.status!=='merged'&&(same(r.payload.name,input.targetCustomer)||r.id===input.targetCustomer||normalizePhone(r.payload.phone)===normalizePhone(input.targetCustomer)));
 if(!t)throw new HttpError(404,`Target customer "${input.targetCustomer}" not found`);
 await patchRow(t,{tags:[...new Set([...(t.payload.tags||[]),...(rec.payload.tags||[])])],lifetimeValue:money(Number(t.payload.lifetimeValue||0)+Number(rec.payload.lifetimeValue||0)),vip:!!(t.payload.vip||rec.payload.vip),branchVisits:Number(t.payload.branchVisits||0)+Number(rec.payload.branchVisits||0)},actor,['Merged in',`${rec.payload.name} merged into this profile`]);
 for(const key of ['invoices','appointments','feedback','customerpackages','memberships'])for(const r of await findAll(key,x=>same(x.payload.customer,rec.payload.name)))await patchRow(r,{customer:t.payload.name},actor);
 return {patch:{mergedInto:t.payload.name},status:'merged',activity:['Merged',`Into ${t.payload.name}`],message:`Merged into "${t.payload.name}". Related records were re-pointed.`};
};
H['customers.opt_out']=async({rec,actor})=>{
 for(const c of [rec.payload.phone,rec.payload.email].filter(Boolean))if(!(await isSuppressed(c,'All')))await sys('suppression',{contact:c,channel:'All',reason:'Customer opted out',addedBy:who(actor)},'suppressed',actor);
 return {patch:{marketingConsent:false},activity:['Opted out','Excluded from marketing'],message:'Customer opted out of marketing'};
};
H['customers.opt_in']=async({rec})=>{
 for(const s of await findAll('suppression',r=>r.status==='suppressed'&&[rec.payload.phone,rec.payload.email].some(c=>c&&(same(r.payload.contact,c)||normalizePhone(r.payload.contact)===normalizePhone(c)))))await patchRow(s,{},SYSTEM,['Removed','Customer opted in'],'removed');
 return {patch:{marketingConsent:true},activity:['Opted in','Consent recorded'],message:'Customer opted in to marketing'};
};
H['segments.refresh']=async({rec})=>{const n=(await findAll('customers',c=>c.status==='active'&&segmentMatch(rec.payload.rule,c))).length;return {patch:{members:n,refreshedAt:nowIso()},message:`${n} member(s) match this segment`};};
H['tags.recount']=async({rec})=>{const n=(await findAll('customers',c=>(c.payload.tags||[]).map(lc).includes(lc(rec.payload.name)))).length;return {patch:{usage:n},message:`${n} customer(s) use this tag`};};
H['feedback.resolve']=async({input})=>({activity:['Resolved',input.note||'']});
async function addMessage(rec:Row,text:string,actor:Actor,status='queued',extra:any={}){
 const c=await contactOf(rec.payload.linkedCustomer||rec.payload.customer,rec.payload.channel);const to=c.to||rec.payload.customer;
 if(await isSuppressed(to,rec.payload.channel))throw new HttpError(409,'This contact is on the suppression list. Message blocked.');
 const msg={dir:'out',text,at:new Date().toISOString(),by:who(actor),status,...extra};
 if(status==='queued')await logDelivery(actor,rec.payload.channel,to,text.slice(0,60));
 return {patch:{messages:[msg,...(rec.payload.messages||[])],lastMessage:text},msg};
};
async function socialReply(rec:Row,text:string,actor:Actor,template?:{name:string;language?:string}):Promise<Out>{
 const r=await sendSocial(rec,text,template?{template}:{});
 const msg:any={dir:'out',text,at:new Date().toISOString(),by:who(actor),status:r.status==='failed'?'failed':r.status==='queued'?'queued':'sent',...(r.providerId?{id:r.providerId}:{}),...(r.error?{error:r.error}:{})};
 const patch={messages:[msg,...(rec.payload.messages||[])],lastMessage:text};
 if(r.status==='failed'){await patchRow(rec,patch,actor,['Reply failed',r.error||'']);throw new HttpError(502,`Reply could not be sent: ${r.error}`);}
 if(r.status==='queued')await logDelivery(actor,rec.payload.channel,rec.payload.customer,text.slice(0,60),r.error);
 return {patch,status:'replied',activity:[r.status==='queued'?'Reply queued':'Reply sent',text.slice(0,80)],
  message:r.status==='sent'?`Reply sent via ${rec.payload.channel}.`:r.status==='sent_simulated'?'Reply recorded. This is a test conversation, so nothing was sent to Meta.':(r.error||'Reply queued.')};
}
H['conversations.reply']=async({rec,input,actor})=>{
 if(SOCIAL_CHANNELS.includes(rec.payload.channel))return socialReply(rec,input.message,actor);
 const m=await addMessage(rec,input.message,actor);return {patch:m.patch,status:'replied',activity:['Reply queued',input.message.slice(0,80)],message:`Reply queued. ${PROVIDER_NOTE}`};
};
H['conversations.use_template']=async({rec,input,actor})=>{
 const t=await find('templates',r=>r.status==='active'&&same(r.payload.name,input.template)&&(!r.payload.channel||r.payload.channel===rec.payload.channel));
 if(!t)throw new HttpError(404,`No active ${rec.payload.channel} template named "${input.template}"`);
 const body=String(t.payload.body).replace(/\{\{\s*name\s*\}\}/gi,rec.payload.customer).replace(/\{\{\s*clinic\s*\}\}/gi,'Revere');
 if(SOCIAL_CHANNELS.includes(rec.payload.channel)){
  const closed=rec.payload.windowExpiresAt&&Date.now()>Date.parse(rec.payload.windowExpiresAt);
  return socialReply(rec,body,actor,closed&&rec.payload.channel==='WhatsApp'?{name:String(t.payload.name).toLowerCase().replace(/[^a-z0-9]+/g,'_'),language:t.payload.language==='Bangla'?'bn':'en'}:undefined);
 }
 const m=await addMessage(rec,body,actor);return {patch:m.patch,status:'replied',activity:['Template sent',t.payload.name],message:`Template "${t.payload.name}" queued. ${PROVIDER_NOTE}`};
};
H['conversations.schedule']=async({rec,input,actor})=>{const m=await addMessage(rec,input.message,actor,'scheduled',{sendAt:input.sendAt});return {patch:m.patch,activity:['Message scheduled',String(input.sendAt).replace('T',' ')],message:'Message scheduled'};};
H['conversations.link_customer']=async({input})=>{
 const c=await find('customers',r=>r.status!=='merged'&&(same(r.payload.name,input.customerName)||normalizePhone(r.payload.phone)===normalizePhone(input.customerName)));
 if(!c)throw new HttpError(404,`Customer "${input.customerName}" not found`);
 return {patch:{linkedCustomer:c.payload.name,consent:!!c.payload.marketingConsent},activity:['Linked to customer',c.payload.name],message:`Linked to ${c.payload.name}`};
};
const SOURCE_OF:Record<string,string>={Messenger:'Messenger',Instagram:'Instagram',WhatsApp:'WhatsApp',Facebook:'Facebook'};
async function leadFor(rec:Row,actor:Actor){
 if(rec.payload.leadId){const l=await loadOne('leads',rec.payload.leadId,SYSTEM);if(l)return {lead:l,created:false};}
 const c=await contactOf(rec.payload.customer,rec.payload.channel);
 const phone=rec.payload.channel==='WhatsApp'&&rec.payload.platformUserId?'+'+String(rec.payload.platformUserId).replace(/\D/g,''):(c.rec?.payload.phone||'');
 const r=await captureLead({source:SOURCE_OF[rec.payload.channel]||'Manual',name:rec.payload.customer,phone,email:c.rec?.payload.email||'',platformUserId:rec.payload.platformUserId||'',note:`Created from conversation ${rec.id}`});
 void actor;return {lead:r.lead,created:!r.duplicate};
}
H['conversations.create_lead']=async({rec,actor})=>{
 if(rec.payload.leadId&&await loadOne('leads',rec.payload.leadId,SYSTEM))throw new HttpError(409,'A lead already exists for this conversation (shown under Leads).');
 const {lead,created}=await leadFor(rec,actor);
 return {patch:{leadId:lead.id},created:created?[link(lead)]:[],activity:['Lead created',rec.payload.customer],message:created?'Lead created from inquiry':'Linked to the existing lead with the same contact'};
};
H['conversations.convert_customer']=async({rec,actor})=>{
 const {lead}=await leadFor(rec,actor);
 let custId=lead.payload.customerId||rec.payload.customerId;let created:{resource:string;id:string}[]=[];
 if(!custId){
  if(['lost','archived'].includes(lead.status))throw new HttpError(409,`The linked lead is ${lead.status}; reopen it before converting.`);
  const out:any=await runAction('leads',lead.id,'convert',{},actor);custId=(await loadOne('leads',lead.id,SYSTEM))?.payload.customerId;created=out.created||[];
 }
 const cust=custId?await loadOne('customers',custId,SYSTEM):null;
 return {patch:{leadId:lead.id,customerId:custId||'',linkedCustomer:cust?.payload.name||rec.payload.customer},created,activity:['Converted to customer',cust?.payload.name||''],message:`Customer "${cust?.payload.name||rec.payload.customer}" ${created.length?'created':'linked'} from this conversation.`};
};
H['conversations.add_tag']=async({rec,input})=>({patch:{tags:[...new Set([...(rec.payload.tags||[]),input.tag])]},activity:['Tag added',input.tag]});
H['conversations.create_followup']=async({rec,input,actor})=>{
 const t=await sys('tasks',{title:input.title,type:rec.payload.channel==='Email'?'Email':rec.payload.channel==='WhatsApp'?'WhatsApp':'Call',relatedType:rec.payload.leadId?'Lead':'Customer',relatedTo:rec.payload.customer,assignee:rec.payload.assignedTo||who(actor),dueDate:input.dueDate,priority:input.priority||'medium'},'pending',actor);
 return {created:[link(t)],activity:['Follow-up scheduled',`${input.title} — ${String(input.dueDate).replace('T',' ')}`],message:'Follow-up task created'};
};
H['conversations.update_contact']=async({rec,input,actor})=>{
 const patch:any={};const lp:any={};
 if(input.name){patch.customer=input.name;lp.name=input.name;}
 if(input.phone){lp.phone=normalizePhone(input.phone);}
 if(input.email){lp.email=normalizeEmail(input.email);}
 if(!Object.keys(lp).length)throw new HttpError(400,'Enter a name, phone or email');
 const lead=rec.payload.leadId?await loadOne('leads',rec.payload.leadId,SYSTEM):null;
 if(lead)await patchRow(lead,lp,actor,['Contact updated','From inbox conversation']);
 const cust=lp.phone?await find('customers',r=>r.status!=='merged'&&normalizePhone(r.payload.phone)===lp.phone):null;
 if(cust){patch.customerId=cust.id;patch.linkedCustomer=cust.payload.name;}
 return {patch,activity:['Contact details saved',[lp.phone,lp.email].filter(Boolean).join(' · ')],message:cust?`Saved and linked to existing customer "${cust.payload.name}".`:'Contact details saved on the conversation and its lead.'};
};
H['conversations.opt_out']=async({rec,actor})=>{
 const c=await contactOf(rec.payload.linkedCustomer||rec.payload.customer,rec.payload.channel);const to=c.to||rec.payload.customer;
 if(!(await isSuppressed(to,'All')))await sys('suppression',{contact:to,channel:rec.payload.channel,reason:'Opted out via conversation',addedBy:who(actor)},'suppressed',actor);
 if(c.rec?.module_key==='customers')await patchRow(c.rec,{marketingConsent:false},actor,['Opted out','From conversation']);
 return {patch:{consent:false},activity:['Opted out','Marketing suppressed'],message:'Contact suppressed from future marketing'};
};
H['templates.preview']=async({rec})=>({data:view(`Preview — ${rec.payload.name}`,[['Channel',rec.payload.channel],['Subject',rec.payload.subject||'—'],['Message',String(rec.payload.body).replace(/\{\{\s*name\s*\}\}/gi,'Rahim').replace(/\{\{\s*clinic\s*\}\}/gi,'Revere')],['Provider approval',rec.payload.providerApproval||'—']])});
H['templates.activate']=async({rec})=>{
 if(rec.payload.channel==='WhatsApp'&&!['Approved','Not required'].includes(rec.payload.providerApproval))throw new HttpError(409,'WhatsApp templates need provider approval before activation. Set Provider Approval to Approved once Meta approves it.');
 return {status:'active'};
};
H['bulkmessages.send_now']=async({rec,actor})=>{
 const seg=rec.payload.segment?await find('segments',s=>same(s.payload.name,rec.payload.segment)):null;
 const channel=rec.payload.channel||'WhatsApp';let sent=0,skipped=0;
 for(const c of await findAll('customers',x=>x.status==='active'&&(!seg||segmentMatch(seg.payload.rule,x)))){
  const to=channel==='Email'?c.payload.email:c.payload.phone;
  if(!to||!c.payload.marketingConsent||await isSuppressed(to,channel)){skipped++;continue;}
  sent++;if(sent<=200)await logDelivery(actor,channel,to,rec.payload.name);
 }
 return {patch:{audience:sent+skipped,sent,skipped},status:'sent',activity:['Sent',`${sent} queued, ${skipped} skipped (no consent / opted out / no contact)`],message:`${sent} queued, ${skipped} skipped. ${PROVIDER_NOTE}`};
};
H['automations.add_trigger']=async({input})=>({patch:{trigger:input.trigger},activity:['Trigger set',input.trigger]});
H['automations.add_condition']=async({rec,input})=>({patch:{conditions:[...(rec.payload.conditions||[]),`${input.field} ${input.operator} ${input.value}`]},activity:['Condition added',`${input.field} ${input.operator} ${input.value}`]});
H['automations.add_action']=async({input})=>({patch:{actionType:input.actionType,actionTarget:input.actionTarget},activity:['Action set',`${input.actionType}: ${input.actionTarget}`]});
H['automations.activate']=async({rec})=>{
 if(!rec.payload.trigger||!rec.payload.actionType)throw new HttpError(400,'Add a trigger and an action before activating');
 return {status:'active',patch:{version:Number(rec.payload.version||0)+1},activity:['Activated',`Version ${Number(rec.payload.version||0)+1}`]};
};
H['automations.test']=async({rec,actor})=>{
 const t=rec.payload.trigger;const map:Record<string,[string,(r:Row)=>boolean]>={lead_created:['leads',r=>r.status==='new'],lead_stage_changed:['leads',()=>true],appointment_created:['appointments',r=>r.status==='pending'],appointment_confirmed:['appointments',r=>r.status==='confirmed'],appointment_completed:['appointments',r=>r.status==='completed'],payment_received:['payments',r=>r.status==='verified'],invoice_overdue:['invoices',r=>r.status==='overdue'],low_stock:['products',r=>Number(r.payload.quantity)<=Number(r.payload.reorderLevel)],package_expiring:['customerpackages',r=>r.status==='active']};
 if(!map[t])throw new HttpError(400,'Set a trigger first');
 const rows=(await findAll(map[t][0],map[t][1])).filter(r=>{const f:any={...r.payload,status:r.status};return (rec.payload.conditions||[]).every((c:string)=>{const m=c.match(/^(\S+)\s+(=|!=|contains)\s+(.*)$/);if(!m)return true;const v=lc(f[m[1]]);return m[2]==='='?v===lc(m[3]):m[2]==='!='?v!==lc(m[3]):v.includes(lc(m[3]));});});
 await sys('automationruns',{rule:rec.payload.name,event:t,recordRef:'test',outcome:'test',detail:`Dry run: ${rows.length} record(s) would match. No external messages sent.`,ranAt:nowIso()},'test',actor);
 return {data:view(`Test — ${rec.payload.name}`,[['Trigger',t],['Matching records',rows.length],['Sample',rows.slice(0,3).map(r=>r.payload.name||r.payload.customer||r.payload.invoiceNo||r.id).join(', ')||'—'],['Action',`${rec.payload.actionType||'—'} ${rec.payload.actionTarget||''}`],['External send','Disabled in test mode']]),message:'Dry run complete'};
};
H['appointments.confirm']=async({rec,actor})=>{
 await emit('appointment_confirmed',{...rec,status:'confirmed'},actor);
 await notify(actor,rec.payload.doctor||'receptionist','Appointment confirmed',`${rec.payload.customer} – ${String(rec.payload.dateTime).replace('T',' ')}`,'appointment');
 await logDelivery(actor,'WhatsApp',rec.payload.customer,`Appointment confirmation ${String(rec.payload.dateTime).replace('T',' ')}`);
 return {status:'confirmed',activity:['Confirmed','Confirmation queued'],message:`Confirmed. ${PROVIDER_NOTE}`};
};
H['reportvisits.confirm']=async({rec,actor})=>{
 if(actor.role==='doctor'&&String(rec.payload.doctor||'').trim().toLowerCase()!==String(actor.name||'').trim().toLowerCase())throw new HttpError(403,'This patient is waiting for another doctor.');
 return {status:'reviewed',patch:{reviewedAt:nowIso(),reviewedBy:String(actor.name||actor.email||'')},activity:['Report reviewed',String(actor.name||actor.email||'')],message:`${rec.payload.patient} is off the waiting list.`};
};
H['appointments.send_sms']=async({rec,actor})=>{
 const p=rec.payload;const when=String(p.dateTime||'').replace('T',' ').slice(0,16);
 const text=`Dear ${p.customer}, your appointment at Revere Clinic is ${rec.status==='confirmed'?'confirmed':'booked'} for ${when}${p.doctor?` with ${p.doctor}`:''}${p.service?` (${p.service})`:''}.${p.patientId?` Patient ID: ${p.patientId}.`:''} Please arrive 10 minutes early.`;
 const out=await sendMessage(actor,{channel:'SMS',to:String(p.phone||''),name:String(p.customer||''),message:text,subject:'Appointment confirmation'});
 return {patch:{smsSentAt:nowIso()},activity:[out.delivered?'SMS sent':'SMS queued',`${p.phone}: ${text.slice(0,80)}`],message:smsNote(out,String(p.phone||''))};
};
// the bell on Appointments → Report: a reminder with the day, time, doctor and service, to the number on the appointment
H['appointments.checkout']=async({rec,actor})=>{
 const customer=String(rec.payload.customer||rec.payload.patient||'').trim();if(!customer)throw new HttpError(400,'This appointment has no patient name.');
 const open=await find('invoices',r=>String(r.payload.appointment||'')===rec.id&&!['cancelled','refunded'].includes(r.status));
 if(open)return {message:`Invoice ${open.payload.invoiceNo} is already open for this appointment.`,created:[link(open)]};
 const svc=rec.payload.service?await find('services',r=>same(r.payload.name,rec.payload.service)):null;
 const pt=await find('patients',r=>same(r.payload.name,customer));
 const inv=await sys('invoices',{customer,patient:customer,patientCode:pt?.payload.patientCode||'',branch:rec.payload.branch||'',issueDate:today(),dueDate:today(),appointment:rec.id,salesperson:who(actor)},undefined,actor);
 if(rec.payload.service){const price=Number(svc?.payload.price)||0;inv.payload.lines=[{description:String(rec.payload.service),itemType:'service',quantity:1,unitPrice:price,amount:price,category:svc?.payload.category||'',doctor:rec.payload.doctor||''}];await recalcInvoice(inv.payload);await patchRow(inv,{},actor,['Checkout',`From appointment ${String(rec.payload.dateTime||'').replace('T',' ')}`]);}
 await syncJourney('invoices',inv,'draft',actor);
 return {message:`Invoice ${inv.payload.invoiceNo} created for ${customer}. Add items, then finalize and collect payment.`,created:[link(inv)],activity:['Checkout',String(inv.payload.invoiceNo||'')]};
};
H['appointments.send_reminder']=async({rec,actor})=>{
 const p=rec.payload;const phone=String(p.phone||'').trim();if(!phone)throw new HttpError(400,'This appointment has no phone number. Add one with Edit first.');
 const at=new Date(String(p.dateTime||''));const okDate=!isNaN(+at);
 const day=okDate?at.toLocaleDateString('en-GB',{weekday:'short',day:'2-digit',month:'short',year:'numeric'}):String(p.dateTime||'').slice(0,10);
 const time=okDate?at.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'}):String(p.dateTime||'').slice(11,16);
 const clinic=String((await getOrg()).org_name||'the clinic');
 const text=`Reminder: Dear ${p.customer}, you have an appointment at ${clinic} on ${day} at ${time}${p.doctor?` with ${p.doctor}`:''}${p.service?` for ${p.service}`:''}. Please arrive 10 minutes early.`;
 const out=await sendMessage(actor,{channel:'SMS',to:phone,name:String(p.customer||''),message:text,subject:'Appointment reminder'});
 return {patch:{reminderSentAt:nowIso()},activity:[out.delivered?'Reminder SMS sent':'Reminder SMS queued',`${phone}: ${text.slice(0,90)}`],message:out.delivered?`Reminder SMS sent to ${phone}.`:`Reminder SMS queued to ${phone}. ${PROVIDER_NOTE}`};
};
H['appointments.reschedule']=async({rec,input,actor})=>{
 const p:any={...rec.payload,dateTime:input.dateTime};const ctx={warnings:[] as string[]};
 const {beforeSave}=await import('./hooks.service');await beforeSave(res('appointments'),p,rec,actor,ctx,rec.status);
 const hist=[{from:rec.payload.dateTime,to:input.dateTime,reason:input.reason,by:who(actor),at:new Date().toISOString()},...(rec.payload.rescheduleHistory||[])];
 return {patch:{dateTime:input.dateTime,duration:p.duration,rescheduleHistory:hist},status:'rescheduled',activity:['Rescheduled',`${String(rec.payload.dateTime).replace('T',' ')} → ${String(input.dateTime).replace('T',' ')} (${input.reason})`],message:'Rescheduled. The original booking is kept in history.'};
};
H['appointments.cancel']=async({input,actor,rec})=>{await notify(actor,rec.payload.doctor||'receptionist','Appointment cancelled',`${rec.payload.customer}: ${input.reason}`,'appointment');return {patch:{cancelReason:input.reason},status:'cancelled',activity:['Cancelled',input.reason],message:'Cancelled and slot released'};};
// a cancelled or missed booking comes back only while the doctor is still free at that time
async function stillFree(rec:Row){
 const start=Date.parse(String(rec.payload.dateTime||''));const dur=Number(rec.payload.duration)||30;
 if(Number.isFinite(start)){const clash=await find('appointments',r=>r.id!==rec.id&&ACTIVE_APPT.includes(r.status)&&same(r.payload.doctor,rec.payload.doctor)&&(()=>{const s2=Date.parse(String(r.payload.dateTime||''));const e2=s2+(Number(r.payload.duration)||30)*60000;return Number.isFinite(s2)&&s2<start+dur*60000&&e2>start;})());
  if(clash)throw new HttpError(409,`${rec.payload.doctor} already has ${clash.payload.customer} at ${String(clash.payload.dateTime).replace('T',' ')}. Reschedule this booking instead.`);}
}
H['appointments.reinstate']=async({rec})=>{
 await stillFree(rec);
 const was=rec.status;return {patch:{cancelReason:''},status:'confirmed',activity:['Reinstated',was==='no_show'?'Was a no-show':`Was cancelled${rec.payload.cancelReason?': '+rec.payload.cancelReason:''}`],message:'Appointment reinstated'};};
// a note on the booking itself, stamped with who wrote it and when
H['appointments.add_note']=async({rec,input,actor})=>{const note=String(input.note||'').trim();if(!note)throw new HttpError(400,'Write the note first.');
 return {patch:{notes:`${rec.payload.notes?rec.payload.notes+'\n':''}[${clinicNow().replace('T',' ')} · ${actor.name||who(actor)}] ${note}`},activity:['Note added',note.slice(0,80)],message:'Note added'};};
// Team → Timesheets: mark a day present, absent, late or on leave
H['attendance.set_status']=async({rec,input})=>{const st=String(input.status||'');if(!['present','absent','late','leave'].includes(st))throw new HttpError(400,'Choose present, absent, late or leave.');return {status:st,activity:['Status set',`${rec.status} → ${st}`],message:`Marked ${st}`};};
H['appointments.check_in']=async()=>({patch:{checkedInAt:nowIso()},status:'checked_in',activity:['Checked in',nowIso().replace('T',' ')]});
H['appointments.start_consultation']=async({rec,actor})=>{
 let enc=await find('encounters',r=>r.payload.appointment===rec.id);const created:any[]=[];
 if(!enc){enc=await sys('encounters',{patient:rec.payload.patient||rec.payload.customer,doctor:rec.payload.doctor||who(actor),appointment:rec.id,visitDate:nowIso()},'draft',actor);created.push(link(enc));}
 return {status:'in_progress',created,activity:['Consultation started','Encounter opened'],message:'Consultation started — draft encounter opened in EMR'};
};
H['appointments.complete']=async({rec,actor})=>{
 const who=await personOf(rec.payload.patient||rec.payload.customer);
 const t=await sys('tasks',{title:`Post-treatment follow-up: ${rec.payload.customer}`,type:'Call',relatedType:'Appointment',relatedTo:rec.payload.customer,assignee:who.owner||rec.payload.doctor||'',dueDate:clinicNow(Date.now()+3*864e5),priority:'medium'},'pending',actor);
 await emit('appointment_completed',{...rec,status:'completed'},actor);
 let hint='';
 for(const p of await findAll('customerpackages',r=>same(r.payload.customer,rec.payload.customer)&&r.status==='active'&&avail(r.payload)>0)){
  const d=await find('packages',x=>same(x.payload.name,p.payload.package));
  if((d?.payload.services||[]).map(lc).includes(lc(rec.payload.service))){hint=` Customer has package "${p.payload.package}" (${avail(p.payload)} left) — use “Complete Session (Package)” to deduct a session.`;break;}
 }
 return {status:'completed',created:[link(t)],activity:['Completed','Follow-up scheduled in 3 days'],message:`Completed — follow-up task scheduled. No package session was deducted yet.${hint}`};
};
H['schedules.copy']=async({rec,input,actor})=>{const p:any={...rec.payload};delete p.activity;delete p.status;p.doctor=input.toDoctor;const c=await createRecord('schedules',p,actor,{system:true,status:'active'});return {created:[link(c)],message:`Schedule copied to ${input.toDoctor}`,activity:['Copied',input.toDoctor]};};
const filePayload=(patient:string,input:any,kind:string,category:string,extra:any={})=>({patient,fileName:input.fileName,kind,category,...fileMeta(input.file),...extra});
H['patients.assign_doctor']=async({rec,input,actor})=>{
 const dr=await find('staff',r=>r.payload.role==='doctor'&&same(r.payload.name,input.doctor));
 if(!dr)throw new HttpError(400,'Choose a doctor from the list.');
 if(dr.status!=='active')throw new HttpError(409,`${dr.payload.name} is ${String(dr.status).replace(/_/g,' ')} and cannot take patients right now.`);
 const doctor=String(dr.payload.name);const created:any[]=[];let booked='';
 if(input.appointmentDate){
  const svc=String(input.service||(Array.isArray(rec.payload.interestedService)?rec.payload.interestedService[0]:rec.payload.interestedService)||'').trim();
  if(!svc)throw new HttpError(400,'Choose the service for the appointment.');
  const a=await createRecord('appointments',{customer:rec.payload.name,patient:rec.payload.name,patientId:rec.payload.patientCode||'',phone:rec.payload.phone||'',age:ageOf(rec.payload.dateOfBirth),email:rec.payload.email||'',doctor,service:svc,dateTime:input.appointmentDate,source:Date.parse(input.appointmentDate)<=Date.now()+36e5?'Walk-in':'CRM',notes:`Booked by reception with doctor assignment (${rec.payload.patientCode||''})`},actor,{system:true,status:'confirmed',skipRequired:true});
  created.push(link(a));booked=` and booked for ${String(a.payload.dateTime).replace('T',' ')}`;
 }else await notify(actor,doctor,'New patient assigned',`${rec.payload.name}${rec.payload.patientCode?` (${rec.payload.patientCode})`:''}`,'appointment');
 return {patch:{assignedDoctor:doctor},created,activity:['Doctor assigned',`${doctor}${booked}`],message:`${rec.payload.name} is now under ${doctor}${booked}. They appear in the doctor's portal.`};
};
H['staff.create_login']=async({rec,input,actor})=>{
 if(rec.payload.role!=='doctor'&&!rec.payload.accessRole)throw new HttpError(400,'Set this person\'s role first');
 const role=rec.payload.accessRole||rec.payload.role;
 const r:any=await H['users.invite']({rec,input:{name:rec.payload.name,email:input.email,password:input.password,role,branch:rec.payload.branch||''},actor} as any);
 return {...r,patch:{email:normalizeEmail(input.email),accessRole:role},activity:['Login created',normalizeEmail(input.email)],message:'Login created. Share the email and password with the doctor; they choose their own password at first sign-in.'};
};
H['patients.upload_photo']=async({rec,input,actor})=>{
 const ok=await find('consents',r=>r.status==='granted'&&same(r.payload.patient,rec.payload.name)&&r.payload.type==='photo');
 if(!ok)throw new HttpError(409,'Photo capture/use requires a recorded photo consent. Capture a signature with type "photo" first.');
 const f=await sys('patientfiles',filePayload(rec.payload.name,input,'photo',input.category,{treatment:input.treatment||''}),'active',actor);
 return {created:[link(f)],activity:['Photo uploaded',`${input.category}: ${input.fileName}`],message:'Photo stored with consent context'};
};
H['patients.upload_document']=async({rec,input,actor})=>{const f=await sys('patientfiles',filePayload(rec.payload.name,input,'document',input.category),'active',actor);return {created:[link(f)],activity:['Document uploaded',input.fileName],message:'Document stored'};};
H['patients.capture_signature']=async({rec,input,actor})=>{
 const c=await sys('consents',{patient:rec.payload.name,type:input.type,details:`${input.type} consent captured`,signedBy:input.signerName,signedAt:nowIso()},'granted',actor);
 return {created:[link(c)],activity:['Consent signed',`${input.type} by ${input.signerName}`],message:'Signature and consent context recorded'};
};
H['consents.sign']=async({input})=>({patch:{signedBy:input.signerName,signedAt:nowIso()},status:'granted',activity:['Signed',input.signerName]});
H['encounters.add_diagnosis']=async({rec,input})=>({patch:{diagnosis:[rec.payload.diagnosis,input.diagnosis].filter(Boolean).join('; ')},activity:['Diagnosis added',input.diagnosis]});
H['encounters.add_note']=async({rec,input,actor})=>({patch:{notes:`${rec.payload.notes?rec.payload.notes+'\n':''}[${nowIso().replace('T',' ')} ${who(actor)}] ${input.note}`},activity:['Note added',input.note.slice(0,80)]});
H['encounters.add_prescription']=async({rec,input,actor})=>{const p=await sys('prescriptions',{patient:rec.payload.patient,doctor:rec.payload.doctor,medicine:input.medicine,dose:input.dose||'',frequency:input.frequency||'',duration:input.duration||'',instructions:input.instructions||'',encounter:rec.id},'active',actor);return {created:[link(p)],activity:['Prescription added',input.medicine]};};
H['encounters.add_treatment_plan']=async({rec,input,actor})=>{const p=await sys('treatmentplans',{patient:rec.payload.patient,procedure:input.procedure,doctor:rec.payload.doctor,diagnosis:rec.payload.diagnosis||'',description:input.description||'',sessions:input.sessions,frequency:input.frequency||'',completedSessions:0,instructions:input.instructions||'',followUpDate:input.followUpDate||'',notes:input.notes||'',encounter:rec.id},'planned',actor);return {patch:{treatmentPlan:[rec.payload.treatmentPlan,`${input.procedure} ×${input.sessions}`].filter(Boolean).join('; ')},created:[link(p)],activity:['Treatment plan added',input.procedure]};};
H['encounters.upload_attachment']=async({rec,input,actor})=>{const f=await sys('patientfiles',filePayload(rec.payload.patient,input,'document','Clinical',{treatment:rec.id}),'active',actor);return {created:[link(f)],activity:['Attachment added',input.fileName]};};
H['encounters.finalize']=async({rec,actor})=>{
 const miss=['symptoms','diagnosis'].filter(k=>!String(rec.payload[k]||'').trim());if(miss.length)throw new HttpError(400,`Required before finalizing: ${miss.join(', ')}`);
 return {patch:{finalizedBy:who(actor),finalizedAt:nowIso()},status:'finalized',activity:['Finalized & signed',who(actor)],message:'Record finalized. Further changes require a dated amendment.'};
};
H['encounters.amend']=async({rec,input,actor})=>({patch:{amendments:[{at:nowIso(),by:who(actor),reason:input.reason,text:input.amendment},...(rec.payload.amendments||[])]},status:'amended',activity:['Amended',input.reason]});
H['treatmentplans.record_session']=async({rec,input,actor})=>{
 const done=Number(rec.payload.completedSessions||0),total=Number(rec.payload.sessions||0);if(total&&done>=total)throw new HttpError(409,'All planned sessions are already recorded');
 const s=await sys('treatmentsessions',{patient:rec.payload.patient,procedure:rec.payload.procedure,therapist:input.therapist||who(actor),sessionDate:nowIso(),notes:input.notes||''},'completed',actor);
 return {patch:{completedSessions:done+1},status:total&&done+1>=total?'completed':'in_progress',created:[link(s)],activity:['Session recorded',`${done+1}/${total}`]};
};
H['staff.block_time']=async({rec,input,actor})=>{
 if(input.dateTo<input.dateFrom)throw new HttpError(400,'End date cannot be before start date');
 const s=await createRecord('schedules',{doctor:rec.payload.name,type:'blocked',dateFrom:input.dateFrom,dateTo:input.dateTo,reason:input.reason},actor,{system:true,status:'active'});
 return {created:[link(s)],activity:['Time blocked',`${input.dateFrom} → ${input.dateTo}`],message:s.warnings?.length?`Blocked. ⚠ ${s.warnings.join(' ')}`:'Time blocked. No existing bookings are affected.'};
};
H['staff.assign_service']=async({rec,input})=>({patch:{services:[...new Set([...(rec.payload.services||[]),input.service])]},activity:['Service assigned',input.service]});
H['staff.assign_role']=async({rec,input})=>{const ok=await syncUser(rec.payload.email,{role:input.accessRole});return {patch:{accessRole:input.accessRole},activity:['Role assigned',input.accessRole],message:ok?'Role assigned and applied to the login account':'Role recorded (no login account is linked to this email yet)'};};
H['staff.record_attendance']=async({rec,input,actor})=>{
 const a=await sys('attendance',{staff:rec.payload.name,date:input.date,checkIn:nowIso().slice(11),notes:''},input.attendance,actor);return {created:[link(a)],activity:['Attendance',`${input.date}: ${input.attendance}`]};
};
H['staff.deactivate']=async({rec})=>{const ok=await syncUser(rec.payload.email,{status:'disabled'});return {status:'inactive',activity:['Deactivated','Access revoked'],message:ok?'Deactivated. Login access revoked, history retained.':'Deactivated. History retained.'};};
H['staff.reactivate']=async({rec})=>{await syncUser(rec.payload.email,{status:'active'});return {status:'active',activity:['Reactivated','']};};
H['services.set_price']=async({rec,input,actor})=>{
 const apply=input.effectiveFrom<=today();
 const h=await sys('pricehistory',{service:rec.payload.name,oldPrice:Number(rec.payload.price||0),newPrice:input.newPrice,effectiveFrom:input.effectiveFrom,changedBy:who(actor),reason:input.reason||''},apply?'applied':'scheduled',actor);
 return {patch:apply?{price:input.newPrice}:{},created:[link(h)],activity:['Price '+(apply?'changed':'scheduled'),`${rec.payload.price} → ${input.newPrice} from ${input.effectiveFrom}`],message:apply?'Price updated. Past invoices are unchanged.':'Scheduled. It applies from the effective date; past invoices are unchanged.'};
};
H['services.assign_doctor']=async({rec,input})=>({patch:{doctors:[...new Set([...(rec.payload.doctors||[]),input.doctor])]},activity:['Doctor assigned',input.doctor]});
H['services.set_availability']=async({rec,input})=>({patch:{branches:[...new Set([...(rec.payload.branches||[]),input.branch])],branchPrices:{...(rec.payload.branchPrices||{}),...(input.branchPrice?{[input.branch]:input.branchPrice}:{})}},activity:['Availability set',input.branch]});
H['packages.customize']=async({rec,input})=>({patch:{price:input.price,sessions:input.sessions,version:rec.status==='published'?Number(rec.payload.version||1)+1:rec.payload.version},activity:['Customized',`price ${input.price}, sessions ${input.sessions}`]});
H['packages.publish']=async({rec})=>{
 if(!rec.payload.sessions||!rec.payload.price)throw new HttpError(400,'Sessions and price are required before publishing');
 const v=Number(rec.payload.version||0)+1;const snap=JSON.stringify({name:rec.payload.name,services:rec.payload.services,sessions:rec.payload.sessions,price:rec.payload.price,validityDays:rec.payload.validityDays,terms:rec.payload.terms,version:v,at:nowIso()});
 return {patch:{version:v,publishedTerms:snap},status:'published',activity:['Published',`Version ${v}`],message:`Published v${v}. Terms are snapshotted.`};
};
H['packages.preview']=async({rec})=>{
 let list=0;for(const n of rec.payload.services||[]){const s=await find('services',r=>same(r.payload.name,n));list+=Number(s?.payload.price||0);}
 const saving=list?money(list*(1)-Number(rec.payload.price)):0;
 return {data:view(`Preview — ${rec.payload.name}`,[['Services',(rec.payload.services||[]).join(', ')||'—'],['Sessions',rec.payload.sessions],['Package price',`৳${rec.payload.price}`],['Service list value (1 session each)',list?`৳${list}`:'n/a'],['Savings',list?`৳${saving}`:'n/a'],['Validity',`${rec.payload.validityDays||'—'} days`],['Terms',rec.payload.terms||'—'],['Version',rec.payload.version||'draft']])};
};
H['packages.sell']=async({rec,input,actor})=>{
 const cust=await find('customers',r=>r.status==='active'&&(same(r.payload.name,input.customer)||normalizePhone(r.payload.phone)===normalizePhone(input.customer)));
 if(!cust)throw new HttpError(404,`Customer "${input.customer}" not found`);
 // the package's own availability rules
 const p=rec.payload,day=today();
 if(p.availableFrom&&day<String(p.availableFrom))throw new HttpError(409,`${p.name} goes on sale on ${p.availableFrom}`);
 if(p.availableTo&&day>String(p.availableTo))throw new HttpError(409,`${p.name} stopped selling on ${p.availableTo}`);
 if(Number(p.maxPerClient)>0){const had=(await loadAll('customerpackages',actor)).filter(r=>same(r.payload.customer,cust.payload.name)&&same(r.payload.package,p.name)&&!['refunded','cancelled'].includes(r.status)).length;if(had>=Number(p.maxPerClient))throw new HttpError(409,`${cust.payload.name} already has ${had} of ${p.name} (limit ${p.maxPerClient} per client)`);}
 const {cp,inv,paid}=await sellPackage(rec,cust.payload.name,input.paymentMethod,actor);
 return {created:[link(cp),link(inv)],activity:['Sold',`${cust.payload.name} — ${inv.payload.invoiceNo}`],message:paid?`Sold. Invoice ${inv.payload.invoiceNo} paid; package activated.`:`Sold. Invoice ${inv.payload.invoiceNo} issued; package activates once the invoice is paid.`};
};
const ADMINS=['super_admin','clinic_admin','branch_manager'];
const usageText=(p:any)=>`${Number(p.redeemed||0)}/${Number(p.purchased||0)+Number(p.adjustments||0)} used, ${avail(p)} remaining`;
async function redeemSession(rec:Row,actor:Actor,o:{ref:string;note?:string;override?:boolean}):Promise<any>{
 const expired=rec.status==='expired'||(!!rec.payload.expiryDate&&String(rec.payload.expiryDate)<today());
 if(rec.payload.awaitingPayment)throw new HttpError(409,'Package is awaiting payment, so sessions cannot be used yet');
 if(!['active','expired'].includes(rec.status))throw new HttpError(409,`Package is ${rec.status.replace(/_/g,' ')}`);
 if(expired&&!(o.override&&ADMINS.includes(actor.role)))throw new HttpError(409,'This package has expired. New sessions cannot be used unless an admin extends validity or approves an override.');
 const a=avail(rec.payload);if(a<=0)throw new HttpError(409,'No sessions remaining — all sessions are used');
 const recent=await find('packageledger',l=>l.payload.customerPackage===rec.id&&l.payload.entryType==='redeem'&&Date.now()-Number(l.payload.at||0)<8000);
 if(recent&&!o.ref.startsWith('APT:'))throw new HttpError(409,'A session was just completed for this package. Wait a few seconds to avoid a double deduction.');
 const redeems=await findAll('packageledger',l=>l.payload.customerPackage===rec.id&&l.payload.entryType==='redeem'&&same(l.payload.reference,o.ref));
 const undos=await findAll('packageledger',l=>l.payload.customerPackage===rec.id&&l.payload.entryType==='adjust'&&same(l.payload.reference,`UNDO:${o.ref}`));
 if(redeems.length>undos.length)throw new HttpError(409,`"${o.ref}" has already been counted for this package (double deduction blocked)`);
 const bal=a-1;const patch={redeemed:Number(rec.payload.redeemed||0)+1,available:bal};
 await ledger(rec,'redeem',-1,bal,o.ref,actor);
 if(bal<=1)await notify(actor,'receptionist',bal===0?'Package fully used':'Package low balance',`${rec.payload.customer}: ${bal} session(s) left on ${rec.payload.package}`,'follow-up');
 if(bal===0){const who=await personOf(rec.payload.customer);if(who.owner)await followTask(`Repeat purchase follow-up: ${rec.payload.package} finished`,rec.payload.customer,who.owner,clinicNow(Date.now()+2*864e5),actor);}
 const after={...rec.payload,...patch};
 return {patch,status:bal===0?'completed':expired?'active':undefined,activity:['Session completed',`${o.note?o.note+' · ':''}${usageText(after)}${expired?' (admin override)':''}`],message:`Session completed. ${usageText(after)}.`};
}
H['customerpackages.redeem']=async({rec,input,actor})=>{
 let ref=`MANUAL-${Date.now().toString(36)}`;
 if(input.appointment){
  const ap=await find('appointments',r=>r.id===input.appointment);if(!ap)throw new HttpError(404,'Appointment not found');
  if(!same(ap.payload.customer,rec.payload.customer))throw new HttpError(409,'This appointment belongs to a different customer');
  if(!['in_progress','completed'].includes(ap.status))throw new HttpError(409,'The appointment treatment must be in progress or completed before a session is deducted');
  ref=`APT:${ap.id}`;
 }
 return redeemSession(rec,actor,{ref,note:input.note,override:!!input.adminOverride});
};
H['customerpackages.undo_session']=async({rec,input,actor})=>{
 const reds=await findAll('packageledger',l=>l.payload.customerPackage===rec.id&&l.payload.entryType==='redeem');
 const used=(await findAll('packageledger',l=>l.payload.customerPackage===rec.id&&String(l.payload.reference).startsWith('UNDO:'))).map(l=>String(l.payload.reference).slice(5));
 const open:Row[]=[];for(const r of reds){const i=used.indexOf(r.payload.reference);if(i>=0)used.splice(i,1);else open.push(r);}
 const last=open.sort((x,y)=>Number(y.payload.at||0)-Number(x.payload.at||0)||y.created_at.localeCompare(x.created_at))[0];
 if(!last||Number(rec.payload.redeemed||0)<=0)throw new HttpError(409,'There is no completed session to undo');
 const bal=avail(rec.payload)+1;
 await ledger(rec,'adjust',1,bal,`UNDO:${last.payload.reference}`,actor);
 const patch={redeemed:Number(rec.payload.redeemed)-1,available:bal};
 return {patch,status:rec.status==='completed'?'active':undefined,activity:['Session undone',`${input.reason} · ${usageText({...rec.payload,...patch})}`],message:`Last session reversed. ${usageText({...rec.payload,...patch})}.`};
};
H['customerpackages.approve_credit']=async({rec,input,actor})=>{
 if(!rec.payload.awaitingPayment)throw new HttpError(409,'This package is not waiting for payment.');
 const inv=rec.payload.invoiceNo?await find('invoices',r=>same(r.payload.invoiceNo,rec.payload.invoiceNo)):null;
 return {patch:{awaitingPayment:false,creditApprovedBy:who(actor),creditReason:input.reason},status:'active',activity:['Activated on credit',`${who(actor)}: ${input.reason}${inv?` · ৳${inv.payload.balance} still due on ${inv.payload.invoiceNo}`:''}`],message:`Package activated on credit.${inv?` ৳${inv.payload.balance} is still due on ${inv.payload.invoiceNo}.`:''}`};
};
H['customerpackages.add_session']=async({rec,input,actor})=>{
 const n=Math.floor(Number(input.sessions));if(!(n>0))throw new HttpError(400,'Sessions must be a positive whole number');
 const patch={adjustments:Number(rec.payload.adjustments||0)+n};const bal=avail({...rec.payload,...patch});
 await ledger(rec,'adjust',n,bal,`ADD: ${input.reason}`,actor);
 return {patch:{...patch,available:bal},status:rec.status==='completed'?'active':undefined,activity:['Sessions added',`+${n} (${input.reason})`],message:`${n} session(s) added. ${bal} remaining.`};
};
H['customerpackages.assign']=async({input,actor})=>{
 const pkg=await find('packages',r=>r.status==='published'&&same(r.payload.name,input.package));if(!pkg)throw new HttpError(404,`No active (published) package named "${input.package}"`);
 const cust=await find('customers',r=>r.status==='active'&&(same(r.payload.name,input.customer)||normalizePhone(r.payload.phone)===normalizePhone(input.customer)));if(!cust)throw new HttpError(404,`Customer "${input.customer}" not found`);
 const {cp,inv,paid}=await sellPackage(pkg,cust.payload.name,input.paymentMethod,actor);
 return {created:[link(cp),link(inv)],message:paid?`Assigned. Invoice ${inv.payload.invoiceNo} paid; sessions are ready to use.`:`Assigned. Invoice ${inv.payload.invoiceNo} issued; sessions unlock once it is paid.`};
};
// the drawer's status buttons: staff move a booking to any step, back as well as forward. A step's own work runs the first
// time the booking gets there: the confirmation (from a new booking), the check-in time, the EMR note, the follow-up task.
const STEP_LABEL:Record<string,string>={pending:'Waiting',confirmed:'Waiting',rescheduled:'Waiting',checked_in:'Arrived',in_progress:'In Theatre',completed:'Complete',follow_up:'Complete',no_show:'No Show'};
H['appointments.set_status']=async(ctx)=>{
 const {rec}=ctx;const to=String(ctx.input.status||'');const from=rec.status;const name=(s:string)=>STEP_LABEL[s]||s.replace(/_/g,' ');
 if(!['confirmed','checked_in','in_progress','completed','no_show'].includes(to))throw new HttpError(400,'Choose Waiting, Arrived, In Theatre, Complete or No Show.');
 if(from==='cancelled')throw new HttpError(409,'This appointment was cancelled. Reinstate it first.');
 if(name(from)===name(to)&&!(to==='confirmed'&&from!=='confirmed'))throw new HttpError(409,`This appointment is already ${name(to)}.`);
 if(from==='no_show')await stillFree(rec);
 let out:any={};
 if(to==='confirmed'&&['pending','rescheduled'].includes(from))out=await H['appointments.confirm'](ctx);
 if(to==='checked_in')out={patch:{checkedInAt:rec.payload.checkedInAt||nowIso()}};
 if(to==='in_progress')out=await H['appointments.start_consultation'](ctx);
 if(to==='completed'){const before=rec.payload.completedAt||(Array.isArray(rec.payload.activity)?rec.payload.activity:[]).some((a:any)=>a?.action==='Completed');
  out=before?{}:await H['appointments.complete'](ctx);out.patch={...(out.patch||{}),completedAt:rec.payload.completedAt||nowIso()};}
 const step=`${name(from)} → ${name(to)}`;
 return {...out,status:to,activity:[name(to),out.activity?.[1]?`${step} · ${out.activity[1]}`:step],message:out.message||`Marked ${name(to)}.`};
};
H['appointments.running_late']=async({input})=>{const v=!!input.late;return {patch:{runningLate:v},activity:[v?'Running late':'Running late cleared',''],message:v?'Marked running late.':'Running late cleared.'};};
H['appointments.redeem_package']=async({rec,actor})=>{
 const pkgs=await findAll('customerpackages',r=>same(r.payload.customer,rec.payload.customer)&&r.status==='active'&&avail(r.payload)>0&&!r.payload.awaitingPayment);
 let target:Row|null=null;
 for(const p of pkgs){const d=await find('packages',x=>same(x.payload.name,p.payload.package));if((d?.payload.services||[]).map(lc).includes(lc(rec.payload.service))){target=p;break;}}
 if(!target)throw new HttpError(404,`${rec.payload.customer} has no active package with sessions left for "${rec.payload.service}"`);
 const out=await redeemSession(target,actor,{ref:`APT:${rec.id}`,note:`${rec.payload.service} on ${String(rec.payload.dateTime).replace('T',' ')}`});
 await patchRow(target,out.patch,actor,out.activity,out.status);
 return {activity:['Package session deducted',`${target.payload.package}: ${out.message}`],message:`${target.payload.package}: ${out.message}`};
};
H['services.set_discount']=async({input})=>{const d=Number(input.discountPercent);if(d<0||d>100)throw new HttpError(400,'Discount must be between 0 and 100%');return {patch:{discountPercent:d},activity:['Discount set',`${d}%${input.reason?' — '+input.reason:''}`],message:`Discount set to ${d}%. Applies to future invoices only; past invoices keep their price.`};};
H['products.stock_in']=async({rec,input,actor})=>{
 const q=Number(input.quantity);if(!(q>0))throw new HttpError(400,'Quantity must be greater than zero');
 if(String(input.expiryDate)<today())throw new HttpError(400,'That expiry date has already passed. Expired stock cannot be received.');
 if(rec.status==='blocked')throw new HttpError(409,'This product is blocked');
 await stockMove(rec,'receipt',q,input.reason||'Stock in',input.batchNo,actor);
 const b=await sys('batches',{product:rec.payload.name,batchNo:input.batchNo,quantity:q,expiryDate:input.expiryDate,supplier:input.supplier||rec.payload.supplier||'',receivedDate:today()},input.expiryDate<today()?'expired':'available',actor);
 return {created:[link(b)],activity:['Stock in',`+${q} (batch ${input.batchNo})`],message:`${q} added. Batch ${input.batchNo} recorded.`};
};
H['products.stock_out']=async({rec,input,actor})=>{
 const q=Number(input.quantity);if(!(q>0))throw new HttpError(400,'Quantity must be greater than zero');
 const onHand=Number(rec.payload.quantity||0);if(q>onHand)throw new HttpError(409,`Not enough stock (${onHand} on hand). Stock cannot go negative.`);
 const batches=(await findAll('batches',b=>same(b.payload.product,rec.payload.name)&&Number(b.payload.quantity)>0)).sort((a,b)=>String(a.payload.expiryDate).localeCompare(String(b.payload.expiryDate)));
 const bad=batches.filter(b=>b.status!=='available'||String(b.payload.expiryDate)<today());
 const good=batches.filter(b=>!bad.includes(b));
 const blockedQty=bad.reduce((s,b)=>s+Number(b.payload.quantity),0);const usable=onHand-blockedQty;
 const sellsOut=['sale','dispense','internal use'].includes(input.reason);
 if(sellsOut&&batches.length===0&&rec.payload.expiryDate&&String(rec.payload.expiryDate)<today())throw new HttpError(409,'This product is expired and cannot be sold or dispensed.');
 if(sellsOut&&q>usable)throw new HttpError(409,`Only ${Math.max(0,usable)} usable unit(s): ${blockedQty} are expired or blocked and cannot be sold/dispensed.`);
 let left=q;for(const b of good){if(left<=0)break;const take=Math.min(left,Number(b.payload.quantity));await patchRow(b,{quantity:Number(b.payload.quantity)-take},actor,['Stock out',`${take} (${input.reason})`],Number(b.payload.quantity)-take===0?'depleted':undefined);left-=take;}
 const type=input.reason==='sale'?'sale':input.reason==='damage'?'damage':input.reason==='return to supplier'?'return':'dispense';
 const next=await stockMove(rec,type,-q,input.reason,'Stock out',actor);
 return {activity:['Stock out',`-${q} (${input.reason}) → ${next}`],message:`${q} deducted (earliest-expiry batches first). ${next} left.`};
};
H['products.reorder']=async({rec,actor})=>{
 const qty=Math.max(1,Number(rec.payload.reorderLevel||0)*3-Number(rec.payload.quantity||0));
 const supplier=rec.payload.supplier||'Unassigned supplier';
 const po=await sys('purchaseorders',{supplier,notes:`Auto-drafted from low stock alert for ${rec.payload.name}`},undefined,actor);
 po.payload.lines=[{product:rec.payload.name,quantity:qty,unitCost:Number(rec.payload.unitCost||0),received:0}];po.payload.total=money(qty*Number(rec.payload.unitCost||0));
 await patchRow(po,{},actor,['Drafted','From low stock alert']);
 return {created:[link(po)],message:`Draft PO ${po.payload.poNumber} created: ${qty} × ${rec.payload.name}. Review, then submit.`,activity:['Reorder drafted',po.payload.poNumber]};
};
H['purchaseorders.upload_invoice']=async({input,actor})=>{
 const f=input.file;const meta=typeof f==='object'&&f?f:{name:String(f||'')};
 return {patch:{supplierInvoiceNo:input.supplierInvoiceNo,supplierInvoice:meta.dataUrl?{name:meta.name,type:meta.type,size:meta.size,dataUrl:meta.dataUrl}:{name:meta.name,type:meta.type,size:meta.size}},activity:['Purchase invoice uploaded',`${input.supplierInvoiceNo} (${meta.name||'file'}) by ${who(actor)}`],message:'Supplier invoice attached to this purchase order'};
};
H['customerpackages.extend']=async({rec,input,actor})=>{
 const base=Math.max(Date.parse(String(rec.payload.expiryDate))||Date.now(),Date.now());const exp=clinicToday(base+Number(input.days)*864e5);
 await ledger(rec,'adjust',0,avail(rec.payload),`Extended ${input.days}d: ${input.reason}`,actor);
 return {patch:{expiryDate:exp},status:rec.status==='expired'?'active':undefined,activity:['Validity extended',`→ ${exp} (${input.reason})`]};
};
H['customerpackages.renew']=async({rec,actor})=>{
 const pkg=await find('packages',r=>same(r.payload.name,rec.payload.package)&&r.status==='published');if(!pkg)throw new HttpError(404,'The package is no longer published, so it cannot be renewed');
 const {cp,inv}=await sellPackage(pkg,rec.payload.customer,undefined,actor);return {created:[link(cp),link(inv)],message:`Renewal created with invoice ${inv.payload.invoiceNo}`,activity:['Renewed',inv.payload.invoiceNo]};
};
H['customerpackages.cancel_refund']=async({rec,input,actor})=>{
 const left=avail(rec.payload);let created:any[]=[];
 if(left>0)await ledger(rec,'refund',-left,0,input.reason,actor);
 const inv=rec.payload.invoiceNo?await find('invoices',r=>same(r.payload.invoiceNo,rec.payload.invoiceNo)):null;
 if(inv&&left>0&&Number(inv.payload.paid)>0){
  const share=money(Number(inv.payload.paid)*left/Math.max(1,Number(rec.payload.purchased)));const max=money(Number(inv.payload.paid)-await refundedSoFar(inv.payload.invoiceNo));
  const amt=Math.min(share,max);if(amt>0){const r=await sys('refunds',{invoiceNo:inv.payload.invoiceNo,customer:rec.payload.customer,amount:amt,reason:`Package cancelled: ${input.reason}`,requestedBy:who(actor)},'requested',actor);created=[link(r)];}
 }
 return {patch:{refunded:Number(rec.payload.refunded||0)+left,available:0},status:'refunded',created,activity:['Cancelled / refunded',`${left} session(s) — ${input.reason}`],message:created.length?'Cancelled. A refund request was created for approval.':'Cancelled.'};
};
H['memberships.add_points']=async({rec,input})=>({patch:{points:Number(rec.payload.points||0)+Number(input.points)},activity:['Points added',`+${input.points} ${input.reason||''}`]});
H['memberships.redeem_points']=async({rec,input})=>{const left=Number(rec.payload.points||0)-Number(input.points);if(left<0)throw new HttpError(409,'Not enough points');return {patch:{points:left},activity:['Points redeemed',`-${input.points} ${input.reason||''}`]};};
H['products.adjust_stock']=async({rec,input,actor})=>{
 const adj=Number(input.adjustment);if(!adj)throw new HttpError(400,'Adjustment must not be zero');
 const next=await stockMove(rec,'adjustment',adj,input.reason,'Adjustment',actor);
 return {activity:['Stock adjusted',`${adj>0?'+':''}${adj} → ${next} (${input.reason})`],message:`Stock is now ${next}. A movement entry was written.`};
};
H['batches.mark_expired']=async({rec,actor})=>{
 const q=Number(rec.payload.quantity||0);const prod=await findProduct(rec.payload.product);
 if(prod&&q>0)await stockMove(prod,'expiry',-Math.min(q,Number(prod.payload.quantity)),'Batch expired',rec.payload.batchNo,actor);
 return {patch:{quantity:0},status:'expired',activity:['Marked expired',`${q} written off`]};
};
H['transfers.dispatch']=async({rec,actor})=>{
 const prod=await find('products',r=>(same(r.payload.name,rec.payload.product)||same(r.payload.sku,rec.payload.product))&&(!r.payload.location||same(r.payload.location,rec.payload.fromBranch)))||await findProduct(rec.payload.product);
 if(!prod)throw new HttpError(404,'Product not found');
 await stockMove(prod,'transfer_out',-Number(rec.payload.quantity),`To ${rec.payload.toBranch}`,rec.payload.transferNo,actor);
 return {status:'dispatched',activity:['Dispatched',`${rec.payload.quantity} × ${rec.payload.product}`]};
};
H['transfers.receive']=async({rec,input,actor})=>{
 const qty=Number(input.receivedQty);if(qty<0||qty>Number(rec.payload.quantity))throw new HttpError(400,`Received quantity must be between 0 and ${rec.payload.quantity}`);
 // the source is the product at the sending branch (same rule as dispatch), not just any product with that name
 const src=await find('products',r=>(same(r.payload.name,rec.payload.product)||same(r.payload.sku,rec.payload.product))&&(!r.payload.location||same(r.payload.location,rec.payload.fromBranch)))||await findProduct(rec.payload.product);let dest=await find('products',r=>same(r.payload.sku,src?.payload.sku)&&same(r.payload.location,rec.payload.toBranch)&&r.id!==src?.id);
 if(!dest&&src){const p:any={...src.payload};delete p.activity;p.quantity=0;p.location=rec.payload.toBranch;dest=await sys('products',p,'active',actor);}
 if(dest&&qty>0)await stockMove(dest,'transfer_in',qty,`From ${rec.payload.fromBranch}`,rec.payload.transferNo,actor);
 const variance=qty!==Number(rec.payload.quantity);
 return {patch:{received:qty},status:variance?'variance':'received',activity:['Received',`${qty}/${rec.payload.quantity}`],message:variance?`Variance of ${Number(rec.payload.quantity)-qty} recorded — resolve it to close the transfer.`:'Transfer received'};
};
H['productionruns.complete']=async({rec,actor})=>{
 const name=rec.payload.outputProduct||(await find('recipes',r=>same(r.payload.name,rec.payload.recipe)))?.payload.outputProduct;
 const prod=name?await findProduct(String(name)):null;if(!prod)throw new HttpError(400,`The finished product "${name||'(none)'}" is not in your inventory. Add it under Stock → Inventory first.`);
 const qty=Number(rec.payload.quantity);if(!(qty>0))throw new HttpError(400,'Quantity must be more than zero');
 await stockMove(prod,'receipt',qty,`Production: ${rec.payload.recipe}`,`PR-${String(rec.id).slice(0,6).toUpperCase()}`,actor);
 return {patch:{outputProduct:prod.payload.name},status:'done',activity:['Completed',`${qty} × ${prod.payload.name} added to stock`],message:`${qty} × ${prod.payload.name} added to stock`};
};
H['purchaseorders.add_item']=async({rec,input})=>{
 const lines=[...(rec.payload.lines||[]),{product:input.product,quantity:Number(input.quantity),unitCost:Number(input.unitCost),received:0}];
 return {patch:{lines,total:money(lines.reduce((s:number,l:any)=>s+l.quantity*l.unitCost,0))},activity:['Item added',`${input.quantity} × ${input.product}`]};
};
H['purchaseorders.submit']=async({rec})=>{if(!(rec.payload.lines||[]).length)throw new HttpError(400,'Add at least one item before submitting');return {status:'submitted',activity:['Submitted','']};};
H['purchaseorders.approve']=async({actor})=>({status:'approved',activity:['Approved',who(actor)],message:'Approved'});
H['purchaseorders.email_supplier']=async({rec,input,actor})=>{await logDelivery(actor,'Email',input.toEmail,`Purchase order ${rec.payload.poNumber}`);return {patch:{emailedAt:nowIso()},status:'ordered',activity:['Emailed to supplier',input.toEmail],message:`PO queued for ${input.toEmail}. ${PROVIDER_NOTE}`};};
H['purchaseorders.receive_stock']=async({rec,input,actor})=>{
 if(String(input.expiryDate)<today())throw new HttpError(400,'That expiry date has already passed. Expired stock cannot be received.');
 const lines=[...(rec.payload.lines||[])];const i=lines.findIndex((l:any)=>same(l.product,input.product));if(i<0)throw new HttpError(404,`"${input.product}" is not on this PO`);
 const qty=Number(input.quantity);const left=lines[i].quantity-lines[i].received;if(qty<=0||qty>left)throw new HttpError(400,`Received quantity must be 1–${left} (ordered ${lines[i].quantity}, already received ${lines[i].received}). Log discrepancies separately.`);
 lines[i]={...lines[i],received:lines[i].received+qty};
 let prod=await findProduct(input.product);if(!prod)prod=await sys('products',{name:input.product,sku:`SKU-${Date.now().toString(36).toUpperCase()}`,category:'Pharmacy',unit:'pcs',quantity:0,reorderLevel:10,unitCost:lines[i].unitCost,sellingPrice:money(lines[i].unitCost*1.4),supplier:rec.payload.supplier},'active',actor);
 await stockMove(prod,'receipt',qty,`PO ${rec.payload.poNumber}`,rec.payload.poNumber,actor);
 const b=await sys('batches',{product:prod.payload.name,batchNo:input.batchNo,quantity:qty,expiryDate:input.expiryDate,supplier:rec.payload.supplier,receivedDate:today()},input.expiryDate<today()?'expired':'available',actor);
 const g=await sys('goodsreceipts',{poNumber:rec.payload.poNumber,supplier:rec.payload.supplier,product:prod.payload.name,quantity:qty,batchNo:input.batchNo,expiryDate:input.expiryDate,receivedBy:who(actor),receivedAt:nowIso()},'posted',actor);
 const ex=await sys('expenses',{title:`Supplier liability ${rec.payload.poNumber}`,category:'Inventory purchase',payee:rec.payload.supplier,date:today(),amount:money(qty*lines[i].unitCost),method:'bank_transfer',notes:`Goods receipt for ${prod.payload.name}`},'pending',actor);
 const all=lines.every((l:any)=>l.received>=l.quantity);
 return {patch:{lines},status:all?'received':'partially_received',created:[link(b),link(g),link(ex)],activity:['Stock received',`${qty} × ${prod.payload.name} (batch ${input.batchNo})`],message:`Received ${qty}. Stock ledger, batch and supplier liability updated.`};
};
H['invoices.add_item']=async({rec,input})=>{
 const q=Number(input.quantity);let u=input.unitPrice===undefined||input.unitPrice===''?NaN:Number(input.unitPrice);
 if(Number.isNaN(u)){
  if(input.itemType==='service'){const s=await find('services',r=>same(r.payload.name,input.description)&&r.status==='active');if(s)u=money(Number(s.payload.price)*(1-Number(s.payload.discountPercent||0)/100));}
  else if(input.itemType==='product'){const s=await find('products',r=>(same(r.payload.name,input.description)||same(r.payload.sku,input.description))&&r.status==='active');if(s)u=Number(s.payload.sellingPrice);}
  else if(input.itemType==='package'){const s=await find('packages',r=>same(r.payload.name,input.description)&&r.status==='published');if(s)u=Number(s.payload.price);}
  if(Number.isNaN(u))throw new HttpError(400,'Unit price is required (no active catalogue item matches that description)');
 }
 if(q<=0||u<0)throw new HttpError(400,'Quantity must be positive and price cannot be negative');
 const p:any={...rec.payload,lines:[...(rec.payload.lines||[]),{description:input.description,itemType:input.itemType,quantity:q,unitPrice:u,amount:money(q*u)}]};await recalcInvoice(p);
 return {patch:{lines:p.lines,subtotal:p.subtotal,tax:p.tax,total:p.total,balance:p.balance},activity:['Item added',`${input.description} ${q}×${u}`]};
};
H['invoices.apply_discount']=async({rec,input,actor})=>{
 const amt=Number(input.amount);if(amt<0||amt>rec.payload.subtotal)throw new HttpError(400,'Discount cannot exceed the subtotal');
 const approver=['super_admin','clinic_admin','branch_manager','accountant'].includes(actor.role);
 if(amt>rec.payload.subtotal*0.1&&!approver)throw new HttpError(403,'Discounts above 10% of the subtotal need approval from a manager/accountant.');
 const p:any={...rec.payload,discount:amt};await recalcInvoice(p);
 return {patch:{discount:amt,tax:p.tax,total:p.total,balance:p.balance},activity:['Discount applied',`৳${amt}: ${input.reason}`]};
};
H['invoices.finalize']=async({rec,actor})=>{
 if(!(rec.payload.lines||[]).length)throw new HttpError(400,'Add at least one item before finalizing');
 const need=new Map<string,number>();for(const l of rec.payload.lines)if(l.itemType==='product')need.set(lc(l.description),(need.get(lc(l.description))||0)+Number(l.quantity||0));
 const taken:string[]=[];const plan:{prod:Row;qty:number}[]=[];
 for(const [name,qty] of need){const prod=await findProduct(name);if(!prod)throw new HttpError(409,`"${name}" is not in the product list, so stock cannot be taken out. Remove the line or add the product first.`);
  if(prod.status==='blocked')throw new HttpError(409,`${prod.payload.name} is blocked and cannot be sold`);
  const onHand=Number(prod.payload.quantity||0);if(qty>onHand)throw new HttpError(409,`Not enough stock for ${prod.payload.name}: ${onHand} on hand, ${qty} on this invoice.`);plan.push({prod,qty});}
 for(const {prod,qty} of plan){await runAction('products',prod.id,'stock_out',{quantity:qty,reason:'sale'},actor);taken.push(`${qty} × ${prod.payload.name}`);}
 return {patch:{issueDate:rec.payload.issueDate||today(),stockTaken:taken},status:'finalized',activity:['Finalized',taken.length?`Totals locked · stock out: ${taken.join(', ')}`:'Totals locked'],message:`Invoice ${rec.payload.invoiceNo} finalized${taken.length?`. Stock updated: ${taken.join(', ')}`:''}`};};
// Email / WhatsApp go out with the invoice PDF when the clinic's email or WhatsApp Business number is set up (invoicesend.service)
H['invoices.send']=async({rec,input,actor})=>{
 if(await canDeliver(rec,input.channel)){const m=await deliverInvoice(actor,rec,input.channel);
  return {patch:{lastSentAt:nowIso()},activity:['Sent',`${m.channel} to ${m.to} · ${m.file} attached`],message:`Invoice ${m.invoiceNo} sent on ${m.channel} to ${m.to} with ${m.file} attached.`};}
 const c=await contactOf(rec.payload.customer,input.channel);await logDelivery(actor,input.channel,c.to||rec.payload.customer,`Invoice ${rec.payload.invoiceNo}`);return {patch:{lastSentAt:nowIso()},activity:['Sent',input.channel],message:`Invoice queued on ${input.channel}. ${PROVIDER_NOTE}`};};
H['invoices.collect_payment']=async({rec,input,actor})=>{
 const p=await createRecord('payments',{invoiceNo:rec.payload.invoiceNo,customer:rec.payload.customer,amount:input.amount,method:input.method,reference:input.reference||''},actor,{system:true});
 return {created:[link(p)],message:p.status==='pending'?`Payment recorded as pending — it is applied only after server-side verification.`:`Payment received. Receipt ${p.payload.receiptNo}.`,activity:['Payment recorded',`৳${input.amount} ${input.method}`]};
};
H['invoices.payment_link']=async({rec,actor})=>{
 const gw=await find('integrations',r=>r.payload.category==='Payments'&&r.status==='configured');
 if(!gw)throw new HttpError(409,'No payment gateway is connected. Configure one under Integrations → Payment Gateways first.');
 const token=randomBytes(8).toString('hex');
 const p=await sys('payments',{invoiceNo:rec.payload.invoiceNo,customer:rec.payload.customer,amount:rec.payload.balance,method:'online_gateway',reference:token,paidAt:nowIso(),checkoutLink:`gateway://${gw.payload.provider}/${token}`},'pending',actor);
 return {created:[link(p)],data:view('Payment link',[['Gateway',gw.payload.provider],['Reference',token],['Status','Pending until server-side verification']]),message:'Checkout reference created. Mark paid only after the provider confirms.'};
};
H['invoices.request_refund']=async({rec,input,actor})=>{const r=await createRecord('refunds',{invoiceNo:rec.payload.invoiceNo,amount:input.amount,reason:input.reason},actor,{system:true});return {created:[link(r)],message:`Refund ${r.payload.refundNo} requested for approval`,activity:['Refund requested',`৳${input.amount}`]};};
H['invoices.credit_note']=async({rec,input})=>{
 const amt=Number(input.amount);if(amt<=0||amt>rec.payload.balance)throw new HttpError(400,`Credit note must be between 0 and the balance (৳${rec.payload.balance})`);
 const p:any={...rec.payload,creditNotes:[...(rec.payload.creditNotes||[]),{amount:amt,reason:input.reason,at:nowIso()}]};await recalcInvoice(p);
 return {patch:{creditNotes:p.creditNotes,total:p.total,balance:p.balance},status:p.balance<=0.005?'paid':undefined,activity:['Credit note',`৳${amt}: ${input.reason}`]};
};
H['payments.verify']=async({rec,actor})=>{
 const inv=rec.payload.invoiceNo?await find('invoices',r=>same(r.payload.invoiceNo,rec.payload.invoiceNo)):null;
 if(inv){if(Number(rec.payload.amount)>inv.payload.balance+0.005)throw new HttpError(409,'Payment exceeds the invoice balance');await applyPayment(inv,Number(rec.payload.amount),actor,rec.payload.receiptNo);}
 return {patch:{verifiedBy:who(actor)},status:'verified',activity:['Verified',who(actor)],message:inv?`Verified and applied to ${inv.payload.invoiceNo}`:'Verified (unallocated — use Allocate)'};
};
H['payments.allocate']=async({rec,input,actor})=>{
 if(rec.payload.invoiceNo)throw new HttpError(409,'This payment is already allocated');
 const inv=await invoiceOf(input.invoiceNo);if(!['finalized','partially_paid','overdue'].includes(inv.status))throw new HttpError(409,`Invoice is ${inv.status}`);
 if(Number(rec.payload.amount)>inv.payload.balance+0.005)throw new HttpError(409,`Amount exceeds invoice balance (৳${inv.payload.balance})`);
 await applyPayment(inv,Number(rec.payload.amount),actor,rec.payload.receiptNo);return {patch:{invoiceNo:input.invoiceNo,customer:inv.payload.customer},activity:['Allocated',input.invoiceNo]};
};
H['refunds.approve']=async({rec,actor})=>{
 const inv=await invoiceOf(rec.payload.invoiceNo);const refundable=money(Number(inv.payload.paid)-await refundedSoFar(rec.payload.invoiceNo,rec.id));
 if(Number(rec.payload.amount)>refundable+0.005)throw new HttpError(409,`Refund exceeds the refundable captured amount (৳${refundable})`);
 return {patch:{approvedBy:who(actor)},status:'approved',activity:['Approved',who(actor)]};
};
H['refunds.process']=async({rec,actor})=>{
 const inv=await invoiceOf(rec.payload.invoiceNo);const amt=Number(rec.payload.amount);if(amt>Number(inv.payload.paid)+0.005)throw new HttpError(409,'Refund exceeds paid amount');
 const credit=[...(inv.payload.creditNotes||[]),{amount:amt,reason:`Refund ${rec.payload.refundNo}`,at:nowIso(),refund:true}];
 const p:any={...inv.payload,creditNotes:credit,paid:money(Number(inv.payload.paid)-amt)};await recalcInvoice(p);
 await patchRow(inv,{paid:p.paid,balance:p.balance,total:p.total,creditNotes:credit},actor,['Refund processed',`৳${amt}`],p.paid<=0.005?'refunded':p.balance<=0.005?'paid':'partially_paid');
 await sys('payments',{invoiceNo:rec.payload.invoiceNo,customer:rec.payload.customer,amount:-amt,method:rec.payload.method||'cash',reference:rec.payload.refundNo,paidAt:nowIso(),verifiedBy:who(actor)},'refunded',actor);
 const cust=await find('customers',r=>same(r.payload.name,rec.payload.customer));if(cust)await patchRow(cust,{lifetimeValue:Math.max(0,money(Number(cust.payload.lifetimeValue||0)-amt))},actor);
 return {patch:{processedAt:nowIso()},status:'processed',activity:['Processed',`৳${amt}`],message:'Refund processed and ledger updated'};
};
H['cashsessions.open']=async({input,actor})=>{
 if(await find('cashsessions',r=>r.status==='open'&&same(r.payload.register,input.register)))throw new HttpError(409,`Register "${input.register}" is already open`);
 const s=await sys('cashsessions',{register:input.register,openedBy:who(actor),openingFloat:Number(input.openingFloat),branch:String(input.branch||''),cashIn:0,cashOut:0,expected:Number(input.openingFloat),openedAt:nowIso()},'open',actor);
 return {created:[link(s)],message:`Register "${input.register}" opened with float ৳${input.openingFloat}`};
};
const cashMove=(dir:1|-1)=>async({rec,input}:Ctx):Promise<Out>=>{
 const amt=Number(input.amount);if(amt<=0)throw new HttpError(400,'Amount must be greater than zero');
 if(dir<0){const have=await cashExpected(rec);if(amt>have+0.005)throw new HttpError(409,`The drawer should hold ৳${have}. You cannot take out ৳${amt}.`);}
 const p={...rec.payload};if(dir>0)p.cashIn=money(Number(p.cashIn||0)+amt);else p.cashOut=money(Number(p.cashOut||0)+amt);
 return {patch:{cashIn:p.cashIn,cashOut:p.cashOut,expected:await cashExpected({...rec,payload:{...rec.payload,cashIn:p.cashIn,cashOut:p.cashOut}} as Row)},activity:[dir>0?'Cash in':'Cash out',`৳${amt}: ${input.reason}`]};
};
H['cashsessions.cash_in']=cashMove(1);H['cashsessions.cash_out']=cashMove(-1);
H['cashsessions.close']=async({rec,input})=>{
 const expected=await cashExpected(rec);const counted=Number(input.counted);
 return {patch:{expected,counted,variance:money(counted-expected),closedAt:nowIso(),notes:input.notes||rec.payload.notes},status:'closed',activity:['Closed',`expected ৳${expected}, counted ৳${counted}, variance ৳${money(counted-expected)}`],message:`Closed. Expected ৳${expected}, counted ৳${counted}, variance ৳${money(counted-expected)}.`};
};
H['cashsessions.submit_variance']=async({rec,input})=>{if(!Number(rec.payload.variance))throw new HttpError(409,'There is no variance to submit');return {patch:{notes:input.explanation},status:'pending_review',activity:['Variance submitted',input.explanation]};};
H['reconciliations.reconcile']=async({input,actor})=>{
 const sys$=(await findAll('payments',r=>r.status==='verified'&&r.payload.method===input.method&&String(r.payload.paidAt).slice(0,10)===input.statementDate)).reduce((s,r)=>s+Number(r.payload.amount),0);
 const diff=money(Number(input.statementAmount)-sys$);
 const r=await sys('reconciliations',{method:input.method,statementDate:input.statementDate,statementAmount:Number(input.statementAmount),systemAmount:money(sys$),difference:diff},Math.abs(diff)<0.01?'matched':'variance',actor);
 return {created:[link(r)],message:Math.abs(diff)<0.01?'Matched — statement equals system payments':`Variance of ৳${diff} between statement and system`,data:view('Reconciliation',[['Method',input.method],['Date',input.statementDate],['Statement',`৳${input.statementAmount}`],['System',`৳${money(sys$)}`],['Difference',`৳${diff}`]])};
};
H['branches.assign_manager']=async({input})=>({patch:{manager:input.manager},activity:['Manager assigned',input.manager]});
H['branches.configure_hours']=async({input})=>({patch:{openingHours:input.openingHours,holidays:input.holidays||''},activity:['Hours configured',input.openingHours]});
H['branches.configure_services']=async({input})=>({patch:{services:input.services.split?input.services.split(','):input.services},activity:['Services configured','']});
const OWNER_ONLY='Only the Owner can create, promote or change an Owner login.';
H['users.invite']=async({input,actor})=>{
 if(input.role==='super_admin'&&actor.role!=='super_admin')throw new HttpError(403,OWNER_ONLY);
 const email=normalizeEmail(input.email);if(await find('users',r=>same(r.payload.email,email)))throw new HttpError(409,'A user with this email already exists');
 const given=String(input.password||'').trim();if(given&&given.length<8)throw new HttpError(400,'Password must be at least 8 characters');const pw=given||tempPassword();
 if(!inTest()){const [b]:any=await pool.query('SELECT id FROM branches WHERE name=? OR code=? LIMIT 1',[input.branch||'',input.branch||'']);const [e]:any=await pool.query('SELECT id FROM users WHERE email=?',[email]);
  if(e.length)throw new HttpError(409,'A login account with this email already exists');
  const uid=randomUUID();trackNewUser(uid);
  await pool.query('INSERT INTO users(id,name,email,password_hash,role,branch_id,must_change_password) VALUES(?,?,?,?,?,?,1)',[uid,input.name,email,await bcrypt.hash(pw,12),input.role,b[0]?.id||actor.branchId||null]);}
 const u=await sys('users',{name:input.name,email,role:input.role,branch:input.branch||'',mfaEnabled:false},'invited',actor);
 const created=[link(u)];
 if(input.role==='call_center_agent'&&!(await find('staff',r=>same(r.payload.name,input.name)))){const st=await sys('staff',{name:input.name,email,designation:'Call Center Agent',role:'call_center_agent',accessRole:'call_center_agent',branch:input.branch||'',consultationMinutes:0,services:[]},'active',actor);created.push(link(st));}
 return {created,message:`Login created for ${email}.`,data:view('Login created — share these details',[['Portal','/login'],['Email',email],['Role',input.role],[given?'Password (as set)':'Temporary password',pw],['Note','Share securely. The user can sign in right away.']])};
};
H['users.assign_role']=async({rec,input,actor})=>{if((input.role==='super_admin'||rec.payload.role==='super_admin')&&actor.role!=='super_admin')throw new HttpError(403,OWNER_ONLY);const ok=await syncUser(rec.payload.email,{role:input.role});return {patch:{role:input.role},activity:['Role changed',input.role],message:ok?'Role updated on the login account':'Role updated (demo record, no login account)'};};
H['users.assign_branch']=async({rec,input})=>{const ok=await syncUser(rec.payload.email,{branchName:input.branch});return {patch:{branch:input.branch},activity:['Branch assigned',input.branch],message:ok?'Branch access updated on the login account':'Branch recorded'};};
H['users.reset_access']=async({rec,actor})=>{if(rec.payload.role==='super_admin'&&actor.role!=='super_admin')throw new HttpError(403,OWNER_ONLY);const pw=tempPassword();const ok=await syncUser(rec.payload.email,{password:pw});if(!ok)throw new HttpError(409,'This record has no linked login account, so there is nothing to reset.');return {activity:['Access reset','Temporary password issued'],data:view('New temporary password',[['User',rec.payload.email],['Temporary password',pw],['Note','Shown once. The person must choose their own password at first sign-in.']])};};
H['users.reset_mfa']=async({rec,actor})=>{if(rec.payload.role==='super_admin'&&actor.role!=='super_admin')throw new HttpError(403,OWNER_ONLY);const ok=await syncUser(rec.payload.email,{resetMfa:true});if(!ok)throw new HttpError(409,'This record has no linked login account.');return {activity:['Two-step sign-in reset','Person must set it up again'],message:'Two-step sign-in cleared. They can set it up again after signing in.'};};
H['users.disable']=async({rec,actor})=>{if(rec.payload.role==='super_admin'&&actor.role!=='super_admin')throw new HttpError(403,OWNER_ONLY);await syncUser(rec.payload.email,{status:'disabled'});return {status:'disabled',activity:['Disabled','Access revoked'],message:'User disabled — login blocked'};};
H['users.enable']=async({rec})=>{await syncUser(rec.payload.email,{status:'active'});return {status:'active',activity:['Reactivated','']};};
H['notifications.mark_all_read']=async({actor})=>{let n=0;for(const r of await loadAll('notifications',actor))if(r.status==='unread'){r.status='read';r.payload.status='read';await saveRow(r,actor);n++;}return {message:`${n} notification(s) marked read`};};
H['integrations.connect']=async({rec,input})=>{
 const patch:any={accountId:input.accountId,enabled:true,lastError:''};if(input.secret)patch.secret=input.secret;if(input.environment)patch.environment=input.environment;
 return {patch,status:'configured',activity:['Configured',input.environment||rec.payload.environment||''],message:'Credentials saved (secret is never shown again). Live provider verification needs Revere-owned, approved accounts.'};
};
H['integrations.test_connection']=async({rec})=>{
 const missing=[!rec.payload.accountId&&'Account ID',!rec.payload.secret&&'Secret'].filter(Boolean);
 if(missing.length)throw new HttpError(409,`Missing: ${missing.join(', ')}. Connect the integration first.`);
 return {data:view(`Connection check — ${rec.payload.name}`,[['Credentials','Present'],['Environment',rec.payload.environment||'sandbox'],['Live handshake','Not performed — provider adapter not installed/approved yet']])};
};
H['integrations.sync']=async()=>({message:'Sync adapter is not active for this provider, so no remote data was pulled.'});
H['integrations.rotate_secret']=async({input})=>({patch:{secret:input.secret},activity:['Secret rotated',''],message:'Secret rotated and stored (never displayed)'});
H['jobs.resolve']=async({input})=>({activity:['Resolved',input.note||'']});

const apiBase=()=>process.env.PUBLIC_API_URL||`http://localhost:${process.env.PORT||4000}`;
H['socialaccounts.oauth']=async({actor})=>{
 const {META_APP_ID:id,META_APP_SECRET:s,META_REDIRECT_URI:redirect}=process.env;
 if(!id||!s||!redirect)throw new HttpError(409,'Meta app is not configured. Set META_APP_ID, META_APP_SECRET and META_REDIRECT_URI in apps/api/.env (see README → Social Media Integration). Alternatively use “Connect Account” on an account with a System User access token, or demo mode.');
 const state=jwt.sign({uid:actor.id},process.env.JWT_SECRET||'dev-only-secret',{expiresIn:'10m'});
 const u=new URL('https://www.facebook.com/v21.0/dialog/oauth');u.searchParams.set('client_id',id);u.searchParams.set('redirect_uri',redirect);u.searchParams.set('state',state);u.searchParams.set('response_type','code');
 u.searchParams.set('scope','pages_show_list,pages_read_engagement,pages_manage_metadata,pages_messaging,leads_retrieval,instagram_basic,instagram_manage_messages,whatsapp_business_management,whatsapp_business_messaging,business_management');
 return {data:{url:u.toString()},message:'Opening Meta login. After you approve, the Pages / Instagram / WhatsApp numbers you manage appear below — press Connect on the ones Revere uses.'};
};
H['socialaccounts.connect']=async({rec,input,actor})=>{
 const platform=platformOfLabel(rec.payload.platform);
 const accountId=input.accountId||rec.payload.accountId;
 const patch:any={verifyToken:rec.payload.verifyToken||newVerifyToken(),lastError:''};
 if(accountId)patch.accountId=accountId;if(input.accessToken)patch.accessToken=input.accessToken;
 if(input.demoMode){
  await socialLog(platform,'info','connect',`${rec.payload.accountName} connected in demo mode`);
  return {patch:{...patch,accessToken:'',simulated:true,webhookStatus:'verified',permissionStatus:'Demo mode (no Meta call)',lastSync:nowIso()},status:'connected',activity:['Connected (demo mode)',''],message:'Connected in demo mode. Use “Send Test Event” to run the full flow. Nothing is sent to or received from Meta.'};
 }
 const token=input.accessToken||rec.payload.accessToken;
 if(!accountId)throw new HttpError(400,'Account / Page / Phone-number ID is required');
 if(!token)throw new HttpError(400,'An access token is required (or tick demo mode)');
 const fail=async(m:string)=>{await patchRow(rec,{...patch,webhookStatus:'error',lastError:m},actor,['Connect failed',m],'error');await socialLog(platform,'error','connect',m);throw new HttpError(502,`Could not connect: ${m}`);};
 try{await graph(`/${accountId}`,token,{query:{fields:'id,name'}});}catch(e:any){return fail(e.message);}
 let warn='';
 try{await subscribeAccount(platform,{accountId,pageId:rec.payload.pageId,wabaId:rec.payload.wabaId},token);patch.webhookStatus='subscribed';}catch(e:any){patch.webhookStatus='error';patch.lastError=e.message;warn=` Webhook subscription failed: ${e.message}`;}
 try{const p=await checkPermissions(platform,token);patch.permissionStatus=p.missing.length?`Missing: ${p.missing.join(', ')}`:'All required permissions granted';}catch{patch.permissionStatus='Could not verify (page/system tokens cannot list permissions)';}
 patch.lastSync=nowIso();patch.simulated=false;
 await socialLog(platform,'info','connect',`${rec.payload.accountName} connected${warn}`);
 return {patch,status:'connected',activity:['Connected',rec.payload.accountName],message:`Connected.${warn||' Now set the callback URL and verify token in the Meta App dashboard (see Webhook Status).'}`};
};
H['socialaccounts.disconnect']=async({rec})=>{await socialLog(platformOfLabel(rec.payload.platform),'info','disconnect',`${rec.payload.accountName} disconnected`);return {patch:{accessToken:'',webhookStatus:'not_subscribed',simulated:false},activity:['Disconnected','Access token removed'],message:'Disconnected. The stored access token was removed.'};};
H['socialaccounts.webhook_status']=async({rec})=>{
 const platform=platformOfLabel(rec.payload.platform);const rows:[string,any][]=[['Callback URL',`${apiBase()}/api/webhooks/${platform}`],['Verify token',rec.payload.verifyToken||'(generated on Connect)'],['Status',rec.payload.webhookStatus||'not_subscribed'],['Last event received',rec.payload.lastEventAt?String(rec.payload.lastEventAt).replace('T',' '):'never']];
 const token=rec.payload.accessToken;
 if(token&&!rec.payload.simulated&&rec.payload.pageId){try{const s=await graph(`/${rec.payload.pageId}/subscribed_apps`,token);rows.push(['Subscribed fields',(s.data||[]).flatMap((x:any)=>x.subscribed_fields||[]).join(', ')||'none']);}catch(e:any){rows.push(['Subscription check',e.message]);}}
 rows.push(['Setup','In Meta App Dashboard → Webhooks, paste the Callback URL and Verify token, then subscribe the object/fields for this product. The URL must be public HTTPS.']);
 return {data:view(`Webhook — ${rec.payload.accountName}`,rows)};
};
H['socialaccounts.verify_permissions']=async({rec})=>{
 const platform=platformOfLabel(rec.payload.platform);
 if(rec.payload.simulated)return {patch:{permissionStatus:'Demo mode (no Meta call)'},data:view('Permissions',[['Mode','Demo — permissions are not checked against Meta']])};
 if(!rec.payload.accessToken)throw new HttpError(409,'Connect the account (with an access token) first');
 const p=await checkPermissions(platform,rec.payload.accessToken);const text=p.missing.length?`Missing: ${p.missing.join(', ')}`:'All required permissions granted';
 return {patch:{permissionStatus:text},data:view('Permissions',[['Granted',p.granted.join(', ')||'none'],['Missing',p.missing.join(', ')||'none']]),message:text};
};
H['socialaccounts.sync_now']=async({rec})=>{
 if(rec.payload.simulated)return {patch:{lastSync:nowIso()},message:'Demo mode: marked as synced.'};
 await graph(`/${rec.payload.accountId}`,rec.payload.accessToken||'',{query:{fields:'id'}});
 return {patch:{lastSync:nowIso()},message:'Account reachable and token valid. New leads/messages arrive by webhook in real time.'};
};
H['socialaccounts.test_event']=async({rec})=>{
 const platform=platformOfLabel(rec.payload.platform);
 const r=await handleWebhook(platform,buildTestPayload(platform,rec),{signatureValid:true,simulated:true});
 if(r.failed)throw new HttpError(500,'The test event failed — see Integration Logs.');
 const kinds=r.created.map(c=>c.type==='lead'?'lead':'conversation');
 return {patch:{lastEventAt:nowIso()},created:r.created.map(c=>({resource:c.type==='lead'?'leads':'conversations',id:c.id})),message:r.duplicates?'Duplicate test event ignored.':`Test event processed through the live pipeline: ${[...new Set(kinds)].join(' + ')} created (marked as test). Check ${platform==='facebook'?'Social Leads':'Unified Inbox'}.`};
};
H['socialaccounts.rotate_verify']=async()=>{const t=newVerifyToken();return {patch:{verifyToken:t,webhookStatus:'not_subscribed'},data:view('New verify token',[['Verify token',t],['Next','Update it in the Meta App dashboard (Webhooks → Edit subscription) and re-verify.']]),message:'New verify token generated'};};

const approvalKeys=['approve','reject','approve_closing','finalize','verify','process','confirm'];
export const permissionFor=(def:ActionDef)=>def.client==='export'?'export':def.client==='print'?'print':approvalKeys.includes(def.key)?'approve':['invite','assign_role','assign_branch','reset_access','disable','enable'].includes(def.key)?'manage':def.key==='archive'?'archive':def.scope==='page'&&['open','reconcile','create'].includes(def.key)?'create':'edit';
function interpolate(t:string,input:any,rec:Row|null){return t.replace(/\$(\w+)/g,(_,k)=>String(input[k]??rec?.payload[k]??''));}
export async function runAction(key:string,id:string|null,actionKey:string,raw:any,actor:Actor){
 checkUploads(raw);
 const r=res(key);const def=r.actions.find(a=>a.key===actionKey);if(!def)throw new HttpError(404,`Unknown action "${actionKey}"`);
 if(def.roles&&!def.roles.includes(actor.role)&&actor.role!=='super_admin')throw new HttpError(403,`"${def.label}" is restricted to: ${def.roles.join(', ')}`);
 let rec:Row|null=null;
 if(def.scope==='row'){rec=await loadOne(key,String(id),actor);if(!rec)throw new HttpError(404,'Record not found');
  if(def.from&&!def.from.includes(rec.status))throw new HttpError(409,`"${def.label}" is not available while the record is ${rec.status.replace(/_/g,' ')}`);
  // a colleague's note or prescription can be printed (and a prescription handed out), but not changed or signed
  if(notDoctorsOwn(key,rec,actor)&&!['print','dispense'].includes(actionKey))throw new HttpError(403,`This ${r.singular.toLowerCase()} was written by ${rec.payload.doctor}. Only they can change or sign it.`);}
 await loadOptionOverrides();
 const input=validate({fields:def.inputs||[],key},raw||{},{system:true});
 const h=H[`${key}.${actionKey}`]||H[`*.${actionKey}`];
 const out:any=(h?await h({rec:rec as Row,input,actor,def}):{})||{};
 let status=out.status;let patch=out.patch||{};
 if(def.to&&!status)status=def.to;
 if(def.set)for(const [k,v] of Object.entries(def.set)){if(!(k in patch))patch[k]=v.startsWith('$')?input[v.slice(1)]:v;}
 for(const k of Object.keys(patch))if(patch[k]===undefined)delete patch[k];
 let record:Row|null=null;
 if(rec){
  const fresh=await loadOne(key,rec.id,actor);if(fresh)rec=fresh;
  const act:[string,string?]=out.activity||[def.label,def.note?interpolate(def.note,input,rec):''];
  const before=rec.status;
  record=await patchRow(rec,patch,actor,act,status||undefined);
  if(['appointments','payments','encounters','invoices'].includes(key))await syncJourney(key,record,before,actor);
  await audit(actor.id,actor.branchId,`ACTION:${actionKey}`,key,rec.id,{from:before,to:record.status,input:Object.fromEntries(Object.entries(input).filter(([k])=>!/secret|password/i.test(k)))});
  if(actionKey==='assign'){const to=Object.values(input)[0];if(to)await notify(actor,String(to),`${r.singular} assigned`,String(rec.payload[r.titleField]||''),'assignment');}
 }else await audit(actor.id,actor.branchId,`ACTION:${actionKey}`,key,null,{});
 return {ok:true,message:out.message||`${def.label} done`,record:record?maskRow(r,record):null,created:out.created||[],data:out.data||null};
}
export async function bulkAction(key:string,ids:string[],actionKey:string,raw:any,actor:Actor){
 const results:{id:string;ok:boolean;message:string}[]=[];
 for(const id of ids.slice(0,200)){try{const r=await itemTx({m:key,id,a:actionKey},()=>runAction(key,id,actionKey,raw,actor));results.push({id,ok:true,message:r.message});}catch(e:any){results.push({id,ok:false,message:e.message});}}
 return {ok:results.filter(r=>r.ok).length,failed:results.filter(r=>!r.ok).length,results};
}

