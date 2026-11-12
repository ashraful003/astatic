'use client';
import {useEffect,useState} from 'react';import Shell from '@/components/Shell';import {api} from '@/lib/api';import {useMeta} from '@/lib/meta';import {money,downloadCsv} from '@/lib/format';import {Download,Printer,RefreshCw,FileSpreadsheet} from 'lucide-react';
const REPORTS:[string,string,string][]=[['daily','Daily','invoices'],['monthly','Monthly','invoices'],['yearly','Yearly','invoices'],['marketing','Marketing','campaigns'],['crm','CRM','leads'],['clinic','Clinic operations','appointments'],['finance','Finance','invoices'],['inventory','Inventory','products'],['branch-comparison','Branch comparison','branches']];
export default function Reports(){
 const meta=useMeta();const [type,setType]=useState('daily');const [from,setFrom]=useState(()=>new Date(Date.now()-60*864e5).toISOString().slice(0,10));const [to,setTo]=useState(()=>new Date().toISOString().slice(0,10));
 const [source,setSource]=useState('');const [doctor,setDoctor]=useState('');const [r,setR]=useState<any>(null);const [err,setErr]=useState('');const [loading,setLoading]=useState(false);
 const run=()=>{setLoading(true);setErr('');const u=new URLSearchParams({from,to});if(source)u.set('source',source);if(doctor)u.set('doctor',doctor);api(`/system/reports/${type}?${u}`).then(setR).catch(e=>{setErr(e.message);setR(null)}).finally(()=>setLoading(false))};
 useEffect(()=>{if(meta.loaded)run()},[type,meta.loaded]); // eslint-disable-line
 const fmt=(c:any,v:any)=>c.type==='money'?money(v):c.type==='percent'?`${v}%`:v??'—';
 const exportCsv=(name:string)=>r&&downloadCsv(name,r.columns,r.rows);
 const allowed=REPORTS.filter(x=>meta.can(x[2],'view'));
 return <Shell title='Reports & Analytics'>
  <div className='no-print mb-5'><p className='text-xs uppercase tracking-widest text-gold'>Business intelligence</p><h2 className='text-2xl font-semibold mt-1'>Report Center</h2></div>
  <div className='flex flex-wrap gap-2 mb-5 no-print' role='tablist'>{allowed.map(([k,l])=><button key={k} role='tab' aria-selected={type===k} onClick={()=>setType(k)} className={`sub-pill ${type===k?'selected':''}`}>{l}</button>)}</div>
  <div className='panel mb-5 no-print'><div className='grid md:grid-cols-5 gap-3 items-end'>
   <div><label className='label'>From</label><input type='date' className='field' value={from} onChange={e=>setFrom(e.target.value)}/></div><div><label className='label'>To</label><input type='date' className='field' value={to} onChange={e=>setTo(e.target.value)}/></div>
   {type==='crm'&&<div><label className='label'>Source</label><input className='field' placeholder='e.g. Facebook' value={source} onChange={e=>setSource(e.target.value)}/></div>}{type==='clinic'&&<div><label className='label'>Doctor</label><input className='field' value={doctor} onChange={e=>setDoctor(e.target.value)}/></div>}
   <div className='flex gap-2 md:col-span-2 flex-wrap'><button className='btn-primary' onClick={run}><RefreshCw size={14}/> Generate</button><button className='btn-outline' disabled={!r} onClick={()=>exportCsv(`revere-${type}-report.csv`)}><Download size={14}/> Export CSV</button><button className='btn-outline' disabled={!r} onClick={()=>exportCsv(`revere-${type}-report.xls.csv`)}><FileSpreadsheet size={14}/> Export Excel</button><button className='btn-outline' disabled={!r} onClick={()=>window.print()}><Printer size={14}/> Print / PDF</button></div></div></div>
  {err&&<div className='bg-red-50 text-red-700 rounded-xl p-3 text-sm mb-4' role='alert'>{err}</div>}
  {loading&&<div className='panel text-muted'>Generating…</div>}
  {r&&!loading&&<div className='space-y-5'><div><h3 className='text-xl font-semibold'>{r.title}</h3><p className='text-xs text-muted'>{from} → {to} · generated {new Date().toLocaleString()}</p></div>
   <div className='grid grid-cols-2 xl:grid-cols-6 gap-3'>{r.summary.map((s:any)=><div className='stat' key={s.label}><span>{s.label}</span><b className='!text-lg'>{typeof s.value==='number'&&/(Spend|revenue|Invoice|Collected|Pending|Refund|Expenses|Net|value|CPL)/i.test(s.label)?money(s.value):s.value}</b></div>)}</div>
   <div className='panel overflow-x-auto'><table className='w-full min-w-[640px]'><thead><tr>{r.columns.map((c:any)=><th key={c.key} className={c.type?'text-right':'text-left'}>{c.label}</th>)}</tr></thead><tbody>{r.rows.length===0?<tr><td colSpan={r.columns.length} className='text-center text-muted py-10'>No data in this period.</td></tr>:r.rows.map((row:any,i:number)=><tr key={i}>{r.columns.map((c:any)=><td key={c.key} className={c.type?'text-right':''}>{fmt(c,row[c.key])}</td>)}</tr>)}</tbody></table></div>
   <div className='panel'><h4 className='font-semibold text-sm mb-2'>Definitions & assumptions</h4><ul className='list-disc pl-5 text-xs text-muted space-y-1'>{r.definitions.map((d:string)=><li key={d}>{d}</li>)}</ul></div></div>}
 </Shell>;
}
