// Low-stock → supplier email. Admin sets "reorder level" (and optionally "order quantity") on each product;
// when stock falls to or below that level the system groups the products by supplier and emails each supplier.
import nodemailer from 'nodemailer';
import {Actor,Row} from './store';
import {HttpError,nowIso} from './record.service';
import {SYSTEM,sys,find,findAll,patchRow} from './hooks.service';

const lc=(v:any)=>String(v??'').trim().toLowerCase();
const same=(a:any,b:any)=>lc(a)!==''&&lc(a)===lc(b);
const num=(v:any)=>Number(v)||0;
const COOLDOWN_DAYS_DEFAULT=3;

// ── settings (stored as ordinary "settings" records so admins can change them without touching files)
const setting=async(key:string)=>(await find('settings',r=>r.payload.key===key))?.payload.value;
async function putSetting(key:string,value:string,actor:Actor,description=''){
 const s=await find('settings',r=>r.payload.key===key);
 if(s)await patchRow(s,{value},actor,['Updated',`${key} = ${value}`]);
 else await sys('settings',{key,value,group:'organization',description},'active',actor);
}
export const autoEmailOn=async()=>String((await setting('auto_reorder_email'))||'on').toLowerCase()!=='off';
export const setAutoEmail=(on:boolean,actor:Actor)=>putSetting('auto_reorder_email',on?'on':'off',actor,'Automatically email suppliers when products reach their reorder level');

async function smtpConfig(){
 const host=process.env.SMTP_HOST||String((await setting('smtp_host'))||'');
 if(!host)return null;
 return {host,port:num(process.env.SMTP_PORT||(await setting('smtp_port')))||587,user:process.env.SMTP_USER||String((await setting('smtp_user'))||''),pass:process.env.SMTP_PASS||String((await setting('smtp_pass'))||''),
  from:process.env.SMTP_FROM||String((await setting('smtp_from'))||'')||process.env.SMTP_USER||'no-reply@revere.local'};
}
export const emailConfigured=async()=>!!(await smtpConfig());

// ── what is low
export const orderQty=(p:Row)=>{const q=num(p.payload.reorderQty);if(q>0)return q;const lvl=num(p.payload.reorderLevel);return Math.max(lvl*2-num(p.payload.quantity),lvl,1);};
const isLow=(p:Row)=>p.status!=='archived'&&num(p.payload.reorderLevel)>0&&num(p.payload.quantity)<=num(p.payload.reorderLevel);

export async function overview(){
 const [products,suppliers,reqs,autoOn,smtp]=await Promise.all([findAll('products',isLow),findAll('suppliers',r=>r.status!=='archived'),findAll('reorderrequests'),autoEmailOn(),emailConfigured()]);
 const cooldown=(num(await setting('reorder_cooldown_days'))||COOLDOWN_DAYS_DEFAULT)*864e5;
 const groups=new Map<string,any>();
 for(const p of products){
  const name=String(p.payload.supplier||'').trim()||'No supplier set';
  if(!groups.has(name)){const s=suppliers.find(x=>same(x.payload.name,name));
   const last=reqs.filter(r=>same(r.payload.supplier,name)).sort((a,b)=>String(b.payload.sentAt).localeCompare(String(a.payload.sentAt)))[0];
   groups.set(name,{supplier:name,known:!!s,email:s?String(s.payload.email||''):'',contact:s?String(s.payload.contactPerson||''):'',lastEmailAt:last?String(last.payload.sentAt):'',lastStatus:last?.status||'',items:[]});}
  const last=String(p.payload.lastReorderAt||'');
  groups.get(name).items.push({id:p.id,name:p.payload.name,sku:p.payload.sku,unit:p.payload.unit||'',quantity:num(p.payload.quantity),reorderLevel:num(p.payload.reorderLevel),reorderQty:num(p.payload.reorderQty),orderQty:orderQty(p),
   lastReorderAt:last,waiting:!!last&&Date.now()-Date.parse(last)<cooldown,out:num(p.payload.quantity)<=0});
 }
 const list=[...groups.values()].map(g=>({...g,items:g.items.sort((a:any,b:any)=>(a.quantity/(a.reorderLevel||1))-(b.quantity/(b.reorderLevel||1))),pending:g.items.filter((i:any)=>!i.waiting).length})).sort((a:any,b:any)=>b.pending-a.pending||a.supplier.localeCompare(b.supplier));
 return {autoEmail:autoOn,emailConfigured:smtp,cooldownDays:cooldown/864e5,lowCount:products.length,outCount:products.filter(p=>num(p.payload.quantity)<=0).length,suppliers:list,
  lastRun:String((await setting('reorder_last_run'))||'')};
}

