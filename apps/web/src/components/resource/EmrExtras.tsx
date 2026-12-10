'use client';
// Client card → EMR: the Medical history hero (health questionnaire with Request update, History, Update, View,
// Print and Share securely), the 3-step questionnaire viewer/editor, its change log and the allergy list.
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {Eye,FileText,History,Lock,MoreVertical,Pencil,Printer,RefreshCw,Send,ShieldCheck,Stethoscope,X} from 'lucide-react';
import {api} from '@/lib/api';
import {fmtDate} from '@/lib/format';
import {useMeta} from '@/lib/meta';
import {useOrg} from '@/lib/org';
import {useToast} from '../ui';

type Any=Record<string,any>;
type Q={key:string;label:string;kind?:'yn'|'text'|'long';showIf?:[string,string]};
type Version={at:string;by:string;answers:Record<string,string>};
const SECTIONS:{key:string;title:string;intro?:string;qs:Q[]}[]=[
 {key:'details',title:'Details',qs:[{key:'dob',label:'Date of birth'},{key:'address',label:'Address',kind:'long'},{key:'contact',label:'Contact number'},{key:'email',label:'Email'},{key:'nextOfKin',label:'Next of kin'},{key:'relationship',label:'Relationship'},{key:'kinPhone',label:'Next of kin contact number'},{key:'gp',label:'GP and practice'},
  {key:'prevAesthetic',label:'Have you previously received any aesthetic treatments (e.g. laser, peels, dermabrasion etc)?',kind:'yn'},{key:'prevAestheticWhat',label:'If yes, please give more details',kind:'long',showIf:['prevAesthetic','Yes']},
  {key:'fillerBotox',label:'Have you had any dermal filler treatment or botulinum toxin?',kind:'yn'},{key:'swallowing',label:'Do you have any difficulty swallowing?',kind:'yn'},{key:'medicalTreatment',label:'Are you currently receiving any medical treatment?',kind:'yn'},
  {key:'supplements',label:'Are you currently taking any dietary supplements or medications?',kind:'yn'},{key:'medsList',label:'If yes, which ones?',kind:'long',showIf:['supplements','Yes']},{key:'surgery',label:'Have you had previous surgery?',kind:'yn'},
  {key:'hormones',label:'Do you have any problems with hormones, irregular periods?',kind:'yn'},{key:'myasthenia',label:'Do you suffer from myasthenia gravis or Eaton Lambert syndrome?',kind:'yn'},
  {key:'reaction',label:'Have you ever had a reaction to any brand of botulinum toxin type A or dermal filler?',kind:'yn'},{key:'pregnant',label:'Are you pregnant or breastfeeding?',kind:'yn'},{key:'conditions',label:'Any other medical conditions we should know about?',kind:'long'}]},
 {key:'social',title:'Family & Social',qs:[{key:'smoke',label:'Do you smoke?',kind:'yn'},{key:'perDay',label:'If yes, how many per day',showIf:['smoke','Yes']},{key:'everSmoked',label:'If no, have you ever smoked?',kind:'yn',showIf:['smoke','No']},{key:'alcohol',label:'Do you drink alcohol?',kind:'yn'},
  {key:'anaphylaxis',label:'Do you suffer from allergies/anaphylaxis?',kind:'yn'},{key:'weight',label:'Weight (kg)'},{key:'height',label:'Height (cm)'},{key:'hospital',label:'Have you ever been admitted to hospital?',kind:'yn'},{key:'familyHistory',label:'Do you have any family history (such as cancer)?',kind:'long'}]},
 {key:'consent',title:'Consent',intro:'If you have any questions about the above please discuss these with your practitioner. If the answer is yes to any of the above, your practitioner may ask for further details. Treatment may be refused if it is not considered in your best interest to proceed.',qs:[{key:'signature',label:'Patient signature (type full name)'},{key:'signedOn',label:'Date'}]}];
const ALL=SECTIONS.flatMap(s=>s.qs);
const visible=(q:Q,a:Record<string,string>)=>!q.showIf||a[q.showIf[0]]===q.showIf[1];
const lines=(v:any)=>String(v||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
const when=(v:string)=>new Date(v).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});

