import {api} from './api';
import {money,pretty} from './format';
import type {Row} from './meta';
const methodNames=()=>api<any>('/system/lists').then(l=>Object.fromEntries(((l.paymentMethods||[]) as string[][]).map(x=>[x[0],x[1]])) as Record<string,string>).catch(()=>({} as Record<string,string>));

const esc=(v:any)=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const dmy=(v:any)=>{const s=String(v||'');if(!s)return '—';const d=new Date(s.length<=10?s+'T00:00':s);return isNaN(d.getTime())?s:d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});};
const dmyT=(v:any)=>{const s=String(v||'');if(!s)return '—';const d=new Date(s);return isNaN(d.getTime())?s:d.toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});};
const TYPE:Record<string,string>={service:'Service',product:'Product',package:'Package',charge:'Charge'};

const CSS=`*{box-sizing:border-box}body{font-family:Inter,Segoe UI,Arial,sans-serif;color:#1f2d33;margin:0;padding:28px 34px;font-size:13px}
.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #B89A63;padding-bottom:14px}
.brand{display:flex;gap:14px;align-items:center}.brand img{width:64px;height:64px;border-radius:12px;object-fit:cover}
.brand h1{margin:0;font-size:22px;letter-spacing:.22em;color:#17343B}.brand small{display:block;color:#66757a;margin-top:3px;font-size:11.5px}
.org{font-size:11.5px;color:#475569;line-height:1.5;margin-top:6px}
.doc{text-align:right}.doc h2{margin:0;font-size:24px;letter-spacing:.18em;color:#17343B}.doc p{margin:3px 0;color:#475569}.doc b{color:#1f2d33}
.meta{display:flex;gap:30px;margin:20px 0 6px}.meta>div{flex:1}.lbl{font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:#B89A63;font-weight:700;margin-bottom:5px}
.meta p{margin:2px 0}.state{padding:9px 10px 0;font-weight:800;font-size:14px}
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
.slip{max-width:520px;margin:0 auto}.big{font-size:30px;font-weight:800;color:#17343B;margin:6px 0}
@media print{body{padding:14mm 12mm}.nop{display:none}@page{size:A4;margin:0}}`;

const header=(org:Record<string,string>,right:string)=>`<div class="top"><div><div class="brand">${org.org_logo?`<img src="${org.org_logo.startsWith('/')?location.origin+org.org_logo:org.org_logo}" alt=""/>`:''}<div><h1>${esc((org.org_name||'').split(' ')[0].toUpperCase())}</h1><small>${esc((org.org_name||'').split(' ').slice(1).join(' '))}${org.org_tagline?` · ${esc(org.org_tagline)}`:''}</small></div></div>
 <div class="org">${[org.org_address,[org.org_phone,org.org_email].filter(Boolean).join(' · '),org.org_website].filter(Boolean).map(esc).join('<br/>')}</div></div><div class="doc">${right}</div></div>`;
const footer=(org:Record<string,string>)=>`<div class="foot"><b>Thank you for choosing ${esc(org.org_name||'us')}.</b><br/>${esc(org.receipt_footer||'This is a computer-generated document and needs no signature.')}</div>`;

function openDoc(){const w=window.open('','_blank','width=900,height=1000');if(w)w.document.write('<html><body style="font-family:Arial;padding:30px;color:#475569">Preparing document…</body></html>');return w;}
function finish(w:Window,title:string,body:string){w.document.open();w.document.write(`<html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>${body}<p class="nop" style="text-align:center;margin-top:20px"><button onclick="window.print()" style="padding:9px 22px;border:0;border-radius:8px;background:#17343B;color:#fff;font-size:14px;cursor:pointer">Print / Save as PDF</button></p></body></html>`);w.document.close();w.focus();setTimeout(()=>w.print(),500);}

