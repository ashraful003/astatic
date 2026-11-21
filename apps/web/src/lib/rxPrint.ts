const esc=(v:any)=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const dmy=(v:any)=>{const s=String(v||'');if(!s)return '';const d=new Date(s);return isNaN(d.getTime())?s:d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});};
const hm=(v:any)=>{const s=String(v||'');const d=new Date(s);return isNaN(d.getTime())||s.length<=10?'':d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});};
const shown=(v:any)=>{const s=String(v??'').trim();return s&&s!=='Not recorded'?s:'';};

export type RxPaper='a4'|'a5'|'slip';
export type RxDoctor={name?:string;designation?:string;qualifications?:string;specialty?:string;licenseNo?:string;phone?:string;email?:string};
export type RxData={doctor:string;doctorInfo?:string;doctorProfile?:RxDoctor;visitDate:string;
 patient:{name:string;code?:string;age?:number|null;gender?:string;phone?:string;address?:string;bloodGroup?:string;allergies?:string};
 symptoms?:string;diagnosis?:string;advice?:string;followUpDate?:string;treatment?:{procedure:string;sessions?:number}|null;
 medicines:{medicine:string;dose?:string;frequency?:string;duration?:string;instructions?:string}[];rxNo?:string};

const dosage=(f:string)=>{const m=String(f||'').match(/(\d\s*\+\s*\d\s*\+\s*\d(?:\s*\+\s*\d)?)/);const pat=m?m[1].replace(/\s+/g,''):'';const words=String(f||'').replace(/\(?\s*\d\s*\+\s*\d\s*\+\s*\d(?:\s*\+\s*\d)?\s*\)?/,'').trim();return {pat,words};};
const lines=(s:string)=>String(s||'').split(/\n|;|•/).map(x=>x.trim()).filter(Boolean);
const hex=(v:any,d:string)=>/^#[0-9a-f]{6}$/i.test(String(v||''))?String(v):d;