export function useQuestionnaire(id?:string){
 const [s,setS]=useState<{versions:Version[];shares:Any[]}|null>(null);
 const load=useCallback(()=>{if(!id)return;api<any>(`/modules/patients/${id}/questionnaire`).then(setS).catch(()=>setS({versions:[],shares:[]}));},[id]);
 useEffect(()=>{load();},[load]);return {q:s,reload:load};
}

export function MedicalHistoryHero({patient,meds,conditions,onChanged}:{patient:Any;meds:number;conditions:number;onChanged:()=>void}){
 const meta=useMeta();const {q,reload}=useQuestionnaire(patient.id);const [mode,setMode]=useState<''|'view'|'edit'|'log'|'share'>('');const org=useOrg();
 const cur=q?.versions[0];const allergies=lines(patient.allergies).filter(x=>!/^(none|nkda)/i.test(x)).length;const canEdit=meta.can('patients','edit')&&!!patient.id;
 const prefill=useMemo<Record<string,string>>(()=>({dob:patient.dateOfBirth||'',address:patient.address||'',contact:patient.phone||'',email:patient.email||'',...(cur?.answers||{})}),[patient,cur]);
 const print=()=>{const a:Record<string,string>=cur?.answers||prefill;const w=window.open('','_blank','width=900,height=1000');if(!w)return;const e=(v:any)=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;');
  w.document.write(`<html><head><meta charset="utf-8"><title>Medical History Questionnaire — ${e(patient.name)}</title><style>body{font-family:Segoe UI,Arial;padding:34px;color:#1f2d33;font-size:13px}h1{font-size:18px;margin:0}h2{font-size:15px;margin:22px 0 8px;border-bottom:1px solid #ddd;padding-bottom:4px}.q{margin:8px 0}.q b{display:block;font-weight:600}.q span{color:#444}.c p{font-weight:700}</style></head><body>
  <h1>${e(org.org_name||'')} — Medical History Questionnaire</h1><p>${e(patient.name)}${patient.patientCode?` · ${e(patient.patientCode)}`:''}${cur?` · Updated ${e(when(cur.at))}`:' · Not completed yet'}</p>
  ${SECTIONS.map(s=>`<h2>${e(s.title)}</h2>${s.intro?`<div class="c">${s.intro.split('. ').map(x=>`<p>${e(x.replace(/\.$/,''))}.</p>`).join('')}</div>`:''}${s.qs.filter(x=>visible(x,a)).map(x=>`<div class="q"><b>${e(x.label)}</b><span>${e(a[x.key]||'Not answered')}</span></div>`).join('')}`).join('')}<script>window.print()</script></body></html>`);w.document.close();};
 const B=({icon:I,label,on,primary}:{icon:any;label:string;on:()=>void;primary?:boolean})=><button type='button' onClick={on} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium ${primary?'bg-white text-[#0F2A44]':'border border-white/25 text-white hover:bg-white/10'}`}><I size={14}/>{label}</button>;
 return <>
  <section className='rounded-2xl bg-[#0F2A44] p-5 text-white' aria-label='Medical history'>
   <div className='flex flex-wrap items-start gap-4'>
    <span className='grid h-11 w-11 place-items-center rounded-xl bg-white/10'><Stethoscope size={20}/></span>
    <div className='min-w-0 flex-1'><p className='text-[11px] font-semibold uppercase tracking-[.14em] text-white/60'>Medical history</p><p className='text-[19px] font-semibold'>Health Questionnaire</p>
     <p className='mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-white/70'><span>{cur?`Updated ${fmtDate(cur.at.slice(0,10))}`:'Not completed yet'}</span><span className='text-amber-300'>{allergies} allerg{allergies===1?'y':'ies'}</span><span>{meds} active med{meds===1?'':'s'}</span><span>{conditions} condition{conditions===1?'':'s'}</span>{q&&q.versions.length>1&&<span>{q.versions.length} versions</span>}</p></div>
    <div className='flex flex-wrap gap-2'>
     {canEdit&&<B icon={RefreshCw} label='Request Update' on={()=>setMode('share')}/>}
     <B icon={History} label='History' on={()=>setMode('log')}/>
     {canEdit&&<B icon={Pencil} label={cur?'Update':'Complete'} on={()=>setMode('edit')}/>}
     <B icon={Eye} label='View' on={()=>setMode('view')}/>
     <B icon={Printer} label='Print' on={print}/>
     {canEdit&&<B icon={ShieldCheck} label='Share Securely' on={()=>setMode('share')} primary/>}</div></div>
  </section>
  {(mode==='view'||mode==='edit')&&<Questionnaire patient={patient} initial={prefill} readOnly={mode==='view'} onClose={()=>setMode('')} onSaved={()=>{reload();onChanged();setMode('');}}/>}
  {mode==='log'&&<ChangeLog versions={q?.versions||[]} onClose={()=>setMode('')}/>}
  {mode==='share'&&<ShareForms patient={patient} shares={q?.shares||[]} done={!!cur} onClose={()=>setMode('')} onShared={reload}/>}
 </>;
}

function Questionnaire({patient,initial,readOnly,onClose,onSaved}:{patient:Any;initial:Record<string,string>;readOnly:boolean;onClose:()=>void;onSaved:()=>void}){
 const toast=useToast();const [step,setStep]=useState(0);const [a,setA]=useState<Record<string,string>>(initial);const [busy,setBusy]=useState(false);const [big,setBig]=useState(false);
 const sec=SECTIONS[step];const set=(k:string,v:string)=>setA(x=>({...x,[k]:v}));
 const save=async()=>{setBusy(true);try{await api(`/modules/patients/${patient.id}/questionnaire`,{method:'PUT',body:JSON.stringify({answers:a})});toast.push('ok','Medical history saved');onSaved();}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const inp='mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-[14px] outline-none focus:border-[#1976D2]';
 return <div className='fixed inset-0 z-[85] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div role='dialog' aria-modal='true' aria-label='Medical History Questionnaire' className={`flex max-h-[calc(92vh/var(--z))] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ${big?'max-w-[1100px]':'max-w-[760px]'}`}>
   <div className='flex items-center gap-3 bg-[#1F2A33] px-5 py-3 text-white'>{readOnly&&<span className='rounded bg-white/15 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider'>View only</span>}<p className='flex-1 truncate text-[14.5px] font-semibold'>{patient.name} - Medical History Questionnaire</p>
    <button type='button' aria-label={big?'Smaller':'Bigger'} onClick={()=>setBig(b=>!b)} className='rounded p-1 hover:bg-white/10'><FileText size={15}/></button><button type='button' aria-label='Close' onClick={onClose} className='rounded p-1 hover:bg-white/10'><X size={16}/></button></div>
   <div className='flex gap-2 border-b border-slate-100 px-5 py-3'>{SECTIONS.map((s,i)=><button key={s.key} type='button' onClick={()=>setStep(i)} className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[13px] font-medium ${i===step?'bg-[#1976D2] text-white':'text-slate-600 hover:bg-slate-100'}`}><span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${i===step?'bg-white/25':'bg-slate-100'}`}>{i+1}</span>{s.title}</button>)}</div>
   <div className='flex-1 overflow-y-auto px-7 py-5'>
    <h3 className='text-[17px] font-semibold text-slate-900'>{sec.title}</h3>
    {sec.intro&&<div className='mt-3 space-y-2 text-[14px] text-slate-700'>{sec.intro.split('. ').map((x,i)=><p key={i}>{x.replace(/\.$/,'')}.</p>)}</div>}
    {step===0&&<p className='mt-4 text-[13px] font-semibold uppercase tracking-wider text-slate-500'>Please complete the following questionnaire</p>}
    <div className='mt-3 space-y-4'>{sec.qs.filter(q=>visible(q,a)).map(q=><div key={q.key}><p className='text-[14px] font-semibold text-slate-800'>{q.label}</p>
     {readOnly?<p className='mt-1 whitespace-pre-wrap text-[14px] text-slate-600'>{a[q.key]||<span className='text-slate-400'>Not answered</span>}</p>
     :q.kind==='yn'?<div className='mt-1.5 flex gap-2'>{['Yes','No'].map(v=><button key={v} type='button' aria-pressed={a[q.key]===v} onClick={()=>set(q.key,a[q.key]===v?'':v)} className={`rounded-lg border px-4 py-1.5 text-[13.5px] ${a[q.key]===v?'border-[#1976D2] bg-[#F3F8FD] font-semibold text-[#1565C0]':'border-slate-200 hover:bg-slate-50'}`}>{v}</button>)}</div>
     :q.kind==='long'?<textarea rows={2} value={a[q.key]||''} onChange={e=>set(q.key,e.target.value)} maxLength={600} className={inp}/>
     :<input type={q.key==='signedOn'||q.key==='dob'?'date':'text'} value={a[q.key]||''} onChange={e=>set(q.key,e.target.value)} maxLength={200} className={`${inp} ${q.key==='signature'?'font-[cursive] text-[18px]':''}`}/>}</div>)}</div></div>
   <div className='flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3'>
    {step>0&&<button type='button' onClick={()=>setStep(s=>s-1)} className='btn-outline'>Back</button>}
    {step<SECTIONS.length-1?<button type='button' onClick={()=>setStep(s=>s+1)} className='rounded-xl bg-[#1976D2] px-4 py-2 text-[14px] font-semibold text-white'>Next section</button>
    :readOnly?<button type='button' onClick={onClose} className='btn-outline'>Close</button>:<button type='button' disabled={busy} onClick={save} className='rounded-xl bg-[#1976D2] px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-50'>{busy?'Saving…':'Save Form'}</button>}</div>
  </div></div>;
}

function ChangeLog({versions,onClose}:{versions:Version[];onClose:()=>void}){
 const [i,setI]=useState(0);const v=versions[i];const prev=versions[i+1];
 return <div className='fixed inset-0 z-[85] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div role='dialog' aria-modal='true' aria-label='Medical history change log' className='flex max-h-[calc(88vh/var(--z))] w-full max-w-[900px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl'>
   <div className='flex items-start gap-3 border-b border-slate-100 px-6 py-4'><span className='grid h-9 w-9 place-items-center rounded-full bg-sky-50 text-[#1976D2]'><History size={17}/></span><div className='flex-1'><h3 className='text-[17px] font-semibold'>Medical history — change log</h3><p className='text-[12.5px] text-slate-500'>{versions.length} saved version{versions.length===1?'':'s'} · field-level changes</p></div><button type='button' aria-label='Close' onClick={onClose} className='grid h-8 w-8 place-items-center rounded-full hover:bg-slate-100'><X size={17}/></button></div>
   {!versions.length?<p className='p-10 text-center text-[14px] text-slate-500'>The questionnaire has not been saved yet.</p>:
   <div className='grid min-h-0 flex-1 md:grid-cols-[220px_1fr]'>
    <div className='overflow-y-auto border-r border-slate-100 p-3'><p className='px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500'>Versions</p>
     {versions.map((x,k)=><button key={x.at} type='button' onClick={()=>setI(k)} className={`mt-1.5 w-full rounded-lg px-3 py-2 text-left text-[13px] ${k===i?'bg-sky-50 ring-1 ring-sky-200':'hover:bg-slate-50'}`}><span className='font-semibold'>v{versions.length-k}</span> · {when(x.at)}{k===0&&<span className='ml-1 rounded bg-emerald-50 px-1.5 text-[10.5px] font-bold text-emerald-700'>CURRENT</span>}<span className='block text-[11.5px] text-slate-500'>{String(x.by).split('@')[0]}</span></button>)}</div>
    <div className='overflow-y-auto p-5'><ul className='space-y-3'>{ALL.filter(q=>v.answers[q.key]!==undefined&&v.answers[q.key]!=='').map(q=>{const changed=prev&&String(prev.answers[q.key]||'')!==String(v.answers[q.key]||'');
     return <li key={q.key} className={`rounded-lg border px-4 py-2.5 ${changed?'border-amber-200 bg-amber-50':'border-slate-200'}`}><p className='text-[13.5px] font-semibold text-slate-800'>{q.label}</p><p className='text-[13.5px] text-slate-600'>{v.answers[q.key]}</p>{changed&&<p className='text-[12px] text-amber-700'>Was: {prev!.answers[q.key]||'not answered'}</p>}</li>;})}</ul></div></div>}
  </div></div>;
}

function ShareForms({patient,shares,done,onClose,onShared}:{patient:Any;shares:Any[];done:boolean;onClose:()=>void;onShared:()=>void}){
 const toast=useToast();const [email,setEmail]=useState(!!patient.email);const [sms,setSms]=useState(!!patient.phone);const [comment,setComment]=useState('');const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 const go=async()=>{const channels=[...(email?['Email']:[]),...(sms?['SMS']:[])];if(!channels.length){setErr('Turn on email or SMS.');return;}setBusy(true);setErr('');
  try{const r:any=await api(`/modules/patients/${patient.id}/questionnaire/share`,{method:'POST',body:JSON.stringify({channels,comment})});toast.push('ok',`Shared by ${r.sent.join(' and ')}`);if(r.failed?.length)toast.push('err',r.failed.join(' · '));onShared();onClose();}catch(e:any){setErr(e.message);}finally{setBusy(false);}};
 const Tog=({on,set,label,hint,disabled}:{on:boolean;set:(v:boolean)=>void;label:string;hint:string;disabled?:boolean})=><label className={`flex items-start gap-3 ${disabled?'opacity-50':''}`}><button type='button' role='switch' aria-checked={on} disabled={disabled} onClick={()=>set(!on)} className={`mt-0.5 h-5 w-9 shrink-0 rounded-full p-0.5 transition ${on?'bg-[#1976D2]':'bg-slate-300'}`}><span className={`block h-4 w-4 rounded-full bg-white transition ${on?'translate-x-4':''}`}/></button><span><b className='block text-[13.5px] font-semibold'>{label}</b><span className='text-[12px] text-slate-500'>{hint}</span></span></label>;
 return <div className='fixed inset-0 z-[85] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div role='dialog' aria-modal='true' aria-label='Share Forms' className='flex max-h-[calc(90vh/var(--z))] w-full max-w-[980px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl'>
   <div className='flex items-start gap-3 bg-gradient-to-r from-[#0B3A6E] to-[#1976D2] px-6 py-4 text-white'><span className='grid h-9 w-9 place-items-center rounded-lg bg-white/15'><Lock size={16}/></span><div className='flex-1'><p className='text-[11px] font-semibold uppercase tracking-wider text-white/70'>Secure share</p><p className='text-[17px] font-semibold'>Share Forms</p><p className='text-[12.5px] text-white/80'>{patient.name}’s record, sent by email and/or SMS.</p></div>
    <span className='rounded-full bg-white/15 px-3 py-1 text-[12px]'>Share history {shares.length}</span><button type='button' aria-label='Close' onClick={onClose} className='grid h-8 w-8 place-items-center rounded-full bg-white/15 hover:bg-white/25'><X size={16}/></button></div>
   <div className='grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[1fr_360px]'>
    <div className='p-6'><p className='text-[11.5px] font-semibold uppercase tracking-wider text-slate-500'>Sharing these forms</p>
     <div className='mt-2 flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3'><FileText size={18} className='text-[#1976D2]'/><div className='flex-1'><p className='text-[14px] font-semibold'>Health Questionnaire</p><p className='text-[12px] text-slate-500'>{done?'Completed':'Not completed yet — the client will be asked to fill it in'}</p></div></div>
     {shares.length>0&&<><p className='mt-6 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500'>Share history</p><ul className='mt-2 space-y-1.5 text-[13px] text-slate-600'>{shares.map((s,k)=><li key={k}>{when(s.at)} · {(s.channels||[]).join(' + ')} · {String(s.by).split('@')[0]}</li>)}</ul></>}</div>
    <div className='space-y-4 border-l border-slate-100 bg-slate-50/60 p-6'><p className='text-[11.5px] font-semibold uppercase tracking-wider text-slate-500'>Share with</p>
     <div className='flex items-center gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200'><span className='grid h-9 w-9 place-items-center rounded-full bg-sky-100 text-[12px] font-semibold text-sky-700'>{String(patient.name||'?').split(' ').map((x:string)=>x[0]).slice(0,2).join('')}</span><div className='min-w-0'><p className='truncate text-[14px] font-semibold'>{patient.name}</p><p className='truncate text-[12px] text-slate-500'>{patient.email||'No email on file'}</p></div></div>
     <Tog on={email} set={setEmail} disabled={!patient.email} label='Send by email' hint={patient.email?`To ${patient.email}`:'No email address on file'}/>
     <Tog on={sms} set={setSms} disabled={!patient.phone} label='Also share via SMS' hint={patient.phone?`To ${patient.phone}`:'No mobile number on file'}/>
     <label className='block'><span className='flex items-center justify-between text-[13px] font-semibold'>Write a comment for the message</span><textarea rows={3} value={comment} onChange={e=>setComment(e.target.value)} maxLength={500} className='mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-[14px]'/></label>
     {err&&<p role='alert' className='rounded-lg bg-red-50 p-2.5 text-[13px] text-red-600'>{err}</p>}</div></div>
   <div className='flex items-center justify-between border-t border-slate-100 px-6 py-3'><span className='text-[12.5px] text-slate-500'>{shares.length} share{shares.length===1?'':'s'} so far</span><div className='flex gap-2'><button type='button' onClick={onClose} className='btn-outline'>Close</button><button type='button' disabled={busy} onClick={go} className='inline-flex items-center gap-1.5 rounded-xl bg-[#1976D2] px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-50'><Send size={14}/>{busy?'Sharing…':'Share Securely'}</button></div></div>
  </div></div>;
}

const SEVC:Record<string,string>={Fatal:'bg-red-600 text-white',Severe:'bg-red-50 text-red-700','Moderate to severe':'bg-orange-50 text-orange-700',Moderate:'bg-amber-50 text-amber-700','Mild to moderate':'bg-yellow-50 text-yellow-700',Mild:'bg-lime-50 text-lime-700',Unknown:'bg-slate-100 text-slate-600'};
export function AllergyList({patient,onAdd,onChanged}:{patient:Any;onAdd:()=>void;onChanged:()=>void}){
 const meta=useMeta();const toast=useToast();const [menu,setMenu]=useState(-1);
 const list=lines(patient.allergies).filter(x=>!/^(none|no|nil|n\/a|-)$/i.test(x));
 const parse=(x:string)=>{const m=/^(.*?)\s+—\s+(.+?)\s+\((drug|non-drug)\)(?:\s+·\s+Reaction:\s+(.*))?$/.exec(x);return m?{name:m[1],sev:m[2],type:m[3]==='drug'?'Drug allergy':'Non-Drug allergy',reaction:m[4]||''}:{name:x,sev:'',type:/^NKDA/i.test(x)?'NKDA':'',reaction:''};};
 const remove=async(i:number)=>{setMenu(-1);try{await api(`/modules/patients/${patient.id}`,{method:'PATCH',body:JSON.stringify({allergies:list.filter((_,k)=>k!==i).join('\n')})});toast.push('ok','Allergy removed');onChanged();}catch(e:any){toast.push('err',e.message);}};
 return <div className='rounded-2xl border border-slate-200 bg-white p-4'>
  <div className='mb-3 flex items-center justify-between'><h4 className='text-[15px] font-semibold'>Allergies <span className='ml-1 rounded-full bg-slate-100 px-2 text-[12px] text-slate-500'>{list.length}</span></h4>{meta.can('patients','edit')&&<button type='button' onClick={onAdd} className='rounded-full bg-[#1976D2] px-4 py-1.5 text-[13px] font-semibold text-white'>Add Allergy</button>}</div>
  {!list.length?<p className='py-6 text-center text-[13.5px] text-slate-500'>No allergies recorded.</p>:<ul className='space-y-2'>{list.map((x,i)=>{const a=parse(x);return <li key={i} className='relative flex items-start gap-3 rounded-xl border border-slate-200 px-4 py-3'>
   <div className='min-w-0 flex-1'><p className='flex flex-wrap items-center gap-2 text-[14.5px] font-semibold'>{a.name}{a.sev&&<span className={`rounded px-1.5 py-0.5 text-[11.5px] font-semibold ${SEVC[a.sev]||SEVC.Unknown}`}>{a.sev}</span>}{a.type&&<span className='rounded bg-slate-100 px-1.5 py-0.5 text-[11.5px] font-medium text-slate-600'>{a.type}</span>}</p>{a.reaction&&<p className='mt-0.5 text-[13px] text-slate-600'>Reaction: {a.reaction}</p>}</div>
   {meta.can('patients','edit')&&<button type='button' aria-label={`Options for ${a.name}`} onClick={()=>setMenu(m=>m===i?-1:i)} className='rounded p-1 text-slate-500 hover:bg-slate-100'><MoreVertical size={15}/></button>}
   {menu===i&&<div className='absolute right-3 top-10 z-10 w-36 rounded-lg border border-slate-200 bg-white py-1 shadow-lg'><button type='button' onClick={()=>remove(i)} className='w-full px-3 py-2 text-left text-[13px] text-red-600 hover:bg-red-50'>Remove</button></div>}</li>;})}</ul>}
 </div>;
}
