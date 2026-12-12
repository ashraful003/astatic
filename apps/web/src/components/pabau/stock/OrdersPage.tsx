'use client';
// Stock → Orders: purchase orders to suppliers. "Create a new order" opens a full-page cart that groups
// products by supplier and places one purchase order per supplier.
import React,{useEffect,useMemo,useState} from 'react';
import {ArrowLeft,ArrowRight,Filter,LayoutGrid,List,Mail,Printer,Minus,MoreVertical,Package,PencilLine,Plus,Search,Send,Sparkles,Trash2,X,XCircle} from 'lucide-react';
import {useSearchParams} from 'next/navigation';
import {api} from '@/lib/api';
import {money,fmtDate} from '@/lib/format';
import {useMeta,Row} from '@/lib/meta';
import {useToast} from '../../ui';
import {useRows,Badge,Btn,Loading,Empty,ConfirmModal,initials} from '../kit';
import ReceiveDelivery from '../../resource/ReceiveDelivery';
import {printPurchaseOrder} from '@/lib/printDoc';

const CHIPS=[{key:'all',label:'All'},{key:'open',label:'Open'},{key:'processing',label:'Processing'},{key:'sent',label:'Sent'},{key:'received',label:'Received'},{key:'completed',label:'Completed'},{key:'cancelled',label:'Cancelled'}];
const GROUP:Record<string,string>={draft:'open',submitted:'processing',approved:'processing',ordered:'sent',partially_received:'received',received:'completed',cancelled:'cancelled'};
const BADGE:Record<string,[string,'good'|'warn'|'info'|'neutral'|'bad']>={draft:['Open','neutral'],submitted:['Processing','warn'],approved:['Processing','warn'],ordered:['Sent','info'],partially_received:['Part Received','info'],received:['Completed','good'],cancelled:['Cancelled','bad']};
const HUE=['bg-amber-400','bg-sky-600','bg-emerald-600','bg-violet-600','bg-rose-500','bg-slate-700'];
const hue=(s:string)=>HUE[[...String(s||'?')].reduce((a,c)=>a+c.charCodeAt(0),0)%HUE.length];
const COLS='grid grid-cols-[minmax(240px,1.6fr)_minmax(0,1fr)_110px_minmax(0,1fr)_140px_40px] items-center gap-4 px-5';
const linesOf=(r:Row)=>Array.isArray(r.payload.lines)?r.payload.lines:[];
const Logo=({name,size=28}:{name:string;size?:number})=><span className={`grid shrink-0 place-items-center rounded-md font-semibold text-white ${hue(name)}`} style={{width:size,height:size,fontSize:size*.45}}>{String(name||'?')[0].toUpperCase()}</span>;