const PAD_CSS=(p:string,a:string)=>`*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#1d2a2e;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:'Segoe UI',Roboto,Arial,Helvetica,sans-serif}
.sheet{--p:${p};--a:${a};position:relative;margin:0 auto;background:#fff;display:flex;flex-direction:column;overflow:hidden}
.sheet.a4{width:210mm;min-height:297mm;padding:14mm 14mm 10mm;font-size:12.5px}
.sheet.a5{width:148mm;min-height:210mm;padding:9mm 9mm 7mm;font-size:10.5px}
.wm{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;opacity:.035}.wm span{font:italic 700 22em Georgia,serif;color:var(--p);line-height:1}
.top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;position:relative}
.doc .nm{font-size:1.85em;font-weight:700;color:var(--p);letter-spacing:.01em;line-height:1.1}
.doc .q{font-weight:600;margin-top:3px}.doc .d{color:#4b5b60;margin-top:1px}.doc .reg{display:inline-block;margin-top:5px;font-size:.88em;color:var(--p);border:1px solid var(--p);border-radius:999px;padding:1px 9px}
.cl{text-align:right;max-width:48%}.cl .row{display:flex;align-items:center;justify-content:flex-end;gap:8px}.cl img{height:3.6em;width:auto;object-fit:contain}
.cl .cn{font-size:1.3em;font-weight:700;color:var(--p);line-height:1.15}.cl .tg{font-size:.85em;color:var(--a);font-style:italic}.cl .ad{font-size:.88em;color:#4b5b60;margin-top:4px;line-height:1.4}
.band{height:3px;background:var(--p);margin:10px 0 2px;position:relative}.band:after{content:'';position:absolute;left:0;right:0;top:5px;height:1px;background:var(--a)}
.pt{display:grid;grid-template-columns:2.2fr 1fr 1fr 1.25fr;gap:0;border:1px solid #d6dfe1;border-radius:8px;margin:12px 0 10px;background:#f7fafa;position:relative}
.pt div{padding:6px 10px;border-right:1px solid #e1e8ea}.pt div:last-child{border-right:0}.pt .k{display:block;font-size:.72em;letter-spacing:.12em;text-transform:uppercase;color:#7a8a8f}.pt .v{font-weight:600}
.pt2{grid-column:1/-1;border-top:1px solid #e1e8ea;display:flex;flex-wrap:wrap;gap:4px 18px;padding:5px 10px!important;font-size:.9em;color:#4b5b60}.pt2 b{color:#1d2a2e;font-weight:600}
.body{flex:1;display:grid;grid-template-columns:34% 1fr;gap:0;position:relative;min-height:0}
.left{border-right:1.5px solid var(--p);padding:6px 14px 6px 2px}.right{padding:4px 2px 6px 18px}
.sec{margin-bottom:14px}.sec h4{margin:0 0 4px;font-size:.78em;letter-spacing:.14em;text-transform:uppercase;color:var(--p);border-bottom:1px solid #e1e8ea;padding-bottom:3px}
.sec p,.sec li{margin:0;line-height:1.5;white-space:pre-wrap}.sec ul{margin:0;padding-left:15px}
.warn h4{color:#b42318}.warn p{color:#b42318;font-weight:600}
.rx{font:italic 700 2.7em Georgia,'Times New Roman',serif;color:var(--p);line-height:1;margin:0 0 8px}.rx i,.wm i{font-size:.55em;position:relative;top:.28em;margin-left:-.08em}
.meds{list-style:none;margin:0;padding:0;counter-reset:m}
.med{counter-increment:m;padding:7px 0 8px;border-bottom:1px dashed #d6dfe1;page-break-inside:avoid}.med:last-child{border-bottom:0}
.mn{font-weight:700;font-size:1.08em}.mn:before{content:counter(m) '.';display:inline-block;width:1.5em;color:var(--p)}.mn .ds{font-weight:600;color:#4b5b60;margin-left:6px}
.mi{margin:3px 0 0 1.5em;display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}
.pat{font:700 1.05em 'Consolas','Courier New',monospace;color:#fff;background:var(--p);border-radius:5px;padding:1px 8px;letter-spacing:.06em}
.fq{color:#1d2a2e}.du{color:#4b5b60}.du:before{content:'— '}.mx{margin:2px 0 0 1.5em;font-style:italic;color:#4b5b60}
.none{color:#7a8a8f;font-style:italic}
.adv{margin-top:16px;padding:9px 12px;border-left:3px solid var(--a);background:#fbf8f2;border-radius:0 8px 8px 0}.adv h4{margin:0 0 4px;font-size:.78em;letter-spacing:.14em;text-transform:uppercase;color:var(--a)}
.adv ul{margin:0;padding-left:16px}.adv li{line-height:1.5}
.bottom{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-top:14px;position:relative}
.fu{border:1.5px solid var(--p);border-radius:8px;padding:6px 12px}.fu .k{display:block;font-size:.72em;letter-spacing:.12em;text-transform:uppercase;color:#7a8a8f}.fu .v{font-weight:700;color:var(--p);font-size:1.1em}
.sig{text-align:center;min-width:42%}.sig .ln{border-top:1px solid #1d2a2e;margin:34px 0 4px}.sig .sn{font-weight:700}.sig .sd{font-size:.88em;color:#4b5b60}
.foot{margin-top:10px;border-top:1px solid #e1e8ea;padding-top:6px;display:flex;justify-content:space-between;gap:10px;font-size:.8em;color:#7a8a8f;position:relative}
.nop{position:fixed;right:16px;bottom:16px;display:flex;gap:8px}.nop button{padding:9px 18px;font-size:14px;cursor:pointer;border-radius:999px;border:0;background:${p};color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.18)}
@media screen{body.pv{background:#fff;padding:0;overflow:hidden}}
@media print{.nop{display:none}body{background:#fff}.sheet{box-shadow:none}}`;

