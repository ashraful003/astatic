'use client';
// Stock → Warehouse dialog: the branch that holds the stock and the branches it supplies (saved in MySQL settings).
import React,{useEffect,useState} from 'react';
import {Check} from 'lucide-react';
import {api} from '@/lib/api';
import {Modal,useToast} from '../../ui';
import {Btn,Loading} from '../kit';

type W={location:string;supplies:string[];branches:string[];canEdit:boolean};
export default function WarehouseModal({onClose}:{onClose:()=>void}){
 const toast=useToast();const [w,setW]=useState<W|null>(null);const [err,setErr]=useState('');const [busy,setBusy]=useState(false);const [open,setOpen]=useState(false);
 useEffect(()=>{api<W>('/system/warehouse').then(setW).catch(e=>setErr(e.message));},[]);
 const toggle=(n:string)=>w&&setW({...w,supplies:w.supplies.includes(n)?w.supplies.filter(x=>x!==n):[...w.supplies,n]});
 const save=async()=>{if(!w)return;setBusy(true);setErr('');try{await api('/system/warehouse',{method:'PUT',body:JSON.stringify({location:w.location,supplies:w.supplies})});toast.push('ok','Warehouse saved');onClose();}catch(x:any){setErr(x.message);setBusy(false);}};
 const sel='h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-[14px] text-slate-800 disabled:bg-slate-50';
 return <Modal title='Warehouses' onClose={onClose}><div className='space-y-5 p-6'>
  {!w?(err?<p role='alert' className='text-red-600'>{err}</p>:<Loading rows={3}/>):<>
  <label className='block'><span className='text-[14px] font-semibold text-slate-800'>Warehouse location</span>
   <span className='mb-2 block text-[13px] text-slate-500'>The location that holds the stock and sends it out.</span>
   <select data-native disabled={!w.canEdit} value={w.location} onChange={e=>setW({...w,location:e.target.value,supplies:w.supplies.filter(x=>x!==e.target.value)})} className={sel}><option value=''>No warehouse</option>{w.branches.map(b=><option key={b}>{b}</option>)}</select></label>
  <div><span className='text-[14px] font-semibold text-slate-800'>Locations it supplies</span>
   <span className='mb-2 block text-[13px] text-slate-500'>Orders placed at these locations go to this warehouse</span>
   <div className='relative'><button type='button' disabled={!w.canEdit||!w.location} onClick={()=>setOpen(o=>!o)} className={`${sel} text-left`}>{w.supplies.length?w.supplies.join(', '):<span className='text-slate-400'>Select locations</span>}</button>
    {open&&<div className='mt-1 max-h-52 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg'>{w.branches.filter(b=>b!==w.location).map(b=><button type='button' key={b} onClick={()=>toggle(b)} className='flex w-full items-center justify-between px-3 py-2 text-left text-[14px] hover:bg-slate-50'>{b}{w.supplies.includes(b)&&<Check size={15} className='text-[#1976D2]'/>}</button>)}</div>}</div></div>
  {w.location&&<p className='rounded-lg bg-amber-50 p-3 text-[13px] text-amber-800'>{w.location} will stop taking appointments once it is set as a warehouse.</p>}
  {err&&<p role='alert' className='rounded-lg bg-red-50 p-2.5 text-[13px] text-red-600'>{err}</p>}
  <div className='flex justify-end gap-2'><Btn onClick={onClose}>Cancel</Btn>{w.canEdit&&<Btn kind='primary' disabled={busy} onClick={save}>{busy?'Saving…':'Save'}</Btn>}</div></>}
 </div></Modal>;
}