export default function OrdersPage(){
 const meta=useMeta();const toast=useToast();
 const {rows,loading,err,reload}=useRows('purchaseorders',{sort:'created_at',dir:'DESC',limit:1000});
 const sp=useSearchParams();
 // a link can open the list on one supplier (?supplier=, from the supplier card's Orders button) or on a search (?q=)
 const [chip,setChip]=useState('all');const [q,setQ]=useState(()=>sp.get('q')||'');const [sort,setSort]=useState<'new'|'old'>('new');const [grid,setGrid]=useState(false);const [filterOpen,setFilterOpen]=useState(false);const [supplier,setSupplier]=useState(()=>sp.get('supplier')||'');
 useEffect(()=>{setQ(sp.get('q')||'');setSupplier(sp.get('supplier')||'');},[sp]);
 const [ask,setAsk]=useState(false);const [cart,setCart]=useState<null|'blank'|'suggest'>(null);const [open,setOpen]=useState<Row|null>(null);
 const same=(a:any,b:any)=>String(a||'').trim().toLowerCase()===String(b||'').trim().toLowerCase();
 const kept=rows.filter(r=>r.status!=='archived');
 // the supplier and the search narrow the list and its chip counts alike; All and the working chips leave cancelled orders out,
 // the Cancelled chip lists them
 const base=kept.filter(r=>(!supplier||same(r.payload.supplier,supplier))&&(!q||`${r.payload.poNumber} ${r.payload.supplier} ${linesOf(r).map((l:any)=>l.product).join(' ')}`.toLowerCase().includes(q.toLowerCase())));
 const live=base.filter(r=>r.status!=='cancelled');
 const count=(k:string)=>k==='all'?live.length:base.filter(r=>GROUP[r.status]===k).length;
 // the supplier picked from a link stays in the list even when they have no orders yet
 const suppliers=[...new Set([...kept.map(r=>String(r.payload.supplier||'')),supplier])].filter(Boolean).sort();
 let shown=(chip==='cancelled'?base:live).filter(r=>chip==='all'||GROUP[r.status]===chip);
 if(sort==='old')shown=[...shown].reverse();
 if(cart)return <NewOrder mode={cart} onClose={()=>setCart(null)} onDone={()=>{setCart(null);reload();}}/>;
 return <div>
  <div className='mb-5 flex flex-wrap items-center gap-3'>
   <div className='relative'><button onClick={()=>setFilterOpen(o=>!o)} className='inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-[14px] text-slate-700 hover:bg-slate-50'><Filter size={15}/>Filter{supplier&&<span className='rounded-full bg-[#E8F1FC] px-2 text-[12px] text-[#1565C0]'>1</span>}</button>
    {filterOpen&&<div className='absolute left-0 z-30 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl'><label className='text-[12px] text-slate-500'>Supplier<select data-native value={supplier} onChange={e=>{setSupplier(e.target.value);setFilterOpen(false);}} className='mt-1 w-full rounded-lg border border-slate-200 px-2 py-2 text-[13.5px] text-slate-800'><option value=''>Any supplier</option>{suppliers.map(s=><option key={s}>{s}</option>)}</select></label></div>}</div>
   <div className='relative min-w-[200px] flex-1 max-w-sm'><Search size={15} className='absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400'/><input aria-label='Search orders' value={q} onChange={e=>setQ(e.target.value)} placeholder='Search orders' className='w-full rounded-full border border-slate-200 bg-white py-2 pl-10 pr-4 text-[13.5px] outline-none focus:border-[#1976D2]'/></div>
   {supplier&&<span className='inline-flex items-center gap-1.5 rounded-full bg-[#E8F1FC] py-1.5 pl-3 pr-2 text-[13px] text-[#1565C0]'>Supplier: <b className='font-semibold'>{supplier}</b><button type='button' aria-label='Show every supplier' onClick={()=>setSupplier('')} className='grid h-5 w-5 place-items-center rounded-full hover:bg-white/70'><X size={13}/></button></span>}
   <div className='flex-1'/>
   {meta.can('purchaseorders','create')&&<button onClick={()=>setAsk(true)} className='rounded-full bg-[#1976D2] px-5 py-2.5 text-[14px] font-semibold text-white shadow-sm hover:bg-[#1565C0]'>+ Create a new order</button>}
  </div>
  <div className='mb-4 flex flex-wrap items-center gap-2'>
   {CHIPS.map(c=>{const on=c.key===chip;return <button key={c.key} onClick={()=>setChip(c.key)} className={`rounded-lg px-3 py-1.5 text-[13.5px] ${on?'bg-[#E8F1FC] font-semibold text-[#1565C0]':'text-slate-600 hover:bg-slate-100'}`}>{c.label} <span className='text-slate-400'>{count(c.key)}</span></button>;})}
   <div className='flex-1'/>
   <div className='inline-flex rounded-lg border border-slate-200 p-0.5'><button aria-label='List view' aria-pressed={!grid} onClick={()=>setGrid(false)} className={`rounded-md p-1.5 ${!grid?'bg-slate-100':''}`}><List size={15}/></button><button aria-label='Card view' aria-pressed={grid} onClick={()=>setGrid(true)} className={`rounded-md p-1.5 ${grid?'bg-slate-100':''}`}><LayoutGrid size={15}/></button></div>
   <select data-native aria-label='Sort orders' value={sort} onChange={e=>setSort(e.target.value as any)} className='rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[13px]'><option value='new'>Sort: Newest first</option><option value='old'>Sort: Oldest first</option></select>
  </div>
  {loading?<Loading/>:err?<p className='text-red-600'>{err}</p>:!shown.length?<div className='rounded-2xl border border-slate-200 bg-white'><Empty title={supplier?`No orders from ${supplier} yet`:'No orders here'} sub={supplier?'Create a new order to restock from this supplier.':'Create a new order to restock from your suppliers.'}/></div>:
  grid?<div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>{shown.map(r=>{const b=BADGE[r.status]||['—','neutral'];return <button key={r.id} onClick={()=>setOpen(r)} className='rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-slate-300'>
    <div className='flex items-center justify-between'><p className='font-semibold text-slate-900'>Order Ref# {r.payload.poNumber}</p><Badge tone={b[1]}>{b[0]}</Badge></div>
    <p className='mt-1 text-[12.5px] text-slate-500'>{fmtDate(r.payload.orderDate)} · {linesOf(r).reduce((s:number,l:any)=>s+Number(l.quantity||0),0)} items ordered</p>
    <div className='mt-3 flex items-center justify-between'><span className='inline-flex items-center gap-2 text-[13.5px]'><Logo name={r.payload.supplier}/>{r.payload.supplier}</span><b>{money(r.payload.total)}</b></div></button>;})}</div>:
  <div className='max-h-[max(320px,calc(100dvh/var(--z)-170px))] divide-y divide-slate-100 overflow-auto rounded-2xl border border-slate-200 bg-white'>
   <div className={`${COLS} sticky top-0 z-10 bg-[#fafbfb] py-3 text-[12px] font-semibold uppercase tracking-wide text-slate-500`}><span>Order</span><span>Supplier</span><span>Total</span><span>Created by</span><span>Status</span><span/></div>
   {shown.map(r=>{const ls=linesOf(r);const b=BADGE[r.status]||['—','neutral'];const items=ls.reduce((s:number,l:any)=>s+Number(l.quantity||0),0);
   return <div key={r.id} role='button' tabIndex={0} onClick={()=>setOpen(r)} onKeyDown={e=>{if(e.key==='Enter')setOpen(r);}} className={`${COLS} cursor-pointer py-4 hover:bg-slate-50/70`}>
    <div className='flex items-center gap-3'><span className='grid h-10 w-10 place-items-center rounded-lg bg-slate-100 text-slate-500'><Package size={18}/></span><div><p className='text-[14.5px] font-semibold text-slate-900'>Order Ref# {r.payload.poNumber} <span className='ml-1 text-[12px] font-normal text-slate-400'>{r.payload.orderDate||String(r.created_at).slice(0,10)}</span></p><p className='text-[12.5px] text-slate-500'>{items} Items Ordered</p></div></div>
    <span className='inline-flex min-w-0 items-center gap-2 text-[13.5px] text-slate-700'><Logo name={r.payload.supplier}/><span className='truncate'>{r.payload.supplier}</span></span>
    <span className='text-[14px] font-semibold text-slate-900'>{money(r.payload.total)}</span>
    <span className='inline-flex items-center gap-2 text-[13px] text-slate-600'>{r.payload.createdBy?<><span className='grid h-7 w-7 place-items-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600'>{initials(String(r.payload.createdBy).split('@')[0].replace(/[._]/g,' '))}</span>{String(r.payload.createdBy).split('@')[0]}</>:<span className='text-slate-400'>—</span>}</span>
    <span><Badge tone={b[1]}>{b[0]}</Badge>{ls.some((l:any)=>Number(l.received)>0)&&r.status!=='received'&&<span className='ml-2 text-[12px] text-slate-500'>{ls.filter((l:any)=>Number(l.received)>0).length} Batches</span>}</span>
    <MoreVertical size={16} className='text-slate-400'/></div>;})}</div>}
  {ask&&<div className='fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)setAsk(false);}}>
   <div role='dialog' aria-modal='true' aria-label='Create an order' className='w-full max-w-[520px] rounded-2xl bg-white p-6 shadow-2xl'>
    <div className='flex items-start justify-between'><div><h3 className='text-[18px] font-semibold'>Create an order</h3><p className='text-[13px] text-slate-500'>How would you like to start?</p></div><button aria-label='Close' onClick={()=>setAsk(false)} className='rounded p-1 text-slate-500 hover:bg-slate-100'><X size={18}/></button></div>
    <div className='mt-5 grid grid-cols-2 gap-3'>
     <button onClick={()=>{setAsk(false);setCart('blank');}} className='rounded-2xl border border-slate-200 p-5 text-center hover:border-[#1976D2] hover:bg-[#F5F9FE]'><span className='mx-auto grid h-14 w-14 place-items-center rounded-full bg-slate-100 text-slate-600'><PencilLine size={22}/></span><p className='mt-3 font-semibold text-slate-900'>Build from scratch</p><p className='mt-1 text-[12.5px] text-slate-500'>Start with an empty order and pick every product yourself.</p></button>
     <button onClick={()=>{setAsk(false);setCart('suggest');}} className='rounded-2xl border border-slate-200 p-5 text-center hover:border-[#1976D2] hover:bg-[#F5F9FE]'><span className='mx-auto grid h-14 w-14 place-items-center rounded-full bg-slate-100 text-slate-600'><Sparkles size={22}/></span><p className='mt-3 font-semibold text-slate-900'>Suggest for me</p><p className='mt-1 text-[12.5px] text-slate-500'>We&apos;ll pre-fill your order based on low and empty stock levels.</p></button>
    </div></div></div>}
  {open&&<OrderDetail row={open} onClose={()=>setOpen(null)} onChanged={()=>{setOpen(null);reload();}}/>}
 </div>;
}

