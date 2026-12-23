'use client';
// A month calendar that drops down from a date button. Pressing a day picks it straight away; with `max` set, later days
// cannot be picked (a report has no figures for tomorrow). Today and Yesterday are one press away. Arrow keys move between
// days (Page Up / Page Down by month), Enter picks, Escape or a press outside closes it.
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';

const iso=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const at=(s:string)=>new Date(s+'T00:00');
const plus=(s:string,days:number)=>{const d=at(s);d.setDate(d.getDate()+days);return iso(d);};
const plusMonths=(s:string,k:number)=>{const d=at(s);const day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+k);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));return iso(d);};
const first=(s:string)=>{const d=at(s);return new Date(d.getFullYear(),d.getMonth(),1);};

export default function DayPicker({value,max,onPick,onClose}:{value:string;max?:string;onPick:(day:string)=>void;onClose:()=>void}){
 const [m,setM]=useState(()=>first(value));const [focus,setFocus]=useState(value);
 const ref=useRef<HTMLDivElement>(null);const moved=useRef(false);
 // it drops down under the date button, lined up with its right edge; on a phone, where that would run past the edge of
 // the screen, it slides sideways just enough to stay 12px inside it
 useLayoutEffect(()=>{const el=ref.current;if(!el)return;const fit=()=>{el.style.translate='';const r=el.getBoundingClientRect();const W=document.documentElement.clientWidth;
  const z=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--z'))||1;const d=r.left<12?12-r.left:r.right>W-12?Math.max(12-r.left,W-12-r.right):0;if(d)el.style.translate=`${d/z}px 0`;};
  fit();window.addEventListener('resize',fit);return()=>window.removeEventListener('resize',fit);},[]);
 const today=iso(new Date());const yesterday=plus(today,-1);
 const late=(d:string)=>!!max&&d>max;
 // the button that opened it sits next to it, in the same wrapper: a press there is left to that button (it closes it)
 useEffect(()=>{const h=(e:MouseEvent)=>{const t=e.target as Node;if(ref.current?.contains(t)||ref.current?.parentElement?.contains(t))return;onClose();};
  document.addEventListener('mousedown',h);return()=>document.removeEventListener('mousedown',h);},[onClose]);
 // keyboard focus goes to the chosen day on opening, then follows the arrow keys (not the month buttons)
 const toDay=(d:string)=>ref.current?.querySelector<HTMLButtonElement>(`[data-day="${d}"]`)?.focus();
 useEffect(()=>{toDay(value);},[]);// eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{if(moved.current)toDay(focus);},[focus,m]);
 const close=()=>{(ref.current?.parentElement?.querySelector('button[aria-haspopup]') as HTMLButtonElement|null)?.focus();onClose();};
 const go=(d:string)=>{if(late(d))return;moved.current=true;setFocus(d);if(first(d).getTime()!==m.getTime())setM(first(d));};
 const key=(e:React.KeyboardEvent)=>{
  const k:Record<string,()=>void>={ArrowLeft:()=>go(plus(focus,-1)),ArrowRight:()=>go(plus(focus,1)),ArrowUp:()=>go(plus(focus,-7)),ArrowDown:()=>go(plus(focus,7)),
   PageUp:()=>go(plusMonths(focus,-1)),PageDown:()=>go(plusMonths(focus,1)),Home:()=>go(plus(focus,-((at(focus).getDay()+6)%7))),End:()=>go(plus(focus,6-((at(focus).getDay()+6)%7))),Escape:close};
  if(k[e.key]){e.preventDefault();e.stopPropagation();k[e.key]();}};
 const pick=(d:string)=>{if(!late(d))onPick(d);};
 // weeks start on Monday, as in the other calendars here; six rows so the box does not jump in height
 const off=(m.getDay()+6)%7;const start=new Date(m.getFullYear(),m.getMonth(),1-off);
 const days=Array.from({length:42},(_,i)=>iso(new Date(start.getFullYear(),start.getMonth(),start.getDate()+i)));
 const month=(k:number)=>{const n=new Date(m.getFullYear(),m.getMonth()+k,1);setM(n);};
 // the day Tab lands on: the highlighted one when it is on show, else the first day of the month shown
 const tabDay=days.includes(focus)?focus:iso(m);
 const nextOff=!!max&&iso(new Date(m.getFullYear(),m.getMonth()+1,1))>max;
 const title=m.toLocaleDateString('en-GB',{month:'long',year:'numeric'});
 return <div ref={ref} role='dialog' aria-label='Choose a day' onKeyDown={key} className='absolute right-0 top-full z-40 mt-2 w-[300px] max-w-[calc(100vw-24px)] rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_12px_32px_rgba(15,23,42,.18)]'>
  <div className='mb-1 flex items-center justify-between px-1'>
   <button type='button' aria-label='Previous month' onClick={()=>month(-1)} className='grid h-8 w-8 place-items-center rounded-lg text-slate-600 hover:bg-slate-100'><ChevronLeft size={18}/></button>
   <b aria-live='polite' className='text-[15px] font-semibold text-slate-800'>{title}</b>
   <button type='button' aria-label='Next month' disabled={nextOff} onClick={()=>month(1)} className='grid h-8 w-8 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30'><ChevronRight size={18}/></button></div>
  <div role='grid' aria-label={title}>
   <div role='row' className='grid grid-cols-7 text-center text-[12.5px] text-slate-500'>{['Mo','Tu','We','Th','Fr','Sa','Su'].map(x=><span role='columnheader' key={x} className='py-1.5'>{x}</span>)}</div>
   {Array.from({length:6},(_,w)=><div role='row' key={w} className='grid grid-cols-7 text-center'>{days.slice(w*7,w*7+7).map(d=>{const inMonth=at(d).getMonth()===m.getMonth();const on=d===value;const off2=late(d);
    return <button key={d} type='button' role='gridcell' data-day={d} tabIndex={d===tabDay?0:-1} disabled={off2} aria-selected={on} aria-label={at(d).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})+(d===today?', today':'')}
     onClick={()=>pick(d)} className={`mx-auto my-0.5 grid h-9 w-9 place-items-center rounded-full text-[14px] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-[#1976D2]/50 disabled:cursor-default ${on?'bg-[#1976D2] font-semibold text-white':off2?'text-slate-300':d===today?'border border-[#1976D2] font-semibold text-[#1565C0] hover:bg-[#E3F2FD]':inMonth?'text-slate-900 hover:bg-[#E3F2FD]':'text-slate-400 hover:bg-slate-50'}`}>{at(d).getDate()}</button>;})}</div>)}</div>
  <div className='mt-2 flex items-center gap-2 border-t border-slate-100 pt-2.5'>
   <button type='button' disabled={late(today)} onClick={()=>pick(today)} className='rounded-full px-3 py-1.5 text-[13.5px] font-medium text-[#1976D2] hover:bg-[#E3F2FD] disabled:opacity-40'>Today</button>
   <button type='button' disabled={late(yesterday)} onClick={()=>pick(yesterday)} className='rounded-full px-3 py-1.5 text-[13.5px] font-medium text-[#1976D2] hover:bg-[#E3F2FD] disabled:opacity-40'>Yesterday</button>
   <button type='button' onClick={close} className='ml-auto rounded-full px-3 py-1.5 text-[13.5px] font-medium text-slate-600 hover:bg-slate-100'>Close</button></div>
 </div>;
}
