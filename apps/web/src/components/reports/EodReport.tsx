'use client';
// End of Day report (Pabau-style): pick a day, see sales, payments by method, client account,
// packages and the cash drawer. Figures come from the clinic database for that day.
import React,{useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {Ban,Banknote,CalendarDays,ChevronDown,ChevronLeft,ChevronRight,ChevronRight as Crumb,Download,HelpCircle,Info,MapPin,Printer,RotateCcw,ShoppingCart,Wallet,X} from 'lucide-react';
import {api} from '@/lib/api';
import {downloadCsv} from '@/lib/format';
import {useSearchParams} from 'next/navigation';
import {useOrg} from '@/lib/org';
import DayPicker from '../DayPicker';

type Line={label:string;value:number;type?:'money'|'count';total?:boolean;hint?:string};
type Section={key:string;letter:string;title:string;color:string;lines:Line[];note?:string};
type Register={id:string;status:string;register:string;openedBy:string;openedAt:string;closedAt:string;openingFloat:number;cashIn:number;cashOut:number;expected:number;counted:number;variance:number};
type Correction={kind:string;ref:string;amount:number;by:string;at:string;detail:string};
type Data={date:string;branch:string;branches:string[];generatedAt:string;summary:{totalSales:number;totalPayments:number;paymentsReceived:number;refunds:number;owed:number;noShows:{count:number;value:number}};sections:Section[];registers:Register[]|null;corrections:Correction[]};
const ymd=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const shift=(s:string,k:number)=>{const d=new Date(s+'T00:00');d.setDate(d.getDate()+k);return ymd(d);};
// taka with two decimals, like ৳13,666.67
const tk=(v:number)=>`${v<0?'-':''}৳${Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const val=(l:Line)=>l.type==='count'?String(l.value):tk(l.value);
const at=(s:string)=>{const d=new Date(s);return isNaN(+d)?(s||'—'):d.toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});};

export default function EodReport(){
 const org=useOrg();const today=ymd(new Date());const sp=useSearchParams();
 const [date,setDate]=useState(()=>{const q=sp.get('date');return q&&/^\d{4}-\d{2}-\d{2}$/.test(q)?q:today;});
 const [d,setD]=useState<Data|null>(null);const [err,setErr]=useState('');const [busy,setBusy]=useState(false);
 const [panel,setPanel]=useState<''|'audit'|'help'>('');const [cal,setCal]=useState(false);
 const [branch,setBranch]=useState(()=>sp.get('branch')||'');
 // pressing ‹ › quickly sends several requests: only the answer for the day now chosen is shown
 const seq=useRef(0);
 const load=useCallback(async()=>{const n=++seq.current;setBusy(true);setErr('');
  try{const x=await api<Data>(`/system/eod?date=${date}${branch?`&branch=${encodeURIComponent(branch)}`:''}`);if(n===seq.current)setD(x);}
  catch(e:any){if(n===seq.current){setErr(e.message);setD(null);}}finally{if(n===seq.current)setBusy(false);}},[date,branch]);
 useEffect(()=>{load();window.history.replaceState(null,'',`${window.location.pathname}?date=${date}${branch?`&branch=${encodeURIComponent(branch)}`:''}`);},[load,date,branch]);
 useEffect(()=>{if(!panel)return;const k=(e:KeyboardEvent)=>{if(e.key==='Escape')setPanel('');};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[panel]);
 const nice=new Date(date+'T00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
 const short=(s:string)=>new Date(s+'T00:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});
 const stale=busy&&!!d&&d.date!==date;// the figures on show are still the last day's while the new day loads
 const csv=()=>{if(!d)return;downloadCsv(`end-of-day-${d.date}${d.branch?`-${d.branch.replace(/\W+/g,'-').toLowerCase()}`:''}.csv`,[{key:'section',label:'Section'},{key:'item',label:'Item'},{key:'value',label:'Value'}],d.sections.flatMap(s=>s.lines.map(l=>({section:`${s.letter} ${s.title}`,item:l.label,value:l.value}))));};
 const tiles:[React.ReactNode,number,string,string][]=d?[[<ShoppingCart key='a' size={17}/>,d.summary.totalSales,'Invoices amount (accrual)','bg-[#EEF3F8] text-[#3D5A80]'],[<Banknote key='b' size={17}/>,d.summary.paymentsReceived,'Payments received (cash basis)','bg-[#EEF3F8] text-[#3D5A80]'],[<RotateCcw key='c' size={17}/>,d.summary.refunds,'Refunds','bg-red-50 text-red-600'],[<Ban key='d' size={17}/>,d.summary.noShows.value,`No shows${d.summary.noShows.count?` (${d.summary.noShows.count})`:''}`,'bg-[#EEF3F8] text-[#3D5A80]']]:[];
 const btn='inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[14.5px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50';

 return <div className='mx-auto max-w-[1220px]'>
  <div className='no-print mb-5 flex flex-wrap items-end gap-3'>
   <div><nav aria-label='Breadcrumb' className='flex items-center gap-1.5 text-[14px] text-slate-600'><Link href='/analytics' className='hover:text-[#1976D2]'>Reports</Link><Crumb size={14}/><Link href='/analytics' className='hover:text-[#1976D2]'>Business</Link></nav><h2 className='mt-1 text-[30px] font-semibold text-slate-900'>End of Day</h2></div>
   <div className='ml-auto flex flex-wrap items-center gap-2'>
    <button type='button' aria-label='About this report' onClick={()=>setPanel('help')} className='grid h-10 w-10 place-items-center rounded-full text-slate-500 hover:bg-white'><HelpCircle size={20}/></button>
    <button type='button' disabled={!d} onClick={()=>window.print()} className={btn}>Print <Printer size={16} className='text-slate-500'/></button>
    <button type='button' disabled={!d} onClick={csv} aria-label='Export CSV' title='Export CSV' className='grid h-11 w-11 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50'><Download size={16}/></button>
    <button type='button' onClick={load} disabled={busy} className='h-11 rounded-xl bg-[#1976D2] px-6 text-[15px] font-semibold text-white hover:brightness-110 disabled:opacity-70'>{busy?'Running…':'Run'}</button></div>
  </div>
  <div className='no-print mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4'>
   <button type='button' disabled={!d} onClick={()=>setPanel('audit')} className='inline-flex h-11 items-center gap-2 rounded-full border border-slate-200 bg-white px-5 text-[14.5px] font-medium text-slate-800 hover:bg-slate-50'>Audit Corrections{d&&d.corrections.length>0&&<span className='rounded-full bg-amber-100 px-2 text-[12px] font-semibold text-amber-800'>{d.corrections.length}</span>}</button>
   <div className='ml-auto flex min-w-0 max-w-full flex-wrap items-center gap-2'>
    <label className='relative inline-flex h-11 min-w-0 max-w-full items-center rounded-xl border border-slate-200 bg-white pl-4 pr-9 text-[14.5px] text-slate-700 focus-within:border-[#1976D2]'><MapPin size={16} className='mr-2 shrink-0'/><span className='shrink-0'>Location:</span><select data-native aria-label='Location' value={branch} onChange={e=>setBranch(e.target.value)} className='ml-1.5 min-w-0 max-w-[260px] cursor-pointer appearance-none truncate bg-transparent font-semibold text-slate-900 outline-none'><option value=''>{org.org_name||'Clinic'} — all locations</option>{(d?.branches||[]).map(b=><option key={b} value={b}>{b}</option>)}</select><ChevronDown size={15} className='pointer-events-none absolute right-3 text-slate-400'/></label>
    <div className='flex items-center rounded-xl border border-slate-200 bg-white px-1'>
     <button type='button' aria-label='Previous day' title={`Previous day · ${short(shift(date,-1))}`} onClick={()=>{setCal(false);setDate(x=>shift(x,-1));}} className='grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100'><ChevronLeft size={17}/></button>
     <div className='relative'><button type='button' aria-haspopup='dialog' aria-expanded={cal} aria-label={`Choose day, now ${nice}`} onClick={()=>setCal(v=>!v)} className={`inline-flex h-11 items-center gap-2 rounded-lg px-3 text-[14.5px] font-medium text-slate-800 hover:bg-slate-100 ${cal?'bg-slate-100':''}`}><CalendarDays size={15} className='text-slate-500'/>{date===today?'Today':nice}</button>
      {cal&&<DayPicker value={date} max={today} onPick={x=>{setCal(false);setDate(x);}} onClose={()=>setCal(false)}/>}</div>
     <button type='button' aria-label='Next day' title={date>=today?'This is today':`Next day · ${short(shift(date,1))}`} disabled={date>=today} onClick={()=>{setCal(false);setDate(x=>shift(x,1));}} className='grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30'><ChevronRight size={17}/></button></div>
    {date!==today&&!cal&&<button type='button' onClick={()=>setDate(today)} className='h-11 rounded-xl border border-slate-200 bg-white px-4 text-[14.5px] font-medium text-slate-700 hover:bg-slate-50'>Today</button>}
   </div>
  </div>
  {err&&<p role='alert' className='mb-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-700'>{err}</p>}
  {!d?(!err&&<div className='h-[480px] animate-pulse rounded-2xl bg-white'/>)
  :<div aria-busy={stale} className={`transition-opacity ${stale?'pointer-events-none opacity-50':''}`}>
   <div className='mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>{tiles.map(([ic,v,l,c])=><div key={l} className='rounded-2xl border border-slate-200 bg-white px-5 py-5'>
    <div className='flex items-center gap-3'><span className={`grid h-9 w-9 place-items-center rounded-full ${c}`}>{ic}</span><p className='text-[24px] font-semibold tabular-nums text-slate-900'>{tk(v)}</p></div><p className='mt-2 max-w-[180px] text-[14.5px] text-slate-600'>{l}</p></div>)}</div>
   <section className='rounded-2xl border border-slate-200 bg-white px-6 py-3 print:border-0' aria-label={`End of day report for ${nice}`}>
    <p className='hidden pb-3 text-[18px] font-semibold print:block'>{org.org_name}{d.branch?` (${d.branch})`:''} — End of Day · {nice}</p>
    {d.sections.map((s,si)=><div key={s.key} className='border-b border-slate-100 py-2 last:border-0'>
     <h3 className='flex items-center gap-3 py-2.5'><span className='grid h-7 w-7 place-items-center rounded-md text-[13px] font-bold text-white' style={{background:s.color}}>{s.letter}</span><span className='flex-1 text-[14px] font-semibold uppercase tracking-[.08em] text-slate-800'>{s.title}</span>{si===0&&<span className='text-[14px] font-semibold text-slate-800'>Total</span>}</h3>
     {s.note&&!s.lines.length&&<p className='flex items-center gap-2 py-2 pl-10 text-[13.5px] text-slate-500'><Info size={14}/>{s.note}</p>}
     <dl>{s.lines.map(l=><div key={l.label} className={`flex items-center justify-between gap-4 py-2.5 ${l.total?'mt-1 rounded-lg bg-[#F3F8FE] px-3':'px-0'}`}>
      <dt className={`text-[14.5px] ${l.total?'font-semibold text-[#1976D2]':'text-slate-800'}`}>{l.label}{l.hint&&<span className='ml-2 text-[12.5px] text-slate-400'>{l.hint}</span>}</dt>
      <dd className={`tabular-nums text-[15px] ${l.total?'font-semibold text-[#1976D2]':l.value<0?'font-medium text-red-600':'font-medium text-[#1E4E8C]'}`}>{val(l)}</dd></div>)}</dl>
     {s.note&&s.lines.length>0&&<p className='pb-1 text-[12.5px] text-slate-400'>{s.note}</p>}
    </div>)}
   </section>
   <p className='mt-3 text-right text-[12px] text-slate-500'>Worked out {new Date(d.generatedAt).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})} from the clinic records. Payments count only once verified.</p>
  </div>}

  {panel&&<div className='fixed inset-0 z-[60] flex justify-end bg-slate-900/30' onMouseDown={e=>{if(e.target===e.currentTarget)setPanel('');}}>
   <aside role='dialog' aria-modal='true' aria-labelledby='eod-p' className='flex h-full w-full max-w-[560px] flex-col bg-white shadow-2xl'>
    <div className='flex items-center justify-between border-b border-slate-100 px-6 py-4'><div><h3 id='eod-p' className='text-[18px] font-semibold'>{panel==='audit'?'Audit Corrections':'About End of Day'}</h3><p className='text-[13px] text-slate-500'>{nice}</p></div><button type='button' aria-label='Close' onClick={()=>setPanel('')} className='grid h-9 w-9 place-items-center rounded-full hover:bg-slate-100'><X size={18}/></button></div>
    <div className='flex-1 overflow-y-auto px-6 py-5'>
     {panel==='help'?<div className='space-y-3 text-[14px] text-slate-700'><p><b>Invoices amount (accrual)</b> is what was billed on this day, whether paid or not.</p><p><b>Payments received (cash basis)</b> is the money actually taken this day, by any method, before refunds.</p><p><b>Refunds</b> are payments given back. <b>No shows</b> is the value of booked services the patient did not turn up for.</p><p>Sections A–F break this down: sales, payments by method, gift cards, client account, packages and the cash drawer. <b>Run</b> works the figures out again from the latest records.</p><p>A finished day keeps its figures. A refund or credit note shows on the day it was made, and the outstanding balances are what was left when the chosen day ended.</p><p>A package session is worth the price paid for the package divided by its sessions, before tax. If the bill does not show a price for the package, its sessions are listed apart at the list price.</p></div>
     :!d?.corrections.length?<p className='rounded-xl border border-dashed border-slate-200 py-10 text-center text-[14px] text-slate-500'>No corrections were made on this day.</p>
     :<ul className='divide-y divide-slate-100'>{d.corrections.map((c,i)=><li key={i} className='flex items-start gap-3 py-3'>
       <span className={`mt-0.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${c.kind==='Payment removed'||c.kind==='Refund'?'bg-red-50 text-red-700':c.kind==='Credit note'?'bg-purple-50 text-purple-700':'bg-amber-50 text-amber-800'}`}>{c.kind}</span>
       <div className='min-w-0 flex-1'><p className='text-[14px] font-medium text-slate-900'>{c.ref||'—'}</p>{c.detail&&<p className='text-[13px] text-slate-600'>{c.detail}</p>}<p className='text-[12px] text-slate-500'>{at(c.at)}{c.by?` · ${String(c.by).split('@')[0]}`:''}</p></div>
       <span className={`tabular-nums text-[14px] font-medium ${c.amount<0?'text-red-600':'text-slate-900'}`}>{tk(c.amount)}</span></li>)}</ul>}
    </div></aside></div>}
 </div>;
}
