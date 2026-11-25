'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {Search,Printer,AlertTriangle,Stethoscope,Clock,History as HistoryIcon,ChevronLeft,RefreshCw,PartyPopper,Users,DoorOpen,CheckCircle2,CalendarClock,CalendarDays,ArrowRight} from 'lucide-react';
import Shell from '@/components/Shell';
import {api} from '@/lib/api';
import {useAuth} from '@/components/AuthProvider';
import {useToast} from '@/components/ui';
import {useOrg} from '@/lib/org';
import {useLive} from '@/lib/live';
import {fmtDate,pretty} from '@/lib/format';
import RxPreview from '@/components/RxPreview';
import {LineChart} from '@/components/reports/charts';
import RxForm from '@/components/RxForm';

type P={id:string;name:string;code:string;age:number|null;gender:string;phone:string;allergies:string;alerts:string;assignedDoctor:string;today:{time:string;service:string;status:string}|null;visits:number;lastVisit:string};
type Q={id:string;time:string;minutes:number;patient:string;patientId:string|null;status:string;service:string;notes:string;allergies:string;age:number|null;gender:string};
type Sum={doctor:string;date:string;queue:Q[];seen:{id:string;patient:string;patientId:string|null;at:string;diagnosis:string}[];followUps:{id:string;patient:string;patientId:string|null;procedure:string;date:string;overdue:boolean}[];recent:{id:string;patient:string;patientId:string|null;date:string;diagnosis:string}[];
 counts:{today:number;waiting:number;seen:number;left:number;followUps:number;patients:number};week:{visits:number;patients:number;prescriptions:number};daily:{date:string;visits:number}[]};
type Tab='today'|'waiting'|'seen'|'follow'|'all';
const STATUS:Record<string,[string,string]>={pending:['Booked','bg-slate-100 text-slate-600'],confirmed:['Confirmed','bg-teal/10 text-teal'],rescheduled:['Booked','bg-slate-100 text-slate-600'],checked_in:['In waiting room','bg-amber-100 text-amber-800'],in_progress:['With you','bg-violet-100 text-violet-800'],completed:['Done','bg-green-100 text-green-800'],follow_up:['Done · follow-up','bg-sky-100 text-sky-800'],no_show:['No-show','bg-red-100 text-red-700']};
const greet=()=>{const h=new Date().getHours();return h<12?'Good morning':h<17?'Good afternoon':'Good evening';};