// ── email text
const esc=(s:any)=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c] as string));
function compose(supplier:string,contact:string,items:{name:string;sku:string;unit:string;quantity:number;orderQty:number}[]){
 const subject=`Restock request — ${items.length} item${items.length===1?'':'s'} (Revere Aesthetic & Wellness Clinic)`;
 const lines=items.map(i=>`• ${i.name}${i.sku?` (SKU ${i.sku})`:''} — please supply ${i.orderQty}${i.unit?` ${i.unit}`:''} (we have ${i.quantity} left)`);
 const text=`Dear ${contact||supplier},\n\nThe following products are running low at our clinic. Please confirm availability, price and delivery date:\n\n${lines.join('\n')}\n\nThank you,\nRevere Aesthetic & Wellness Clinic`;
 const html=`<p>Dear ${esc(contact||supplier)},</p><p>The following products are running low at our clinic. Please confirm availability, price and delivery date:</p>
<table cellpadding="8" cellspacing="0" style="border-collapse:collapse;border:1px solid #ddd;font-family:Arial,sans-serif;font-size:14px"><tr style="background:#f3f5f5;text-align:left"><th>Product</th><th>SKU</th><th>We have</th><th>Please supply</th></tr>
${items.map(i=>`<tr style="border-top:1px solid #ddd"><td>${esc(i.name)}</td><td>${esc(i.sku)}</td><td>${i.quantity}</td><td><b>${i.orderQty}${i.unit?` ${esc(i.unit)}`:''}</b></td></tr>`).join('')}</table>
<p>Thank you,<br/>Revere Aesthetic &amp; Wellness Clinic</p>`;
 return {subject,text,html,lines};
}

// ── send one supplier's request
export async function sendToSupplier(supplier:string,actor:Actor,trigger:'auto'|'manual',force=false){
 const ov=await overview();const g=ov.suppliers.find((x:any)=>same(x.supplier,supplier));
 if(!g)return {supplier,status:'skipped',reason:'Nothing is low for this supplier'};
 if(g.supplier==='No supplier set')return {supplier,status:'skipped',reason:'These products have no supplier. Set one on each product.'};
 const items=g.items.filter((i:any)=>force||!i.waiting);
 if(!items.length)return {supplier,status:'skipped',reason:`Already emailed within ${ov.cooldownDays} days`};
 const mail=compose(g.supplier,g.contact,items);
 let status:'sent'|'queued'|'failed'='queued';let error='';
 if(!g.email){status='failed';error='No email address on file for this supplier. Add one in Suppliers.';}
 else{
  const cfg=await smtpConfig();
  if(cfg){
   try{
    const tr=nodemailer.createTransport({host:cfg.host,port:cfg.port,secure:cfg.port===465,auth:cfg.user?{user:cfg.user,pass:cfg.pass}:undefined});
    await tr.sendMail({from:cfg.from,to:g.email,subject:mail.subject,text:mail.text,html:mail.html});status='sent';
   }catch(e:any){status='failed';error=String(e?.message||e).slice(0,300);}
  }else{status='queued';error='Email is not set up yet (no SMTP settings), so this was saved but not sent.';}
 }
 const rec=await sys('reorderrequests',{supplier:g.supplier,email:g.email,subject:mail.subject,items:mail.lines.join('\n'),itemCount:items.length,trigger,sentAt:nowIso(),error,by:actor.email||actor.id},status,actor);
 if(status!=='failed'){for(const i of items){const p=await find('products',r=>r.id===i.id);if(p)await patchRow(p,{lastReorderAt:nowIso()},SYSTEM,['Restock requested',`${g.supplier} · ${i.orderQty}`]);}}
 return {supplier:g.supplier,status,error,items:items.length,id:rec.id};
}

export async function sendAll(actor:Actor,trigger:'auto'|'manual',force=false){
 const ov=await overview();const out:any[]=[];
 for(const g of ov.suppliers){if(g.supplier==='No supplier set'||(trigger==='auto'&&!g.email))continue;out.push(await sendToSupplier(g.supplier,actor,trigger,force));}
 return out;
}

// ── background check (called on a timer)
export async function runAuto(){
 if(!(await autoEmailOn()))return [];
 const out=await sendAll(SYSTEM,'auto',false);
 await putSetting('reorder_last_run',nowIso(),SYSTEM,'Last time the automatic low-stock check ran');
 return out;
}
void HttpError;
