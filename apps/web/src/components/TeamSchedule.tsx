'use client';
// Team → Schedule (Pabau-style rota): staff down the side, days across the top, each shift a card.
// Shifts are the clinic's schedules (working hours, leave, blocked time) stored in MySQL.
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {CircleDot,Info,CalendarDays,ChevronDown,ChevronLeft,ChevronRight,ChevronsLeft,ChevronsRight,Clock,HelpCircle,LayoutGrid,List,MapPin,MoreVertical,Plus,Repeat,Search,Users,Wrench,X} from 'lucide-react';
import {api} from '@/lib/api';
import {useOrg} from '@/lib/org';
import {pretty} from '@/lib/format';
import {useToast} from './ui';

type Staff={id:string;name:string;role:string;designation:string;branch:string};
type Shift={id:string;doctor:string;type:string;day?:string|null;startTime?:string;endTime?:string;slotMinutes?:number;branch?:string|null;dateFrom?:string|null;dateTo?:string|null;reason?:string};
type Data={staff:Staff[];shifts:Shift[];branches:string[];canCreate:boolean;canEdit:boolean;canArchive:boolean};
type Form={id?:string;doctor:string;type:string;date:string;startTime:string;endTime:string;branch:string;repeat:boolean;until:string;reason:string};

const DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const iso=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const addD=(d:Date,n:number)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x;};
const parse=(s:string)=>new Date(s+'T00:00');
const weekStart=(d:Date)=>addD(d,-((d.getDay()+1)%7));// weeks run Saturday → Friday
const mins=(t?:string)=>{if(!t)return 0;const [h,m]=t.split(':').map(Number);return t==='23:59'?1440:h*60+(m||0);};
const t12=(t?:string)=>{if(!t)return '';const [h,m]=t.split(':').map(Number);return `${String(h%12||12).padStart(2,'0')}:${String(m||0).padStart(2,'0')} ${h<12?'AM':'PM'}`;};
const ini=(s:string)=>String(s||'?').replace(/^dr\.?\s+/i,'').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const same=(a:any,b:any)=>String(a||'').trim().toLowerCase()===String(b||'').trim().toLowerCase();
// does this schedule row apply on this date?
const on=(s:Shift,date:string)=>{const wd=DAYS[parse(date).getDay()];
 if(s.day){if(s.day!==wd)return false;return (!s.dateFrom||date>=s.dateFrom)&&(!s.dateTo||date<=s.dateTo);}
 if(s.dateFrom)return date>=s.dateFrom&&date<=(s.dateTo||s.dateFrom);
 return true;};
const fmtRange=(a:Date,b:Date)=>a.getMonth()===b.getMonth()?`${a.getDate()} — ${b.getDate()} ${b.toLocaleDateString('en-GB',{month:'short',year:'numeric'})}`:`${a.toLocaleDateString('en-GB',{day:'numeric',month:'short'})} — ${b.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}`;
const LOOK:Record<string,[string,string]>={available:['border-[#8DBDEB] bg-white','text-slate-900'],leave:['border-amber-300 bg-amber-50','text-amber-900'],holiday:['border-purple-300 bg-purple-50','text-purple-900'],blocked:['border-slate-300 bg-slate-50','text-slate-700']};

