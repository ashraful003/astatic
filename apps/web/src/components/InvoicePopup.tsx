'use client';
// One invoice at a glance, with a Print button.
import React from 'react';
import {Printer,X as XIcon} from 'lucide-react';
import {fmtDate,money,pretty} from '@/lib/format';
import type {Row} from '@/lib/meta';
import {printInvoice} from '@/lib/printDoc';
import {Badge,Btn} from './pabau/kit';

const num=(v:any)=>Number(v)||0;
const tone=(s:string):'good'|'warn'|'bad'|'neutral'=>s==='paid'?'good':['overdue','refunded','cancelled'].includes(s)?'bad':['partially_paid','finalized'].includes(s)?'warn':'neutral';

export default function InvoicePopup({inv,title,onClose}:{inv:Row;title?:string;onClose:()=>void}){
 const p=inv.payload;const lines:any[]=Array.isArray(p.lines)?p.lines:[];
 React.useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',k);return ()=>window.removeEventListener('keydown',k);},[onClose]);
 const Sum=({l,v,strong}:{l:string;v:React.ReactNode;strong?:boolean})=><p className={`flex justify-between ${strong?'font-semibold text-slate-900':'text-slate-600'}`}><span>{l}</span><span className='tabular-nums'>{v}</span></p>;
 return <div className='fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4' onClick={onClose}><div role='dialog' aria-modal='true' aria-label={`Invoice ${p.invoiceNo}`} onClick={e=>e.stopPropagation()} className='flex max-h-[90dvh] w-full max-w-[560px] flex-col rounded-2xl bg-white shadow-2xl'>
  <div className='flex items-start justify-between border-b border-slate-100 p-5'><div>{title&&<p className='text-[13px] font-semibold text-emerald-700'>{title}</p>}<h3 className='flex items-center gap-2 text-[19px] font-semibold text-slate-900'>{p.invoiceNo}<Badge tone={tone(inv.status)}>{pretty(inv.status)}</Badge></h3><p className='mt-1 text-[13.5px] text-slate-500'>{p.customer||'Walk-in'} · {fmtDate(p.issueDate)}</p></div><button type='button' aria-label='Close' onClick={onClose} className='rounded-lg p-1 text-slate-500 hover:bg-slate-100'><XIcon size={18}/></button></div>
  <div className='min-h-0 flex-1 overflow-y-auto px-5 py-4'>
   {lines.length?<ul className='divide-y divide-slate-100'>{lines.map((l,i)=><li key={i} className='flex justify-between gap-4 py-2.5 text-[14px]'><span><b className='block font-medium text-slate-900'>{l.description}</b><span className='text-[12.5px] text-slate-500'>{num(l.quantity)} × {money(l.unitPrice)}</span></span><span className='tabular-nums text-slate-900'>{money(l.amount)}</span></li>)}</ul>:<p className='py-4 text-center text-[13.5px] text-slate-500'>No items on this invoice.</p>}
   <div className='mt-2 space-y-1.5 border-t border-slate-200 pt-3 text-[14px]'><Sum l='Subtotal' v={money(p.subtotal)}/>{num(p.discount)>0&&<Sum l='Discount' v={`− ${money(p.discount)}`}/>}{num(p.tax)>0&&<Sum l='VAT' v={money(p.tax)}/>}<Sum l='Total' v={money(p.total)} strong/><Sum l='Paid' v={money(p.paid)}/><Sum l='Outstanding' v={money(p.balance)} strong/></div>
  </div>
  <div className='flex justify-end gap-2 border-t border-slate-100 p-4'><Btn onClick={onClose}>Close</Btn><Btn kind='primary' onClick={()=>{void printInvoice(inv);}}><Printer size={15}/>Print</Btn></div>
 </div></div>;
}
