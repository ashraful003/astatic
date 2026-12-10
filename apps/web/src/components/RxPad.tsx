'use client';
// Prescription pad: the doctor's letterhead, the patient line, and the sections of a prescription.
// Every "+" opens a picker filled from MySQL (rxterms, products, services); the bottom bar saves the visit.
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Plus,PlusCircle,Search,ChevronDown,Check,X,Pencil,Save,Send,Printer,Settings,FilePlus2,Trash2,ArrowRightLeft,XCircle,Menu as MenuIcon,CalendarDays,ChevronLeft,ChevronRight,History} from 'lucide-react';
import {useSearchParams} from 'next/navigation';
import {api} from '@/lib/api';
import {useOrg} from '@/lib/org';
import {useMeta} from '@/lib/meta';
import {printRx,RxData} from '@/lib/rxPrint';
import {useAuth} from './AuthProvider';
import {useRxPaper} from './RxPreview';
import {Modal,useToast} from './ui';
import {RX_FORM_ROLES} from './NewRxModal';
import RxModal from './RxModal';

type Term={id:string;section:string;name:string;tab:string;kind:'term'|'group'|'template';items:string[]};
type Tpl={id:string;name:string;pad:Partial<Pad>};
type Item={name:string;tab?:string;n?:string;unit?:string;note?:string};
type Med={medicine:string;mode:'oral'|'topical';s:[string,string,string];unit:string;q:string;qUnit:string;sn:string;sUnit:string;dn:string;dUnit:string;prn:boolean;remarks:string};
type Pad={complaint:Item[];history:Item[];exam:Item[];diagnosis:Item[];investigation:Item[];advice:Item[];meds:Med[];followUp:{date:string;notes:string[]};treatment:{procedure:string;sessions:string;note:string}};
type Pt={id:string;name:string;code:string;age:number|null;gender:string;phone:string};
type SecKey='complaint'|'history'|'exam'|'diagnosis'|'investigation'|'advice';
type Open=SecKey|'rx'|'followup'|'treatment'|null;

const EMPTY=():Pad=>({complaint:[],history:[],exam:[],diagnosis:[],investigation:[],advice:[],meds:[],followUp:{date:'',notes:[]},treatment:{procedure:'',sessions:'1',note:''}});
// title, tabs ([label, word tab or "group"]), search hint, "No … Selected"
const SEC:Record<SecKey,{title:string;tabs:[string,string][];hint:string;none:string;duration?:boolean;simple?:boolean}>={
 complaint:{title:'Chief Complaint',tabs:[['Chief Complaints',''],['Chief Complaint Groups','group']],hint:'Search Chief Complaint…',none:'No Chief Complaint Selected',duration:true,simple:true},
 history:{title:'History',tabs:[['General','General'],['Drug','Drug'],['Investigation','Investigation'],['Personal','Personal'],['Family','Family'],['Others','Others']],hint:'Search/Add History…',none:'No History Selected'},
 exam:{title:'On Examinations',tabs:[['Observation','Observation'],['Observation Groups','group'],['General Examination','General Examination']],hint:'Search/Add On Examination…',none:'No On Examinations Selected'},
 diagnosis:{title:'Diagnosis',tabs:[['Diagnosis',''],['Diagnosis Groups','group']],hint:'Search Diagnosis…',none:'No Diagnosis Selected'},
 investigation:{title:'Investigation',tabs:[['Investigations',''],['Investigation Groups','group']],hint:'Search Investigation…',none:'No Investigation Selected'},
 advice:{title:'Advices',tabs:[['Advices',''],['Advice Groups','group']],hint:'Search Advices…',none:'No Advices Selected'},
};
const UNITS=['days','weeks','months','years'];
const lc=(v:any)=>String(v??'').trim().toLowerCase();
const fmt=(i:Item,sec:SecKey)=>`${sec==='history'&&i.tab&&i.tab!=='General'?`${i.tab}: `:''}${i.name}${i.n?` — for ${i.n} ${i.unit||'days'}`:''}${i.note?` (${i.note})`:''}`;
const ageOf=(p:any)=>{const d=String(p?.dateOfBirth||'').slice(0,10);if(d){const b=new Date(d+'T00:00');if(!isNaN(+b))return Math.floor((Date.now()-+b)/31557600000);}const n=Number(p?.age);return p?.age!==''&&p?.age!=null&&Number.isFinite(n)?n:null;};

const BLUE='#1976D2';
// ── medicines: the choices come from the saved list "rxPad" (MySQL); digits show in Bangla ──
const BN_D='০১২৩৪৫৬৭৮৯';
const bn=(s:any)=>String(s??'').replace(/[1-9]/g,d=>BN_D[+d]);
type PadOpt={digits:string[];doseUnits:string[];qtyNumbers:string[];qtyUnits:string[];schedNumbers:string[];schedUnits:string[];durNumbers:string[];durUnits:string[];ongoing:string;prnText:string;durPresets:[string,string][];remarks:string[];afterText:string;followPresets:[string,string][]};
const EMPTY_OPT:PadOpt={digits:[],doseUnits:[],qtyNumbers:[],qtyUnits:[],schedNumbers:[],schedUnits:[],durNumbers:[],durUnits:[],ongoing:'',prnText:'',durPresets:[],remarks:[],afterText:'',followPresets:[]};
const TOPICAL_RX=/(cream|gel|lotion|shampoo|serum|soap|wash|cleanser|sunscreen|solution|ointment|tonic|balm|mask|moisturi[sz]er|oil|spray|foam|paste|swab)/i;
const modeOf=(n:string):'oral'|'topical'=>TOPICAL_RX.test(n)?'topical':'oral';
// first entry of each saved list is the starting choice; durUnits[2] is the "month" step used for creams
const newMed=(name:string,o:PadOpt,mode?:'oral'|'topical'):Med=>{const md=mode||modeOf(name);
 return {medicine:name,mode:md,s:md==='oral'?['1','0','1']:['0','0','0'],unit:o.doseUnits[0]||'',q:o.qtyNumbers[1]||o.qtyNumbers[0]||'1',qUnit:o.qtyUnits[0]||'',sn:o.schedNumbers[0]||'0',sUnit:o.schedUnits[0]||'',
  dn:md==='oral'?(o.durNumbers[6]||o.durNumbers[0]||'7'):(o.durNumbers[0]||'1'),dUnit:md==='oral'?(o.durUnits[0]||''):(o.durUnits[2]||o.durUnits[0]||''),prn:false,remarks:''};};
const normMed=(m:any,o:PadOpt):Med=>{const b=newMed(String(m?.medicine||''),o,m?.mode);return m&&m.mode?{...b,...m}:{...b,remarks:String(m?.instructions||'')};};
const medText=(m:Med,o:PadOpt)=>{
 const sched=m.mode==='oral'?`${m.s.map(x=>bn(x)).join(' + ')} ${m.unit}`.trim():[`${bn(m.q)} ${m.qUnit}`.trim(),m.sn!=='0'?`${bn(m.sn)} ${m.sUnit}`:''].filter(Boolean).join(', ');
 return {sched:sched+(m.prn&&o.prnText?` (${o.prnText})`:''),rem:m.remarks.trim(),dur:o.ongoing&&m.dUnit===o.ongoing?o.ongoing:`${bn(m.dn)} ${m.dUnit}`.trim()};
};
// what is stored with the visit (and printed): 0+1+0 টি | ১ মাস | খাওয়ার পরে
const medWire=(m:Med,o:PadOpt)=>{const t=medText(m,o);
 const f=m.mode==='oral'?`${m.s.join('+')} ${m.unit}`.trim()+(m.prn&&o.prnText?` (${o.prnText})`:''):t.sched;
 return {medicine:m.medicine.trim(),dose:'',frequency:f.slice(0,60),duration:t.dur.slice(0,60),instructions:t.rem};};


