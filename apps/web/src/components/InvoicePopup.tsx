'use client';
// One invoice at a glance: who it is for (name and patient ID only), the items, the totals, and Print.
import React from 'react';
import {Printer,X as XIcon} from 'lucide-react';
import {api} from '@/lib/api';
import {fmtDate,money,pretty} from '@/lib/format';
import type {Row} from '@/lib/meta';
import {printInvoice} from '@/lib/printDoc';
import {Badge,Btn} from './pabau/kit';

const num=(v:any)=>Number(v)||0;
const tone=(s:string):'good'|'warn'|'bad'|'neutral'=>s==='paid'?'good':['overdue','refunded','cancelled'].includes(s)?'bad':['partially_paid','finalized'].includes(s)?'warn':'neutral';
const same=(a:any,b:any)=>String(a??'').trim().toLowerCase()===String(b??'').trim().toLowerCase();

// the client's patient ID: kept on the invoice, else from their patient record
function usePatientId(p:Record<string,any>){
 const [id,setId]=React.useState(String(p.patientCode||''));
 React.useEffect(()=>{if(p.patientCode||!p.customer){setId(String(p.patientCode||''));return;}let live=true;
  api<{data:Row[]}>(`/modules/patients?limit=5&q=${encodeURIComponent(p.customer)}`).then(r=>{if(live)setId(String(r.data.find(x=>same(x.payload.name,p.customer))?.payload.patientCode||''));}).catch(()=>{});
  return ()=>{live=false;};},[p.patientCode,p.customer]);
 return id;
}

export default function InvoicePopup({inv,title,onClose}:{inv:Row;title?:string;onClose:()=>void}){
 const p=inv.payload;const lines:any[]=Array.isArray(p.lines)?p.lines:[];const pid=usePatientId(p);
 React.useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',k);return ()=>window.removeEventListener('keydown',k);},[onClose]);
 const owe=num(p.balance)>0;const red=['cancelled','refunded','overdue'].includes(inv.status)||inv.status==='paid';
 const Sum=({l,v,strong}:{l:string;v:React.ReactNode;strong?:boolean})=><div className={`flex justify-between gap-6 ${strong?'font-semibold text-slate-900':'text-slate-600'}`}><dt>{l}</dt><dd className='tabular-nums'>{v}</dd></div>;
 const Lbl=({children}:{children:React.ReactNode})=><p className='text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500'>{children}</p>;
 return <div className='fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4' onClick={onClose}><div role='dialog' aria-modal='true' aria-label={`Invoice ${p.invoiceNo}`} onClick={e=>e.stopPropagation()} className='flex max-h-[calc(90dvh/var(--z))] w-full max-w-[620px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl'>
  {/* header */}
  <div className='flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5'>
   <div className='min-w-0'>{title&&<p className='mb-1 text-[13px] font-semibold text-emerald-700'>{title}</p>}
    <Lbl>Invoice</Lbl>
    <h3 className='mt-0.5 flex items-center gap-2.5 text-[20px] font-semibold tracking-tight text-slate-900'>{p.invoiceNo}<Badge tone={tone(inv.status)}>{pretty(inv.status)}</Badge></h3></div>
   <button type='button' aria-label='Close' onClick={onClose} className='rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700'><XIcon size={18}/></button>
  </div>
  <div className='min-h-0 flex-1 overflow-y-auto px-6 py-5'>
   {/* billed to: the client's name and patient ID only */}
   <div className='grid grid-cols-[1fr_auto] gap-6 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3.5'>
    <div className='min-w-0'><Lbl>Billed to</Lbl><p className='mt-1 truncate text-[15px] font-semibold text-slate-900'>{p.customer||'Walk-in'}</p>
     {pid&&<p className='mt-0.5 text-[13px] text-slate-600'>Patient ID <span className='ml-1 rounded-md bg-white px-1.5 py-0.5 font-mono text-[12.5px] font-semibold text-slate-800 ring-1 ring-slate-200'>{pid}</span></p>}</div>
    <dl className='space-y-1 text-right text-[13px]'>
     <div><dt className='inline text-slate-500'>Issued </dt><dd className='inline font-medium text-slate-800'>{fmtDate(p.issueDate||inv.created_at)}</dd></div>
     {p.dueDate&&<div><dt className='inline text-slate-500'>Due </dt><dd className='inline font-medium text-slate-800'>{fmtDate(p.dueDate)}</dd></div>}</dl>
   </div>
   {/* items */}
   <table className='mt-5 w-full text-[13.5px]'>
    <thead><tr className='border-b border-slate-200 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500'><th className='pb-2 font-semibold'>Description</th><th className='pb-2 text-right font-semibold'>Qty</th><th className='pb-2 text-right font-semibold'>Unit price</th><th className='pb-2 text-right font-semibold'>Amount</th></tr></thead>
    <tbody className='divide-y divide-slate-100'>{lines.length?lines.map((l,i)=><tr key={i}><td className='py-2.5 pr-3 font-medium text-slate-900'>{l.description}</td><td className='py-2.5 text-right tabular-nums text-slate-600'>{num(l.quantity)}</td><td className='py-2.5 text-right tabular-nums text-slate-600'>{money(l.unitPrice)}</td><td className='py-2.5 text-right tabular-nums font-medium text-slate-900'>{money(l.amount)}</td></tr>)
     :<tr><td colSpan={4} className='py-6 text-center text-slate-500'>No items on this invoice.</td></tr>}</tbody>
   </table>
   {/* totals, with the status stamp beside them */}
   <div className='mt-4 flex items-center gap-4 border-t border-slate-200 pt-4'>
    <div className='flex flex-1 items-center justify-center'><span className={`inline-block -rotate-[8deg] rounded-md border-[3px] px-2.5 py-0.5 text-[26px] font-black uppercase leading-none tracking-wide opacity-80 ${red?'border-red-600 text-red-600':'border-slate-400 text-slate-500'}`} style={{fontFamily:'Impact,"Arial Narrow",Arial,sans-serif'}}>{pretty(inv.status)}</span></div>
    <dl className='w-[260px] space-y-1.5 text-[13.5px]'>
     <Sum l='Subtotal' v={money(p.subtotal)}/>{num(p.discount)>0&&<Sum l='Discount' v={`− ${money(p.discount)}`}/>}{num(p.tax)>0&&<Sum l='VAT' v={money(p.tax)}/>}
     <div className='border-t border-slate-200 pt-1.5'><Sum l='Total' v={money(p.total)} strong/></div>
     <Sum l='Paid' v={<span className='text-emerald-700'>{money(p.paid)}</span>}/>
     <div className={`-mx-3 mt-1 flex justify-between rounded-lg px-3 py-2 font-semibold ${owe?'bg-red-50 text-red-700':'bg-emerald-50 text-emerald-800'}`}><dt>Outstanding</dt><dd className='tabular-nums'>{money(p.balance)}</dd></div>
    </dl>
   </div>
  </div>
  <div className='flex justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4'><Btn onClick={onClose}>Close</Btn><Btn kind='primary' onClick={()=>{void printInvoice(inv);}}><Printer size={15}/>Print</Btn></div>
 </div></div>;
}
