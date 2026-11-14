'use client';
import {useMemo,useState,ReactNode} from 'react';
import {Phone,Mail,Clock,Pencil,CalendarOff,Search,X as XIcon,Stethoscope,CalendarCheck,Users,CheckCircle2} from 'lucide-react';
import {Modal} from '../ui';
import type {Row} from '@/lib/meta';

const DAYS=['Sat','Sun','Mon','Tue','Wed','Thu','Fri'];
const FULL:Record<string,string>={Sat:'Saturday',Sun:'Sunday',Mon:'Monday',Tue:'Tuesday',Wed:'Wednesday',Thu:'Thursday',Fri:'Friday'};
const AP:Record<string,[string,string,string]>={pending:['Pending','#B7791F','#FDF3DC'],confirmed:['Confirmed','#1F6F8B','#E3F1F7'],checked_in:['Checked in','#6B46C1','#EEE8FA'],in_progress:['In progress','#2B6CB0','#E3EEFB'],completed:['Completed','#2F855A','#E4F4EA'],cancelled:['Cancelled','#C53030','#FCE8E8'],rescheduled:['Rescheduled','#66757A','#EEF1F2'],no_show:['No show','#9B2C2C','#F9E3E3']};
const OFF:Record<string,[string,string,string]>={blocked:['Blocked','#B7791F','#FDF3DC'],leave:['On leave','#C53030','#FCE8E8'],holiday:['Holiday','#6B46C1','#EEE8FA']};
const mins=(t:any)=>{const m=/^(\d{1,2}):(\d{2})/.exec(String(t||''));return m?Number(m[1])*60+Number(m[2]):0;};
const pad=(n:number)=>String(n).padStart(2,'0');
const dShort=(d:any)=>d?new Date(String(d).slice(0,10)+'T00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'}):'';
const dLong=(d:any)=>d?new Date(String(d).slice(0,10)+'T00:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'}):'';

