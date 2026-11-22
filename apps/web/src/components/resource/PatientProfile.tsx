'use client';
import React,{useMemo,useState} from 'react';
import {X,Filter,CalendarDays,Stethoscope,Pill,ClipboardList,FileCheck2,Image as ImageIcon,Receipt,UserRound,History,Megaphone} from 'lucide-react';
import {fmtValue,pretty,tone,fmtDate} from '@/lib/format';
import {Resource,Row} from '@/lib/meta';
import LinkedRecord from './LinkedRecord';
const ICON:Record<string,any>={Appointments:CalendarDays,Encounters:Stethoscope,Prescriptions:Pill,'Treatment plans':ClipboardList,Consents:FileCheck2,Files:ImageIcon,Invoices:Receipt};
const Chip=({s}:{s:string})=><span className={`status ${tone(s)}`}>{pretty(s)}</span>;
export default function PatientProfile({res,row,related,actions,onClose,onOpenRelated,onOpenCustomer,addNote}:{res:Resource;row:Row;related:any;actions:React.ReactNode;onClose:()=>void;onOpenCustomer?:()=>void;onOpenRelated:(resource:string,title:string)=>void;addNote?:React.ReactNode}){
 const SECTIONS:[string,string][]=[['Appointments','appointments'],['Encounters','encounters'],['Prescriptions','prescriptions'],['Treatment plans','treatmentplans'],['Consents','consents'],['Files','patientfiles'],['Invoices','invoices']];
 const got:any[]=related?.groups||[];const groups:any[]=SECTIONS.map(([label,resource])=>got.find(g=>g.label===label)||{label,resource,rows:[]});const [sel,setSel]=useState<string>('Overview');const [show,setShow]=useState<Record<string,boolean>>({});const [fo,setFo]=useState(false);
 const p=row.payload;
 const age=(()=>{const d=String(p.dateOfBirth||'').slice(0,10);if(!d)return '';const b=new Date(d+'T00:00');if(isNaN(+b))return '';return Math.floor((Date.now()-+b)/31557600000);})();
 const hasAllergy=!!p.allergies&&!/^\s*(none( known)?|no( known)?( allerg(y|ies))?|nil|n\/a|na|-+)\s*$/i.test(String(p.allergies));
 const tags=[...(hasAllergy?[{t:'Allergy: '+p.allergies,c:'bg-red-50 text-red-700'}]:[]),...(p.alerts?[{t:String(p.alerts),c:'bg-amber-50 text-amber-800'}]:[])];
 const cur=groups.find(g=>g.label===sel);
 const statuses=useMemo(()=>Array.from(new Set((cur?.rows||[]).map((x:any)=>x.status))) as string[],[cur]);
 const rows=(cur?.rows||[]).filter((x:any)=>!Object.values(show).some(Boolean)||show[x.status]);
 const inv=groups.find(g=>g.label==='Invoices');
 const nav=[{k:'Overview',icon:UserRound,n:0},...groups.map(g=>({k:g.label as string,icon:ICON[g.label]||ClipboardList,n:g.rows.length as number})),...(related?.link?[{k:'Sales & marketing',icon:Megaphone,n:0}]:[]),{k:'Activity',icon:History,n:(p.activity||[]).length as number}];
 return <div className='fixed inset-0 z-40 bg-slate-900/40 p-3 lg:p-6' onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <div role='dialog' aria-modal='true' aria-label={String(p.name||'Patient')} className='bg-white rounded-2xl shadow-2xl h-full max-w-[1280px] mx-auto flex flex-col overflow-hidden'>
   <div className='px-5 py-3 border-b border-slate-100 flex flex-wrap items-center gap-3'>
    <div className='min-w-0'><p className='text-xs text-gold uppercase tracking-widest'>Patient · {pretty(row.status)}</p><h3 className='font-semibold text-lg truncate'>{String(p.name||'')}{age!==''&&<span className='text-muted font-normal text-sm'> · {age} yrs{p.gender?` · ${p.gender}`:''}{p.patientCode?` · ${p.patientCode}`:''}</span>}</h3></div>
    <div className='ml-auto flex flex-wrap items-center gap-2'>{actions}<button className='icon-btn' aria-label='Close' onClick={onClose}><X size={18}/></button></div></div>
   <div className='flex-1 min-h-0 grid lg:grid-cols-[280px_220px_1fr] overflow-y-auto lg:overflow-hidden content-start'>
    <aside className='order-3 lg:order-none border-t lg:border-t-0 lg:border-r border-slate-100 p-5 lg:overflow-y-auto bg-slate-50/50'>
     <div className='flex flex-col items-center text-center'><span className='w-24 h-24 rounded-full bg-teal text-white grid place-items-center text-4xl font-semibold'>{String(p.name||'?')[0]}</span><p className='font-semibold mt-3'>{String(p.name||'')}</p><p className='text-[12px] text-green-700 flex items-center gap-1.5 mt-0.5'><span className='w-2 h-2 rounded-full bg-green-500'/>{pretty(row.status)}</p>
      {tags.length>0&&<div className='flex flex-wrap justify-center gap-1.5 mt-3'>{tags.map(t=><span key={t.t} className={`text-[11px] rounded-md px-2 py-0.5 ${t.c}`}>{t.t}</span>)}</div>}</div>
     <p className='text-[11px] tracking-[.14em] font-semibold text-gold mt-6 mb-2'>DETAILS</p>
     <dl className='space-y-3'>{res.fields.filter(f=>!['alerts','allergies','customerId','medicalHistory'].includes(f.key)&&p[f.key]!==undefined&&p[f.key]!=='').map(f=><div key={f.key} className='border-b border-slate-100 pb-2'><dt className='text-[11px] text-muted'>{f.label}</dt><dd className='text-sm break-words'>{fmtValue(f,p[f.key])}</dd></div>)}
      <div className='border-b border-slate-100 pb-2'><dt className='text-[11px] text-muted'>Registered</dt><dd className='text-sm'>{fmtDate(row.created_at)}</dd></div></dl>
    </aside>
    <nav className='order-1 lg:order-none border-b lg:border-b-0 lg:border-r border-slate-100 p-3 lg:overflow-y-auto flex lg:block gap-1 overflow-x-auto' aria-label='Patient sections'>{nav.map(n=>{const I=n.icon;const on=sel===n.k;return <button key={n.k} onClick={()=>{setSel(n.k);setFo(false);setShow({});}} className={`shrink-0 lg:w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm lg:mb-0.5 text-left transition whitespace-nowrap ${on?'bg-teal/10 text-teal font-semibold border-l-[3px] border-gold':'text-ink hover:bg-slate-50'}`}><I size={15} className='shrink-0'/><span className='flex-1 truncate'>{n.k}</span>{n.n>0&&<span className='text-[11px] rounded-md bg-teal/10 text-teal px-1.5 tabular-nums'>{n.n}</span>}</button>;})}</nav>
    <section className='order-2 lg:order-none p-5 lg:overflow-y-auto min-w-0'>
     {sel==='Overview'&&<div className='space-y-5'>
      <div className='grid sm:grid-cols-3 gap-3'>{([['Visits',groups.find(g=>g.label==='Appointments')?.rows.length||0],['Clinical records',groups.find(g=>g.label==='Encounters')?.rows.length||0],['Invoices',inv?.rows.length||0]] as [string,number][]).map(([l,v])=><div key={l} className='rounded-xl border border-slate-100 p-4'><p className='text-[11px] text-muted'>{l}</p><p className='text-2xl font-semibold mt-1'>{v}</p></div>)}</div>
      {p.medicalHistory&&<div><p className='text-[11px] tracking-[.14em] font-semibold text-gold mb-1'>MEDICAL HISTORY</p><p className='text-sm whitespace-pre-wrap rounded-xl bg-slate-50 p-3'>{String(p.medicalHistory)}</p></div>}
      <div><p className='text-[11px] tracking-[.14em] font-semibold text-gold mb-2'>LATEST</p>{groups.every((g:any)=>g.rows.length===0)?<p className='text-sm text-muted'>Nothing recorded for this patient yet.</p>:groups.filter(g=>g.rows.length).map(g=><button key={g.label} onClick={()=>setSel(g.label)} className='w-full flex items-center justify-between gap-3 py-2.5 border-b border-slate-100 text-sm text-left hover:bg-cream/30'><span><b>{g.label}</b> <span className='text-muted text-xs'>{g.rows[0].title}{g.rows[0].summary?` · ${g.rows[0].summary}`:''}</span></span><Chip s={g.rows[0].status}/></button>)}</div>
      {addNote}</div>}
     {cur&&<div>
      <div className='flex items-center justify-between mb-3 relative'><h4 className='font-semibold'>{cur.label} <span className='text-muted font-normal text-sm'>({rows.length})</span></h4>
       <button className={`icon-btn ${fo||Object.values(show).some(Boolean)?'!bg-teal !text-white':''}`} aria-label='Filter' onClick={()=>setFo(!fo)}><Filter size={16}/></button>
       {fo&&<div className='absolute right-0 top-9 z-10 w-56 rounded-xl border border-slate-100 bg-white shadow-xl p-4'><p className='text-sm font-semibold mb-2'>Filter by</p><p className='text-[11px] text-muted mb-1'>Status</p>{statuses.map(s=><label key={s} className='flex items-center gap-2 text-sm py-1 cursor-pointer'><input type='checkbox' checked={!!show[s]} onChange={e=>setShow({...show,[s]:e.target.checked})}/>{pretty(s)}</label>)}{statuses.length===0&&<p className='text-xs text-muted'>Nothing to filter</p>}<button className='text-[12px] text-teal mt-2' onClick={()=>setShow({})}>Clear all</button></div>}</div>
      {rows.length===0?<p className='text-sm text-muted'>No {cur.label.toLowerCase()} yet.</p>:rows.map((x:any)=><button key={x.id} onClick={()=>onOpenRelated(cur.resource,x.title)} className='w-full text-left flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-4 py-3 mb-2 hover:border-gold hover:bg-cream/30 transition'><span className='min-w-0'><b className='text-sm block truncate'>{x.title}</b><span className='text-xs text-muted block truncate'>{x.summary}</span></span><Chip s={x.status}/></button>)}</div>}
     {sel==='Sales & marketing'&&<div><LinkedRecord kind='customer' link={related?.link} onOpen={()=>onOpenCustomer?.()}/><p className='text-[12.5px] text-muted'>Invoices and visits for this person are under their own sections on the left. Tags, VIP and message permission are managed on the customer record.</p></div>}
     {sel==='Activity'&&<div>{(p.activity||[]).length===0?<p className='text-sm text-muted'>No activity yet.</p>:<ol className='border-l border-slate-200 ml-2 space-y-4'>{p.activity.map((a:any,i:number)=><li key={i} className='pl-4 relative'><span className='absolute -left-[5px] top-1.5 w-2 h-2 rounded-full bg-gold'/><p className='text-sm font-medium'>{a.action}</p>{a.note&&<p className='text-sm text-muted'>{a.note}</p>}<p className='text-[11px] text-muted'>{fmtDate(a.at)} · {a.by}</p></li>)}</ol>}{addNote}</div>}
    </section>
   </div></div></div>;
}