function OrderDetail({row,onClose,onChanged}:{row:Row;onClose:()=>void;onChanged:()=>void}){
 const meta=useMeta();const toast=useToast();const [busy,setBusy]=useState('');const [err,setErr]=useState('');const [rcv,setRcv]=useState(false);const [cancel,setCancel]=useState(false);
 const [sup,setSup]=useState<Record<string,any>|null>(null);const [send,setSend]=useState(false);
 const p=row.payload;const ls=linesOf(row);const b=BADGE[row.status]||['—','neutral'];const supplier=sup||{};
 useEffect(()=>{api<any>(`/modules/suppliers?where=${encodeURIComponent(JSON.stringify({name:row.payload.supplier}))}&limit=1`).then(r=>setSup(r.data?.[0]?.payload||{})).catch(()=>setSup({}));},[row]);
 const run=async(action:string,input:any={},msg:string)=>{setBusy(action);setErr('');try{await api(`/modules/purchaseorders/${row.id}/actions/${action}`,{method:'POST',body:JSON.stringify(input)});toast.push('ok',msg);onChanged();}catch(x:any){setErr(x.message);}finally{setBusy('');}};
 const markSent=()=>{if(!supplier.email){setErr(`${p.supplier} has no email address. Add one under Suppliers first.`);return;}run('email_supplier',{toEmail:supplier.email},'Order marked as sent');};
 if(send)return <SendOrder row={row} supplier={supplier} onClose={()=>setSend(false)} onSent={()=>{setSend(false);onChanged();}}/>;
 if(rcv)return <ReceiveDelivery po={row} money={(n:number)=>money(n)} onClose={()=>setRcv(false)} onDone={()=>{setRcv(false);onChanged();}}/>;
 const Info=({label,children}:{label:string;children:React.ReactNode})=><div><dt className='text-slate-500'>{label}</dt><dd className='text-slate-900'>{children||'—'}</dd></div>;
 return <div className='fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div role='dialog' aria-modal='true' aria-label={`Order ${p.poNumber}`} className='flex max-h-[calc(92dvh/var(--z))] w-full max-w-[720px] flex-col rounded-2xl bg-white shadow-2xl'>
   <div className='flex items-start justify-between border-b border-slate-100 p-5'><div><p className='text-[12px] text-slate-500'>Purchase order</p><h3 className='flex items-center gap-2 text-[19px] font-semibold'>Order Ref# {p.poNumber}<Badge tone={b[1]}>{b[0]}</Badge></h3></div><button aria-label='Close' onClick={onClose} className='rounded p-1 text-slate-500 hover:bg-slate-100'><X size={18}/></button></div>
   <div className='min-h-0 flex-1 overflow-y-auto p-5'>
    <section className='rounded-xl border border-slate-200 p-4'><p className='flex items-center gap-2 text-[15px] font-semibold text-slate-900'><Logo name={p.supplier} size={24}/>{p.supplier}</p>
     <dl className='mt-3 grid gap-3 text-[13px] sm:grid-cols-2'><Info label='Contact person'>{supplier.contactPerson}</Info><Info label='Phone'>{supplier.phone}</Info><Info label='Email'>{supplier.email}</Info><Info label='Address'>{supplier.address}</Info><Info label='Payment terms'>{supplier.paymentTerms}</Info></dl></section>
    <dl className='mt-4 grid grid-cols-2 gap-3 text-[13px] sm:grid-cols-4'><Info label='Ordered'>{fmtDate(p.orderDate)}</Info><Info label='Expected'>{fmtDate(p.expectedDate)}</Info><Info label='Emailed'>{p.emailedAt?fmtDate(p.emailedAt):''}</Info><Info label='Supplier invoice no.'>{p.supplierInvoiceNo}</Info></dl>
    <table className='mt-5 w-full text-left text-[13.5px]'><thead className='border-b border-slate-200 text-[12px] uppercase tracking-wide text-slate-500'><tr><th className='py-2'>Product</th><th className='py-2'>Qty</th><th className='py-2'>Received</th><th className='py-2 text-right'>Unit cost</th><th className='py-2 text-right'>Amount</th></tr></thead>
     <tbody className='divide-y divide-slate-100'>{ls.map((l:any,i:number)=><tr key={i}><td className='py-2.5 pr-2'>{l.product}</td><td className='py-2.5'>{l.quantity}</td><td className='py-2.5'>{l.received||0}</td><td className='py-2.5 text-right'>{money(l.unitCost)}</td><td className='py-2.5 text-right'>{money(Number(l.quantity)*Number(l.unitCost))}</td></tr>)}
      {!ls.length&&<tr><td colSpan={5} className='py-6 text-center text-slate-500'>No products on this order yet.</td></tr>}</tbody></table>
    <p className='mt-4 flex justify-between border-t border-slate-200 pt-3 text-[15px] font-semibold'><span>Total</span><span>{money(p.total)}</span></p>
    {p.notes&&<p className='mt-3 text-[13px] text-slate-600'><b>Notes:</b> {p.notes}</p>}
    {['draft','submitted'].includes(row.status)&&<p className='mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800'>This order is not approved yet.</p>}
    {sup&&!supplier.email&&<p className='mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800'>{p.supplier} has no email address. Add one under Suppliers to email this order.</p>}
    {err&&<p role='alert' className='mt-4 rounded-lg bg-red-50 p-3 text-[13px] text-red-600'>{err}</p>}
   </div>
   <div className='flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 p-4'>
    {['draft','submitted','approved'].includes(row.status)&&meta.can('purchaseorders','edit')&&<span className='mr-auto'><Btn kind='danger' onClick={()=>setCancel(true)}>Cancel order</Btn></span>}
    <Btn disabled={!sup||!ls.length} onClick={()=>{void printPurchaseOrder(row,supplier);}}><Printer size={15}/>Print / PDF</Btn>
    {!['cancelled','received'].includes(row.status)&&<Btn kind={['draft','submitted'].includes(row.status)?'outline':'primary'} disabled={!sup} onClick={()=>setSend(true)}><Send size={15}/>Send</Btn>}
    {row.status==='draft'&&<Btn kind='primary' disabled={!!busy||!ls.length} onClick={()=>run('submit',{},'Order submitted for approval')}>Submit order</Btn>}
    {row.status==='submitted'&&meta.can('purchaseorders','approve')&&<Btn kind='primary' disabled={!!busy} onClick={()=>run('approve',{},'Order approved')}>Approve</Btn>}
    {row.status==='approved'&&<Btn disabled={!!busy} onClick={markSent}>Mark as sent</Btn>}
    {['approved','ordered','partially_received'].includes(row.status)&&<Btn onClick={()=>setRcv(true)}>Receive stock</Btn>}
   </div>
  </div>
  {cancel&&<CancelOrder onClose={()=>setCancel(false)} onYes={()=>run('cancel',{},'Order cancelled')}/>}
 </div>;
}

