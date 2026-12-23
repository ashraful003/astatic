'use client';
// Money: invoices, payments, sales and payment links in one place. All numbers come from the clinic database.
import React,{useMemo,useState} from 'react';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import {Download,Share2,Copy,Mail,MessageCircle,Smartphone,ArrowDownUp,CalendarDays,ChevronDown,Search,Users as UsersIcon,Wallet as WalletIcon,X as XIcon} from 'lucide-react';
import {api} from '@/lib/api';
import {downloadCsv,fmtDate,money,pretty} from '@/lib/format';
import InvoicePopup from '../InvoicePopup';
import {useMeta,Row} from '@/lib/meta';
import {useToast} from '../ui';
import {Badge,Btn,Card,Empty,Loading,PageHead,PERIODS,Pick,SearchBox,Stat,Tabs,dateOnly,inPeriod,monthStart,todayStr,useRows} from './kit';

// Due Payment: the bills clients still owe money on. The payments already taken stay one click away (Overview → Latest
// payments → View all), on a page that is no longer a tab of its own.
const TABS=[{key:'overview',label:'Overview'},{key:'invoices',label:'Invoices'},{key:'due',label:'Due Payment'},{key:'sales',label:'Sales history'},{key:'links',label:'Payment links'}];
const DUE_KINDS=[{key:'all',label:'All due'},{key:'overdue',label:'Past the due date'},{key:'part',label:'Partly paid'},{key:'unpaid',label:'Nothing paid yet'}];
const BILLABLE=(s:string)=>!['draft','cancelled'].includes(s);
const num=(v:any)=>Number(v)||0;
const tone=(s:string):'good'|'warn'|'bad'|'info'|'neutral'=>['paid','verified','completed'].includes(s)?'good':['overdue','failed','voided','refunded','cancelled'].includes(s)?'bad':['partially_paid','pending','finalized'].includes(s)?'warn':'neutral';
const METHOD=(m:string)=>pretty(m||'—');

const Td=({children,right,strong}:{children:React.ReactNode;right?:boolean;strong?:boolean})=><td className={`!px-4 !py-3 !text-[13.5px] ${right?'text-right tabular-nums':''} ${strong?'!font-semibold !text-slate-900':'!text-slate-700'}`}>{children}</td>;

function MonthBars({invoices,payments}:{invoices:Row[];payments:Row[]}){
 const t=todayStr();const months=Array.from({length:6},(_,i)=>{const d=new Date(`${monthStart(t)}T00:00:00`);d.setMonth(d.getMonth()-(5-i));return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;});
 const data=months.map(m=>({m,billed:invoices.filter(r=>BILLABLE(r.status)&&dateOnly(r.payload.issueDate).startsWith(m)).reduce((a,r)=>a+num(r.payload.total),0),got:payments.filter(r=>r.status==='verified'&&dateOnly(r.payload.paidAt).startsWith(m)).reduce((a,r)=>a+num(r.payload.amount),0)}));
 const max=Math.max(1,...data.flatMap(d=>[d.billed,d.got]));
 return <div><div className='flex h-44 items-end gap-3'>{data.map(d=><div key={d.m} className='flex flex-1 flex-col items-center gap-2'><div className='flex h-36 w-full items-end justify-center gap-1.5'>
  <div title={`Billed ${money(d.billed)}`} className='w-1/3 rounded-t bg-[#1976D2]' style={{height:`${Math.max(2,d.billed/max*100)}%`}}/><div title={`Collected ${money(d.got)}`} className='w-1/3 rounded-t bg-emerald-400' style={{height:`${Math.max(2,d.got/max*100)}%`}}/></div>
  <span className='text-[11.5px] text-slate-500'>{new Date(`${d.m}-01T00:00:00`).toLocaleString('en-GB',{month:'short'})}</span></div>)}</div>
  <div className='mt-3 flex gap-5 text-[12px] text-slate-500'><span className='flex items-center gap-1.5'><i className='h-2.5 w-2.5 rounded-sm bg-[#1976D2]'/>Billed</span><span className='flex items-center gap-1.5'><i className='h-2.5 w-2.5 rounded-sm bg-emerald-400'/>Collected</span></div></div>;
}

