'use client';
import React from 'react';
import {ArrowRight,UserPlus,Stethoscope,Megaphone} from 'lucide-react';
import {pretty,tone} from '@/lib/format';
export type Linked={resource:string;id:string;title:string;status:string;details:{label:string;value:string}[]};
/** The same person seen from the other side: a Customer (sales, marketing) is linked to a Patient (clinical record). */
export default function LinkedRecord({kind,link,linkable,onOpen,onCreate}:{kind:'patient'|'customer';link?:Linked|null;linkable?:boolean;onOpen:()=>void;onCreate?:()=>void}){
 const P=kind==='patient';const I=P?Stethoscope:Megaphone;
 const title=P?'Patient record':'Sales & marketing';
 if(!link)return <div className='rounded-2xl border border-dashed border-slate-200 p-4 mb-4 flex flex-wrap items-center gap-3'>
  <span className='w-10 h-10 rounded-full bg-slate-100 text-slate-400 grid place-items-center'><I size={18}/></span>
  <div className='min-w-0 flex-1'><p className='text-sm font-semibold'>{title}</p><p className='text-[12.5px] text-muted'>{P?'Not a patient yet. Register them to keep medical history, visits and prescriptions.':'No customer profile is linked to this patient.'}</p></div>
  {P&&linkable&&onCreate&&<button className='btn-primary !py-2' onClick={onCreate}><UserPlus size={14}/> Register as patient</button>}</div>;
 return <div className='rounded-2xl border border-slate-100 bg-slate-50/60 p-4 mb-4'>
  <div className='flex flex-wrap items-center gap-3'>
   <span className='w-10 h-10 rounded-full bg-teal text-white grid place-items-center'><I size={18}/></span>
   <div className='min-w-0 flex-1'><p className='text-[11px] tracking-[.14em] font-semibold text-gold'>{title.toUpperCase()}</p><p className='text-sm font-semibold truncate'>{link.title} <span className={`status ${tone(link.status)} ml-1`}>{pretty(link.status)}</span></p></div>
   <button className='btn-outline !py-1.5' onClick={onOpen}>{P?'Open patient':'Open customer'} <ArrowRight size={14}/></button></div>
  {link.details.length>0&&<dl className='grid sm:grid-cols-2 gap-x-6 gap-y-2 mt-3 text-sm'>{link.details.map(d=><div key={d.label}><dt className='text-[11px] text-muted'>{d.label}</dt><dd className='break-words'>{d.value}</dd></div>)}</dl>}
 </div>;
}