export default function RxPad({title,help}:{title?:string;help?:string}){
 const {user}=useAuth();const toast=useToast();const org=useOrg(true);const lists=useMeta().lists;const [paper]=useRxPaper();
 const sp=useSearchParams();const presetDoctor=sp.get('doctor')||'';const presetPatient=sp.get('patient')||'';
 const isDoc=user?.role==='doctor';const canWrite=!!user&&RX_FORM_ROLES.includes(String(user.role));const allowed=!!user;// everyone can open the pad to see the format; only doctors can write
 const adminish=['super_admin','clinic_admin','branch_manager'].includes(String(user?.role));const loadsData=isDoc||adminish;
 const [doctors,setDoctors]=useState<string[]>([]);const [doctor,setDoctor]=useState('');
 const docName=isDoc?String(user?.name||''):doctor;const who=isDoc?'':docName?`?doctor=${encodeURIComponent(docName)}`:'';
 const ready=isDoc||!!docName||!adminish;
 const [profile,setProfile]=useState<Record<string,any>>({});
 const [terms,setTerms]=useState<Term[]>([]);const [tpls,setTpls]=useState<Tpl[]>([]);const [lk,setLk]=useState<{medicines:string[];services:string[]}>({medicines:[],services:[]});
 const [err,setErr]=useState('');const [pt,setPt]=useState<Pt|null>(null);const [pad,setPad]=useState<Pad>(EMPTY);
 const [editMed,setEditMed]=useState<number|null>(null);const [editLine,setEditLine]=useState<{k:SecKey;i:number}|null>(null);const [oldRx,setOldRx]=useState<any[]|null>(null);const [viewRx,setViewRx]=useState('');
 const [open,setOpen]=useState<Open>(null);const [busy,setBusy]=useState('');const [dlg,setDlg]=useState<''|'search'|'add'|'tpl'|'tplsave'|'hdr'|'old'>('');
 const today=new Date().toLocaleDateString('en-GB');
 const opt:PadOpt={...EMPTY_OPT,...((lists as any).rxPad||{})};
 useEffect(()=>{if(!editLine)return;const k=(e:KeyboardEvent)=>{if(e.key==='Escape')setEditLine(null);};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[editLine]);
 useEffect(()=>{if(editMed===null)return;const k=(e:KeyboardEvent)=>{if(e.key==='Escape')setEditMed(null);};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[editMed]);
 const setMed=(i:number,p:Partial<Med>)=>setPad(x=>({...x,meds:x.meds.map((m,j)=>j===i?{...m,...p}:m)}));
 const dupMed=(i:number)=>{setPad(x=>({...x,meds:[...x.meds.slice(0,i+1),{...x.meds[i]},...x.meds.slice(i+1)]}));setEditMed(i+1);};
 const moveMed=(i:number,d:-1|1)=>{const j=i+d;if(j<0||j>=pad.meds.length)return;setPad(x=>{const c=[...x.meds];[c[i],c[j]]=[c[j],c[i]];return {...x,meds:c};});setEditMed(j);};
 const delMed=(i:number)=>{setPad(x=>({...x,meds:x.meds.filter((_,j)=>j!==i)}));setEditMed(null);};

 useEffect(()=>{if(!allowed||isDoc||!adminish)return;api<{doctors:string[]}>('/doctor/doctors').then(r=>{setDoctors(r.doctors);setDoctor(d=>d||(presetDoctor&&r.doctors.includes(presetDoctor)?presetDoctor:r.doctors[0]||''));}).catch(e=>setErr(e.message));},[allowed,isDoc,adminish]);
 const loadTerms=useCallback(()=>api<{terms:Term[];templates:Tpl[]}>(`/doctor/rxterms${who}`).then(r=>{setTerms(r.terms);setTpls(r.templates);}),[who]);
 useEffect(()=>{if(!allowed||!ready||!loadsData)return;setErr('');
  Promise.all([api<any>(`/doctor/profile${who}`).then(r=>setProfile(r.doctorProfile||{})),loadTerms(),api<any>(`/doctor/lookups${who}`).then(setLk)]).catch(e=>setErr(e.message));
 },[allowed,ready,who,loadTerms,loadsData]);

 // opened from Appointments → Rx: pick that patient (and doctor) straight away
 const presetDone=useRef('');
 useEffect(()=>{if(!allowed||!ready||!presetPatient||pt)return;const key=presetPatient+'|'+docName;if(presetDone.current===key)return;presetDone.current=key;
  const load:Promise<Pt[]>=isDoc?api<any>('/doctor/patients').then(r=>(r.patients||[]).map((p:any)=>({id:p.id,name:p.name,code:p.code||'',age:p.age??null,gender:p.gender||'',phone:p.phone||''})))
   :api<any>(`/modules/patients?q=${encodeURIComponent(presetPatient)}&limit=50`).then(r=>(r.data||[]).filter((x:any)=>x.status==='active').map((x:any)=>({id:x.id,name:x.payload.name,code:x.payload.patientCode||'',age:ageOf(x.payload),gender:x.payload.gender||'',phone:x.payload.phone||''})));
  load.then(list=>{const c=lc(presetPatient);const m=list.find(x=>lc(x.code)===c)||list.find(x=>lc(x.name)===c);if(m)setPt(m);else toast.push('err',`Patient “${presetPatient}” was not found. Use Search Patients.`);}).catch(e=>toast.push('err',e.message));
 },[allowed,ready,presetPatient,docName,isDoc,pt,toast]);
 const filled=pad.complaint.length+pad.history.length+pad.exam.length+pad.diagnosis.length+pad.investigation.length+pad.advice.length+pad.meds.filter(m=>m.medicine.trim()).length+(pad.treatment.procedure.trim()?1:0)+(pad.followUp.date||pad.followUp.notes.length?1:0);
 const dirty=filled>0;
 const body=()=>{const j=(k:SecKey)=>pad[k].map(i=>fmt(i,k)).join('\n');
  return {patientId:pt!.id,doctor:docName,symptoms:j('complaint'),history:j('history'),observations:j('exam'),diagnosis:j('diagnosis'),investigations:j('investigation'),advice:j('advice'),
   procedure:pad.treatment.procedure.trim(),sessions:Number(pad.treatment.sessions)||1,planNotes:pad.treatment.note,followUpDate:pad.followUp.date,followUpNote:pad.followUp.notes.join('; '),
   medicines:pad.meds.filter(m=>m.medicine.trim()).map(m=>medWire(m,opt)),pad};};
 // the pad stays on screen after saving; pressing a button again updates the same visit (no duplicates)
 const [saved,setSaved]=useState<{id:string;patientId:string;sig:string}|null>(null);
 const sigOf=()=>pt?JSON.stringify(body()):'';
 const unsaved=dirty&&(!saved||!pt||saved.patientId!==pt.id||saved.sig!==sigOf());
 useEffect(()=>{if(!unsaved)return;const h=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',h);return()=>window.removeEventListener('beforeunload',h);},[unsaved]);
 const toRx=(r:any):RxData=>({doctor:r.doctor,doctorInfo:r.doctorInfo,doctorProfile:r.doctorProfile,visitDate:r.visitDate,patient:r.patient,symptoms:r.symptoms,diagnosis:r.diagnosis,advice:r.advice,followUpDate:r.followUpDate,followUpNote:r.followUpNote,
  history:r.history,observations:r.observations,investigations:r.investigations,treatment:r.treatment,medicines:r.medicines,rxNo:r.rxNo||String(r.encounterId||'').slice(0,8).toUpperCase()});
 // this doctor's earlier prescriptions for the chosen patient
 const openOld=()=>{if(!pt){toast.push('err','Choose a patient first (Search Patients), then open the old prescriptions.');return;}
  setOldRx(null);setDlg('old');
  api<any>(`/doctor/patients/${pt.id}${who}`).then(x=>{const by=new Map<string,any[]>();for(const m of (x.prescriptions||[]))if(m.status!=='cancelled'&&m.encounter)by.set(m.encounter,[...(by.get(m.encounter)||[]),m]);
   setOldRx((x.encounters||[]).map((e:any)=>({...e,meds:by.get(e.id)||[]})).filter((e:any)=>e.meds.length||String(e.diagnosis||'').trim()&&e.diagnosis!=='Not recorded'));}).catch(e=>{setOldRx([]);toast.push('err',e.message);});};
 const save=async(then:'save'|'print'|'sms')=>{
  if(!canWrite)return;
  if(!pt){toast.push('err','Choose a patient first (Search Patients or Add Patient).');setDlg('search');return;}
  if(!dirty){toast.push('err','Add at least one complaint, diagnosis, medicine or advice.');return;}
  setBusy(then);
  try{const sg=sigOf();let id=saved&&saved.patientId===pt.id?saved.id:'';let rx:RxData|null=null;let msg='';
   if(id&&saved&&saved.sig===sg)msg='No changes since the last save';
   else{const r:any=await api(`/doctor/visit${who}`,{method:'POST',body:JSON.stringify({...body(),replaceEncounterId:id||undefined})});
    msg=id?`Prescription updated for ${pt.name}`:`Prescription saved for ${pt.name}`;id=r.encounterId;setSaved({id,patientId:pt.id,sig:sg});rx=toRx(r);}
   if(then==='print'){if(!rx){const r:any=await api(`/doctor/rx/encounters/${id}`);rx=toRx(r);}
    if(!printRx(rx,org,paper))toast.push('err','Pop-up blocked. Allow pop-ups for this site to print.');}
   if(then==='sms'){try{const x:any=await api(`/doctor/visit/${id}/sms${who}`,{method:'POST',body:'{}'});msg+=` · ${x.message}`;}catch(e:any){toast.push('err',`Saved, but the SMS was not sent: ${e.message}`);}}
   toast.push('ok',msg);
  }catch(e:any){toast.push('err',e.message);}finally{setBusy('');}
 };

 if(!allowed)return null;
 const dp=profile;const hdr:Hdr=dp.header||{bn:{...HDR0},en:{name:dp.name||docName||'',degree:dp.qualifications||'',specialty:dp.specialty||'',designation:dp.designation||'',institution:org.org_name||''}};
 const Head=({k,label,big}:{k:Exclude<Open,null>;label:string;big?:boolean})=><button type='button' disabled={!canWrite} title={canWrite?undefined:'Only doctors can write prescriptions'} onClick={()=>setOpen(k)} className={`group inline-flex items-center gap-2 font-bold text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 ${big?'text-[34px]':'text-[19px]'} ${canWrite?'hover:text-[#1565C0]':''}`}>{label}<Plus size={big?22:20} className='text-slate-500 group-hover:text-[#1565C0]'/></button>;
 const Lines=({k,num}:{k:SecKey;num?:boolean})=>{if(!pad[k].length)return null;const Tag=(num?'ol':'ul') as 'ul';
  return <Tag className={`mb-1 ml-5 mt-2 space-y-1 text-[15px] text-slate-800 ${num?'list-decimal':'list-disc'}`}>{pad[k].map((i,n)=><li key={n} className={`relative pr-9 ${canWrite?'cursor-pointer rounded hover:bg-slate-50':''}`} title={canWrite?'Click to edit':undefined} onClick={()=>{if(canWrite)setEditLine({k,i:n});}}>{k==='history'&&i.tab&&i.tab!=='General'&&<span className='text-slate-500'>{i.tab}: </span>}{i.name}{i.n&&<i className='text-slate-600'> (for {i.n} {i.unit||'days'})</i>}{i.note&&<i className='text-slate-500'> — {i.note}</i>}
   <button type='button' aria-label={`Remove ${i.name}`} title='Remove' onClick={e=>{e.stopPropagation();setPad(p=>({...p,[k]:p[k].filter((_,j)=>j!==n)}));}} className='absolute right-0 top-0 text-[#E53935] hover:text-red-700'><XCircle size={20}/></button></li>)}</Tag>;};

 return <div className='pb-24'>
  <div className='mb-4 flex flex-wrap items-end justify-between gap-3'>
   <div><div className='text-xs text-gold uppercase tracking-[.18em]'>Doctor Portal</div><h2 className='text-2xl font-semibold mt-1'>{title||'Prescription'}</h2>{help&&<p className='text-sm text-muted mt-1 max-w-2xl'>{help}</p>}</div>
   {!isDoc&&<label className='flex items-center gap-2 text-sm'><span className='text-muted'>Doctor</span><select className='field !w-auto' value={doctor} onChange={e=>{if(dirty&&!confirm('Change the doctor? The prescription you started will be cleared.'))return;setDoctor(e.target.value);setPad(EMPTY());}}>{doctors.map(d=><option key={d}>{d}</option>)}</select></label>}
  </div>
  {err&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-3 mb-3'>{err}</p>}
  {!canWrite&&<p className='mb-3 rounded-lg bg-slate-100 p-3 text-sm text-slate-700'>View only. This is the prescription format; only doctors can write prescriptions.</p>}

  <div className='bg-white border border-slate-200 shadow-sm'>
   {/* letterhead */}
   <Letterhead h={hdr} onEdit={()=>{if(canWrite)setDlg('hdr');}}/>
   {/* patient line */}
   {pt?<div className='grid grid-cols-1 gap-x-6 gap-y-0.5 border-b border-slate-300 px-4 py-2.5 text-[16px] sm:grid-cols-[1.3fr_1fr_1.2fr_auto]'>
    <div className='min-w-0'><div className='truncate'>Name: <b className='font-semibold'>{pt.name}</b><button className='ml-2 align-middle text-slate-400 hover:text-red-600' aria-label='Choose another patient' title='Choose another patient' onClick={()=>setPt(null)}><X size={15}/></button></div></div>
    <div>ID: <b className='font-semibold'>{pt.code||'—'}</b></div>
    <div>Age: <b className='font-semibold'>{pt.age!=null?`${pt.age} Years`:'—'}</b>{pt.gender&&<span className='text-slate-600'> · {pt.gender}</span>}</div>
    <div className='whitespace-nowrap sm:text-right'>Date: <b className='font-semibold'>{today}</b></div>
   </div>
   :<div className='grid grid-cols-1 sm:grid-cols-[1.4fr_.8fr_1fr_auto] items-center gap-3 px-6 py-4 border-b border-slate-300 text-[17px]'>
    <div className='flex items-center gap-2 min-w-0'><b className='font-semibold'>Name:</b><button className='inline-flex items-center gap-1.5 text-[#1565C0] hover:underline' onClick={()=>setDlg('add')}><PlusCircle size={19}/> Add Patient</button></div>
    <div><b className='font-semibold'>Age:</b></div>
    <div><b className='font-semibold'>Date: {today}</b></div>
    <button className='inline-flex items-center gap-1.5 text-[#1565C0] hover:underline justify-self-start sm:justify-self-end' onClick={()=>setDlg('search')}><Search size={19}/> Search Patients</button>
   </div>}
   {/* body */}
   <div className='grid md:grid-cols-[minmax(260px,32%)_1fr]'>
    <div className='md:border-r border-slate-300 px-6 py-5 space-y-10 min-h-[560px]'>
     {(['complaint','history','exam','diagnosis','investigation'] as SecKey[]).map(k=><section key={k}><Head k={k} label={SEC[k].title}/><Lines k={k}/></section>)}
    </div>
    <div className='px-6 py-5 space-y-10 border-t md:border-t-0 border-slate-300'>
     <section className='min-h-[180px]'><Head k='rx' label='Rx,' big/>
      {pad.meds.some(m=>m.medicine.trim())&&<ol className='mt-3 space-y-3.5'>{pad.meds.map((m,i)=>{if(!m.medicine.trim())return null;const t=medText(m,opt);
       return <li key={i} onClick={()=>setEditMed(i)} title='Click to edit this medicine' className='relative cursor-pointer pr-10'>
        <div className='text-[17px] text-slate-900'>{i+1}. {m.medicine}</div><Leader a={t.sched} b={t.rem} c={t.dur}/>
        <button type='button' aria-label={`Remove ${m.medicine}`} title='Remove' onClick={e=>{e.stopPropagation();setPad(p=>({...p,meds:p.meds.filter((_,j)=>j!==i)}));}} className='absolute right-0 top-0 text-[#E53935] hover:text-red-700'><XCircle size={22}/></button></li>;})}</ol>}</section>
     <section><Head k='advice' label='Advices'/><Lines k='advice' num/></section>
     <section><Head k='followup' label='Follow-up'/>{(pad.followUp.date||pad.followUp.notes.length>0)&&<div className={`relative mt-2 pr-9 text-[15px] ${canWrite?'cursor-pointer rounded hover:bg-slate-50':''}`} title={canWrite?'Click to edit':undefined} onClick={()=>{if(canWrite)setOpen('followup');}}>{pad.followUp.date&&<p className='font-medium'>{longDate(pad.followUp.date)}</p>}{pad.followUp.notes.map((x,i)=><p key={i} className='text-slate-700'>{x}</p>)}<button type='button' aria-label='Clear follow-up' title='Remove' onClick={e=>{e.stopPropagation();setPad(p=>({...p,followUp:{date:'',notes:[]}}));}} className='absolute right-0 top-0 text-[#E53935] hover:text-red-700'><XCircle size={20}/></button></div>}</section>
     <section><Head k='treatment' label='Treatment Plan'/>{pad.treatment.procedure&&<p className={`mt-2 ml-1 text-[15px] ${canWrite?'cursor-pointer rounded hover:bg-slate-50':''}`} title={canWrite?'Click to edit':undefined} onClick={()=>{if(canWrite)setOpen('treatment');}}><b>{pad.treatment.procedure}</b> — {pad.treatment.sessions||1} session(s){pad.treatment.note&&<span className='text-slate-600'> ({pad.treatment.note})</span>}</p>}</section>
    </div>
   </div>
  </div>

  {/* action bar */}
  <div className='sticky bottom-0 z-20 mt-3 flex bg-white shadow-[0_-4px_16px_rgba(0,0,0,.06)]'>
   <div className='grid flex-1 grid-cols-2 md:grid-cols-4 text-white text-[16px] md:text-[18px]'>
    <button className='flex items-center justify-center gap-2 py-3.5 bg-[#EF6C00] hover:brightness-110 disabled:opacity-60' disabled={!!busy||!canWrite} onClick={()=>{if(!dirty){toast.push('err','Fill in the prescription first, then save it as a template.');return;}setDlg('tplsave');}}><FilePlus2 size={21}/> Save as Template</button>
    <button style={{background:BLUE}} className='flex items-center justify-center gap-2 py-3.5 border-l border-white/30 hover:brightness-110 disabled:opacity-60' disabled={!!busy||!canWrite} onClick={()=>save('save')}><Save size={21}/> {busy==='save'?'Saving…':'Save'}</button>
    <button style={{background:BLUE}} className='flex items-center justify-center gap-2 py-3.5 border-l border-white/30 hover:brightness-110 disabled:opacity-60' disabled={!!busy||!canWrite} onClick={()=>save('sms')}><Send size={21}/> {busy==='sms'?'Sending…':'Send SMS'}</button>
    <button style={{background:BLUE}} className='flex items-center justify-center gap-2 py-3.5 border-l border-white/30 hover:brightness-110 disabled:opacity-60' disabled={!!busy||!canWrite} onClick={()=>save('print')}><Printer size={21}/> {busy==='print'?'Saving…':'Save & Print'}</button>
   </div>
   <button className='w-16 grid place-items-center text-slate-600 hover:text-[#1565C0] border-l border-slate-200 disabled:opacity-40 disabled:hover:text-slate-600' title='Templates' aria-label='Templates' disabled={!canWrite} onClick={()=>setDlg('tpl')}><Settings size={26}/></button>
  </div>

  {open&&open in SEC&&<Picker k={open as SecKey} terms={terms} who={who} sel={pad[open as SecKey]} onSel={v=>setPad(p=>({...p,[open as SecKey]:v}))} onTerms={loadTerms} onClose={()=>setOpen(null)}
   moveToHistory={open==='investigation'?()=>{if(!pad.investigation.length){toast.push('err','Select the investigations to move first.');return;}
    setPad(p=>({...p,history:[...p.history,...p.investigation.filter(i=>!p.history.some(h=>lc(h.name)===lc(i.name))).map(i=>({...i,tab:'Investigation'}))],investigation:[]}));toast.push('ok','Moved to History → Investigation');}:undefined}/>}
  {editMed!==null&&pad.meds[editMed]&&<div className='fixed inset-0 z-50 flex items-start justify-center bg-slate-900/10 px-3 pt-[calc(14vh/var(--z))]' onMouseDown={e=>{if(e.target===e.currentTarget)setEditMed(null);}}>
   <div role='dialog' aria-modal='true' aria-label='Edit medicine' className='max-h-[calc(80vh/var(--z))] w-full max-w-[960px] overflow-y-auto border border-slate-200 bg-white p-2 shadow-[0_10px_40px_rgba(0,0,0,.25)]'>
    <ul><MedCard m={pad.meds[editMed]} i={editMed} n={pad.meds.length} o={opt} freqs={(lists as any).rxFrequency||[]} set={p=>setMed(editMed,p)} onDup={()=>dupMed(editMed)} onDel={()=>delMed(editMed)} onMove={d=>moveMed(editMed,d)}/></ul>
   </div></div>}
  {editLine&&pad[editLine.k][editLine.i]&&(()=>{const {k,i}=editLine;const it=pad[k][i];const upd=(v:Partial<Item>)=>setPad(x=>({...x,[k]:x[k].map((y,j)=>j===i?{...y,...v}:y)}));
   const done=()=>{if(!it.name.trim())setPad(x=>({...x,[k]:x[k].filter((_,j)=>j!==i)}));setEditLine(null);};
   return <div className='fixed inset-0 z-50 flex items-start justify-center bg-slate-900/10 px-3 pt-[calc(14vh/var(--z))]' onMouseDown={e=>{if(e.target===e.currentTarget)done();}}>
    <div role='dialog' aria-modal='true' aria-label={`Edit ${SEC[k].title}`} className='w-full max-w-[560px] border border-slate-200 bg-white p-5 shadow-[0_10px_40px_rgba(0,0,0,.25)]'>
     <h3 className='mb-3 text-[18px] font-semibold text-slate-900'>{SEC[k].title}</h3>
     <label className='label' htmlFor='rx-line-name'>Text</label>
     {k==='advice'?<textarea id='rx-line-name' autoFocus rows={3} className='field' value={it.name} onChange={e=>upd({name:e.target.value})}/>:<input id='rx-line-name' autoFocus className='field' value={it.name} onChange={e=>upd({name:e.target.value})}/>}
     {SEC[k].duration&&<div className='mt-3 grid grid-cols-2 gap-3'><div><label className='label' htmlFor='rx-line-n'>For how long</label><input id='rx-line-n' type='number' min={1} className='field' value={it.n||''} onChange={e=>upd({n:e.target.value})}/></div>
      <div><label className='label' htmlFor='rx-line-u'>Unit</label><select data-native id='rx-line-u' className='field' value={it.unit||'days'} onChange={e=>upd({unit:e.target.value})}>{UNITS.map(u=><option key={u}>{u}</option>)}</select></div></div>}
     {k!=='advice'&&<div className='mt-3'><label className='label' htmlFor='rx-line-note'>Note (optional)</label><input id='rx-line-note' className='field' value={it.note||''} onChange={e=>upd({note:e.target.value})}/></div>}
     <div className='mt-5 flex justify-end gap-3'><button type='button' className='btn-outline !text-red-600' onClick={()=>{setPad(x=>({...x,[k]:x[k].filter((_,j)=>j!==i)}));setEditLine(null);}}>Remove</button><button type='button' className='btn-primary' onClick={done}>Done</button></div>
    </div></div>;})()}
  {open==='rx'&&<MedPicker meds={pad.meds} names={lk.medicines} opt={opt} onChange={m=>setPad(p=>({...p,meds:m}))} onClose={()=>setOpen(null)}/>}
  {open==='followup'&&<FollowSheet fu={pad.followUp} onChange={f=>setPad(p=>({...p,followUp:f}))} terms={terms} who={who} onTerms={loadTerms} opt={opt} onClose={()=>setOpen(null)}/>}
  {open==='treatment'&&<Sheet title='Treatment Plan' onClose={()=>setOpen(null)}><div className='p-4 space-y-4'>
   <TreatPick services={lk.services} value={pad.treatment} onChange={t=>setPad(p=>({...p,treatment:t}))}/></div></Sheet>}

  {dlg==='search'&&<PatientSearch isDoc={isDoc} who={who} onClose={()=>setDlg('')} onPick={p=>{setPt(p);setDlg('');}} onAdd={()=>setDlg('add')}/>}
  {dlg==='add'&&<AddPatient who={who} onClose={()=>setDlg('')} onSaved={p=>{setPt(p);setDlg('');toast.push('ok',`Patient registered: ${p.code} — ${p.name}`);}}/>}
  {dlg==='hdr'&&<HeaderEdit who={who} value={hdr} saved={!!dp.header} onClose={()=>setDlg('')} onSaved={h=>{setProfile(p=>({...p,header:h}));setDlg('');toast.push('ok','Prescription header saved');}}/>}
  {dlg==='tplsave'&&<SaveTpl who={who} pad={pad} onClose={()=>setDlg('')} onSaved={()=>{setDlg('');loadTerms();toast.push('ok','Template saved');}}/>}
  {dlg==='old'&&<Modal title='Old prescriptions' eyebrow={pt?.name||''} onClose={()=>setDlg('')}><div className='p-5'>
   {oldRx===null?<p className='text-sm text-muted'>Loading…</p>:!oldRx.length?<p className='text-sm text-muted'>{docName||'You'} have not written a prescription for {pt?.name} yet.</p>
   :<><p className='mb-3 text-[13px] text-muted'>{oldRx.length} prescription{oldRx.length===1?'':'s'} written by {docName||'you'} for {pt?.name}, newest first.</p>
   <ul className='divide-y divide-slate-100'>{oldRx.map((e:any)=><li key={e.id} className='flex items-center gap-3 py-3'>
    <span className='min-w-0 flex-1'><b className='block text-[15px]'>{String(e.visitDate||'').slice(0,10).split('-').reverse().join('/')||'—'}{e.diagnosis&&e.diagnosis!=='Not recorded'?` · ${String(e.diagnosis).slice(0,70)}`:''}</b>
     <span className='block truncate text-[12.5px] text-muted'>{e.meds.map((m:any)=>m.medicine).join(', ')||'No medicines'}</span></span>
    <button type='button' className='btn-primary' onClick={()=>setViewRx(e.id)}>View</button></li>)}</ul></>}
  </div></Modal>}
  {viewRx&&<RxModal kind='encounters' id={viewRx} onClose={()=>setViewRx('')}/>}
  {dlg==='tpl'&&<Modal title='Templates' eyebrow={docName} onClose={()=>setDlg('')}><div className='p-5'>
   <div className='mb-4 grid gap-2 sm:grid-cols-3'>
    <button className='btn-outline justify-center' onClick={()=>setDlg('hdr')}><Pencil size={14}/> Edit prescription header</button>
    <button className='btn-outline justify-center' onClick={()=>{if(unsaved&&!confirm('Clear the prescription? What you wrote has not been saved.'))return;setPad(EMPTY());setPt(null);setSaved(null);setDlg('');}}><FilePlus2 size={14}/> New prescription (clear)</button>
    <button className='btn-outline justify-center' onClick={()=>{setDlg('');openOld();}}><History size={14}/> Old prescriptions</button></div>
   {!tpls.length?<p className='text-sm text-muted'>No templates yet. Fill in a prescription and press “Save as Template”.</p>:<ul className='divide-y divide-slate-100'>{tpls.map(t=><li key={t.id} className='flex items-center gap-3 py-2.5'>
    <span className='flex-1 min-w-0'><b className='text-[15px]'>{t.name}</b><span className='block text-[12px] text-muted truncate'>{[...(t.pad.diagnosis||[]).map(x=>x.name),...(t.pad.meds||[]).map(x=>x.medicine)].join(', ')||'—'}</span></span>
    <button className='btn-primary' onClick={()=>{if(dirty&&!confirm('Replace what you have written with this template?'))return;setPad({...EMPTY(),...t.pad,meds:((t.pad.meds||[]) as any[]).map(x=>normMed(x,opt)),followUp:normFu(t.pad.followUp),treatment:{...EMPTY().treatment,...(t.pad.treatment||{})}});setDlg('');toast.push('ok',`Template “${t.name}” loaded`);}}>Use</button>
    <button className='icon-btn !text-red-600' aria-label={`Delete template ${t.name}`} onClick={async()=>{if(!confirm(`Delete the template “${t.name}”?`))return;try{await api(`/doctor/rxterms/${t.id}${who}`,{method:'DELETE'});loadTerms();}catch(e:any){toast.push('err',e.message);}}}><Trash2 size={16}/></button></li>)}</ul>}
  </div></Modal>}
 </div>;
}

// ── letterhead: Bangla on the left, English on the right, five lines each ──
type HdrSide={name:string;degree:string;specialty:string;designation:string;institution:string};
type Hdr={bn:HdrSide;en:HdrSide};
const HDR0:HdrSide={name:'',degree:'',specialty:'',designation:'',institution:''};
const HDR_ROWS:[keyof HdrSide,string,string][]=[['name','নাম','Name'],['degree','ডিগ্রি','Degree'],['specialty','বিশেষজ্ঞ','Specialty'],['designation','পদবি / বিভাগ','Designation'],['institution','প্রতিষ্ঠান','Institution']];
function Side({v,right,empty}:{v:HdrSide;right?:boolean;empty:string}){
 const any=Object.values(v).some(x=>String(x).trim());
 if(!any)return <div className={`min-w-0 flex items-center ${right?'justify-end':''}`}><span className='inline-flex items-center gap-1.5 rounded-md border border-dashed border-slate-300 px-3 py-2 text-[13px] text-slate-500'><Plus size={14}/>{empty}</span></div>;
 return <div className={`min-w-0 leading-[1.35] ${right?'text-right':''}`}>
  {v.name&&<div className='text-[18px] font-bold text-[#1565C0]'>{v.name}</div>}
  {v.degree&&<div className='text-[14px] text-slate-800'>{v.degree}</div>}
  {v.specialty&&<div className='text-[14px] text-slate-800'>{v.specialty}</div>}
  {v.designation&&<div className='text-[15px] font-bold text-[#D32F2F]'>{v.designation}</div>}
  {v.institution&&<div className='text-[14px] text-slate-800'>{v.institution}</div>}</div>;
}
function Letterhead({h,onEdit}:{h:Hdr;onEdit:()=>void}){
 return <div role='button' tabIndex={0} title='Click to edit the prescription header' aria-label='Edit prescription header' onClick={onEdit} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onEdit();}}}
  className='group relative grid grid-cols-2 gap-6 px-4 py-2.5 border-b border-slate-300 cursor-pointer outline-none transition hover:bg-[#F5FAFF] focus-visible:ring-2 focus-visible:ring-[#90CAF9]'>
  <Side v={h.bn} empty='বাংলায় ডাক্তারের তথ্য যোগ করুন'/><Side v={h.en} right empty='Add doctor details in English'/>
  <span className='pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full bg-white border border-[#90CAF9] px-3 py-1 text-[12.5px] font-medium text-[#1565C0] shadow-sm opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100'><Pencil size={13}/> Edit header</span>
 </div>;
}
function HeaderEdit({who,value,saved,onClose,onSaved}:{who:string;value:Hdr;saved:boolean;onClose:()=>void;onSaved:(h:Hdr|null)=>void}){
 const [h,setH]=useState<Hdr>({bn:{...HDR0,...value.bn},en:{...HDR0,...value.en}});const [err,setErr]=useState('');const [busy,setBusy]=useState(false);
 const set=(side:'bn'|'en',k:keyof HdrSide,v:string)=>setH(x=>({...x,[side]:{...x[side],[k]:v}}));
 const submit=async(e:React.FormEvent)=>{e.preventDefault();setErr('');setBusy(true);
  try{const r:any=await api(`/doctor/header${who}`,{method:'PUT',body:JSON.stringify(h)});onSaved(r.header);}catch(x:any){setErr(x.message);}finally{setBusy(false);}};
 return <Modal wide title='Prescription Header' eyebrow='Shown at the top of every prescription and on the printout' onClose={onClose}><form onSubmit={submit} className='p-5 space-y-5'>
  <div className='rounded-lg border border-slate-200 bg-white'><div className='grid grid-cols-2 gap-6 px-4 py-2.5'><Side v={h.bn} empty='বাংলা'/><Side v={h.en} right empty='English'/></div></div>
  <div className='grid md:grid-cols-2 gap-x-8 gap-y-3'>
   <p className='text-[12px] font-semibold uppercase tracking-[.14em] text-gold'>বাংলা (left side)</p><p className='hidden md:block text-[12px] font-semibold uppercase tracking-[.14em] text-gold text-right'>English (right side)</p>
   {HDR_ROWS.map(([k,bn,en])=><React.Fragment key={k}>
    <label className='text-sm'>{bn}<input lang='bn' className='field mt-1' maxLength={160} value={h.bn[k]} onChange={e=>set('bn',k,e.target.value)} placeholder={k==='name'?'অধ্যাপক ডা. …':''}/></label>
    <label className='text-sm md:text-right'>{en}<input className='field mt-1' maxLength={160} value={h.en[k]} onChange={e=>set('en',k,e.target.value)} placeholder={k==='name'?'Prof. Dr. …':''}/></label>
   </React.Fragment>)}
  </div>
  <p className='text-[12.5px] text-muted'>Line 1 is printed in blue, line 4 in red. Leave a line empty to hide it.</p>
  {err&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-3'>{err}</p>}
  <div className='flex flex-wrap justify-between gap-2'>
   {saved?<button type='button' className='btn-outline !text-red-600' disabled={busy} onClick={async()=>{if(!confirm('Clear the saved header and go back to the doctor profile details?'))return;setBusy(true);try{await api(`/doctor/header${who}`,{method:'PUT',body:JSON.stringify({})});onSaved(null);}catch(x:any){setErr(x.message);}finally{setBusy(false);}}}>Reset to profile</button>:<span/>}
   <div className='flex gap-2'><button type='button' className='btn-outline' onClick={onClose}>Cancel</button><button className='btn-primary' disabled={busy}>{busy?'Saving…':'Save Header'}</button></div></div>
 </form></Modal>;
}

// ── follow-up: "N unit পর" / quick buttons / calendar, plus saved phrases ──
const isoOf=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const addUnits=(n:number,idx:number)=>{const d=new Date();d.setHours(0,0,0,0);if(idx===0)d.setDate(d.getDate()+n);else if(idx===1)d.setDate(d.getDate()+7*n);else if(idx===2)d.setMonth(d.getMonth()+n);else d.setFullYear(d.getFullYear()+n);return isoOf(d);};
const longDate=(iso:string)=>new Date(iso+'T00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'});
const normFu=(f:any):{date:string;notes:string[]}=>({date:String(f?.date||''),notes:Array.isArray(f?.notes)?f.notes.map(String):(String(f?.note||'').trim()?[String(f.note).trim()]:[])});

function Calendar({value,onPick,onClose}:{value:string;onPick:(iso:string)=>void;onClose:()=>void}){
 const base=value?new Date(value+'T00:00'):new Date();
 const [m,setM]=useState(new Date(base.getFullYear(),base.getMonth(),1));const [sel,setSel]=useState(value);
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{const h=(e:MouseEvent)=>{if(!ref.current?.contains(e.target as Node))onClose();};document.addEventListener('mousedown',h);return()=>document.removeEventListener('mousedown',h);},[onClose]);
 const off=(new Date(m.getFullYear(),m.getMonth(),1).getDay()+6)%7;const start=new Date(m.getFullYear(),m.getMonth(),1-off);
 const days=Array.from({length:42},(_,i)=>new Date(start.getFullYear(),start.getMonth(),start.getDate()+i));
 const todayIso=isoOf(new Date());const tomorrow=addUnits(1,0);
 const go=(d:number)=>setM(x=>new Date(x.getFullYear(),x.getMonth()+d,1));
 return <div ref={ref} role='dialog' aria-label='Choose a date' className='absolute right-0 top-full z-40 mt-2 w-[300px] border border-slate-200 bg-white p-3 shadow-[0_8px_30px_rgba(0,0,0,.2)]'>
  <div className='mb-2 flex items-center justify-between px-1'><button type='button' aria-label='Previous month' className='p-1 text-slate-600 hover:text-[#1565C0]' onClick={()=>go(-1)}><ChevronLeft size={20}/></button>
   <b className='text-[15px] font-semibold text-slate-800'>{m.toLocaleDateString('en-GB',{month:'short',year:'numeric'})}</b>
   <button type='button' aria-label='Next month' className='p-1 text-slate-600 hover:text-[#1565C0]' onClick={()=>go(1)}><ChevronRight size={20}/></button></div>
  <div className='grid grid-cols-7 text-center text-[13px] text-slate-500'>{['Mo','Tu','We','Th','Fr','Sa','Su'].map(x=><span key={x} className='py-1.5'>{x}</span>)}</div>
  <div className='grid grid-cols-7 text-center'>{days.map(d=>{const iso=isoOf(d);const cur=d.getMonth()===m.getMonth();const on=iso===sel;
   return <button key={iso} type='button' onClick={()=>setSel(iso)} className={`mx-auto my-0.5 grid h-9 w-9 place-items-center rounded-full text-[15px] ${on?'bg-[#1976D2] font-semibold text-white':cur?(iso===todayIso?'border border-[#1976D2] text-slate-900':'text-slate-900 hover:bg-[#E3F2FD]'):'text-slate-400 hover:bg-slate-50'}`}>{d.getDate()}</button>;})}</div>
  <div className='mt-2 flex items-center justify-between border-t border-slate-200 pt-3 text-[15px]'>
   <span className='flex gap-4'><button type='button' className='text-[#1976D2] hover:underline' onClick={()=>{setSel(todayIso);setM(new Date());}}>Today</button><button type='button' className='text-[#1976D2] hover:underline' onClick={()=>{setSel(tomorrow);setM(new Date(tomorrow+'T00:00'));}}>Tomorrow</button></span>
   <button type='button' disabled={!sel} className='rounded-full bg-[#1976D2] px-5 py-2 font-medium text-white hover:brightness-110 disabled:opacity-40' onClick={()=>{onPick(sel);onClose();}}>OK</button></div>
 </div>;
}

function FollowSheet({fu,onChange,terms,who,onTerms,opt,onClose}:{fu:{date:string;notes:string[]};onChange:(f:{date:string;notes:string[]})=>void;terms:Term[];who:string;onTerms:()=>Promise<any>;opt:PadOpt;onClose:()=>void}){
 const toast=useToast();const units=opt.durUnits.filter(u=>u!==opt.ongoing);
 const [n,setN]=useState('');const [ui,setUi]=useState(0);const [q,setQ]=useState('');const [cal,setCal]=useState(false);const [busy,setBusy]=useState(false);
 const words=terms.filter(t=>t.section==='followup'&&t.kind==='term');
 const has=(x:string)=>fu.notes.some(y=>lc(y)===lc(x));
 const toggle=(x:string)=>onChange({...fu,notes:has(x)?fu.notes.filter(y=>lc(y)!==lc(x)):[...fu.notes,x]});
 const setAfter=(num:string,idx:number)=>{setN(num);setUi(idx);const k=Number(num);if(k>0&&idx>=0)onChange({...fu,date:addUnits(k,idx)});};
 const shown=q.trim()?words.filter(t=>lc(t.name).includes(lc(q))):words;
 const matches=q.trim()?words.filter(t=>lc(t.name).includes(lc(q))).slice(0,40):[];const exact=words.some(t=>lc(t.name)===lc(q));
 const addWord=async()=>{const v=q.trim();if(!v)return;const hit=words.find(t=>lc(t.name)===lc(v));if(hit){if(!has(hit.name))toggle(hit.name);setQ('');return;}
  setBusy(true);try{const r:any=await api(`/doctor/rxterms${who}`,{method:'POST',body:JSON.stringify({section:'followup',name:v,kind:'term'})});await onTerms();onChange({...fu,notes:[...fu.notes,r.name]});setQ('');toast.push('ok',`“${r.name}” added to the list`);}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const del=async(t:Term)=>{if(!confirm(`Remove “${t.name}” from the Follow-up list for everyone?`))return;try{await api(`/doctor/rxterms/${t.id}${who}`,{method:'DELETE'});await onTerms();}catch(e:any){toast.push('err',e.message);}};
 return <Sheet title='Follow-up' onClose={onClose} right={<SearchBox value={q} onChange={setQ} hint='Search Follow-ups…' onEnter={addWord}/>}>
  <div className='relative'>
   {q.trim()&&<div className='absolute left-1/2 top-0 z-30 max-h-[300px] w-[min(560px,92%)] -translate-x-1/2 overflow-y-auto border border-slate-200 bg-white shadow-xl'>
    {!exact&&<button disabled={busy} className='inline-flex w-full items-center gap-2 border-b border-slate-100 px-4 py-3 text-left text-[#1565C0] hover:bg-[#E3F2FD]' onClick={addWord}><Plus size={18}/> {busy?'Adding…':`Add “${q.trim()}”`}</button>}
    {matches.map(t=><label key={t.id} className='flex cursor-pointer items-center gap-3 border-b border-slate-100 px-4 py-2.5 text-[17px] hover:bg-slate-50'><input type='checkbox' className='h-5 w-5' checked={has(t.name)} onChange={()=>toggle(t.name)}/>{t.name}</label>)}</div>}
   <div className='flex flex-wrap items-center gap-3 px-4 py-3'>
    <input type='number' min={1} max={999} aria-label='How many' value={n} placeholder='0' onChange={e=>setAfter(e.target.value.slice(0,3),ui)} className='h-11 w-20 rounded-lg border border-slate-300 bg-white px-3 text-center text-[18px] outline-none focus:border-[#64B5F6]'/>
    <select data-native aria-label='Unit' value={String(ui)} onChange={e=>setAfter(n,Number(e.target.value))} className='h-11 rounded-lg border border-slate-300 bg-white px-3 text-[18px] outline-none focus:border-[#64B5F6]'>{units.map((u,i)=><option key={u} value={i}>{u}</option>)}</select>
    {opt.afterText&&<span className='text-[17px] text-slate-700'>{opt.afterText}</span>}
    <div className='flex flex-wrap gap-1.5'>{opt.followPresets.map(([a,b])=>{const idx=units.indexOf(b);const d=idx>=0?addUnits(Number(a),idx):'';return <button key={a+b} type='button' onClick={()=>setAfter(a,idx)} className={`rounded border px-3 py-2 text-[17px] font-medium shadow-sm ${fu.date&&fu.date===d?'border-[#90CAF9] bg-[#BBDEFB] text-[#1565C0]':'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'}`}>{bn(a)} {b}</button>;})}</div>
    <div className='relative ml-auto'>
     <button type='button' onClick={()=>setCal(c=>!c)} aria-label='Select Date' aria-expanded={cal} className='flex h-11 w-[200px] items-center justify-between rounded-lg border border-slate-300 bg-white px-3 text-[17px] hover:border-[#64B5F6]'>{fu.date?longDate(fu.date):<span className='text-slate-400'>Select Date</span>}<CalendarDays size={20} className='text-slate-600'/></button>
     {cal&&<Calendar value={fu.date} onPick={d=>{setN('');onChange({...fu,date:d});}} onClose={()=>setCal(false)}/>}</div>
   </div>
   <Tabs tabs={['Follow-Up']} at={0} set={()=>{}}/>
   <div className='mx-4 flex max-h-[200px] min-h-[100px] flex-wrap content-start gap-x-4 gap-y-3 overflow-y-auto bg-[#EEEEEE] p-2'>
    {shown.length?shown.map(t=><Chip key={t.id} label={t.name} on={has(t.name)} onClick={()=>toggle(t.name)} menu={[[has(t.name)?'Unselect':'Select',()=>toggle(t.name)],['Remove from list',()=>del(t)]]}/>)
     :<p className='w-full px-1 py-2 text-sm text-muted'>Nothing here yet. Type in the search box and press Enter to add a phrase.</p>}</div>
   {!fu.date&&!fu.notes.length?<NoneBox text='No Follow-up Selected'/>:<ol className='mx-4 my-4 space-y-2'>
    {fu.date&&<li className='flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2'><span className='flex-1 text-[17px]'>Date: <b>{longDate(fu.date)}</b></span><button className='text-red-500 hover:text-red-700' aria-label='Remove date' onClick={()=>{setN('');onChange({...fu,date:''});}}><X size={22}/></button></li>}
    {fu.notes.map((x,i)=><li key={x} className='flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2'><span className='flex-1 text-[17px]'>{i+1}. {x}</span><button className='text-red-500 hover:text-red-700' aria-label={`Remove ${x}`} onClick={()=>toggle(x)}><X size={22}/></button></li>)}</ol>}
  </div></Sheet>;
}

// floating card used by every picker
function Sheet({title,onClose,children,right}:{title:string;onClose:()=>void;children:React.ReactNode;right?:React.ReactNode}){
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[onClose]);
 return <div className='fixed inset-0 z-50 bg-slate-900/10 flex items-start justify-center pt-[calc(12vh/var(--z))] px-3' onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div role='dialog' aria-modal='true' aria-label={title} className='w-full max-w-[1120px] bg-white shadow-[0_10px_40px_rgba(0,0,0,.25)] border border-slate-200 max-h-[calc(80vh/var(--z))] overflow-y-auto'>
   <div className='flex flex-wrap items-center gap-4 px-4 pt-4 pb-3 border-b border-slate-200'><h3 className='text-[28px] font-medium text-slate-900 min-w-[200px]'>{title}</h3><div className='flex-1 flex items-center gap-4'>{right}</div><button className='icon-btn' aria-label='Close' onClick={onClose}><X size={20}/></button></div>
   {children}
  </div></div>;
}
const SearchBox=({value,onChange,hint,onEnter,inputRef,panel,startOpen}:{value:string;onChange:(v:string)=>void;hint:string;onEnter?:()=>void;inputRef?:React.RefObject<HTMLInputElement|null>;panel?:React.ReactNode;startOpen?:boolean})=>{
 const [open,setOpen]=useState(!!startOpen);const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;const h=(e:MouseEvent)=>{if(!ref.current?.contains(e.target as Node))setOpen(false);};document.addEventListener('mousedown',h);return()=>document.removeEventListener('mousedown',h);},[open]);
 return <div ref={ref} className='relative flex-1 max-w-[560px]'><input ref={inputRef} autoFocus aria-label={hint} aria-expanded={!!panel&&open} placeholder={hint} value={value} onClick={()=>setOpen(true)} onChange={e=>{onChange(e.target.value);setOpen(true);}}
   onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();onEnter?.();}else if(e.key==='ArrowDown')setOpen(true);else if(e.key==='Escape'&&open){e.stopPropagation();setOpen(false);}}}
   className='w-full rounded-full border-2 !border-[#64B5F6] focus:!border-[#1976D2] !shadow-none pl-11 pr-4 py-2 text-[17px] outline-none'/><Search size={22} className='pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#1565C0]'/>
  {panel&&open&&<div className='absolute left-0 right-0 top-full z-40 mt-1 max-h-[330px] overflow-y-auto border border-slate-200 bg-white shadow-xl'>{panel}</div>}</div>;
};
const Tabs=({tabs,at,set}:{tabs:string[];at:number;set:(i:number)=>void})=><div role='tablist' className='flex overflow-x-auto mx-4 mt-3 border-b border-slate-200'>{tabs.map((t,i)=><button key={t} role='tab' aria-selected={i===at} onClick={()=>set(i)} className={`flex-1 min-w-[130px] px-5 py-2.5 text-[18px] text-left ${i===at?'bg-[#BBDEFB] text-[#1565C0] font-medium':'text-slate-700 hover:bg-slate-50'}`}>{t}</button>)}</div>;
function Chip({label,on,onClick,menu}:{label:string;on?:boolean;onClick:()=>void;menu:[string,()=>void][]}){
 const [m,setM]=useState(false);const ref=useRef<HTMLSpanElement>(null);
 useEffect(()=>{if(!m)return;const h=(e:MouseEvent)=>{if(!ref.current?.contains(e.target as Node))setM(false);};document.addEventListener('mousedown',h);return()=>document.removeEventListener('mousedown',h);},[m]);
 return <span ref={ref} className='relative inline-flex items-stretch bg-white text-[#1565C0] text-[17px] shadow-[0_1px_2px_rgba(0,0,0,.06)]'>
  <button type='button' onClick={onClick} aria-pressed={on} className='pl-3.5 pr-2 py-2 inline-flex items-center gap-1.5 hover:bg-[#E3F2FD] text-left'>{on&&<Check size={17}/>}{label}</button>
  <button type='button' aria-label={`More for ${label}`} onClick={()=>setM(x=>!x)} className='px-2 hover:bg-[#E3F2FD]'><ChevronDown size={17}/></button>
  {m&&<span className='absolute z-10 top-full right-0 mt-1 min-w-[170px] bg-white border border-slate-200 shadow-lg py-1'>{menu.map(([t,f])=><button key={t} type='button' onClick={()=>{setM(false);f();}} className={`block w-full text-left px-3 py-1.5 text-[14px] hover:bg-slate-50 ${/delete|remove/i.test(t)?'text-red-600':'text-slate-700'}`}>{t}</button>)}</span>}
 </span>;
}
const NoneBox=({text}:{text:string})=><div className='mx-4 my-4 rounded-lg bg-slate-100 border border-slate-200 py-3 text-center text-[18px] text-slate-800'>{text}</div>;

