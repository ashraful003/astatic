// The invoice as a document, made on the server so it can become a PDF (pdf.service) to send by WhatsApp or email.
// It is the same document as Print in the web app (apps/web/src/lib/printDoc.ts → printInvoice): change both together.
import {promises as fs} from 'fs';
import {resolve,sep} from 'path';
import {Actor,Row,loadOne} from './store';
import {HttpError} from './record.service';
import {find,findAll} from './hooks.service';
import {getOrg} from './orgsettings';
import {getLists} from './applists.service';
import {htmlToPdf} from './pdf.service';

const TZ=process.env.CLINIC_TZ||'Asia/Dhaka';
export const esc=(v:any)=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const lc=(v:any)=>String(v??'').trim().toLowerCase();
const same=(a:any,b:any)=>lc(a)!==''&&lc(a)===lc(b);
const pretty=(s:any)=>String(s??'').replace(/_/g,' ');
export const taka=(n:any)=>`৳ ${Number(n||0).toLocaleString('en-BD',{maximumFractionDigits:2})}`;
// a stored time either carries a zone (shown in clinic time) or is clinic wall-clock time without one (shown as written)
const when=(v:any)=>{const s=String(v||'');const zoned=/(z|[+-]\d\d:?\d\d)$/i.test(s);const d=new Date(zoned?s:`${s.length<=10?s+'T00:00':s}Z`);return {s,d,tz:zoned?TZ:'UTC',ok:!!s&&!isNaN(d.getTime())};};
export const dmy=(v:any)=>{const w=when(v);return !w.s?'—':w.ok?w.d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:w.tz}):w.s;};
export const dmyT=(v:any)=>{const w=when(v);return !w.s?'—':w.ok?w.d.toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:w.tz}):w.s;};
const TYPE:Record<string,string>={service:'Service',product:'Product',package:'Package',charge:'Charge'};
export const invoiceFileName=(no:any)=>`${String(no||'invoice').replace(/[^A-Za-z0-9._-]+/g,'-')}.pdf`;

// the purchase order PDF (posend.service) uses the same page style and logo
export const CSS=`*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font-family:Inter,Segoe UI,Arial,sans-serif;color:#1f2d33;margin:0;padding:28px 34px;font-size:13px}
.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #B89A63;padding-bottom:14px}
.brand{display:flex;gap:14px;align-items:center}.brand img{width:64px;height:64px;border-radius:12px;object-fit:cover}
.brand h1{margin:0;font-size:22px;letter-spacing:.22em;color:#17343B}.brand small{display:block;color:#66757a;margin-top:3px;font-size:11.5px}
.org{font-size:11.5px;color:#475569;line-height:1.5;margin-top:6px}
.doc{text-align:right}.doc h2{margin:0;font-size:24px;letter-spacing:.18em;color:#17343B}.doc p{margin:3px 0;color:#475569}.doc b{color:#1f2d33}
.meta{display:flex;gap:30px;margin:20px 0 6px}.meta>div{flex:1}.lbl{font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:#B89A63;font-weight:700;margin-bottom:5px}
.meta p{margin:2px 0}
table.items{width:100%;border-collapse:collapse;margin-top:14px}table.items th{background:#17343B;color:#fff;text-align:left;padding:9px 10px;font-size:11.5px;letter-spacing:.06em}
table.items th.r,table.items td.r{text-align:right}table.items td{padding:9px 10px;border-bottom:1px solid #e5eaec;vertical-align:top}
table.items tr:nth-child(even) td{background:#fafbfb}.type{color:#66757a;font-size:11px}
.tot{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-top:14px}.stampwrap{flex:1;display:flex;align-items:center;justify-content:center;align-self:stretch;padding:6px 10px}.stamp{display:inline-block;transform:rotate(-8deg);border:4px solid currentColor;border-radius:8px;padding:4px 12px;outline:2px solid currentColor;outline-offset:-9px;font-size:46px;line-height:1;font-weight:900;letter-spacing:.04em;text-transform:uppercase;opacity:.88;font-family:Impact,"Arial Narrow",Arial,sans-serif}.tot table{width:300px;border-collapse:collapse}.tot td{padding:6px 10px}.tot td:last-child{text-align:right;font-variant-numeric:tabular-nums}
.tot .grand td{border-top:2px solid #17343B;font-size:15px;font-weight:800;color:#17343B;padding-top:9px}.tot .bal td{font-weight:800}.red{color:#c53030}.green{color:#2f855a}
h3{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#17343B;margin:22px 0 6px}
table.pay{width:100%;border-collapse:collapse}table.pay th{text-align:left;font-size:11px;color:#66757a;padding:6px 8px;border-bottom:1px solid #cfd8dc}table.pay td{padding:6px 8px;border-bottom:1px solid #eef1f2}
.note{margin-top:16px;padding:10px 12px;background:#f6f8f8;border-radius:8px;color:#475569}
.sign{display:flex;justify-content:space-between;margin-top:46px}.sign div{width:200px;border-top:1px solid #90a4ae;text-align:center;padding-top:5px;font-size:11.5px;color:#66757a}
.sign .auth{position:relative}.sign .who{position:absolute;left:0;right:0;bottom:calc(100% + 6px);font-size:11.5px;line-height:1.45;color:#475569}.sign .who b{color:#17343B;font-size:12.5px}
.foot{margin-top:26px;text-align:center;color:#66757a;font-size:11.5px;border-top:1px solid #e5eaec;padding-top:10px}.foot b{color:#17343B}
tr{page-break-inside:avoid}
@media print{body{padding:14mm 12mm}@page{size:A4;margin:0}}`;

