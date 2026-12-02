'use client';
// Calendar → click an appointment: a Pabau-style card beside the booking — who it is, where the visit
// stands, and what to do next (edit, cancel, reschedule, rebook, quick actions, checkout).
import React,{useEffect,useState} from 'react';
import {CalendarClock,CalendarPlus,Check,CircleCheck,ClipboardList,Clock,CreditCard,FileText,Hourglass,IdCard,Mail,Pencil,Phone,Printer,Stethoscope,UserX,X,XCircle,Zap} from 'lucide-react';
import {fmtDate,pretty} from '@/lib/format';
import type {Row,Action,Resource} from '@/lib/meta';
import {useContact} from './DayGrid';

const STEPS:[string,React.ComponentType<{size?:number}>][]=[['Waiting',Clock],['Checked in',CircleCheck],['With doctor',Stethoscope],['Completed',Check]];
const stepOf=(s:string)=>s==='checked_in'?1:s==='in_progress'?2:['completed','follow_up'].includes(s)?3:0;
const initials=(s:string)=>String(s||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const W=400;

export default function AppointmentPopover({row,res,allowed,onAction,onEdit,onCard,onCheckout,onRebook,onRx,onClose,busy}:{row:Row;res:Resource;allowed:(a:Action)=>boolean;onAction:(a:Action)=>void;onEdit:()=>void;onCard:()=>void;onCheckout:()=>void;onRebook?:()=>void;onRx?:()=>void;onClose:()=>void;busy?:boolean}){
 const p=row.payload;const st=row.status;const name=String(p.customer||p.patient||'');
 const [quick,setQuick]=useState(false);const ct=useContact(p);
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[onClose]);
 const act=(k:string)=>{const a=res.actions.find(x=>x.key===k&&x.scope==='row');return a&&(!a.from||a.from.includes(st))&&allowed(a)?a:null;};
 const next=act('confirm')||act('check_in')||act('start_consultation')||act('complete');
 const ended=['cancelled','no_show'].includes(st);const step=stepOf(st);
 const checkout=act('checkout');const cancel=act('cancel');const resched=act('reschedule');const noShow=act('no_show');const print=act('print');
 const Q=({a,icon,label,onClick}:{a?:Action|null;icon:React.ReactNode;label:string;onClick?:()=>void})=>(a===undefined||a)?<button type='button' role='menuitem' disabled={busy} onClick={()=>{setQuick(false);if(onClick)onClick();else if(a)onAction(a);}} className='flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13.5px] text-slate-700 hover:bg-slate-50 disabled:opacity-50'>{icon}{label}</button>:null;
 const btn='inline-flex items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2.5 text-[13.5px] font-medium text-[#3D5A80] transition hover:bg-slate-50 disabled:opacity-50';

 return <div className='fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto bg-slate-900/30 p-3' onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div role='dialog' aria-modal='true' aria-label={`Appointment — ${name}`} className='relative my-auto w-full overflow-visible rounded-md bg-white shadow-[0_18px_50px_rgba(15,42,68,.28)]' style={{maxWidth:W}}>
   <div className='absolute -right-9 top-[40%] hidden flex-col items-center gap-2 rounded-r-2xl bg-[#29B1DF] px-1.5 py-3 shadow-md sm:flex'>
    <button type='button' onClick={onCard} aria-label='Patient card' title='Patient card' className='grid h-7 w-7 place-items-center rounded-md text-white hover:bg-white/20'><ClipboardList size={18}/></button>
    {p.notes?<span title='This appointment has a note' className='grid h-5 w-5 place-items-center rounded-full bg-white/30 text-[11px] font-semibold text-white'>1</span>:null}
   </div>
   <div className='relative rounded-t-md bg-[#29B1DF] px-5 pb-5 pt-5 text-white'>
    <button type='button' aria-label='Close' onClick={onClose} className='absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full text-white/90 hover:bg-white/20'><X size={16}/></button>
    <div className='flex items-center gap-4'>
     <button type='button' onClick={onCard} aria-label={`Open patient card for ${name}`} className='relative grid h-[58px] w-[58px] shrink-0 place-items-center rounded-full bg-[#0F5560] text-[17px] font-semibold text-white ring-4 ring-white/25'>{initials(name)}<span className='absolute -right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-[#7FD3EE] ring-2 ring-[#29B1DF]'><IdCard size={11}/></span></button>
     <div className='min-w-0 flex-1'><button type='button' onClick={onCard} className='block max-w-full truncate text-left text-[17px] font-semibold hover:underline'>{name}</button>
      <p className='mt-1.5 flex items-center gap-2'><Mail size={14} className='shrink-0 text-white/80'/><span className='min-w-0 flex-1 truncate rounded bg-white px-2 py-1 text-[13px] text-slate-700'>{ct.email?<a href={`mailto:${ct.email}`} className='hover:underline'>{ct.email}</a>:<span className='text-slate-400'>No email</span>}</span></p>
      <p className='mt-1.5 flex items-center gap-2'><Phone size={14} className='shrink-0 text-white/80'/>{ct.phone?<a href={`tel:${ct.phone}`} className='min-w-0 flex-1 truncate rounded bg-white px-2 py-1 text-[13px] text-slate-700 hover:bg-slate-50'>{ct.phone}</a>:<span className='min-w-0 flex-1 rounded bg-white px-2 py-1 text-[13px] text-slate-400'>No phone</span>}</p></div>
    </div>
   </div>
   <div className='space-y-3 p-4'>
    {ended?<p className={`rounded-md px-3 py-2 text-[14px] font-medium ${st==='cancelled'?'bg-red-50 text-red-700':'bg-amber-50 text-amber-800'}`}>{pretty(st)}{p.cancelReason?` — ${p.cancelReason}`:''}</p>
    :<div><ol className='flex' aria-label='Visit progress'>{STEPS.map(([s,I],i)=><li key={s} title={s} aria-current={i===step?'step':undefined} className={`flex h-8 flex-1 items-center justify-center ${i===step?'bg-[#A23ED8] text-white':i<step?'bg-[#E9D7F7] text-[#7A2DB0]':'bg-white text-[#7FB5DA]'}`} style={{clipPath:i===0?'polygon(0 0,86% 0,100% 50%,86% 100%,0 100%)':'polygon(0 0,86% 0,100% 50%,86% 100%,0 100%,14% 50%)',marginLeft:i?-6:0}}><I size={15}/></li>)}</ol>
     <div className='mt-1.5 flex items-center justify-between text-[14px]'><span className='font-medium capitalize text-slate-700'>{st==='pending'||st==='confirmed'||st==='rescheduled'?'Waiting':pretty(st)}</span>{noShow?<button type='button' disabled={busy} onClick={()=>onAction(noShow)} className='inline-flex items-center gap-1 text-[13px] text-slate-400 hover:text-amber-700'><Hourglass size={13}/> No Show</button>:<span className='text-[13px] text-slate-300'>No Show</span>}</div></div>}
    <div className='flex items-center justify-between gap-2 rounded-md bg-[#F1F4F7] px-3 py-2.5'><div className='min-w-0'><p className='truncate text-[14px] font-medium text-slate-800'>{p.service||'Consultation'}</p><p className='truncate text-[12px] text-slate-500'>{fmtDate(String(p.dateTime||'').slice(0,10))} · {String(p.dateTime||'').slice(11,16)}{p.duration?` · ${p.duration} min`:''}{p.doctor?` · ${p.doctor}`:''}</p></div><button type='button' aria-label='Edit appointment' onClick={onEdit} className='grid h-8 w-8 shrink-0 place-items-center rounded-md text-slate-500 hover:bg-white'><Pencil size={15}/></button></div>
    {p.notes&&<p className='whitespace-pre-wrap rounded-md border border-amber-100 bg-amber-50/60 px-3 py-2 text-[12.5px] text-slate-700'>{p.notes}</p>}
    <div className='grid grid-cols-2 gap-2'>
     <button type='button' disabled={busy} onClick={onEdit} className={btn}><Pencil size={14}/> Edit Appointment</button>
     {cancel?<button type='button' disabled={busy} onClick={()=>onAction(cancel)} className='inline-flex items-center justify-center gap-2 rounded-md bg-[#D7263D] px-3 py-2.5 text-[13.5px] font-semibold text-white hover:brightness-110 disabled:opacity-50'><XCircle size={15}/> Cancel</button>:null}
     {resched?<button type='button' disabled={busy} onClick={()=>onAction(resched)} className={btn}><CalendarClock size={14}/> Reschedule</button>:null}
     {onRebook?<button type='button' onClick={onRebook} className={btn}><CalendarPlus size={14}/> Rebook</button>:null}
     <div className='relative'>
      <button type='button' aria-haspopup='menu' aria-expanded={quick} onClick={()=>setQuick(v=>!v)} className={`${btn} w-full`}><Zap size={14}/> Quick Actions</button>
      {quick&&<div role='menu' className='absolute left-0 top-full z-10 mt-1 w-56 overflow-hidden rounded-md border border-slate-200 bg-white py-1 shadow-lg'>
       {next&&<Q a={next} icon={<Check size={15}/>} label={next.label}/>}
       <Q icon={<IdCard size={15}/>} label='Patient card' onClick={onCard}/>
       {onRx&&<Q icon={<span className='w-[15px] text-[12px] font-extrabold italic'>Rx</span>} label='Write prescription' onClick={onRx}/>}
       {noShow&&<Q a={noShow} icon={<UserX size={15}/>} label='Mark as no show'/>}
       {print&&<Q a={print} icon={<Printer size={15}/>} label={print.label}/>}
      </div>}
     </div>
     {next?<button type='button' disabled={busy} onClick={()=>onAction(next)} className='inline-flex items-center justify-center gap-2 rounded-md bg-[#A23ED8] px-3 py-2.5 text-[13.5px] font-semibold text-white hover:brightness-110 disabled:opacity-50'><Check size={15}/> {next.label}</button>:null}
    </div>
    <div className='flex gap-2 pt-1'>
     {checkout?<button type='button' disabled={busy} onClick={onCheckout} className='flex flex-1 items-center justify-center gap-2 rounded-md bg-[#1AA7DC] py-3 text-[14.5px] font-semibold text-white hover:brightness-110 disabled:opacity-60'><CreditCard size={16}/> {busy?'Working…':'Checkout'}</button>:<span className='flex-1'/>}
     <button type='button' aria-label='Patient card' title='Patient card' onClick={onCard} className='grid w-12 place-items-center rounded-md bg-[#1AA7DC] text-white hover:brightness-110'><FileText size={18}/></button>
    </div>
    {print&&<div className='flex justify-end'><button type='button' disabled={busy} onClick={()=>onAction(print)} aria-label={print.label} title={print.label} className='grid h-10 w-12 place-items-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-50'><Printer size={16}/></button></div>}
   </div>
  </div>
 </div>;
}