export async function printInvoice(inv:Row){
 const METHOD=await methodNames();
 const w=openDoc();if(!w)return;
 try{
  const p=inv.payload;
  const [org,pays,cus,me]=await Promise.all([
   api<Record<string,string>>('/system/org').catch(()=>({} as Record<string,string>)),
   api<any>(`/modules/payments?limit=100&q=${encodeURIComponent(p.invoiceNo)}`).then(r=>(r.data as Row[]).filter(x=>x.payload.invoiceNo===p.invoiceNo&&['verified','refunded'].includes(x.status)).sort((a,b)=>String(a.payload.paidAt).localeCompare(String(b.payload.paidAt))||String(a.payload.receiptNo).localeCompare(String(b.payload.receiptNo)))).catch(()=>[] as Row[]),
   // the client's patient ID: kept on the invoice, else from their patient record
   p.patientCode?Promise.resolve(String(p.patientCode)):api<any>(`/modules/patients?limit=5&q=${encodeURIComponent(p.customer)}`).then(r=>String((r.data as Row[]).find(x=>String(x.payload.name||'').trim().toLowerCase()===String(p.customer||'').trim().toLowerCase())?.payload.patientCode||'')).catch(()=>''),
   api<{user:{name:string;email:string}}>('/auth/me').then(r=>r.user).catch(()=>undefined)]);
  // the authorised signature: the signed-in user who is billing, with the date & time it was printed
  const by=me?.name||me?.email||'';const at=dmyT(new Date().toISOString());
  const lines:any[]=Array.isArray(p.lines)?p.lines:[];const vat=Number(org.vat_rate||0);
  const credit=(p.creditNotes||[]).reduce((s:number,c:any)=>s+Number(c.amount||0),0);
  const state=inv.status==='paid'?['Paid','#2f855a']:inv.status==='cancelled'?['Cancelled','#c53030']:inv.status==='refunded'?['Refunded','#c53030']:inv.status==='draft'?['Draft','#66757a']:Number(p.balance)>0?['Balance due','#c53030']:[pretty(inv.status),'#1f2d33'];
  const body=`${header(org,`<h2>INVOICE</h2><p><b>${esc(p.invoiceNo)}</b></p><p>Date: <b>${dmy(p.issueDate||inv.created_at)}</b></p>${p.dueDate?`<p>Due: <b>${dmy(p.dueDate)}</b></p>`:''}`)}
  <div class="meta"><div><div class="lbl">Billed to</div><p><b style="font-size:15px">${esc(p.customer)}</b></p>${cus?`<p>Patient ID: <b>${esc(cus)}</b></p>`:''}</div>
  </div>
  <table class="items"><thead><tr><th style="width:34px">#</th><th>Description</th><th>Type</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Amount</th></tr></thead><tbody>
  ${lines.length?lines.map((l,i)=>`<tr><td>${i+1}</td><td><b>${esc(l.description)}</b></td><td class="type">${esc(TYPE[l.itemType]||l.itemType||'')}</td><td class="r">${esc(l.quantity)}</td><td class="r">${money(l.unitPrice)}</td><td class="r">${money(l.amount)}</td></tr>`).join(''):'<tr><td colspan="6" style="text-align:center;color:#66757a;padding:22px">No items on this invoice yet.</td></tr>'}</tbody></table>
  <div class="tot"><div class="stampwrap"><div class="stamp" style="color:${state[0]==='Paid'?'#c53030':state[1]}">${esc(state[0])}</div></div><table><tr><td>Subtotal</td><td>${money(p.subtotal)}</td></tr>
   ${Number(p.discount)>0?`<tr><td>Discount</td><td>− ${money(p.discount)}</td></tr>`:''}
   ${Number(p.tax)>0?`<tr><td>VAT${vat?` (${vat}%)`:''}</td><td>${money(p.tax)}</td></tr>`:''}
   ${credit>0?`<tr><td>Credit / refund adjustment</td><td>− ${money(credit)}</td></tr>`:''}
   <tr class="grand"><td>Total</td><td>${money(p.total)}</td></tr>
   <tr><td>Paid</td><td class="green">${money(p.paid)}</td></tr>
   <tr class="bal"><td>Outstanding</td><td class="${Number(p.balance)>0?'red':'green'}">${money(p.balance)}</td></tr></table></div>
  ${pays.length?`<h3>Payments received</h3><table class="pay"><thead><tr><th>Date</th><th>Receipt</th><th>Method</th><th>Reference</th><th style="text-align:right">Amount</th></tr></thead><tbody>${pays.map(x=>`<tr><td>${dmyT(x.payload.paidAt)}</td><td>${esc(x.payload.receiptNo||'')}</td><td>${esc(METHOD[x.payload.method]||x.payload.method)}</td><td>${esc(x.payload.reference||'')}</td><td style="text-align:right">${Number(x.payload.amount)<0?'− ':''}${money(Math.abs(Number(x.payload.amount)))}</td></tr>`).join('')}</tbody></table>`:''}
  ${p.notes?`<div class="note"><b>Notes:</b> ${esc(p.notes)}</div>`:''}
  <div class="sign"><div>Customer signature</div><div class="auth">${by?`<span class="who"><b>${esc(by)}</b><br/>${esc(at)}</span>`:''}Authorised signature</div></div>${footer(org)}`;
  finish(w,`Invoice ${p.invoiceNo}`,body);
 }catch(e:any){w.document.body.innerHTML=`<p style="color:#c53030">Could not prepare the invoice: ${esc(e.message)}</p>`;}
}

