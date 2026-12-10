// Purchase order → Send: the order goes to the supplier by email, the same way an invoice goes to a client
// (invoicesend.service):
//  • When the clinic's email is connected (Setup → Organization Setup → Clinic email, or SMTP_* in .env) the CRM sends
//    it by itself from that address, with the purchase order PDF attached.
//  • Until then a new Gmail email opens on the staff computer with the order written in and the supplier's own link to
//    the PDF (/api/public/purchaseorders/…); staff press Send there, and this records it.
// The quantities may be changed in the Send popup first; they are saved with the order.
import {randomBytes} from 'crypto';
import {Actor,Row,loadOne} from './store';
import {HttpError,money,nowIso} from './record.service';
import {find,patchRow,logDelivery} from './hooks.service';
import {getOrg} from './orgsettings';
import {mailConfig,mailError,mailFrom,mailTransport,plainAddress} from './mail.service';
import {CSS,dmy,dmyT,esc,logoSrc,taka} from './invoicedoc.service';
import {localOnly} from './invoicesend.service';
import {htmlToPdf} from './pdf.service';

const lc=(v:any)=>String(v??'').trim().toLowerCase();
const same=(a:any,b:any)=>lc(a)!==''&&lc(a)===lc(b);
const isEmail=(v:string)=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const who=(a:Actor)=>a.name||a.email||'';
export const poFileName=(no:any)=>`${String(no||'purchase-order').replace(/[^A-Za-z0-9._-]+/g,'-')}.pdf`;
const linesOf=(p:Record<string,any>)=>(Array.isArray(p.lines)?p.lines:[]).filter((l:any)=>Number(l.quantity)>0);
const totalOf=(lines:any[])=>money(lines.reduce((s,l)=>s+Number(l.quantity)*Number(l.unitCost||0),0));

async function supplierOf(name:any){const r=await find('suppliers',x=>same(x.payload.name,name));return (r?.payload||{}) as Record<string,any>;}
async function loadPo(actor:Actor,id:string){const row=await loadOne('purchaseorders',id,actor);if(!row)throw new HttpError(404,'Order not found');return row;}

// the purchase order as a document (the same as Print in the web app: apps/web/src/lib/printDoc.ts → printPurchaseOrder),
// signed by the staff member who sends it
export async function purchaseOrderHtml(po:Row,sup:Record<string,any>,by:string):Promise<string>{
 const p=po.payload;const org=await getOrg();const logo=await logoSrc(String(org.org_logo||''));const name=String(org.org_name||'');
 const lines=linesOf(p);const at=dmyT(new Date().toISOString());
 const header=`<div class="top"><div><div class="brand">${logo?`<img src="${logo}" alt=""/>`:''}<div><h1>${esc(name.split(' ')[0].toUpperCase())}</h1><small>${esc(name.split(' ').slice(1).join(' '))}${org.org_tagline?` · ${esc(org.org_tagline)}`:''}</small></div></div>
 <div class="org">${[org.org_address,[org.org_phone,org.org_email].filter(Boolean).join(' · '),org.org_website].filter(Boolean).map(esc).join('<br/>')}</div></div>
 <div class="doc"><h2>PURCHASE ORDER</h2><p><b>${esc(p.poNumber)}</b></p><p>Date: <b>${dmy(p.orderDate||po.created_at)}</b></p>${p.expectedDate?`<p>Needed by: <b>${dmy(p.expectedDate)}</b></p>`:''}</div></div>`;
 const body=`${header}
 <div class="meta"><div><div class="lbl">Supplier</div><p><b style="font-size:15px">${esc(p.supplier)}</b></p>${[sup.contactPerson,sup.phone,sup.email,sup.address].filter(Boolean).map(v=>`<p>${esc(v)}</p>`).join('')}${sup.paymentTerms?`<p>Payment terms: <b>${esc(sup.paymentTerms)}</b></p>`:''}</div>
 <div><div class="lbl">Deliver to</div><p><b style="font-size:15px">${esc(name)}</b></p>${[org.org_address,org.org_phone,org.org_email].filter(Boolean).map(v=>`<p>${esc(v)}</p>`).join('')}</div></div>
 <table class="items"><thead><tr><th style="width:34px">#</th><th>Product</th><th class="r">Qty</th><th class="r">Unit cost</th><th class="r">Amount</th></tr></thead><tbody>
 ${lines.length?lines.map((l:any,i:number)=>`<tr><td>${i+1}</td><td><b>${esc(l.product)}</b></td><td class="r">${esc(l.quantity)}</td><td class="r">${taka(l.unitCost)}</td><td class="r">${taka(Number(l.quantity)*Number(l.unitCost||0))}</td></tr>`).join(''):'<tr><td colspan="5" style="text-align:center;color:#66757a;padding:22px">No products on this order.</td></tr>'}</tbody></table>
 <div class="tot"><div></div><table><tr class="grand"><td>Total</td><td>${taka(totalOf(lines))}</td></tr></table></div>
 ${p.notes?`<div class="note"><b>Notes:</b> ${esc(p.notes)}</div>`:''}
 <div class="sign"><div>Supplier signature</div><div class="auth">${by?`<span class="who"><b>${esc(by)}</b><br/>${esc(at)}</span>`:''}Authorised signature</div></div>
 <div class="foot"><b>Please confirm this order and the delivery date.</b><br/>This is a computer-generated document from ${esc(name||'the clinic')}.</div>`;
 return `<!doctype html><html><head><meta charset="utf-8"><title>Purchase order ${esc(p.poNumber)}</title><style>${CSS}</style></head><body>${body}</body></html>`;
}

