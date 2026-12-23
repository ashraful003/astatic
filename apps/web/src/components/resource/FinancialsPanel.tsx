'use client';
// Client card → Financials: Invoices (expandable rows, quick pay, preview, bulk PDF), Quotes, Payments, Loyalty, Items,
// Voided and Statements, with the Outstanding / Total invoiced bar. Everything is read from the clinic database.
import React,{useEffect,useMemo,useState} from 'react';
import {useRouter} from 'next/navigation';
import {ChevronDown,ChevronLeft,CreditCard,Download,Eye,Filter,MoreVertical,Pencil,Printer,Search,Share2,X} from 'lucide-react';
import {api} from '@/lib/api';
import {money,fmtDate,downloadCsv,pretty} from '@/lib/format';
import {useMeta} from '@/lib/meta';
import {useOrg} from '@/lib/org';
import {printInvoice} from '@/lib/printDoc';
import {useToast} from '../ui';
import CheckoutSheet from './CheckoutSheet';

type Any=Record<string,any>;
type Sub='invoices'|'quotes'|'payments'|'loyalty'|'items'|'voided'|'statements';
const n=(v:any)=>Number(v)||0;
const ini=(s:any)=>String(s||'?').replace(/^(dr|mr|mrs|ms)\.?\s+/i,'').split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'?';
const day=(i:Any)=>String(i.issueDate||i.created_at||'').slice(0,10);
const isOpen=(i:Any)=>n(i.balance)>0||i.status==='draft';
const ST:Record<string,[string,string]>={paid:['Paid','bg-emerald-50 text-emerald-700'],partially_paid:['Awaiting Payment','bg-amber-50 text-amber-700'],finalized:['Unpaid','bg-red-50 text-red-600'],overdue:['Overdue','bg-red-50 text-red-600'],draft:['Draft','bg-slate-100 text-slate-600'],refunded:['Refunded','bg-violet-50 text-violet-700'],cancelled:['Voided','bg-slate-100 text-slate-500']};
const Status=({s}:{s:string})=>{const [l,c]=ST[s]||[pretty(s),'bg-slate-100 text-slate-600'];return <span className={`inline-flex rounded-md px-2 py-0.5 text-[12.5px] font-semibold ${c}`}>{l}</span>;};
const Av=({name,tone='bg-violet-100 text-violet-700'}:{name:any;tone?:string})=><span title={String(name||'')} className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11.5px] font-semibold ${tone}`}>{ini(name)}</span>;
const mine=(name:string)=>(x:Any)=>String(x.payload.customer||x.payload.patient||'').toLowerCase()===name.toLowerCase();

export default function FinancialsPanel({invoices,payments,patient,onChanged}:{invoices:Any[];payments:Any[]|null;patient:Any;onChanged:()=>void}){
 const meta=useMeta();const router=useRouter();const toast=useToast();
 const name=String(patient.name||'');
 const [sub,setSub]=useState<Sub>('invoices');const [chip,setChip]=useState<'all'|'open'|'closed'>('all');const [q,setQ]=useState('');
 const [open,setOpen]=useState<Record<string,boolean>>({});const [sel,setSel]=useState<string[]>([]);const [preview,setPreview]=useState<Any|null>(null);const [pay,setPay]=useState<Any|null>(null);
 const [filt,setFilt]=useState(false);const [from,setFrom]=useState('');const [to,setTo]=useState('');const [st,setSt]=useState('');const [menu,setMenu]=useState('');const [collapsed,setCollapsed]=useState(false);
 const [quotes,setQuotes]=useState<Any[]|null>(null);const [loyalty,setLoyalty]=useState<Any[]|null>(null);const [claims,setClaims]=useState<Any[]>([]);
 useEffect(()=>{if(!name)return;let live=true;const enc=encodeURIComponent(name);
  if(meta.can('quotes','view'))api<any>(`/modules/quotes?q=${enc}&limit=200`).then(r=>live&&setQuotes((r.data||[]).filter(mine(name)))).catch(()=>live&&setQuotes([]));else setQuotes([]);
  if(meta.can('loyaltyevents','view'))api<any>(`/modules/loyaltyevents?q=${enc}&limit=500`).then(r=>live&&setLoyalty((r.data||[]).filter(mine(name)))).catch(()=>live&&setLoyalty([]));else setLoyalty([]);
  if(meta.can('claims','view'))api<any>(`/modules/claims?q=${enc}&limit=200`).then(r=>live&&setClaims((r.data||[]).filter(mine(name)))).catch(()=>{});
  return()=>{live=false;};},[name]);// eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{if(!menu)return;const c=()=>setMenu('');window.addEventListener('click',c);return()=>window.removeEventListener('click',c);},[menu]);

 const live=invoices.filter(i=>i.status!=='cancelled');const voided=invoices.filter(i=>i.status==='cancelled');
 const pays=payments||[];
 const items=useMemo(()=>live.flatMap(i=>(Array.isArray(i.lines)?i.lines:[]).map((l:Any,k:number)=>({key:`${i.id}-${k}`,date:day(i),invoiceNo:i.invoiceNo,...l}))),[live]);
 const points=(loyalty||[]).filter(x=>x.status!=='void').reduce((s,x)=>s+(x.payload.type==='redeemed'?-Math.abs(n(x.payload.points)):n(x.payload.points)),0);
 const outstanding=live.filter(i=>!['draft','refunded'].includes(i.status)).reduce((s,i)=>s+n(i.balance),0);
 const invoiced=live.filter(i=>i.status!=='draft').reduce((s,i)=>s+n(i.total),0);
 const claimOf=(no:string)=>claims.find(c=>c.payload.invoiceNo===no);
 const ql=q.trim().toLowerCase();
 const list=live.filter(i=>(chip==='all'||(chip==='open'?isOpen(i):!isOpen(i)))&&(!st||i.status===st)&&(!from||day(i)>=from)&&(!to||day(i)<=to)
  &&(!ql||[i.invoiceNo,i.branch,i.salesperson,i.payorName,...(i.lines||[]).map((l:Any)=>l.description)].join(' ').toLowerCase().includes(ql)));
 const tabs:[Sub,string,number|null][]=[['invoices','Invoices',live.length],['quotes','Quotes',quotes?.length??0],['payments','Payments',pays.length],['loyalty','Loyalty',loyalty?.length??0],['items','Items',items.length],['voided','Voided',voided.length],['statements','Statements',null]];
 const row=(i:Any)=>({id:i.id,status:i.status,created_at:i.created_at,payload:i} as any);
 const exportInv=()=>downloadCsv(`invoices-${name}`,[{key:'invoiceNo',label:'Invoice'},{key:'date',label:'Date'},{key:'branch',label:'Location'},{key:'salesperson',label:'Employee'},{key:'items',label:'Items'},{key:'status',label:'Status'},{key:'total',label:'Amount'},{key:'balance',label:'Due'}],
  list.map(i=>({invoiceNo:i.invoiceNo,date:day(i),branch:i.branch||'',salesperson:i.salesperson||'',items:(i.lines||[]).map((l:Any)=>l.description).join('; '),status:(ST[i.status]||[i.status])[0],total:n(i.total),balance:n(i.balance)})));
 const bulkPdf=async()=>{for(const id of sel){const i=live.find(x=>x.id===id);if(i)await printInvoice(row(i));}};
 const share=async(i:Any)=>{try{const r:any=await api(`/modules/invoices/${i.id}/actions/payment_link`,{method:'POST',body:'{}'});const link=r?.record?.payload?.checkoutLink||r?.link||r?.url||'';if(link){await navigator.clipboard?.writeText(link).catch(()=>{});toast.push('ok','Payment link copied');}else toast.push('ok','Payment link sent');onChanged();}catch(e:any){toast.push('err',e.message);}};
 const editInv=(i:Any)=>router.push(`/module/invoices/invoice-list?q=${encodeURIComponent(String(i.invoiceNo||''))}&open=${i.id}`);
 const th='px-3 py-3 text-[12px] font-semibold uppercase tracking-wide text-slate-500';
 const empty=(t:string)=><p className='rounded-2xl border border-dashed border-slate-200 py-10 text-center text-[14px] text-slate-500'>{t}</p>;

 return <div className='relative pb-16'>
  <div className='flex items-center gap-2 overflow-x-auto pb-1'>
   <button type='button' aria-label={collapsed?'Show sub tabs':'Hide sub tabs'} onClick={()=>setCollapsed(c=>!c)} className='grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50'><ChevronLeft size={16} className={collapsed?'rotate-180':''}/></button>
   {!collapsed&&tabs.map(([k,l,c])=><button key={k} type='button' onClick={()=>setSub(k)} className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[14px] font-semibold ${sub===k?'bg-[#1976D2] text-white':'text-slate-700 hover:bg-slate-100'}`}>{l}{c!==null&&<span className={`rounded-full px-1.5 text-[11.5px] ${sub===k?'bg-white/25':'bg-slate-100 text-slate-500'}`}>{c}</span>}</button>)}
  </div>

  {sub==='invoices'&&<div className='mt-3'>
   <div className='flex flex-wrap items-center gap-2'>
    {([['all','All',live.length,''],['open','Open',live.filter(isOpen).length,'bg-amber-400'],['closed','Closed',live.filter(i=>!isOpen(i)).length,'bg-emerald-500']] as const).map(([k,l,c,dot])=><button key={k} type='button' onClick={()=>setChip(k)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[14px] ${chip===k?'bg-white font-semibold text-slate-900 shadow-sm ring-1 ring-slate-200':'text-slate-600 hover:bg-white'}`}>{dot&&<span className={`h-2 w-2 rounded-full ${dot}`}/>}{l}<span className='rounded bg-slate-100 px-1.5 text-[11.5px] text-slate-500'>{c}</span></button>)}
    <div className='ml-auto flex items-center gap-2'>
     <label className='relative'><Search size={15} className='pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400'/><input value={q} onChange={e=>setQ(e.target.value)} placeholder='Search by any keyword...' className='h-10 w-[260px] rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-[14px]'/></label>
     <div className='relative'><button type='button' aria-label='Filter invoices' onClick={e=>{e.stopPropagation();setFilt(f=>!f);}} className={`grid h-10 w-10 place-items-center rounded-lg border ${from||to||st?'border-[#1976D2] text-[#1976D2]':'border-slate-200 text-slate-600'} bg-white`}><Filter size={16}/></button>
      {filt&&<div onClick={e=>e.stopPropagation()} className='absolute right-0 z-20 mt-2 w-[280px] space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xl'>
       <label className='block text-[12.5px] text-slate-500'>Status<select data-native value={st} onChange={e=>setSt(e.target.value)} className='mt-1 h-10 w-full rounded-lg border border-slate-200 px-2 text-[14px]'><option value=''>Any status</option>{Object.entries(ST).filter(([k])=>k!=='cancelled').map(([k,[l]])=><option key={k} value={k}>{l}</option>)}</select></label>
       <div className='grid grid-cols-2 gap-2'><label className='text-[12.5px] text-slate-500'>From<input type='date' value={from} onChange={e=>setFrom(e.target.value)} className='mt-1 h-10 w-full rounded-lg border border-slate-200 px-2 text-[13px]'/></label><label className='text-[12.5px] text-slate-500'>To<input type='date' value={to} onChange={e=>setTo(e.target.value)} className='mt-1 h-10 w-full rounded-lg border border-slate-200 px-2 text-[13px]'/></label></div>
       <div className='flex justify-between'><button type='button' onClick={()=>{setSt('');setFrom('');setTo('');}} className='text-[13px] text-slate-500 hover:underline'>Clear</button><button type='button' onClick={()=>setFilt(false)} className='rounded-lg bg-[#1976D2] px-3 py-1.5 text-[13px] font-semibold text-white'>Apply</button></div></div>}</div>
     <button type='button' onClick={exportInv} className='h-10 rounded-lg border border-slate-200 bg-white px-4 text-[14px] text-slate-700 hover:bg-slate-50'>Export invoices</button></div></div>
   <div className='mt-3 flex items-center gap-3 text-[14px] text-slate-600'>{sel.length?<><span className='font-semibold text-slate-800'>{sel.length} selected</span><button type='button' onClick={bulkPdf} className='inline-flex items-center gap-1.5 rounded-lg bg-[#1976D2] px-3 py-1.5 text-[13px] font-semibold text-white'><Download size={14}/> Create PDF</button><button type='button' onClick={()=>setSel([])} className='text-[13px] text-slate-500 hover:underline'>Clear</button></>:'Select invoices to create one PDF with appointment dates beside each service or item.'}</div>
   {!list.length?<div className='mt-3'>{empty('No invoices here.')}</div>:
   <div className='mt-3 overflow-x-auto rounded-2xl border border-slate-200 bg-white'><table className='w-full min-w-[1000px] text-left text-[14px]'>
    <thead><tr className='border-b border-slate-200'><th className='w-10 px-3'><input type='checkbox' aria-label='Select all invoices' checked={sel.length===list.length} onChange={e=>setSel(e.target.checked?list.map(i=>i.id):[])} className='h-4 w-4'/></th>{['Invoice','Location','Employee','Issued to','Items','Status'].map(h=><th key={h} className={th}>{h}</th>)}<th className={`${th} text-right`}>Amount</th><th className={`${th} text-right`}>Due</th><th className='w-24'/></tr></thead>
    <tbody>{list.map(i=>{const ls:Any[]=Array.isArray(i.lines)?i.lines:[];const c=claimOf(i.invoiceNo);const ex=!!open[i.id];const refunded=pays.filter(y=>y.invoiceNo===i.invoiceNo&&y.status==='refunded').reduce((s,y)=>s+n(y.amount),0);const tips=ls.filter(l=>/tip/i.test(String(l.description))).reduce((s,l)=>s+n(l.amount),0);
     return <React.Fragment key={i.id}><tr className='group border-t border-slate-100 align-middle hover:bg-slate-50/60'>
      <td className='px-3 py-3'><input type='checkbox' aria-label={`Select ${i.invoiceNo}`} checked={sel.includes(i.id)} onChange={e=>setSel(s=>e.target.checked?[...s,i.id]:s.filter(x=>x!==i.id))} className='h-4 w-4'/></td>
      <td className='px-3 py-3'><p className='text-[13px] text-slate-500'>{fmtDate(day(i))}</p><button type='button' onClick={()=>setPreview(i)} className='font-semibold text-[#1976D2] hover:underline'>#{i.invoiceNo}</button></td>
      <td className='max-w-[160px] truncate px-3 py-3 text-slate-700'>{i.branch||'—'}</td>
      <td className='px-3 py-3'><Av name={i.salesperson||'—'}/></td>
      <td className='px-3 py-3'><Av name={i.payorType==='other'&&i.payorName?i.payorName:i.customer} tone='bg-sky-100 text-sky-700'/></td>
      <td className='max-w-[260px] px-3 py-3 text-slate-800'><span className='truncate'>{ls[0]?.description||'—'}</span>{ls.length>1&&<span className='ml-1 font-semibold text-[#1976D2]'>+{ls.length-1}</span>}</td>
      <td className='px-3 py-3'><div className='flex flex-col items-start gap-1'><Status s={i.status}/>{c&&<button type='button' onClick={()=>router.push(`/claims/view?id=${c.id}`)} className='rounded-md bg-slate-100 px-2 py-0.5 text-[11.5px] font-semibold text-slate-600 hover:bg-slate-200'>Claim: {pretty(c.status)}</button>}</div></td>
      <td className='px-3 py-3 text-right font-semibold tabular-nums'>{money(i.total)}</td>
      <td className={`px-3 py-3 text-right font-semibold tabular-nums ${n(i.balance)>0?'text-red-600':''}`}>{money(i.balance)}</td>
      <td className='relative px-3 py-3'><div className='flex items-center justify-end gap-1'>
       <div className='absolute right-10 top-1/2 z-10 hidden -translate-y-1/2 items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm group-hover:flex touch:static touch:flex touch:translate-y-0 touch:border-0 touch:bg-transparent touch:p-0 touch:shadow-none'>
        {n(i.balance)>0&&i.status!=='draft'&&meta.can('invoices','edit')&&<button type='button' onClick={()=>setPay(i)} className='inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[#1976D2] px-2.5 py-1 text-[13px] font-semibold text-white'><CreditCard size={14}/> Quick pay</button>}
        <button type='button' aria-label='Preview invoice' onClick={()=>setPreview(i)} className='grid h-7 w-7 place-items-center rounded text-slate-600 hover:bg-slate-100'><Eye size={15}/></button>
        <button type='button' aria-label='Edit invoice' onClick={()=>editInv(i)} className='grid h-7 w-7 place-items-center rounded text-slate-600 hover:bg-slate-100'><Pencil size={14}/></button>
        {['finalized','partially_paid','overdue'].includes(i.status)&&<button type='button' aria-label='Share payment link' onClick={()=>share(i)} className='grid h-7 w-7 place-items-center rounded text-slate-600 hover:bg-slate-100'><Share2 size={14}/></button>}
        <div className='relative'><button type='button' aria-label='More actions' onClick={e=>{e.stopPropagation();setMenu(m=>m===i.id?'':i.id);}} className='grid h-7 w-7 place-items-center rounded text-slate-600 hover:bg-slate-100'><MoreVertical size={15}/></button>
         {menu===i.id&&<div className='absolute right-0 z-30 mt-1 w-44 rounded-lg border border-slate-200 bg-white py-1 shadow-xl'>
          <button type='button' onClick={()=>{void printInvoice(row(i));}} className='flex w-full items-center gap-2 px-3 py-2 text-left text-[13.5px] hover:bg-slate-50'><Printer size={14}/> Print / PDF</button>
          <button type='button' onClick={()=>editInv(i)} className='flex w-full items-center gap-2 px-3 py-2 text-left text-[13.5px] hover:bg-slate-50'><Pencil size={14}/> Open invoice</button></div>}</div></div>
       <button type='button' aria-label={ex?'Hide items':'Show items'} aria-expanded={ex} onClick={()=>setOpen(o=>({...o,[i.id]:!ex}))} className='grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100'><ChevronDown size={16} className={ex?'rotate-180':''}/></button></div></td></tr>
      {ex&&<tr className='bg-[#FAFBFD]'><td colSpan={10} className='px-3 pb-5 pt-2'><div className='ml-[150px] max-w-[880px]'>
       <p className='mb-2 text-[12px] font-semibold uppercase tracking-wide text-slate-500'>Items</p>
       <ul className='max-w-[600px] divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white'>{ls.length?ls.map((l,k)=><li key={k} className='flex items-center gap-3 px-3.5 py-2.5 text-[14px]'><span className='flex-1'>{l.description}</span><span className='text-slate-500'>×{n(l.quantity)||1}</span><span className='w-24 text-right font-semibold tabular-nums'>{money(l.amount??n(l.unitPrice)*(n(l.quantity)||1))}</span></li>):<li className='px-3.5 py-2.5 text-[14px] text-slate-500'>No items on this invoice yet.</li>}</ul>
       <div className='mt-4 grid grid-cols-3 gap-4 sm:grid-cols-7'>{([['Total discount',i.discount],['Total tax',i.tax],['Tips',tips],['Amount paid',i.paid],['Refunded',refunded,'text-red-600'],['Due',i.balance,n(i.balance)>0?'text-red-600':''],['Grand total',i.total]] as [string,any,string?][]).map(([l,v,c])=><div key={l}><p className='text-[12px] font-semibold uppercase tracking-wide text-slate-500'>{l}</p><p className={`mt-0.5 text-[15px] font-semibold tabular-nums ${c||''}`}>{money(v)}</p></div>)}</div>
       <button type='button' onClick={()=>editInv(i)} className='mt-4 rounded-lg border border-[#1976D2]/40 px-4 py-2 text-[14px] font-semibold text-[#1976D2] hover:bg-blue-50'>Edit Invoice</button></div></td></tr>}
     </React.Fragment>;})}</tbody></table></div>}
  </div>}

  {sub==='quotes'&&<div className='mt-3'>{quotes===null?<div className='h-24 animate-pulse rounded-2xl bg-white'/>:!quotes.length?empty('No quotes for this client yet.'):
   <div className='overflow-x-auto rounded-2xl border border-slate-200 bg-white'><table className='w-full min-w-[720px] text-left text-[14px]'><thead><tr className='border-b border-slate-200'>{['Quote','Items','Prepared by','Valid until','Status'].map(h=><th key={h} className={th}>{h}</th>)}<th className={`${th} text-right`}>Amount</th></tr></thead>
    <tbody>{quotes.map(x=><tr key={x.id} className='border-t border-slate-100'><td className='px-3 py-3'><p className='text-[13px] text-slate-500'>{fmtDate(String(x.created_at).slice(0,10))}</p><button type='button' onClick={()=>router.push(`/module/more/quotes?q=${encodeURIComponent(String(x.payload.quoteNo||''))}`)} className='font-semibold text-[#1976D2] hover:underline'>#{x.payload.quoteNo}</button></td><td className='max-w-[300px] truncate px-3 py-3'>{String(x.payload.items||'').split('\n')[0]}</td><td className='px-3 py-3'>{x.payload.preparedBy||'—'}</td><td className='px-3 py-3'>{fmtDate(x.payload.validUntil)}</td><td className='px-3 py-3'><span className='rounded-md bg-slate-100 px-2 py-0.5 text-[12.5px] font-semibold capitalize'>{pretty(x.status)}</span></td><td className='px-3 py-3 text-right font-semibold tabular-nums'>{money(n(x.payload.amount)-n(x.payload.discount))}</td></tr>)}</tbody></table></div>}</div>}

  {sub==='payments'&&<div className='mt-3'>{payments===null?empty('Your role cannot see payments.'):!pays.length?empty('No payments yet.'):
   <div className='overflow-x-auto rounded-2xl border border-slate-200 bg-white'><table className='w-full min-w-[720px] text-left text-[14px]'><thead><tr className='border-b border-slate-200'>{['Date','Receipt','Invoice','Method','Reference','Taken by','Status'].map(h=><th key={h} className={th}>{h}</th>)}<th className={`${th} text-right`}>Amount</th></tr></thead>
    <tbody>{pays.map(y=><tr key={y.id} className='border-t border-slate-100'><td className='px-3 py-3'>{fmtDate(String(y.paidAt||y.created_at).slice(0,10))}</td><td className='px-3 py-3 font-semibold'>{y.receiptNo||'—'}</td><td className='px-3 py-3 text-[#1976D2]'>{y.invoiceNo||'—'}</td><td className='px-3 py-3'>{pretty(y.method)}</td><td className='px-3 py-3 text-slate-600'>{y.reference||'—'}</td><td className='px-3 py-3 text-slate-600'>{String(y.takenBy||'—').split('@')[0]}</td><td className='px-3 py-3'><span className='rounded-md bg-slate-100 px-2 py-0.5 text-[12.5px] font-semibold capitalize'>{pretty(y.status)}</span></td><td className={`px-3 py-3 text-right font-semibold tabular-nums ${['refunded','voided'].includes(y.status)?'text-red-600 line-through':''}`}>{money(y.amount)}</td></tr>)}</tbody></table></div>}</div>}

  {sub==='loyalty'&&<div className='mt-3 space-y-3'>
   <div className='flex flex-wrap gap-3'><div className='rounded-2xl border border-slate-200 bg-white px-5 py-4'><p className='text-[12px] font-semibold uppercase tracking-wide text-slate-500'>Points balance</p><p className='mt-1 text-[26px] font-semibold tabular-nums'>{points}</p></div>
    <div className='rounded-2xl border border-slate-200 bg-white px-5 py-4'><p className='text-[12px] font-semibold uppercase tracking-wide text-slate-500'>Earned</p><p className='mt-1 text-[26px] font-semibold tabular-nums text-emerald-700'>{(loyalty||[]).filter(x=>x.payload.type==='earned'&&x.status!=='void').reduce((s,x)=>s+n(x.payload.points),0)}</p></div>
    <div className='rounded-2xl border border-slate-200 bg-white px-5 py-4'><p className='text-[12px] font-semibold uppercase tracking-wide text-slate-500'>Redeemed</p><p className='mt-1 text-[26px] font-semibold tabular-nums text-red-600'>{(loyalty||[]).filter(x=>x.payload.type==='redeemed'&&x.status!=='void').reduce((s,x)=>s+Math.abs(n(x.payload.points)),0)}</p></div></div>
   {loyalty===null?<div className='h-24 animate-pulse rounded-2xl bg-white'/>:!loyalty.length?empty('No loyalty points yet.'):
   <div className='overflow-x-auto rounded-2xl border border-slate-200 bg-white'><table className='w-full min-w-[640px] text-left text-[14px]'><thead><tr className='border-b border-slate-200'>{['Date','Type','Reason','Reference','Status'].map(h=><th key={h} className={th}>{h}</th>)}<th className={`${th} text-right`}>Points</th></tr></thead>
    <tbody>{loyalty.map(x=><tr key={x.id} className='border-t border-slate-100'><td className='px-3 py-3'>{fmtDate(x.payload.eventDate||String(x.created_at).slice(0,10))}</td><td className='px-3 py-3 capitalize'>{x.payload.type}</td><td className='px-3 py-3'>{x.payload.reason||'—'}</td><td className='px-3 py-3 text-slate-600'>{x.payload.reference||'—'}</td><td className='px-3 py-3 capitalize'>{x.status}</td><td className={`px-3 py-3 text-right font-semibold tabular-nums ${x.payload.type==='redeemed'?'text-red-600':'text-emerald-700'}`}>{x.payload.type==='redeemed'?'−':'+'}{Math.abs(n(x.payload.points))}</td></tr>)}</tbody></table></div>}</div>}

  {sub==='items'&&<div className='mt-3'>{!items.length?empty('No items bought yet.'):
   <div className='overflow-x-auto rounded-2xl border border-slate-200 bg-white'><table className='w-full min-w-[720px] text-left text-[14px]'><thead><tr className='border-b border-slate-200'>{['Date','Item','Type','Invoice','Qty'].map(h=><th key={h} className={th}>{h}</th>)}<th className={`${th} text-right`}>Price</th><th className={`${th} text-right`}>Total</th></tr></thead>
    <tbody>{items.map((l:Any)=><tr key={l.key} className='border-t border-slate-100'><td className='px-3 py-3'>{fmtDate(l.date)}</td><td className='px-3 py-3'>{l.description}</td><td className='px-3 py-3 capitalize'>{l.itemType||'—'}</td><td className='px-3 py-3 text-[#1976D2]'>{l.invoiceNo}</td><td className='px-3 py-3'>{n(l.quantity)||1}</td><td className='px-3 py-3 text-right tabular-nums'>{money(l.unitPrice)}</td><td className='px-3 py-3 text-right font-semibold tabular-nums'>{money(l.amount??n(l.unitPrice)*(n(l.quantity)||1))}</td></tr>)}</tbody></table></div>}</div>}

  {sub==='voided'&&<div className='mt-3'>{!voided.length?empty('No voided invoices.'):
   <div className='overflow-x-auto rounded-2xl border border-slate-200 bg-white'><table className='w-full min-w-[720px] text-left text-[14px]'><thead><tr className='border-b border-slate-200'>{['Invoice','Location','Items','Status'].map(h=><th key={h} className={th}>{h}</th>)}<th className={`${th} text-right`}>Amount</th></tr></thead>
    <tbody>{voided.map(i=><tr key={i.id} className='border-t border-slate-100 text-slate-500'><td className='px-3 py-3'><p className='text-[13px]'>{fmtDate(day(i))}</p><button type='button' onClick={()=>setPreview(i)} className='font-semibold text-[#1976D2] hover:underline'>#{i.invoiceNo}</button></td><td className='px-3 py-3'>{i.branch||'—'}</td><td className='max-w-[300px] truncate px-3 py-3'>{(i.lines||[]).map((l:Any)=>l.description).join(', ')||'—'}</td><td className='px-3 py-3'><Status s='cancelled'/></td><td className='px-3 py-3 text-right tabular-nums line-through'>{money(i.total)}</td></tr>)}</tbody></table></div>}</div>}

  {sub==='statements'&&<Statement invoices={live} payments={pays} patient={patient}/>}

  <div className='fixed bottom-6 right-28 z-10 flex overflow-hidden rounded-xl text-[15px] font-semibold text-white shadow-xl'><span className='bg-slate-900 px-4 py-2.5'>Outstanding <span className='ml-1 text-red-300'>{money(outstanding)}</span></span><span className='border-l border-white/20 bg-[#1F2A33] px-4 py-2.5'>Total invoiced <span className='ml-1'>{money(invoiced)}</span></span></div>
  {preview&&<InvoicePreview inv={preview} payments={pays.filter(y=>y.invoiceNo===preview.invoiceNo&&!['voided','failed'].includes(y.status))} onClose={()=>setPreview(null)}/>}
  {pay&&<CheckoutSheet invoiceId={pay.id} patient={name} onClose={()=>{setPay(null);onChanged();}} onRebook={()=>{setPay(null);onChanged();router.push(`/module/appointments/appointment-list?new=1&prefill=${encodeURIComponent(JSON.stringify({customer:name,patient:name}))}`);}} onOpenInvoice={()=>editInv(pay)}/>}
 </div>;
}

// Invoice Preview: payor, issued by, date, item lines with net / VAT / total, totals, payments taken and the clinic's bank details.
export function InvoicePreview({inv,payments,onClose}:{inv:Any;payments:Any[];onClose:()=>void}){
 const org=useOrg();const ls:Any[]=Array.isArray(inv.lines)?inv.lines:[];
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[onClose]);
 const sub=n(inv.subtotal)||ls.reduce((s,l)=>s+n(l.amount),0);const taxRate=sub?n(inv.tax)/sub:0;
 const bank:[string,string][]=([['Account name',org.bank_account_name],['Account number',org.bank_account_no],['Routing number',org.bank_routing],['Bank name',org.bank_name],['Branch',org.bank_branch]] as [string,string][]).filter(x=>x[1]);
 return <div className='fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div role='dialog' aria-modal='true' aria-label='Invoice Preview' className='flex max-h-[calc(90vh/var(--z))] w-full max-w-[1000px] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl'>
   <div className='flex items-center justify-between px-7 pb-3 pt-6'><h2 className='text-[22px] font-semibold text-slate-900'>Invoice Preview</h2><div className='flex items-center gap-2'><button type='button' onClick={()=>{void printInvoice({id:inv.id,status:inv.status,created_at:inv.created_at,payload:inv} as any);}} className='inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-[13.5px] hover:bg-slate-50'><Printer size={14}/> Print</button><button type='button' aria-label='Close' onClick={onClose} className='grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100'><X size={20}/></button></div></div>
   <div className='overflow-y-auto px-7 pb-7'>
    <div className='ml-[42%] grid grid-cols-2 gap-x-10 gap-y-1 text-[14.5px]'><div><p className='font-semibold text-slate-700'>Payor</p><p className='text-slate-600'>{inv.payorType==='other'&&inv.payorName?inv.payorName:inv.customer}</p><p className='mt-1 font-semibold text-slate-700'>Issued By</p><p className='text-slate-600'>{inv.salesperson||'—'}</p></div><div className='self-end'><p className='font-semibold text-slate-700'>Date</p><p className='text-slate-600'>{fmtDate(day(inv))}</p><p className='mt-1 text-[13px] text-slate-500'>Invoice #{inv.invoiceNo}</p></div></div>
    <table className='mt-5 w-full text-left text-[14px]'><thead className='bg-slate-100 text-[13px] font-semibold text-slate-700'><tr><th className='px-3 py-3'>Item Name</th><th className='px-3'>Qty</th><th className='px-3'>Price</th><th className='px-3'>Net</th><th className='px-3'>VAT</th><th className='px-3'>Total</th></tr></thead>
     <tbody>{ls.map((l,k)=>{const net=n(l.amount??n(l.unitPrice)*(n(l.quantity)||1));const vat=l.taxRate!=null?net*n(l.taxRate)/100:net*taxRate;return <tr key={k} className='border-b border-slate-100'><td className='px-3 py-3'>{l.description}</td><td className='px-3 text-[#1976D2]'>{n(l.quantity)||1}</td><td className='px-3 tabular-nums'>{money(l.unitPrice)}</td><td className='px-3 tabular-nums'>{money(net)}</td><td className='px-3 tabular-nums'>{money(vat)}</td><td className='px-3 tabular-nums'>{money(net+vat)}</td></tr>;})}</tbody></table>
    <div className='flex items-start justify-between bg-slate-50 px-4 py-4'><div className='text-[13.5px]'><p className='font-semibold text-slate-700'>Sub – Total amount discount</p><p className='text-slate-600'>{money(sub)}{n(inv.discount)?` − ${money(inv.discount)}`:''}</p></div><div className='text-right'><p className='text-[16px] font-semibold text-slate-700'>Grand total</p><p className='text-[26px] font-bold tabular-nums text-slate-900'>{money(inv.total)}</p></div></div>
    <div className='border-t border-slate-200 bg-slate-50 px-4 py-4 text-right'><p className='text-[15px] font-semibold text-slate-700'>Outstanding amount</p><p className={`text-[22px] font-semibold tabular-nums ${n(inv.balance)>0?'text-red-600':'text-slate-900'}`}>{money(inv.balance)}</p></div>
    <div className='border-t border-slate-200 bg-slate-50 px-4 py-4'><p className='text-[17px] font-semibold text-slate-700'>Payment Details</p>
     {payments.length?payments.map(y=><p key={y.id} className='mt-2 text-[14px] text-slate-700'><b>{new Date(String(y.paidAt||y.created_at)).toLocaleString('en-GB',{weekday:'short',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}</b> <span className='mx-2 text-slate-400'>|</span>{pretty(y.method).toUpperCase()}<span className='mx-2 text-slate-400'>|</span><b>Amount paid</b> {money(y.amount)}{y.reference?<span className='ml-2 text-slate-500'>({y.reference})</span>:null}</p>):<p className='mt-2 text-[14px] text-slate-500'>No payment has been taken yet.</p>}</div>
    {bank.length>0&&<div className='mt-4 grid grid-cols-2 gap-x-10 gap-y-1.5 text-[16px]'>{bank.map(([l,v])=><p key={l}><span className='text-[14px] font-semibold text-slate-700'>{l}</span> <span className='ml-1 text-slate-700'>{v}</span></p>)}</div>}
    <div className='mt-4 bg-slate-100 px-4 py-3 text-center text-[16px] text-slate-700'><p>Thank you for visiting us today!</p><p>{org.receipt_footer||`You can find more information about other services we offer on our website${org.org_website?` (${org.org_website})`:''}.`}</p></div>
   </div></div></div>;
}

// Statements: what the client was billed and paid between two dates, with the opening and closing balance; printable.
function Statement({invoices,payments,patient}:{invoices:Any[];payments:Any[];patient:Any}){
 const org=useOrg();const t=new Date();const iso=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 const [from,setFrom]=useState(iso(new Date(t.getFullYear(),0,1)));const [to,setTo]=useState(iso(t));
 const ok=(y:Any)=>!['voided','failed','pending'].includes(y.status);const pd=(y:Any)=>String(y.paidAt||y.created_at).slice(0,10);
 const billed=invoices.filter(i=>i.status!=='draft');
 const opening=billed.filter(i=>day(i)<from).reduce((s,i)=>s+n(i.total),0)-payments.filter(y=>ok(y)&&pd(y)<from).reduce((s,y)=>s+(y.status==='refunded'?0:n(y.amount)),0);
 const rows=[...billed.filter(i=>day(i)>=from&&day(i)<=to).map(i=>({date:day(i),ref:i.invoiceNo,what:(i.lines||[]).map((l:Any)=>l.description).join(', ')||'Invoice',debit:n(i.total),credit:0})),
  ...payments.filter(y=>ok(y)&&y.status!=='refunded'&&pd(y)>=from&&pd(y)<=to).map(y=>({date:pd(y),ref:y.receiptNo||y.invoiceNo,what:`Payment — ${pretty(y.method)}`,debit:0,credit:n(y.amount)}))].sort((a,b)=>a.date.localeCompare(b.date));
 let bal=opening;const withBal=rows.map(r=>{bal+=r.debit-r.credit;return {...r,bal};});
 const print=()=>{const w=window.open('','_blank','width=900,height=1000');if(!w)return;const e=(v:any)=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;');
  w.document.write(`<html><head><meta charset="utf-8"><title>Statement — ${e(patient.name)}</title><style>body{font-family:Segoe UI,Arial;padding:30px;color:#1f2d33;font-size:13px}table{width:100%;border-collapse:collapse;margin-top:16px}th{background:#17343B;color:#fff;text-align:left;padding:8px}td{padding:8px;border-bottom:1px solid #e5eaec}.r{text-align:right}h1{margin:0;font-size:20px}</style></head><body>
  <h1>${e(org.org_name||'')}</h1><p>${e(org.org_address||'')}</p><h2>Statement of account</h2><p><b>${e(patient.name)}</b>${patient.patientCode?` · ${e(patient.patientCode)}`:''}<br/>${e(from)} to ${e(to)}</p>
  <table><tr><th>Date</th><th>Reference</th><th>Description</th><th class="r">Charges</th><th class="r">Payments</th><th class="r">Balance</th></tr><tr><td colspan="5"><b>Opening balance</b></td><td class="r"><b>${money(opening)}</b></td></tr>
  ${withBal.map(r=>`<tr><td>${e(r.date)}</td><td>${e(r.ref)}</td><td>${e(r.what)}</td><td class="r">${r.debit?money(r.debit):''}</td><td class="r">${r.credit?money(r.credit):''}</td><td class="r">${money(r.bal)}</td></tr>`).join('')}
  <tr><td colspan="5"><b>Closing balance</b></td><td class="r"><b>${money(bal)}</b></td></tr></table><script>window.print()</script></body></html>`);w.document.close();};
 return <div className='mt-3 space-y-3'>
  <div className='flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4'>
   <label className='text-[12.5px] text-slate-500'>From<input type='date' value={from} onChange={e=>setFrom(e.target.value)} className='mt-1 block h-10 rounded-lg border border-slate-200 px-2 text-[14px]'/></label>
   <label className='text-[12.5px] text-slate-500'>To<input type='date' value={to} onChange={e=>setTo(e.target.value)} className='mt-1 block h-10 rounded-lg border border-slate-200 px-2 text-[14px]'/></label>
   <button type='button' onClick={print} className='ml-auto inline-flex h-10 items-center gap-2 rounded-lg bg-[#1976D2] px-4 text-[14px] font-semibold text-white'><Printer size={15}/> Print statement</button></div>
  <div className='overflow-x-auto rounded-2xl border border-slate-200 bg-white'><table className='w-full min-w-[720px] text-left text-[14px]'><thead><tr className='border-b border-slate-200 text-[12px] font-semibold uppercase tracking-wide text-slate-500'><th className='px-3 py-3'>Date</th><th className='px-3'>Reference</th><th className='px-3'>Description</th><th className='px-3 text-right'>Charges</th><th className='px-3 text-right'>Payments</th><th className='px-3 text-right'>Balance</th></tr></thead>
   <tbody><tr className='bg-slate-50 font-semibold'><td className='px-3 py-2.5' colSpan={5}>Opening balance</td><td className='px-3 text-right tabular-nums'>{money(opening)}</td></tr>
    {withBal.map((r,k)=><tr key={k} className='border-t border-slate-100'><td className='px-3 py-2.5'>{fmtDate(r.date)}</td><td className='px-3'>{r.ref}</td><td className='max-w-[320px] truncate px-3'>{r.what}</td><td className='px-3 text-right tabular-nums'>{r.debit?money(r.debit):''}</td><td className='px-3 text-right tabular-nums text-emerald-700'>{r.credit?money(r.credit):''}</td><td className='px-3 text-right font-semibold tabular-nums'>{money(r.bal)}</td></tr>)}
    <tr className='border-t border-slate-200 bg-slate-50 font-semibold'><td className='px-3 py-2.5' colSpan={5}>Closing balance</td><td className='px-3 text-right tabular-nums'>{money(bal)}</td></tr></tbody></table></div></div>;
}
