const esc=(v:any)=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const dmy=(v:any)=>{const s=String(v||'');if(!s)return '';const d=new Date(s);return isNaN(d.getTime())?s:d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});};
const hm=(v:any)=>{const s=String(v||'');const d=new Date(s);return isNaN(d.getTime())||s.length<=10?'':d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});};
const NL_=String.fromCharCode(10);
const shown=(v:any)=>{const s=String(v??'').trim();return s&&s!=='Not recorded'?s:'';};

export type RxPaper='a4'|'a5'|'slip';
export type RxDoctor={name?:string;designation?:string;qualifications?:string;specialty?:string;licenseNo?:string;phone?:string;email?:string;header?:{bn:Record<string,string>;en:Record<string,string>}|null};
export type RxData={doctor:string;doctorInfo?:string;doctorProfile?:RxDoctor;visitDate:string;
 patient:{name:string;code?:string;age?:number|null;gender?:string;phone?:string;address?:string;bloodGroup?:string;allergies?:string};
 symptoms?:string;diagnosis?:string;advice?:string;followUpDate?:string;history?:string;observations?:string;investigations?:string;followUpNote?:string;treatment?:{procedure:string;sessions?:number}|null;
 medicines:{medicine:string;dose?:string;frequency?:string;duration?:string;instructions?:string}[];rxNo?:string};

const PATRX=/\(?\s*([\d½]+\s*\+\s*[\d½]+\s*\+\s*[\d½]+(?:\s*\+\s*[\d½]+)?)\s*\)?/;
const dosage=(f:string)=>{const m=String(f||'').match(PATRX);let pat=m?m[1].replace(/\s+/g,''):'';const words=String(f||'').replace(PATRX,'').trim();if(pat&&/[\u0980-\u09FF]/.test(words))pat=pat.replace(/[1-9]/g,d=>'০১২৩৪৫৬৭৮৯'[+d]);return {pat,words};};
const lines=(s:string)=>String(s||'').split(/\n|;|•/).map(x=>x.trim()).filter(Boolean);
const hex=(v:any,d:string)=>/^#[0-9a-f]{6}$/i.test(String(v||''))?String(v):d;

// The A4 / A5 prescription is the same page the doctor writes on: Bangla + English header, one patient row,
// complaint / history / examination / diagnosis / investigation on the left, Rx lines, advice,
// follow-up and treatment plan on the right, signature at the bottom.
const PAD_CSS=(p:string,a:string)=>`*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#111;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:'Segoe UI','Nirmala UI','Noto Sans Bengali',Roboto,Arial,Helvetica,sans-serif}
.sheet{position:relative;margin:0 auto;background:#fff;display:flex;flex-direction:column}
.sheet.a4{width:210mm;min-height:297mm;padding:11mm 12mm 8mm;font-size:13.5px}
.sheet.a5{width:148mm;min-height:210mm;padding:8mm 8mm 6mm;font-size:11px}
.hd{display:grid;grid-template-columns:1fr 1fr;gap:16px;padding-bottom:7px;border-bottom:1.5px solid #222}
.hd .s{line-height:1.4;min-height:1em}.hd .en{text-align:right}
.hd .n{font-size:1.38em;font-weight:700;color:#1565C0}.hd .d{color:#222}.hd .r{font-weight:700;color:#D32F2F;font-size:1.05em}
.pl{display:grid;grid-template-columns:1.5fr 1fr 1.2fr auto;gap:14px;padding:7px 2px;border-bottom:1.5px solid #222;font-size:1.05em}
.pl b{font-weight:600}.pl .g{color:#555}
.alg{padding:4px 2px;color:#C62828;font-weight:600;border-bottom:1px solid #ddd}
.body{flex:1;display:grid;grid-template-columns:33% 1fr;min-height:150mm}
.left{border-right:1.5px solid #222;padding:12px 12px 8px 2px}.right{padding:8px 2px 8px 18px}
.sec{margin-bottom:16px}.sec h4{margin:0 0 5px;font-size:1.3em;font-weight:700;color:#111}.sec p{margin:0;line-height:1.45}
.left ul{margin:0;padding-left:19px}.left li{margin:2px 0;line-height:1.45}
.rxh{font-size:2.5em;font-weight:700;line-height:1;margin:2px 0 8px}
.meds{list-style:none;margin:0 0 16px;padding:0}.m{margin:0 0 11px;page-break-inside:avoid}
.mn{font-size:1.25em;line-height:1.3}
.ln1{margin:1px 0 0 1.4em;font-size:.98em;font-weight:600;line-height:1.35}
.ld{margin:1px 0 0 1.4em;display:flex;flex-wrap:wrap;align-items:baseline;font-size:.98em;font-weight:600;line-height:1.2}
.dt{flex:none;margin:0 7px;color:#666}.dt:before{content:"—"}.nw{white-space:nowrap}.md{text-align:center}
.right ol.adv{margin:0;padding-left:20px}.right ol.adv li{margin:3px 0;line-height:1.45}
.none{color:#777;font-style:italic}
.sigrow{display:flex;justify-content:flex-end;margin-top:14px}
.sig{min-width:44%;text-align:center}.sig .l{border-top:1px solid #111;margin-top:32px;padding-top:3px}.sig .sn{font-weight:700}.sig .sd{font-size:.9em;color:#444}
.foot{display:flex;justify-content:space-between;gap:12px;margin-top:10px;padding-top:5px;border-top:1px solid #bbb;font-size:.78em;color:#666}
.nop{position:fixed;right:16px;bottom:16px;display:flex;gap:8px}.nop button{padding:9px 18px;font-size:14px;cursor:pointer;border-radius:999px;border:0;background:${p};color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.18)}
@media screen{body.pv{background:#fff;padding:0;overflow:hidden}}
@media print{.nop{display:none}body{background:#fff}.sheet{box-shadow:none}}`;

