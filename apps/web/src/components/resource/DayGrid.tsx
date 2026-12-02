'use client';
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {CalendarDays,Check,Clock,Hourglass,Mail,Package,Pencil,Phone,StickyNote} from 'lucide-react';
import {useOrg} from '@/lib/org';
import {api} from '@/lib/api';
import {pretty,tone} from '@/lib/format';
import {Resource,Row} from '@/lib/meta';

// hover an appointment: a quick card with the patient, time, status, doctor, package progress and who booked it
const pkgCache=new Map<string,Promise<any[]>>();
const packagesOf=(name:string)=>{const k=name.trim().toLowerCase();if(!pkgCache.has(k)){pkgCache.set(k,api<any>(`/modules/customerpackages?q=${encodeURIComponent(name)}&limit=50`).then(x=>(x.data||[]).filter((c:any)=>String(c.payload.customer||'').trim().toLowerCase()===k&&!['cancelled','refunded'].includes(c.status))).catch(()=>[]));setTimeout(()=>pkgCache.delete(k),60000);}return pkgCache.get(k)!;};
// older bookings may lack email/phone: fall back to the patient record
const ctCache=new Map<string,Promise<{email?:string;phone?:string}>>();
export const patientContact=(name:string,code?:string)=>{const k=`${String(code||'')}|${name.trim().toLowerCase()}`;if(!ctCache.has(k)){ctCache.set(k,api<any>(`/modules/patients?q=${encodeURIComponent(code||name)}&limit=20`).then(x=>{const l:any[]=x.data||[];const hit=l.find(r=>code&&r.payload.patientCode===code)||l.find(r=>String(r.payload.name||'').trim().toLowerCase()===name.trim().toLowerCase());return hit?{email:hit.payload.email||'',phone:hit.payload.phone||''}:{};}).catch(()=>({})));setTimeout(()=>ctCache.delete(k),60000);}return ctCache.get(k)!;};
export function useContact(p:Record<string,any>){const name=String(p.customer||p.patient||'');const [c,setC]=useState<{email?:string;phone?:string}>({});
 useEffect(()=>{let live=true;setC({});if(name&&(!p.email||!p.phone))patientContact(name,p.patientId).then(x=>{if(live)setC(x);});return()=>{live=false;};},[name,p.email,p.phone,p.patientId]);
 return {email:String(p.email||c.email||''),phone:String(p.phone||c.phone||'')};}