export default function MoneyPage(){
 const router=useRouter();const sp=useSearchParams();const toast=useToast();const meta=useMeta();
 const tab=[...TABS.map(t=>t.key),'payments'].includes(String(sp.get('tab')))?String(sp.get('tab')):'overview';
 const setTab=(k:string)=>router.replace(`/money?tab=${k}`);
 const [period,setPeriod]=useState('30');const [q,setQ]=useState('');const [status,setStatus]=useState('all');const [method,setMethod]=useState('all');const [itemType,setItemType]=useState('all');const [dueKind,setDueKind]=useState('all');
 const [wallet,setWallet]=useState(false);
 const [share,setShare]=useState<Share|null>(null);
 const [sort,setSort]=useState<{k:string;dir:1|-1}>({k:'date',dir:-1});
 const inv=useRows('invoices',{limit:1000,sort:'created_at'});const pay=useRows('payments',{limit:1000,sort:'created_at'});
 const loading=inv.loading||pay.loading;

 const invoices=inv.rows;const payments=pay.rows;
 const billed=useMemo(()=>invoices.filter(r=>BILLABLE(r.status)&&inPeriod(r.payload.issueDate,period)),[invoices,period]);
 const collected=useMemo(()=>payments.filter(r=>r.status==='verified'&&inPeriod(r.payload.paidAt,period)),[payments,period]);
 const open=useMemo(()=>invoices.filter(r=>BILLABLE(r.status)&&num(r.payload.balance)>0),[invoices]);
 // days past the due date (0 when not yet due); an invoice already marked overdue counts as late too
 const today=todayStr();const lateDays=(r:Row)=>{const d=dateOnly(r.payload.dueDate);return d&&d<today?Math.round((Date.parse(today)-Date.parse(d))/864e5):0;};
 const isLate=(r:Row)=>r.status==='overdue'||lateDays(r)>0;const owed=(l:Row[])=>l.reduce((a,r)=>a+num(r.payload.balance),0);
 const overdue=invoices.filter(r=>r.status==='overdue');
 const byMethod=useMemo(()=>{const m=new Map<string,number>();for(const r of collected)m.set(r.payload.method||'other',(m.get(r.payload.method||'other')||0)+num(r.payload.amount));return [...m.entries()].sort((a,b)=>b[1]-a[1]);},[collected]);
 const sorter=<T,>(rows:T[],val:(r:T,k:string)=>any)=>[...rows].sort((a,b)=>{const x=val(a,sort.k),y=val(b,sort.k);return (typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y)))*sort.dir;});
 const th=(label:string,k:string,right?:boolean)=>({label,right,sort:k});
 const flip=(k:string)=>setSort(s=>({k,dir:s.k===k?(s.dir===1?-1:1):-1}));

 const invList=useMemo(()=>{const w=q.trim().toLowerCase();
  const l=invoices.filter(r=>inPeriod(r.payload.issueDate,period)&&(status==='all'||r.status===status)&&(!w||`${r.payload.invoiceNo} ${r.payload.customer} ${r.payload.salesperson}`.toLowerCase().includes(w)));
  return sorter(l,(r,k)=>k==='total'?num(r.payload.total):k==='balance'?num(r.payload.balance):k==='no'?String(r.payload.invoiceNo):k==='client'?String(r.payload.customer):dateOnly(r.payload.issueDate));},[invoices,period,status,q,sort]);
 const payList=useMemo(()=>{const w=q.trim().toLowerCase();
  const l=payments.filter(r=>inPeriod(r.payload.paidAt,period)&&(status==='all'||r.status===status)&&(method==='all'||r.payload.method===method)&&(!w||`${r.payload.receiptNo} ${r.payload.invoiceNo} ${r.payload.customer} ${r.payload.reference}`.toLowerCase().includes(w)));
  return sorter(l,(r,k)=>k==='amount'?num(r.payload.amount):k==='client'?String(r.payload.customer):dateOnly(r.payload.paidAt));},[payments,period,status,method,q,sort]);
 const sales=useMemo(()=>{const w=q.trim().toLowerCase();const out:any[]=[];
  for(const r of invoices)if(BILLABLE(r.status)&&inPeriod(r.payload.issueDate,period))for(const l of r.payload.lines||[])out.push({id:r.id,invoiceNo:r.payload.invoiceNo,customer:r.payload.customer,date:dateOnly(r.payload.issueDate),item:l.description,type:l.itemType||'service',qty:num(l.quantity),amount:num(l.amount),seller:r.payload.salesperson});
  return sorter(out.filter(s=>(itemType==='all'||s.type===itemType)&&(!w||`${s.item} ${s.customer} ${s.invoiceNo}`.toLowerCase().includes(w))),(r:any,k)=>k==='amount'?r.amount:k==='client'?r.customer:k==='item'?r.item:r.date);},[invoices,period,itemType,q,sort]);
 const dueList=useMemo(()=>{const w=q.trim().toLowerCase();
  const l=open.filter(r=>(dueKind==='all'||(dueKind==='overdue'?isLate(r):dueKind==='part'?num(r.payload.paid)>0:num(r.payload.paid)<=0))&&(!w||`${r.payload.invoiceNo} ${r.payload.customer}`.toLowerCase().includes(w)));
  return sorter(l,(r,k)=>k==='balance'?num(r.payload.balance):k==='total'?num(r.payload.total):k==='no'?String(r.payload.invoiceNo):k==='client'?String(r.payload.customer):k==='late'?lateDays(r):dateOnly(r.payload.dueDate||r.payload.issueDate));},[open,dueKind,q,sort,today]);
 const links=useMemo(()=>{const w=q.trim().toLowerCase();return open.filter(r=>!w||`${r.payload.invoiceNo} ${r.payload.customer}`.toLowerCase().includes(w));},[open,q]);

 const shareLink=async(r:Row)=>{try{const [d,org]=await Promise.all([api<any>(`/modules/invoices/${r.id}/pay-link`,{method:'POST',body:JSON.stringify({})}),api<any>('/system/org').catch(()=>({}))]);
  setShare({url:d.url,phone:d.phone||'',email:d.email||'',customer:String(r.payload.customer||''),invoiceNo:String(r.payload.invoiceNo),balance:num(r.payload.balance),clinic:org.org_name||'our clinic'});}catch(e:any){toast.push('err',e.message);}};
 const exportCsv=()=>{
  if(tab==='invoices')downloadCsv('invoices',[{key:'invoiceNo',label:'Invoice'},{key:'customer',label:'Client'},{key:'issueDate',label:'Date'},{key:'total',label:'Total'},{key:'paid',label:'Paid'},{key:'balance',label:'Balance'},{key:'status',label:'Status'}],invList.map(r=>({...r.payload,status:r.status})));
  else if(tab==='due')downloadCsv('due-payment',[{key:'invoiceNo',label:'Invoice'},{key:'customer',label:'Client'},{key:'issueDate',label:'Bill date'},{key:'dueDate',label:'Due date'},{key:'total',label:'Total'},{key:'paid',label:'Paid'},{key:'balance',label:'Due'},{key:'late',label:'Days late'},{key:'status',label:'Status'}],dueList.map(r=>({...r.payload,issueDate:dateOnly(r.payload.issueDate),dueDate:dateOnly(r.payload.dueDate),late:lateDays(r),status:r.status})));
  else if(tab==='payments')downloadCsv('payments',[{key:'receiptNo',label:'Receipt'},{key:'invoiceNo',label:'Invoice'},{key:'customer',label:'Client'},{key:'method',label:'Method'},{key:'amount',label:'Amount'},{key:'paidAt',label:'Paid at'},{key:'status',label:'Status'}],payList.map(r=>({...r.payload,status:r.status})));
  else if(tab==='sales')downloadCsv('sales-history',[{key:'date',label:'Date'},{key:'invoiceNo',label:'Invoice'},{key:'customer',label:'Client'},{key:'item',label:'Item'},{key:'type',label:'Type'},{key:'qty',label:'Qty'},{key:'amount',label:'Amount'}],sales);
  else toast.push('info','Open Invoices, Due Payment or Sales history to export.');
 };
 const canExport=['invoices','due','payments','sales'].includes(tab)&&meta.can('invoices','export');
 const showPeriod=!['links','due'].includes(tab);// what is due is due now, whenever the bill was raised
 const SortTh=({h}:{h:{label:string;right?:boolean;sort?:string}})=>h.sort?<button onClick={()=>flip(h.sort!)} className='inline-flex items-center gap-1 hover:text-slate-900'>{h.label}<ArrowDownUp size={11} className={sort.k===h.sort?'text-[#1976D2]':'text-slate-300'}/></button>:<>{h.label}</>;
 const Head=({cols}:{cols:{label:string;right?:boolean;sort?:string}[]})=><thead><tr>{cols.map(h=><th key={h.label} className={`!bg-transparent !px-4 !py-3 !text-[12px] !normal-case !tracking-normal !font-semibold !text-slate-500 ${h.right?'text-right':'text-left'}`}><SortTh h={h}/></th>)}</tr></thead>;
 const Wrap=({cols,children,empty,none}:{cols:any[];children:React.ReactNode;empty:boolean;none?:[string,string]})=><div className='overflow-x-auto'><table className='w-full min-w-[760px]'><Head cols={cols}/><tbody className='divide-y divide-slate-100'>{children}</tbody></table>{empty&&<Empty title={none?.[0]||'Nothing to show'} sub={none?.[1]||'Try a different period, or clear the search and filters.'}/>}</div>;

 return <div>
  <PageHead title='Money' sub='Invoices, payments and sales, all in one place.'>
   {meta.can('refunds','view')&&<Link href='/module/invoices/refund-requests' className='inline-flex h-10 items-center rounded-full border border-slate-200 bg-white px-4 text-[14px] font-semibold text-slate-800 shadow-sm hover:bg-slate-50'>Disputes</Link>}
   {meta.can('payments','view')&&<button type='button' onClick={()=>setWallet(true)} className='inline-flex h-10 items-center gap-2 rounded-full bg-[#141B34] px-4 text-[14px] font-semibold text-white hover:bg-[#1F2847]'><WalletIcon size={15}/>Open wallet<span className='h-4 w-7 rounded-full bg-amber-400'/></button>}
   {canExport&&tab!=='payments'&&<Btn onClick={exportCsv}><Download size={15}/>Export CSV</Btn>}
   {meta.can('invoices','create')&&<Link href='/module/invoices/invoice-list?new=1'><Btn kind='primary'>Gross Sales</Btn></Link>}
  </PageHead>
  <Tabs items={TABS.map(t=>({...t,count:t.key==='invoices'?inv.total:t.key==='due'?open.length:t.key==='links'?open.length:undefined}))} value={tab} onChange={setTab}/>
  {share&&<ShareModal share={share} onClose={()=>setShare(null)}/>}
  {wallet&&<WalletModal payments={payments} onClose={()=>setWallet(false)}/>}
  {tab!=='payments'&&<div className='mt-5 flex flex-wrap items-center gap-3'>
   {tab!=='overview'&&<SearchBox className='w-full sm:w-72' value={q} onChange={setQ} placeholder={tab==='sales'?'Search item, client or invoice':tab==='due'?'Search invoice or client':'Search invoice, client or receipt'}/>}
   {showPeriod&&<Pick label='Period' value={period} onChange={setPeriod} options={PERIODS}/>}
   {tab==='invoices'&&<Pick label='Status' value={status} onChange={setStatus} options={[{key:'all',label:'All statuses'},...['draft','finalized','partially_paid','paid','overdue','refunded','cancelled'].map(s=>({key:s,label:pretty(s)}))]}/>}
   {tab==='payments'&&<><Pick label='Method' value={method} onChange={setMethod} options={[{key:'all',label:'All methods'},...['cash','bank_transfer','bkash','nagad','card','online_gateway'].map(s=>({key:s,label:pretty(s)}))]}/><Pick label='Status' value={status} onChange={setStatus} options={[{key:'all',label:'All statuses'},...['pending','verified','failed','refunded','voided'].map(s=>({key:s,label:s}))]}/></>}
   {tab==='due'&&<Pick label='Show' value={dueKind} onChange={setDueKind} options={DUE_KINDS}/>}
   {tab==='sales'&&<Pick label='Type' value={itemType} onChange={setItemType} options={[{key:'all',label:'All items'},{key:'service',label:'Services'},{key:'product',label:'Products'},{key:'package',label:'Packages'}]}/>}
  </div>}

  <div className='mt-4'>
  {(inv.err||pay.err)&&<p role='alert' className='mb-3 rounded-lg bg-red-50 p-3 text-[13px] text-red-600'>{inv.err||pay.err}</p>}
  {loading?<Card><Loading/></Card>:tab==='overview'?<div className='space-y-5'>
   <div className='grid grid-cols-2 gap-3 lg:grid-cols-4'>
    <Stat label='Billed' value={money(billed.reduce((a,r)=>a+num(r.payload.total),0))} hint={`${billed.length} invoices`}/>
    <Stat label='Collected' value={money(collected.reduce((a,r)=>a+num(r.payload.amount),0))} hint={`${collected.length} payments`} tone='good'/>
    <Stat label='Outstanding' value={money(open.reduce((a,r)=>a+num(r.payload.balance),0))} hint={`${open.length} open invoices`}/>
    <Stat label='Overdue' value={money(overdue.reduce((a,r)=>a+num(r.payload.balance),0))} hint={`${overdue.length} invoices`} tone={overdue.length?'bad':undefined}/>
   </div>
   <div className='grid gap-5 lg:grid-cols-5'>
    <Card className='p-5 lg:col-span-3'><h3 className='mb-4 text-[15px] font-semibold'>Billed and collected, last 6 months</h3><MonthBars invoices={invoices} payments={payments}/></Card>
    <Card className='p-5 lg:col-span-2'><h3 className='mb-4 text-[15px] font-semibold'>How clients paid</h3>
     {byMethod.length===0?<p className='text-[13px] text-slate-500'>No payments in this period.</p>:<ul className='space-y-3'>{byMethod.map(([m,v])=>{const max=byMethod[0][1];return <li key={m}><div className='mb-1 flex justify-between text-[13px]'><span className='capitalize'>{METHOD(m)}</span><b className='tabular-nums'>{money(v)}</b></div><div className='h-2 rounded-full bg-slate-100'><div className='h-2 rounded-full bg-[#1976D2]' style={{width:`${v/max*100}%`}}/></div></li>;})}</ul>}</Card>
   </div>
   <div className='grid gap-5 lg:grid-cols-2'>
    <Card className='p-5'><div className='mb-3 flex items-center justify-between'><h3 className='text-[15px] font-semibold'>Latest invoices</h3><button className='text-[13px] text-[#1976D2] hover:underline' onClick={()=>setTab('invoices')}>View all</button></div>
     <ul className='divide-y divide-slate-100'>{invoices.slice(0,6).map(r=><li key={r.id} className='flex items-center justify-between gap-3 py-2.5 text-[13.5px]'><span className='min-w-0'><b className='block truncate font-medium'>{r.payload.customer}</b><span className='text-[12px] text-slate-500'>{r.payload.invoiceNo} · {fmtDate(r.payload.issueDate)}</span></span><span className='text-right'><b className='block tabular-nums'>{money(r.payload.total)}</b><Badge tone={tone(r.status)}>{pretty(r.status)}</Badge></span></li>)}</ul></Card>
    <Card className='p-5'><div className='mb-3 flex items-center justify-between'><h3 className='text-[15px] font-semibold'>Latest payments</h3><button className='text-[13px] text-[#1976D2] hover:underline' onClick={()=>setTab('payments')}>View all</button></div>
     <ul className='divide-y divide-slate-100'>{payments.slice(0,6).map(r=><li key={r.id} className='flex items-center justify-between gap-3 py-2.5 text-[13.5px]'><span className='min-w-0'><b className='block truncate font-medium'>{r.payload.customer||'—'}</b><span className='text-[12px] text-slate-500'>{r.payload.receiptNo} · {METHOD(r.payload.method)}</span></span><span className='text-right'><b className='block tabular-nums'>{money(r.payload.amount)}</b><Badge tone={tone(r.status)}>{r.status}</Badge></span></li>)}</ul></Card>
   </div></div>
  :tab==='invoices'?<Card><Wrap empty={!invList.length} cols={[th('Invoice','no'),th('Client','client'),th('Date','date'),th('Total','total',true),{label:'Paid',right:true},th('Balance','balance',true),{label:'Status'}]}>
    {invList.slice(0,200).map(r=><tr key={r.id} className='hover:bg-slate-50/70'><Td strong><Link className='text-[#1976D2] hover:underline' href={`/module/invoices/invoice-list?q=${encodeURIComponent(r.payload.invoiceNo)}`}>{r.payload.invoiceNo}</Link></Td><Td>{r.payload.customer}</Td><Td>{fmtDate(r.payload.issueDate)}</Td><Td right strong>{money(r.payload.total)}</Td><Td right>{money(r.payload.paid)}</Td><Td right>{num(r.payload.balance)>0?<b className='text-red-600'>{money(r.payload.balance)}</b>:money(0)}</Td><Td><Badge tone={tone(r.status)}>{pretty(r.status)}</Badge></Td></tr>)}</Wrap>
    {invList.length>200&&<p className='border-t border-slate-100 p-3 text-center text-[12.5px] text-slate-500'>Showing the first 200 of {invList.length}. Narrow the period or search to see the rest.</p>}</Card>
  :tab==='due'?<div className='space-y-4'>
   <div className='grid grid-cols-2 gap-3 lg:grid-cols-4'>
    <Stat label='Total due' value={money(owed(open))} hint={`${open.length} bill${open.length===1?'':'s'}`} tone={open.length?'bad':undefined}/>
    <Stat label='Past the due date' value={money(owed(open.filter(isLate)))} hint={`${open.filter(isLate).length} bill${open.filter(isLate).length===1?'':'s'}`} tone={open.some(isLate)?'bad':undefined}/>
    <Stat label='Partly paid' value={money(owed(open.filter(r=>num(r.payload.paid)>0)))} hint={`${open.filter(r=>num(r.payload.paid)>0).length} bills, still to pay`}/>
    <Stat label='Clients who owe' value={new Set(open.map(r=>String(r.payload.customer||'').trim().toLowerCase())).size} hint='with money still due'/>
   </div>
   <Card><Wrap empty={!dueList.length} none={open.length?undefined:['Nothing is due','Every bill is paid in full.']} cols={[th('Invoice','no'),th('Client','client'),{label:'Bill date'},th('Due date','date'),th('Total','total',true),{label:'Paid',right:true},th('Due','balance',true),th('Late','late',true),{label:'Status'}]}>
    {dueList.slice(0,200).map(r=>{const late=lateDays(r);return <tr key={r.id} className='hover:bg-slate-50/70'><Td strong><Link className='text-[#1976D2] hover:underline' href={`/module/invoices/invoice-list?q=${encodeURIComponent(r.payload.invoiceNo)}`}>{r.payload.invoiceNo}</Link></Td><Td>{r.payload.customer}</Td><Td>{fmtDate(r.payload.issueDate)}</Td><Td>{r.payload.dueDate?fmtDate(r.payload.dueDate):'—'}</Td><Td right>{money(r.payload.total)}</Td><Td right>{money(r.payload.paid)}</Td><Td right><b className='text-red-600'>{money(r.payload.balance)}</b></Td><Td right>{late?`${late} day${late===1?'':'s'}`:'—'}</Td><Td><Badge tone={tone(r.status)}>{pretty(r.status)}</Badge></Td></tr>;})}</Wrap>
    {dueList.length>200&&<p className='border-t border-slate-100 p-3 text-center text-[12.5px] text-slate-500'>Showing the first 200 of {dueList.length}. Search to see the rest.</p>}
    {dueList.length>0&&<div className='flex justify-between border-t border-slate-100 px-4 py-3 text-[13px]'><span className='text-slate-500'>{dueList.length} bill{dueList.length===1?'':'s'}</span><b className='text-red-600'>{money(owed(dueList))}</b></div>}</Card></div>
  :tab==='payments'?<div><button type='button' onClick={()=>setTab('overview')} className='mb-3 text-[13px] font-medium text-[#1976D2] hover:underline'>← Back to Overview</button><PaymentsPanel rows={payments} invoices={invoices} canExport={meta.can('invoices','export')}/></div>
  :tab==='sales'?<Card><Wrap empty={!sales.length} cols={[th('Date','date'),{label:'Invoice'},th('Client','client'),th('Item','item'),{label:'Type'},{label:'Qty',right:true},th('Amount','amount',true)]}>
    {sales.slice(0,300).map((s,i)=><tr key={`${s.id}-${i}`} className='hover:bg-slate-50/70'><Td>{fmtDate(s.date)}</Td><Td>{s.invoiceNo}</Td><Td>{s.customer}</Td><Td strong>{s.item}</Td><Td><span className='capitalize'>{s.type}</span></Td><Td right>{s.qty}</Td><Td right strong>{money(s.amount)}</Td></tr>)}</Wrap>
    {sales.length>0&&<div className='flex justify-between border-t border-slate-100 px-4 py-3 text-[13px]'><span className='text-slate-500'>{sales.length} lines</span><b>{money(sales.reduce((a,s)=>a+s.amount,0))}</b></div>}</Card>
  :<Card><Wrap empty={!links.length} cols={[{label:'Invoice'},{label:'Client'},{label:'Due'},{label:'Balance',right:true},{label:'Status'},{label:'Link',right:true}]}>
    {links.slice(0,200).map(r=><tr key={r.id} className='hover:bg-slate-50/70'><Td strong>{r.payload.invoiceNo}</Td><Td>{r.payload.customer}</Td><Td>{fmtDate(r.payload.dueDate)}</Td><Td right strong>{money(r.payload.balance)}</Td><Td><Badge tone={tone(r.status)}>{pretty(r.status)}</Badge></Td>
     <Td right>{meta.can('invoices','edit')?<Btn onClick={()=>shareLink(r)}><Share2 size={14}/>Share link</Btn>:<span className='text-slate-400'>—</span>}</Td></tr>)}</Wrap></Card>}
  </div>
 </div>;
}