const MIME:Record<string,string>={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml',gif:'image/gif'};
// the logo goes inside the page as data: the browser that makes the PDF has no network
export async function logoSrc(src:string):Promise<string>{
 if(!src)return '';
 if(/^data:image\//.test(src))return src;
 try{
  if(src.startsWith('/')){
   // the default logo is a file of the web app (apps/web/public/brand/…)
   const pub=resolve(__dirname,'..','..','..','apps','web','public');const file=resolve(pub,'.'+src);const ext=(file.split('.').pop()||'').toLowerCase();
   if(file.startsWith(pub+sep)&&MIME[ext]){const buf=await fs.readFile(file).catch(()=>null);if(buf)return `data:${MIME[ext]};base64,${buf.toString('base64')}`;}
   const web=String(process.env.WEB_ORIGIN||'').split(',')[0].trim().replace(/\/$/,'');if(!web)return '';
   src=web+src;
  }
  if(/^https?:\/\//i.test(src)){
   const r=await fetch(src,{signal:AbortSignal.timeout(4000)});const type=String(r.headers.get('content-type')||'').split(';')[0];
   if(r.ok&&type.startsWith('image/'))return `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
  }
 }catch{/* no logo is better than no invoice */}
 return '';
}

export async function invoiceHtml(inv:Row,actor:Actor):Promise<string>{
 const p=inv.payload;
 const [org,lists,pays,cus]=await Promise.all([
  getOrg(),getLists().catch(()=>({} as Record<string,any>)),
  findAll('payments',x=>x.payload.invoiceNo===p.invoiceNo&&['verified','refunded'].includes(x.status)),
  // the client's patient ID: kept on the invoice, else from their patient record
  p.patientCode?Promise.resolve(String(p.patientCode)):find('patients',x=>same(x.payload.name,p.customer)).then(r=>String(r?.payload.patientCode||''))]);
 pays.sort((a,b)=>String(a.payload.paidAt).localeCompare(String(b.payload.paidAt))||String(a.payload.receiptNo).localeCompare(String(b.payload.receiptNo)));
 const METHOD:Record<string,string>=Object.fromEntries(((lists.paymentMethods||[]) as string[][]).map(x=>[x[0],x[1]]));
 const logo=await logoSrc(String(org.org_logo||''));
 // the authorised signature: the signed-in user who is sending it, with the date & time it was made
 const by=actor.name||actor.email||'';const at=dmyT(new Date().toISOString());
 const lines:any[]=Array.isArray(p.lines)?p.lines:[];const vat=Number(org.vat_rate||0);
 const credit=(Array.isArray(p.creditNotes)?p.creditNotes:[]).reduce((s:number,c:any)=>s+Number(c.amount||0),0);
 const state=inv.status==='paid'?['Paid','#2f855a']:inv.status==='cancelled'?['Cancelled','#c53030']:inv.status==='refunded'?['Refunded','#c53030']:inv.status==='draft'?['Draft','#66757a']:Number(p.balance)>0?['Balance due','#c53030']:[pretty(inv.status),'#1f2d33'];
 const name=String(org.org_name||'');
 const header=`<div class="top"><div><div class="brand">${logo?`<img src="${logo}" alt=""/>`:''}<div><h1>${esc(name.split(' ')[0].toUpperCase())}</h1><small>${esc(name.split(' ').slice(1).join(' '))}${org.org_tagline?` · ${esc(org.org_tagline)}`:''}</small></div></div>
 <div class="org">${[org.org_address,[org.org_phone,org.org_email].filter(Boolean).join(' · '),org.org_website].filter(Boolean).map(esc).join('<br/>')}</div></div>
 <div class="doc"><h2>INVOICE</h2><p><b>${esc(p.invoiceNo)}</b></p><p>Date: <b>${dmy(p.issueDate||inv.created_at)}</b></p>${p.dueDate?`<p>Due: <b>${dmy(p.dueDate)}</b></p>`:''}</div></div>`;
 const body=`${header}
 <div class="meta"><div><div class="lbl">Billed to</div><p><b style="font-size:15px">${esc(p.customer)}</b></p>${cus?`<p>Patient ID: <b>${esc(cus)}</b></p>`:''}</div></div>
 <table class="items"><thead><tr><th style="width:34px">#</th><th>Description</th><th>Type</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Amount</th></tr></thead><tbody>
 ${lines.length?lines.map((l,i)=>`<tr><td>${i+1}</td><td><b>${esc(l.description)}</b></td><td class="type">${esc(TYPE[l.itemType]||l.itemType||'')}</td><td class="r">${esc(l.quantity)}</td><td class="r">${taka(l.unitPrice)}</td><td class="r">${taka(l.amount)}</td></tr>`).join(''):'<tr><td colspan="6" style="text-align:center;color:#66757a;padding:22px">No items on this invoice yet.</td></tr>'}</tbody></table>
 <div class="tot"><div class="stampwrap"><div class="stamp" style="color:${state[0]==='Paid'?'#c53030':state[1]}">${esc(state[0])}</div></div><table><tr><td>Subtotal</td><td>${taka(p.subtotal)}</td></tr>
  ${Number(p.discount)>0?`<tr><td>Discount</td><td>− ${taka(p.discount)}</td></tr>`:''}
  ${Number(p.tax)>0?`<tr><td>VAT${vat?` (${vat}%)`:''}</td><td>${taka(p.tax)}</td></tr>`:''}
  ${credit>0?`<tr><td>Credit / refund adjustment</td><td>− ${taka(credit)}</td></tr>`:''}
  <tr class="grand"><td>Total</td><td>${taka(p.total)}</td></tr>
  <tr><td>Paid</td><td class="green">${taka(p.paid)}</td></tr>
  <tr class="bal"><td>Outstanding</td><td class="${Number(p.balance)>0?'red':'green'}">${taka(p.balance)}</td></tr></table></div>
 ${pays.length?`<h3>Payments received</h3><table class="pay"><thead><tr><th>Date</th><th>Receipt</th><th>Method</th><th>Reference</th><th style="text-align:right">Amount</th></tr></thead><tbody>${pays.map(x=>`<tr><td>${dmyT(x.payload.paidAt)}</td><td>${esc(x.payload.receiptNo||'')}</td><td>${esc(METHOD[x.payload.method]||x.payload.method)}</td><td>${esc(x.payload.reference||'')}</td><td style="text-align:right">${Number(x.payload.amount)<0?'− ':''}${taka(Math.abs(Number(x.payload.amount)))}</td></tr>`).join('')}</tbody></table>`:''}
 ${p.notes?`<div class="note"><b>Notes:</b> ${esc(p.notes)}</div>`:''}
 <div class="sign"><div>Customer signature</div><div class="auth">${by?`<span class="who"><b>${esc(by)}</b><br/>${esc(at)}</span>`:''}Authorised signature</div></div>
 <div class="foot"><b>Thank you for choosing ${esc(name||'us')}.</b><br/>${esc(org.receipt_footer||'This is a computer-generated document and needs no signature.')}</div>`;
 return `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${esc(p.invoiceNo)}</title><style>${CSS}</style></head><body>${body}</body></html>`;
}

// the invoice as a PDF file, for the signed-in user (branch rules apply through loadOne)
export async function invoicePdf(actor:Actor,id:string){
 const inv=await loadOne('invoices',id,actor);if(!inv)throw new HttpError(404,'Invoice not found');
 return {fileName:invoiceFileName(inv.payload.invoiceNo),pdf:await htmlToPdf(await invoiceHtml(inv,actor))};
}

// the page the PDF is printed from, for the picture of the PDF in Send's message
export async function invoicePreview(actor:Actor,id:string){
 const inv=await loadOne('invoices',id,actor);if(!inv)throw new HttpError(404,'Invoice not found');
 return {fileName:invoiceFileName(inv.payload.invoiceNo),html:await invoiceHtml(inv,actor)};
}

// the PDF behind the link in a sent invoice message (/api/public/invoices/<key>/<file>.pdf): no login, the
// 32-character key is the only way in. Kept for 10 minutes while the invoice is unchanged, so repeat opens are instant.
const opened=new Map<string,{ver:string;at:number;pdf:Promise<Buffer>}>();
export async function publicInvoicePdf(token:string){
 if(!/^[a-f0-9]{32}$/.test(token))throw new HttpError(404,'This invoice link is not valid.');
 const inv=await find('invoices',r=>r.payload.payToken===token);
 if(!inv||inv.status==='draft')throw new HttpError(404,'This invoice link is not valid.');
 const ver=`${inv.updated_at}|${inv.status}`;let hit=opened.get(token);
 if(!hit||hit.ver!==ver||Date.now()-hit.at>10*60e3){
  // signed by the staff member who last sent it
  const pdf=invoiceHtml(inv,{id:'public',role:'public',branchId:null,name:String(inv.payload.lastSentBy||'')}).then(htmlToPdf);
  const entry={ver,at:Date.now(),pdf};hit=entry;opened.set(token,entry);pdf.catch(()=>{if(opened.get(token)===entry)opened.delete(token);});
  while(opened.size>30)opened.delete(opened.keys().next().value as string);
 }
 return {fileName:invoiceFileName(inv.payload.invoiceNo),pdf:await hit.pdf};
}
