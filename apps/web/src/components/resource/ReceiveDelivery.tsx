'use client';
import {useMemo,useState} from 'react';
import {PackageCheck} from 'lucide-react';
import {api} from '@/lib/api';
import {Modal,useToast} from '../ui';
import type {Row} from '@/lib/meta';

type L={product:string;quantity:number;unitCost:number;received:number};
type Entry={qty:string;batch:string;expiry:string};

// When a delivery arrives: tick off what came, type the batch and expiry, save. Everything on the order is on one screen.
export default function ReceiveDelivery({po,money,onClose,onDone}:{po:Row;money:(n:number)=>string;onClose:()=>void;onDone:()=>void}){
 const toast=useToast();
 const lines:L[]=useMemo(()=>(Array.isArray(po.payload.lines)?po.payload.lines:[]).map((l:any)=>({product:String(l.product),quantity:Number(l.quantity)||0,unitCost:Number(l.unitCost)||0,received:Number(l.received)||0})),[po]);
 const left=(l:L)=>Math.max(0,l.quantity-l.received);
 const [e,setE]=useState<Entry[]>(()=>lines.map((l,i)=>({qty:String(left(l)),batch:`${po.payload.poNumber}-${i+1}`,expiry:''})));
 const [sameExp,setSameExp]=useState('');const [busy,setBusy]=useState(false);
 const set=(i:number,p:Partial<Entry>)=>setE(x=>x.map((v,j)=>j===i?{...v,...p}:v));
 const applyExp=(d:string)=>{setSameExp(d);setE(x=>x.map(v=>({...v,expiry:d})));};
 const todo=lines.map((l,i)=>({l,i,q:Math.min(left(l),Math.max(0,Math.floor(Number(e[i]?.qty)||0)))})).filter(x=>x.q>0);
 const value=todo.reduce((s,x)=>s+x.q*x.l.unitCost,0);
 const missing=todo.find(x=>!e[x.i].batch.trim()||!e[x.i].expiry);
 const allReceived=lines.every(l=>left(l)===0);

 const save=async()=>{
  if(!todo.length){toast.push('err','Enter how many of each item arrived');return;}
  if(missing){toast.push('err',`${missing.l.product}: add a batch number and expiry date`);return;}
  setBusy(true);let ok=0;
  try{
   for(const x of todo){
    await api(`/modules/purchaseorders/${po.id}/actions/receive_stock`,{method:'POST',body:JSON.stringify({product:x.l.product,quantity:x.q,batchNo:e[x.i].batch.trim(),expiryDate:e[x.i].expiry})});ok++;
   }
   toast.push('ok',`Received ${ok} item${ok===1?'':'s'}. Stock, batches and the supplier balance are updated.`);onDone();onClose();
  }catch(er:any){toast.push('err',`${ok?`${ok} saved, then stopped: `:''}${er.message}`);if(ok)onDone();}
  finally{setBusy(false);}
 };

 return <Modal wide title={`Receive delivery — ${po.payload.poNumber}`} eyebrow={String(po.payload.supplier||'Supplier')} onClose={onClose}>
  <div className='p-6 space-y-5'>
   <p className='text-sm text-muted'>Check what the supplier delivered. Change the number if only part of it came, and the rest stays on the order for next time.</p>
   {allReceived?<p className='rounded-2xl bg-green-50 text-green-800 text-sm px-4 py-3'>Everything on this order has already been received.</p>:<>
   <div className='flex flex-wrap items-end gap-3'>
    <button type='button' className='btn-outline !rounded-full' onClick={()=>setE(x=>x.map((v,i)=>({...v,qty:String(left(lines[i]))})))}><PackageCheck size={14}/> Everything arrived</button>
    <div><label className='label'>Same expiry date for all (optional)</label><input type='date' className='field !w-44 !py-1.5' value={sameExp} onChange={ev=>applyExp(ev.target.value)}/></div></div>
   <div className='space-y-3'>{lines.map((l,i)=>{const lf=left(l);const done=lf===0;const q=Number(e[i]?.qty)||0;
    return <div key={l.product+i} className={`rounded-2xl border p-4 ${done?'border-slate-100 bg-slate-50/60 opacity-70':'border-slate-200 bg-white'}`}>
     <div className='flex flex-wrap items-center justify-between gap-2'><div className='min-w-0'><p className='font-medium text-sm truncate'>{l.product}</p><p className='text-[12px] text-muted'>Ordered {l.quantity} · already got {l.received} · <b className={lf?'text-ink':'text-green-700'}>{lf?`${lf} still to come`:'all received'}</b> · {money(l.unitCost)} each</p></div>
      {!done&&<div className='flex items-center gap-2'><label className='text-[12px] text-muted' htmlFor={`q${i}`}>Arrived now</label><input id={`q${i}`} type='number' min={0} max={lf} className={`field !w-24 !py-1.5 text-center font-semibold ${q>lf?'!border-red-400':''}`} value={e[i].qty} onChange={ev=>set(i,{qty:ev.target.value})}/></div>}</div>
     {!done&&q>0&&<div className='grid sm:grid-cols-2 gap-3 mt-3'><div><label className='label'>Batch number</label><input className='field !py-1.5' value={e[i].batch} onChange={ev=>set(i,{batch:ev.target.value})}/></div><div><label className='label'>Expiry date</label><input type='date' className={`field !py-1.5 ${!e[i].expiry?'!border-amber-300':''}`} value={e[i].expiry} onChange={ev=>set(i,{expiry:ev.target.value})}/></div></div>}
    </div>;})}</div></>}
   <div className='flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100'>
    <p className='text-sm'>{todo.length?<>Receiving <b>{todo.length}</b> item{todo.length===1?'':'s'} worth <b>{money(value)}</b></>:'Nothing selected yet'}</p>
    <div className='flex gap-2'><button className='btn-outline' onClick={onClose}>Cancel</button><button className='btn-primary' disabled={busy||allReceived||!todo.length} onClick={save}>{busy?'Saving…':'Save delivery'}</button></div></div>
  </div></Modal>;
}