export async function printReceipt(pay:Row){
 const METHOD=await methodNames();
 const w=openDoc();if(!w)return;
 try{
  const p=pay.payload;
  const [org,inv]=await Promise.all([api<Record<string,string>>('/system/org').catch(()=>({} as Record<string,string>)),
   p.invoiceNo?api<any>(`/modules/invoices?limit=5&q=${encodeURIComponent(p.invoiceNo)}`).then(r=>(r.data as Row[]).find(x=>x.payload.invoiceNo===p.invoiceNo)).catch(()=>undefined):Promise.resolve(undefined)]);
  const refund=Number(p.amount)<0;
  const body=`<div class="slip">${header(org,`<h2>${refund?'REFUND':'RECEIPT'}</h2><p><b>${esc(p.receiptNo||'')}</b></p><p>${dmyT(p.paidAt||pay.created_at)}</p>`)}
  <div class="meta"><div><div class="lbl">${refund?'Paid back to':'Received from'}</div><p><b style="font-size:15px">${esc(p.customer||'—')}</b></p>${p.invoiceNo?`<p>Against invoice <b>${esc(p.invoiceNo)}</b></p>`:''}</div><div><div class="lbl">Method</div><p><b>${esc(METHOD[p.method]||p.method)}</b></p>${p.reference?`<p>Ref: ${esc(p.reference)}</p>`:''}</div></div>
  <div style="text-align:center;margin:18px 0;padding:14px;border:2px dashed #cfd8dc;border-radius:12px"><div class="lbl">${refund?'Amount refunded':'Amount received'}</div><div class="big">${money(Math.abs(Number(p.amount)))}</div>${pay.status==='verified'||refund?'':`<div class="red" style="font-weight:700">${esc(pretty(pay.status)).toUpperCase()} — not yet confirmed</div>`}</div>
  ${inv?`<table class="pay"><tbody><tr><td>Invoice total</td><td style="text-align:right">${money(inv.payload.total)}</td></tr><tr><td>Total paid so far</td><td style="text-align:right">${money(inv.payload.paid)}</td></tr><tr><td><b>Balance</b></td><td style="text-align:right"><b class="${Number(inv.payload.balance)>0?'red':'green'}">${money(inv.payload.balance)}</b></td></tr></tbody></table>`:''}
  <p style="margin-top:12px;color:#66757a;font-size:11.5px">${p.takenBy?`Received by ${esc(p.takenBy)}`:p.verifiedBy?`Received by ${esc(p.verifiedBy)}`:''}</p>${footer(org)}</div>`;
  finish(w,`Receipt ${p.receiptNo||''}`,body);
 }catch(e:any){w.document.body.innerHTML=`<p style="color:#c53030">Could not prepare the receipt: ${esc(e.message)}</p>`;}
}

