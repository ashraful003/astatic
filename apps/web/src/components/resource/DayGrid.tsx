'use client';
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {CalendarDays,Check,ChevronDown,Clock,Mail,Package,Pencil,Phone,Sparkles,Stethoscope,StickyNote,UserX,X} from 'lucide-react';
import {useOrg} from '@/lib/org';
import {api} from '@/lib/api';
import {pretty,tone} from '@/lib/format';
import {Resource,Row,useMeta} from '@/lib/meta';
import {pagePoint,rectOf,viewport} from '@/lib/zoom';

// hover an appointment: a quick card with the patient, time, status, doctor, package progress and who booked it
const pkgCache=new Map<string,Promise<any[]>>();
const packagesOf=(name:string)=>{const k=name.trim().toLowerCase();if(!pkgCache.has(k)){pkgCache.set(k,api<any>(`/modules/customerpackages?q=${encodeURIComponent(name)}&limit=50`).then(x=>(x.data||[]).filter((c:any)=>String(c.payload.customer||'').trim().toLowerCase()===k&&!['cancelled','refunded'].includes(c.status))).catch(()=>[]));setTimeout(()=>pkgCache.delete(k),60000);}return pkgCache.get(k)!;};
// older bookings may lack email/phone: fall back to the patient record
const ctCache=new Map<string,Promise<{email?:string;phone?:string}>>();
export const patientContact=(name:string,code?:string)=>{const k=`${String(code||'')}|${name.trim().toLowerCase()}`;if(!ctCache.has(k)){ctCache.set(k,api<any>(`/modules/patients?q=${encodeURIComponent(code||name)}&limit=20`).then(x=>{const l:any[]=x.data||[];const hit=l.find(r=>code&&r.payload.patientCode===code)||l.find(r=>String(r.payload.name||'').trim().toLowerCase()===name.trim().toLowerCase());return hit?{email:hit.payload.email||'',phone:hit.payload.phone||''}:{};}).catch(()=>({})));setTimeout(()=>ctCache.delete(k),60000);}return ctCache.get(k)!;};
export function useContact(p:Record<string,any>){const name=String(p.customer||p.patient||'');const [c,setC]=useState<{email?:string;phone?:string}>({});
 // the fallback reads the client record, so it is skipped for a role that cannot see clients
 const canPt=useMeta().can('patients','view');
 useEffect(()=>{let live=true;setC({});if(canPt&&name&&(!p.email||!p.phone))patientContact(name,p.patientId).then(x=>{if(live)setC(x);});return()=>{live=false;};},[canPt,name,p.email,p.phone,p.patientId]);
 return {email:String(p.email||c.email||''),phone:String(p.phone||c.phone||'')};}
