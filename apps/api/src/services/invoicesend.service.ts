// Invoice → Send by Email or WhatsApp: the invoice PDF (same layout as Print) with a short "Dear …" message.
//  • The CRM sends it by itself, with the PDF file attached: email from the clinic's own email account (Setup →
//    Organization Setup → Clinic email, or SMTP_* in .env; an admin can also connect it right from Send), WhatsApp from
//    the clinic's WhatsApp Business number (Settings → Social Channels, Meta Cloud API). WhatsApp allows a free message
//    only within 24 hours of the client's last message; otherwise only an approved template (WHATSAPP_INVOICE_TEMPLATE:
//    a Document header, and a body with {{1}} client name, {{2}} invoice number, {{3}} total).
//  • A web page cannot put a file into WhatsApp or Gmail on the staff computer, so until one of those is connected the
//    PDF cannot be attached. Staff can still open WhatsApp / a new email with a message that holds the client's own link
//    to the PDF (/api/public/invoices/…); POST /invoices/:id/share records that.
import {randomBytes} from 'crypto';
import {Actor,Row,loadOne} from './store';
import {HttpError,normalizePhone,nowIso,res} from './record.service';
import {find,findAll,patchRow,logDelivery} from './hooks.service';
import {getOrg} from './orgsettings';
import {mailConfig,mailError,mailFrom,mailTransport,plainAddress} from './mail.service';
import {graph,graphUpload} from './social.service';
import {invoiceHtml,invoiceFileName,taka} from './invoicedoc.service';
import {htmlToPdf} from './pdf.service';

type Channel='Email'|'WhatsApp';
export type InvoiceMessage={channel:Channel;to:string;name:string;invoiceNo:string;file:string;subject:string;text:string};
type Composed={msg:InvoiceMessage;org:Record<string,string>;clinic:string;p:Record<string,any>};
// why the PDF cannot be attached: 'email' the clinic's email is not connected, 'whatsapp' no WhatsApp Business number,
// 'window' the client's 24 hours on WhatsApp are over and there is no approved template
type Setup=''|'email'|'whatsapp'|'window';
const ADMINS=['super_admin','clinic_admin'];
const lc=(v:any)=>String(v??'').trim().toLowerCase();
const same=(a:any,b:any)=>lc(a)!==''&&lc(a)===lc(b);
const esc=(v:any)=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const WA_LABELS=['WhatsApp Business','WhatsApp'];
const who=(a:Actor)=>a.name||a.email||'';

// the client's email address or phone number: their customer record first, then lead, then patient
async function contactOf(name:string,channel:Channel){
 for(const key of ['customers','leads','patients']){
  const r=await find(key,x=>same(x.payload.name,name));const v=r?String((channel==='Email'?r.payload.email:r.payload.phone)||'').trim():'';
  if(v)return v;
 }
 return '';
}

async function loadInvoice(actor:Actor,id:string){const inv=await loadOne('invoices',id,actor);if(!inv)throw new HttpError(404,'Invoice not found');return inv;}

// the message. The PDF carries the amounts, so the message only says it is attached (or, without it, where to open it).
function textOf(c:Composed,link=''){
 const {p,clinic}=c;
 const intro=link?`Your invoice ${p.invoiceNo} from ${clinic} is ready. You can open the PDF here:\n${link}`:`Please find attached your invoice ${p.invoiceNo} from ${clinic}.`;
 return [`Dear ${p.customer},`,'',intro,'',`Thank you for choosing ${clinic}.`].join('\n');
}

// who it goes to and what it says
async function compose(inv:Row,channel:string):Promise<Composed>{
 if(channel!=='WhatsApp'&&channel!=='Email')throw new HttpError(400,'Choose WhatsApp or Email');
 const def=res('invoices').actions.find(a=>a.key==='send');
 if(def?.from&&!def.from.includes(inv.status))throw new HttpError(409,inv.status==='draft'?'Finalize the invoice before sending it.':`An invoice that is ${inv.status.replace(/_/g,' ')} cannot be sent.`);
 const p=inv.payload;const raw=await contactOf(p.customer,channel);
 if(!raw)throw new HttpError(409,`${p.customer} has no ${channel==='Email'?'email address':'phone number'} on file. Add it to their profile first.`);
 const org=await getOrg();const clinic=org.org_name||'our clinic';
 const c:Composed={org,clinic,p,msg:{channel,to:channel==='Email'?raw:normalizePhone(raw),name:String(p.customer||''),invoiceNo:String(p.invoiceNo||''),
  file:invoiceFileName(p.invoiceNo),subject:`Invoice ${p.invoiceNo} from ${clinic}`,text:''}};
 c.msg.text=textOf(c);
 return c;
}

