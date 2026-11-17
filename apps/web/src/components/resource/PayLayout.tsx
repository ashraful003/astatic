'use client';
import React from 'react';
import {Banknote,CreditCard,Smartphone,Landmark,Globe,Check} from 'lucide-react';
import {money} from '@/lib/format';
import {Row} from '@/lib/meta';
const METHODS:[string,string,any][]=[['cash','Cash',Banknote],['card','Card',CreditCard],['bkash','bKash',Smartphone],['nagad','Nagad',Smartphone],['bank_transfer','Bank transfer',Landmark],['online_gateway','Online gateway',Globe]];
/** "Select payment": method tiles on the left, the bill on the right. */
export default function PayLayout({row,method,setMethod,children}:{row:Row;method?:string;setMethod:(m:string)=>void;children:React.ReactNode}){
 const p=row.payload;const lines:any[]=Array.isArray(p.lines)?p.lines:[];const due=Number(p.balance??(Number(p.total||0)-Number(p.paid||0)));
 return <div className='grid md:grid-cols-[1fr_320px] gap-6'>
  <div>
   <p className='text-[11px] tracking-[.14em] font-semibold text-gold mb-2'>PAYMENT METHOD</p>
   <div role='radiogroup' aria-label='Payment method' className='grid grid-cols-2 sm:grid-cols-3 gap-3'>{METHODS.map(([k,l,I])=>{const on=method===k;return <button type='button' role='radio' aria-checked={on} key={k} onClick={()=>setMethod(k)} className={`relative text-left rounded-xl border px-4 py-4 transition ${on?'border-gold bg-cream/60 ring-2 ring-gold/30':'border-slate-200 hover:border-gold/60'}`}><I size={22} className={on?'text-teal':'text-slate-500'}/><span className='block text-sm font-medium mt-2'>{l}</span>{on&&<span className='absolute top-2 right-2 w-5 h-5 rounded-full bg-teal text-white grid place-items-center'><Check size={12}/></span>}</button>;})}</div>
   <div className='mt-5'>{children}</div>
  </div>
  <aside className='rounded-2xl bg-slate-50 p-4 h-fit'>
   <div className='flex items-center gap-3 pb-3 border-b border-slate-200'><span className='w-10 h-10 rounded-full bg-teal text-white grid place-items-center font-semibold'>{String(p.customer||'?')[0]}</span><div className='min-w-0'><p className='text-sm font-semibold truncate'>{String(p.customer||'')}</p><p className='text-[12px] text-muted'>{String(p.invoiceNo||'')}</p></div></div>
   <p className='text-[11px] tracking-[.14em] font-semibold text-gold mt-3 mb-1'>ITEMS</p>
   <ul className='text-sm space-y-1.5'>{lines.length===0?<li className='text-muted'>No items</li>:lines.map((l,i)=><li key={i} className='flex justify-between gap-2'><span className='truncate'>{l.quantity&&Number(l.quantity)!==1?`${l.quantity}× `:''}{l.description||l.product||l.service||'Item'}</span><span className='tabular-nums'>{money(Number(l.total??Number(l.quantity||1)*Number(l.unitPrice??l.price??0)))}</span></li>)}</ul>
   <dl className='text-sm mt-3 pt-3 border-t border-slate-200 space-y-1'>
    {Number(p.discount)>0&&<div className='flex justify-between'><dt className='text-muted'>Discount</dt><dd>−{money(Number(p.discount))}</dd></div>}
    {Number(p.tax)>0&&<div className='flex justify-between'><dt className='text-muted'>VAT</dt><dd>{money(Number(p.tax))}</dd></div>}
    <div className='flex justify-between font-semibold'><dt>Total</dt><dd>{money(Number(p.total||0))}</dd></div>
    <div className='flex justify-between'><dt className='text-muted'>Paid so far</dt><dd>{money(Number(p.paid||0))}</dd></div>
    <div className='flex justify-between font-semibold text-red-600 text-base'><dt>Due</dt><dd>{money(due)}</dd></div></dl>
  </aside></div>;
}