const ini=(s:string)=>String(s||'?').replace(/^dr\.?\s+/i,'').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const t12=(m:number)=>{const h=Math.floor(m/60)%24,mm=m%60;return `${h%12||12}:${String(mm).padStart(2,'0')} ${h<12?'AM':'PM'}`;};
const byName=(e:string)=>String(e||'').split('@')[0].replace(/[._]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const DOT:Record<string,string>={good:'#2F855A',bad:'#C53030',warn:'#D69E2E'};
// the patient's other bookings, to tell whether this is their first visit (NEW)
const apCache=new Map<string,Promise<any[]>>();
const bookingsOf=(name:string)=>{const k=name.trim().toLowerCase();if(!apCache.has(k)){apCache.set(k,api<any>(`/modules/appointments?q=${encodeURIComponent(name)}&limit=200`).then(x=>(x.data||[]).filter((a:any)=>String(a.payload.customer||a.payload.patient||'').trim().toLowerCase()===k)).catch(()=>[]));setTimeout(()=>apCache.delete(k),60000);}return apCache.get(k)!;};
const STATUS:Record<string,[string,string]>={pending:['Waiting','#F59E0B'],confirmed:['Waiting','#F59E0B'],rescheduled:['Waiting','#F59E0B'],checked_in:['Arrived','#1E88E5'],in_progress:['With doctor','#7C3AED'],completed:['Complete','#2F9E78'],follow_up:['Complete','#2F9E78'],no_show:['No show','#B45309'],cancelled:['Cancelled','#DC2626']};
// the visit as steps on the hover card; a cancelled or missed booking shows a coloured chip instead
const STEPS=['Waiting','Arrived','With doctor','Complete'];
const STEP:Record<string,number>={pending:0,confirmed:0,rescheduled:0,checked_in:1,in_progress:2,completed:3,follow_up:3};
const PILL:Record<string,{c:string;I:React.ComponentType<{size?:number;strokeWidth?:number}>}>={Waiting:{c:'#141B34',I:Clock},Arrived:{c:'#1E88E5',I:Check},'With doctor':{c:'#7C3AED',I:Stethoscope},Complete:{c:'#2F9E78',I:Check},'No show':{c:'#B45309',I:UserX},Cancelled:{c:'#DC2626',I:X}};
const NAVY='#141B34';
const when=(s:string)=>{const d=new Date(s);if(isNaN(+d))return '';const p=(x:number)=>String(x).padStart(2,'0');const h=d.getHours();return `${p(d.getDate())}/${p(d.getMonth()+1)}/${d.getFullYear()} ${p(h%12||12)}:${p(d.getMinutes())} ${h<12?'AM':'PM'}`;};
export function HoverCard({r,rect,start,onEnter,onLeave,onEdit}:{r:Row;rect:DOMRect;start:number;onEnter:()=>void;onLeave:()=>void;onEdit?:()=>void}){
 const p=r.payload;const name=String(p.customer||p.patient||'');const dur=Number(p.duration)||30;
 const ct=useContact(p);const [pk,setPk]=useState<any[]|null>(null);const [first,setFirst]=useState(false);
 useEffect(()=>{let live=true;if(name){packagesOf(name).then(l=>{if(live)setPk(l);});
  bookingsOf(name).then(l=>{if(live)setFirst(!l.some((a:any)=>a.id!==r.id&&!['cancelled'].includes(a.status)&&String(a.payload.dateTime||'')<String(p.dateTime||'')));});}return()=>{live=false;};},[name,r.id,p.dateTime]);
 const svc=String(p.service||'').toLowerCase();
 const pack=(pk||[]).find(c=>svc&&String(c.payload.package||'').toLowerCase().includes(svc))||(pk||[]).find(c=>c.status==='active');
 const made=(Array.isArray(p.activity)?p.activity:[]).find((a:any)=>a.action==='Created');
 // beside the booking as in the reference: on its right, else its left; on a narrow screen below (or above) it
 const vp=viewport();const W=Math.min(570,vp.width-16);const two=W>=520;const gap=12;
 const side=rect.right+gap+W<=vp.width-8?'right':rect.left-gap-W>=8?'left':'below';
 const left=side==='right'?rect.right+gap:side==='left'?rect.left-gap-W:Math.max(8,Math.min(rect.left+rect.width/2-W/2,vp.width-W-8));
 const place=(h:number)=>side==='below'?(rect.bottom+gap+h<=vp.height-8?rect.bottom+gap:Math.max(8,rect.top-gap-h)):Math.max(8,Math.min(rect.top+rect.height/2-h/2,vp.height-h-8));
 // keep the whole card on screen once its real height is known
 const box=useRef<HTMLDivElement>(null);const [top,setTop]=useState(()=>place(320));
 useLayoutEffect(()=>{setTop(place(box.current?.offsetHeight||320));},[rect.top,pk,first,ct.email,ct.phone]);// eslint-disable-line react-hooks/exhaustive-deps
 const total=pack?Number(pack.payload.purchased||0)+Number(pack.payload.adjustments||0):0;const used=pack?Number(pack.payload.redeemed||0):0;const shown=Math.min(total,6);
 const [st]=STATUS[r.status]||[pretty(r.status)];const pill=PILL[st]||{c:DOT[tone(r.status)]||'#1E9BD7',I:Clock};const step=STEP[r.status]??-1;
 const note=String(p.notes||'').trim();const label='text-[11.5px] font-semibold uppercase tracking-[.14em] text-slate-500';
 return <div ref={box} role='tooltip' onMouseEnter={onEnter} onMouseLeave={onLeave} className='fixed z-[60] overflow-hidden rounded-2xl bg-white text-left shadow-[0_18px_50px_rgba(15,23,42,.28)] ring-1 ring-slate-900/5' style={{left,top,width:W}}>
  {/* dark band: the status, then the time and length */}
  <div className='flex items-center gap-3 py-2.5 pl-3 pr-2.5 text-white' style={{background:NAVY}}>
   <span className='inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white py-1 pl-1 pr-3 text-[13.5px] font-semibold text-slate-900'><span className='grid h-[18px] w-[18px] place-items-center rounded-full text-white' style={{background:pill.c}}><pill.I size={11} strokeWidth={3}/></span>{st}</span>
   {two?<p className='min-w-0 flex-1 truncate text-[15px] font-semibold tabular-nums'>{t12(start)} - {t12(start+dur)}<span className='mx-2 text-white/50'>•</span>{dur} mins</p>
    :<p className='min-w-0 flex-1 font-semibold tabular-nums leading-tight'><span className='block truncate text-[14.5px]'>{t12(start)} - {t12(start+dur)}</span><span className='block text-[12.5px] font-medium text-white/70'>{dur} mins</span></p>}
   {onEdit&&<button type='button' aria-label='Open appointment' title='Open appointment' onClick={onEdit} className='grid h-7 w-7 shrink-0 place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white'><Pencil size={14}/></button>}</div>
  <div className={two?'grid grid-cols-2 divide-x divide-slate-200':'divide-y divide-slate-200'}>
   {/* the client */}
   <div className='min-w-0 px-5 pb-5 pt-4'><p className={label}>Client</p>
    <div className='mt-3 flex items-center gap-3'><span className='relative shrink-0'><span className='grid h-12 w-12 place-items-center rounded-full bg-[#E3EEFA] text-[16px] font-semibold text-[#1F6FD1]'>{ini(name)}</span>
      {first&&<span title='First visit' className='absolute -bottom-0.5 -right-0.5 grid h-5 w-5 place-items-center rounded-full border-2 border-white bg-[#29B1DF] text-white'><Sparkles size={10}/></span>}</span>
     <div className='min-w-0'><p className='truncate text-[19px] font-semibold leading-tight text-slate-900'>{name||'Walk-in'}</p>{first&&<p className='mt-0.5 text-[12px] font-semibold text-[#1597C9]'>First visit</p>}</div></div>
    <div className='mt-4 space-y-2.5 text-[13.5px] text-slate-500'>
     {ct.email&&<p className='flex items-center gap-2.5'><Mail size={14} className='shrink-0 text-slate-400'/><span className='truncate'>{ct.email}</span></p>}
     {ct.phone&&<p className='flex items-center gap-2.5'><Phone size={14} className='shrink-0 text-slate-400'/><span className='tabular-nums'>{ct.phone}</span></p>}
     {!ct.email&&!ct.phone&&<p className='text-slate-400'>No email or phone saved</p>}</div></div>
   {/* the appointment: service, doctor, where it is in the visit, the note and any course it uses */}
   <div className='min-w-0 px-5 pb-5 pt-4'><p className={label}>Appointment</p>
    <p className='mt-2 text-[19px] font-semibold leading-snug text-slate-900'>{p.service||'Consultation'}</p>
    {p.doctor&&<><p className={`${label} mt-3.5`}>With</p><div className='mt-1.5 flex min-w-0 items-center gap-2'><span className='grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#E5E9F0] text-[10.5px] font-semibold text-slate-700'>{ini(p.doctor)}</span>
     <span className='min-w-0'><span className='block truncate text-[14.5px] leading-tight text-slate-800'>{p.doctor}</span>{p.room&&<span className='block truncate text-[12px] text-slate-400'>{p.room}</span>}</span></div></>}
    {step>=0?<ol className='mt-4 flex' aria-label={`Status: ${st}`}>{STEPS.map((s,i)=><li key={s} aria-current={i===step?'step':undefined} className='relative flex flex-1 flex-col items-center gap-1.5 text-center'>
      {i>0&&<span aria-hidden className={`absolute top-[6px] border-t-2 border-dashed ${i<=step?'border-slate-500':'border-slate-200'}`} style={{left:'calc(-50% + 11px)',right:'calc(50% + 11px)'}}/>}
      <span className='grid h-[14px] place-items-center'><span className={`block rounded-full ${i===step?'h-[14px] w-[14px]':'h-[9px] w-[9px]'}`} style={{background:i<=step?NAVY:'#CBD2DB'}}/></span>
      <span className={`text-[12.5px] leading-tight ${i===step?'font-semibold text-slate-900':i<step?'text-slate-600':'text-slate-400'}`}>{s}</span></li>)}</ol>
    :<p className='mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[13px] font-semibold' style={{background:`${pill.c}14`,color:pill.c}}><pill.I size={13}/>{st}{p.cancelReason?` · ${p.cancelReason}`:''}</p>}
    {note&&<><p className={`${label} mt-4`}>Note</p><p className='mt-1 line-clamp-3 whitespace-pre-line text-[14px] leading-snug text-slate-700 [overflow-wrap:anywhere]'>{note}</p></>}
    {pack&&total>0&&<><p className={`${label} mt-4`}>Course</p><p className='mt-1 truncate text-[14px] text-slate-800' title={pack.payload.package}>{pack.payload.package}</p>
     <div className='mt-2 flex items-center gap-1.5'>{Array.from({length:shown}).map((_,i)=><span key={i} className={`grid h-6 w-6 place-items-center rounded-full ${i<used?'bg-[#14A37F] text-white':i===used?'bg-[#29B1DF] text-white':'border border-[#BFE3F2] bg-[#EAF6FB] text-[#7FC4E0]'}`}>{i<used?<Check size={12}/>:<Package size={11}/>}</span>)}{total>shown&&<span className='text-[13px] text-slate-600'>+{total-shown}</span>}<span className='ml-1 whitespace-nowrap text-[13px] tabular-nums text-slate-500'>{used}/{total} used</span></div></>}
   </div></div>
  {(made||r.created_at)&&<p className='flex items-center gap-2.5 border-t border-slate-200 px-5 py-3 text-[13.5px] text-slate-500'><CalendarDays size={15} className='shrink-0 text-slate-400'/>
   {made?<span>Created by <b className='font-semibold text-slate-800'>{byName(made.by)}</b> on {when(made.at)}</span>:<span>Created on {when(String(r.created_at))}</span>}</p>}
 </div>;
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
 // doctor details for the column heads; a role that cannot see the staff list (call center) gets the plain heads
 const canStaff=useMeta().can('staff','view');
 const [info,setInfo]=useState<Record<string,Doc>>({});useEffect(()=>{if(!canStaff)return;let live=true;doctorsInfo().then(d=>{if(live)setInfo(d);});return()=>{live=false;};},[canStaff]);
 const mine=rows.filter(r=>String(r.payload[dateField]||'').slice(0,10)===day);
 const names=Array.from(new Set([...columns,...mine.map(r=>String(r.payload.doctor||'')).filter(Boolean)]));if(mine.some(r=>!r.payload.doctor))names.push('');
 const cols=names.length?names:[''];
 const mins=(r:Row)=>{const t=String(r.payload[dateField]||'').slice(11,16);return Number(t.slice(0,2))*60+Number(t.slice(3,5));};
 const spans=mine.map(r=>[mins(r),mins(r)+(Number(r.payload.duration)||30)]);
 const H0=Math.min(8,...spans.map(x=>Math.floor(x[0]/60))),H1=Math.min(24,Math.max(21,...spans.map(x=>Math.ceil(x[1]/60))));
 const [hov,setHov]=useState<{r:Row;rect:DOMRect;start:number}|null>(null);const tmr=useRef<any>(null);
 const showHov=(r:Row,el:HTMLElement,start:number)=>{clearTimeout(tmr.current);tmr.current=setTimeout(()=>setHov({r,rect:rectOf(el),start}),220);};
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
   <div className='flex flex-col items-center justify-end gap-2 pb-2'><span className='rounded-md border border-slate-200 px-2 py-1 text-[11.5px] font-semibold text-slate-600 shadow-sm'>Scheduler</span></div>
   {cols.map(c=>{const n=mine.filter(r=>String(r.payload.doctor||'')===c).length;const d=info[c.trim().toLowerCase()]||{};const role=d.designation||d.specialty||(c?'Doctor':'');
    return <div key={c||'none'} title={[c,role,clinic,`${n} appointment${n===1?'':'s'}`].filter(Boolean).join(' · ')} className='flex flex-col items-center justify-center gap-1.5 border-l border-slate-100 px-3 py-3'>
     <span className='relative grid h-[58px] w-[58px] place-items-center rounded-full p-[3px]' style={{background:`conic-gradient(#E5484D 0 ${Math.min(100,n*12+20)}%,#F3C4C6 0)`}}><span className='grid h-full w-full place-items-center rounded-full border-2 border-white bg-[#F3E7C9] text-[17px] font-semibold text-[#8A6A1F]'>{c?ini(c):'?'}</span></span>
     <p className='flex max-w-full items-center gap-1 truncate text-[14px] font-semibold text-slate-800'><span className='truncate'>{c||'No doctor yet'}</span><ChevronDown size={14} className='shrink-0 text-slate-500'/></p></div>;})}</div>
  <div ref={box} className='max-h-[calc(68vh/var(--z))] overflow-y-auto'>
  <div className='relative grid' style={{gridTemplateColumns:gridCols,height:(H1-H0)*HPX}}>
   <div className='relative border-r border-slate-100'>{quarters.map(m=>{const top=(m-H0*60)/60*HPX;const full=m%60===0;return <div key={m} className={`absolute inset-x-0 border-t ${full?'border-slate-200':'border-slate-50'}`} style={{top,height:QH}}><span className={`absolute right-3 top-1 text-[11.5px] tabular-nums ${full?'font-medium text-slate-800':'text-slate-300'}`}>{lbl(m)}</span></div>;})}
    {isToday&&nowTop>=0&&nowTop<=(H1-H0)*HPX&&<span className='absolute left-1 right-1 z-30 -translate-y-1/2 rounded-md bg-[#1976D2] px-1 py-0.5 text-center text-[11px] font-bold text-white shadow' style={{top:nowTop}}>{lbl(nowMin)}</span>}</div>
   {cols.map(c=>{const list=mine.filter(r=>String(r.payload.doctor||'')===c).sort((a,b)=>mins(a)-mins(b));
    const lanes:number[]=[];const place=list.map(r=>{const s=mins(r),e=s+(Number(r.payload.duration)||30);let l=lanes.findIndex(x=>x<=s);if(l<0){l=lanes.length;lanes.push(0);}lanes[l]=e;return {r,s,e,l};});const nl=Math.max(1,lanes.length);
    return <div key={c||'none'} className='relative cursor-pointer border-l border-slate-100' onClick={e=>{const y=pagePoint(e).y-rectOf(e.currentTarget).top;const m=Math.floor((H0*60+y/HPX*60)/15)*15;onSlot(`${day}T${hh(Math.floor(m/60))}:${hh(m%60)}`,c||undefined);}}>
     {quarters.map(m=><div key={m} className={`absolute inset-x-0 border-t ${m%60===0?'border-slate-200':'border-slate-50'} hover:bg-[#F3F9FD]`} style={{top:(m-H0*60)/60*HPX,height:QH}}/>)}
     {place.map(({r,s,e,l})=>{const off=['cancelled','no_show'].includes(r.status);const t=tone(r.status);const p=r.payload;
      return <button key={r.id} type='button' onClick={ev=>{ev.stopPropagation();clearTimeout(tmr.current);setHov(null);onOpen(r);}} aria-label={`${titleOf(res,r)}, ${small(s)}, ${pretty(r.status)}`} title={res.key==='appointments'?undefined:`${titleOf(res,r)} — ${pretty(r.status)}`} onMouseEnter={ev=>{if(res.key==='appointments')showHov(r,ev.currentTarget,s);}} onMouseLeave={hideHov} onFocus={ev=>{if(res.key==='appointments')showHov(r,ev.currentTarget,s);}} onBlur={hideHov}
       className={`absolute flex flex-col justify-start overflow-hidden rounded-[3px] px-2 py-1 text-left transition hover:z-10 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E9BD7] ${off?'opacity-55':''}`} style={{top:(s-H0*60)/60*HPX+1,height:Math.max(QH-2,(e-s)/60*HPX-2),left:`calc(${l/nl*100}% + 2px)`,width:`calc(${100/nl}% - 4px)`,background:off?'#EEF1F4':fillOf(String(p.service||p.doctor||titleOf(res,r)))}}>
       <span className='flex items-start justify-between gap-2'><span className='min-w-0'><span className={`block truncate text-[12.5px] font-semibold leading-tight text-[#0F2A44] ${off?'line-through':''}`}>{titleOf(res,r)}</span><span className='block truncate text-[10.5px] leading-tight text-[#35506B]'>{small(s)}{(e-s)>=30&&p.service?` · ${p.service}`:''}</span></span>
        <span className='flex shrink-0 items-center gap-1 pt-0.5'>{p.notes&&<span className='grid h-3.5 w-3.5 place-items-center rounded-sm bg-white/80 text-[#35506B]'><StickyNote size={9}/></span>}<span className='h-2.5 w-2.5 rounded-full ring-2 ring-white/80' style={{background:DOT[t]||'#1E9BD7'}} aria-hidden/></span></span></button>;})}
    </div>;})}
   {isToday&&nowTop>=0&&nowTop<=(H1-H0)*HPX&&<div className='pointer-events-none absolute right-0 z-20 border-t-2 border-[#1976D2]' style={{top:nowTop,left:TW}}/>}
  </div></div></div></div>{hov&&<HoverCard key={hov.r.id} r={hov.r} rect={hov.rect} start={hov.start} onEnter={keepHov} onLeave={hideHov} onEdit={()=>{const h=hov;clearTimeout(tmr.current);setHov(null);onOpen(h.r);}}/>}</div>;
}