function Picker({k,terms,who,sel,onSel,onTerms,onClose,moveToHistory}:{k:SecKey;terms:Term[];who:string;sel:Item[];onSel:(v:Item[])=>void;onTerms:()=>Promise<any>;onClose:()=>void;moveToHistory?:()=>void}){
 const cfg=SEC[k];const toast=useToast();const [q,setQ]=useState('');const [tab,setTab]=useState(0);const [grp,setGrp]=useState<string|null>(null);const [busy,setBusy]=useState(false);
 const [edit,setEdit]=useState(-1);const inp=useRef<HTMLInputElement>(null);
 const tabV=cfg.tabs[tab][1];const isGroups=tabV==='group';const wordTab=isGroups?'':tabV;
 const mine=terms.filter(t=>t.section===k);
 const words=mine.filter(t=>t.kind==='term'&&(k==='history'||k==='exam'?lc(t.tab||(k==='history'?'General':'Observation'))===lc(wordTab):true));
 const groups=mine.filter(t=>t.kind==='group');
 const has=(n:string)=>sel.some(s=>lc(s.name)===lc(n));
 const toggle=(n:string,tb?:string)=>onSel(has(n)?sel.filter(s=>lc(s.name)!==lc(n)):[...sel,{name:n,tab:tb||undefined,...(cfg.duration?{n:'',unit:'days'}:{})}]);
 const matches=q.trim()?mine.filter(t=>t.kind==='term'&&lc(t.name).includes(lc(q))).slice(0,40):[];
 const exact=mine.some(t=>t.kind==='term'&&lc(t.name)===lc(q));
 const addWord=async()=>{const n=q.trim();if(!n)return;const hit=mine.find(t=>t.kind==='term'&&lc(t.name)===lc(n));
  if(hit){if(!has(hit.name))toggle(hit.name,hit.tab);setQ('');return;}
  setBusy(true);try{const tb=k==='history'?(wordTab||'General'):k==='exam'?(wordTab||'Observation'):'';const r:any=await api(`/doctor/rxterms${who}`,{method:'POST',body:JSON.stringify({section:k,name:n,tab:tb,kind:'term'})});
   await onTerms();if(!has(r.name))onSel([...sel,{name:r.name,tab:tb||undefined,...(cfg.duration?{n:'',unit:'days'}:{})}]);setQ('');toast.push('ok',`“${r.name}” added to the list`);}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const del=async(t:Term)=>{if(!confirm(`Remove “${t.name}” from the ${cfg.title} list for everyone?`))return;try{await api(`/doctor/rxterms/${t.id}${who}`,{method:'DELETE'});await onTerms();}catch(e:any){toast.push('err',e.message);}};
 const saveGroup=async()=>{const n=String(grp||'').trim();if(!n){toast.push('err','Write a name for the group.');return;}
  try{await api(`/doctor/rxterms${who}`,{method:'POST',body:JSON.stringify({section:k,name:n,kind:'group',items:sel.map(s=>s.name)})});await onTerms();setGrp(null);toast.push('ok',`Group “${n}” saved`);}catch(e:any){toast.push('err',e.message);}};
 const useGroup=(g:Term)=>{const add=g.items.filter(n=>!has(n)).map(n=>{const w=mine.find(t=>t.kind==='term'&&lc(t.name)===lc(n));return {name:n,tab:w?.tab||undefined,...(cfg.duration?{n:'',unit:'days'}:{})};});onSel([...sel,...add]);};
 const set=(i:number,patch:Partial<Item>)=>onSel(sel.map((s,j)=>j===i?{...s,...patch}:s));

 const listAll=q.trim()?matches:mine.filter(t=>t.kind==='term').slice(0,300);
 const panel=<>
  {q.trim()&&!exact&&<button disabled={busy} className='inline-flex w-full items-center gap-2 border-b border-slate-200 px-4 py-3 text-left text-[#1565C0] hover:bg-[#E3F2FD]' onClick={addWord}><Plus size={18}/> {busy?'Adding…':`Add “${q.trim()}”`}</button>}
  {listAll.map(t=><label key={t.id} className='flex cursor-pointer items-center gap-3 border-b border-slate-200 px-4 py-3 text-[17px] font-medium text-slate-900 hover:bg-slate-50'><input type='checkbox' className='h-5 w-5 shrink-0' checked={has(t.name)} onChange={()=>toggle(t.name,t.tab)}/><span className='min-w-0'>{t.name}</span>{t.tab&&k==='history'&&<span className='ml-auto text-[12px] text-muted'>{t.tab}</span>}</label>)}
  {!listAll.length&&!q.trim()&&<p className='px-4 py-3 text-sm text-muted'>Nothing in this list yet. Type a word and press Enter to add it.</p>}
  {!listAll.length&&q.trim()&&exact&&<p className='px-4 py-3 text-sm text-muted'>Already in the list.</p>}
 </>;
 return <Sheet title={cfg.title} onClose={onClose} right={<><SearchBox inputRef={inp} value={q} onChange={setQ} hint={cfg.hint} onEnter={addWord} panel={panel} startOpen={cfg.simple}/>{moveToHistory&&<button className='text-[17px] text-[#1565C0] hover:underline inline-flex items-center gap-1.5' onClick={moveToHistory}><ArrowRightLeft size={16}/> Move to History</button>}</>}>
  <div className={`relative ${cfg.simple?'min-h-[400px]':''}`}>

   {!cfg.simple&&<>
   <Tabs tabs={cfg.tabs.map(t=>t[0])} at={tab} set={i=>{setTab(i);setGrp(null);}}/>
   <div className='mx-4 bg-[#EEEEEE] p-2 max-h-[230px] overflow-y-auto flex flex-wrap gap-x-4 gap-y-3 content-start min-h-[120px]'>
    {isGroups?<>{groups.map(g=><Chip key={g.id} label={g.name} on={g.items.length>0&&g.items.every(has)} onClick={()=>useGroup(g)} menu={[[`Add all (${g.items.length})`,()=>useGroup(g)],['Delete group',()=>del(g)]]}/>)}
      {grp===null?<button className='inline-flex items-center gap-1.5 px-3 py-2 text-[15px] text-[#1565C0] border border-dashed border-[#90CAF9] bg-white/60 disabled:opacity-50' disabled={!sel.length} title={sel.length?'Save the selected words as a group':'Select some words first'} onClick={()=>setGrp('')}><Plus size={16}/> Save selected as group</button>
      :<span className='inline-flex items-center gap-2 bg-white px-2 py-1'><input autoFocus className='field !py-1 !w-52' placeholder='Group name' value={grp} onChange={e=>setGrp(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')saveGroup();}}/><button className='btn-primary !py-1' onClick={saveGroup}>Save</button><button className='btn-outline !py-1' onClick={()=>setGrp(null)}>Cancel</button></span>}
      {!groups.length&&grp===null&&<p className='w-full text-sm text-muted px-1'>No groups yet. Select words in the first tab, then save them here as a group.</p>}</>
    :words.length?words.map(t=><Chip key={t.id} label={t.name} on={has(t.name)} onClick={()=>toggle(t.name,t.tab)} menu={[[has(t.name)?'Unselect':'Select',()=>toggle(t.name,t.tab)],['Remove from list',()=>del(t)]]}/>)
    :<p className='w-full text-sm text-muted px-1 py-2'>Nothing in this list yet. Type in the search box and press Enter to add a word.</p>}
   </div>
   </>}
   {!sel.length?<NoneBox text={cfg.none}/>:<ol className='mx-4 my-4 space-y-2'>{sel.map((s,i)=><li key={i} className='flex flex-wrap items-center gap-2 bg-slate-100 border border-slate-200 rounded-lg px-3 py-2'>
    <span className='text-[17px] min-w-[200px] flex-1 flex items-center gap-2'>{i+1}. {edit===i?<input autoFocus className='field !py-1' value={s.name} onChange={e=>set(i,{name:e.target.value})} onBlur={()=>setEdit(-1)} onKeyDown={e=>{if(e.key==='Enter')setEdit(-1);}}/>:<span>{k==='history'&&s.tab&&s.tab!=='General'&&<span className='text-slate-500 text-[14px]'>{s.tab}: </span>}{s.name}</span>}
     <button className='text-slate-500 hover:text-[#1565C0]' aria-label={`Edit ${s.name}`} title='Edit the wording for this patient' onClick={()=>setEdit(i)}><Pencil size={16}/></button></span>
    {cfg.duration&&<><span className='text-[16px] text-slate-700'>for</span><input aria-label='How long' inputMode='numeric' className='field !w-24 !py-1.5' value={s.n||''} onChange={e=>set(i,{n:e.target.value.replace(/[^\d.]/g,'').slice(0,4)})}/>
     <select aria-label='Unit' className='field !w-32 !py-1.5' value={s.unit||'days'} onChange={e=>set(i,{unit:e.target.value})}>{UNITS.map(u=><option key={u}>{u}</option>)}</select></>}
    <input aria-label={`Note for ${s.name}`} className='field !w-60 !py-1.5' placeholder='Add Note' value={s.note||''} onChange={e=>set(i,{note:e.target.value})}/>
    <button className='text-red-500 hover:text-red-700' aria-label={`Remove ${s.name}`} onClick={()=>onSel(sel.filter((_,j)=>j!==i))}><X size={22}/></button></li>)}</ol>}
  </div></Sheet>;
}

// dotted-leader line under a medicine: schedule ........ remark ........ duration
function Leader({a,b,c}:{a:string;b:string;c:string}){
 const p=[a,b,c].filter(Boolean);if(!p.length)return null;
 if(p.length===1)return <div className='ml-5 mt-0.5 text-[13.5px] font-semibold leading-snug text-slate-800'>{p[0]}</div>;
 return <div className='ml-5 mt-0.5 flex items-end text-[13.5px] font-semibold leading-tight text-slate-800'>{p.map((t,i)=><React.Fragment key={i}>{i>0&&<span className='mx-1.5 mb-[5px] flex-1 border-b-2 border-dotted border-slate-600'/>}<span className={i===0||i===p.length-1?'whitespace-nowrap':'text-center'}>{t}</span></React.Fragment>)}</div>;
}
function LabelMenu({label,icon,items,aria}:{label?:string;icon?:React.ReactNode;items:[string,()=>void][];aria?:string}){
 const [o,setO]=useState(false);const ref=useRef<HTMLSpanElement>(null);
 useEffect(()=>{if(!o)return;const h=(e:MouseEvent)=>{if(!ref.current?.contains(e.target as Node))setO(false);};document.addEventListener('mousedown',h);return()=>document.removeEventListener('mousedown',h);},[o]);
 return <span ref={ref} className='relative inline-block'>
  <button type='button' aria-label={aria||label} aria-expanded={o} onClick={()=>setO(x=>!x)} className='inline-flex items-center gap-1 text-[17px] font-semibold text-slate-900 hover:text-[#1565C0]'>{icon}{label}{label&&<span aria-hidden className='text-[13px]'>▼</span>}</button>
  {o&&<span className='absolute left-0 top-full z-30 mt-1 max-h-64 min-w-[160px] overflow-y-auto border border-slate-200 bg-white py-1 text-left shadow-lg'>{items.map(([t,f])=><button key={t} type='button' onClick={()=>{setO(false);f();}} className='block w-full whitespace-nowrap px-3 py-1.5 text-left text-[15px] font-normal text-slate-800 hover:bg-[#E3F2FD]'>{t}</button>)}</span>}
 </span>;
}
function Sel({v,opts,label,onChange,disabled,num}:{v:string;opts:string[];label:string;onChange:(v:string)=>void;disabled?:boolean;num?:boolean}){
 const all=opts.includes(v)||!v?opts:[v,...opts];
 return <select data-native aria-label={label} disabled={disabled} value={v} onChange={e=>onChange(e.target.value)} className='h-10 rounded-md border border-slate-200 bg-[#F4F7FB] px-2 text-[17px] text-slate-900 outline-none focus:border-[#64B5F6] disabled:bg-[#DDE3EA] disabled:text-slate-500'>{all.map(o=><option key={o} value={o}>{num?bn(o):o}</option>)}</select>;
}
const Col=({label,items,children}:{label:string;items?:[string,()=>void][];children:React.ReactNode})=><div className='px-3 py-1.5 text-center'><div className='mb-1.5'>{items&&items.length?<LabelMenu label={label} items={items}/>:<span className='text-[17px] font-semibold text-slate-900'>{label}</span>}</div><div className='flex items-center justify-center gap-1.5'>{children}</div></div>;

function MedCard({m,i,n,o,freqs,set,onDup,onDel,onMove}:{m:Med;i:number;n:number;o:PadOpt;freqs:string[];set:(p:Partial<Med>)=>void;onDup:()=>void;onDel:()=>void;onMove:(d:-1|1)=>void}){
 const mm=m.medicine.match(/^(.*?)(\s+\d.*)$/);const nm=mm?mm[1]:m.medicine;const st=mm?mm[2]:'';
 const [edit,setEdit]=useState(false);const [rq,setRq]=useState('');const [foc,setFoc]=useState(false);
 const sug=o.remarks.filter(r=>!rq.trim()||lc(r).includes(lc(rq))).slice(0,10);
 const setS=(k:number,v:string)=>set({s:m.s.map((x,j)=>j===k?v:x) as Med['s']});
 const patterns=freqs.filter(f=>/^[\d½]+(\+[\d½]+){2}$/.test(f));
 const ongoing=!!o.ongoing&&m.dUnit===o.ongoing;
 const durMenu:[string,()=>void][]=o.durPresets.map(([a,b])=>[b===o.ongoing?b:`${bn(a)} ${b}`,()=>set({dn:b===o.ongoing?m.dn:a,dUnit:b})]);
 const durCol=<Col label='Duration' items={durMenu}><Sel v={m.dn} opts={o.durNumbers} num label='Duration number' disabled={ongoing} onChange={v=>set({dn:v})}/><Sel v={m.dUnit} opts={o.durUnits} label='Duration unit' onChange={v=>set({dUnit:v})}/></Col>;
 const modeItems:[string,()=>void][]=[['Tablet / capsule / syrup style',()=>set({mode:'oral'})],['Cream / lotion / shampoo style',()=>set({mode:'topical'})],...(i>0?[['Move up',()=>onMove(-1)] as [string,()=>void]]:[]),...(i<n-1?[['Move down',()=>onMove(1)] as [string,()=>void]]:[])];
 return <li className='border border-slate-200 bg-[#EEEEEE] px-3 pb-3 pt-2'>
  <div className='flex items-center gap-3'>
   <div className='flex min-w-0 flex-1 items-center gap-2 text-[18px] text-slate-900'>
    {edit?<input autoFocus aria-label='Medicine name' className='field !w-72 !py-1' value={m.medicine} onChange={e=>set({medicine:e.target.value})} onBlur={()=>setEdit(false)} onKeyDown={e=>{if(e.key==='Enter')setEdit(false);}}/>:<span className='truncate'>{i+1}. <b>{nm}</b>{st}</span>}
    <LabelMenu aria='Medicine options' icon={<MenuIcon size={22} className='text-[#1565C0]'/>} items={modeItems}/>
   </div>
   <button type='button' aria-label={`Edit name of ${m.medicine}`} title='Edit the name for this patient' className='text-slate-600 hover:text-[#1565C0]' onClick={()=>setEdit(true)}><Pencil size={20}/></button>
   <input type='checkbox' className='h-5 w-5' checked={m.prn} onChange={e=>set({prn:e.target.checked})} aria-label={`Only when needed: ${m.medicine}`} title={o.prnText?`${o.prnText} (only when needed)`:'Only when needed'}/>
   <button type='button' aria-label={`Add another line of ${m.medicine}`} title='Add another line of this medicine' className='text-[#1976D2] hover:brightness-90' onClick={onDup}><PlusCircle size={26}/></button>
   <button type='button' aria-label={`Remove ${m.medicine}`} title='Remove' className='text-[#E53935] hover:text-red-700' onClick={onDel}><XCircle size={26}/></button>
  </div>
  <div className='mt-2 grid border-t border-slate-300 pt-1.5 sm:grid-cols-3 sm:divide-x sm:divide-slate-300'>
   {m.mode==='oral'?<>
    <Col label='Schedule' items={patterns.map(p=>[p.split('+').map(x=>bn(x)).join(' + '),()=>set({s:p.split('+') as Med['s']})] as [string,()=>void])}>
     <Sel v={m.s[0]} opts={o.digits} num label='Morning' onChange={v=>setS(0,v)}/><span className='text-slate-700'>+</span><Sel v={m.s[1]} opts={o.digits} num label='Noon' onChange={v=>setS(1,v)}/><span className='text-slate-700'>+</span><Sel v={m.s[2]} opts={o.digits} num label='Night' onChange={v=>setS(2,v)}/></Col>
    <Col label='Unit'><Sel v={m.unit} opts={o.doseUnits} label='Unit' onChange={v=>set({unit:v})}/></Col>
    {durCol}</>
   :<>
    <Col label='Quantity'><Sel v={m.q} opts={o.qtyNumbers} num label='Quantity' onChange={v=>set({q:v})}/><Sel v={m.qUnit} opts={o.qtyUnits} label='Quantity unit' onChange={v=>set({qUnit:v})}/></Col>
    <Col label='Schedule' items={o.schedNumbers.slice(0,5).map(x=>[`${bn(x)} ${o.schedUnits[0]||''}`.trim(),()=>set({sn:x,sUnit:o.schedUnits[0]||m.sUnit})] as [string,()=>void])}><Sel v={m.sn} opts={o.schedNumbers} num label='Schedule number' onChange={v=>set({sn:v})}/><Sel v={m.sUnit} opts={o.schedUnits} label='Schedule unit' onChange={v=>set({sUnit:v})}/></Col>
    {durCol}</>}
  </div>
  <div className='mt-2 flex flex-wrap items-center gap-3 border-t border-slate-300 pt-2.5'>
   {m.remarks&&<button type='button' title='Click to remove this remark' onClick={()=>set({remarks:''})} className='rounded bg-[#1976D2] px-4 py-2 text-[17px] font-medium text-white hover:brightness-110'>{m.remarks}</button>}
   <div className='relative min-w-[240px] flex-1'>
    <input aria-label='Search/Add Remarks' placeholder='Search/Add Remarks' value={rq} onChange={e=>setRq(e.target.value)} onFocus={()=>setFoc(true)} onBlur={()=>setFoc(false)}
     onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();const v=rq.trim();if(v){set({remarks:v});setRq('');}}}}
     className='w-full rounded-full border-2 !border-[#64B5F6] bg-white py-2 pl-11 pr-4 text-[16px] outline-none focus:!border-[#1976D2] !shadow-none'/>
    <Search size={20} className='pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#1565C0]'/>
    {foc&&sug.length>0&&<ul className='absolute bottom-full left-0 right-0 z-30 mb-1 max-h-56 overflow-y-auto border border-slate-200 bg-white shadow-lg'>{sug.map(r=><li key={r}><button type='button' onMouseDown={e=>e.preventDefault()} onClick={()=>{set({remarks:r});setRq('');}} className='block w-full px-4 py-2 text-left text-[16px] hover:bg-[#E3F2FD]'>{r}</button></li>)}</ul>}
   </div>
  </div>
 </li>;
}

function MedPicker({meds,names,opt,onChange,onClose}:{meds:Med[];names:string[];opt:PadOpt;onChange:(m:Med[])=>void;onClose:()=>void}){
 const [q,setQ]=useState('');
 const has=(n:string)=>meds.some(m=>lc(m.medicine)===lc(n));
 const add=(n:string)=>{const v=n.trim();if(!v)return;if(!has(v))onChange([...meds,newMed(v,opt)]);setQ('');};
 const shown=useMemo(()=>names.filter(n=>!q.trim()||lc(n).includes(lc(q))).slice(0,1000),[names,q]);
 return <Sheet title='Rx' onClose={onClose} right={<SearchBox value={q} onChange={setQ} hint='Search Medicine…' onEnter={()=>add(shown.find(n=>lc(n)===lc(q))||q)}/>}>
  <Tabs tabs={['Medicines']} at={0} set={()=>{}}/>
  <div className='mx-4 bg-[#EEEEEE] p-2 max-h-[210px] overflow-y-auto flex flex-wrap gap-x-4 gap-y-3 content-start min-h-[100px]'>
   {q.trim()&&!names.some(n=>lc(n)===lc(q))&&<button className='inline-flex items-center gap-1.5 px-3 py-2 text-[16px] text-[#1565C0] bg-white border border-dashed border-[#90CAF9]' onClick={()=>add(q)}><Plus size={16}/> Use “{q.trim()}”</button>}
   {shown.map(n=><Chip key={n} label={n} on={has(n)} onClick={()=>has(n)?onChange(meds.filter(m=>lc(m.medicine)!==lc(n))):add(n)} menu={[[has(n)?'Unselect':'Select',()=>has(n)?onChange(meds.filter(m=>lc(m.medicine)!==lc(n))):add(n)]]}/>)}
   {!shown.length&&!q.trim()&&<p className='text-sm text-muted px-1'>No medicines in stock list. Type a name and press Enter.</p>}
  </div>

 </Sheet>;
}

function TreatPick({services,value,onChange}:{services:string[];value:Pad['treatment'];onChange:(t:Pad['treatment'])=>void}){
 const [q,setQ]=useState('');const shown=services.filter(s=>!q.trim()||lc(s).includes(lc(q))).slice(0,60);
 return <>
  <div className='relative max-w-[560px]'><input autoFocus aria-label='Search service' placeholder='Search treatment / service…' value={q} onChange={e=>setQ(e.target.value)} className='w-full rounded-full border-2 !border-[#64B5F6] focus:!border-[#1976D2] pl-11 pr-4 py-2 text-[17px] outline-none'/><Search size={20} className='pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#1565C0]'/></div>
  <div className='bg-[#EEEEEE] p-2 max-h-[210px] overflow-y-auto flex flex-wrap gap-x-4 gap-y-3 content-start'>
   {shown.map(s=><Chip key={s} label={s} on={lc(value.procedure)===lc(s)} onClick={()=>onChange({...value,procedure:lc(value.procedure)===lc(s)?'':s})} menu={[[lc(value.procedure)===lc(s)?'Unselect':'Select',()=>onChange({...value,procedure:lc(value.procedure)===lc(s)?'':s})]]}/>)}
   {!shown.length&&<p className='text-sm text-muted px-1'>No matching service.</p>}</div>
  {!value.procedure?<div className='rounded-lg bg-slate-100 border border-slate-200 py-3 text-center text-[18px]'>No Treatment Selected</div>
  :<div className='flex flex-wrap items-center gap-3 bg-slate-100 border border-slate-200 rounded-lg px-3 py-2'><b className='text-[17px] flex-1'>{value.procedure}</b>
    <label className='text-[15px] flex items-center gap-2'>Sessions<input type='number' min={1} max={99} className='field !w-20 !py-1.5' value={value.sessions} onChange={e=>onChange({...value,sessions:e.target.value})}/></label>
    <input className='field !w-64 !py-1.5' placeholder='Add Note' value={value.note} onChange={e=>onChange({...value,note:e.target.value})}/>
    <button className='text-red-500' aria-label='Remove treatment' onClick={()=>onChange({procedure:'',sessions:'1',note:''})}><X size={22}/></button></div>}
 </>;
}

function PatientSearch({isDoc,who,onClose,onPick,onAdd}:{isDoc:boolean;who:string;onClose:()=>void;onPick:(p:Pt)=>void;onAdd:()=>void}){
 const [list,setList]=useState<Pt[]|null>(null);const [q,setQ]=useState('');const [err,setErr]=useState('');
 useEffect(()=>{(isDoc?api<any>('/doctor/patients').then(r=>(r.patients||[]).map((p:any)=>({id:p.id,name:p.name,code:p.code||'',age:p.age??null,gender:p.gender||'',phone:p.phone||''})))
  :api<any>('/modules/patients?limit=1000').then(r=>(r.data||[]).filter((x:any)=>x.status==='active').map((x:any)=>({id:x.id,name:x.payload.name,code:x.payload.patientCode||'',age:ageOf(x.payload),gender:x.payload.gender||'',phone:x.payload.phone||''}))))
  .then(setList).catch(e=>setErr(e.message));},[isDoc,who]);
 const shown=(list||[]).filter(p=>!q.trim()||`${p.name} ${p.code} ${p.phone}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0,80);
 return <Modal title='Search Patients' onClose={onClose}><div className='p-5 space-y-3'>
  <div className='relative'><Search size={16} className='absolute left-3 top-3 text-slate-400'/><input autoFocus className='field !pl-9' placeholder='Name, Patient ID or phone' value={q} onChange={e=>setQ(e.target.value)} aria-label='Search patient'/></div>
  {err&&<p role='alert' className='text-sm text-red-600'>{err}</p>}
  {list===null&&!err?<p className='text-sm text-muted'>Loading patients…</p>:!shown.length?<p className='text-sm text-muted'>No patient found.{isDoc?' Only your patients are listed.':''}</p>
  :<ul className='max-h-[calc(55vh/var(--z))] overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-100'>{shown.map(p=><li key={p.id}><button className='w-full text-left flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50' onClick={()=>onPick(p)}>
   <span className='w-9 h-9 rounded-full bg-[#1976D2] text-white grid place-items-center font-semibold shrink-0'>{p.name[0]}</span><span className='min-w-0 flex-1'><b className='text-sm block truncate'>{p.name}</b><span className='text-[12px] text-muted'>{[p.code,p.phone,p.age!=null?`${p.age}Y`:''].filter(Boolean).join(' · ')}</span></span></button></li>)}</ul>}
  <div className='flex justify-between pt-1'><button className='btn-outline' onClick={onClose}>Cancel</button><button className='btn-primary' onClick={onAdd}><PlusCircle size={15}/> Add Patient</button></div>
 </div></Modal>;
}

function AddPatient({who,onClose,onSaved}:{who:string;onClose:()=>void;onSaved:(p:Pt)=>void}){
 const [f,setF]=useState({name:'',age:'',gender:'',phone:'',address:''});const [err,setErr]=useState('');const [busy,setBusy]=useState(false);
 const submit=async(e:React.FormEvent)=>{e.preventDefault();setErr('');setBusy(true);
  try{const r:any=await api(`/doctor/patients${who}`,{method:'POST',body:JSON.stringify(f)});onSaved(r);}catch(x:any){setErr(x.message);}finally{setBusy(false);}};
 const inp=(k:keyof typeof f,label:string,o:React.InputHTMLAttributes<HTMLInputElement>={})=><label className='text-sm'>{label}<input className='field mt-1' value={f[k]} onChange={e=>setF({...f,[k]:e.target.value})} {...o}/></label>;
 return <Modal title='Add Patient' eyebrow='A Patient ID is given automatically' onClose={onClose}><form className='p-5 grid sm:grid-cols-2 gap-3' onSubmit={submit}>
  <div className='sm:col-span-2'>{inp('name','Patient name *',{required:true,autoFocus:true})}</div>
  {inp('age','Age *',{required:true,inputMode:'numeric',pattern:'\\d{1,3}'})}
  <label className='text-sm'>Gender<select className='field mt-1' value={f.gender} onChange={e=>setF({...f,gender:e.target.value})}><option value=''>—</option><option>Female</option><option>Male</option><option>Other</option></select></label>
  {inp('phone','Phone *',{required:true,type:'tel'})}{inp('address','Address (area)')}
  {err&&<p role='alert' className='sm:col-span-2 text-sm text-red-600 bg-red-50 rounded-lg p-3'>{err}</p>}
  <div className='sm:col-span-2 flex justify-end gap-2 pt-1'><button type='button' className='btn-outline' onClick={onClose}>Cancel</button><button className='btn-primary' disabled={busy}>{busy?'Saving…':'Add Patient'}</button></div>
 </form></Modal>;
}

function SaveTpl({who,pad,onClose,onSaved}:{who:string;pad:Pad;onClose:()=>void;onSaved:()=>void}){
 const [name,setName]=useState('');const [err,setErr]=useState('');const [busy,setBusy]=useState(false);
 const submit=async(e:React.FormEvent)=>{e.preventDefault();setErr('');setBusy(true);
  try{await api(`/doctor/rxterms${who}`,{method:'POST',body:JSON.stringify({kind:'template',name,pad})});onSaved();}catch(x:any){setErr(x.message);}finally{setBusy(false);}};
 return <Modal title='Save as Template' eyebrow='Use it again for the next patient' onClose={onClose}><form className='p-5 space-y-3' onSubmit={submit}>
  <label className='text-sm block'>Template name *<input autoFocus required className='field mt-1' placeholder='e.g. Acne — first visit' value={name} onChange={e=>setName(e.target.value)}/></label>
  <p className='text-[13px] text-muted'>Saves everything written on the pad except the patient.</p>
  {err&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-3'>{err}</p>}
  <div className='flex justify-end gap-2'><button type='button' className='btn-outline' onClick={onClose}>Cancel</button><button className='btn-primary' disabled={busy||!name.trim()}>{busy?'Saving…':'Save Template'}</button></div>
 </form></Modal>;
}
