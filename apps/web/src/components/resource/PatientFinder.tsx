'use client';
// Patients → Patient List: "Find patients by selecting data from the categories below".
// Pick a time period and / or diagnosis, medicine, complaint, investigation; Search asks the server (MySQL),
// Report prints the result.
import React,{useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {CalendarDays,X} from 'lucide-react';
import {api} from '@/lib/api';
import {useToast} from '../ui';

export type FinderView='list'|'report'|'analyze';
export type FinderResult={ids:string[];total:number;details:Record<string,{visits:number;last:string;matched:string}>};
export type FinderFilters={from:string;to:string;diagnosis:string[];medicine:string[];complaint:string[];investigation:string[];all:boolean};
type Cat='diagnosis'|'medicine'|'complaint'|'investigation';
const CATS:{key:Cat;label:string}[]=[{key:'diagnosis',label:'Diagnosis'},{key:'medicine',label:'Medicine Brand Name'},{key:'complaint',label:'Chief Complaints'},{key:'investigation',label:'Investigations'}];
const EMPTY:FinderFilters={from:'',to:'',diagnosis:[],medicine:[],complaint:[],investigation:[],all:false};
// kept while the doctor moves between the three screens (a full page reload starts fresh)
export const finderStore:{filters:FinderFilters;applied:FinderFilters|null;result:FinderResult|null}={filters:EMPTY,applied:null,result:null};
const iso=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const nice=(s:string)=>s?new Date(s+'T00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}):'';
const RANGES:[string,()=>[string,string]][]=[
 ['Today',()=>{const t=iso(new Date());return [t,t];}],
 ['Last 7 days',()=>{const d=new Date();d.setDate(d.getDate()-6);return [iso(d),iso(new Date())];}],
 ['Last 30 days',()=>{const d=new Date();d.setDate(d.getDate()-29);return [iso(d),iso(new Date())];}],
 ['This month',()=>{const n=new Date();return [iso(new Date(n.getFullYear(),n.getMonth(),1)),iso(n)];}],
 ['Last month',()=>{const n=new Date();return [iso(new Date(n.getFullYear(),n.getMonth()-1,1)),iso(new Date(n.getFullYear(),n.getMonth(),0))];}],
 ['This year',()=>{const n=new Date();return [iso(new Date(n.getFullYear(),0,1)),iso(n)];}]];

const box='flex h-12 items-center justify-between rounded-md border border-slate-300 bg-white px-4 text-left text-[16px] text-slate-700 outline-none hover:border-slate-400 focus-visible:border-[#64B5F6] disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400';
function useOutside(open:boolean,close:()=>void){const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;const h=(e:MouseEvent)=>{if(!ref.current?.contains(e.target as Node))close();};const k=(e:KeyboardEvent)=>{if(e.key==='Escape')close();};document.addEventListener('mousedown',h);document.addEventListener('keydown',k);return()=>{document.removeEventListener('mousedown',h);document.removeEventListener('keydown',k);};},[open,close]);
 return ref;}

function MultiSelect({label,options,value,onChange,disabled}:{label:string;options:string[];value:string[];onChange:(v:string[])=>void;disabled?:boolean}){
 const [open,setOpen]=useState(false);const [q,setQ]=useState('');const ref=useOutside(open,()=>setOpen(false));
 const shown=options.filter(o=>!q.trim()||o.toLowerCase().includes(q.trim().toLowerCase())).slice(0,300);
 const on=(o:string)=>value.includes(o);
 return <div ref={ref} className='relative'>
  <button type='button' disabled={disabled} aria-haspopup='listbox' aria-expanded={open} onClick={()=>{setOpen(o=>!o);setQ('');}} className={`${box} w-full min-w-[210px] sm:w-[230px]`}>
   <span className='truncate'>{value.length?`${value[0]}${value.length>1?`  +${value.length-1}`:''}`:label}</span><span aria-hidden className='ml-2 text-[11px] text-slate-600'>▼</span></button>
  {open&&<div className='absolute left-0 top-full z-40 mt-1 w-[300px] border border-slate-200 bg-white shadow-xl'>
   <input autoFocus aria-label={`Search ${label}`} placeholder={`Search ${label}…`} value={q} onChange={e=>setQ(e.target.value)} className='w-full border-b border-slate-200 px-4 py-2.5 text-[15px] outline-none'/>
   <ul className='max-h-[280px] overflow-y-auto'>{shown.map(o=><li key={o}><label className='flex cursor-pointer items-center gap-3 border-b border-slate-100 px-4 py-2.5 text-[15px] hover:bg-slate-50'><input type='checkbox' className='h-4 w-4 shrink-0' checked={on(o)} onChange={()=>onChange(on(o)?value.filter(x=>x!==o):[...value,o])}/><span className='min-w-0'>{o}</span></label></li>)}
    {!shown.length&&<li className='px-4 py-3 text-sm text-muted'>{options.length?'Nothing matches.':'Nothing recorded yet.'}</li>}</ul>
   <div className='flex items-center justify-between px-4 py-2 text-[13px] text-slate-600'><span>{value.length} selected</span><button type='button' className='text-[#1976D2] hover:underline disabled:opacity-40' disabled={!value.length} onClick={()=>onChange([])}>Clear</button></div>
  </div>}
 </div>;
}

