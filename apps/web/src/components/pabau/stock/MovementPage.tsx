'use client';
// Stock → Movement: every stock change (deliveries, sales, adjustments, transfers, waste) with product, type, location and date filters.
import React,{useMemo,useState} from 'react';
import {useRouter} from 'next/navigation';
import {ChevronLeft,ChevronRight,ChevronsLeft,ChevronsRight} from 'lucide-react';
import {fmtDate,downloadCsv} from '@/lib/format';
import {useRows,Loading,todayStr,addDays} from '../kit';

const MAIN='Revere Main Branch';
const TYPES:[string,string][]=[['receipt','Delivery'],['adjustment','Adjustment'],['transfer_out','Transfer out'],['transfer_in','Transfer in'],['dispense','Dispensed'],['sale','Sale'],['damage','Damaged'],['return','Return'],['expiry','Expired']];
const label=(t:string)=>TYPES.find(x=>x[0]===t)?.[1]||t;

export default function MovementPage(){
 const router=useRouter();
 const {rows,loading,err}=useRows('stockmovements',{limit:5000,sort:'created_at',dir:'DESC'});
 const {rows:products}=useRows('products',{limit:2000});
 const [prod,setProd]=useState('');const [type,setType]=useState('');const [loc,setLoc]=useState(MAIN);
 const [from,setFrom]=useState(addDays(todayStr(),-30));const [to,setTo]=useState(todayStr());const [per,setPer]=useState(20);const [page,setPage]=useState(1);
 const locOf=useMemo(()=>{const m=new Map<string,string>();products.forEach(p=>m.set(String(p.payload.name),String(p.payload.location||MAIN)));return m;},[products]);
 const locs=[...new Set(products.map(p=>String(p.payload.location||MAIN)))].sort();
 const names=[...new Set(rows.map(r=>String(r.payload.product)))].sort();
 const shown=rows.filter(r=>{const d=String(r.payload.movedAt||r.created_at).slice(0,10);return (!prod||r.payload.product===prod)&&(!type||r.payload.movementType===type)&&(!loc||(locOf.get(String(r.payload.product))||MAIN)===loc||/transfer/.test(String(r.payload.movementType))&&String(r.payload.reason||'').includes(loc))&&(!from||d>=from)&&(!to||d<=to);});
 const pages=Math.max(1,Math.ceil(shown.length/per));const p=Math.min(page,pages);const slice=shown.slice((p-1)*per,p*per);
 const exportCsv=()=>downloadCsv('stock-movement',[{key:'date',label:'Date'},{key:'product',label:'Product'},{key:'type',label:'Movement'},{key:'quantity',label:'Quantity'},{key:'balance',label:'Balance'},{key:'reason',label:'Reason'},{key:'reference',label:'Reference'}],
  shown.map(r=>({date:String(r.payload.movedAt||r.created_at).slice(0,16).replace('T',' '),product:r.payload.product,type:label(r.payload.movementType),quantity:r.payload.quantity,balance:r.payload.balanceAfter,reason:r.payload.reason,reference:r.payload.reference})));
 const sel='h-11 rounded-lg border border-slate-200 bg-white px-3 text-[14px] text-slate-700';
 return <div className='rounded-2xl border border-slate-200 bg-white p-5'>
  <div className='flex flex-wrap items-center gap-3'>
   <select data-native aria-label='Product' value={prod} onChange={e=>{setProd(e.target.value);setPage(1);}} className={`${sel} min-w-[180px]`}><option value=''>All products</option>{names.map(n=><option key={n}>{n}</option>)}</select>
   <select data-native aria-label='Movement type' value={type} onChange={e=>{setType(e.target.value);setPage(1);}} className={`${sel} min-w-[160px]`}><option value=''>All movement</option>{TYPES.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
   <select data-native aria-label='Location' value={loc} onChange={e=>{setLoc(e.target.value);setPage(1);}} className={`${sel} min-w-[200px]`}><option value=''>All locations</option>{locs.map(l=><option key={l}>{l}</option>)}</select>
   <input type='date' aria-label='From date' value={from} onChange={e=>{setFrom(e.target.value);setPage(1);}} className={sel}/>
   <input type='date' aria-label='To date' value={to} onChange={e=>{setTo(e.target.value);setPage(1);}} className={sel}/>
   <div className='ml-auto flex gap-2'><button onClick={()=>router.push('/module/products/stock-transfers')} className='rounded-lg border border-slate-200 px-4 py-2 text-[13.5px] text-slate-700 hover:bg-slate-50'>Stock Transfers</button><button onClick={exportCsv} className='rounded-lg border border-slate-200 px-4 py-2 text-[13.5px] text-slate-700 hover:bg-slate-50'>Export</button></div>
  </div>
  <div className='mt-4 overflow-x-auto rounded-xl border border-slate-200'>
   {loading?<Loading/>:err?<p className='p-5 text-red-600'>{err}</p>:!slice.length?<p className='p-5 text-[14px] text-slate-500'>No data to display</p>:
   <table className='w-full min-w-[900px] text-left text-[13.5px]'><thead className='bg-slate-50 text-[12px] font-semibold uppercase tracking-wide text-slate-500'><tr>{['Date','Product','Movement','Quantity','Balance','Reason','Reference','By'].map(h=><th key={h} className='px-4 py-3'>{h}</th>)}</tr></thead>
    <tbody className='divide-y divide-slate-100'>{slice.map(r=>{const q=Number(r.payload.quantity)||0;return <tr key={r.id}><td className='whitespace-nowrap px-4 py-3'>{fmtDate(r.payload.movedAt||r.created_at)}</td><td className='px-4 py-3'>{r.payload.product}</td><td className='px-4 py-3'>{label(r.payload.movementType)}</td>
     <td className={`px-4 py-3 font-semibold ${q<0?'text-red-600':'text-emerald-700'}`}>{q>0?'+':''}{q}</td><td className='px-4 py-3'>{r.payload.balanceAfter??'—'}</td><td className='px-4 py-3 text-slate-600'>{r.payload.reason||'—'}</td><td className='px-4 py-3 text-slate-600'>{r.payload.reference||'—'}</td><td className='px-4 py-3 text-slate-600'>{String(r.payload.actor||'—').split('@')[0]}</td></tr>;})}</tbody></table>}
  </div>
  <div className='mt-3 flex items-center justify-end gap-4 text-[13px] text-slate-500'>
   <label className='flex items-center gap-2'>Rows per page<select data-native value={per} onChange={e=>{setPer(Number(e.target.value));setPage(1);}} className='rounded-lg border border-slate-200 px-2 py-1'>{[10,20,50,100].map(n=><option key={n}>{n}</option>)}</select></label>
   <span>{shown.length?(p-1)*per+1:0}–{Math.min(p*per,shown.length)} of {shown.length}</span>
   <div className='flex items-center gap-1'>{[[ChevronsLeft,1],[ChevronLeft,p-1],[ChevronRight,p+1],[ChevronsRight,pages]].map(([I,n],i)=>{const Icon=I as any;return <button key={i} aria-label={['First page','Previous page','Next page','Last page'][i]} disabled={n===p||Number(n)<1||Number(n)>pages} onClick={()=>setPage(Number(n))} className='rounded p-1 hover:bg-slate-100 disabled:opacity-30'><Icon size={15}/></button>;})}</div>
  </div>
 </div>;
}