export default function DoctorPortal(){
 const {user}=useAuth();const toast=useToast();const org=useOrg(!!user);
 const isDoc=user?.role==='doctor';const [docName,setDocName]=useState('');const [doctors,setDoctors]=useState<string[]>([]);
 const who=isDoc?'':docName?`?doctor=${encodeURIComponent(docName)}`:'';
 const [list,setList]=useState<P[]|null>(null);const [sum,setSum]=useState<Sum|null>(null);const [q,setQ]=useState('');const [tab,setTab]=useState<Tab>('today');const [sel,setSel]=useState<string>('');
 const [err,setErr]=useState('');const [tabSet,setTabSet]=useState(false);
 const load=useCallback(()=>{if(!isDoc&&!docName)return;
  api<{patients:P[]}>(`/doctor/patients${who}`).then(r=>{setList(r.patients);setErr('');}).catch(e=>setErr(e.message));
  api<Sum>(`/doctor/summary${who}`).then(setSum).catch(e=>setErr(e.message));},[isDoc,docName,who]);
 useEffect(()=>{load();},[load]);useLive(()=>{if(!sel)load();},30000);
 useEffect(()=>{if(user&&!isDoc)api<{doctors:string[]}>('/doctor/doctors').then(r=>{setDoctors(r.doctors);setDocName(d=>d||r.doctors[0]||'');}).catch(()=>{});},[user,isDoc]);
 // nobody booked today: open the full patient list straight away
 useEffect(()=>{if(sum&&!tabSet){setTabSet(true);if(!sum.counts.today)setTab('all');}},[sum,tabSet]);
 const first=(isDoc?String(user?.name||''):docName).replace(/^(dr\.?|md\.?)\s+/i,'').split(' ')[0];
 const open=(id:string|null)=>{if(id)setSel(id);};
 const cur=(list||[]).find(p=>p.id===sel);
 const c=sum?.counts;
 const allShown=useMemo(()=>(list||[]).filter(p=>!q||`${p.name} ${p.code} ${p.phone}`.toLowerCase().includes(q.toLowerCase())),[list,q]);
 const queue=(sum?.queue||[]).filter(x=>tab!=='waiting'||['checked_in','in_progress'].includes(x.status));
 const done=c?c.seen:0;const total=c?c.seen+c.left:0;const pct=total?Math.round(done/total*100):0;

 const tile=(k:Tab,l:string,v:number|undefined,color:string,I:any)=><button key={k} onClick={()=>setTab(k)} aria-pressed={tab===k} className={`text-left rounded-xl border px-3 py-2 flex items-center gap-2.5 transition ${tab===k?'border-teal bg-teal/5':'border-slate-200 bg-white hover:border-slate-300'}`}><span className='w-7 h-7 rounded-lg grid place-items-center shrink-0' style={{background:`${color}1a`,color}}><I size={14}/></span><span className='min-w-0'><span className='block text-lg font-semibold leading-none tabular-nums'>{v??'–'}</span><span className='block text-[11.5px] text-muted mt-0.5 truncate'>{l}</span></span></button>;
 const Empty=({t}:{t:string})=><div className='bg-white rounded-2xl border border-slate-100 py-8 text-center text-sm text-muted'>{t}</div>;
 const Allergy=({t}:{t:string})=>t?<span title={`Allergy: ${t}`} className='inline-flex items-center gap-1 text-[11px] rounded-full bg-red-50 text-red-700 px-2 py-0.5 ml-1.5 align-middle'><AlertTriangle size={11}/> {t.length>16?'Allergy':t}</span>:null;

 return <Shell title={isDoc?'Dashboard':'Doctor portal'}>
  {!isDoc&&<div className='panel mb-4 flex flex-wrap items-center gap-3'><span className='text-sm text-muted'>Viewing the portal of</span><select className='field !w-auto' value={docName} onChange={e=>{setDocName(e.target.value);setSel('');setList(null);setSum(null);setTabSet(false);}}>{doctors.map(d=><option key={d}>{d}</option>)}</select></div>}
  {err&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-3 mb-4'>{err}</p>}

  {sel?(cur?<Visit key={cur.id} p={cur} doctor={isDoc?String(user?.name||''):docName} who={who} org={org} onBack={()=>{setSel('');load();}} onSaved={()=>load()} toast={toast}/>:<div className='panel text-sm text-muted'>Loading patient…</div>)
  :<>
  <div className='flex items-center justify-between gap-3 mb-3'>
   <div className='inline-flex rounded-full bg-slate-100 p-1' role='tablist'><span role='tab' aria-selected className='px-4 py-1 rounded-full text-[13px] bg-white shadow-sm font-semibold'>Today</span><Link href={`/doctor/report`} className='px-4 py-1 rounded-full text-[13px] text-muted'>My report</Link></div>
   <button className='btn-outline !py-1.5' onClick={load} aria-label='Refresh'><RefreshCw size={14}/> <span className='hidden sm:inline'>Refresh</span></button></div>

  {!sum?<div className='grid gap-3'><div className='h-20 rounded-2xl bg-slate-100 animate-pulse'/><div className='h-48 rounded-2xl bg-slate-100 animate-pulse'/></div>:<>
  {(()=>{const allDone=c!.today>0&&c!.left===0;const dim=allDone?'text-green-700':'text-white/70';
   return <section className={`rounded-2xl px-5 py-3.5 mb-3 ${allDone?'bg-green-50 border border-green-100':'bg-teal text-white'}`}>
   <div className='flex flex-wrap items-center justify-between gap-x-6 gap-y-2'>
    <div className='min-w-0'><p className={`text-[12px] ${dim}`}>{new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})} · {greet()}{first?`, Dr. ${first}`:''}</p>
     {c!.today===0?<p className='text-lg font-semibold leading-tight mt-0.5'>No appointment booked today <span className='text-sm font-normal text-white/70'>· open “All patients” to see someone</span></p>
      :allDone?<p className='text-lg font-semibold text-green-800 inline-flex items-center gap-2 mt-0.5'><PartyPopper size={18}/> All {c!.seen} patient{c!.seen===1?'':'s'} seen. Well done!</p>
      :<p className='mt-0.5'><span className='text-3xl font-semibold leading-none align-middle'>{c!.left}</span><span className='text-sm text-white/70 ml-2'>patient{c!.left===1?'':'s'} left · {c!.waiting} in the room · {c!.seen} seen · {c!.followUps} follow-up{c!.followUps===1?'':'s'} due</span></p>}</div>
    {c!.today>0&&<div className='min-w-[200px] flex-1 max-w-sm'><div className={`flex justify-between text-[12px] mb-1 ${dim}`}><span>Today's progress</span><span>{done} of {total} seen</span></div>
     <div className={`h-2 rounded-full ${allDone?'bg-green-100':'bg-white/20'}`}><div className={`h-2 rounded-full transition-all ${allDone?'bg-green-600':'bg-gold'}`} style={{width:`${pct}%`}}/></div></div>}</div></section>;})()}

  <div className='grid xl:grid-cols-3 gap-4'>
   <div className='xl:col-span-2 space-y-3'>
    <div className='grid grid-cols-2 lg:grid-cols-5 gap-2'>{[tile('today',"Today's queue",c!.today,'#17343B',CalendarDays),tile('waiting','In the room',c!.waiting,'#B7791F',DoorOpen),tile('seen','Seen today',c!.seen,'#2F855A',CheckCircle2),tile('follow','Follow-ups due',c!.followUps,'#C53030',CalendarClock),tile('all','All patients',c!.patients,'#1F6F8B',Users)]}</div>

    {tab==='all'&&<div className='relative'><Search size={14} className='absolute left-3 top-3 text-muted'/><input className='field !pl-9' aria-label='Search patients' placeholder='Search name, code or phone…' value={q} onChange={e=>setQ(e.target.value)}/></div>}

    {(tab==='today'||tab==='waiting')&&(queue.length===0?<Empty t={tab==='waiting'?'Nobody is in the waiting room right now.':'No appointment booked for today.'}/>
     :<ul className='space-y-2'>{queue.map(x=>{const st=STATUS[x.status]||[x.status,'bg-slate-100 text-slate-600'];const over=x.status==='completed'||x.status==='follow_up';
      return <li key={x.id} className={`bg-white rounded-2xl border px-4 py-3 flex flex-wrap items-center gap-3 ${x.status==='checked_in'?'border-amber-300':x.status==='in_progress'?'border-violet-300':'border-slate-100'} ${over?'opacity-70':''}`}>
       <div className='w-12 shrink-0 text-center'><p className='text-base font-semibold leading-none tabular-nums'>{x.time}</p><p className='text-[10.5px] text-muted mt-1'>{x.minutes} min</p></div>
       <button type='button' disabled={!x.patientId} onClick={()=>open(x.patientId)} className='min-w-[150px] flex-1 text-left'>
        <b className='block truncate'>{x.patient}<Allergy t={x.allergies}/></b>
        <span className='block text-[12.5px] text-muted truncate'>{[x.service,x.age!=null?`${x.age} yrs`:'',x.gender].filter(Boolean).join(' · ')}</span>
        {x.notes&&<span className='block text-[12px] text-slate-500 truncate'>“{x.notes}”</span>}</button>
       <span className={`text-[11.5px] font-semibold rounded-full px-2.5 py-1 ${st[1]}`}>{st[0]}</span>
       {x.patientId?<button className='btn-primary !py-1.5' onClick={()=>open(x.patientId)}>{over?'Open':x.status==='in_progress'?'Continue':'Start visit'} <ArrowRight size={14}/></button>
        :<span className='text-[12px] text-amber-700 bg-amber-50 rounded-lg px-2.5 py-1.5'>Not a patient yet. Ask reception to register.</span>}</li>;})}</ul>)}

    {tab==='seen'&&(sum.seen.length===0?<Empty t='No patient seen yet today.'/>
     :<ul className='space-y-2'>{sum.seen.map(x=><li key={x.id} className='bg-white rounded-2xl border border-slate-100 px-4 py-3 flex items-center gap-3'>
      <span className='w-10 h-10 rounded-full bg-green-100 text-green-700 grid place-items-center'><CheckCircle2 size={18}/></span>
      <div className='min-w-0 flex-1'><b className='block truncate'>{x.patient}</b><span className='block text-[12.5px] text-muted truncate'>{x.at}{x.diagnosis?` · ${x.diagnosis}`:''}</span></div>
      {x.patientId&&<button className='btn-outline !py-1.5' onClick={()=>open(x.patientId)}>Open</button>}</li>)}</ul>)}

    {tab==='follow'&&(sum.followUps.length===0?<Empty t='No follow-up due in the next 14 days.'/>
     :<ul className='space-y-2'>{sum.followUps.map(x=><li key={x.id} className='bg-white rounded-2xl border border-slate-100 px-4 py-3 flex flex-wrap items-center gap-3'>
      <div className='w-20 shrink-0'><p className={`text-sm font-semibold ${x.overdue?'text-red-600':''}`}>{fmtDate(x.date)}</p><p className={`text-[11px] ${x.overdue?'text-red-600':'text-muted'}`}>{x.overdue?'Overdue':'Due'}</p></div>
      <div className='min-w-0 flex-1'><b className='block truncate'>{x.patient}</b><span className='block text-[12.5px] text-muted truncate'>{x.procedure}</span></div>
      {x.patientId&&<button className='btn-primary !py-1.5' onClick={()=>open(x.patientId)}>Start visit <ArrowRight size={14}/></button>}</li>)}</ul>)}

    {tab==='all'&&(list===null?<Empty t='Loading…'/>:allShown.length===0?<Empty t='No patient found.'/>
     :<ul className='space-y-2'>{allShown.map(p=><li key={p.id}><button onClick={()=>setSel(p.id)} className='w-full text-left bg-white rounded-2xl border border-slate-100 px-4 py-3 flex items-center gap-3 hover:border-gold transition'>
      <span className='w-9 h-9 rounded-full bg-teal text-white grid place-items-center font-semibold shrink-0'>{p.name[0]}</span>
      <span className='min-w-0 flex-1'><b className='block truncate'>{p.name}<Allergy t={p.allergies}/></b><span className='block text-[12.5px] text-muted truncate'>{[p.code,p.age!=null?`${p.age} yrs`:'',p.gender,p.phone].filter(Boolean).join(' · ')}</span></span>
      <span className='text-[12px] text-muted shrink-0 text-right'>{p.visits} visit{p.visits===1?'':'s'}{p.lastVisit?<><br/>last {fmtDate(p.lastVisit)}</>:null}</span></button></li>)}</ul>)}
   </div>

   <div className='space-y-3'>
    <section className='bg-white rounded-2xl border border-slate-100 p-4'>
     <div className='flex items-center justify-between gap-2 mb-2'><h3 className='font-semibold text-sm'>My last 7 days</h3><p className='text-[12px] text-muted'><b className='text-ink'>{sum.week.visits}</b> visits · <b className='text-ink'>{sum.week.patients}</b> patients · <b className='text-ink'>{sum.week.prescriptions}</b> Rx</p></div>
     <LineChart whole h={150} x='day' series={[{key:'Visits',label:'Patients seen per day (14 days)'}]} rows={sum.daily.map(d=>({day:new Date(d.date+'T00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'}),Visits:d.visits}))}/></section>
    <section className='bg-white rounded-2xl border border-slate-100 p-4'>
     <h3 className='font-semibold text-sm mb-1'>Recently seen</h3>
     {sum.recent.length===0?<p className='text-sm text-muted'>No earlier visit yet.</p>:<ul className='divide-y divide-slate-100'>{sum.recent.slice(0,4).map(r=><li key={r.id}><button disabled={!r.patientId} onClick={()=>open(r.patientId)} className='w-full text-left py-2 flex items-center justify-between gap-3 hover:text-teal'><span className='min-w-0'><b className='block text-sm truncate'>{r.patient}</b><span className='block text-[12px] text-muted truncate'>{r.diagnosis||'Visit'}</span></span><span className='text-[11.5px] text-muted shrink-0'>{fmtDate(r.date)}</span></button></li>)}</ul>}</section>
   </div>
  </div></>}</>}
 </Shell>;
}

function Visit({p,doctor,who,org,onBack,onSaved,toast}:{p:P;doctor:string;who:string;org:Record<string,string>;onBack:()=>void;onSaved:()=>void;toast:any}){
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
    <button className='icon-btn' aria-label='Back to my day' onClick={onBack}><ChevronLeft size={18}/></button>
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