// Appointment slip for the patient. Pass a window opened during the click so the browser does not block it.
export function printAppointmentSlip(row:Row,pre?:Window|null,user?:string){
 const w=pre||window.open('','_blank','width=520,height=760');if(!w)return;
 const p=row.payload||{};const no=p.appointmentNo||p.code||row.id.slice(0,8).toUpperCase();
 const line=(k:string,v:any)=>v===undefined||v===null||v===''?'':`<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`;
 w.document.open();
 w.document.write(`<html><head><title>Appointment slip ${esc(no)}</title><style>*{box-sizing:border-box}body{font-family:Inter,Segoe UI,Arial,sans-serif;color:#1f2d33;margin:0;padding:22px;font-size:13px}
.slip{max-width:420px;margin:0 auto;border:1px solid #d8dee0;border-radius:12px;padding:18px 20px}
.hd{display:flex;gap:12px;align-items:center;border-bottom:3px solid #B89A63;padding-bottom:12px}.hd img{width:48px;height:48px;border-radius:10px}
.hd h1{margin:0;font-size:18px;letter-spacing:.22em;color:#17343B}.hd small{color:#66757a;font-size:11px}
h2{margin:14px 0 4px;font-size:13px;letter-spacing:.16em;text-transform:uppercase;color:#17343B;text-align:center}
.when{text-align:center;font-size:18px;font-weight:800;color:#17343B;margin:6px 0 10px}
table{width:100%;border-collapse:collapse}th{width:40%;text-align:left;font-size:11.5px;color:#66757a;padding:6px 4px;border-bottom:1px dashed #e2e8ea;font-weight:500}td{padding:6px 4px;border-bottom:1px dashed #e2e8ea;font-weight:600}
.ft{margin-top:12px;font-size:11px;color:#66757a;text-align:center;line-height:1.5}@media print{body{padding:0}.slip{border:none}}</style></head><body><div class="slip">
<div class="hd"><img src="${location.origin}/brand/revere-mark.png"><div><h1>REVERE</h1><small>Aesthetic &amp; Wellness Clinic</small></div></div>
<h2>Appointment Slip</h2><div class="when">${esc(dmyT(p.dateTime))}</div>
<table>${line('Slip No.',no)}${line('Patient ID',p.patientId)}${line('Patient Name',p.customer)}${line('Age',p.age)}${line('Phone',p.phone)}${line('Address (Area)',p.area)}${line('Doctor',p.doctor)}${line('Service',p.service)}${line('Branch',p.branch)}${line('Status',pretty(row.status||''))}</table>
<div class="ft">Please arrive 10 minutes early and bring this slip.<br/>Printed ${esc(new Date().toLocaleString('en-GB'))}${user?' by '+esc(user):''}</div></div></body></html>`);
 w.document.close();w.focus();setTimeout(()=>w.print(),350);
}