// can WhatsApp send this by itself? Needs a real connected number, and an open 24-hour window or an approved template
type WaRoute={ok:false;setup:'whatsapp'|'window';reason:string}|{ok:true;acct:Row;digits:string;open:boolean;template:string};
async function whatsappRoute(to:string,name:string):Promise<WaRoute>{
 const acct=(await findAll('socialaccounts',r=>WA_LABELS.includes(r.payload.platform)&&r.status==='connected')).find(a=>!a.payload.simulated&&a.payload.accessToken&&a.payload.accountId);
 if(!acct)return {ok:false,setup:'whatsapp',reason:'WhatsApp can attach the PDF only when it is sent from the clinic’s WhatsApp Business number, and none is connected yet (Settings → Social Channels).'};
 const digits=to.replace(/\D/g,'');
 const conv=await find('conversations',r=>r.payload.channel==='WhatsApp'&&String(r.payload.platformUserId||'').replace(/\D/g,'')===digits);
 // the window end is saved in UTC without a zone ("2026-12-10T04:21")
 const until=String(conv?.payload.windowExpiresAt||'');const open=!!until&&Date.parse(until.length===16?`${until}:00Z`:until)>Date.now();
 const template=String(process.env.WHATSAPP_INVOICE_TEMPLATE||'').trim();
 if(!open&&!template)return {ok:false,setup:'window',reason:`WhatsApp Business can send the PDF to ${name} only within 24 hours of their last WhatsApp message, or with an approved invoice template (none is set up yet).`};
 return {ok:true,acct,digits,open,template};
}

// can the CRM attach the PDF and send it by itself right now, and from which email address
async function route(msg:InvoiceMessage):Promise<{setup:Setup;reason:string;via:string}>{
 if(msg.channel==='Email'){const cfg=await mailConfig();
  return cfg?{setup:'',reason:'',via:plainAddress(cfg.from)}:{setup:'email',reason:'The clinic’s email is not connected yet, so the PDF cannot be attached.',via:''};}
 const r=await whatsappRoute(msg.to,msg.name);return r.ok?{setup:'',reason:'',via:''}:{setup:r.setup,reason:r.reason,via:''};
}

async function makePdf(inv:Row,actor:Actor){
 // a 503 would make the web app think the server is offline
 try{return await htmlToPdf(await invoiceHtml(inv,actor));}catch(e:any){throw e instanceof HttpError&&e.status!==503?e:new HttpError(500,String(e?.message||e));}
}

// the client's own link to the invoice PDF: no login, the long random key in it is the only way in.
// The same key as the payment link (/pay/…), made once per invoice.
async function pdfLink(inv:Row,actor:Actor,base:string){
 let token=String(inv.payload.payToken||'');
 if(!/^[a-f0-9]{32}$/.test(token)){token=randomBytes(16).toString('hex');await patchRow(inv,{payToken:token},actor);}
 return `${base.replace(/\/+$/,'')}/api/public/invoices/${token}/${invoiceFileName(inv.payload.invoiceNo)}`;
}
// a link the client's phone cannot open (this computer or the clinic's own network)
export const localOnly=(url:string)=>{try{const h=new URL(url).hostname.replace(/^\[|\]$/g,'');return /^(localhost|127\.|0\.0\.0\.0$|::1$|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)||h.endsWith('.local');}catch{return true;}};

