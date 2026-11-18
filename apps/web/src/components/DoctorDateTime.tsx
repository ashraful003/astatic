'use client';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {CalendarDays,ChevronLeft,ChevronRight,Loader2} from 'lucide-react';
import {api} from '@/lib/api';

// Appointment date + time picker for one doctor. Only the days the doctor can be booked are active; the rest are
// greyed out with the reason (not a working day, leave, holiday, blocked). Data: GET /api/system/doctor-availability,
// which reads the doctor's schedules and appointments from MySQL using the same rules as the booking check.
type Day={available:boolean;reason?:string;windows:[string,string][];booked:{start:string;minutes:number}[]};
type Avail={slotMinutes:number;hoursSet:boolean;days:Record<string,Day>};

const pad=(n:number)=>String(n).padStart(2,'0');
const ymd=(d:Date)=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const mins=(t:string)=>+t.slice(0,2)*60+ +t.slice(3,5);
const hhmm=(m:number)=>`${pad(Math.floor(m/60))}:${pad(m%60)}`;
const ampm=(t:string)=>{const h=+t.slice(0,2);return `${pad(h%12||12)}:${t.slice(3,5)} ${h<12?'AM':'PM'}`;};
const WEEK=['Su','Mo','Tu','We','Th','Fr','Sa'];