export function rxSheetHtml(d:RxData,org:Record<string,string>,paper:'a4'|'a5'='a4'){
 const dp=d.doctorProfile||{};const name=dp.name||d.doctor;
 const degree=shown(dp.qualifications);const role=[shown(dp.designation),shown(dp.specialty)&&!String(dp.designation||'').toLowerCase().includes(String(dp.specialty).toLowerCase())?shown(dp.specialty):''].filter(Boolean).join(' · ');
 const fallback=!degree&&!role&&d.doctorInfo?d.doctorInfo:'';
 const pt=d.patient;const ageSex=[pt.age!=null&&pt.age!==undefined?`${pt.age} yrs`:'',pt.gender||''].filter(Boolean).join(' / ');
 const meds=d.medicines.filter(m=>shown(m.medicine)).map(m=>{const g=dosage(m.frequency||'');
  return `<li class="med"><div class="mn">${esc(m.medicine)}${m.dose?`<span class="ds">${esc(m.dose)}</span>`:''}</div>
   <div class="mi">${g.pat?`<span class="pat">${esc(g.pat)}</span>`:''}${g.words?`<span class="fq">${esc(g.words)}</span>`:''}${m.duration?`<span class="du">${esc(m.duration)}</span>`:''}</div>
   ${m.instructions?`<div class="mx">${esc(m.instructions)}</div>`:''}</li>`;}).join('');
 const sec=(t:string,body:string,cls='')=>body?`<div class="sec ${cls}"><h4>${t}</h4>${body}</div>`:'';
 const para=(s:any)=>shown(s)?`<p>${esc(shown(s))}</p>`:'';
 const advice=lines(shown(d.advice));const t=hm(d.visitDate);
 const contact=[org.org_phone&&`Tel: ${org.org_phone}`,org.org_email,org.org_website].filter(Boolean).map(esc).join(' · ');
 return `<div class="sheet ${paper}">
 <div class="wm"><span>R<i>x</i></span></div>
 <div class="top">
  <div class="doc"><div class="nm">${esc(name)}</div>${degree?`<div class="q">${esc(degree)}</div>`:''}${role?`<div class="d">${esc(role)}</div>`:''}${fallback?`<div class="d">${esc(fallback)}</div>`:''}${shown(dp.licenseNo)?`<span class="reg">BMDC Reg. No: ${esc(dp.licenseNo)}</span>`:''}</div>
  <div class="cl"><div class="row">${org.org_logo?`<img src="${esc(org.org_logo)}" alt=""/>`:''}<div><div class="cn">${esc(org.org_name||'Clinic')}</div>${org.org_tagline?`<div class="tg">${esc(org.org_tagline)}</div>`:''}</div></div>
   <div class="ad">${org.org_address?esc(org.org_address)+'<br/>':''}${contact}${org.org_hours?`<br/>Hours: ${esc(org.org_hours)}`:''}</div></div>
 </div>
 <div class="band"></div>
 <div class="pt">
  <div><span class="k">Patient name</span><span class="v">${esc(pt.name)}</span></div>
  <div><span class="k">Age / Sex</span><span class="v">${esc(ageSex||'—')}</span></div>
  <div><span class="k">Patient ID</span><span class="v">${esc(pt.code||'—')}</span></div>
  <div><span class="k">Date</span><span class="v">${esc(dmy(d.visitDate))}${t?` <small style="font-weight:400;color:#7a8a8f">${t}</small>`:''}</span></div>
  ${pt.phone||pt.bloodGroup||pt.address?`<div class="pt2">${pt.phone?`<span>Phone: <b>${esc(pt.phone)}</b></span>`:''}${pt.bloodGroup?`<span>Blood group: <b>${esc(pt.bloodGroup)}</b></span>`:''}${pt.address?`<span>Address: <b>${esc(pt.address)}</b></span>`:''}</div>`:''}
 </div>
 <div class="body">
  <div class="left">
   ${sec('Chief complaints',para(d.symptoms))}
   ${sec('Diagnosis',para(d.diagnosis))}
   ${shown(pt.allergies)&&!/^none/i.test(String(pt.allergies))?sec('Allergy',para(pt.allergies),'warn'):''}
   ${d.treatment?sec('Treatment plan',`<p>${esc(d.treatment.procedure)}${d.treatment.sessions&&d.treatment.sessions>1?` — ${d.treatment.sessions} sessions`:''}</p>`):''}
   ${!shown(d.symptoms)&&!shown(d.diagnosis)&&!d.treatment?'<p class="none">Clinical notes on file.</p>':''}
  </div>
  <div class="right">
   <div class="rx">R<i>x</i></div>
   ${meds?`<ol class="meds">${meds}</ol>`:'<p class="none">No medicine prescribed.</p>'}
   ${advice.length?`<div class="adv"><h4>Advice</h4><ul>${advice.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}
  </div>
 </div>
 <div class="bottom">
  ${d.followUpDate?`<div class="fu"><span class="k">Next visit</span><span class="v">${esc(dmy(d.followUpDate))}</span></div>`:'<div></div>'}
  <div class="sig"><div class="ln"></div><div class="sn">${esc(name)}</div>${degree||role?`<div class="sd">${esc([degree,role].filter(Boolean).join(' · '))}</div>`:''}</div>
 </div>
 <div class="foot"><span>${esc(org.org_name||'')}${org.org_phone?` · ${esc(org.org_phone)}`:''}</span><span>${d.rxNo?`Rx ${esc(d.rxNo)} · `:''}Printed ${esc(dmy(new Date().toISOString()))} · Please bring this prescription on your next visit</span></div>
</div>`;
}
export const rxSheetDocument=(d:RxData,org:Record<string,string>,o:{paper?:'a4'|'a5';autoPrint?:boolean;preview?:boolean}={})=>{
 const paper=o.paper||'a4';const p=hex(org.org_primary_color,'#17343B'),a=hex(org.org_accent_color,'#B89A63');
 return `<!doctype html><html><head><meta charset="utf-8"><title>Prescription - ${esc(d.patient.name)}</title><style>@page{size:${paper==='a5'?'A5':'A4'} portrait;margin:0}${PAD_CSS(p,a)}</style></head>
<body class="${o.preview?'pv':''}">${rxSheetHtml(d,org,paper)}${o.preview?'':`<div class="nop"><button onclick="window.print()">Print</button></div>`}
${o.autoPrint?'<script>window.onload=function(){setTimeout(function(){window.print()},350)}</script>':''}</body></html>`;
};

const SLIP_CSS=`@page{margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff}
body{width:72mm;margin:0 auto;padding:4mm 2mm 8mm;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.35;color:#000}
.c{text-align:center}.org{font-size:15px;font-weight:800;letter-spacing:.08em}.sm{font-size:10.5px}.hr{border-top:1px dashed #000;margin:6px 0}
.row{display:flex;justify-content:space-between;gap:6px}.lbl{font-weight:700}.rx{font-size:22px;font-weight:800;font-family:Georgia,serif;margin:2px 0}
.med{margin:5px 0}.med b{font-size:13px}.med div{padding-left:14px;font-size:11.5px}.sign{margin-top:22px;text-align:center;border-top:1px solid #000;padding-top:3px;font-size:11px}
.nop{text-align:center;margin-top:14px}.nop button{padding:8px 18px;font-size:13px;cursor:pointer}@media print{.nop{display:none}}`;
export function rxHtml(d:RxData,org:Record<string,string>){
 const meds=d.medicines.map((m,i)=>`<div class="med"><b>${i+1}. ${esc(m.medicine)}</b>${m.dose?` — ${esc(m.dose)}`:''}<div>${[m.frequency,m.duration].filter(Boolean).map(esc).join(' · ')}${m.instructions?`<br/>${esc(m.instructions)}`:''}</div></div>`).join('');
 const t=hm(d.visitDate);const dp=d.doctorProfile||{};const info=[dp.qualifications,dp.designation,dp.licenseNo?`Reg. ${dp.licenseNo}`:''].map(shown).filter(Boolean).join(' · ')||d.doctorInfo||'';
 return `<div class="c"><div class="org">${esc(org.org_name||'Clinic')}</div>${org.org_address?`<div class="sm">${esc(org.org_address)}</div>`:''}${org.org_phone?`<div class="sm">Tel: ${esc(org.org_phone)}</div>`:''}</div>
<div class="hr"></div>
<div class="row"><span><span class="lbl">Patient:</span> ${esc(d.patient.name)}</span><span>${esc(dmy(d.visitDate))}${t?' '+t:''}</span></div>
<div class="row sm"><span>${[d.patient.code,d.patient.age!=null&&d.patient.age!==undefined?d.patient.age+' yrs':'',d.patient.gender].filter(Boolean).map(esc).join(' · ')}</span><span>${esc(d.patient.phone||'')}</span></div>
${shown(d.symptoms)?`<div class="sm" style="margin-top:4px"><span class="lbl">Complaint:</span> ${esc(d.symptoms)}</div>`:''}
${shown(d.diagnosis)?`<div class="sm"><span class="lbl">Diagnosis:</span> ${esc(d.diagnosis)}</div>`:''}
<div class="hr"></div><div class="rx">Rx</div>${meds||'<div class="sm">No medicines</div>'}
${d.treatment?`<div class="hr"></div><div class="sm"><span class="lbl">Treatment:</span> ${esc(d.treatment.procedure)}${d.treatment.sessions&&d.treatment.sessions>1?` (${d.treatment.sessions} sessions)`:''}</div>`:''}
${d.advice?`<div class="hr"></div><div class="sm"><span class="lbl">Advice:</span> ${esc(d.advice)}</div>`:''}
${d.followUpDate?`<div class="sm" style="margin-top:4px"><span class="lbl">Follow-up:</span> ${esc(dmy(d.followUpDate))}</div>`:''}
<div class="sign">${esc(dp.name||d.doctor)}${info?`<br/><span class="sm">${esc(info)}</span>`:''}</div>
<div class="c sm" style="margin-top:6px">Get well soon</div>`;
}
const FIT=`function fitPage(){var n=document.querySelector('.nop');var px=document.body.scrollHeight-(n?n.offsetHeight+14:0);var h=Math.max(60,Math.ceil(px/3.7795)+6);var s=document.createElement('style');s.textContent='@page{size:80mm '+h+'mm;margin:0}';document.head.appendChild(s);}`;
export const rxDocument=(d:RxData,org:Record<string,string>,autoPrint=true)=>`<html><head><meta charset="utf-8"><title>Prescription - ${esc(d.patient.name)}</title><style>${SLIP_CSS}</style></head><body>${rxHtml(d,org)}<div class="nop"><button onclick="window.print()">Print</button></div><script>${FIT}window.onload=function(){fitPage();${autoPrint?'setTimeout(function(){window.print()},300);':''}}</script></body></html>`;

export function printRx(d:RxData,org:Record<string,string>,paper:RxPaper='a4'){
 const w=window.open('','_blank',paper==='slip'?'width=420,height=720':'width=900,height=1000');if(!w)return false;
 w.document.open();w.document.write(paper==='slip'?rxDocument(d,org):rxSheetDocument(d,org,{paper,autoPrint:true}));w.document.close();return true;
}