export default function TeamSchedule(){
 const toast=useToast();const org=useOrg();
 const [d,setD]=useState<Data|null>(null);const [err,setErr]=useState('');
 const [mode,setMode]=useState<'week'|'month'>('week');const [cursor,setCursor]=useState(()=>new Date());
 const [q,setQ]=useState('');const [loc,setLoc]=useState('');const [who,setWho]=useState<'everyone'|'doctors'|'staff'|'working'|'off'>('everyone');
 const [form,setForm]=useState<Form|null>(null);const [busy,setBusy]=useState(false);const [menu,setMenu]=useState('');const [help,setHelp]=useState(false);const [confirmDel,setConfirmDel]=useState(false);
 const searchRef=useRef<HTMLInputElement>(null);
 // press / anywhere to search staff, like Pabau
 useEffect(()=>{const k=(e:KeyboardEvent)=>{const t=e.target as HTMLElement;if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(t.tagName)&&!t.isContentEditable){e.preventDefault();searchRef.current?.focus();}};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[]);
 const load=useCallback(async()=>{try{setD(await api<Data>('/modules/team/schedule'));setErr('');}catch(e:any){setErr(e.message);}},[]);
 useEffect(()=>{load();},[load]);
 useEffect(()=>{if(!menu)return;const c=()=>setMenu('');window.addEventListener('click',c);return()=>window.removeEventListener('click',c);},[menu]);
 const days=useMemo(()=>{if(mode==='week'){const s=weekStart(cursor);return Array.from({length:7},(_,i)=>addD(s,i));}
  const first=new Date(cursor.getFullYear(),cursor.getMonth(),1);const n=new Date(cursor.getFullYear(),cursor.getMonth()+1,0).getDate();return Array.from({length:n},(_,i)=>addD(first,i));},[mode,cursor]);
 const today=iso(new Date());const orgName=org.org_name||'Clinic';
 const shiftsOf=useCallback((name:string,date:string)=>(d?.shifts||[]).filter(s=>same(s.doctor,name)&&on(s,date)&&(!loc||!s.branch||same(s.branch,loc))).sort((a,b)=>mins(a.startTime)-mins(b.startTime)),[d,loc]);
 const rows=useMemo(()=>(d?.staff||[]).filter(s=>{if(q.trim()&&!`${s.name} ${s.designation} ${s.role}`.toLowerCase().includes(q.trim().toLowerCase()))return false;if(loc&&s.branch&&!same(s.branch,loc))return false;
  const working=days.some(x=>shiftsOf(s.name,iso(x)).some(y=>y.type==='available'));
  return who==='everyone'||(who==='doctors'?s.role==='doctor':who==='staff'?s.role!=='doctor':who==='working'?working:!working);}),[d,q,loc,who,days,shiftsOf]);
 const stats=(name:string)=>{let m=0,c=0;for(const x of days)for(const s of shiftsOf(name,iso(x)))if(s.type==='available'){c++;m+=Math.max(0,mins(s.endTime)-mins(s.startTime));}return {h:Math.round(m/60),c};};
 const step=(n:number)=>setCursor(c=>mode==='week'?addD(c,7*n):new Date(c.getFullYear(),c.getMonth()+n,1));
 const big=(n:number)=>setCursor(c=>mode==='week'?new Date(c.getFullYear(),c.getMonth()+n,c.getDate()):new Date(c.getFullYear()+n,c.getMonth(),1));
 const label=mode==='week'?fmtRange(days[0],days[6]):cursor.toLocaleDateString('en-GB',{month:'long',year:'numeric'});

 const blank=(name:string,date:string):Form=>({doctor:name,type:'available',date,startTime:'10:00',endTime:'18:00',branch:loc||d?.staff.find(s=>s.name===name)?.branch||'',repeat:false,until:'',reason:''});
 const openShift=(s:Shift,date:string)=>setForm({id:s.id,doctor:s.doctor,type:s.type||'available',date:s.day?date:(s.dateFrom||date),startTime:s.startTime||'10:00',endTime:s.endTime||'18:00',branch:s.branch||'',repeat:!!s.day,until:s.day?(s.dateTo||''):(s.dateTo&&s.dateTo!==s.dateFrom?s.dateTo:''),reason:s.reason||''});
 const save=async()=>{if(!form)return;if(form.type!=='leave'&&form.type!=='holiday'&&mins(form.endTime)<=mins(form.startTime)){toast.push('err','The end time must be after the start time.');return;}
  const wd=DAYS[parse(form.date).getDay()];
  const body:any={doctor:form.doctor,type:form.type,startTime:form.type==='leave'||form.type==='holiday'?'00:00':form.startTime,endTime:form.type==='leave'||form.type==='holiday'?'23:59':form.endTime,branch:form.branch||'',reason:form.reason||'',slotMinutes:30,
   day:form.repeat?wd:'',dateFrom:form.repeat?form.date:form.date,dateTo:form.repeat?(form.until||''):(form.until&&form.until>form.date?form.until:form.date)};
  setBusy(true);try{if(form.id)await api(`/modules/schedules/${form.id}`,{method:'PATCH',body:JSON.stringify(body)});else await api('/modules/schedules',{method:'POST',body:JSON.stringify(body)});
   setForm(null);toast.push('ok',form.id?'Shift updated':`Shift added for ${form.doctor}`);await load();}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const remove=async()=>{if(!form?.id)return;setBusy(true);try{await api(`/modules/schedules/${form.id}/actions/archive`,{method:'POST',body:'{}'});setConfirmDel(false);setForm(null);toast.push('ok','Shift removed');await load();}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};

 const card=(s:Shift,date:string)=>{const [box,txt]=LOOK[s.type]||LOOK.available;const st=d?.staff.find(x=>same(x.name,s.doctor));
  return <button key={s.id} type='button' onClick={()=>d?.canEdit&&openShift(s,date)} disabled={!d?.canEdit} title={d?.canEdit?'Edit shift':undefined} className={`w-full rounded-lg border-[1.5px] px-2.5 py-2 text-left transition hover:shadow-md ${box} ${d?.canEdit?'cursor-pointer':'cursor-default'}`}>
   <p className={`flex items-center justify-between gap-1 text-[13px] font-semibold ${txt}`}><span className='truncate'>{s.type==='available'?(s.branch||orgName):s.type==='leave'?'On leave':s.type==='holiday'?'Holiday':'Blocked'}</span>{s.day&&<Repeat size={13} className='shrink-0 opacity-70' aria-label='Repeats weekly'/>}</p>
   <p className='truncate text-[12px] text-slate-600'>{s.type==='available'?(st?.designation?pretty(st.designation).replace(/\b\w/g,c=>c.toUpperCase()):pretty(st?.role||'Shift')):(s.reason||'Not available')}</p>
   {s.type!=='leave'&&s.type!=='holiday'&&<p className={`mt-0.5 text-[13px] font-medium leading-snug ${txt}`}>{t12(s.startTime)} - {t12(s.endTime==='23:59'?'23:59':s.endTime)}</p>}</button>;};

 const W=mode==='week'?'minmax(150px,1fr)':'minmax(74px,1fr)';
 return <div>
  <div className='mb-3 flex flex-wrap items-center gap-3'>
   <h2 className='flex items-center gap-2 text-[24px] font-semibold text-slate-900'>Schedule <span className='text-[14px] font-medium text-slate-500'>{rows.length}</span></h2>
   <div className='flex items-center rounded-xl border border-slate-200 bg-white px-1 py-0.5'>
    <button type='button' aria-label={mode==='week'?'Back one month':'Back one year'} onClick={()=>big(-1)} className='grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100'><ChevronsLeft size={17}/></button>
    <button type='button' aria-label={mode==='week'?'Previous week':'Previous month'} onClick={()=>step(-1)} className='grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100'><ChevronLeft size={17}/></button>
    <label className='relative mx-1 inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-[15px] font-medium text-slate-800 hover:bg-slate-50'>{label}<ChevronDown size={15} className='text-slate-500'/><input type='date' data-native aria-label='Go to date' value={iso(cursor)} onChange={e=>{if(e.target.value)setCursor(parse(e.target.value));}} className='absolute inset-0 cursor-pointer opacity-0'/></label>
    <button type='button' aria-label={mode==='week'?'Next week':'Next month'} onClick={()=>step(1)} className='grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100'><ChevronRight size={17}/></button>
    <button type='button' aria-label={mode==='week'?'Forward one month':'Forward one year'} onClick={()=>big(1)} className='grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100'><ChevronsRight size={17}/></button></div>
   <button type='button' onClick={()=>setCursor(new Date())} className='inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[14.5px] font-medium text-slate-800 hover:bg-slate-50'><CalendarDays size={16}/> Today</button>
   <div className='inline-flex rounded-xl border border-slate-200 bg-white p-1' role='tablist' aria-label='View'>{([['week','Week',List],['month','Month',LayoutGrid]] as const).map(([k,l,I])=><button key={k} type='button' role='tab' aria-selected={mode===k} onClick={()=>setMode(k)} className={`inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-[14.5px] font-medium ${mode===k?'bg-[#EEF3F8] text-slate-900':'text-slate-600 hover:bg-slate-50'}`}><I size={15}/>{l}</button>)}</div>
   <div className='ml-auto flex items-center gap-3'>
    <label className='relative block w-[230px]'><Search size={15} className='pointer-events-none absolute left-3.5 top-3.5 text-slate-400'/><input ref={searchRef} aria-label='Search staff' placeholder='Search staff' value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){setQ('');e.currentTarget.blur();}}} className='h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-9 text-[14px] outline-none focus:border-[#1976D2]'/><kbd className='pointer-events-none absolute right-2.5 top-2.5 rounded-md border border-slate-200 bg-slate-50 px-1.5 text-[12px] text-slate-500'>/</kbd></label>
    <div className='relative'><button type='button' aria-label='About the schedule' aria-expanded={help} onClick={()=>setHelp(v=>!v)} className='grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'><Info size={17}/></button>
     {help&&<div className='absolute right-0 top-full z-30 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-4 text-[13px] text-slate-600 shadow-xl'><p className='mb-1 font-semibold text-slate-800'>How the schedule works</p><p>Each card is a working shift. <Repeat size={12} className='inline'/> means it repeats every week. Amber cards are leave, grey cards are blocked time. Appointments can only be booked inside a doctor’s shifts. Click a card to change it, or + Add to create one. Press / to search staff.</p><button type='button' onClick={()=>setHelp(false)} className='mt-2 text-[#1976D2] hover:underline'>Got it</button></div>}</div></div>
  </div>
  <div className='mb-4 flex flex-wrap items-center gap-2.5'>
   <label className='relative inline-flex items-center'><MapPin size={15} className='pointer-events-none absolute left-3.5 text-slate-700'/><select data-native aria-label='Location' value={loc} onChange={e=>setLoc(e.target.value)} className='h-11 w-[250px] appearance-none truncate rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-[14px] font-medium text-slate-800'><option value=''>{orgName}</option>{(d?.branches||[]).map(b=><option key={b} value={b}>{b}</option>)}</select><ChevronDown size={15} className='pointer-events-none absolute right-3 text-slate-600'/></label>
   <label className='relative inline-flex items-center'><span className='pointer-events-none absolute left-2 grid h-7 w-7 place-items-center rounded-full bg-[#1F2A33] text-white'><Users size={14}/></span><select data-native aria-label='Who to show' value={who} onChange={e=>setWho(e.target.value as any)} className='h-11 appearance-none rounded-xl border border-slate-200 bg-white pl-11 pr-9 text-[14px] font-medium text-slate-800'><option value='everyone'>Everyone</option><option value='doctors'>Doctors</option><option value='staff'>Other staff</option><option value='working'>Working this {mode}</option><option value='off'>No shifts this {mode}</option></select><ChevronDown size={15} className='pointer-events-none absolute right-3 text-slate-600'/></label>
   <button type='button' aria-label='How the schedule works' onClick={()=>setHelp(v=>!v)} className='grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'><HelpCircle size={17}/></button>
   <Link href='/module/appointments/doctor-schedule' aria-label='Manage schedules list' title='Manage schedules list' className='grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'><Wrench size={16}/></Link>
  </div>
  {err&&<p role='alert' className='mb-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-700'>{err}</p>}
  {!d?(!err&&<div className='h-96 animate-pulse rounded-2xl bg-white'/>)
  :<div className='overflow-auto rounded-2xl border border-slate-200 bg-white' style={{maxHeight:'calc(72vh / var(--z))'}}>
   <div className='grid' style={{gridTemplateColumns:`230px repeat(${days.length},${W})`,minWidth:230+days.length*(mode==='week'?150:74)}}>
    <div className='sticky left-0 top-0 z-20 flex items-end border-b border-r border-slate-200 bg-white px-4 py-3 text-[14px] font-semibold text-slate-800'>{mode==='week'?fmtRange(days[0],days[6]):label}</div>
    {days.map(x=>{const k=iso(x);return <div key={k} className={`sticky top-0 z-10 border-b border-l border-slate-100 bg-white px-3 py-2.5 ${k===today?'bg-[#F3F9FD]':''}`}><p className='text-[13px] font-medium text-slate-700'>{x.toLocaleDateString('en-GB',{weekday:'short'})}</p><p className={`${mode==='week'?'text-[17px]':'text-[14px]'} font-semibold ${k===today?'text-[#1976D2]':'text-slate-900'}`}>{mode==='week'?x.toLocaleDateString('en-GB',{day:'numeric',month:'short'}):x.getDate()}</p></div>;})}
    {rows.map(s=>{const st=stats(s.name);return <React.Fragment key={s.id}>
     <div className='sticky left-0 z-10 flex items-center gap-3 border-b border-r border-slate-100 bg-white px-4 py-3'>
      <span className='grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#C9CFE0] text-[13px] font-semibold text-white'>{ini(s.name)}</span>
      <div className='min-w-0 flex-1'><p className='truncate text-[14px] font-semibold text-slate-900'>{s.name}</p>{st.c?<p className='mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[12.5px] text-slate-500'><span className='inline-flex items-center gap-1'><Clock size={12}/>{st.h}h</span><span className='inline-flex items-center gap-1'><CircleDot size={12}/>{st.c} Shift{st.c===1?'':'s'}</span></p>:<p className='text-[12px] text-slate-500'>No Shifts</p>}</div>
      <div className='relative'><button type='button' aria-label={`Options for ${s.name}`} aria-haspopup='menu' aria-expanded={menu===s.id} onClick={e=>{e.stopPropagation();setMenu(m=>m===s.id?'':s.id);}} className='grid h-8 w-8 place-items-center rounded-full text-slate-500 hover:bg-slate-100'><MoreVertical size={16}/></button>
       {menu===s.id&&<div role='menu' onClick={e=>e.stopPropagation()} className='absolute left-0 top-full z-30 mt-1 w-56 rounded-xl border border-slate-200 bg-white py-1 shadow-xl'>
        {d.canCreate&&<button type='button' role='menuitem' onClick={()=>{setMenu('');setForm(blank(s.name,iso(days.find(x=>iso(x)>=today)||days[0])));}} className='flex w-full items-center gap-2 px-3 py-2 text-left text-[14px] hover:bg-slate-50'><Plus size={14}/> Add shift</button>}
        {d.canCreate&&<button type='button' role='menuitem' onClick={()=>{setMenu('');setForm({...blank(s.name,iso(days.find(x=>iso(x)>=today)||days[0])),type:'leave'});}} className='flex w-full items-center gap-2 px-3 py-2 text-left text-[14px] hover:bg-slate-50'><CalendarDays size={14}/> Add leave</button>}
        {s.role==='doctor'&&<Link role='menuitem' href={`/module/appointments/calendar`} className='flex w-full items-center gap-2 px-3 py-2 text-left text-[14px] hover:bg-slate-50'><CalendarDays size={14}/> Open calendar</Link>}
        <p className='border-t border-slate-100 px-3 pt-2 text-[12px] text-slate-500'>{pretty(s.designation||s.role)}{s.branch?` · ${s.branch}`:''}</p></div>}</div>
     </div>
     {days.map(x=>{const k=iso(x);const list=shiftsOf(s.name,k);return <div key={k} className={`min-w-0 border-b border-l border-slate-100 p-2 ${k===today?'bg-[#F8FBFE]':''}`}>
      {mode==='week'?<div className='space-y-1.5'>{list.map(y=>card(y,k))}
        {d.canCreate&&<button type='button' onClick={()=>setForm(blank(s.name,k))} className={`flex w-full items-center justify-center gap-1 rounded-lg text-[12.5px] font-medium text-slate-500 hover:bg-slate-50 hover:text-[#1976D2] ${list.length?'py-1':'h-[70px] rounded-xl border border-slate-200'}`}><Plus size={13}/>{list.length?'Add another':'Add'}</button>}</div>
      :<button type='button' disabled={!d.canCreate&&!list.length} onClick={()=>list[0]&&d.canEdit?openShift(list[0],k):d.canCreate&&setForm(blank(s.name,k))} aria-label={`${s.name}, ${x.toDateString()}: ${list.length?list.map(y=>y.type==='available'?`${t12(y.startTime)} to ${t12(y.endTime)}`:pretty(y.type)).join(', '):'no shift'}`} className='flex h-12 w-full flex-col items-stretch justify-center gap-0.5 rounded-md hover:bg-slate-50'>
        {list.slice(0,2).map(y=><span key={y.id} className={`block truncate rounded px-1 text-[10.5px] font-medium ${y.type==='available'?'bg-[#EEF6FD] text-[#0F3B66]':y.type==='leave'?'bg-amber-50 text-amber-900':'bg-slate-100 text-slate-700'}`}>{y.type==='available'?`${y.startTime}–${y.endTime}`:pretty(y.type)}</span>)}
        {list.length>2&&<span className='text-[10px] text-slate-500'>+{list.length-2}</span>}</button>}
     </div>;})}
    </React.Fragment>;})}
   </div>
   {!rows.length&&<p className='px-6 py-10 text-center text-[14px] text-slate-500'>No staff match these filters.</p>}
  </div>}

  {form&&<div className='fixed inset-0 z-[60] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setForm(null);}}>
   <form onSubmit={e=>{e.preventDefault();save();}} role='dialog' aria-modal='true' aria-labelledby='sh-t' className='w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl'>
    <div className='flex items-start justify-between'><div><h3 id='sh-t' className='text-[17px] font-semibold'>{form.id?'Edit shift':form.type==='leave'?'Add leave':'Add shift'}</h3><p className='text-[13px] text-slate-500'>{form.doctor}</p></div><button type='button' aria-label='Close' onClick={()=>setForm(null)} className='grid h-8 w-8 place-items-center rounded-full hover:bg-slate-100'><X size={16}/></button></div>
    <div className='mt-4 grid grid-cols-2 gap-3'>
     <div className='col-span-2'><label className='label' htmlFor='sh-type'>Type</label><select id='sh-type' className='field' value={form.type} onChange={e=>setForm({...form,type:e.target.value})}><option value='available'>Working shift</option><option value='leave'>Leave</option><option value='holiday'>Holiday</option><option value='blocked'>Blocked time</option></select></div>
     <div className='col-span-2'><label className='label' htmlFor='sh-date'>{form.repeat?'Starts on':'Date'}</label><input id='sh-date' type='date' required className='field' value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></div>
     {form.type!=='leave'&&form.type!=='holiday'&&<><div><label className='label' htmlFor='sh-s'>Start</label><input id='sh-s' type='time' required className='field' value={form.startTime} onChange={e=>setForm({...form,startTime:e.target.value})}/></div>
      <div><label className='label' htmlFor='sh-e'>End</label><input id='sh-e' type='time' required className='field' value={form.endTime} onChange={e=>setForm({...form,endTime:e.target.value})}/></div></>}
     <div className='col-span-2'><label className='label' htmlFor='sh-b'>Location</label><select id='sh-b' className='field' value={form.branch} onChange={e=>setForm({...form,branch:e.target.value})}><option value=''>{orgName}</option>{[...new Set([...(d?.branches||[]),...(form.branch?[form.branch]:[])])].map(b=><option key={b}>{b}</option>)}</select></div>
     <label className='col-span-2 flex cursor-pointer items-center gap-2.5 text-[14px]'><input type='checkbox' className='h-4 w-4 accent-[#1976D2]' checked={form.repeat} onChange={e=>setForm({...form,repeat:e.target.checked})}/><Repeat size={15} className='text-slate-500'/> Repeat every {DAYS[parse(form.date||today).getDay()]}</label>
     <div className='col-span-2'><label className='label' htmlFor='sh-u'>{form.repeat?'Repeat until (optional)':'Until (optional, for several days)'}</label><input id='sh-u' type='date' min={form.date} className='field' value={form.until} onChange={e=>setForm({...form,until:e.target.value})}/></div>
     <div className='col-span-2'><label className='label' htmlFor='sh-r'>Note (optional)</label><input id='sh-r' className='field' maxLength={120} placeholder={form.type==='leave'?'e.g. Annual leave':'e.g. Covering evening clinic'} value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}/></div>
    </div>
    {form.id&&form.repeat&&<p className='mt-3 rounded-lg bg-[#EEF5FD] px-3 py-2 text-[12.5px] text-[#1E4E85]'>This shift repeats weekly. Changes apply to every week it covers.</p>}
    <div className='mt-5 flex items-center justify-between gap-2'>
     {form.id&&d?.canArchive?<button type='button' disabled={busy} onClick={()=>setConfirmDel(true)} className='rounded-xl px-3 py-2 text-[14px] font-medium text-red-600 hover:bg-red-50'>Remove</button>:<span/>}
     <div className='flex gap-2'><button type='button' onClick={()=>setForm(null)} className='btn-outline'>Cancel</button><button type='submit' disabled={busy} className='rounded-xl bg-[#1976D2] px-5 py-2 text-[14px] font-semibold text-white hover:brightness-110 disabled:opacity-50'>{busy?'Saving…':'Save'}</button></div></div>
   </form></div>}
  {confirmDel&&form&&<div className='fixed inset-0 z-[61] grid place-items-center bg-slate-900/40 p-4'><div role='alertdialog' aria-modal='true' aria-labelledby='del-t' className='w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl'>
   <h3 id='del-t' className='text-[17px] font-semibold'>Remove this shift?</h3><p className='mt-2 text-[14px] text-slate-600'>{form.repeat?'It repeats weekly, so it is removed from every week.':'It is removed from the schedule.'} The record is archived and its history is kept.</p>
   <div className='mt-5 flex justify-end gap-2'><button type='button' autoFocus onClick={()=>setConfirmDel(false)} className='btn-outline'>No</button><button type='button' disabled={busy} onClick={remove} className='rounded-xl bg-red-600 px-4 py-2 text-[14px] font-semibold text-white hover:brightness-110 disabled:opacity-50'>{busy?'Removing…':'Yes, remove'}</button></div></div></div>}
 </div>;
}