// Patient list report: the patients found by the Patient List search, with what matched and the last visit.
export function printPatientReport(rows:{code:string;name:string;age:string;gender:string;phone:string;visits:string;last:string;matched:string}[],summary:string[],orgName:string,user?:string){
 const w=window.open('','_blank','width=1100,height=800');if(!w)return false;
 const when=new Date().toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
 w.document.open();
 w.document.write(`<html><head><title>Patient list report</title><style>*{box-sizing:border-box}body{font-family:'Segoe UI','Nirmala UI',Arial,sans-serif;color:#1d2a2e;margin:0;padding:20px 24px;font-size:12.5px}
h1{font-size:20px;margin:0}.org{color:#555;margin:2px 0 10px}.sum{margin:8px 0 12px;padding:8px 10px;border:1px solid #d6dfe1;border-radius:6px;background:#f7fafa}.sum div{margin:2px 0}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #d6dfe1;padding:6px 8px;text-align:left;vertical-align:top}th{background:#eef3f4;font-size:11px;text-transform:uppercase;letter-spacing:.06em}tr{page-break-inside:avoid}
.foot{margin-top:10px;color:#777;font-size:11px;display:flex;justify-content:space-between}.nop{margin-top:14px}.nop button{padding:8px 18px;font-size:13px;cursor:pointer}@media print{.nop{display:none}body{padding:10mm}}
</style></head><body><h1>Patient List Report</h1><div class="org">${esc(orgName)} · ${rows.length} patient${rows.length===1?'':'s'} · ${esc(when)}</div>
<div class="sum">${summary.length?summary.map(x=>`<div>${esc(x)}</div>`).join(''):'<div>All patients</div>'}</div>
<table><thead><tr><th>#</th><th>Patient ID</th><th>Name</th><th>Age / Sex</th><th>Phone</th><th>Visits</th><th>Last visit</th><th>Matched</th></tr></thead><tbody>
${rows.map((r,i)=>`<tr><td>${i+1}</td><td>${esc(r.code)}</td><td>${esc(r.name)}</td><td>${esc([r.age&&r.age+' yrs',r.gender].filter(Boolean).join(' / '))}</td><td>${esc(r.phone)}</td><td>${esc(r.visits)}</td><td>${esc(r.last)}</td><td>${esc(r.matched)}</td></tr>`).join('')}</tbody></table>
<div class="foot"><span>${user?`Printed by ${esc(user)}`:''}</span><span>${esc(orgName)}</span></div><div class="nop"><button onclick="window.print()">Print</button></div></body></html>`);
 w.document.close();setTimeout(()=>{try{w.focus();w.print();}catch{}},350);return true;
}

// Purchase order: the document that goes to the supplier.
export async function printPurchaseOrder(po:Row,supplier:Record<string,any>){
 const w=openDoc();if(!w)return;
 try{
  const p=po.payload;const org=await api<Record<string,string>>('/system/org').catch(()=>({} as Record<string,string>));
  const lines:any[]=Array.isArray(p.lines)?p.lines:[];
  const body=`${header(org,`<h2>PURCHASE ORDER</h2><p><b>${esc(p.poNumber)}</b></p><p>Date: <b>${dmy(p.orderDate||po.created_at)}</b></p>${p.expectedDate?`<p>Expected: <b>${dmy(p.expectedDate)}</b></p>`:''}`)}
  <div class="meta"><div><div class="lbl">Supplier</div><p><b style="font-size:15px">${esc(p.supplier)}</b></p>${[supplier.contactPerson,supplier.phone,supplier.email,supplier.address].filter(Boolean).map(v=>`<p>${esc(v)}</p>`).join('')}${supplier.paymentTerms?`<p>Payment terms: ${esc(supplier.paymentTerms)}</p>`:''}</div></div>
  <table class="items"><thead><tr><th style="width:34px">#</th><th>Product</th><th class="r">Qty</th><th class="r">Unit cost</th><th class="r">Amount</th></tr></thead><tbody>
  ${lines.map((l,i)=>`<tr><td>${i+1}</td><td><b>${esc(l.product)}</b></td><td class="r">${esc(l.quantity)}</td><td class="r">${money(l.unitCost)}</td><td class="r">${money(Number(l.quantity)*Number(l.unitCost))}</td></tr>`).join('')}</tbody></table>
  <div class="tot"><table><tr class="grand"><td>Total</td><td>${money(p.total)}</td></tr></table></div>
  ${p.notes?`<div class="note"><b>Notes:</b> ${esc(p.notes)}</div>`:''}
  <div class="sign"><div>Supplier signature</div><div class="auth">Authorised signature</div></div>`;
  finish(w,`Purchase order ${p.poNumber}`,body);
 }catch(e:any){w.document.body.innerHTML=`<p style="color:#c53030">Could not prepare the order: ${esc(e.message)}</p>`;}
}
