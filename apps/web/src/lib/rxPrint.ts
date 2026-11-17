// Prescription slip for a POS (thermal) printer: 80 mm wide, no margins. Also fine on A4 (centred narrow slip).
const esc=(v:any)=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const dmy=(v:any)=>{const s=String(v||'');if(!s)return '';const d=new Date(s);return isNaN(d.getTime())?s:d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});};
const hm=(v:any)=>{const s=String(v||'');const d=new Date(s);return isNaN(d.getTime())||s.length<=10?'':d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});};
export type RxData={doctor:string;doctorInfo?:string;visitDate:string;patient:{name:string;code?:string;age?:number|null;gender?:string;phone?:string};symptoms?:string;diagnosis?:string;advice?:string;followUpDate?:string;treatment?:{procedure:string;sessions?:number}|null;medicines:{medicine:string;dose?:string;frequency?:string;duration?:string;instructions?:string}[]};
const CSS=`@page{margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff}
body{width:72mm;margin:0 auto;padding:4mm 2mm 8mm;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.35;color:#000}
.c{text-align:center}.org{font-size:15px;font-weight:800;letter-spacing:.08em}.sm{font-size:10.5px}.hr{border-top:1px dashed #000;margin:6px 0}
.row{display:flex;justify-content:space-between;gap:6px}.lbl{font-weight:700}.rx{font-size:22px;font-weight:800;font-family:Georgia,serif;margin:2px 0}
.med{margin:5px 0}.med b{font-size:13px}.med div{padding-left:14px;font-size:11.5px}.sign{margin-top:22px;text-align:center;border-top:1px solid #000;padding-top:3px;font-size:11px}
.nop{text-align:center;margin-top:14px}.nop button{padding:8px 18px;font-size:13px;cursor:pointer}@media print{.nop{display:none}}`;
export function rxHtml(d:RxData,org:Record<string,string>){
 const meds=d.medicines.map((m,i)=>`<div class="med"><b>${i+1}. ${esc(m.medicine)}</b>${m.dose?` — ${esc(m.dose)}`:''}<div>${[m.frequency,m.duration].filter(Boolean).map(esc).join(' · ')}${m.instructions?`<br/>${esc(m.instructions)}`:''}</div></div>`).join('');
 const t=hm(d.visitDate);
 return `<div class="c"><div class="org">${esc(org.org_name||'Clinic')}</div>${org.org_address?`<div class="sm">${esc(org.org_address)}</div>`:''}${org.org_phone?`<div class="sm">Tel: ${esc(org.org_phone)}</div>`:''}</div>
<div class="hr"></div>
<div class="row"><span><span class="lbl">Patient:</span> ${esc(d.patient.name)}</span><span>${esc(dmy(d.visitDate))}${t?' '+t:''}</span></div>
<div class="row sm"><span>${[d.patient.code,d.patient.age!=null&&d.patient.age!==undefined?d.patient.age+' yrs':'',d.patient.gender].filter(Boolean).map(esc).join(' · ')}</span><span>${esc(d.patient.phone||'')}</span></div>
${d.symptoms&&d.symptoms!=='Not recorded'?`<div class="sm" style="margin-top:4px"><span class="lbl">Complaint:</span> ${esc(d.symptoms)}</div>`:''}
${d.diagnosis&&d.diagnosis!=='Not recorded'?`<div class="sm"><span class="lbl">Diagnosis:</span> ${esc(d.diagnosis)}</div>`:''}
<div class="hr"></div><div class="rx">Rx</div>${meds||'<div class="sm">No medicines</div>'}
${d.treatment?`<div class="hr"></div><div class="sm"><span class="lbl">Treatment:</span> ${esc(d.treatment.procedure)}${d.treatment.sessions&&d.treatment.sessions>1?` (${d.treatment.sessions} sessions)`:''}</div>`:''}
${d.advice?`<div class="hr"></div><div class="sm"><span class="lbl">Advice:</span> ${esc(d.advice)}</div>`:''}
${d.followUpDate?`<div class="sm" style="margin-top:4px"><span class="lbl">Follow-up:</span> ${esc(dmy(d.followUpDate))}</div>`:''}
<div class="sign">${esc(d.doctor)}${d.doctorInfo?`<br/><span class="sm">${esc(d.doctorInfo)}</span>`:''}</div>
<div class="c sm" style="margin-top:6px">Get well soon</div>`;
}
// "80mm auto" is not valid CSS, so browsers ignored it and printed on the printer's default paper. The slip measures itself and asks for exactly 80 mm x its own height.
const FIT=`function fitPage(){var n=document.querySelector('.nop');var px=document.body.scrollHeight-(n?n.offsetHeight+14:0);var h=Math.max(60,Math.ceil(px/3.7795)+6);var s=document.createElement('style');s.textContent='@page{size:80mm '+h+'mm;margin:0}';document.head.appendChild(s);}`;
export const rxDocument=(d:RxData,org:Record<string,string>,autoPrint=true)=>`<html><head><meta charset="utf-8"><title>Prescription - ${esc(d.patient.name)}</title><style>${CSS}</style></head><body>${rxHtml(d,org)}<div class="nop"><button onclick="window.print()">Print</button></div><script>${FIT}window.onload=function(){fitPage();${autoPrint?'setTimeout(function(){window.print()},300);':''}}</script></body></html>`;
/** Opens the slip and prints it straight away (choose the POS printer in the print dialog once; the browser remembers it). */
export function printRx(d:RxData,org:Record<string,string>){
 const w=window.open('','_blank','width=420,height=720');if(!w)return false;
 w.document.open();w.document.write(rxDocument(d,org));w.document.close();return true;
}
