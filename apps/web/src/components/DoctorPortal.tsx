'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {Search,Plus,Trash2,Printer,Copy,AlertTriangle,CheckCircle2,Stethoscope,Clock,History as HistoryIcon,ChevronLeft} from 'lucide-react';
import Shell from '@/components/Shell';
import {api} from '@/lib/api';
import {useAuth} from '@/components/AuthProvider';
import {useToast} from '@/components/ui';
import {useOrg} from '@/lib/org';
import {useLive} from '@/lib/live';
import {fmtDate,pretty} from '@/lib/format';
import {printRx,RxData} from '@/lib/rxPrint';

type P={id:string;name:string;code:string;age:number|null;gender:string;phone:string;allergies:string;alerts:string;assignedDoctor:string;today:{time:string;service:string;status:string}|null;visits:number;lastVisit:string};
type Med={medicine:string;dose:string;frequency:string;duration:string;instructions:string};
const emptyMed=():Med=>({medicine:'',dose:'',frequency:'',duration:'',instructions:''});
const FREQ=['Once daily','Twice daily (1+0+1)','Three times daily (1+1+1)','At night','Every 8 hours','As needed'];
const DUR=['3 days','5 days','7 days','10 days','14 days','1 month','Ongoing'];
const HOW=['After meal','Before meal','With water','Apply thin layer','Apply at night'];
const lab='block text-[11px] tracking-[.12em] uppercase font-semibold text-gold mb-1';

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
 // an admin previewing the portal picks a doctor first
 useEffect(()=>{if(user&&!isDoc)api<{doctors:string[]}>('/doctor/doctors').then(r=>{setDoctors(r.doctors);setDocName(d=>d||r.doctors[0]||'');}).catch(()=>{});},[user,isDoc]);
 const todayN=(list||[]).filter(p=>p.today).length;
 const [auto,setAuto]=useState(false);useEffect(()=>{if(list&&!auto){setAuto(true);if(!list.some(p=>p.today))setTab('all');}},[list,auto]); // nobody booked today: show everyone straight away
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