function Period({from,to,onChange,disabled}:{from:string;to:string;onChange:(f:string,t:string)=>void;disabled?:boolean}){
 const [open,setOpen]=useState(false);const [f,setF]=useState(from);const [t,setT]=useState(to);const ref=useOutside(open,()=>setOpen(false));
 useEffect(()=>{if(open){setF(from);setT(to);}},[open,from,to]);
 const text=from||to?`${nice(from)||'…'} – ${nice(to)||'…'}`:'';const bad=!!f&&!!t&&f>t;
 return <div ref={ref} className='relative'>
  <button type='button' disabled={disabled} aria-haspopup='dialog' aria-expanded={open} onClick={()=>setOpen(o=>!o)} className={`${box} w-full min-w-[230px] sm:w-[250px]`}><span className={`truncate ${text?'':'text-slate-500'}`}>{text||'Select Time Period'}</span><CalendarDays size={20} className='ml-2 shrink-0 text-slate-600'/></button>
  {open&&<div role='dialog' aria-label='Select time period' className='absolute left-0 top-full z-40 mt-1 w-[320px] border border-slate-200 bg-white p-3 shadow-xl'>
   <div className='mb-3 flex flex-wrap gap-1.5'>{RANGES.map(([l,fn])=><button key={l} type='button' className='rounded-full border border-slate-200 px-3 py-1 text-[13px] text-slate-700 hover:border-[#64B5F6] hover:bg-[#E3F2FD]' onClick={()=>{const [a,b]=fn();setF(a);setT(b);}}>{l}</button>)}</div>
   <div className='grid grid-cols-2 gap-2 text-[13px]'><label>From<input type='date' className='field mt-1' value={f} max={t||undefined} onChange={e=>setF(e.target.value)}/></label><label>To<input type='date' className='field mt-1' value={t} min={f||undefined} onChange={e=>setT(e.target.value)}/></label></div>
   {bad&&<p role='alert' className='mt-2 text-[12.5px] text-red-600'>The start date must be on or before the end date.</p>}
   <div className='mt-3 flex items-center justify-between'><button type='button' className='text-[13px] text-slate-600 hover:underline' onClick={()=>{onChange('','');setOpen(false);}}>Clear</button>
    <button type='button' disabled={bad} className='rounded bg-[#1976D2] px-5 py-2 text-[14px] font-medium text-white hover:brightness-110 disabled:opacity-40' onClick={()=>{onChange(f,t);setOpen(false);}}>Apply</button></div>
  </div>}
 </div>;
}

export const SCREENS:[FinderView,string,string][]=[['list','Patient List','patient-list'],['report','Report','patient-report'],['analyze','Analyze','patient-analyze']];
// one row, three buttons: each is a real link, so the address bar changes with the screen
export function ScreenTabs({active}:{active:FinderView}){
 return <nav aria-label='Patient screens' className='flex flex-wrap items-center gap-3 no-print'>{SCREENS.map(([v,label,slug])=><Link key={v} href={`/module/patients/${slug}`} aria-current={v===active?'page':undefined}
  className={`rounded px-5 py-2.5 text-[16px] font-medium transition ${v===active?'bg-[#1976D2] text-white shadow-sm':'bg-[#E3F2FD] text-[#1565C0] hover:bg-[#BBDEFB]'}`}>{label}</Link>)}</nav>;
}
const TITLES:Record<FinderView,[string,string]>={list:['Patient List','Find Patients by Selecting Data From Below Categories'],report:['Patient Report','The patients found, as a report you can print or download'],analyze:['Patient Analysis','Numbers and charts for the patients found']};

