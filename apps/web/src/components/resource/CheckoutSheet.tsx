'use client';
// Calendar → Checkout: the bill for this visit, pick how they pay, take the payment, then "All paid up".
import React,{useEffect,useState} from 'react';
import {Banknote,CalendarPlus,Check,CreditCard,Globe,Landmark,Printer,Smartphone,X} from 'lucide-react';
import {api} from '@/lib/api';
import {money} from '@/lib/format';
import {useMeta,Row} from '@/lib/meta';
import {printInvoice} from '@/lib/printDoc';
import {VipByName} from '../VipBadge';

const ICON:Record<string,any>={Banknote,CreditCard,Smartphone,Landmark,Globe};
const n=(v:any)=>Number(v)||0;

export default function CheckoutSheet({invoiceId,patient,onClose,onRebook,onOpenInvoice,onEditItems}:{invoiceId:string;patient:string;onClose:()=>void;onRebook:()=>void;onOpenInvoice:(no:string)=>void;onEditItems?:()=>void}){
 const lists=useMeta().lists as any;
 const METHODS:[string,string,any][]=((lists.paymentMethods||[]) as [string,string,string][]).map(([k,l,i])=>[k,l,ICON[i]||Banknote]);
 const [inv,setInv]=useState<Row|null>(null);const [err,setErr]=useState('');const [method,setMethod]=useState('');const [amount,setAmount]=useState('');const [ref,setRef]=useState('');const [busy,setBusy]=useState(false);const [done,setDone]=useState<Row|null>(null);
 const load=()=>api<any>(`/modules/invoices/${invoiceId}`).then(r=>{const row=r.data||r;setInv(row);setAmount(String(n(row.payload.balance??row.payload.total)));return row;}).catch(e=>setErr(e.message));
 useEffect(()=>{load();},[invoiceId]);// eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[onClose]);
 const p=inv?.payload||{};const lines:any[]=Array.isArray(p.lines)?p.lines:[];const due=n(p.balance??(n(p.total)-n(p.paid)));
 const pay=async()=>{if(!inv)return;if(!method){setErr('Choose how the patient is paying.');return;}const amt=n(amount);if(amt<=0){setErr('Enter the amount being paid.');return;}
  setBusy(true);setErr('');
  try{if(inv.status==='draft')await api(`/modules/invoices/${inv.id}/actions/finalize`,{method:'POST',body:'{}'});
   await api(`/modules/invoices/${inv.id}/actions/collect_payment`,{method:'POST',body:JSON.stringify({amount:amt,method,reference:ref})});
   const r:any=await api(`/modules/invoices/${inv.id}`);setDone(r.data||r);}
  catch(e:any){setErr(e.message);}finally{setBusy(false);}};

 return <div className='fixed inset-0 z-[72] flex items-start justify-center overflow-y-auto bg-slate-900/30 px-3 py-[calc(5vh/var(--z))]' onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div role='dialog' aria-modal='true' aria-label={`Checkout — ${patient||String(p.customer||'')}`} className='w-full max-w-[980px] overflow-hidden rounded-3xl bg-white shadow-2xl'>
   <div className='flex items-center justify-between border-b border-slate-100 px-6 py-4'><p className='text-[17px] font-semibold'>{done?'Payment received':'Checkout'}{p.invoiceNo?<span className='ml-2 text-[14px] font-normal text-muted'>Invoice {p.invoiceNo}</span>:null}<span className='ml-2'><VipByName name={String(p.customer||'')}/></span></p><button type='button' aria-label='Close' onClick={onClose} className='icon-btn'><X size={18}/></button></div>
   {!inv&&!err?<div className='h-72 animate-pulse bg-slate-50'/>
   :done?(()=>{const d=done.payload;const paid=n(d.balance)<=0;return <div className='grid gap-6 p-6 md:grid-cols-[1fr_360px]'>
     <div className='grid place-items-center py-6 text-center'><div><span className='mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#E8F5EE] text-[#2F855A]'><Check size={30}/></span>
      <p className='mt-4 text-[24px] font-semibold'>{paid?'All paid up.':'Payment taken.'}</p><p className='mt-1 text-sm text-muted'>{paid?`Thanks, ${patient||String(d.customer||'')} — the receipt is ready.`:`${money(d.balance)} is still outstanding.`}</p>
      <p className='mt-4 text-[40px] font-semibold tabular-nums'>{money(d.paid)}</p><p className='text-[13px] text-muted'>Total {money(d.total)}</p>
      <div className='mt-6 flex flex-wrap justify-center gap-2'><button type='button' onClick={onRebook} className='inline-flex items-center gap-2 rounded-full bg-[#1976D2] px-5 py-2.5 text-[14px] font-semibold text-white hover:brightness-110'><CalendarPlus size={16}/> Book next appointment</button>
       <button type='button' onClick={()=>{void printInvoice(done);}} className='btn-outline !rounded-full'><Printer size={15}/> Print</button></div></div></div>
     <Bill p={d} lines={Array.isArray(d.lines)?d.lines:[]} status={done.status}/></div>;})()
   :<div className='grid gap-6 p-6 md:grid-cols-[1fr_360px]'>
     <div>
      <p className='mb-3 text-[11px] font-semibold uppercase tracking-[.14em] text-[#1976D2]'>How are they paying?</p>
      <div role='radiogroup' aria-label='Payment method' className='grid grid-cols-2 gap-3 sm:grid-cols-3'>{METHODS.map(([k,l,I])=>{const on=method===k;return <button type='button' role='radio' aria-checked={on} key={k} onClick={()=>setMethod(k)}
       className={`relative rounded-2xl border px-4 py-4 text-left transition ${on?'border-[#1976D2] bg-[#E3F2FD] ring-2 ring-[#1976D2]/20':'border-slate-200 hover:border-[#1976D2]/50'}`}><I size={22} className={on?'text-[#1565C0]':'text-slate-500'}/><span className='mt-2 block text-[14px] font-medium'>{l}</span>{on&&<span className='absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-[#1976D2] text-white'><Check size={12}/></span>}</button>;})}</div>
      <div className='mt-5 grid gap-3 sm:grid-cols-2'>
       <div><label className='label' htmlFor='co-amt'>Amount being paid</label><input id='co-amt' type='number' min={0} className='field' value={amount} onChange={e=>setAmount(e.target.value)}/><p className='mt-1 text-[12px] text-muted'>Outstanding {money(due)}</p></div>
       <div><label className='label' htmlFor='co-ref'>Reference (optional)</label><input id='co-ref' className='field' placeholder='Transaction ID, card last 4…' value={ref} onChange={e=>setRef(e.target.value)}/></div></div>
      {due<=0&&<p className='mt-4 rounded-xl bg-amber-50 p-3 text-[13px] text-amber-900'>This bill is {money(0)}. The booked service has no price in the service list — open the invoice to add items or a price first.</p>}
      {err&&<p role='alert' className='mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700'>{err}</p>}
     </div>
     <div className='flex flex-col'><Bill p={p} lines={lines} status={inv?.status||''}/>
      <div className='mt-4 flex gap-2'><button type='button' className='btn-outline flex-1 justify-center' onClick={()=>{if(onEditItems&&inv?.status==='draft')onEditItems();else onOpenInvoice(String(p.invoiceNo||''));}}>Edit items</button>
       <button type='button' disabled={busy||due<=0} onClick={pay} className='flex-[2] rounded-xl bg-[#1E9BD7] py-3 text-[15px] font-semibold text-white hover:brightness-110 disabled:opacity-50'>{busy?'Taking payment…':`Take ${money(n(amount)||0)}`}</button></div></div>
    </div>}
  </div>
 </div>;
}