// Purchase order → Send: the order as it goes to the supplier, with No., item and quantity only: no prices, here or in
// the PDF it sends. Items can be added (+ Add item, then choose a product), taken off, and their quantities changed.
// Email supplier saves the items and emails the order to the supplier the same way an invoice goes to a client (api
// posend.service): from the clinic's email with the PDF attached when that is connected, else in a new Gmail email with
// the link to its PDF, where staff press Send.
type SendPlan={to:string;contact:string;auto:boolean;via:string;file:string;local:boolean};
// from: the line of the order it was (null for an item added here); received: already delivered, so it stays
type SendLine={key:string;from:number|null;product:string;quantity:number;received:number};
function SendOrder({row,supplier,onClose,onSent}:{row:Row;supplier:Record<string,any>;onClose:()=>void;onSent:()=>void}){
 const toast=useToast();const p=row.payload;
 const [lines,setLines]=useState<SendLine[]>(()=>linesOf(row).map((l:any,i:number)=>({key:`o${i}`,from:i,product:String(l.product||''),quantity:Number(l.quantity)||0,received:Number(l.received)||0})));
 const [busy,setBusy]=useState(false);const [err,setErr]=useState('');const [plan,setPlan]=useState<SendPlan|null>(null);
 const {rows:prods}=useRows('products',{limit:2000});
 useEffect(()=>{api<SendPlan>(`/modules/purchaseorders/${row.id}/send-plan`).then(setPlan).catch((x:any)=>setErr(x.message));},[row.id]);
 // Escape closes the popup, but not while a product list is open (that list takes the Escape)
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.defaultPrevented)onClose();};window.addEventListener('keydown',k);return ()=>window.removeEventListener('keydown',k);},[onClose]);
 const products=useMemo(()=>prods.filter(r=>r.status==='active').map(r=>({name:String(r.payload.name||''),supplier:String(r.payload.supplier||''),stock:Number(r.payload.quantity)||0})).filter(x=>x.name).sort((a,b)=>a.name.localeCompare(b.name)),[prods]);
 const lc=(s:string)=>s.trim().toLowerCase();
 const edit=(key:string,ch:Partial<SendLine>)=>setLines(ls=>ls.map(l=>l.key===key?{...l,...ch}:l));
 const setQty=(l:SendLine,n:number)=>edit(l.key,{quantity:Math.max(Math.max(1,l.received),Math.min(100000,Math.floor(n)||0))});
 const choose=(l:SendLine,name:string)=>edit(l.key,{product:name});
 const add=()=>setLines(ls=>[...ls,{key:`n${Date.now()}`,from:null,product:'',quantity:1,received:0}]);
 const remove=(key:string)=>setLines(ls=>ls.filter(l=>l.key!==key));
 const blank=lines.some(l=>!l.product);
 const units=lines.reduce((s,l)=>s+l.quantity,0);
 const to=plan?plan.to:String(supplier.email||'');
 const go=async()=>{if(!plan)return;setErr('');setBusy(true);
  // without the clinic's email, Gmail opens in a tab that opens during the click (so the browser lets it through)
  const w=plan.auto?null:window.open('about:blank','_blank');
  try{const r=await api<{sent:boolean;to:string;via:string;file:string;subject:string;text:string}>(`/modules/purchaseorders/${row.id}/send`,{method:'POST',body:JSON.stringify({lines:lines.map(l=>({from:l.from,product:l.product,quantity:l.quantity}))})});
   if(r.sent)toast.push('ok',`Order ${p.poNumber} emailed to ${r.to} from ${r.via}, with ${r.file} attached.`);
   else{const gmail=`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(r.to)}&su=${encodeURIComponent(r.subject)}&body=${encodeURIComponent(r.text)}`;
    if(w){w.opener=null;w.location.href=gmail;}else window.open(gmail,'_blank','noopener');
    toast.push('ok',`Gmail opened with order ${p.poNumber} for ${p.supplier}. Press Send there.`);}
   onSent();}
  catch(x:any){w?.close();setErr(x.message);}finally{setBusy(false);}};
 // functions, not components, so the quantity box keeps the cursor while typing
 const nameOf=(l:SendLine)=>l.product||'the new item';
 const step=(l:SendLine)=><div className='inline-flex items-center rounded-lg border border-slate-300 bg-white'>
  <button type='button' aria-label={`Fewer ${nameOf(l)}`} disabled={l.quantity<=Math.max(1,l.received)} onClick={()=>setQty(l,l.quantity-1)} className='px-2.5 py-1.5 text-slate-500 hover:text-slate-900 disabled:opacity-30'><Minus size={14}/></button>
  <input aria-label={`${nameOf(l)} quantity`} inputMode='numeric' value={l.quantity} onChange={e=>setQty(l,Number(e.target.value.replace(/\D/g,'')))} className='w-12 text-center text-[14px] tabular-nums outline-none'/>
  <button type='button' aria-label={`More ${nameOf(l)}`} onClick={()=>setQty(l,l.quantity+1)} className='px-2.5 py-1.5 text-slate-500 hover:text-slate-900'><Plus size={14}/></button></div>;
 // the product list for an added item: this supplier's products first, none that is already on the order
 const picker=(l:SendLine)=>{const taken=new Set(lines.filter(x=>x.key!==l.key&&x.product).map(x=>lc(x.product)));const free=products.filter(x=>!taken.has(lc(x.name)));
  const opt=(x:typeof products[number])=><option key={x.name} value={x.name}>{x.name}</option>;
  const own=free.filter(x=>lc(x.supplier)===lc(String(p.supplier||'')));const other=free.filter(x=>lc(x.supplier)!==lc(String(p.supplier||'')));
  return <select aria-label='Choose a product' value={l.product} onChange={e=>choose(l,e.target.value)} className={`w-full min-w-0 rounded-lg border bg-white px-2.5 py-1.5 text-[13.5px] outline-none focus:border-[#1976D2] ${l.product?'border-slate-300 font-medium text-slate-900':'border-[#1976D2] text-slate-500'}`}>
   <option value=''>Choose a product…</option>
   {own.length>0&&<optgroup label={`From ${p.supplier}`}>{own.map(opt)}</optgroup>}
   {other.length>0&&<optgroup label={own.length?'Other products':'Products'}>{other.map(opt)}</optgroup>}</select>;};
 return <div className='fixed inset-0 z-[60] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div role='dialog' aria-modal='true' aria-label={`Send order ${p.poNumber}`} className='flex max-h-[calc(92dvh/var(--z))] w-full max-w-[740px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl'>
   <div className='flex items-start justify-between border-b border-slate-100 px-6 py-5'>
    <div><p className='text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500'>Send purchase order</p><h3 className='mt-0.5 text-[19px] font-semibold text-slate-900'>Order Ref# {p.poNumber}</h3></div>
    <button aria-label='Close' onClick={onClose} className='rounded-lg p-1.5 text-slate-500 hover:bg-slate-100'><X size={18}/></button></div>
   <div className='min-h-0 flex-1 overflow-y-auto px-6 py-5'>
    <div className='grid grid-cols-[1fr_auto] gap-6 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3.5 text-[13px]'>
     <div className='min-w-0'><p className='text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500'>To</p>
      <p className='mt-1 flex items-center gap-2 text-[15px] font-semibold text-slate-900'><Logo name={p.supplier} size={22}/>{p.supplier}</p>
      <p className='mt-0.5 truncate text-slate-600'>{supplier.contactPerson?`${supplier.contactPerson} · `:''}{to||<span className='text-red-600'>No email address</span>}</p></div>
     <dl className='space-y-1 text-right'><div><dt className='inline text-slate-500'>Ordered </dt><dd className='inline font-medium text-slate-800'>{fmtDate(p.orderDate||row.created_at)}</dd></div>
      {p.expectedDate&&<div><dt className='inline text-slate-500'>Needed by </dt><dd className='inline font-medium text-slate-800'>{fmtDate(p.expectedDate)}</dd></div>}</dl></div>
    <table className='mt-5 w-full text-[13.5px]'>
     <thead><tr className='border-b border-slate-200 text-left text-[11px] uppercase tracking-[0.1em] text-slate-500'><th className='w-10 pb-2 font-semibold'>No.</th><th className='pb-2 font-semibold'>Item</th><th className='pb-2 text-center font-semibold'>Quantity</th><th className='w-10 pb-2'><span className='sr-only'>Remove</span></th></tr></thead>
     <tbody className='divide-y divide-slate-100'>{lines.map((l,i)=><tr key={l.key} className={l.from===null?'bg-[#F5F9FE]':''}>
      <td className='py-2.5 pl-1 tabular-nums text-slate-500'>{i+1}</td>
      <td className='py-2.5 pr-3'>{l.from===null?picker(l):<span className='font-medium text-slate-900'>{l.product}</span>}
       {l.received>0&&<span className='block text-[11.5px] text-slate-500'>{l.received} already received</span>}</td>
      <td className='py-2.5 text-center'>{step(l)}</td>
      <td className='py-2.5 text-right'><button type='button' aria-label={`Remove ${nameOf(l)}`} title={l.received>0?'Already received, so it stays on the order':'Remove from the order'} disabled={l.received>0} onClick={()=>remove(l.key)} className='rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400'><Trash2 size={16}/></button></td></tr>)}
      {!lines.length&&<tr><td colSpan={4} className='py-6 text-center text-slate-500'>No items on the order. Add one below.</td></tr>}</tbody></table>
    <button type='button' onClick={add} disabled={!products.length} className='mt-2 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[13.5px] font-semibold text-[#1976D2] hover:bg-[#F5F9FE] disabled:opacity-50'><Plus size={16}/>Add item</button>
    <p className='mt-2 border-t border-slate-200 pt-3 text-[13px] text-slate-500'>{lines.length} item{lines.length===1?'':'s'} · {units} units</p>
    {blank&&<p className='mt-3 rounded-lg bg-[#F5F9FE] px-3 py-2 text-[12.5px] text-[#1565C0]'>Choose a product for the new item, or remove it.</p>}
    {plan&&to&&<div className='mt-4 flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-[13px] leading-relaxed text-slate-600'><Mail size={15} className='mt-0.5 shrink-0 text-[#1976D2]'/>
     <div>{plan.auto?<span>Email supplier saves these items and sends the order to <b className='text-slate-800'>{to}</b> from <b className='text-slate-800'>{plan.via}</b>, with <b className='text-slate-800'>{plan.file}</b> attached.</span>
      :<span>Email supplier saves these items and opens a new Gmail email to <b className='text-slate-800'>{to}</b> with a short message and the link to <b className='text-slate-800'>{plan.file}</b>. Press Send in Gmail.</span>}
      {!plan.auto&&plan.local&&<p className='mt-1.5 text-[12px] text-amber-700'>The PDF link in the email opens only on this computer until the CRM is online (PUBLIC_API_URL on the server).</p>}</div></div>}
    {plan&&!to&&<p className='mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800'>{p.supplier} has no email address. Add one under Suppliers first.</p>}
    {err&&<p role='alert' className='mt-3 rounded-lg bg-red-50 p-3 text-[13px] text-red-600'>{err}</p>}
   </div>
   <div className='flex justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4'><Btn onClick={onClose}>Cancel</Btn>
    <Btn kind='primary' disabled={busy||!plan||!to||!lines.length||blank} onClick={go}><Mail size={15}/>{busy?(plan?.auto?'Sending…':'Opening…'):'Email supplier'}</Btn></div>
  </div></div>;
}

