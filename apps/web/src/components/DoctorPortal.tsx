'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {Search,Printer,AlertTriangle,Stethoscope,Clock,History as HistoryIcon,ChevronLeft} from 'lucide-react';
import Shell from '@/components/Shell';
import {api} from '@/lib/api';
import {useAuth} from '@/components/AuthProvider';
import {useToast} from '@/components/ui';
import {useOrg} from '@/lib/org';
import {useLive} from '@/lib/live';
import {fmtDate,pretty} from '@/lib/format';
import RxPreview from '@/components/RxPreview';
import RxForm from '@/components/RxForm';

type P={id:string;name:string;code:string;age:number|null;gender:string;phone:string;allergies:string;alerts:string;assignedDoctor:string;today:{time:string;service:string;status:string}|null;visits:number;lastVisit:string};

export default function DoctorPortal(){
 const {user}=useAuth();const toast=useToast();const org=useOrg(!!user);
 const isDoc=user?.role==='doctor';const [docName,setDocName]=useState('');const [doctors,setDoctors]=useState<string[]>([]);
 const who=isDoc?'':docName?`?doctor=${encodeURIComponent(docName)}`:'';
 const [list,setList]=useState<P[]|null>(null);const [q,setQ]=useState('');const [tab,setTab]=useState<'today'|'all'>('today');const [sel,setSel]=useState<string>('');
 const [lk,setLk]=useState<{medicines:string[];services:string[]}>({medicines:[],services:[]});
 const [err,setErr]=useState('');
 const load=useCallback(()=>{if(!isDoc&&!docName)return;api<{patients:P[]}>(`/doctor/patients${who}`).then(r=>{setList(r.patients);setErr('');}).catch(e=>setErr(e.message));},[isDoc,docName,who]);
 useEffect(()=>{load();},[load]);useLive(()=>{load();},30000);
 useEffect(()=>{if(isDoc||docName)api<any>(`/doctor/lookups${who}`).then(setLk).catch(()=>{});},[isDoc,docName,who]);
 useEffect(()=>{if(user&&!isDoc)api<{doctors:string[]}>('/doctor/doctors').then(r=>{setDoctors(r.doctors);setDocName(d=>d||r.doctors[0]||'');}).catch(()=>{});},[user,isDoc]);
 const todayN=(list||[]).filter(p=>p.today).length;
 const [auto,setAuto]=useState(false);useEffect(()=>{if(list&&!auto){setAuto(true);if(!list.some(p=>p.today))setTab('all');}},[list,auto]);
 const shown=useMemo(()=>(list||[]).filter(p=>(tab==='all'||p.today||q)&&(!q||`${p.name} ${p.code} ${p.phone}`.toLowerCase().includes(q.toLowerCase()))),[list,tab,q]);
 const cur=(list||[]).find(p=>p.id===sel);
 return <Shell title={isDoc?'My Patients':'Doctor portal'}>
  {!isDoc&&<div className='panel mb-4 flex flex-wrap items-center gap-3'><span className='text-sm text-muted'>Viewing the portal of</span><select className='field !w-auto' value={docName} onChange={e=>{setDocName(e.target.value);setSel('');setList(null);}}>{doctors.map(d=><option key={d}>{d}</option>)}</select></div>}
  {err&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-3 mb-4'>{err}</p>}
  <div className='grid lg:grid-cols-[340px_1fr] gap-5 items-start'>
   <aside className={`panel !p-0 overflow-hidden ${sel?'hidden lg:block':''}`}>
    <div className='p-4 border-b border-slate-100'>
     <div className='flex items-center justify-between mb-3'><div><p className='font-semibold'>{isDoc?`Welcome, ${user?.name||'Doctor'}`:docName}</p><p className='text-[12px] text-muted'>{todayN} patient{todayN===1?'':'s'} today · {(list||[]).length} in total</p></div></div>
     <div className='relative'><Search size={15} className='absolute left-3 top-3 text-slate-400'/><input className='field !pl-9' placeholder='Search name, code or phone' value={q} onChange={e=>setQ(e.target.value)} aria-label='Search patients'/></div>
     <div className='inline-flex rounded-full bg-slate-100 p-1 mt-3' role='group'>{([['today',`Today (${todayN})`],['all','All patients']] as const).map(([k,l])=><button key={k} onClick={()=>setTab(k)} aria-pressed={tab===k} className={`px-3.5 py-1 rounded-full text-[13px] ${tab===k?'bg-white shadow-sm font-semibold':'text-muted'}`}>{l}</button>)}</div></div>
    <div className='max-h-[70vh] overflow-y-auto'>
     {list===null?<p className='p-6 text-sm text-muted'>Loading…</p>:shown.length===0?<p className='p-6 text-sm text-muted'>{tab==='today'&&!q?'No patient booked for today. Open “All patients” to see everyone assigned to you.':'No patient found.'}</p>:shown.map(p=><button key={p.id} onClick={()=>setSel(p.id)} className={`w-full text-left flex items-center gap-3 px-4 py-3 border-b border-slate-100 transition ${sel===p.id?'bg-cream/70':'hover:bg-slate-50'}`}>
      <span className='w-10 h-10 rounded-full bg-teal text-white grid place-items-center font-semibold shrink-0'>{p.name[0]}</span>
      <span className='min-w-0 flex-1'><b className='text-sm block truncate'>{p.name}{p.allergies&&<span title={`Allergy: ${p.allergies}`} className='ml-1.5 inline-block w-2 h-2 rounded-full bg-red-500 align-middle'/>}</b><span className='text-[12px] text-muted block truncate'>{[p.code,p.age!=null?`${p.age} yrs`:'',p.gender].filter(Boolean).join(' · ')}</span></span>
      {p.today?<span className='text-[11px] rounded-full bg-teal/10 text-teal px-2 py-0.5 font-semibold flex items-center gap-1'><Clock size={11}/>{p.today.time}</span>:p.visits>0&&<span className='text-[11px] text-muted'>{p.visits} visit{p.visits===1?'':'s'}</span>}</button>)}</div>
   </aside>
   <section className={sel?'':'hidden lg:block'}>
    {!cur?<div className='panel text-center py-20 text-muted'><Stethoscope className='mx-auto text-gold mb-3' size={34}/><p className='font-medium text-ink'>Choose a patient</p><p className='text-sm mt-1'>Their full record opens here. Write the visit and prescription on one screen.</p></div>
     :<Visit key={cur.id} p={cur} doctor={isDoc?String(user?.name||''):docName} who={who} lk={lk} org={org} onBack={()=>setSel('')} onSaved={()=>{load();}} toast={toast}/>}
   </section>
  </div>
 </Shell>;
}

function Visit({p,doctor,who,org,onBack,onSaved,toast}:{p:P;doctor:string;who:string;lk:{medicines:string[];services:string[]};org:Record<string,string>;onBack:()=>void;onSaved:()=>void;toast:any}){
 const [d,setD]=useState<any>(null);const [tab,setTab]=useState<'visit'|'history'>('visit');
 const [openRx,setOpenRx]=useState('');
 const blocked=()=>toast.push('err','Pop-up blocked. Allow pop-ups for this site, then press Print again.');
 const reload=useCallback(()=>api<any>(`/doctor/patients/${p.id}${who}`).then(setD).catch(()=>{}),[p.id,who]);
 useEffect(()=>{reload();},[reload]);
 const rxByEnc=useMemo(()=>{const m:Record<string,any[]>={};for(const r of d?.prescriptions||[])if(r.encounter)(m[r.encounter]=m[r.encounter]||[]).push(r);return m;},[d]);
 const planOf=(eid:string)=>{const pl=(d?.plans||[]).find((x:any)=>x.encounter===eid);return pl?{treatment:{procedure:pl.procedure,sessions:pl.sessions},followUpDate:pl.followUpDate||''}:{treatment:null,followUpDate:''};};
 const pt=d?.patient||{};
 return <div className='space-y-4'>
  <div className='panel !p-0 overflow-hidden'>
   <div className='p-4 flex flex-wrap items-center gap-3'>
    <button className='icon-btn lg:hidden' aria-label='Back to patients' onClick={onBack}><ChevronLeft size={18}/></button>
    <span className='w-12 h-12 rounded-full bg-teal text-white grid place-items-center text-lg font-semibold'>{p.name[0]}</span>
    <div className='min-w-0'><h2 className='font-semibold text-lg truncate'>{p.name}</h2><p className='text-[13px] text-muted'>{[p.code,p.age!=null?`${p.age} yrs`:'',p.gender,pt.bloodGroup,p.phone].filter(Boolean).join(' · ')}</p></div>
    <div className='ml-auto inline-flex rounded-full bg-slate-100 p-1'>{([['visit','New visit',Stethoscope],['history',`History${d?` (${d.encounters.length})`:''}`,HistoryIcon]] as const).map(([k,l,I])=><button key={k} onClick={()=>setTab(k as any)} aria-pressed={tab===k} className={`px-3.5 py-1.5 rounded-full text-[13px] flex items-center gap-1.5 ${tab===k?'bg-white shadow-sm font-semibold':'text-muted'}`}><I size={14}/>{l}</button>)}</div></div>
   {(p.allergies||p.alerts||pt.medicalHistory)&&<div className='px-4 pb-4 grid sm:grid-cols-2 gap-2'>
    {p.allergies&&<div className='rounded-xl bg-red-50 text-red-800 px-3 py-2 text-sm flex gap-2'><AlertTriangle size={16} className='shrink-0 mt-0.5'/><span><b>Allergy:</b> {p.allergies}</span></div>}
    {p.alerts&&<div className='rounded-xl bg-amber-50 text-amber-900 px-3 py-2 text-sm flex gap-2'><AlertTriangle size={16} className='shrink-0 mt-0.5'/><span>{p.alerts}</span></div>}
    {pt.medicalHistory&&<div className='rounded-xl bg-slate-50 px-3 py-2 text-sm sm:col-span-2'><b>Medical history:</b> {pt.medicalHistory}</div>}</div>}
  </div>

  {tab==='visit'&&<RxForm key={p.id} patientId={p.id} patientName={p.name} doctor={doctor} who={who} org={org} onSaved={()=>{onSaved();reload();}}
    doneActions={reset=><><button className='btn-outline' onClick={reset}>New visit</button><button className='btn-outline' onClick={onBack}>Next patient</button></>}/>}

  {tab==='history'&&<div className='space-y-3'>
   {!d?<div className='panel text-sm text-muted'>Loading…</div>:d.encounters.length===0?<div className='panel text-sm text-muted'>No earlier visits recorded.</div>:d.encounters.map((e:any)=>{const rx=rxByEnc[e.id]||[];return <div key={e.id} className='panel'>
    <div className='flex flex-wrap items-center justify-between gap-2'><div><p className='font-semibold'>{fmtDate(e.visitDate)}</p><p className='text-[12px] text-muted'>{e.doctor} · {pretty(e.status)}</p></div>
     {rx.length>0&&<button className='btn-outline' aria-expanded={openRx===e.id} onClick={()=>setOpenRx(openRx===e.id?'':e.id)}><Printer size={14}/> {openRx===e.id?'Hide prescription':'View prescription'}</button>}</div>
    {openRx===e.id&&<div className='mt-4'><RxPreview data={{doctor:e.doctor,doctorInfo:e.doctor===doctor?d.doctorInfo:'',doctorProfile:e.doctor===doctor?d.doctorProfile:{name:e.doctor},visitDate:e.visitDate,patient:{name:p.name,code:p.code,age:p.age,gender:p.gender,phone:p.phone,address:pt.address,bloodGroup:pt.bloodGroup,allergies:p.allergies},symptoms:e.symptoms,diagnosis:e.diagnosis,advice:e.notes,...planOf(e.id),medicines:rx,rxNo:String(e.id).slice(0,8).toUpperCase()}} org={org} onPrintBlocked={blocked}/></div>}
    <dl className='grid sm:grid-cols-2 gap-x-6 gap-y-2 mt-3 text-sm'>{e.symptoms&&e.symptoms!=='Not recorded'&&<div><dt className='text-[11px] text-muted'>Complaint</dt><dd>{e.symptoms}</dd></div>}{e.diagnosis&&e.diagnosis!=='Not recorded'&&<div><dt className='text-[11px] text-muted'>Diagnosis</dt><dd>{e.diagnosis}</dd></div>}{e.treatmentPlan&&<div><dt className='text-[11px] text-muted'>Treatment</dt><dd>{e.treatmentPlan}</dd></div>}{e.notes&&<div><dt className='text-[11px] text-muted'>Advice</dt><dd className='whitespace-pre-wrap'>{e.notes}</dd></div>}</dl>
    {rx.length>0&&<ul className='mt-3 border-t border-slate-100 pt-3 text-sm space-y-1'>{rx.map((r:any)=><li key={r.id}><b>{r.medicine}</b> <span className='text-muted'>{[r.dose,r.frequency,r.duration].filter(Boolean).join(' · ')}</span></li>)}</ul>}</div>;})}
  </div>}
 </div>;
}
