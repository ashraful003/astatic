'use client';
// Claim detail (/claims/view?id=): the submissions & acknowledgements timeline, the claim summary card
// (insurer, claim + invoice payment status, billed / paid / outstanding) and the insurer status stage.
import React,{useCallback,useEffect,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {ArrowLeft,ChevronDown,History,MoreVertical,ShieldCheck} from 'lucide-react';
import {api} from '@/lib/api';
import {money,fmtDate,pretty} from '@/lib/format';
import {useMeta,Row} from '@/lib/meta';
import {useToast} from '../ui';
import {act,InputModal} from '../pabau/kit';

const n=(v:any)=>Number(v)||0;
const STAGE:Record<string,string>={draft:'Not submitted',submitted:'Claim submitted',approved:'Approved by insurer',paid:'Received by insurer',rejected:'Rejected by insurer'};
const TONE:Record<string,string>={paid:'bg-emerald-50 text-emerald-700',approved:'bg-sky-50 text-sky-700',submitted:'bg-amber-50 text-amber-700',rejected:'bg-red-50 text-red-600',draft:'bg-slate-100 text-slate-600'};
const Pill=({s,label}:{s:string;label?:string})=><span className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-[13px] font-semibold capitalize ${TONE[s]||'bg-slate-100 text-slate-600'}`}>{label||pretty(s)}</span>;
const when=(v:any)=>{const d=new Date(String(v||''));return isNaN(d.getTime())?'—':d.toLocaleString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});};
type Act={key:string;label:string;fields:{key:string;label:string;type?:'text'|'textarea'|'number'|'date';required?:boolean}[]};
const ACTS:Record<string,Act[]>={draft:[{key:'submit',label:'Submit claim',fields:[{key:'submittedOn',label:'Submitted on',type:'date',required:true},{key:'reference',label:'Insurer reference'}]}],
 submitted:[{key:'approve',label:'Mark approved',fields:[{key:'approvedAmount',label:'Approved amount',type:'number',required:true}]},{key:'paid',label:'Remittance received',fields:[{key:'paidAmount',label:'Amount paid',type:'number',required:true}]},{key:'reject',label:'Mark rejected',fields:[{key:'notes',label:'Why was it rejected?',type:'textarea',required:true}]}],
 approved:[{key:'paid',label:'Remittance received',fields:[{key:'paidAmount',label:'Amount paid',type:'number',required:true}]}]};

export default function ClaimDetail(){
 const sp=useSearchParams();const id=sp.get('id')||'';const router=useRouter();const meta=useMeta();const toast=useToast();
 const [c,setC]=useState<Row|null>(null);const [inv,setInv]=useState<Row|null>(null);const [err,setErr]=useState('');
 const [open,setOpen]=useState<Record<number,boolean>>({});const [menu,setMenu]=useState(false);const [hist,setHist]=useState(false);const [doing,setDoing]=useState<Act|null>(null);
 const load=useCallback(async()=>{try{const r:any=await api(`/modules/claims/${id}`);const row:Row=r.data||r;setC(row);
  if(row.payload.invoiceNo){const q:any=await api(`/modules/invoices?q=${encodeURIComponent(String(row.payload.invoiceNo))}&limit=5`).catch(()=>({data:[]}));setInv((q.data||[]).find((x:Row)=>x.payload.invoiceNo===row.payload.invoiceNo)||null);}}
  catch(e:any){setErr(e.message);}},[id]);// eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{if(id)load();},[id,load]);
 useEffect(()=>{if(!menu)return;const x=()=>setMenu(false);window.addEventListener('click',x);return()=>window.removeEventListener('click',x);},[menu]);
 if(!id)return <p className='p-6 text-slate-500'>No claim was chosen.</p>;
 if(err)return <p role='alert' className='m-6 rounded-xl bg-red-50 p-4 text-red-600'>{err}</p>;
 if(!c)return <div className='h-96 animate-pulse rounded-2xl bg-white'/>;
 const p=c.payload;const activity:any[]=Array.isArray(p.activity)?p.activity:[];
 const steps=activity.filter(a=>/created|submit|approv|paid|remittance|reject/i.test(String(a.action))).slice().sort((a,b)=>String(b.at).localeCompare(String(a.at)));
 const stepLabel=(a:any)=>{const t=String(a.action);return /remittance|paid/i.test(t)?['Received by insurer','Remittance']:/approv/i.test(t)?['Approved by insurer','Acknowledgement']:/reject/i.test(t)?['Rejected by insurer','Acknowledgement']:/submit/i.test(t)?['Claim submitted','Submission']:['Claim created','Draft'];};
 const billed=n(p.claimAmount),paid=n(p.paidAmount);const since=steps[0]?.at||c.created_at;
 const acts=(ACTS[c.status]||[]).filter(()=>meta.can('claims','edit'));
 return <div className='-m-4 min-h-screen bg-[#F6F8FB] md:-m-8'>
  <div className='flex items-center gap-4 bg-[#0F1B2D] px-6 py-4 text-white'><button type='button' aria-label='Back' onClick={()=>router.back()} className='grid h-11 w-11 place-items-center rounded-lg bg-white/10 hover:bg-white/20'><ArrowLeft size={19}/></button><p className='text-[18px] font-semibold'>Claim <span className='ml-1 text-[14px] font-normal text-white/60'>· {p.patient}</span></p></div>
  <div className='mx-auto max-w-[1420px] px-4 py-6 md:px-8'>
   <div className='flex flex-wrap items-center gap-3'>
    <span className='grid h-11 w-11 place-items-center rounded-full bg-sky-50 text-[#1976D2]'><ShieldCheck size={21}/></span>
    <h1 className='text-[30px] font-bold text-slate-900'>Claim #{p.reference||p.invoiceNo||c.id.slice(0,8)}</h1>
    <Pill s={c.status} label={`● ${pretty(c.status)}`}/><span className='text-[14.5px] text-slate-600'>{STAGE[c.status]}</span>
    <div className='ml-auto flex gap-2'>
     <button type='button' aria-label='Claim history' onClick={()=>setHist(h=>!h)} className='grid h-12 w-12 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'><History size={19}/></button>
     <div className='relative'><button type='button' aria-label='Claim actions' onClick={e=>{e.stopPropagation();setMenu(m=>!m);}} className='grid h-12 w-12 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'><MoreVertical size={19}/></button>
      {menu&&<div className='absolute right-0 z-20 mt-1 w-56 rounded-xl border border-slate-200 bg-white py-1 shadow-xl'>{acts.length?acts.map(a=><button key={a.key} type='button' onClick={()=>setDoing(a)} className={`block w-full px-4 py-2.5 text-left text-[14px] hover:bg-slate-50 ${a.key==='reject'?'text-red-600':''}`}>{a.label}</button>):<p className='px-4 py-2.5 text-[13px] text-slate-500'>Nothing more to do on this claim.</p>}
       <button type='button' onClick={()=>router.push(`/module/more/claims?edit=${c.id}`)} className='block w-full border-t border-slate-100 px-4 py-2.5 text-left text-[14px] hover:bg-slate-50'>Edit claim</button></div>}</div></div></div>

   <div className='mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_460px]'>
    <div className='space-y-6'>
     <section className='rounded-2xl border border-slate-200 bg-white p-7'><h2 className='text-[20px] font-semibold text-slate-900'>Submissions &amp; Acknowledgements</h2>
      {!steps.length?<p className='mt-4 text-[14px] text-slate-500'>Nothing has been sent to the insurer yet.</p>:
      <ol className='relative mt-6 space-y-6'>{steps.map((a,i)=>{const [t,s]=stepLabel(a);return <li key={i} className='relative pl-11'>
       {i<steps.length-1&&<span className='absolute left-[7px] top-5 h-[calc(100%+12px)] w-px bg-slate-200'/>}
       <span className={`absolute left-0 top-1 grid h-4 w-4 place-items-center rounded-full ${/reject/i.test(t)?'bg-red-100':'bg-emerald-100'}`}><span className={`h-2 w-2 rounded-full ${/reject/i.test(t)?'bg-red-500':'bg-emerald-500'}`}/></span>
       <p className='text-[15px] text-slate-600'>{when(a.at)}</p><p className='mt-2 text-[16px] font-semibold text-slate-900'>{t}</p><p className='mt-1 text-[14.5px] text-slate-600'>{s}</p>
       <div className='mt-3 rounded-xl border border-slate-200'><button type='button' aria-expanded={!!open[i]} onClick={()=>setOpen(o=>({...o,[i]:!o[i]}))} className='flex w-full items-center justify-between px-5 py-4 text-left text-[16px] text-slate-800'>View messages<ChevronDown size={17} className={open[i]?'rotate-180':''}/></button>
        {open[i]&&<div className='border-t border-slate-100 px-5 py-4 text-[14px] text-slate-600'><p><b className='text-slate-800'>{a.action}</b>{a.note?` — ${a.note}`:''}</p><p className='mt-1 text-[12.5px] text-slate-400'>By {String(a.by||'system').split('@')[0]}</p></div>}</div></li>;})}</ol>}</section>
     <section className='rounded-2xl border border-slate-200 bg-white p-7'><h2 className='text-[20px] font-semibold text-slate-900'>Insurer status</h2>
      <div className='mt-4'><Pill s={c.status} label={STAGE[c.status]}/></div><p className='mt-3 text-[15px] text-slate-600'>In this stage since {fmtDate(String(since).slice(0,10))}</p>
      {p.notes&&<p className='mt-3 rounded-lg bg-slate-50 p-3 text-[14px] text-slate-700'>{p.notes}</p>}</section>
     {hist&&<section className='rounded-2xl border border-slate-200 bg-white p-7'><h2 className='text-[18px] font-semibold'>History</h2><ul className='mt-3 divide-y divide-slate-100'>{activity.slice().reverse().map((a,i)=><li key={i} className='py-2.5 text-[14px]'><b>{a.action}</b>{a.note?<span className='text-slate-600'> — {a.note}</span>:null}<p className='text-[12.5px] text-slate-500'>{when(a.at)} · {String(a.by||'system').split('@')[0]}</p></li>)}</ul></section>}
    </div>
    <aside className='h-fit rounded-2xl border border-slate-200 bg-white p-7'><h2 className='text-[20px] font-semibold text-slate-900'>Claim summary</h2>
     <p className='mt-5 text-[16px] font-semibold text-slate-800'>{p.insurer}</p>{p.policyNo&&<p className='text-[13.5px] text-slate-500'>Policy {p.policyNo}</p>}
     <dl className='mt-5 space-y-4 text-[16px]'>
      <div className='flex items-center justify-between'><dt className='text-slate-700'>Claim status</dt><dd><Pill s={c.status}/></dd></div>
      <div className='flex items-center justify-between'><dt className='text-slate-700'>Invoice payment status</dt><dd>{inv?<Pill s={inv.status==='paid'?'paid':n(inv.payload.balance)>0?'submitted':'draft'} label={pretty(inv.status)}/>:<span className='text-slate-400'>—</span>}</dd></div>
      <div className='flex justify-between pt-2'><dt className='text-slate-700'>Total billed</dt><dd className='font-semibold tabular-nums'>{money(billed)}</dd></div>
      {n(p.approvedAmount)>0&&<div className='flex justify-between'><dt className='text-slate-700'>Approved</dt><dd className='font-semibold tabular-nums'>{money(p.approvedAmount)}</dd></div>}
      <div className='flex justify-between'><dt className='text-slate-700'>Recorded payment</dt><dd className='font-semibold tabular-nums'>{money(paid)}</dd></div>
      <div className='flex justify-between'><dt className='text-slate-700'>Outstanding</dt><dd className={`font-semibold tabular-nums ${billed-paid>0?'text-red-600':''}`}>{money(Math.max(0,billed-paid))}</dd></div></dl>
     {p.reference&&<p className='mt-5 break-all text-[14.5px] text-slate-600'>Insurer reference {p.reference}</p>}
     {p.invoiceNo&&<p className='mt-1 text-[14.5px] text-slate-600'>Invoice {p.invoiceNo}</p>}
     <button type='button' onClick={()=>router.push(`/module/more/claims?q=${encodeURIComponent(String(p.patient||''))}`)} className='mt-5 rounded-full border border-slate-300 px-5 py-2.5 text-[16px] font-medium text-slate-800 hover:bg-slate-50'>View claim</button></aside>
   </div></div>
  {doing&&<InputModal title={doing.label} fields={doing.fields} confirm={doing.label} onClose={()=>setDoing(null)} onSubmit={async v=>{await act('claims',c.id,doing.key,v);toast.push('ok','Claim updated');setDoing(null);await load();}}/>}
 </div>;
}