// the message, short like an invoice's (invoicesend.service → textOf): the PDF carries the items and amounts
function textOf(p:Record<string,any>,sup:Record<string,any>,org:Record<string,string>,link=''){
 const clinic=org.org_name||'our clinic';
 const intro=link?`Purchase order ${p.poNumber} from ${clinic} is ready. You can open the PDF here:\n${link}`:`Please find attached purchase order ${p.poNumber} from ${clinic}.`;
 return [`Dear ${sup.contactPerson||p.supplier},`,'',intro,'',`Thank you for working with ${clinic}.`].join('\n');
}

// what Send will do for this order, without sending anything: send it by itself from the clinic's email, or open Gmail.
// base: this API's address as the supplier can reach it (PUBLIC_API_URL), for the PDF link of the other way
export async function poSendPlan(actor:Actor,id:string,base:string){
 const row=await loadPo(actor,id);const sup=await supplierOf(row.payload.supplier);const cfg=await mailConfig();
 return {to:String(sup.email||'').trim(),contact:String(sup.contactPerson||''),auto:!!cfg,via:cfg?plainAddress(cfg.from):'',file:poFileName(row.payload.poNumber),local:!cfg&&localOnly(base)};
}

// the order's items as set in the Send popup: input.lines = [{from, product, quantity}], where from is the line of the
// order it was (missing for an item added there). The cost of an added item comes from its product record; an item
// that was already (partly) received cannot be taken off or set below what came.
async function newLines(p:Record<string,any>,input:Record<string,any>){
 const old:any[]=Array.isArray(p.lines)?p.lines:[];
 if(!Array.isArray(input.lines))throw new HttpError(400,'Send the order’s items.');
 if(input.lines.length>200)throw new HttpError(400,'An order can have at most 200 items.');
 const changed=()=>new HttpError(409,'This order changed while it was open. Close it and open it again.');
 const lines:any[]=[];const changes:string[]=[];const used=new Set<number>();const names=new Set<string>();
 for(const x of input.lines as any[]){
  const n=Number(x?.quantity);const name=String(x?.product||'').trim();
  if(!name)throw new HttpError(400,'Choose a product for each new item, or remove it.');
  if(!Number.isInteger(n)||n<1||n>100000)throw new HttpError(400,`The quantity of ${name} must be a whole number from 1.`);
  if(names.has(lc(name)))throw new HttpError(400,`${name} is on the order twice.`);names.add(lc(name));
  if(x.from!==null&&x.from!==undefined){
   const i=Number(x.from);const l=old[i];if(!Number.isInteger(i)||!l||used.has(i)||!same(l.product,name))throw changed();used.add(i);
   const got=Number(l.received)||0;if(n<got)throw new HttpError(400,`${l.product}: ${got} are already received, so the quantity cannot be less than ${got}.`);
   if(n!==Number(l.quantity))changes.push(`${l.product} ${l.quantity} → ${n}`);
   lines.push({...l,quantity:n});
  }else{
   const prod=await find('products',r=>r.status==='active'&&same(r.payload.name,name));
   if(!prod)throw new HttpError(400,`${name} is not an active product.`);
   lines.push({product:String(prod.payload.name),quantity:n,unitCost:money(Number(prod.payload.unitCost)||0),received:0});changes.push(`${prod.payload.name} × ${n} added`);
  }
 }
 old.forEach((l,i)=>{if(used.has(i))return;
  if(Number(l.received)>0)throw new HttpError(400,`${l.product} is already received, so it cannot be taken off the order.`);
  changes.push(`${l.product} removed`);});
 if(!lines.length)throw new HttpError(400,'Keep at least one item on the order.');
 return {lines,changes};
}

