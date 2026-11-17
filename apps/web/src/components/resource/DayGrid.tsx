'use client';
import React,{useEffect,useState} from 'react';
import {pretty,tone,fmtDate} from '@/lib/format';
import {Resource,Row} from '@/lib/meta';
const titleOf=(res:Resource,r:Row)=>String(r.payload[res.titleField]??r.id.slice(0,8));
const iso=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const HPX=60; // day grid: normally 08:00–21:00, 60px per hour; grows when an appointment falls outside
const hh=(n:number)=>String(n).padStart(2,'0');
// Day view with one column per doctor (time grid, blocks sized by duration)
export function DayGrid({res,rows,dateField,day,columns,onOpen,onSlot}:{res:Resource;rows:Row[];dateField:string;day:string;columns:string[];onOpen:(r:Row)=>void;onSlot:(dt:string,doctor?:string)=>void}){
 const mine=rows.filter(r=>String(r.payload[dateField]||'').slice(0,10)===day);
 const names=Array.from(new Set([...columns,...mine.map(r=>String(r.payload.doctor||'')).filter(Boolean)]));if(mine.some(r=>!r.payload.doctor))names.push('');
 const cols=names.length?names:[''];
 const mins=(r:Row)=>{const t=String(r.payload[dateField]||'').slice(11,16);return Number(t.slice(0,2))*60+Number(t.slice(3,5));};
 const spans=mine.map(r=>[mins(r),mins(r)+(Number(r.payload.duration)||30)]);
 const H0=Math.min(8,...spans.map(x=>Math.floor(x[0]/60))),H1=Math.min(24,Math.max(21,...spans.map(x=>Math.ceil(x[1]/60))));
 const [now,setNow]=useState(()=>new Date());useEffect(()=>{const i=setInterval(()=>setNow(new Date()),60000);return()=>clearInterval(i);},[]);
 const isToday=day===iso(new Date());const nowTop=((now.getHours()*60+now.getMinutes())-H0*60)/60*HPX;
 const hours=Array.from({length:H1-H0},(_,i)=>H0+i);
 const colorOf=(r:Row)=>{const t=tone(r.status);return t==='good'?'bg-green-50 border-green-500 text-green-900':t==='bad'?'bg-red-50 border-red-400 text-red-800 opacity-75':t==='warn'?'bg-amber-50 border-amber-500 text-amber-900':'bg-teal/10 border-teal text-ink';};
 return <div className='overflow-x-auto rounded-xl border border-slate-100'><div style={{minWidth:64+cols.length*190}}>
  <div className='grid sticky top-0 z-10 bg-white border-b border-slate-100' style={{gridTemplateColumns:`64px repeat(${cols.length},minmax(190px,1fr))`}}>
   <div/>{cols.map(c=>{const n=mine.filter(r=>String(r.payload.doctor||'')===c).length;return <div key={c||'none'} className='px-3 py-3 border-l border-slate-100 flex items-center gap-2'><span className='w-9 h-9 rounded-full bg-teal text-white grid place-items-center text-sm font-semibold shrink-0'>{(c||'?')[0]}</span><div className='min-w-0'><p className='text-sm font-semibold truncate'>{c||'No doctor yet'}</p><p className='text-[11px] text-muted'>{n} appointment{n===1?'':'s'}</p></div></div>;})}</div>
  <div className='grid relative' style={{gridTemplateColumns:`64px repeat(${cols.length},minmax(190px,1fr))`,height:(H1-H0)*HPX}}>
   <div className='relative'>{hours.map(h=><div key={h} className='absolute right-2 text-[11px] text-muted -translate-y-2' style={{top:(h-H0)*HPX}}>{hh(h)}:00</div>)}</div>
   {cols.map(c=>{const list=mine.filter(r=>String(r.payload.doctor||'')===c).sort((a,b)=>mins(a)-mins(b));
    // overlapping appointments of the same doctor sit side by side
    const lanes:number[]=[];const place=list.map(r=>{const s=mins(r),e=s+(Number(r.payload.duration)||30);let l=lanes.findIndex(x=>x<=s);if(l<0){l=lanes.length;lanes.push(0);}lanes[l]=e;return {r,s,e,l};});const nl=Math.max(1,lanes.length);
    return <div key={c||'none'} className='relative border-l border-slate-100 cursor-pointer' onClick={e=>{const y=e.clientY-e.currentTarget.getBoundingClientRect().top;const m=Math.round((H0*60+y/HPX*60)/15)*15;onSlot(`${day}T${hh(Math.floor(m/60))}:${hh(m%60)}`,c||undefined);}}>
     {hours.map(h=><div key={h} className='absolute inset-x-0 border-t border-slate-100' style={{top:(h-H0)*HPX}}><div className='absolute inset-x-0 border-t border-dashed border-slate-50' style={{top:HPX/2}}/></div>)}
     {place.map(({r,s,e,l})=><button key={r.id} onClick={ev=>{ev.stopPropagation();onOpen(r)}} title={`${titleOf(res,r)} — ${pretty(r.status)}`} className={`absolute text-left rounded-lg border-l-4 px-2 py-1 overflow-hidden shadow-sm hover:shadow-md hover:z-10 transition ${colorOf(r)}`} style={{top:Math.max(0,(s-H0*60)/60*HPX)+1,height:Math.max(26,(e-s)/60*HPX-2),left:`calc(${l/nl*100}% + 2px)`,width:`calc(${100/nl}% - 4px)`}}>
      <p className='text-[11px] font-semibold truncate'>{hh(Math.floor(s/60))}:{hh(s%60)} · {titleOf(res,r)}</p><p className='text-[11px] truncate opacity-80'>{String(r.payload.service||'')}{r.payload.room?` · ${r.payload.room}`:''}</p></button>)}
    </div>;})}
   {isToday&&nowTop>=0&&nowTop<=(H1-H0)*HPX&&<div className='absolute left-[64px] right-0 border-t-2 border-red-400 pointer-events-none z-20' style={{top:nowTop}}><span className='absolute -left-1.5 -top-[5px] w-2.5 h-2.5 rounded-full bg-red-400'/></div>}
  </div></div></div>;
}