function Visit({p,doctor,who,lk,org,onBack,onSaved,toast}:{p:P;doctor:string;who:string;lk:{medicines:string[];services:string[]};org:Record<string,string>;onBack:()=>void;onSaved:()=>void;toast:any}){
 const [d,setD]=useState<any>(null);const [tab,setTab]=useState<'visit'|'history'>('visit');
 const [symptoms,setSymptoms]=useState('');const [diagnosis,setDiagnosis]=useState('');const [advice,setAdvice]=useState('');
 const [procedure,setProcedure]=useState('');const [sessions,setSessions]=useState('1');const [follow,setFollow]=useState('');
 const [meds,setMeds]=useState<Med[]>([emptyMed()]);const [busy,setBusy]=useState(false);const [done,setDone]=useState<RxData|null>(null);const [err,setErr]=useState('');
 const reload=useCallback(()=>api<any>(`/doctor/patients/${p.id}${who}`).then(setD).catch(e=>setErr(e.message)),[p.id,who]);
 useEffect(()=>{reload();},[reload]);
 const rxByEnc=useMemo(()=>{const m:Record<string,any[]>={};for(const r of d?.prescriptions||[])if(r.encounter)(m[r.encounter]=m[r.encounter]||[]).push(r);return m;},[d]);
 const planOf=(eid:string)=>{const pl=(d?.plans||[]).find((x:any)=>x.encounter===eid);return pl?{treatment:{procedure:pl.procedure,sessions:pl.sessions},followUpDate:pl.followUpDate||''}:{treatment:null,followUpDate:''};};
 const last=(d?.encounters||[]).find((e:any)=>(rxByEnc[e.id]||[]).length);
 const setMed=(i:number,k:keyof Med,v:string)=>setMeds(m=>m.map((x,j)=>j===i?{...x,[k]:v}:x));
 const repeat=()=>{if(!last)return;setMeds((rxByEnc[last.id]||[]).map((r:any)=>({medicine:r.medicine||'',dose:r.dose||'',frequency:r.frequency||'',duration:r.duration||'',instructions:r.instructions||''})));if(!diagnosis)setDiagnosis(last.diagnosis&&last.diagnosis!=='Not recorded'?last.diagnosis:'');};
 const filled=meds.filter(m=>m.medicine.trim());
 const canSave=!!(diagnosis.trim()||symptoms.trim()||filled.length||procedure.trim());
 const save=async(print:boolean)=>{
  setBusy(true);setErr('');
  try{const r:any=await api(`/doctor/visit${who}`,{method:'POST',body:JSON.stringify({patientId:p.id,doctor,symptoms,diagnosis,advice,procedure,sessions:Number(sessions)||1,followUpDate:follow,medicines:filled})});
   const rx:RxData={doctor:r.doctor,doctorInfo:r.doctorInfo,visitDate:r.visitDate,patient:r.patient,symptoms:r.symptoms,diagnosis:r.diagnosis,advice:r.advice,followUpDate:r.followUpDate,treatment:r.treatment,medicines:r.medicines};
   setDone(rx);toast.push('ok','Visit saved');onSaved();reload();
   if(print&&!printRx(rx,org))toast.push('err','Pop-up blocked. Allow pop-ups, then press Print Rx.');
  }catch(e:any){setErr(e.message)}finally{setBusy(false)}
 };
 const reset=()=>{setDone(null);setSymptoms('');setDiagnosis('');setAdvice('');setProcedure('');setSessions('1');setFollow('');setMeds([emptyMed()]);};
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

  {tab==='visit'&&(done?<div className='panel text-center py-10'><CheckCircle2 className='mx-auto text-green-600 mb-2' size={38}/><p className='font-semibold text-lg'>Visit saved</p><p className='text-sm text-muted mt-1'>{done.medicines.length} medicine{done.medicines.length===1?'':'s'}{done.treatment?` · treatment: ${done.treatment.procedure}`:''} added to {p.name}'s record.</p>
    <div className='flex flex-wrap justify-center gap-2 mt-5'><button className='btn-primary' onClick={()=>printRx(done,org)}><Printer size={15}/> Print Rx</button><button className='btn-outline' onClick={reset}>New visit</button><button className='btn-outline' onClick={onBack}>Next patient</button></div></div>
  :<div className='panel space-y-6'>
   <div className='grid md:grid-cols-2 gap-4'>
    <div><label className={lab} htmlFor='sym'>Complaint</label><textarea id='sym' className='field min-h-[76px]' placeholder='What the patient says' value={symptoms} onChange={e=>setSymptoms(e.target.value)}/></div>
    <div><label className={lab} htmlFor='dg'>Diagnosis</label><textarea id='dg' className='field min-h-[76px]' placeholder='Your finding' value={diagnosis} onChange={e=>setDiagnosis(e.target.value)}/></div></div>

   <div>
    <div className='flex items-center justify-between mb-2'><p className={lab+' !mb-0'}>Medicines</p>{last&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={repeat}><Copy size={13}/> Repeat last prescription</button>}</div>
    <div className='space-y-3'>{meds.map((m,i)=><div key={i} className='rounded-xl border border-slate-200 p-3 grid md:grid-cols-[1.4fr_.7fr_1fr_.8fr_auto] gap-2 items-end'>
     <div><label className='text-[11px] text-muted'>Medicine</label><input className='field' list='rx-meds' placeholder='Type or pick' value={m.medicine} onChange={e=>setMed(i,'medicine',e.target.value)}/></div>
     <div><label className='text-[11px] text-muted'>Dose</label><input className='field' placeholder='500 mg' value={m.dose} onChange={e=>setMed(i,'dose',e.target.value)}/></div>
     <div><label className='text-[11px] text-muted'>How often</label><input className='field' list='rx-freq' placeholder='Twice daily' value={m.frequency} onChange={e=>setMed(i,'frequency',e.target.value)}/></div>
     <div><label className='text-[11px] text-muted'>For</label><input className='field' list='rx-dur' placeholder='7 days' value={m.duration} onChange={e=>setMed(i,'duration',e.target.value)}/></div>
     <button className='icon-btn !text-red-500' aria-label='Remove medicine' onClick={()=>setMeds(x=>x.length>1?x.filter((_,j)=>j!==i):[emptyMed()])}><Trash2 size={16}/></button>
     <div className='md:col-span-5'><input className='field' list='rx-how' placeholder='Instruction (optional): after meal…' value={m.instructions} onChange={e=>setMed(i,'instructions',e.target.value)}/></div></div>)}</div>
    <button className='btn-outline mt-3' onClick={()=>setMeds(m=>[...m,emptyMed()])}><Plus size={14}/> Add medicine</button>
    <datalist id='rx-meds'>{lk.medicines.map(x=><option key={x} value={x}/>)}</datalist><datalist id='rx-freq'>{FREQ.map(x=><option key={x} value={x}/>)}</datalist><datalist id='rx-dur'>{DUR.map(x=><option key={x} value={x}/>)}</datalist><datalist id='rx-how'>{HOW.map(x=><option key={x} value={x}/>)}</datalist><datalist id='rx-svc'>{lk.services.map(x=><option key={x} value={x}/>)}</datalist></div>

   <div className='grid md:grid-cols-[1.5fr_.5fr_.8fr] gap-4'>
    <div><label className={lab} htmlFor='pr'>Treatment (optional)</label><input id='pr' className='field' list='rx-svc' placeholder='Procedure or service' value={procedure} onChange={e=>setProcedure(e.target.value)}/></div>
    <div><label className={lab} htmlFor='se'>Sessions</label><input id='se' className='field' type='number' min={1} value={sessions} onChange={e=>setSessions(e.target.value)}/></div>
    <div><label className={lab} htmlFor='fu'>Follow-up date</label><input id='fu' className='field' type='date' value={follow} onChange={e=>setFollow(e.target.value)}/></div></div>
   <div><label className={lab} htmlFor='ad'>Advice for the patient</label><textarea id='ad' className='field min-h-[64px]' placeholder='Diet, care, warning signs…' value={advice} onChange={e=>setAdvice(e.target.value)}/></div>

   {err&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-3'>{err}</p>}
   <div className='flex flex-wrap items-center justify-end gap-2 sticky bottom-0 bg-white/95 backdrop-blur py-3 -mx-1 px-1 border-t border-slate-100'>
    <button className='btn-outline' disabled={busy||!canSave} onClick={()=>save(false)}>Save only</button>
    <button className='btn-primary' disabled={busy||!canSave} onClick={()=>save(true)}><Printer size={15}/> {busy?'Saving…':'Save & print Rx'}</button></div>
  </div>)}

  {tab==='history'&&<div className='space-y-3'>
   {!d?<div className='panel text-sm text-muted'>Loading…</div>:d.encounters.length===0?<div className='panel text-sm text-muted'>No earlier visits recorded.</div>:d.encounters.map((e:any)=>{const rx=rxByEnc[e.id]||[];return <div key={e.id} className='panel'>
    <div className='flex flex-wrap items-center justify-between gap-2'><div><p className='font-semibold'>{fmtDate(e.visitDate)}</p><p className='text-[12px] text-muted'>{e.doctor} · {pretty(e.status)}</p></div>
     {rx.length>0&&<button className='btn-outline' onClick={()=>printRx({doctor:e.doctor,doctorInfo:e.doctor===doctor?d.doctorInfo:'',visitDate:e.visitDate,patient:{name:p.name,code:p.code,age:p.age,gender:p.gender,phone:p.phone},symptoms:e.symptoms,diagnosis:e.diagnosis,advice:e.notes,...planOf(e.id),medicines:rx},org)}><Printer size={14}/> Reprint Rx</button>}</div>
    <dl className='grid sm:grid-cols-2 gap-x-6 gap-y-2 mt-3 text-sm'>{e.symptoms&&e.symptoms!=='Not recorded'&&<div><dt className='text-[11px] text-muted'>Complaint</dt><dd>{e.symptoms}</dd></div>}{e.diagnosis&&e.diagnosis!=='Not recorded'&&<div><dt className='text-[11px] text-muted'>Diagnosis</dt><dd>{e.diagnosis}</dd></div>}{e.treatmentPlan&&<div><dt className='text-[11px] text-muted'>Treatment</dt><dd>{e.treatmentPlan}</dd></div>}{e.notes&&<div><dt className='text-[11px] text-muted'>Advice</dt><dd className='whitespace-pre-wrap'>{e.notes}</dd></div>}</dl>
    {rx.length>0&&<ul className='mt-3 border-t border-slate-100 pt-3 text-sm space-y-1'>{rx.map((r:any)=><li key={r.id}><b>{r.medicine}</b> <span className='text-muted'>{[r.dose,r.frequency,r.duration].filter(Boolean).join(' · ')}</span></li>)}</ul>}</div>;})}
  </div>}
 </div>;
}
