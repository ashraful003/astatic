'use client';
// Client card profile icons → Leads popover (open / closed, won / lost) and Visibility & ownership.
import React,{useEffect,useState} from 'react';
import Link from 'next/link';
import {CalendarDays,ChevronDown,Globe,MapPin,Shield,Stethoscope,Target,Users,X} from 'lucide-react';
import {api} from '@/lib/api';
import {money} from '@/lib/format';
import {useToast} from '../ui';

type Any=Record<string,any>;
const ini=(s:string)=>String(s||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();

export function LeadsButton({patient}:{patient:Any}){
 const [open,setOpen]=useState(false);const [leads,setLeads]=useState<Any[]|null>(null);
 useEffect(()=>{if(!patient.id)return;api<{leads:Any[]}>(`/modules/patients/${patient.id}/leads`).then(r=>setLeads(r.leads)).catch(()=>setLeads([]));},[patient.id]);
 useEffect(()=>{if(!open)return;const c=()=>setOpen(false);window.addEventListener('click',c);return()=>window.removeEventListener('click',c);},[open]);
 const l=leads||[];const openL=l.filter(x=>!['converted','lost'].includes(x.status));const closed=l.filter(x=>['converted','lost'].includes(x.status));
 const won=closed.filter(x=>x.status==='converted'),lost=closed.filter(x=>x.status==='lost');const pc=(n:number)=>closed.length?Math.round(n/closed.length*100):0;const sum=(a:Any[])=>a.reduce((s,x)=>s+x.value,0);
 const Item=({x}:{x:Any})=><Link href={`/leads/view?id=${x.id}`} className='block rounded-xl border border-slate-200 px-3.5 py-2.5 hover:border-slate-300'><p className='flex justify-between gap-2'><span className='text-[15px] font-medium text-[#1976D2]'>{x.name}</span>{x.status==='converted'?<span className='text-[12.5px] font-bold text-green-600'>WON</span>:x.status==='lost'?<span className='text-[12.5px] font-bold text-red-600'>LOST</span>:null}</p><p className='mt-1 flex items-center gap-2 text-[14px]'><span className='grid h-5 w-5 place-items-center rounded-full bg-[#28393F] text-[8.5px] font-semibold text-white'>{ini(x.owner||'?')}</span>{money(x.value)}</p></Link>;
 return <div className='relative' onClick={e=>e.stopPropagation()}>
  <button type='button' aria-label='Leads' title='Leads' aria-expanded={open} onClick={()=>setOpen(v=>!v)} className='relative rounded-lg p-1.5 hover:bg-slate-100'><Target size={16}/>{!!l.length&&<span className='absolute -bottom-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#E0245E] px-1 text-[10px] font-bold text-white'>{l.length}</span>}</button>
  {open&&<div role='dialog' aria-label='Leads' className='absolute left-0 top-full z-40 mt-2 w-[380px] rounded-xl border border-slate-200 bg-white text-left text-slate-800 shadow-2xl'>
   <p className='border-b border-slate-100 px-4 py-3 text-[16px] font-semibold'>Leads</p>
   <div className='max-h-[420px] space-y-3 overflow-y-auto px-4 py-3'>
    <p className='flex items-center gap-2 text-[15px] font-medium'>Open Leads <span className='grid h-5 min-w-5 place-items-center rounded-full bg-[#1976D2] px-1.5 text-[11px] font-bold text-white'>{openL.length}</span></p>{openL.map(x=><Item key={x.id} x={x}/>)}
    <p className='flex items-center gap-2 text-[15px] font-medium'>Closed Leads <span className='grid h-5 min-w-5 place-items-center rounded-full bg-[#1976D2] px-1.5 text-[11px] font-bold text-white'>{closed.length}</span></p>{closed.map(x=><Item key={x.id} x={x}/>)}
    {leads&&!l.length&&<p className='text-[13.5px] text-slate-500'>No leads for this client.</p>}
   </div>
   <div className='border-t border-slate-100 px-4 pb-3 pt-3'><div className='mb-3 flex h-1.5 overflow-hidden rounded-full bg-slate-200'><span className='bg-green-500' style={{width:`${pc(won.length)}%`}}/><span className='bg-red-500' style={{width:`${pc(lost.length)}%`}}/></div>
    <p className='grid grid-cols-[1fr_40px_50px_80px] text-[14px]'><span className='font-semibold text-green-600'>Won</span><span className='text-right'>{won.length}</span><span className='text-right'>{pc(won.length)}%</span><span className='text-right tabular-nums'>{money(sum(won))}</span></p>
    <p className='mt-1.5 grid grid-cols-[1fr_40px_50px_80px] text-[14px]'><span className='font-semibold text-red-600'>Lost</span><span className='text-right'>{lost.length}</span><span className='text-right'>{pc(lost.length)}%</span><span className='text-right tabular-nums'>{money(sum(lost))}</span></p></div>
  </div>}
 </div>;
}

const RULES:[string,string,string,any][]=[['owners','Owners Only','Only the owner and admins can see and edit this client.',Shield],['team','Default Team','Users in the same team and admins can see and edit details.',Users],['appointment','Anyone with appointment','All users who have booked an appointment with this client.',CalendarDays],['location','This location only','All users who have access to this client’s location.',MapPin],['clinicians','Healthcare Professionals','All clinicians (healthcare professionals) in your company can see this client.',Stethoscope],['everyone','Everyone','Everyone in the clinic can see this client.',Globe]];
export function VisibilityDialog({patient,onClose,onSaved}:{patient:Any;onClose:()=>void;onSaved:()=>void}){
 const toast=useToast();const [d,setD]=useState<Any|null>(null);const [v,setV]=useState<Any|null>(null);const [busy,setBusy]=useState(false);const [err,setErr]=useState('');const [sec,setSec]=useState(false);
 useEffect(()=>{api<Any>(`/modules/patients/${patient.id}/visibility`).then(r=>{setD(r);setV(r.visibility);}).catch(e=>setErr(e.message));},[patient.id]);
 const dirty=!!d&&JSON.stringify(v)!==JSON.stringify(d.visibility);
 const save=async()=>{setBusy(true);setErr('');try{const r=await api<Any>(`/modules/patients/${patient.id}/visibility`,{method:'PUT',body:JSON.stringify(v)});setD(r);setV(r.visibility);toast.push('ok','Visibility & ownership saved');onSaved();onClose();}catch(e:any){setErr(e.message);}finally{setBusy(false);}};
 const box='flex h-12 w-full items-center rounded-lg border border-slate-200 bg-white px-4 text-[15px] outline-none focus:border-[#1976D2]';
 return <div className='fixed inset-0 z-[85] grid place-items-center bg-slate-900/40 p-4' onClick={onClose}><div role='dialog' aria-label='Visibility & ownership' onClick={e=>e.stopPropagation()} className='flex max-h-[calc(92vh/var(--z))] w-full max-w-[980px] flex-col rounded-2xl bg-white shadow-2xl'>
  <div className='flex items-start justify-between border-b border-slate-100 px-8 py-6'><div><h3 className='text-[21px] font-semibold'>Visibility &amp; ownership</h3><p className='mt-1.5 text-[15px] text-slate-600'>Control who can see and edit this client record, and assign the team members responsible.</p></div><button type='button' aria-label='Close' onClick={onClose} className='grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100'><X size={19}/></button></div>
  {!v||!d?<p className='p-10 text-center text-slate-500'>{err||'Loading…'}</p>:<div className='grid min-h-0 flex-1 overflow-y-auto md:grid-cols-2'>
   <div className='border-slate-100 px-8 py-6 md:border-r'><p className='mb-3 text-[13px] font-semibold uppercase tracking-wider text-slate-600'>Who can see this client</p>
    <div className='space-y-3' role='radiogroup'>{RULES.map(([k,l,desc,I])=><button key={k} type='button' role='radio' aria-checked={v.rule===k} disabled={!d.canEdit} onClick={()=>setV({...v,rule:k})} className={`flex w-full gap-4 rounded-xl border p-4 text-left ${v.rule===k?'border-[#1976D2] bg-[#F3F8FD] ring-1 ring-[#1976D2]':'border-slate-200 hover:border-slate-300'}`}><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg border ${v.rule===k?'border-[#1976D2] text-[#1976D2]':'border-slate-200 text-slate-600'}`}><I size={18}/></span><span><span className='block text-[16px] font-semibold text-slate-900'>{l}</span><span className='mt-0.5 block text-[14px] text-slate-600'>{desc}</span></span></button>)}</div></div>
   <div className='px-8 py-6'><p className='mb-3 text-[13px] font-semibold uppercase tracking-wider text-slate-600'>Details &amp; assignment</p>
    <label className='mb-1.5 block text-[15px] font-semibold' htmlFor='vo-loc'>Location</label><select id='vo-loc' data-native disabled={!d.canEdit} value={v.location} onChange={e=>setV({...v,location:e.target.value})} className={box}><option value=''>— Choose location —</option>{d.branches.map((b:string)=><option key={b}>{b}</option>)}</select><p className='mb-5 mt-1.5 text-[13.5px] text-slate-500'>The client&apos;s primary visited location.</p>
    <label className='mb-1.5 block text-[15px] font-semibold' htmlFor='vo-own'>Primary owner</label><select id='vo-own' data-native disabled={!d.canEdit} value={v.primaryOwner} onChange={e=>setV({...v,primaryOwner:e.target.value,secondaryOwners:v.secondaryOwners.filter((x:string)=>x!==e.target.value)})} className={box}><option value=''>— Choose owner —</option>{[...new Set([...d.staff,v.primaryOwner].filter(Boolean))].map((s:any)=><option key={s}>{s}</option>)}</select><p className='mb-5 mt-1.5 text-[13.5px] text-slate-500'>The main point of contact for this client.</p>
    <p className='mb-1.5 text-[15px] font-semibold'>Secondary owners</p><div className='relative'><button type='button' disabled={!d.canEdit} aria-expanded={sec} onClick={()=>setSec(s=>!s)} className={`${box} justify-between text-left`}><span className={v.secondaryOwners.length?'truncate':'text-slate-500'}>{v.secondaryOwners.length?v.secondaryOwners.join(', '):'Choose secondary owners'}</span><ChevronDown size={16}/></button>
     {sec&&<ul className='mt-1 max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1'>{d.staff.filter((s:string)=>s!==v.primaryOwner).map((s:string)=><li key={s}><label className='flex cursor-pointer items-center gap-2.5 px-3 py-2 text-[14.5px] hover:bg-slate-50'><input type='checkbox' checked={v.secondaryOwners.includes(s)} onChange={e=>setV({...v,secondaryOwners:e.target.checked?[...v.secondaryOwners,s]:v.secondaryOwners.filter((x:string)=>x!==s)})} className='h-4 w-4 accent-[#1976D2]'/>{s}</label></li>)}</ul>}</div>
    <p className='mt-1.5 text-[13.5px] text-slate-500'>Extra staff who keep access to this client whatever the visibility rule above is.</p>
    {err&&<p role='alert' className='mt-4 rounded-lg bg-red-50 p-2.5 text-[13.5px] text-red-600'>{err}</p>}
   </div></div>}
  <div className='flex items-center justify-end gap-3 border-t border-slate-100 px-8 py-4'><span className='text-[14px] text-slate-500'>{dirty?'Unsaved changes':'All saved'}</span><button type='button' onClick={onClose} className='h-11 rounded-full border border-slate-200 px-5 text-[15px] font-semibold hover:bg-slate-50'>Cancel</button><button type='button' disabled={!dirty||busy||!d?.canEdit} onClick={save} className='h-11 rounded-full bg-[#1976D2] px-6 text-[15px] font-semibold text-white disabled:bg-[#9CC3EA]'>{busy?'Saving…':'Save changes'}</button></div>
 </div></div>;
}
