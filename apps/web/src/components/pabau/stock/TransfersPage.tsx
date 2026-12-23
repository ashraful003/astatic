'use client';
// Stock → Transfers: every move of stock between locations. A transfer holds several products,
// can be kept as a draft, is sent (stock leaves the source at once) and is received in one go or in parts.
import React,{useEffect,useMemo,useState} from 'react';
import {ArrowRight,Package,Search,X} from 'lucide-react';
import {api} from '@/lib/api';
import {money,fmtDate} from '@/lib/format';
import {useMeta,Row} from '@/lib/meta';
import {useToast} from '../../ui';
import {useRows,Badge,Btn,Loading,Empty,ConfirmModal} from '../kit';

type Line={product:string;sku?:string;quantity:number;received:number};
const MAIN='Revere Main Branch';
const TABS=[{key:'all',label:'All'},{key:'draft',label:'Draft'},{key:'pending',label:'Pending'},{key:'partial',label:'Partial'},{key:'received',label:'Received'}];
const GROUP:Record<string,string>={draft:'draft',requested:'pending',approved:'pending',dispatched:'pending',variance:'partial',received:'received'};
const LABEL:Record<string,string>={draft:'Draft',pending:'Pending',partial:'Partial',received:'Received'};
const TONE:Record<string,'good'|'warn'|'info'|'neutral'>={draft:'neutral',pending:'info',partial:'warn',received:'good'};
const linesOf=(r:Row):Line[]=>Array.isArray(r.payload.lines)&&r.payload.lines.length?r.payload.lines:[{product:r.payload.product,quantity:Number(r.payload.quantity)||0,received:Number(r.payload.received)||0}];
const num=(r:Row)=>String(r.payload.transferNo||'').replace(/^TR-?0*/,'')||'—';
const by=(s:any)=>String(s||'').split('@')[0].replace(/[._]/g,' ').replace(/\b\w/g,c=>c.toUpperCase())||'—';

