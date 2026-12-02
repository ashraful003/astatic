'use client';
// Home: today's schedule, appointments by status, top spenders this month and recent patients
// (the Pabau-style "what's happening now" row at the top of the dashboard).
import React,{useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {CalendarDays,Mail,Phone,Star,UserPlus} from 'lucide-react';
import {api} from '@/lib/api';
import {money,pretty,tone} from '@/lib/format';
import {useMeta,Row} from '@/lib/meta';

const iso=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const t12=(s:string)=>{const h=Number(s.slice(0,2)),m=s.slice(3,5);return `${String(h%12||12).padStart(2,'0')}:${m} ${h<12?'AM':'PM'}`;};
const ini=(s:string)=>String(s||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
// categorical colours for the status ring (fixed order, never cycled)
const RING:[string,string,string[]][]=[['Waiting','#2a78d6',['pending','confirmed','rescheduled']],['Checked in','#eb6834',['checked_in','in_progress']],['Complete','#1baf7a',['completed','follow_up']],['No show','#b8860b',['no_show']],['Cancelled','#c0392b',['cancelled']]];

export default function HomeToday(){
 const meta=useMeta();const canAp=meta.can('appointments','view');const canInv=meta.can('invoices','view');const canPt=meta.can('patients','view');
 const [ap,setAp]=useState<Row[]|null>(null);const [inv,setInv]=useState<Row[]|null>(null);const [pts,setPts]=useState<Row[]|null>(null);
 const today=iso(new Date());
 useEffect(()=>{if(canAp)api<any>(`/modules/appointments?dateField=dateTime&from=${today}&to=${today}&limit=300`).then(r=>setAp(r.data||[])).catch(()=>setAp([]));
  if(canInv)api<any>('/modules/invoices?limit=1000').then(r=>setInv(r.data||[])).catch(()=>setInv([]));
  if(canPt)api<any>('/modules/patients?limit=6').then(r=>setPts(r.data||[])).catch(()=>setPts([]));},[canAp,canInv,canPt,today]);
 const sched=useMemo(()=>(ap||[]).filter(a=>String(a.payload.dateTime).slice(0,10)===today).sort((a,b)=>String(a.payload.dateTime).localeCompare(String(b.payload.dateTime))),[ap,today]);
 const ring=RING.map(([l,c,ss])=>({l,c,n:sched.filter(a=>ss.includes(a.status)).length}));const total=ring.reduce((s,x)=>s+x.n,0);
 const since=iso(new Date(Date.now()-30*864e5));
 const spenders=useMemo(()=>{const m=new Map<string,{name:string;paid:number;last:string}>();for(const i of inv||[]){if(['draft','cancelled'].includes(i.status))continue;const d=String(i.payload.issueDate||i.created_at).slice(0,10);if(d<since)continue;const k=String(i.payload.customer||'');if(!k)continue;const e=m.get(k)||{name:k,paid:0,last:''};e.paid+=Number(i.payload.paid)||0;if(d>e.last)e.last=d;m.set(k,e);}
  return [...m.values()].filter(x=>x.paid>0).sort((a,b)=>b.paid-a.paid).slice(0,4);},[inv,since]);
 if(!canAp&&!canInv&&!canPt)return null;
 let a=0;const R=54,C=2*Math.PI*R;
 return <div className='mb-5 grid gap-4 xl:grid-cols-[1.25fr_1fr]'>
  {canAp&&<section className='rounded-2xl border border-slate-100 bg-white p-5' aria-label="Today's schedule">
   <div className='mb-3 flex flex-wrap items-center justify-between gap-2'><h3 className='inline-flex items-center gap-2 font-semibold'><CalendarDays size={17}/> Today&apos;s schedule <span className='rounded-full bg-slate-100 px-2 text-[12px] font-medium text-slate-600'>{sched.length}</span></h3>
    <div className='flex items-center gap-2'><Link href='/module/appointments/calendar' className='text-[13px] text-[#1976D2] hover:underline'>Open calendar →</Link></div></div>
   {ap===null?<div className='h-48 animate-pulse rounded-xl bg-slate-50'/>:!sched.length?<p className='rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-muted'>No appointments today.</p>
   :<div className='grid gap-4 md:grid-cols-[1fr_190px]'>
     <ol className='max-h-[300px] space-y-1 overflow-y-auto pr-1'>{sched.map(s=>{const t=tone(s.status);const p=s.payload;return <li key={s.id} className='flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-slate-50'>
      <span className='w-[70px] shrink-0 text-[12.5px] font-medium tabular-nums text-slate-700'>{t12(String(p.dateTime).slice(11,16))}</span>
      <span className={`h-9 w-1 shrink-0 rounded-full ${t==='good'?'bg-[#1baf7a]':t==='bad'?'bg-[#c0392b]':t==='warn'?'bg-[#eb6834]':'bg-[#2a78d6]'}`}/>
      <span className='min-w-0 flex-1'><span className='block truncate text-[14px] font-medium'>{p.customer||p.patient}</span><span className='block truncate text-[12px] text-muted'>{p.service||'Consultation'}{p.doctor?` · with ${p.doctor}`:''}</span></span>
      <span className='shrink-0 text-[12px] capitalize text-slate-600'>{pretty(s.status)}</span></li>;})}</ol>
     <div className='flex flex-col items-center'>
      <svg viewBox='0 0 140 140' className='h-[140px] w-[140px] -rotate-90' role='img' aria-label={`Appointments by status: ${ring.map(x=>`${x.l} ${x.n}`).join(', ')}`}>
       <circle cx='70' cy='70' r={R} fill='none' stroke='#EEF1F2' strokeWidth='14'/>
       {ring.filter(x=>x.n).map(x=>{const len=x.n/total*C;const seg=<circle key={x.l} cx='70' cy='70' r={R} fill='none' stroke={x.c} strokeWidth='14' strokeDasharray={`${Math.max(0,len-2)} ${C}`} strokeDashoffset={-a}><title>{`${x.l}: ${x.n}`}</title></circle>;a+=len;return seg;})}</svg>
      <p className='-mt-[88px] mb-[54px] text-center'><span className='block text-[24px] font-semibold leading-none'>{total}</span><span className='text-[11px] text-muted'>today</span></p>
      <ul className='w-full space-y-1 text-[12.5px]'>{ring.map(x=><li key={x.l} className='flex items-center justify-between'><span className='inline-flex items-center gap-2 text-slate-700'><span className='h-2.5 w-2.5 rounded-sm' style={{background:x.c}}/>{x.l}</span><span className='tabular-nums text-slate-900'>{x.n}</span></li>)}</ul></div>
   </div>}
  </section>}
  <div className='grid gap-4'>
   {canInv&&<section className='rounded-2xl border border-slate-100 bg-white p-5' aria-label='Spotlight'>
    <h3 className='mb-1 inline-flex items-center gap-2 font-semibold'><Star size={16} className='text-[#b8860b]'/> Spotlight</h3><p className='mb-3 text-[12px] text-muted'>Top spenders in the last 30 days</p>
    {inv===null?<div className='h-24 animate-pulse rounded-xl bg-slate-50'/>:!spenders.length?<p className='text-sm text-muted'>No payments in the last 30 days.</p>
    :<ul className='grid gap-2 sm:grid-cols-2'>{spenders.map(s=><li key={s.name} className='flex items-center gap-3 rounded-xl border border-slate-100 p-3'><span className='grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#E3F2FD] text-[12px] font-semibold text-[#1565C0]'>{ini(s.name)}</span>
      <span className='min-w-0 flex-1'><span className='block truncate text-[13.5px] font-medium'>{s.name}</span><span className='block text-[11.5px] text-muted'>Last bill {s.last}</span></span><span className='text-[13px] font-semibold tabular-nums'>{money(s.paid)}</span></li>)}</ul>}
   </section>}
   {canPt&&<section className='rounded-2xl border border-slate-100 bg-white p-5' aria-label='New patients'>
    <div className='mb-3 flex items-center justify-between'><h3 className='inline-flex items-center gap-2 font-semibold'><UserPlus size={16}/> New patients</h3><Link href='/module/patients/patient-list' className='text-[13px] text-[#1976D2] hover:underline'>All patients →</Link></div>
    {pts===null?<div className='h-20 animate-pulse rounded-xl bg-slate-50'/>:!pts.length?<p className='text-sm text-muted'>No patients yet.</p>
    :<ul className='grid gap-x-4 gap-y-2 sm:grid-cols-2'>{pts.slice(0,6).map(p=><li key={p.id} className='flex items-center gap-3'><span className='grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-100 text-[11.5px] font-semibold text-slate-700'>{ini(String(p.payload.name))}</span><span className='min-w-0'><span className='block truncate text-[13.5px] font-medium'>{p.payload.name}</span><span className='flex items-center gap-1 truncate text-[11.5px] text-muted'>{p.payload.phone?<><Phone size={11}/>{p.payload.phone}</>:p.payload.email?<><Mail size={11}/>{p.payload.email}</>:p.payload.patientCode}</span></span></li>)}</ul>}
   </section>}
  </div>
 </div>;
}
