'use client';
// The page a client opens from a payment link: the invoice, what is left to pay and how to pay it.
// No login — the link itself is the key, and the server only shares this one invoice.
import React,{useEffect,useState} from 'react';
import {useParams} from 'next/navigation';
import {CheckCircle2,Lock,Receipt} from 'lucide-react';
import {apiBase} from '@/lib/api';

type Inv={invoiceNo:string;customer:string;issueDate:string;dueDate:string;status:string;lines:{description:string;quantity:number;amount:number}[];subtotal:number;discount:number;tax:number;total:number;paid:number;balance:number;gateway:string;clinic?:{name:string;phone:string;logo:string}};
const tk=(v:number)=>`৳ ${Number(v||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const day=(s:string)=>s?new Date(s).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}):'—';

export default function PayPage(){
 const {token}=useParams<{token:string}>();const [inv,setInv]=useState<Inv|null>(null);const [err,setErr]=useState('');const [org,setOrg]=useState<Record<string,string>>({});
 useEffect(()=>{fetch(`${apiBase()}/public/pay/${token}`).then(async r=>{const j=await r.json();if(!r.ok)throw new Error(j.message||'This payment link is not valid.');setInv(j);if(j.clinic)setOrg({org_name:j.clinic.name,org_phone:j.clinic.phone,org_logo:j.clinic.logo});}).catch(e=>setErr(e.message));},[token]);
 const name=org.org_name||'Revere Aesthetic & Wellness Clinic';const paid=inv&&(inv.balance<=0||inv.status==='paid');
 return <main className='min-h-screen bg-[#F4F7FA] px-4 py-10'>
  <div className='mx-auto max-w-xl'>
   <div className='mb-6 flex items-center gap-3'>{org.org_logo&&<img src={org.org_logo} alt='' className='h-10 w-10 rounded-lg object-contain'/>}<div><p className='text-[17px] font-semibold text-slate-900'>{name}</p><p className='flex items-center gap-1 text-[12.5px] text-slate-500'><Lock size={12}/> Secure invoice link</p></div></div>
   {err?<div className='rounded-2xl border border-red-100 bg-white p-8 text-center'><p className='text-[17px] font-semibold text-slate-900'>Link not available</p><p className='mt-2 text-[14.5px] text-slate-600'>{err} Please contact the clinic for a new link.</p></div>
   :!inv?<div className='h-96 animate-pulse rounded-2xl bg-white'/>
   :<div className='overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm'>
    <div className='bg-[#17343B] px-6 py-6 text-white'><p className='text-[13px] uppercase tracking-[.16em] text-white/70'>Invoice {inv.invoiceNo}</p><p className='mt-2 text-[15px]'>Hello {inv.customer},</p>
     <p className='mt-3 text-[32px] font-semibold tabular-nums'>{paid?'Paid in full':tk(inv.balance)}</p><p className='text-[13.5px] text-white/75'>{paid?'Thank you — nothing is left to pay.':`left to pay${inv.dueDate?` · due ${day(inv.dueDate)}`:''}`}</p></div>
    <div className='px-6 py-5'>
     <p className='flex items-center gap-2 text-[14px] font-semibold text-slate-800'><Receipt size={16}/> What this invoice is for</p>
     <ul className='mt-3 divide-y divide-slate-100'>{inv.lines.map((l,i)=><li key={i} className='flex justify-between gap-4 py-2.5 text-[14.5px]'><span className='text-slate-700'>{l.description}{l.quantity>1?<span className='text-slate-500'> × {l.quantity}</span>:''}</span><span className='tabular-nums'>{tk(l.amount)}</span></li>)}</ul>
     <dl className='mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-[14px]'>
      {inv.discount>0&&<div className='flex justify-between text-green-700'><dt>Discount</dt><dd className='tabular-nums'>− {tk(inv.discount)}</dd></div>}
      {inv.tax>0&&<div className='flex justify-between'><dt className='text-slate-600'>Tax</dt><dd className='tabular-nums'>{tk(inv.tax)}</dd></div>}
      <div className='flex justify-between font-semibold'><dt>Total</dt><dd className='tabular-nums'>{tk(inv.total)}</dd></div>
      <div className='flex justify-between'><dt className='text-slate-600'>Paid so far</dt><dd className='tabular-nums'>{tk(inv.paid)}</dd></div>
      <div className='flex justify-between text-[15.5px] font-semibold'><dt>Left to pay</dt><dd className='tabular-nums'>{tk(Math.max(0,inv.balance))}</dd></div></dl>
     <p className='mt-2 text-[12.5px] text-slate-500'>Issued {day(inv.issueDate)}</p>
     {paid?<p className='mt-5 flex items-center gap-2 rounded-xl bg-green-50 px-4 py-3 text-[14.5px] font-medium text-green-700'><CheckCircle2 size={18}/> This invoice is paid.</p>
     :inv.gateway?<button type='button' disabled className='mt-5 h-12 w-full rounded-xl bg-[#1976D2] text-[15.5px] font-semibold text-white opacity-60' title='Online payment opens once the clinic finishes connecting it'>Pay {tk(inv.balance)} with {inv.gateway}</button>
     :<div className='mt-5 rounded-xl bg-[#F3F8FD] px-4 py-3 text-[14px] text-slate-700'><p className='font-semibold text-slate-900'>How to pay</p><p className='mt-1'>Online card payment is not switched on yet. Please pay at the clinic reception, or call the clinic{org.org_phone?` on ${org.org_phone}`:''} to pay by bKash, Nagad or bank transfer. Quote invoice <b>{inv.invoiceNo}</b>.</p></div>}
    </div></div>}
   <p className='mt-6 text-center text-[12px] text-slate-400'>Only people with this link can see this invoice.</p>
  </div></main>;
}