const ini=(s:string)=>String(s||'?').replace(/^dr\.?\s+/i,'').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const t12=(m:number)=>{const h=Math.floor(m/60)%24,mm=m%60;return `${String(h%12||12).padStart(2,'0')}:${String(mm).padStart(2,'0')} ${h<12?'AM':'PM'}`;};
const byName=(e:string)=>String(e||'').split('@')[0].replace(/[._]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const DOT:Record<string,string>={good:'#2F855A',bad:'#C53030',warn:'#D69E2E'};
// the patient's other bookings, to tell whether this is their first visit (NEW)
const apCache=new Map<string,Promise<any[]>>();
const bookingsOf=(name:string)=>{const k=name.trim().toLowerCase();if(!apCache.has(k)){apCache.set(k,api<any>(`/modules/appointments?q=${encodeURIComponent(name)}&limit=200`).then(x=>(x.data||[]).filter((a:any)=>String(a.payload.customer||a.payload.patient||'').trim().toLowerCase()===k)).catch(()=>[]));setTimeout(()=>apCache.delete(k),60000);}return apCache.get(k)!;};
const STATUS:Record<string,[string,string]>={pending:['Waiting','#F59E0B'],confirmed:['Waiting','#F59E0B'],rescheduled:['Waiting','#F59E0B'],checked_in:['Arrived','#1E88E5'],in_progress:['With doctor','#7C3AED'],completed:['Complete','#2F9E78'],follow_up:['Complete','#2F9E78'],no_show:['No show','#B45309'],cancelled:['Cancelled','#DC2626']};
const when=(s:string)=>{const d=new Date(s);if(isNaN(+d))return '';const p=(x:number)=>String(x).padStart(2,'0');const h=d.getHours();return `${p(d.getDate())}/${p(d.getMonth()+1)}/${d.getFullYear()} ${p(h%12||12)}:${p(d.getMinutes())} ${h<12?'AM':'PM'}`;};
function HoverCard({r,rect,start,onEnter,onLeave,onEdit}:{r:Row;rect:DOMRect;start:number;onEnter:()=>void;onLeave:()=>void;onEdit?:()=>void}){
 const p=r.payload;const name=String(p.customer||p.patient||'');const dur=Number(p.duration)||30;
 const ct=useContact(p);const [pk,setPk]=useState<any[]|null>(null);const [first,setFirst]=useState(false);
 useEffect(()=>{let live=true;if(name){packagesOf(name).then(l=>{if(live)setPk(l);});
  bookingsOf(name).then(l=>{if(live)setFirst(!l.some((a:any)=>a.id!==r.id&&!['cancelled'].includes(a.status)&&String(a.payload.dateTime||'')<String(p.dateTime||'')));});}return()=>{live=false;};},[name,r.id,p.dateTime]);
 const svc=String(p.service||'').toLowerCase();
 const pack=(pk||[]).find(c=>svc&&String(c.payload.package||'').toLowerCase().includes(svc))||(pk||[]).find(c=>c.status==='active');
 const made=(Array.isArray(p.activity)?p.activity:[]).find((a:any)=>a.action==='Created');
 const W=330;const right=rect.right+14+W<window.innerWidth;const left=right?rect.right+14:Math.max(8,rect.left-W-14);
 // keep the whole card on screen once its real height is known
 const box=useRef<HTMLDivElement>(null);const [top,setTop]=useState(()=>Math.max(8,rect.top-24));
 useLayoutEffect(()=>{const h=box.current?.offsetHeight||0;setTop(Math.max(8,Math.min(rect.top-24,window.innerHeight-h-8)));},[rect.top,pk,first,ct.email,ct.phone]);
 const arrow=Math.max(18,Math.min(rect.top+rect.height/2-top-8,(box.current?.offsetHeight||400)-28));
 const total=pack?Number(pack.payload.purchased||0)+Number(pack.payload.adjustments||0):0;const used=pack?Number(pack.payload.redeemed||0):0;const shown=Math.min(total,5);
 const [st,stc]=STATUS[r.status]||[pretty(r.status),DOT[tone(r.status)]||'#1E9BD7'];
 const Ico=({children}:{children:React.ReactNode})=><span className='grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500'>{children}</span>;
 return <div ref={box} role='tooltip' onMouseEnter={onEnter} onMouseLeave={onLeave} className='fixed z-[60] rounded-2xl border border-slate-200 bg-white text-left shadow-[0_14px_44px_rgba(15,42,68,.20)]' style={{left,top,width:W}}>
  <span aria-hidden className={`absolute h-4 w-4 rotate-45 border-slate-200 bg-white ${right?'-left-2 border-b border-l':'-right-2 border-r border-t'}`} style={{top:arrow}}/>
  <div className='relative p-4'>
   <div className='flex items-center gap-3'><span className='grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#E5E9F0] text-[15px] font-semibold text-slate-700'>{ini(name)}</span>
    <div className='min-w-0 flex-1'><p className='truncate text-[16px] font-semibold text-slate-900'>{name}</p>
     {ct.email&&<p className='mt-1 flex items-center gap-2 text-[13px] text-slate-700'><Ico><Mail size={14}/></Ico><span className='truncate'>{ct.email}</span></p>}
     {ct.phone&&<p className='mt-1 flex items-center gap-2 text-[13px] text-slate-700'><Ico><Phone size={14}/></Ico>{ct.phone}</p>}</div></div>
   <div className='mt-3 border-t border-slate-100 pt-3'>
    <p className='text-[11px] font-semibold uppercase tracking-[.16em] text-slate-500'>Appointment</p>
    <p className='mt-1 flex flex-wrap items-center gap-2 text-[16px] font-semibold text-slate-900'>{p.service||'Consultation'}{first&&<span className='rounded-full bg-[#1E88E5] px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-white'>New</span>}</p>
    <div className='mt-2.5 grid grid-cols-[1.45fr_1fr] rounded-xl bg-[#EAF3FB] px-3 py-2.5'>
     <div className='flex items-center gap-2.5'><span className='grid h-8 w-8 place-items-center rounded-full bg-white text-slate-600'><Clock size={16}/></span><div><p className='text-[10.5px] font-semibold uppercase tracking-wider text-slate-500'>Time</p><p className='text-[13px] font-semibold text-slate-900'>{t12(start)} - {t12(start+dur)}</p></div></div>
     <div className='flex items-center gap-2.5 border-l border-[#CFE0F0] pl-3'><Hourglass size={16} className='text-slate-600'/><div><p className='text-[10.5px] font-semibold uppercase tracking-wider text-slate-500'>Duration</p><p className='text-[13px] font-semibold text-slate-900'>{dur} mins</p></div></div></div>
    <div className='mt-3 flex items-center gap-2.5'><span className='h-3.5 w-3.5 shrink-0 rounded-full ring-4' style={{background:stc,['--tw-ring-color' as any]:`${stc}33`}}/><div className='flex-1'><p className='text-[10.5px] font-semibold uppercase tracking-wider text-slate-500'>Status</p><p className='text-[14.5px] font-medium text-slate-800'>{st}</p></div>
     {onEdit&&<button type='button' aria-label='Open appointment' title='Open appointment' onClick={onEdit} className='grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#1976D2]'><Pencil size={15}/></button>}</div>
    {p.doctor&&<p className='mt-3 flex items-center gap-2.5 border-t border-slate-100 pt-3 text-[14.5px] text-slate-800'><span className='grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#E5E9F0] text-[11.5px] font-semibold text-slate-700'>{ini(p.doctor)}</span>{p.doctor}</p>}
    {pack&&total>0&&<div className='mt-2.5'><p className='text-[14px] text-slate-800'>{pack.payload.package} (x{total})</p>
     <div className='mt-2 flex items-center gap-1.5'><span className='mr-1 text-[13.5px] font-medium tabular-nums text-slate-700'>{used}/{total}</span>{Array.from({length:shown}).map((_,i)=><span key={i} className={`grid h-7 w-7 place-items-center rounded-full ${i<used?'bg-[#14A37F] text-white':i===used?'bg-[#29B1DF] text-white':'border border-[#BFE3F2] bg-[#EAF6FB] text-[#7FC4E0]'}`}>{i<used?<Check size={14}/>:<Package size={12}/>}</span>)}{total>shown&&<span className='ml-1 text-[13px] text-slate-600'>+{total-shown}</span>}</div></div>}
    {made&&<p className='mt-3 flex items-center gap-2.5 border-t border-slate-100 pt-3 text-[13px] text-slate-600'><Ico><CalendarDays size={14}/></Ico><span>Created by <b className='font-semibold text-slate-800'>{byName(made.by)}</b> on {when(made.at)}</span></p>}
   </div></div></div>;
}
const titleOf=(res:Resource,r:Row)=>String(r.payload[res.titleField]??r.id.slice(0,8));
const iso=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
// Pabau-style day sheet: one row per 15 minutes, 12-hour labels, pastel blocks per service
const QH=28;const HPX=QH*4;const TW=92;
const hh=(n:number)=>String(n).padStart(2,'0');
const lbl=(m:number)=>{const h=Math.floor(m/60)%24;return `${hh(h%12||12)}:${hh(m%60)} ${h<12?'AM':'PM'}`;};
const small=(m:number)=>{const h=Math.floor(m/60)%24;return `${hh(h%12||12)}:${hh(m%60)}${h<12?'am':'pm'}`;};
const FILL=['#C8ECF5','#CFDcF7','#C6EBDD','#E6D9F5','#F9E3C8','#F5D3DF'];
const fillOf=(s:string)=>{let h=0;for(const c of String(s||''))h=(h*31+c.charCodeAt(0))>>>0;return FILL[h%FILL.length];};

type Doc={designation?:string;specialty?:string;branch?:string};
let docCache:Promise<Record<string,Doc>>|null=null;
const doctorsInfo=()=>{if(!docCache){docCache=api<any>('/modules/staff?limit=300').then(x=>Object.fromEntries((x.data||[]).map((r:Row)=>[String(r.payload.name||'').trim().toLowerCase(),r.payload as Doc]))).catch(()=>({}));setTimeout(()=>{docCache=null;},300000);}return docCache;};
export function DayGrid({res,rows,dateField,day,columns,onOpen,onSlot}:{res:Resource;rows:Row[];dateField:string;day:string;columns:string[];onOpen:(r:Row)=>void;onSlot:(dt:string,doctor?:string)=>void}){
 const org=useOrg();const clinic=org.org_name||'';
 const [info,setInfo]=useState<Record<string,Doc>>({});useEffect(()=>{let live=true;doctorsInfo().then(d=>{if(live)setInfo(d);});return()=>{live=false;};},[]);
 const mine=rows.filter(r=>String(r.payload[dateField]||'').slice(0,10)===day);
 const names=Array.from(new Set([...columns,...mine.map(r=>String(r.payload.doctor||'')).filter(Boolean)]));if(mine.some(r=>!r.payload.doctor))names.push('');
 const cols=names.length?names:[''];
 const mins=(r:Row)=>{const t=String(r.payload[dateField]||'').slice(11,16);return Number(t.slice(0,2))*60+Number(t.slice(3,5));};
 const spans=mine.map(r=>[mins(r),mins(r)+(Number(r.payload.duration)||30)]);
 const H0=Math.min(8,...spans.map(x=>Math.floor(x[0]/60))),H1=Math.min(24,Math.max(21,...spans.map(x=>Math.ceil(x[1]/60))));
 const [hov,setHov]=useState<{r:Row;rect:DOMRect;start:number}|null>(null);const tmr=useRef<any>(null);
 const showHov=(r:Row,el:HTMLElement,start:number)=>{clearTimeout(tmr.current);tmr.current=setTimeout(()=>setHov({r,rect:el.getBoundingClientRect(),start}),220);};
 const hideHov=()=>{clearTimeout(tmr.current);tmr.current=setTimeout(()=>setHov(null),160);};
 const keepHov=()=>clearTimeout(tmr.current);
 useEffect(()=>()=>clearTimeout(tmr.current),[]);
 const [now,setNow]=useState(()=>new Date());useEffect(()=>{const i=setInterval(()=>setNow(new Date()),30000);return()=>clearInterval(i);},[]);
 const isToday=day===iso(new Date());const nowMin=now.getHours()*60+now.getMinutes();const nowTop=(nowMin-H0*60)/60*HPX;
 const quarters=Array.from({length:(H1-H0)*4},(_,i)=>H0*60+i*15);
 // open on the current time (today) or the first booking, like Pabau
 const box=useRef<HTMLDivElement>(null);
 useEffect(()=>{const el=box.current;if(!el)return;const first=spans.length?Math.min(...spans.map(x=>x[0])):H0*60+60;const target=isToday?nowMin-60:first-30;el.scrollTop=Math.max(0,(target-H0*60)/60*HPX);},[day]);// eslint-disable-line react-hooks/exhaustive-deps
 const gridCols=`${TW}px repeat(${cols.length},minmax(220px,1fr))`;
 return <div className='overflow-hidden rounded-xl border border-slate-200 bg-white'><div className='overflow-x-auto'><div style={{minWidth:TW+cols.length*220}}>
  <div className='grid border-b border-slate-200 bg-white' style={{gridTemplateColumns:gridCols}}>
   <div className='flex items-end justify-center pb-2 text-[11px] font-semibold text-slate-500'>Scheduler</div>
   {cols.map(c=>{const n=mine.filter(r=>String(r.payload.doctor||'')===c).length;const d=info[c.trim().toLowerCase()]||{};const role=d.designation||d.specialty||(c?'Doctor':'');
    return <div key={c||'none'} className='flex items-center gap-3 border-l border-slate-100 px-4 py-3'>
     <span className='relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#C9CFE0] text-[14px] font-semibold text-white'>{c?ini(c):'?'}<span className='absolute -bottom-0.5 left-1 h-1.5 w-5 rounded-full bg-[#E5484D]' aria-hidden/></span>
     <div className='min-w-0'><p className='truncate text-[15px] font-semibold text-slate-900'>{c||'No doctor yet'}</p>
      {clinic&&c&&<p className='flex items-center gap-1.5 truncate text-[12.5px] text-[#1E6FB8]'><span className='h-3 w-1.5 shrink-0 rounded-sm bg-[#1976D2]'/>{clinic}</p>}
      <p className='truncate text-[12px] text-slate-600'>{role}{role?' · ':''}<span className='text-slate-400'>{n} appointment{n===1?'':'s'}</span></p></div></div>;})}</div>
  <div ref={box} className='max-h-[68vh] overflow-y-auto'>
  <div className='relative grid' style={{gridTemplateColumns:gridCols,height:(H1-H0)*HPX}}>
   <div className='relative border-r border-slate-100'>{quarters.map(m=>{const top=(m-H0*60)/60*HPX;const full=m%60===0;return <div key={m} className={`absolute inset-x-0 border-t ${full?'border-slate-200':'border-slate-50'}`} style={{top,height:QH}}><span className={`absolute right-3 top-1 text-[11.5px] tabular-nums ${full?'font-medium text-slate-800':'text-slate-300'}`}>{lbl(m)}</span></div>;})}
    {isToday&&nowTop>=0&&nowTop<=(H1-H0)*HPX&&<span className='absolute left-1.5 z-30 flex -translate-y-1/2 items-center justify-center rounded-full bg-[#1E9BD7] px-1 py-2 text-[10px] font-semibold text-white shadow' style={{top:nowTop,writingMode:'vertical-rl',transform:'translateY(-50%) rotate(180deg)'}}>{lbl(nowMin)}</span>}</div>
   {cols.map(c=>{const list=mine.filter(r=>String(r.payload.doctor||'')===c).sort((a,b)=>mins(a)-mins(b));
    const lanes:number[]=[];const place=list.map(r=>{const s=mins(r),e=s+(Number(r.payload.duration)||30);let l=lanes.findIndex(x=>x<=s);if(l<0){l=lanes.length;lanes.push(0);}lanes[l]=e;return {r,s,e,l};});const nl=Math.max(1,lanes.length);
    return <div key={c||'none'} className='relative cursor-pointer border-l border-slate-100' onClick={e=>{const y=e.clientY-e.currentTarget.getBoundingClientRect().top;const m=Math.floor((H0*60+y/HPX*60)/15)*15;onSlot(`${day}T${hh(Math.floor(m/60))}:${hh(m%60)}`,c||undefined);}}>
     {quarters.map(m=><div key={m} className={`absolute inset-x-0 border-t ${m%60===0?'border-slate-200':'border-slate-50'} hover:bg-[#F3F9FD]`} style={{top:(m-H0*60)/60*HPX,height:QH}}/>)}
     {place.map(({r,s,e,l})=>{const off=['cancelled','no_show'].includes(r.status);const t=tone(r.status);const p=r.payload;
      return <button key={r.id} type='button' onClick={ev=>{ev.stopPropagation();clearTimeout(tmr.current);setHov(null);onOpen(r);}} aria-label={`${titleOf(res,r)}, ${small(s)}, ${pretty(r.status)}`} title={res.key==='appointments'?undefined:`${titleOf(res,r)} — ${pretty(r.status)}`} onMouseEnter={ev=>{if(res.key==='appointments')showHov(r,ev.currentTarget,s);}} onMouseLeave={hideHov} onFocus={ev=>{if(res.key==='appointments')showHov(r,ev.currentTarget,s);}} onBlur={hideHov}
       className={`absolute flex flex-col justify-start overflow-hidden rounded-[3px] px-2 py-1 text-left transition hover:z-10 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E9BD7] ${off?'opacity-55':''}`} style={{top:(s-H0*60)/60*HPX+1,height:Math.max(QH-2,(e-s)/60*HPX-2),left:`calc(${l/nl*100}% + 2px)`,width:`calc(${100/nl}% - 4px)`,background:off?'#EEF1F4':fillOf(String(p.service||p.doctor||titleOf(res,r)))}}>
       <span className='flex items-start justify-between gap-2'><span className='min-w-0'><span className={`block truncate text-[12.5px] font-semibold leading-tight text-[#0F2A44] ${off?'line-through':''}`}>{titleOf(res,r)}</span><span className='block truncate text-[10.5px] leading-tight text-[#35506B]'>{small(s)}{(e-s)>=30&&p.service?` · ${p.service}`:''}</span></span>
        <span className='flex shrink-0 items-center gap-1 pt-0.5'>{p.notes&&<span className='grid h-3.5 w-3.5 place-items-center rounded-sm bg-white/80 text-[#35506B]'><StickyNote size={9}/></span>}<span className='h-2.5 w-2.5 rounded-full ring-2 ring-white/80' style={{background:DOT[t]||'#1E9BD7'}} aria-hidden/></span></span></button>;})}
    </div>;})}
   {isToday&&nowTop>=0&&nowTop<=(H1-H0)*HPX&&<div className='pointer-events-none absolute right-0 z-20 border-t-2 border-dashed border-[#1E9BD7]' style={{top:nowTop,left:TW}}/>}
  </div></div></div></div>{hov&&<HoverCard r={hov.r} rect={hov.rect} start={hov.start} onEnter={keepHov} onLeave={hideHov} onEdit={()=>{const h=hov;clearTimeout(tmr.current);setHov(null);onOpen(h.r);}}/>}</div>;
}