export default function PatientFinder({shown,total,view,onResult,filtersRef}:{shown:number;total:number;view:FinderView;onResult:(r:FinderResult|null,f:FinderFilters)=>void;filtersRef?:React.MutableRefObject<FinderFilters>}){
 const toast=useToast();const [fl,setFl]=useState<FinderFilters>(finderStore.filters);const [opts,setOpts]=useState<Record<Cat,string[]>>({diagnosis:[],medicine:[],complaint:[],investigation:[]});
 const [busy,setBusy]=useState(false);const [blocked,setBlocked]=useState('');const [ready,setReady]=useState(false);
 useEffect(()=>{finderStore.filters=fl;if(filtersRef)filtersRef.current=fl;},[fl,filtersRef]);
 useEffect(()=>{api<Record<Cat,string[]>>('/modules/patients/search-options').then(setOpts).catch(e=>setBlocked(e.message)).finally(()=>setReady(true));},[]);
 const any=!!(fl.from||fl.to||fl.diagnosis.length||fl.medicine.length||fl.complaint.length||fl.investigation.length);
 const set=(p:Partial<FinderFilters>)=>setFl(x=>({...x,...p}));
 const search=async()=>{setBusy(true);
  try{const r=await api<FinderResult>('/modules/patients/search',{method:'POST',body:JSON.stringify({from:fl.from,to:fl.to,diagnosis:fl.diagnosis,medicine:fl.medicine,complaint:fl.complaint,investigation:fl.investigation,match:fl.all?'all':'any'})});
   finderStore.applied=fl;finderStore.result=r;onResult(r,fl);if(!r.total)toast.push('err','No patients match these choices.');}
  catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 // Report and Analyze need the found patients (with their visit details): fetch them the first time one of those screens opens
 useEffect(()=>{if(ready&&!blocked&&view!=='list'&&!finderStore.result)void search();},[ready,view]);// eslint-disable-line react-hooks/exhaustive-deps
 const clear=()=>{finderStore.filters=EMPTY;finderStore.applied=null;finderStore.result=null;setFl(EMPTY);onResult(null,EMPTY);};
 const dis=!!blocked;const [title,sub]=TITLES[view];
 return <section aria-label='Find patients' className='space-y-4 no-print'>
  <div><h2 className='text-[26px] font-medium leading-tight text-slate-900'>{title} <span className='text-[15px] font-medium text-slate-800'>({view==='list'?`Showing ${shown} of ${total}`:`${total} patient${total===1?'':'s'}`})</span></h2>
   <p className='mt-1 text-[17px] italic text-slate-500'>{sub}</p></div>
  {blocked&&<p role='alert' className='rounded-lg bg-amber-50 p-3 text-sm text-amber-900'>{blocked} The filters below are off for your role.</p>}
  <div className='rounded-lg border border-slate-100 bg-white p-3 shadow-sm sm:inline-block'><Period from={fl.from} to={fl.to} disabled={dis} onChange={(a,b)=>set({from:a,to:b})}/></div>
  {view==='list'&&<div className='flex flex-wrap items-center gap-x-6 gap-y-3'>
   <MultiSelect label='Diagnosis' options={opts.diagnosis} value={fl.diagnosis} disabled={dis} onChange={v=>set({diagnosis:v})}/>
   <MultiSelect label='Medicine Brand Name' options={opts.medicine} value={fl.medicine} disabled={dis} onChange={v=>set({medicine:v})}/>
   <button type='button' role='switch' aria-checked={fl.all} disabled={dis} aria-label='Match all selected categories' title={fl.all?'On: only patients matching every selected category':'Off: patients matching any selected category'} onClick={()=>set({all:!fl.all})}
    className={`relative -mx-3 h-5 w-9 shrink-0 rounded-full transition ${fl.all?'bg-[#1976D2]':'bg-slate-400'} disabled:opacity-40`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${fl.all?'left-[18px]':'left-0.5'}`}/></button>
   <MultiSelect label='Chief Complaints' options={opts.complaint} value={fl.complaint} disabled={dis} onChange={v=>set({complaint:v})}/>
   <MultiSelect label='Investigations' options={opts.investigation} value={fl.investigation} disabled={dis} onChange={v=>set({investigation:v})}/>
  </div>}
  <div className='flex flex-wrap items-center gap-3'>
   <button type='button' disabled={busy||dis} onClick={search} className='rounded bg-[#1976D2] px-5 py-2.5 text-[16px] font-medium text-white shadow-sm transition hover:brightness-110 disabled:opacity-50'>{busy?'Searching…':'Search'}</button>
   {(any||finderStore.result)&&<button type='button' onClick={clear} className='inline-flex items-center gap-1 text-[14px] text-[#1976D2] hover:underline'><X size={14}/> Clear</button>}
  </div>
 </section>;
}