export default function TransfersPage(){
 const meta=useMeta();const toast=useToast();
 const {rows,loading,err,reload}=useRows('transfers',{sort:'created_at',dir:'DESC',limit:1000});
 const [tab,setTab]=useState('all');const [q,setQ]=useState('');const [page,setPage]=useState(1);const [per,setPer]=useState(20);
 const [edit,setEdit]=useState<Row|null|'new'>(null);const [view,setView]=useState<Row|null>(null);const [rcv,setRcv]=useState<Row|null>(null);const [del,setDel]=useState<Row|null>(null);
 const live=rows.filter(r=>GROUP[r.status]);
 const shown=live.filter(r=>(tab==='all'||GROUP[r.status]===tab)&&(!q||JSON.stringify([r.payload.transferNo,r.payload.fromBranch,r.payload.toBranch,linesOf(r).map(l=>l.product)]).toLowerCase().includes(q.toLowerCase())));
 const pages=Math.max(1,Math.ceil(shown.length/per));const slice=shown.slice((page-1)*per,page*per);
 useEffect(()=>setPage(1),[tab,q,per]);
 const canEdit=meta.can('transfers','edit');const canCreate=meta.can('transfers','create');const canDel=meta.can('transfers','archive');
 return <div>
  <div className='mb-2 flex flex-wrap items-center justify-end gap-3'>
   <div className='relative w-full max-w-[260px]'><Search size={15} className='absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400'/><input aria-label='Search transfers' value={q} onChange={e=>setQ(e.target.value)} placeholder='Search' className='w-full rounded-full border border-slate-200 bg-white py-2 pl-10 pr-4 text-[13.5px] outline-none focus:border-[#1976D2]'/></div>
   {canCreate&&<button onClick={()=>setEdit('new')} className='rounded-full bg-[#1976D2] px-5 py-2 text-[14px] font-semibold text-white shadow-sm hover:bg-[#1565C0]'>Create Transfer</button>}
  </div>
  <div role='tablist' className='relative mb-5 flex gap-1 overflow-x-auto border-b border-slate-200'>{TABS.map(t=>{const on=t.key===tab;const c=t.key==='all'?live.length:live.filter(r=>GROUP[r.status]===t.key).length;return <button key={t.key} role='tab' aria-selected={on} onClick={()=>setTab(t.key)} className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-4 pb-3 pt-1 text-[14.5px] transition sm:px-6 ${on?'border-[#1976D2] text-[#1976D2]':'border-transparent text-slate-600 hover:text-slate-900'}`}>{t.label}<span className='sr-only'> ({c})</span></button>;})}</div>
  <div className='overflow-hidden rounded-2xl border border-slate-200 bg-white'>
   {loading?<Loading/>:err?<p className='p-6 text-[13px] text-red-600'>{err}</p>:!shown.length?<Empty title='No transfers here' sub={tab==='all'?'Move stock between your locations with Create Transfer.':'Nothing matches this tab.'}/>:
   <div className='overflow-x-auto'><table className='w-full min-w-[1100px] text-left text-[13.5px]'>
    <thead className='bg-slate-50 text-[11.5px] font-semibold uppercase tracking-wide text-slate-500'><tr>{['ID','From','To','Status','Sent','Received','Value','Created by','Received by','Est. arrival','Actions'].map(h=><th key={h} className='px-5 py-3.5'>{h}</th>)}</tr></thead>
    <tbody className='divide-y divide-slate-100'>{slice.map(r=>{const g=GROUP[r.status];const ls=linesOf(r);const sent=ls.reduce((s,l)=>s+Number(l.quantity||0),0);const got=ls.reduce((s,l)=>s+Number(l.received||0),0);
     return <tr key={r.id} className='hover:bg-slate-50/60'>
      <td className='px-5 py-4 text-slate-700'>#{num(r)}</td>
      <td className='max-w-[160px] px-5 py-4 text-slate-700'>{r.payload.fromBranch||'—'}</td>
      <td className='max-w-[160px] px-5 py-4 text-slate-700'>{r.payload.toBranch||'—'}</td>
      <td className='px-5 py-4'><Badge tone={TONE[g]}>{LABEL[g]}</Badge></td>
      <td className='px-5 py-4'>{sent}</td><td className='px-5 py-4'>{got}</td>
      <td className='px-5 py-4'>{Number(r.payload.value||0).toFixed(2)}</td>
      <td className='px-5 py-4'>{by(r.payload.createdBy||r.payload.requestedBy)}</td>
      <td className='px-5 py-4'>{r.payload.receivedBy?by(r.payload.receivedBy):'—'}</td>
      <td className='px-5 py-4'>{r.payload.estArrival||String(r.created_at||'').slice(0,10)||'—'}</td>
      <td className='px-5 py-4'><div className='flex gap-6 whitespace-nowrap text-[14px] font-semibold text-slate-800'>
       {(g==='draft'||g==='partial')&&canEdit&&<button className='hover:text-[#1976D2]' onClick={()=>g==='draft'?setEdit(r):setView(r)}>Edit</button>}
       {(g==='pending'||g==='partial')&&canEdit&&<button className='hover:text-[#1976D2]' onClick={()=>setRcv(r)}>Receive</button>}
       {(g==='draft'||g==='partial')&&canDel&&<button className='hover:text-red-600' onClick={()=>setDel(r)}>Delete</button>}
       {(g==='received'||g==='pending')&&<button className='hover:text-[#1976D2]' onClick={()=>setView(r)}>Preview</button>}
      </div></td></tr>;})}</tbody></table></div>}
   {shown.length>0&&<div className='flex items-center justify-end gap-4 border-t border-slate-100 px-5 py-3 text-[13px] text-slate-500'>
    <label className='flex items-center gap-2'>Rows per page<select data-native value={per} onChange={e=>setPer(Number(e.target.value))} className='rounded-lg border border-slate-200 px-2 py-1'>{[10,20,50,100].map(n=><option key={n}>{n}</option>)}</select></label>
    <span>{(page-1)*per+1}–{Math.min(page*per,shown.length)} of {shown.length}</span>
    <div className='flex gap-1'><Btn kind='ghost' disabled={page<=1} onClick={()=>setPage(p=>p-1)}>‹</Btn><Btn kind='ghost' disabled={page>=pages} onClick={()=>setPage(p=>p+1)}>›</Btn></div></div>}
  </div>
  {edit&&<TransferModal row={edit==='new'?null:edit} onClose={()=>setEdit(null)} onDone={()=>{setEdit(null);reload();}} onDelete={edit!=='new'?()=>{const r=edit;setEdit(null);setDel(r as Row);}:undefined}/>}
  {view&&<DetailsModal row={view} onClose={()=>setView(null)}/>}
  {rcv&&<ReceiveModal row={rcv} onClose={()=>setRcv(null)} onDone={()=>{setRcv(null);reload();}}/>}
  {del&&<ConfirmModal title='Delete transfer?' danger confirm='Delete transfer' message={GROUP[del.status]==='draft'?'This draft will be removed.':'Units that have not arrived yet go back into stock at the source location. This cannot be undone.'} onClose={()=>setDel(null)}
   onYes={async()=>{await api(`/modules/transfers/${del.id}/delete-transfer`,{method:'POST'});toast.push('ok','Transfer deleted');setDel(null);reload();}}/>}
 </div>;
}

function useStock(){
 const {rows:products}=useRows('products',{limit:2000});const {rows:branches}=useRows('branches',{limit:200});
 const locs=useMemo(()=>{const s=new Set<string>(branches.map(b=>String(b.payload.name)));products.forEach(p=>s.add(String(p.payload.location||MAIN)));return [...s].filter(Boolean).sort((a,b)=>a===MAIN?-1:b===MAIN?1:a.localeCompare(b));},[branches,products]);
 return {products:products.filter(p=>p.status!=='archived'),locs};
}
const at=(p:Row,loc:string)=>String(p.payload.location||MAIN)===loc;

function Shell({title,sub,onClose,children,footer}:{title:string;sub?:string;onClose:()=>void;children:React.ReactNode;footer?:React.ReactNode}){
 return <div className='fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div role='dialog' aria-modal='true' aria-label={title} className='flex max-h-[calc(92vh/var(--z))] w-full max-w-[1000px] flex-col rounded-3xl bg-white shadow-2xl'>
   <div className='flex items-start justify-between px-7 pb-2 pt-7'><div><h3 className='text-[22px] font-semibold text-slate-900'>{title}</h3>{sub&&<p className='mt-3 text-[15px] text-slate-600'>{sub}</p>}</div><button aria-label='Close' onClick={onClose} className='rounded-lg p-1 text-slate-500 hover:bg-slate-100'><X size={22}/></button></div>
   <div className='flex-1 overflow-y-auto px-7 pb-4'>{children}</div>
   {footer&&<div className='flex flex-wrap justify-end gap-3 px-7 pb-6 pt-3'>{footer}</div>}
  </div></div>;
}

function TransferModal({row,onClose,onDone,onDelete}:{row:Row|null;onClose:()=>void;onDone:()=>void;onDelete?:()=>void}){
 const toast=useToast();const {products,locs}=useStock();
 const [from,setFrom]=useState<string>(row?.payload.fromBranch||MAIN);const [to,setTo]=useState<string>(row?.payload.toBranch||'');
 const [qty,setQty]=useState<Record<string,string>>(()=>Object.fromEntries((row?linesOf(row):[]).map(l=>[l.product,String(l.quantity)])));
 const [search,setSearch]=useState('');const [cat,setCat]=useState('all');const [eta,setEta]=useState<string>(row?.payload.estArrival||'');const [notes,setNotes]=useState<string>(row?.payload.notes||'');
 const [busy,setBusy]=useState('');const [err,setErr]=useState('');
 const src=products.filter(p=>at(p,from)&&Number(p.payload.quantity)>0);
 const countAt=(l:string)=>products.filter(p=>at(p,l)&&Number(p.payload.quantity)>0).length;
 const destQty=(p:Row)=>{const d=products.find(x=>at(x,to)&&x.id!==p.id&&String(x.payload.sku)===String(p.payload.sku));return to?Number(d?.payload.quantity||0):0;};
 const cats=useMemo(()=>{const m=new Map<string,number>();src.forEach(p=>{const c=String(p.payload.category||'Other');m.set(c,(m.get(c)||0)+1);});return [...m.entries()].sort();},[src]);
 const list=src.filter(p=>(cat==='all'||String(p.payload.category||'Other')===cat)&&(!search||`${p.payload.name} ${p.payload.sku}`.toLowerCase().includes(search.toLowerCase())));
 const chosen=Object.entries(qty).filter(([,v])=>Number(v)>0);const units=chosen.reduce((s,[,v])=>s+Number(v),0);
 const save=async(draft:boolean)=>{setErr('');if(!to){setErr('Choose where the stock is going.');return;}if(!chosen.length){setErr('Enter a quantity for at least one product.');return;}
  setBusy(draft?'draft':'send');
  try{const body=JSON.stringify({fromBranch:from,toBranch:to,lines:chosen.map(([product,quantity])=>({product,quantity:Number(quantity)})),draft,estArrival:eta,notes});
   await api(row?`/modules/transfers/${row.id}/save`:'/modules/transfers/save',{method:row?'PUT':'POST',body});
   toast.push('ok',draft?'Transfer saved as a draft':'Transfer sent. The stock has left '+from+'.');onDone();}
  catch(x:any){setErr(x.message);}finally{setBusy('');}};
 const ordered=list;
 return <Shell title={row?'Edit Stock Transfer':'Create Stock Transfer'} sub='Move stock from one of your locations to another.' onClose={onClose}
  footer={<>{onDelete&&<button onClick={onDelete} className='rounded-full bg-red-600 px-6 py-3 text-[15px] font-semibold text-white hover:bg-red-700'>Delete Transfer</button>}
   <button disabled={!!busy} onClick={()=>save(true)} className='rounded-full border border-slate-200 bg-white px-6 py-3 text-[15px] font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50'>{busy==='draft'?'Saving…':'Save as Draft'}</button>
   <button disabled={!!busy} onClick={()=>save(false)} className='rounded-full bg-[#1976D2] px-6 py-3 text-[15px] font-semibold text-white hover:bg-[#1565C0] disabled:opacity-50'>{busy==='send'?'Sending…':row?'Update Transfer':'Create Transfer'}</button></>}>
  <h4 className='mt-4 text-[19px] font-semibold text-slate-900'>Locations</h4>
  <div className='mt-3 flex flex-wrap items-end gap-4'>
   <label className='block'><span className='mb-2 block text-[15px] text-slate-800'>From</span><select data-native value={from} onChange={e=>{setFrom(e.target.value);setQty({});}} className='h-12 min-w-[300px] rounded-xl border border-slate-200 bg-white px-4 text-[15px]'>{locs.map(l=><option key={l} value={l}>{l} • {countAt(l)} products in stock</option>)}</select></label>
   <ArrowRight className='mb-3.5 text-slate-500' size={18}/>
   <label className='block'><span className='mb-2 block text-[15px] text-slate-800'>To</span><select data-native value={to} onChange={e=>setTo(e.target.value)} className='h-12 min-w-[240px] rounded-xl border border-slate-200 bg-white px-4 text-[15px]'><option value=''>Choose where it&apos;s going</option>{locs.filter(l=>l!==from).map(l=><option key={l}>{l}</option>)}</select></label>
  </div>
  <div className='mt-7 flex items-center justify-between'><h4 className='text-[19px] font-semibold text-slate-900'>Products</h4>
   <div className='flex items-center gap-6 text-[15px]'><span className='font-semibold text-[#1976D2]'>{chosen.length} product{chosen.length===1?'':'s'} • {units} unit{units===1?'':'s'}</span><button onClick={()=>setQty({})} className='font-semibold text-slate-800 hover:text-[#1976D2]'>Clear</button></div></div>
  <div className='relative mt-4 max-w-[700px]'><Search size={16} className='absolute left-4 top-1/2 -translate-y-1/2 text-slate-500'/><input aria-label='Search products' value={search} onChange={e=>setSearch(e.target.value)} placeholder='Search products' className='h-12 w-full rounded-full border border-slate-200 bg-white pl-11 pr-4 text-[15px] outline-none focus:border-[#1976D2]'/></div>
  <div className='mt-4 flex flex-wrap gap-2'>{[['all',src.length] as [string,number],...cats].map(([c,n])=><button key={c} onClick={()=>setCat(c)} className={`rounded-full border px-4 py-2 text-[14.5px] ${cat===c?'border-[#1976D2] bg-[#E8F1FC] text-[#1565C0]':'border-slate-200 bg-white text-slate-700'}`}>{c==='all'?'All':c} ({n})</button>)}</div>
  <div className='mt-4 overflow-auto rounded-2xl border border-slate-200'>
   <table className='w-full text-left text-[14px]'><thead className='bg-slate-50 text-[12px] font-semibold uppercase tracking-wide text-slate-600'><tr><th className='px-5 py-4'>Product</th><th className='px-5 py-4'>In stock</th><th className='px-5 py-4'>At destination</th><th className='px-5 py-4'>Qty to send</th></tr></thead>
    <tbody className='divide-y divide-slate-100'>{ordered.slice(0,60).map(p=>{const name=String(p.payload.name);const v=qty[name]||'';const on=Number(v)>0;return <tr key={p.id} className={on?'bg-[#F5F9FE]':''}>
     <td className='px-5 py-3'><div className='flex items-center gap-4'><span className='grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500'><Package size={18}/></span><div><p className='text-[15px] text-slate-900'>{name}</p><p className='text-[13px] text-slate-500'>SKU {p.payload.sku||'—'}</p></div></div></td>
     <td className='px-5 py-3 text-[15px]'>{Number(p.payload.quantity)||0}</td><td className='px-5 py-3 text-[15px]'>{destQty(p)}</td>
     <td className='px-5 py-3'><input type='number' min={0} max={Number(p.payload.quantity)||0} aria-label={`Quantity of ${name} to send`} value={v} onChange={e=>setQty(s=>({...s,[name]:e.target.value}))} className={`h-11 w-28 rounded-lg border px-3 text-[15px] outline-none ${on?'border-[#1976D2] ring-2 ring-[#1976D2]/20':'border-slate-200'}`}/></td></tr>;})}
     {!ordered.length&&<tr><td colSpan={4} className='px-5 py-8 text-center text-slate-500'>No products in stock at {from}{search?' match your search':''}.</td></tr>}</tbody></table></div>
  <h4 className='mt-7 text-[19px] font-semibold text-slate-900'>Stock levels</h4>
  {chosen.length?<ul className='mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-200 text-[14px]'>{chosen.map(([name,v])=>{const p=src.find(x=>x.payload.name===name);const have=Number(p?.payload.quantity||0);const dest=p?destQty(p):0;
   return <li key={name} className='flex flex-wrap items-center justify-between gap-2 px-5 py-3'><span className='text-slate-800'>{name}</span><span className='text-slate-500'>{from}: {have} → <b className='text-slate-800'>{have-Number(v)}</b>{to&&<> · {to}: {dest} → <b className='text-slate-800'>{dest+Number(v)}</b></>}</span></li>;})}</ul>
   :<p className='mt-2 text-[14px] text-slate-500'>Enter a quantity to see the stock at both locations after the move.</p>}
  <div className='mt-6 grid gap-4 sm:grid-cols-2'>
   <label className='block'><span className='mb-2 block text-[14px] text-slate-700'>Estimated arrival</span><input type='date' value={eta} onChange={e=>setEta(e.target.value)} className='h-11 w-full rounded-xl border border-slate-200 px-3'/></label>
   <label className='block'><span className='mb-2 block text-[14px] text-slate-700'>Notes</span><input value={notes} onChange={e=>setNotes(e.target.value)} placeholder='Optional' className='h-11 w-full rounded-xl border border-slate-200 px-3'/></label></div>
  {err&&<p role='alert' className='mt-4 rounded-lg bg-red-50 p-3 text-[13.5px] text-red-600'>{err}</p>}
 </Shell>;
}

function DetailsModal({row,onClose}:{row:Row;onClose:()=>void}){
 const {products}=useStock();const g=GROUP[row.status];
 const destOf=(l:Line)=>{const src=products.find(p=>p.payload.name===l.product);return Number(products.find(p=>at(p,row.payload.toBranch)&&String(p.payload.sku)===String(src?.payload.sku))?.payload.quantity||0);};
 return <div className='fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div role='dialog' aria-modal='true' aria-label='Transfer details' className='w-full max-w-[640px] rounded-2xl bg-white p-6 shadow-2xl'>
   <div className='flex items-start justify-between'><h3 className='text-[18px] font-semibold text-slate-900'>Transfer Details</h3><button aria-label='Close' onClick={onClose} className='rounded p-1 text-slate-500 hover:bg-slate-100'><X size={18}/></button></div>
   <div className='mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-slate-600'><span>Status: <Badge tone={TONE[g]}>{LABEL[g]}</Badge></span><span>From: {row.payload.fromBranch}</span><span>To: {row.payload.toBranch}</span>{row.payload.estArrival&&<span>Est. arrival: {fmtDate(row.payload.estArrival)}</span>}</div>
   <table className='mt-5 w-full text-left text-[13.5px]'><thead className='border-b border-slate-200 text-slate-700'><tr><th className='py-2.5'>Product</th><th className='py-2.5'>SKU</th><th className='py-2.5'>Sent</th><th className='py-2.5'>Received</th><th className='py-2.5'>At destination</th></tr></thead>
    <tbody className='divide-y divide-slate-100'>{linesOf(row).map(l=><tr key={l.product}><td className='py-2.5 pr-3'>{l.product}</td><td className='py-2.5'>{l.sku||'—'}</td><td className='py-2.5'>{l.quantity}</td><td className='py-2.5'>{l.received}</td><td className='py-2.5'>{destOf(l)}</td></tr>)}</tbody></table>
   {row.payload.value>0&&<p className='mt-3 text-right text-[13px] text-slate-500'>Value {money(row.payload.value)}</p>}
   {row.payload.notes&&<p className='mt-2 rounded-lg bg-slate-50 p-3 text-[13px] text-slate-600'>{row.payload.notes}</p>}
   <div className='mt-5 flex justify-end'><Btn onClick={onClose}>Close</Btn></div>
  </div></div>;
}

function ReceiveModal({row,onClose,onDone}:{row:Row;onClose:()=>void;onDone:()=>void}){
 const toast=useToast();const ls=linesOf(row);
 const [got,setGot]=useState<Record<string,string>>(Object.fromEntries(ls.map(l=>[l.product,String(Math.max(0,l.quantity-l.received))])));
 const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 const go=async()=>{setBusy(true);setErr('');try{const out=await api<any>(`/modules/transfers/${row.id}/receive-lines`,{method:'POST',body:JSON.stringify({lines:ls.map(l=>({product:l.product,received:Number(got[l.product]||0)}))})});
  toast.push('ok',out.status==='received'?'Transfer received in full':'Part of the transfer received. It stays open for the rest.');onDone();}catch(x:any){setErr(x.message);setBusy(false);}};
 return <Shell title='Receive transfer' sub={`Count what arrived at ${row.payload.toBranch} from ${row.payload.fromBranch}.`} onClose={onClose}
  footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind='primary' disabled={busy} onClick={go}>{busy?'Saving…':'Receive stock'}</Btn></>}>
  <table className='mt-4 w-full text-left text-[14px]'><thead className='bg-slate-50 text-[12px] font-semibold uppercase tracking-wide text-slate-600'><tr><th className='px-4 py-3'>Product</th><th className='px-4 py-3'>Sent</th><th className='px-4 py-3'>Already received</th><th className='px-4 py-3'>Arrived now</th></tr></thead>
   <tbody className='divide-y divide-slate-100'>{ls.map(l=>{const left=Math.max(0,l.quantity-l.received);return <tr key={l.product}><td className='px-4 py-3'>{l.product}</td><td className='px-4 py-3'>{l.quantity}</td><td className='px-4 py-3'>{l.received}</td>
    <td className='px-4 py-3'><input type='number' min={0} max={left} disabled={!left} aria-label={`Units of ${l.product} that arrived`} value={got[l.product]} onChange={e=>setGot(s=>({...s,[l.product]:e.target.value}))} className='h-10 w-24 rounded-lg border border-slate-200 px-3 disabled:bg-slate-50'/></td></tr>;})}</tbody></table>
  {err&&<p role='alert' className='mt-4 rounded-lg bg-red-50 p-3 text-[13.5px] text-red-600'>{err}</p>}
 </Shell>;
}