function CancelOrder({onClose,onYes}:{onClose:()=>void;onYes:()=>void|Promise<void>}){
 return <div className='fixed inset-0 z-[60] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div role='alertdialog' aria-modal='true' aria-label='Cancel order' className='w-full max-w-[360px] rounded-2xl bg-white p-6 text-center shadow-2xl'>
   <span className='mx-auto grid h-11 w-11 place-items-center rounded-full border-2 border-[#1976D2] text-[#1976D2]'><XCircle size={20}/></span>
   <h3 className='mt-3 text-[17px] font-semibold'>Cancel Order</h3><p className='mt-1 text-[13px] text-slate-500'>Cancelling this order removes it permanently. Items are not returned to stock.</p>
   <div className='mt-5 flex justify-center gap-2'><Btn onClick={onClose}>Keep order</Btn><Btn kind='danger' onClick={()=>onYes()}>Yes, cancel order</Btn></div></div></div>;
}

type Item={id:string;name:string;sku:string;supplier:string;stock:number;par:number;cost:number;category:string};
function NewOrder({mode,onClose,onDone}:{mode:'blank'|'suggest';onClose:()=>void;onDone:()=>void}){
 const toast=useToast();
 const {rows,loading}=useRows('products',{limit:2000});
 const items:Item[]=useMemo(()=>rows.filter(r=>r.status==='active').map(r=>({id:r.id,name:String(r.payload.name),sku:String(r.payload.sku||''),supplier:String(r.payload.supplier||'')||'No supplier',stock:Number(r.payload.quantity)||0,par:Number(r.payload.reorderLevel)||0,cost:Number(r.payload.unitCost)||0,category:String(r.payload.category||'Other')})),[rows]);
 const [cart,setCart]=useState<Record<string,number>>({});const [q,setQ]=useState('');const [cat,setCat]=useState('');const [sup,setSup]=useState('');const [below,setBelow]=useState(false);
 const [review,setReview]=useState(false);const [busy,setBusy]=useState('');const [err,setErr]=useState('');const [confirmCancel,setConfirmCancel]=useState(false);
 const low=(i:Item)=>i.par>0&&i.stock<i.par;
 useEffect(()=>{if(mode==='suggest'&&items.length&&!Object.keys(cart).length){const s:Record<string,number>={};items.filter(i=>low(i)||i.stock<=0).forEach(i=>{s[i.id]=Math.max(1,(i.par||1)-i.stock);});setCart(s);}},[mode,items]);// eslint-disable-line react-hooks/exhaustive-deps
 const cats=useMemo(()=>{const m=new Map<string,number>();items.forEach(i=>m.set(i.category,(m.get(i.category)||0)+1));return [...m.entries()].sort();},[items]);
 const sups=useMemo(()=>{const m=new Map<string,number>();items.forEach(i=>m.set(i.supplier,(m.get(i.supplier)||0)+1));return [...m.entries()].sort();},[items]);
 const shown=items.filter(i=>(!cat||i.category===cat)&&(!sup||i.supplier===sup)&&(!below||low(i))&&(!q||`${i.name} ${i.sku}`.toLowerCase().includes(q.toLowerCase())));
 const inCart=items.filter(i=>cart[i.id]>0);
 const groups=useMemo(()=>{const m=new Map<string,Item[]>();inCart.forEach(i=>m.set(i.supplier,[...(m.get(i.supplier)||[]),i]));return [...m.entries()];},[inCart]);
 const units=inCart.reduce((s,i)=>s+cart[i.id],0);const total=inCart.reduce((s,i)=>s+cart[i.id]*i.cost,0);
 const set=(id:string,n:number)=>setCart(c=>{const x={...c};if(n<=0)delete x[id];else x[id]=n;return x;});
 const Step=({id}:{id:string})=><div className='inline-flex items-center rounded-lg border border-slate-300 bg-white'><button aria-label='Decrease' onClick={()=>set(id,(cart[id]||0)-1)} className='px-2.5 py-1.5 text-slate-500 hover:text-slate-900'><Minus size={14}/></button><input aria-label='Quantity' value={cart[id]||0} onChange={e=>set(id,Math.max(0,Math.floor(Number(e.target.value)||0)))} className='w-10 text-center text-[14px] outline-none'/><button aria-label='Increase' onClick={()=>set(id,(cart[id]||0)+1)} className='px-2.5 py-1.5 text-slate-500 hover:text-slate-900'><Plus size={14}/></button></div>;
 const place=async(submit:boolean)=>{setErr('');setBusy(submit?'place':'draft');
  try{const out=await api<any>('/modules/purchaseorders/create-orders',{method:'POST',body:JSON.stringify({submit,orders:groups.map(([supplier,list])=>({supplier,lines:list.map(i=>({product:i.name,quantity:cart[i.id],unitCost:i.cost}))}))})});
   toast.push('ok',`${out.orders.length} order${out.orders.length===1?'':'s'} ${submit?'placed':'saved as draft'}: ${out.orders.map((o:any)=>o.poNumber).join(', ')}`);onDone();}
  catch(x:any){setErr(x.message);}finally{setBusy('');}};
 return <div className='fixed inset-0 z-50 flex bg-white'>
  <aside className='hidden w-[260px] shrink-0 flex-col border-r border-slate-200 p-5 md:flex'>
   <button onClick={()=>Object.keys(cart).length?setConfirmCancel(true):onClose()} className='inline-flex items-center gap-1.5 text-[13.5px] text-slate-600 hover:text-slate-900'><ArrowLeft size={15}/>All orders</button>
   <h2 className='mt-5 text-[20px] font-semibold text-slate-900'>New order</h2><p className='text-[12.5px] text-slate-500'>Draft</p>
   <div className='mt-6 border-t border-slate-100 pt-5'><p className='text-[11.5px] font-semibold uppercase tracking-wide text-slate-500'>Category</p>
    <button onClick={()=>setCat('')} className={`mt-2 flex w-full justify-between rounded-lg px-2 py-2 text-[14px] ${!cat?'bg-[#E8F1FC] font-semibold text-[#1565C0]':'text-slate-700 hover:bg-slate-50'}`}>All products<span>{items.length}</span></button>
    {cats.map(([c,n])=><button key={c} onClick={()=>setCat(c)} className={`flex w-full justify-between rounded-lg px-2 py-2 text-[14px] ${cat===c?'bg-[#E8F1FC] font-semibold text-[#1565C0]':'text-slate-700 hover:bg-slate-50'}`}>{c}<span className='text-slate-500'>{n}</span></button>)}</div>
   <div className='mt-5'><p className='text-[11.5px] font-semibold uppercase tracking-wide text-slate-500'>Supplier</p>
    <button onClick={()=>setSup('')} className={`mt-2 flex w-full justify-between rounded-lg px-2 py-2 text-[14px] ${!sup?'bg-[#E8F1FC] font-semibold text-[#1565C0]':'text-slate-700 hover:bg-slate-50'}`}>Any supplier<span>{sups.length}</span></button>
    <div className='max-h-48 overflow-y-auto'>{sups.map(([s])=><button key={s} onClick={()=>setSup(s)} className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[14px] ${sup===s?'bg-[#E8F1FC] font-semibold text-[#1565C0]':'text-slate-700 hover:bg-slate-50'}`}><Logo name={s} size={20}/><span className='truncate'>{s}</span></button>)}</div></div>
   <div className='mt-5'><p className='text-[11.5px] font-semibold uppercase tracking-wide text-slate-500'>Quick</p>
    <button onClick={()=>setBelow(b=>!b)} className={`mt-2 flex w-full items-center justify-between rounded-lg px-2 py-2 text-[14px] ${below?'bg-[#E8F1FC] font-semibold text-[#1565C0]':'text-slate-700 hover:bg-slate-50'}`}><span className='flex items-center gap-2'><span className={`h-2 w-2 rounded-full ${below?'bg-[#1976D2]':'bg-slate-300'}`}/>Below par stock</span><span>{items.filter(low).length}</span></button></div>
   <button onClick={()=>Object.keys(cart).length?setConfirmCancel(true):onClose()} className='mt-6 inline-flex items-center gap-2 text-[14px] font-semibold text-red-600'><XCircle size={16}/>Cancel Order</button>
  </aside>
  <main className='flex min-w-0 flex-1 flex-col'>
   {review?<div className='flex-1 overflow-y-auto p-6'><button onClick={()=>setReview(false)} className='inline-flex items-center gap-1.5 text-[13.5px] text-slate-600 hover:text-slate-900'><ArrowLeft size={15}/>Back to products</button>
    <h2 className='mt-3 text-[22px] font-semibold'>Review your order</h2><p className='text-[13.5px] text-slate-500'>One purchase order is created for each supplier.</p>
    <div className='mt-5 space-y-4'>{groups.map(([s,list])=><section key={s} className='rounded-2xl border border-slate-200'><header className='flex items-center justify-between border-b border-slate-100 px-5 py-3'><span className='inline-flex items-center gap-2 font-semibold'><Logo name={s} size={24}/>{s}</span><b>{money(list.reduce((t,i)=>t+cart[i.id]*i.cost,0))}</b></header>
     <ul className='divide-y divide-slate-100'>{list.map(i=><li key={i.id} className='flex justify-between px-5 py-2.5 text-[14px]'><span>{i.name} <span className='text-slate-400'>× {cart[i.id]}</span></span><span>{money(cart[i.id]*i.cost)}</span></li>)}</ul></section>)}</div></div>:
   <><div className='flex items-center gap-4 border-b border-slate-100 p-5'><div className='relative max-w-[560px] flex-1'><Search size={16} className='absolute left-4 top-1/2 -translate-y-1/2 text-slate-500'/><input aria-label='Search by product or SKU' value={q} onChange={e=>setQ(e.target.value)} placeholder='Search by product or SKU' className='h-11 w-full rounded-lg border border-slate-300 pl-11 pr-4 text-[14.5px] outline-none focus:border-[#1976D2]'/></div><span className='text-[13px] text-slate-500'>{shown.length} products</span></div>
   <div className='flex-1 overflow-y-auto'>{loading?<Loading/>:!shown.length?<Empty title='No products match'/>:<ul className='divide-y divide-slate-100'>{shown.map(i=>{const on=cart[i.id]>0;return <li key={i.id} className={`grid grid-cols-[minmax(220px,2fr)_minmax(140px,1fr)_80px_90px_130px] items-center gap-4 px-5 py-3.5 ${on?'bg-[#F5F9FE]':''}`}>
    <div className='flex min-w-0 items-center gap-4'><span className='grid h-12 w-12 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-400'><Package size={20}/></span><div className='min-w-0'><p className='truncate text-[15px] font-medium text-slate-900'>{i.name}</p><p className='text-[12.5px] text-slate-500'>{i.sku}</p></div></div>
    <span className='inline-flex min-w-0 items-center gap-2 text-[14px] text-slate-700'><Logo name={i.supplier} size={20}/><span className='truncate'>{i.supplier}</span></span>
    <span className='text-center text-[13.5px]'><b className={low(i)||i.stock<=0?'text-red-600':'text-slate-700'}>{i.stock}/{i.par}</b>{i.stock<=0&&<span className='block text-[11.5px] font-semibold text-red-600'>Stock 0</span>}</span>
    <span className='text-right text-[15px] font-semibold'>{money(i.cost)}</span>
    <span className='text-right'>{on?<Step id={i.id}/>:<button onClick={()=>set(i.id,1)} className='inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-[14px] hover:bg-slate-50'><Plus size={15}/>Add</button>}</span></li>;})}</ul>}</div></>}
  </main>
  <aside className='flex w-[400px] shrink-0 flex-col border-l border-slate-200'>
   <div className='flex items-start justify-between p-5'><div><h3 className='text-[17px] font-semibold'>Order cart</h3><p className='text-[13px] text-slate-500'>{units} units • {groups.length} supplier{groups.length===1?'':'s'}</p></div><button onClick={()=>setCart({})} className='inline-flex items-center gap-1.5 text-[14px] text-slate-700 hover:text-slate-900'><XCircle size={16}/>Clear</button></div>
   <div className='flex-1 overflow-y-auto border-t border-slate-100'>{!groups.length?<p className='p-6 text-center text-[13.5px] text-slate-500'>Your cart is empty. Add products to start an order.</p>:groups.map(([s,list])=><div key={s} className='border-b border-slate-100 py-2'>
    <p className='flex items-center justify-between px-5 py-2 text-[14.5px] font-semibold'><span className='inline-flex items-center gap-2'><Logo name={s} size={22}/>{s}</span><span>{money(list.reduce((t,i)=>t+cart[i.id]*i.cost,0))}</span></p>
    {list.map(i=><div key={i.id} className='flex items-center gap-3 px-5 py-2'><span className='grid h-9 w-9 shrink-0 place-items-center rounded-md border border-slate-200 text-slate-400'><Package size={15}/></span><div className='min-w-0 flex-1'><p className='truncate text-[13.5px]'>{i.name}</p><p className='text-[12px] text-slate-500'>{money(i.cost)} each</p></div><Step id={i.id}/></div>)}</div>)}</div>
   <div className='border-t border-slate-200 p-5'>
    <p className='flex justify-between text-[13.5px] text-slate-500'><span>Subtotal</span><span>{money(total)}</span></p>
    <p className='mt-3 flex items-end justify-between border-t border-slate-100 pt-4'><span className='font-semibold'>Total</span><span className='text-[26px] font-semibold'>{money(total)}</span></p>
    {err&&<p role='alert' className='mt-3 rounded-lg bg-red-50 p-2.5 text-[13px] text-red-600'>{err}</p>}
    {review?<button disabled={!!busy||!units} onClick={()=>place(true)} className='mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#1976D2] py-4 text-[16px] font-semibold text-white hover:bg-[#1565C0] disabled:opacity-50'>{busy==='place'?'Placing…':`Place ${groups.length} order${groups.length===1?'':'s'}`}</button>
     :<button disabled={!units} onClick={()=>setReview(true)} className='mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#1976D2] py-4 text-[16px] font-semibold text-white hover:bg-[#1565C0] disabled:opacity-50'>Continue to review <ArrowRight size={18}/></button>}
    <button disabled={!!busy||!units} onClick={()=>place(false)} className='mt-3 w-full py-2 text-[15px] font-medium text-slate-800 hover:text-[#1976D2] disabled:opacity-50'>{busy==='draft'?'Saving…':'Save as draft'}</button>
   </div>
  </aside>
  {confirmCancel&&<CancelOrder onClose={()=>setConfirmCancel(false)} onYes={onClose}/>}
 </div>;
}