// send it now with the PDF attached, through the clinic's own email or WhatsApp Business number; the invoice is not changed here
export async function deliverInvoice(actor:Actor,inv:Row,channel:string):Promise<InvoiceMessage&{via:string}>{
 const c=await compose(inv,channel);const {msg,org,clinic,p}=c;
 const failed=async(why:string,label:string)=>{const m=why.split('\n')[0].slice(0,250);
  await logDelivery(actor,msg.channel,msg.to,`${msg.subject} (${msg.file})`,`${label}: ${m}`,'failed');return new HttpError(502,`${label}: ${m}`);};
 let providerId='',via='';
 if(msg.channel==='Email'){
  const cfg=await mailConfig();if(!cfg)throw new HttpError(409,'The clinic’s email is not connected yet. An admin can connect it in Setup → Organization Setup → Clinic email.');
  const pdf=await makePdf(inv,actor);via=plainAddress(cfg.from);
  const contact=[org.org_address,[org.org_phone,org.org_email].filter(Boolean).join(' · '),org.org_website].filter(Boolean).map(esc).join('<br/>');
  const html=`<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;line-height:1.55;color:#1f2d33">
<p>Dear ${esc(msg.name)},</p><p>Please find attached your invoice <b>${esc(msg.invoiceNo)}</b> from ${esc(clinic)}.</p>
<p>Thank you for choosing ${esc(clinic)}.</p>${contact?`<p style="color:#66757a;font-size:12.5px">${contact}</p>`:''}</div>`;
  try{
   const info=await mailTransport(cfg).sendMail({from:mailFrom(cfg,clinic),to:msg.to,replyTo:org.org_email&&!same(org.org_email,via)?org.org_email:undefined,subject:msg.subject,text:msg.text,html,
    attachments:[{filename:msg.file,content:pdf,contentType:'application/pdf'}]});
   providerId=String(info.messageId||'');
  }catch(e:any){throw await failed(mailError(e,cfg),'The email could not be sent');}
 }else{
  const r=await whatsappRoute(msg.to,msg.name);if(!r.ok)throw new HttpError(409,r.reason);
  const pdf=await makePdf(inv,actor);const token=String(r.acct.payload.accessToken),phoneId=String(r.acct.payload.accountId);
  try{
   const form=new FormData();form.append('messaging_product','whatsapp');form.append('type','application/pdf');
   form.append('file',new Blob([new Uint8Array(pdf)],{type:'application/pdf'}),msg.file);
   const media=await graphUpload(`/${phoneId}/media`,token,form);if(!media.id)throw new Error('the PDF upload returned no media id');
   const body=r.open
    ?{messaging_product:'whatsapp',recipient_type:'individual',to:r.digits,type:'document',document:{id:media.id,filename:msg.file,caption:msg.text}}
    :{messaging_product:'whatsapp',recipient_type:'individual',to:r.digits,type:'template',template:{name:r.template,language:{code:String(process.env.WHATSAPP_INVOICE_TEMPLATE_LANG||'en')},components:[
      {type:'header',parameters:[{type:'document',document:{id:media.id,filename:msg.file}}]},
      {type:'body',parameters:[{type:'text',text:msg.name},{type:'text',text:msg.invoiceNo},{type:'text',text:taka(p.total)}]}]}};
   const j=await graph(`/${phoneId}/messages`,token,{method:'POST',body});providerId=String(j.messages?.[0]?.id||'');
  }catch(e:any){throw await failed(String(e?.message||e),'WhatsApp could not send it');}
 }
 await logDelivery(actor,msg.channel,msg.to,`${msg.subject} (${msg.file})`,'','delivered',providerId);
 return {...msg,via};
}

// can Send deliver this by itself? (bulk Send uses it; it only queues when the channel is not set up)
export async function canDeliver(inv:Row,channel:string){
 if(channel!=='WhatsApp'&&channel!=='Email')return false;
 return !(await route((await compose(inv,channel)).msg)).setup;
}

// what Send will do for this invoice, and the message, without sending anything.
// base: this API's address as the client can reach it (PUBLIC_API_URL), for the PDF link of the other way
export async function invoiceSendPlan(actor:Actor,id:string,channel:string,base:string){
 const inv=await loadInvoice(actor,id);const c=await compose(inv,channel);const r=await route(c.msg);
 const out={...c.msg,auto:!r.setup,setup:r.setup,reason:r.reason,via:r.via,canSetup:r.setup==='email'&&ADMINS.includes(actor.role)};
 if(!r.setup)return {...out,link:'',linkText:'',local:false};
 // when the PDF cannot be attached: the message with the client's link to it, to open in WhatsApp / a new email instead
 const link=await pdfLink(inv,actor,base);
 return {...out,link,linkText:textOf(c,link),local:localOnly(link)};
}

export async function invoiceSendPdf(actor:Actor,id:string,channel:string){
 const inv=await loadInvoice(actor,id);const msg=await deliverInvoice(actor,inv,channel);
 await patchRow(inv,{lastSentAt:nowIso(),lastSentBy:who(actor)},actor,['Sent',`${msg.channel} to ${msg.to} · ${msg.file} attached`]);
 return {...msg,sent:true};
}

// Send opened WhatsApp or a new email on the staff computer with the message and the PDF link, to be sent from there
export async function invoiceShared(actor:Actor,id:string,channel:string){
 const inv=await loadInvoice(actor,id);const {msg}=await compose(inv,channel);
 const app=msg.channel==='Email'?'a new email':'WhatsApp';
 await logDelivery(actor,msg.channel,msg.to,`${msg.subject} (link to ${msg.file})`,`Opened in ${app} on the staff computer with the message and the link to ${msg.file}, to be sent from there.`,'queued');
 await patchRow(inv,{lastSentAt:nowIso(),lastSentBy:who(actor)},actor,['Sent from this computer',`${msg.channel} to ${msg.to} · link to ${msg.file}`]);
 return {ok:true};
}