const bnDigits=(s:string)=>s.replace(/[1-9]/g,d=>'০১২৩৪৫৬৭৮৯'[+d]);
// one line: schedule — remark — duration
const leaderHtml=(parts:string[])=>{const p=parts.filter(Boolean);if(!p.length)return '';if(p.length===1)return `<div class="ln1">${esc(p[0])}</div>`;
 return `<div class="ld">${p.map((t,i)=>`${i?'<span class="dt"></span>':''}<span class="${i===0||i===p.length-1?'nw':'md'}">${esc(t)}</span>`).join('')}</div>`;};
const schedOf=(f:string)=>{const g=dosage(f||'');return g.pat?`${g.pat.split('+').join(' + ')}${g.words?' '+g.words:''}`.trim():String(f||'').trim();};

export function rxSheetHtml(d:RxData,org:Record<string,string>,paper:'a4'|'a5'='a4'){
 const dp=d.doctorProfile||{};const pt=d.patient;
 // same header as the pad: the doctor's saved Bangla / English lines, else the profile in English
 const en0={name:dp.name||d.doctor,degree:shown(dp.qualifications),specialty:shown(dp.specialty),designation:shown(dp.designation),institution:org.org_name||''};
 const hd:{bn:Record<string,string>;en:Record<string,string>}=dp.header||{bn:{},en:en0};const sd=(v:Record<string,string>|undefined,cls:string)=>{const x=v||{};
  return `<div class="s ${cls}">${x.name?`<div class="n">${esc(x.name)}</div>`:''}${x.degree?`<div class="d">${esc(x.degree)}</div>`:''}${x.specialty?`<div class="d">${esc(x.specialty)}</div>`:''}${x.designation?`<div class="r">${esc(x.designation)}</div>`:''}${x.institution?`<div class="d">${esc(x.institution)}</div>`:''}</div>`;};
 const sigName=(hd.en&&hd.en.name)||(hd.bn&&hd.bn.name)||en0.name;const sigRole=[hd.en&&hd.en.degree,hd.en&&hd.en.designation].filter(Boolean).join(' · ');
 const ageTxt=pt.age!=null&&pt.age!==undefined?`${pt.age} Years`:'';
 const L=(s:any)=>String(shown(s)).split(NL_).map(x=>x.trim()).filter(Boolean);
 const left=(t:string,s:any)=>{const l=L(s);return l.length?`<div class="sec"><h4>${t}</h4><ul>${l.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:'';};
 const meds=d.medicines.filter(m=>shown(m.medicine)).map((m,i)=>`<li class="m"><div class="mn">${i+1}. ${esc(m.medicine)}${m.dose?` ${esc(m.dose)}`:''}</div>${leaderHtml([schedOf(m.frequency||''),String(m.instructions||'').trim(),String(m.duration||'').trim()])}</li>`).join('');
 const adv=lines(shown(d.advice));
 const fu=[d.followUpDate?dmy(d.followUpDate):'',shown(d.followUpNote)].filter(Boolean).join(' — ');
 const contact=[org.org_name,org.org_address,org.org_phone&&`Tel: ${org.org_phone}`,org.org_hours&&`Hours: ${org.org_hours}`].filter(Boolean).map(esc).join(' · ');
 const allergy=shown(pt.allergies)&&!/^none/i.test(String(pt.allergies));
 return `<div class="sheet ${paper}">
 <div class="hd">${sd(hd.bn,'bn')}${sd(hd.en,'en')}</div>
 <div class="pl"><div>Name: <b>${esc(pt.name)}</b></div><div>ID: <b>${esc(pt.code||'—')}</b></div><div>Age: <b>${esc(ageTxt||'—')}</b>${pt.gender?` <span class="g">· ${esc(pt.gender)}</span>`:''}</div><div>Date: <b>${esc(dmy(d.visitDate))}</b></div></div>
 ${allergy?`<div class="alg">Allergy: ${esc(String(pt.allergies))}</div>`:''}
 <div class="body">
  <div class="left">${left('Chief Complaint',d.symptoms)}${left('History',d.history)}${left('On Examinations',d.observations)}${left('Diagnosis',d.diagnosis)}${left('Investigation',d.investigations)}</div>
  <div class="right">
   <div class="rxh">Rx,</div>
   ${meds?`<ol class="meds">${meds}</ol>`:'<p class="none">No medicine prescribed.</p>'}
   ${adv.length?`<div class="sec"><h4>Advices</h4><ol class="adv">${adv.map(x=>`<li>${esc(x)}</li>`).join('')}</ol></div>`:''}
   ${fu?`<div class="sec"><h4>Follow-up</h4><p>${esc(fu)}</p></div>`:''}
   ${d.treatment?`<div class="sec"><h4>Treatment Plan</h4><p>${esc(d.treatment.procedure)}${d.treatment.sessions&&d.treatment.sessions>1?` — ${d.treatment.sessions} sessions`:''}</p></div>`:''}
  </div>
 </div>
 <div class="sigrow"><div class="sig"><div class="l"></div><div class="sn">${esc(sigName)}</div>${sigRole?`<div class="sd">${esc(sigRole)}</div>`:''}</div></div>
 <div class="foot"><span>${contact}</span><span>${d.rxNo?`Rx ${esc(d.rxNo)} · `:''}Printed ${esc(dmy(new Date().toISOString()))} · Please bring this prescription on your next visit</span></div>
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
