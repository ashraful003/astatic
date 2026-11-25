'use client';
// Patients → Patient List → Report: the patients found, as a table that can be printed or saved as a spreadsheet file.
import React from 'react';
import {Download,Printer} from 'lucide-react';

export type ReportRow={code:string;name:string;age:string;gender:string;phone:string;visits:string;last:string;matched:string};

const csvCell=(v:string)=>/[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v;
export function downloadPatientCsv(rows:ReportRow[]){
 const head=['#','Patient ID','Name','Age','Gender','Phone','Visits','Last visit','Matched'];
 const body=rows.map((r,i)=>[String(i+1),r.code,r.name,r.age,r.gender,r.phone,r.visits,r.last,r.matched].map(csvCell).join(','));
 const blob=new Blob(['﻿'+[head.join(','),...body].join('\r\n')],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);
 const a=document.createElement('a');a.href=url;a.download=`patient-list-${new Date().toISOString().slice(0,10)}.csv`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export default function PatientReport({rows,summary,onPrint}:{rows:ReportRow[];summary:string[];onPrint:()=>void}){
 return <section aria-label='Patient report' className='rounded-2xl border border-slate-100 bg-white'>
  <div className='flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-5'>
   <div><h3 className='text-lg font-semibold leading-tight'>Patient report</h3>
    <p className='mt-0.5 text-[13px] text-muted'>{rows.length} patient{rows.length===1?'':'s'}{summary.length?' matching:':' (everyone)'}</p>
    {summary.length>0&&<ul className='mt-2 flex flex-wrap gap-1.5'>{summary.map(s=><li key={s} className='rounded-full bg-slate-100 px-3 py-1 text-[12.5px] text-slate-700'>{s}</li>)}</ul>}</div>
   <div className='flex gap-2 no-print'><button type='button' className='btn-outline' disabled={!rows.length} onClick={()=>downloadPatientCsv(rows)}><Download size={15}/> Download CSV</button>
    <button type='button' className='btn-primary' disabled={!rows.length} onClick={onPrint}><Printer size={15}/> Print</button></div></div>
  {!rows.length?<p className='py-12 text-center text-sm text-muted'>No patients to report.</p>
  :<div className='max-h-[70vh] overflow-auto'><table className='w-full min-w-[760px] border-collapse text-[13.5px]'>
   <thead className='sticky top-0 bg-slate-50 text-left text-[11.5px] uppercase tracking-[.1em] text-muted'><tr>{['#','Patient ID','Name','Age / Sex','Phone','Visits','Last visit','Matched'].map(h=><th key={h} className='border-b border-slate-200 px-4 py-2.5 font-medium'>{h}</th>)}</tr></thead>
   <tbody>{rows.map((r,i)=><tr key={r.code+r.name+i} className='border-b border-slate-100 align-top hover:bg-slate-50'>
    <td className='px-4 py-2.5 tabular-nums text-muted'>{i+1}</td><td className='px-4 py-2.5 font-mono text-[12.5px]'>{r.code||'—'}</td><td className='px-4 py-2.5 font-medium text-slate-900'>{r.name}</td>
    <td className='px-4 py-2.5'>{[r.age&&`${r.age} yrs`,r.gender].filter(Boolean).join(' / ')||'—'}</td><td className='px-4 py-2.5'>{r.phone||'—'}</td>
    <td className='px-4 py-2.5 tabular-nums'>{r.visits||'—'}</td><td className='px-4 py-2.5'>{r.last||'—'}</td><td className='px-4 py-2.5 text-slate-700'>{r.matched||'—'}</td></tr>)}</tbody></table></div>}
 </section>;
}