export default function DoctorDateTime({id,doctor,value,onChange,disabled,required,duration=30,exclude}:{id?:string;doctor:string;value?:string;onChange:(v:string)=>void;disabled?:boolean;required?:boolean;duration?:number;exclude?:string}){
 const v=String(value||'').slice(0,16);const vDate=v.slice(0,10),vTime=v.slice(11,16);
 const [open,setOpen]=useState(false);
 const [month,setMonth]=useState(()=>{const d=vDate?new Date(vDate+'T00:00'):new Date();return new Date(d.getFullYear(),d.getMonth(),1);});
 const [pick,setPick]=useState(vDate);
 const [data,setData]=useState<Record<string,Avail>>({});const [err,setErr]=useState('');
 const btn=useRef<HTMLButtonElement>(null);const box=useRef<HTMLDivElement>(null);const [pos,setPos]=useState<{top:number;left:number}|null>(null);
 const today=ymd(new Date());const key=`${doctor}|${exclude||''}|${ymd(month)}`;const cur=data[key];

 // the 6-week grid shown for this month
 const grid=useMemo(()=>{const first=new Date(month);first.setDate(1-month.getDay());return Array.from({length:42},(_,i)=>{const d=new Date(first);d.setDate(first.getDate()+i);return d;});},[month]);
 useEffect(()=>{if(!open||!doctor||data[key])return;setErr('');
  api<Avail>(`/system/doctor-availability?doctor=${encodeURIComponent(doctor)}&from=${ymd(grid[0])}&to=${ymd(grid[41])}${exclude?`&exclude=${encodeURIComponent(exclude)}`:''}`)
   .then(r=>setData(x=>({...x,[key]:r}))).catch(e=>setErr(e.message));},[open,doctor,key,grid,exclude,data]);
 // place the panel under the field (or above it when there is no room), on top of everything
 const place=()=>{const r=btn.current?.getBoundingClientRect();const el=box.current;if(!r||!el)return;const h=el.offsetHeight,w=el.offsetWidth,pad=8;
  const top=r.bottom+6+h<=window.innerHeight-pad?r.bottom+6:Math.max(pad,r.top-6-h);setPos({top,left:Math.min(Math.max(pad,r.left),window.innerWidth-w-pad)});};
 React.useLayoutEffect(()=>{if(open)place();},[open,cur,pick]); // eslint-disable-line
 useEffect(()=>{if(!open)return;const out=(e:MouseEvent)=>{if(!btn.current?.contains(e.target as Node)&&!box.current?.contains(e.target as Node))setOpen(false);};
  const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};const re=()=>place();
  document.addEventListener('mousedown',out);document.addEventListener('keydown',esc);window.addEventListener('resize',re);window.addEventListener('scroll',re,true);
  return()=>{document.removeEventListener('mousedown',out);document.removeEventListener('keydown',esc);window.removeEventListener('resize',re);window.removeEventListener('scroll',re,true);};},[open]); // eslint-disable-line

 const mine=Object.entries(data).filter(([k])=>k.startsWith(`${doctor}|${exclude||''}|`)).map(([,a])=>a); // months loaded for this doctor
 const dayOf=(d:string)=>mine.find(a=>a.days[d])?.days[d];
 const slotsFor=(d:string)=>{const info=dayOf(d);const a=mine.find(x=>x.days[d]);if(!info||!info.available||!a)return [];
  const step=a.slotMinutes||30;const now=new Date();const nowM=now.getHours()*60+now.getMinutes();const out:{t:string;why?:string}[]=[];
  for(const [s,e] of info.windows)for(let m=mins(s);m+duration<=mins(e);m+=step){const t=hhmm(m);
   const clash=info.booked.find(b=>m<mins(b.start)+b.minutes&&mins(b.start)<m+duration);
   out.push({t,why:d===today&&m<=nowM?'Time has passed':clash?`Booked at ${ampm(clash.start)}`:undefined});}
  return out;};
 const selInfo=vDate?dayOf(vDate):undefined;
 const chosenDay=pick?dayOf(pick):undefined;const slots=pick?slotsFor(pick):[];

 return <div className='relative'>
  <button ref={btn} id={id} type='button' disabled={disabled} aria-haspopup='dialog' aria-expanded={open} onClick={()=>{if(!open){setPick(vDate);if(vDate)setMonth(new Date(+vDate.slice(0,4),+vDate.slice(5,7)-1,1));}setOpen(o=>!o);}}
   className={`field w-full flex items-center justify-between gap-2 text-left ${v?'':'text-slate-400'}`}>
   <span>{v?`${new Date(vDate+'T00:00').toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short',year:'numeric'})} · ${ampm(vTime)}`:'Choose date and time'}</span><CalendarDays size={16} className='text-slate-500 shrink-0'/></button>
  {/* keeps the browser's "required" check working */}
  <input tabIndex={-1} aria-hidden required={required} value={v} onChange={()=>{}} className='absolute inset-0 opacity-0 pointer-events-none'/>
  {v&&selInfo&&!selInfo.available&&<p className='text-[12px] text-red-600 mt-1'>{doctor} is not available on this day ({selInfo.reason}). Choose another day.</p>}

  {open&&typeof document!=='undefined'&&createPortal(<div ref={box} role='dialog' aria-label={`Choose a day ${doctor} is available`} style={{position:'fixed',top:pos?.top??-9999,left:pos?.left??-9999,visibility:pos?'visible':'hidden',zIndex:1000}}
   className='bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col sm:flex-row max-w-[calc(100vw-16px)]'>
   <div className='p-4 w-[300px]'>
    <div className='flex items-center justify-between mb-2'>
     <button type='button' aria-label='Previous month' className='icon-btn' onClick={()=>setMonth(m=>new Date(m.getFullYear(),m.getMonth()-1,1))}><ChevronLeft size={16}/></button>
     <p className='font-semibold text-sm'>{month.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</p>
     <button type='button' aria-label='Next month' className='icon-btn' onClick={()=>setMonth(m=>new Date(m.getFullYear(),m.getMonth()+1,1))}><ChevronRight size={16}/></button>
    </div>
    <div className='grid grid-cols-7 text-center text-[11px] text-muted mb-1'>{WEEK.map(w=><span key={w}>{w}</span>)}</div>
    <div className='grid grid-cols-7 gap-0.5 relative'>
     {grid.map(d=>{const s=ymd(d);const inMonth=d.getMonth()===month.getMonth();const info=cur?.days[s];const past=s<today;
      const ok=!!info&&info.available&&!past;const why=!cur?'Loading…':past?'Past date':info?.reason||'';const sel=s===pick;
      return <button key={s} type='button' disabled={!ok} title={ok?`${doctor} is available`:why} aria-label={`${d.toDateString()}${ok?', available':`, not available: ${why}`}`} aria-pressed={sel}
       onClick={()=>setPick(s)} className={`h-9 rounded-lg text-[13px] transition ${sel?'bg-teal text-white font-semibold':ok?`hover:bg-cream ${inMonth?'text-ink font-medium':'text-ink/60'}`:'text-slate-300 line-through cursor-not-allowed'} ${s===today&&!sel?'ring-1 ring-gold':''}`}>{d.getDate()}</button>;})}
     {!cur&&!err&&<div className='absolute inset-0 grid place-items-center bg-white/60'><Loader2 size={18} className='animate-spin text-teal'/></div>}
    </div>
    {err&&<p className='text-[12px] text-red-600 mt-2'>{err}</p>}
    <div className='flex items-center gap-3 mt-3 text-[11px] text-muted'><span className='inline-flex items-center gap-1'><i className='w-2.5 h-2.5 rounded-full bg-teal'/> Available</span><span className='inline-flex items-center gap-1'><i className='w-2.5 h-2.5 rounded-full bg-slate-200'/> Not available</span></div>
    {cur&&!cur.hoursSet&&<p className='text-[11px] text-amber-700 mt-2'>No working hours set for {doctor}: every day 10 AM–7 PM is shown.</p>}
   </div>
   <div className='border-t sm:border-t-0 sm:border-l border-slate-100 p-4 w-[300px] sm:w-[220px] flex flex-col'>
    <p className='text-[11px] tracking-[.12em] font-semibold text-gold mb-2'>{pick?new Date(pick+'T00:00').toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'short'}).toUpperCase():'TIME'}</p>
    {!pick?<p className='text-[13px] text-muted'>Pick an available day first.</p>
    :!chosenDay?.available?<p className='text-[13px] text-red-600'>{chosenDay?.reason||'Not available'}</p>
    :slots.length===0?<p className='text-[13px] text-muted'>No free time on this day.</p>
    :<div className='grid grid-cols-2 gap-1.5 overflow-y-auto max-h-[260px] pr-1'>{slots.map(({t,why})=>{const on=pick===vDate&&t===vTime;
      return <button key={t} type='button' disabled={!!why} title={why||''} onClick={()=>{onChange(`${pick}T${t}`);setOpen(false);}}
       className={`rounded-lg border px-2 py-1.5 text-[12.5px] transition ${on?'bg-teal text-white border-teal':why?'border-slate-100 text-slate-300 line-through cursor-not-allowed':'border-slate-200 hover:border-gold'}`}>{ampm(t)}</button>;})}</div>}
    <p className='text-[11px] text-muted mt-auto pt-3'>Days and hours come from {doctor}&apos;s schedule.</p>
   </div>
  </div>,document.body)}
 </div>;
}