// Payments taken (PDF layout; Overview → Latest payments → View all): card with count, period pill, status select and search; filter chips; sortable table with
// Edit Columns, row selection and paging. Everything comes from the payments table.
const PCOLS=[{k:'receiptNo',l:'Payment No'},{k:'invoiceNo',l:'Invoice No'},{k:'paidAt',l:'Payment Date'},{k:'customer',l:'Client'},{k:'method',l:'Type'},{k:'provider',l:'Provider'},{k:'takenBy',l:'Team'},{k:'amount',l:'Amount'},{k:'status',l:'Status'}];
const provider=(m:string)=>m==='online_gateway'?'Online gateway':m==='bkash'||m==='nagad'?'Mobile wallet':m==='card'?'Card terminal':m==='bank_transfer'?'Bank':'In clinic';
function ChipSel({icon,label,value,onChange,options}:{icon?:React.ReactNode;label:string;value:string;onChange:(v:string)=>void;options:string[]}){
 return <label className={`relative inline-flex h-10 items-center gap-2 rounded-full border pl-1.5 pr-8 text-[14px] ${value?'border-[#1976D2] text-[#1976D2]':'border-slate-200 text-slate-800'}`}>{icon&&<span className='grid h-7 w-7 place-items-center rounded-full bg-[#1F2433] text-white'>{icon}</span>}<span className={icon?'':'pl-2.5'}>{value||label}</span><ChevronDown size={15} className='pointer-events-none absolute right-2.5 text-slate-500'/>
  <select aria-label={label} value={value} onChange={e=>onChange(e.target.value)} className='absolute inset-0 cursor-pointer opacity-0'><option value=''>All {label.toLowerCase()}</option>{options.map(o=><option key={o} value={o}>{o}</option>)}</select></label>;
}
function PaymentsPanel({rows,invoices,canExport}:{rows:Row[];invoices:Row[];canExport:boolean}){
 const [view,setView]=useState<Row|null>(null);
 const [period,setPeriod]=useState('month');const [status,setStatus]=useState('all');const [q,setQ]=useState('');
 const [client,setClient]=useState('');const [team,setTeam]=useState('');const [type,setType]=useState('');const [prov,setProv]=useState('');
 const [sk,setSk]=useState('paidAt');const [dir,setDir]=useState<1|-1>(-1);const [cols,setCols]=useState(false);const [hide,setHide]=useState<string[]>(['provider']);
 const [per,setPer]=useState(50);const [page,setPage]=useState(1);const [sel,setSel]=useState<Record<string,boolean>>({});
 // the filter lists offer only what was paid in the chosen period, so every choice shows payments (the one already picked stays listed)
 const uniq=(f:(r:Row)=>string,cur='')=>[...new Set([...rows.filter(r=>inPeriod(r.payload.paidAt,period)).map(f),cur].filter(Boolean))].sort();
 const list=useMemo(()=>{const w=q.trim().toLowerCase();
  const l=rows.filter(r=>{const p=r.payload;return inPeriod(p.paidAt,period)&&(status==='all'||r.status===status)&&(!client||p.customer===client)&&(!team||p.takenBy===team)&&(!type||METHOD(p.method)===type)&&(!prov||provider(p.method)===prov)&&(!w||`${p.receiptNo} ${p.invoiceNo} ${p.customer} ${p.reference}`.toLowerCase().includes(w));});
  const v=(r:Row)=>sk==='amount'?num(r.payload.amount):sk==='status'?r.status:String(r.payload[sk]||'');
  return [...l].sort((a,b)=>{const x=v(a),y=v(b);return (typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y)))*dir;});},[rows,period,status,client,team,type,prov,q,sk,dir]);
 React.useEffect(()=>setPage(1),[period,status,client,team,type,prov,q,per]);
 const pages=Math.max(1,Math.ceil(list.length/per));const pg=Math.min(page,pages);const shown=list.slice((pg-1)*per,pg*per);
 const vis=PCOLS.filter(c=>!hide.includes(c.k));const allOn=shown.length>0&&shown.every(r=>sel[r.id]);
 const flip=(k:string)=>{if(sk===k)setDir(d=>d===1?-1:1);else{setSk(k);setDir(-1);}};
 const picked=list.filter(r=>sel[r.id]);
 const cell=(r:Row,k:string)=>{const p=r.payload;switch(k){
  case 'receiptNo':return <span className='text-slate-800'>{p.receiptNo}</span>;
  case 'invoiceNo':{const i=invoices.find(x=>x.payload.invoiceNo===p.invoiceNo);return i?<button type='button' onClick={()=>setView(i)} className='text-[#1976D2] hover:underline'>{p.invoiceNo}</button>:p.invoiceNo||'—';}
  case 'paidAt':return p.paidAt?new Date(p.paidAt).toLocaleString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true}).replace(',',''):'—';
  case 'customer':return p.customer?<span className='inline-flex items-center gap-2'><span className='grid h-7 w-7 place-items-center rounded-full bg-sky-50 text-[11px] font-semibold text-[#1F3B5B]'>{String(p.customer).split(/\s+/).slice(0,2).map((x:string)=>x[0]).join('').toUpperCase()}</span><b className='font-semibold text-slate-900 underline decoration-slate-300 underline-offset-4'>{p.customer}</b></span>:'Walk-in';
  case 'method':return <span className='capitalize'>{METHOD(p.method)}</span>;
  case 'provider':return provider(p.method);
  case 'takenBy':return p.takenBy||'—';
  case 'amount':return <b className='tabular-nums text-slate-900'>{money(p.amount)}</b>;
  default:return <Badge tone={tone(r.status)}>{pretty(r.status)}</Badge>;}};
 const exportRows=(rs:Row[])=>downloadCsv('payments',vis.map(c=>({key:c.k,label:c.l})),rs.map(r=>({...r.payload,provider:provider(r.payload.method),status:r.status})));
 return <Card className='px-5 pb-4 pt-5'>
  {view&&<InvoicePopup inv={view} onClose={()=>setView(null)}/>}
  <div className='flex flex-wrap items-center gap-3'><h3 className='text-[20px] font-semibold text-slate-900'>Payments</h3>
   <div className='ml-auto flex flex-wrap items-center gap-2.5'><span className='text-[14px] text-slate-500'>{list.length} Payment{list.length===1?'':'s'}</span>
    <label className='relative inline-flex h-11 items-center gap-2 rounded-xl border border-[#1976D2] px-4 text-[14px] text-[#1976D2]'><CalendarDays size={16}/>{PERIODS.find(p=>p.key===period)?.label}<ChevronDown size={15}/><select aria-label='Period' value={period} onChange={e=>setPeriod(e.target.value)} className='absolute inset-0 cursor-pointer opacity-0'>{PERIODS.map(p=><option key={p.key} value={p.key}>{p.label}</option>)}</select></label>
    <label className='relative inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-4 text-[14px] text-slate-800'>{status==='all'?'All payments':pretty(status)}<ChevronDown size={15}/><select aria-label='Status' value={status} onChange={e=>setStatus(e.target.value)} className='absolute inset-0 cursor-pointer opacity-0'><option value='all'>All payments</option>{['pending','verified','failed','refunded','voided'].map(s=><option key={s} value={s}>{pretty(s)}</option>)}</select></label>
    <label className='relative'><Search size={15} className='pointer-events-none absolute left-4 top-3.5 text-slate-400'/><input aria-label='Search by payment name' placeholder='Search by payment name' value={q} onChange={e=>setQ(e.target.value)} className='h-11 w-[220px] rounded-full border border-slate-200 bg-slate-50/60 pl-10 pr-3 text-[14px] outline-none focus:border-[#1976D2] focus:bg-white'/></label></div></div>
  <div className='mt-4 flex flex-wrap items-center gap-2.5'>
   <ChipSel icon={<UsersIcon size={14}/>} label='Clients' value={client} onChange={setClient} options={uniq(r=>String(r.payload.customer||''),client)}/>
   <ChipSel icon={<UsersIcon size={14}/>} label='Team' value={team} onChange={setTeam} options={uniq(r=>String(r.payload.takenBy||''),team)}/>
   <ChipSel label='Type' value={type} onChange={setType} options={uniq(r=>METHOD(r.payload.method),type)}/>
   <ChipSel label='Provider' value={prov} onChange={setProv} options={uniq(r=>provider(r.payload.method),prov)}/>
   <span className='flex-1'/>
   {picked.length>0&&canExport&&<button type='button' onClick={()=>exportRows(picked)} className='inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-4 text-[14px] font-semibold text-slate-800 hover:bg-slate-50'><Download size={15}/>Export {picked.length}</button>}
   <label className='relative inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-4 text-[14px] font-semibold text-slate-800'><ArrowDownUp size={15}/>Sort: {PCOLS.find(c=>c.k===sk)?.l}<select aria-label='Sort by' value={sk} onChange={e=>{setSk(e.target.value);setDir(-1);}} className='absolute inset-0 cursor-pointer opacity-0'>{PCOLS.map(c=><option key={c.k} value={c.k}>{c.l}</option>)}</select></label>
   <div className='relative'><button type='button' onClick={()=>setCols(c=>!c)} aria-expanded={cols} className='h-10 rounded-xl border border-slate-200 px-4 text-[14px] font-semibold text-slate-800 hover:bg-slate-50'>Edit Columns</button>
    {cols&&<div className='absolute right-0 top-12 z-30 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-xl'>{PCOLS.map(c=><label key={c.k} className='flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-[14px] hover:bg-slate-50'><input type='checkbox' className='h-4 w-4 accent-[#1976D2]' checked={!hide.includes(c.k)} onChange={()=>setHide(h=>h.includes(c.k)?h.filter(x=>x!==c.k):[...h,c.k])}/>{c.l}</label>)}
     {canExport&&<button type='button' onClick={()=>exportRows(list)} className='mt-1 flex w-full items-center gap-2 border-t border-slate-100 px-2 pt-2 text-[13.5px] font-semibold text-[#1976D2]'><Download size={14}/>Export all as CSV</button>}</div>}</div></div>
  <div className='mt-4 overflow-x-auto rounded-xl border border-slate-100'><table className='w-full min-w-[900px] text-[14px]'><thead><tr className='border-b border-slate-200 bg-slate-50/50'>
   <th className='w-12 px-4 py-3.5 text-left'><input type='checkbox' aria-label='Select all on this page' checked={allOn} onChange={()=>setSel(s=>{const n={...s};shown.forEach(r=>{n[r.id]=!allOn;});return n;})} className='h-4 w-4 accent-[#1976D2]'/></th>
   {vis.map(c=><th key={c.k} className={`px-4 py-3.5 text-left !text-[12.5px] !font-semibold !normal-case !tracking-normal text-slate-600 ${sk===c.k?'bg-[#EEF5FD]':''}`}><button type='button' onClick={()=>flip(c.k)} className='inline-flex w-full items-center justify-between gap-2'>{c.l}<span className={sk===c.k?'text-[#1976D2]':'text-slate-300'}><ArrowDownUp size={13}/></span></button></th>)}</tr></thead>
   <tbody>{shown.map(r=><tr key={r.id} className={`border-b border-slate-100 ${sel[r.id]?'bg-[#F5F9FE]':'hover:bg-slate-50/70'}`}><td className='px-4 py-4'><input type='checkbox' aria-label={`Select ${r.payload.receiptNo}`} checked={!!sel[r.id]} onChange={()=>setSel(s=>({...s,[r.id]:!s[r.id]}))} className='h-4 w-4 accent-[#1976D2]'/></td>{vis.map(c=><td key={c.k} className='px-4 py-4 text-slate-700'>{cell(r,c.k)}</td>)}</tr>)}</tbody></table>
   {!shown.length&&<Empty title='No data to display' sub='Try a different period, or clear the search and filters.'/>}</div>
  <div className='mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-slate-50/70 px-4 py-3 text-[14px] text-slate-600'>Rows per page
   <select aria-label='Rows per page' value={per} onChange={e=>setPer(Number(e.target.value))} className='h-9 rounded-lg border border-slate-200 bg-white px-2 text-[14px]'>{[20,50,100].map(n=><option key={n}>{n}</option>)}</select>
   <span>• <b className='text-slate-900'>{list.length?(pg-1)*per+1:0}—{Math.min(pg*per,list.length)}</b> of <b className='text-slate-900'>{list.length}</b></span>
   <span className='ml-auto flex items-center gap-1'>{([['«',1],['‹',pg-1],['›',pg+1],['»',pages]] as [string,number][]).map(([l,p],i)=><React.Fragment key={l}>{i===2&&<span className='grid h-8 min-w-8 place-items-center rounded-lg bg-[#EEF5FD] px-2 font-semibold text-[#1976D2]'>{pg}</span>}<button type='button' aria-label={['First page','Previous page','Next page','Last page'][i]} disabled={p<1||p>pages||p===pg} onClick={()=>setPage(p)} className='grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40'>{l}</button></React.Fragment>)}</span></div>
 </Card>;
}
type Share={url:string;phone:string;email:string;customer:string;invoiceNo:string;balance:number;clinic:string};
function ShareModal({share,onClose}:{share:Share;onClose:()=>void}){
 const toast=useToast();const {url,phone,email}=share;
 const subject=`Invoice ${share.invoiceNo} from ${share.clinic}`;
 const text=`Hello ${share.customer}, ${money(share.balance)} is due on invoice ${share.invoiceNo} from ${share.clinic}. View it here: ${url}`;
 const copy=async()=>{try{await navigator.clipboard.writeText(url);toast.push('ok','Payment link copied');}catch{window.prompt('Copy this payment link',url);}};
 const row='flex w-full items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-left text-[14px]';
 const Option=({icon,label,sub,href,missing}:{icon:React.ReactNode;label:string;sub:string;href:string;missing:string})=>{const body=<>{icon}<span className='min-w-0'><b className='block font-semibold text-slate-900'>{label}</b><span className='block truncate text-[12.5px] text-slate-500'>{sub||missing}</span></span></>;
  return sub?<a href={href} target='_blank' rel='noreferrer' className={`${row} hover:bg-slate-50`}>{body}</a>:<div aria-disabled='true' className={`${row} opacity-50`}>{body}</div>;};
 return <div className='fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4' onClick={onClose}><div role='dialog' aria-modal='true' aria-label='Share payment link' onClick={e=>e.stopPropagation()} className='w-full max-w-[420px] rounded-2xl bg-white p-5 shadow-2xl'>
  <div className='flex items-start justify-between'><div><h3 className='text-[18px] font-semibold text-slate-900'>Share payment link</h3><p className='text-[13px] text-slate-500'>{share.invoiceNo} · {share.customer}</p></div><button type='button' aria-label='Close' onClick={onClose} className='rounded-lg p-1 text-slate-500 hover:bg-slate-100'><XIcon size={18}/></button></div>
  <div className='mt-4 space-y-2'>
   <button type='button' onClick={copy} className={`${row} hover:bg-slate-50`}><Copy size={18} className='shrink-0 text-slate-600'/><span className='min-w-0'><b className='block font-semibold text-slate-900'>Copy link</b><span className='block truncate text-[12.5px] text-slate-500'>{url}</span></span></button>
   <Option icon={<MessageCircle size={18} className='shrink-0 text-emerald-600'/>} label='WhatsApp' sub={phone} missing='No phone number on file' href={`https://wa.me/${phone.replace(/[^0-9]/g,'')}?text=${encodeURIComponent(text)}`}/>
   <Option icon={<Mail size={18} className='shrink-0 text-[#1976D2]'/>} label='Gmail' sub={email} missing='No email address on file' href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`}/>
   <Option icon={<Smartphone size={18} className='shrink-0 text-violet-600'/>} label='SMS' sub={phone} missing='No phone number on file' href={`sms:${phone}?body=${encodeURIComponent(text)}`}/>
  </div>
  {url.includes('//localhost')&&<p className='mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800'>This link only opens on this computer. Clients can open it once the app is on a public web address.</p>}
 </div></div>;
}
function WalletModal({payments,onClose}:{payments:Row[];onClose:()=>void}){
 const today=todayStr();const month=monthStart(today);
 const ok=payments.filter(r=>r.status==='verified');
 const sum=(f:(r:Row)=>boolean)=>{const m=new Map<string,number>();for(const r of ok)if(f(r))m.set(METHOD(r.payload.method),(m.get(METHOD(r.payload.method))||0)+num(r.payload.amount));return [...m.entries()].sort((a,b)=>b[1]-a[1]);};
 const t=sum(r=>dateOnly(r.payload.paidAt)===today);const mo=sum(r=>dateOnly(r.payload.paidAt)>=month);
 const tot=(l:[string,number][])=>l.reduce((a,[,v])=>a+v,0);
 const pend=payments.filter(r=>r.status==='pending');
 const Block=({title,l}:{title:string;l:[string,number][]})=><div className='rounded-xl border border-slate-200 p-4'><div className='flex items-baseline justify-between'><p className='text-[13px] font-semibold uppercase tracking-wide text-slate-500'>{title}</p><b className='text-[20px] tabular-nums text-slate-900'>{money(tot(l))}</b></div>
  {l.length?<ul className='mt-2 space-y-1.5 text-[14px]'>{l.map(([m,v])=><li key={m} className='flex justify-between'><span className='capitalize text-slate-600'>{m}</span><span className='tabular-nums text-slate-900'>{money(v)}</span></li>)}</ul>:<p className='mt-2 text-[13px] text-slate-500'>Nothing collected yet.</p>}</div>;
 return <div className='fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4' onClick={onClose}><div role='dialog' aria-modal='true' aria-label='Wallet' onClick={e=>e.stopPropagation()} className='w-full max-w-[440px] rounded-2xl bg-white p-5 shadow-2xl'>
  <div className='flex items-center justify-between'><h3 className='inline-flex items-center gap-2 text-[19px] font-semibold text-slate-900'><WalletIcon size={19}/>Wallet</h3><button type='button' aria-label='Close' onClick={onClose} className='rounded-lg p-1 text-slate-500 hover:bg-slate-100'><XIcon size={18}/></button></div>
  <p className='mt-1 text-[13.5px] text-slate-500'>Verified payments the clinic has taken, by payment type.</p>
  <div className='mt-4 space-y-3'><Block title='Today' l={t}/><Block title='This month' l={mo}/></div>
  {pend.length>0&&<p className='mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-800'>{pend.length} payment{pend.length===1?'':'s'} ({money(pend.reduce((a,r)=>a+num(r.payload.amount),0))}) still waiting to be verified.</p>}
 </div></div>;
}