function Bill({p,lines,status}:{p:any;lines:any[];status:string}){
 return <div className='rounded-2xl border border-slate-100 bg-[#F7FAFC] p-4'>
  <div className='flex items-start justify-between gap-2'><div><p className='text-[15px] font-semibold'>{p.customer}</p><p className='text-[12px] text-muted'>{p.invoiceNo} · {p.issueDate||''}</p></div><span className='rounded-full bg-white px-2.5 py-0.5 text-[11.5px] font-medium capitalize text-slate-700'>{String(status).replace(/_/g,' ')}</span></div>
  <p className='mt-3 text-[11px] font-semibold uppercase tracking-[.14em] text-muted'>Services ({lines.length})</p>
  <ul className='mt-1 divide-y divide-slate-200/70 text-[13.5px]'>{lines.length?lines.map((l,i)=><li key={i} className='flex justify-between gap-3 py-2'><span><span className='block text-slate-900'>{l.description}</span>{(l.employee||l.doctor)&&<span className='block text-[12px] text-muted'>with {l.employee||l.doctor}</span>}{Number(l.discount)>0&&<span className='block text-[12px] text-[#2F855A]'>Discount −{money(l.discount)}</span>}</span><span className='tabular-nums'>{n(l.quantity)||1}× {money(l.unitPrice)}</span></li>):<li className='py-2 text-muted'>No items yet.</li>}</ul>
  <dl className='mt-3 space-y-1 border-t border-slate-200 pt-3 text-[13.5px]'>
   <div className='flex justify-between'><dt className='text-muted'>Subtotal</dt><dd className='tabular-nums'>{money(p.subtotal)}</dd></div>
   {n(p.discount)>0&&<div className='flex justify-between'><dt className='text-muted'>Discount</dt><dd className='tabular-nums'>−{money(p.discount)}</dd></div>}
   {n(p.tax)>0&&<div className='flex justify-between'><dt className='text-muted'>Tax</dt><dd className='tabular-nums'>{money(p.tax)}</dd></div>}
   <div className='flex justify-between text-[16px] font-semibold'><dt>Total</dt><dd className='tabular-nums text-[#1976D2]'>{money(p.total)}</dd></div>
   {n(p.paid)>0&&<div className='flex justify-between'><dt className='text-muted'>Paid</dt><dd className='tabular-nums'>{money(p.paid)}</dd></div>}
   <div className='flex justify-between font-semibold'><dt>Outstanding</dt><dd className='tabular-nums text-red-600'>{money(p.balance??(n(p.total)-n(p.paid)))}</dd></div>
  </dl></div>;
}