// A doctor's whole profile in one place: details, weekly hours, time off and appointments.
export default function DoctorProfile({doc,schedules,appts,canEdit,onClose,onEdit,onHours,onBlock,menu,onOpenAppt,money}:{doc:Row;schedules:Row[];appts:Row[];canEdit:boolean;onClose:()=>void;onEdit?:()=>void;onHours:()=>void;onBlock?:()=>void;menu:ReactNode;onOpenAppt:(customer:string)=>void;money:(n:number)=>string}){
 const p=doc.payload;const name=String(p.name||'');
 const now=new Date();const today=`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
 const [tab,setTab]=useState<'overview'|'schedule'|'appointments'>('overview');
 const [offWhen,setOffWhen]=useState<'upcoming'|'past'|'all'>('upcoming');
 const [apWhen,setApWhen]=useState<'upcoming'|'today'|'past'|'all'>('upcoming');const [apStat,setApStat]=useState('');const [q,setQ]=useState('');

 const hours=useMemo(()=>schedules.filter(s=>s.payload.doctor===name&&s.payload.type==='available'&&s.payload.day&&s.status!=='archived'),[schedules,name]);
 const offs=useMemo(()=>schedules.filter(s=>s.payload.doctor===name&&s.payload.type!=='available'&&s.status!=='archived').sort((a,b)=>String(a.payload.dateFrom||'').localeCompare(String(b.payload.dateFrom||''))),[schedules,name]);
 const mine=useMemo(()=>appts.filter(a=>a.payload.doctor===name&&a.status!=='archived'),[appts,name]);
 const day=(a:Row)=>String(a.payload.dateTime||'').slice(0,10);
 const live=mine.filter(a=>!['cancelled','no_show'].includes(a.status));
 const stats=[[CalendarCheck,'Today',live.filter(a=>day(a)===today).length,'#1F6F8B'],[Clock,'Upcoming',live.filter(a=>day(a)>today&&['pending','confirmed','rescheduled'].includes(a.status)).length,'#B7791F'],[CheckCircle2,'Completed',mine.filter(a=>a.status==='completed').length,'#2F855A'],[Users,'Patients',new Set(live.map(a=>a.payload.customer||a.payload.patient)).size,'#17343B']] as const;

 const week=hours.reduce((s,h)=>s+Math.max(0,mins(h.payload.endTime)-mins(h.payload.startTime))/60,0);
 const slot=hours.find(h=>Number(h.payload.slotMinutes)>0)?.payload.slotMinutes||p.consultationMinutes;
 const workingToday=hours.some(h=>h.payload.day===['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][now.getDay()]);
 const awayNow=offs.find(o=>String(o.payload.dateFrom||'')<=today&&String(o.payload.dateTo||o.payload.dateFrom||'')>=today);
 const offShown=offs.filter(o=>{const end=String(o.payload.dateTo||o.payload.dateFrom||'');return offWhen==='all'||(offWhen==='upcoming'?end>=today:end<today);});
 const apRows=mine.filter(a=>(apWhen==='all'||(apWhen==='today'?day(a)===today:apWhen==='upcoming'?day(a)>=today:day(a)<today))&&(!apStat||a.status===apStat)&&(!q||JSON.stringify(a.payload).toLowerCase().includes(q.toLowerCase())))
  .sort((a,b)=>apWhen==='past'||apWhen==='all'?String(b.payload.dateTime).localeCompare(String(a.payload.dateTime)):String(a.payload.dateTime).localeCompare(String(b.payload.dateTime)));
 const svcs:string[]=Array.isArray(p.services)?p.services.map(String):[];
 const facts:[string,any][]=[['Qualifications',p.qualifications],['License no.',p.licenseNo],['Experience',Number(p.experienceYears)>0?`${p.experienceYears} years`:''],['Consultation fee',Number(p.consultationFee)>0?money(Number(p.consultationFee)):''],['Gender',p.gender],['Languages',p.languages],['Branch',p.branch],['Joined',p.joinDate?dLong(p.joinDate):'']];
 const pill=(on:boolean)=>`px-3.5 py-1 rounded-full text-[12.5px] transition ${on?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`;

 return <Modal drawer title={name} eyebrow={[p.designation,p.specialty].filter(Boolean).join(' · ')||'Doctor'} onClose={onClose}>
  <div className='p-5 space-y-5'>
   <section className='rounded-3xl bg-gradient-to-br from-teal to-teal/80 text-white p-5 relative overflow-hidden'>
    <div className='absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/5'/>
    <div className='relative flex items-center gap-4'>
     <span className='w-16 h-16 rounded-2xl bg-white/15 grid place-items-center text-2xl font-semibold shrink-0'>{name.replace(/^Dr\.?\s*/i,'')[0]||'D'}</span>
     <div className='min-w-0 flex-1'><p className='text-lg font-semibold leading-tight truncate'>{name}</p>
      <div className='flex flex-wrap items-center gap-1.5 mt-2'>
       <span className='text-[11.5px] rounded-full px-2.5 py-0.5 bg-white/15 capitalize'>{String(doc.status).replace('_',' ')}</span>
       {awayNow?<span className='text-[11.5px] rounded-full px-2.5 py-0.5 bg-amber-300/25'>away today</span>:workingToday?<span className='text-[11.5px] rounded-full px-2.5 py-0.5 bg-green-300/25'>working today</span>:null}
       {hours.length===0&&<span className='text-[11.5px] rounded-full px-2.5 py-0.5 bg-amber-300/25'>no hours set</span>}</div></div></div>
    <div className='relative flex flex-wrap gap-2 mt-4'>
     {p.phone&&<a href={`tel:${p.phone}`} className='inline-flex items-center gap-1.5 text-[12.5px] rounded-full bg-white/15 hover:bg-white/25 px-3 py-1.5'><Phone size={13}/> {p.phone}</a>}
     {p.email&&<a href={`mailto:${p.email}`} className='inline-flex items-center gap-1.5 text-[12.5px] rounded-full bg-white/15 hover:bg-white/25 px-3 py-1.5 max-w-full truncate'><Mail size={13}/> {p.email}</a>}</div>
   </section>

   <div className='grid grid-cols-4 gap-2'>{stats.map(([I,l,v,c])=><div key={l} className='rounded-2xl border border-slate-100 bg-white px-2 py-3 text-center'><I size={15} className='mx-auto mb-1' style={{color:c}}/><p className='text-lg font-semibold leading-tight'>{v}</p><p className='text-[11px] text-muted'>{l}</p></div>)}</div>

   <div className='flex flex-wrap items-center gap-2'>
    {canEdit&&<button className='btn-primary !rounded-full !py-1.5 !px-3.5 text-[13px]' onClick={onHours}><Clock size={13}/> {hours.length?'Change hours':'Set hours'}</button>}
    {canEdit&&onBlock&&<button className='btn-outline !rounded-full !py-1.5 !px-3.5 text-[13px]' onClick={onBlock}><CalendarOff size={13}/> Add leave</button>}
    {canEdit&&onEdit&&<button className='btn-outline !rounded-full !py-1.5 !px-3.5 text-[13px]' onClick={onEdit}><Pencil size={13}/> Edit profile</button>}
    <span className='ml-auto'>{menu}</span></div>

   <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='tablist'>{([['overview','Overview'],['schedule','Schedule'],['appointments',`Appointments ${mine.length}`]] as const).map(([k,l])=><button key={k} role='tab' aria-selected={tab===k} onClick={()=>setTab(k)} className={pill(tab===k)}>{l}</button>)}</div>

   {tab==='overview'&&<div className='space-y-5'>
    <dl className='grid grid-cols-2 gap-x-5 gap-y-3.5'>{facts.filter(f=>f[1]).map(([l,v])=><div key={l} className={l==='Qualifications'?'col-span-2':''}><dt className='text-[12px] text-muted'>{l}</dt><dd className='text-sm mt-0.5'>{String(v)}</dd></div>)}</dl>
    {facts.every(f=>!f[1])&&<p className='text-sm text-muted'>No details added yet. Use “Edit profile” to add qualifications, license and fee.</p>}
    {svcs.length>0&&<div><p className='text-[12px] text-muted mb-2'>Services</p><div className='flex flex-wrap gap-1.5'>{svcs.map(x=><span key={x} className='text-[12.5px] rounded-full px-3 py-1 bg-cream text-teal'>{x}</span>)}</div></div>}
    {p.bio&&<div><p className='text-[12px] text-muted mb-1'>About</p><p className='text-sm text-slate-700 whitespace-pre-wrap leading-relaxed'>{String(p.bio)}</p></div>}
   </div>}

   {tab==='schedule'&&<div className='space-y-5'>
    <section className='rounded-2xl border border-slate-100 bg-slate-50/60 p-4'>
     <div className='flex items-center justify-between gap-2 mb-3'><div><p className='font-semibold text-sm'>Working days and time</p><p className='text-[12px] text-muted'>{hours.length?`${Math.round(week*10)/10} hours per week${slot?` · ${slot} min visits`:''}`:'Not set yet. Patients cannot book this doctor.'}</p></div></div>
     <ul className='space-y-1.5'>{DAYS.map(d=>{const x=hours.find(h=>h.payload.day===d);return <li key={d} className={`flex items-center justify-between rounded-xl px-3.5 py-2 text-sm ${x?'bg-green-50':'bg-white border border-dashed border-slate-200'}`}><span className={x?'font-medium text-green-900':'text-muted'}>{FULL[d]}</span><span className={`tabular-nums ${x?'text-green-800':'text-slate-400'}`}>{x?`${String(x.payload.startTime).slice(0,5)} – ${String(x.payload.endTime).slice(0,5)}`:'Day off'}</span></li>;})}</ul></section>
    <section>
     <div className='flex flex-wrap items-center justify-between gap-2 mb-3'><p className='font-semibold text-sm'>Leave and blocked time</p>
      <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Time off'>{([['upcoming','Upcoming'],['past','Past'],['all','All']] as const).map(([k,l])=><button key={k} onClick={()=>setOffWhen(k)} aria-pressed={offWhen===k} className={pill(offWhen===k)}>{l}</button>)}</div></div>
     {offShown.length===0?<p className='text-sm text-muted rounded-2xl border border-dashed border-slate-200 py-6 text-center'>Nothing {offWhen==='past'?'in the past':offWhen==='upcoming'?'coming up':'recorded'}.</p>
     :<ul className='space-y-2'>{offShown.map(o=>{const c=OFF[String(o.payload.type)]||OFF.blocked;return <li key={o.id} className='flex items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3'><span className='text-[12px] font-medium rounded-full px-2.5 py-0.5 shrink-0' style={{background:c[2],color:c[1]}}>{c[0]}</span><div className='min-w-0 flex-1'><p className='text-sm font-medium'>{dShort(o.payload.dateFrom)}{o.payload.dateTo&&o.payload.dateTo!==o.payload.dateFrom?` – ${dShort(o.payload.dateTo)}`:''}</p>{o.payload.reason&&<p className='text-[12.5px] text-muted truncate'>{o.payload.reason}</p>}</div></li>;})}</ul>}
    </section></div>}

   {tab==='appointments'&&<div className='space-y-4'>
    <div className='flex flex-wrap items-center gap-2'>
     <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='When'>{([['upcoming','Upcoming'],['today','Today'],['past','Past'],['all','All']] as const).map(([k,l])=><button key={k} onClick={()=>setApWhen(k)} aria-pressed={apWhen===k} className={pill(apWhen===k)}>{l}</button>)}</div>
     <select aria-label='Appointment status' className='rounded-full bg-white border border-slate-200 px-3 py-1.5 text-[12.5px] outline-none focus:border-teal' value={apStat} onChange={e=>setApStat(e.target.value)}><option value=''>Any status</option>{Object.keys(AP).map(k=><option key={k} value={k}>{AP[k][0]}</option>)}</select>
     <div className='relative flex-1 min-w-[140px]'><Search size={14} className='absolute left-3 top-2.5 text-muted'/><input aria-label='Search appointments' className='w-full rounded-full bg-white border border-slate-200 pl-8 pr-3 py-1.5 text-[12.5px] outline-none focus:border-teal' placeholder='Search patient or service…' value={q} onChange={e=>setQ(e.target.value)}/></div>
     {(q||apStat||apWhen!=='upcoming')&&<button className='text-[12.5px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setApStat('');setApWhen('upcoming');}}><XIcon size={12}/> Clear</button>}</div>
    {apRows.length===0?<p className='text-sm text-muted rounded-2xl border border-dashed border-slate-200 py-8 text-center'>No appointments match.</p>
    :<ul className='space-y-2'>{apRows.slice(0,60).map(a=>{const st=AP[a.status]||[a.status,'#66757A','#EEF1F2'];return <li key={a.id}><button onClick={()=>onOpenAppt(String(a.payload.customer||''))} className='w-full text-left flex items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3 hover:bg-slate-50 transition'>
     <div className='w-[70px] shrink-0'><p className='text-sm font-semibold tabular-nums'>{String(a.payload.dateTime||'').slice(11,16)||'—'}</p><p className='text-[11.5px] text-muted'>{dShort(a.payload.dateTime)}</p></div>
     <div className='min-w-0 flex-1'><p className='text-sm font-medium truncate'>{a.payload.customer}</p><p className='text-[12.5px] text-muted truncate'>{a.payload.service}</p></div>
     <span className='text-[11.5px] font-medium rounded-full px-2.5 py-0.5 whitespace-nowrap' style={{background:st[2],color:st[1]}}>{st[0]}</span></button></li>;})}</ul>}
    {apRows.length>60&&<p className='text-[12px] text-muted text-center'>Showing the first 60 of {apRows.length}. Narrow the filters to see others.</p>}
   </div>}
  </div></Modal>;
}