// save the items from the Send popup, then send: by itself with the PDF attached, or return the Gmail message
export async function sendPurchaseOrder(actor:Actor,id:string,input:Record<string,any>,base:string){
 const row=await loadPo(actor,id);const p=row.payload;
 if(['cancelled','received','archived'].includes(row.status))throw new HttpError(409,`A ${row.status} order cannot be sent.`);
 const sup=await supplierOf(p.supplier);const to=String(sup.email||'').trim();
 if(!isEmail(to))throw new HttpError(409,`${p.supplier} has no email address. Add one under Suppliers first.`);
 const {lines,changes}=await newLines(p,input);
 const next={...p,lines,total:totalOf(lines)};const org=await getOrg();const clinic=org.org_name||'our clinic';
 const file=poFileName(p.poNumber);const subject=`Purchase order ${p.poNumber} from ${clinic}`;
 const changed=changes.length?` · changed: ${changes.join(', ')}`:'';const status=row.status==='approved'?'ordered':undefined;
 const cfg=await mailConfig();
 if(cfg){
  // the CRM sends it by itself from the clinic's email, with the PDF attached; nothing is saved unless it went out
  let pdf:Buffer;try{pdf=await htmlToPdf(await purchaseOrderHtml({...row,payload:next},sup,who(actor)));}catch(e:any){throw e instanceof HttpError&&e.status!==503?e:new HttpError(500,String(e?.message||e));}
  const via=plainAddress(cfg.from);const text=textOf(next,sup,org);
  const contact=[org.org_address,[org.org_phone,org.org_email].filter(Boolean).join(' · ')].filter(Boolean).map(esc).join('<br/>');
  const html=`<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;line-height:1.55;color:#1f2d33">
<p>Dear ${esc(sup.contactPerson||p.supplier)},</p><p>Please find attached purchase order <b>${esc(p.poNumber)}</b> from ${esc(clinic)}.</p>
<p>Thank you for working with ${esc(clinic)}.</p>${contact?`<p style="color:#66757a;font-size:12.5px">${contact}</p>`:''}</div>`;
  let providerId='';
  try{const info=await mailTransport(cfg).sendMail({from:mailFrom(cfg,clinic),to,replyTo:org.org_email&&!same(org.org_email,via)?org.org_email:undefined,subject,text,html,
    attachments:[{filename:file,content:pdf,contentType:'application/pdf'}]});providerId=String(info.messageId||'');}
  catch(e:any){const m=mailError(e,cfg).split('\n')[0].slice(0,250);await logDelivery(actor,'Email',to,`${subject} (${file})`,`The email could not be sent: ${m}`,'failed');throw new HttpError(502,`The email could not be sent: ${m}`);}
  await logDelivery(actor,'Email',to,`${subject} (${file})`,'','delivered',providerId);
  await patchRow(row,{lines,total:next.total,emailedAt:nowIso()},actor,['Sent to supplier',`Email to ${to} · ${file} attached${changed}`],status);
  return {sent:true,to,via,file,subject,text:'',link:''};
 }
 // not connected: the supplier's own link to the PDF (no login, the long random key is the only way in), for a new Gmail email
 let token=String(p.shareToken||'');if(!/^[a-f0-9]{32}$/.test(token))token=randomBytes(16).toString('hex');
 const link=`${base.replace(/\/+$/,'')}/api/public/purchaseorders/${token}/${file}`;
 await logDelivery(actor,'Email',to,`${subject} (link to ${file})`,`Opened in a new Gmail email on the staff computer with the order and the link to ${file}, to be sent from there.`,'queued');
 await patchRow(row,{lines,total:next.total,emailedAt:nowIso(),shareToken:token,lastSentBy:who(actor)},actor,['Sent to supplier',`Gmail to ${to} · link to ${file}${changed}`],status);
 return {sent:false,to,via:'',file,subject,text:textOf(next,sup,org,link),link};
}

// the PDF behind the link in a purchase order email (/api/public/purchaseorders/<key>/<file>.pdf): no login, the
// 32-character key is the only way in
export async function publicPurchaseOrderPdf(token:string){
 if(!/^[a-f0-9]{32}$/.test(token))throw new HttpError(404,'This order link is not valid.');
 const po=await find('purchaseorders',r=>r.payload.shareToken===token);
 if(!po||['cancelled','archived'].includes(po.status))throw new HttpError(404,'This order link is not valid.');
 return {fileName:poFileName(po.payload.poNumber),pdf:await htmlToPdf(await purchaseOrderHtml(po,await supplierOf(po.payload.supplier),String(po.payload.lastSentBy||'')))};
}
