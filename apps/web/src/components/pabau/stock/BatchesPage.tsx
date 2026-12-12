'use client';
// Stock → Batches ("Batch Management"): what is left in every batch, how close it is to expiry and where it is kept.
// Cards, table and list show the batches; Daily shows deliveries and usage logged day by day.
import React,{useMemo,useState} from 'react';
import {AlertCircle,Droplet,Search,Syringe,Package} from 'lucide-react';
import {fmtDate} from '@/lib/format';
import {useMeta,Row} from '@/lib/meta';
import {downloadCsv} from '@/lib/format';
import {useRows,Loading,Empty,RecordModal,addDays,todayStr} from '../kit';

const MAIN='Revere Main Branch';
const daysTo=(d:string)=>d?Math.round((Date.parse(d+'T00:00:00')-Date.parse(todayStr()+'T00:00:00'))/864e5):9999;
type B={row:Row;name:string;batch:string;left:number;start:number;expiry:string;opened:string;location:string;health:'ok'|'low'|'critical';label:string;closed:boolean};

export default function BatchesPage(){
 const meta=useMeta();
 const {rows,loading,err,reload}=useRows('batches',{limit:2000,sort:'created_at',dir:'DESC'});
 const {rows:moves}=useRows('stockmovements',{limit:3000,sort:'created_at',dir:'DESC'});
 const [q,setQ]=useState('');const [lvl,setLvl]=useState<'all'|'ok'|'low'|'critical'>('all');const [exp,setExp]=useState('any');const [loc,setLoc]=useState('');const [st,setSt]=useState('');
 const [view,setView]=useState<'cards'|'table'|'list'|'daily'>('table');const [tab,setTab]=useState<'open'|'closed'>('open');const [add,setAdd]=useState(false);
 const all:B[]=useMemo(()=>rows.filter(r=>r.status!=='archived').map(r=>{
  const left=Number(r.payload.quantity)||0;const start=Math.max(left,Number(r.payload.initialQuantity)||left||1);const d=daysTo(String(r.payload.expiryDate||''));
  const closed=['expired','depleted','blocked'].includes(r.status)||left<=0;
  const pct=left/start;const health=closed||d<0||d<=30||pct<=.1?'critical':d<=90||pct<=.25?'low':'ok';
  const label=closed?(r.status==='blocked'?'Blocked':d<0||r.status==='expired'?'Expired':'Used up'):d<0?'Expired':d<=90?'Expiring soon':pct<=.25?'Running low':'Good';
  return {row:r,name:String(r.payload.product||''),batch:String(r.payload.batchNo||''),left,start,expiry:String(r.payload.expiryDate||''),opened:String(r.payload.openedDate||r.payload.receivedDate||'').slice(0,10),location:String(r.payload.location||MAIN),health,label,closed};
 }),[rows]);
 const locs=[...new Set(all.map(b=>b.location))].sort();
 const filtered=all.filter(b=>(lvl==='all'||b.health===lvl)&&(!loc||b.location===loc)&&(!st||b.row.status===st)
  &&(exp==='any'||(exp==='expired'?daysTo(b.expiry)<0:daysTo(b.expiry)>=0&&daysTo(b.expiry)<=Number(exp)))
  &&(!q||`${b.name} ${b.batch} ${b.location}`.toLowerCase().includes(q.toLowerCase())));
 const open=filtered.filter(b=>!b.closed);const closed=filtered.filter(b=>b.closed);const list=tab==='open'?open:closed;
 const okCount=all.filter(b=>!b.closed&&b.health==='ok').length;
 const remaining=all.filter(b=>!b.closed).reduce((s,b)=>s+b.left,0);const attention=all.filter(b=>!b.closed&&b.health!=='ok').length;
 const exportCsv=()=>downloadCsv('batches',[{key:'product',label:'Product'},{key:'batchNo',label:'Batch'},{key:'status',label:'Status'},{key:'remaining',label:'Remaining'},{key:'expiry',label:'Expiry'},{key:'location',label:'Location'}],
  filtered.map(b=>({product:b.name,batchNo:b.batch,status:b.label,remaining:`${b.left}/${b.start}`,expiry:b.expiry,location:b.location})));
 const Seg=({k,label,n}:{k:typeof lvl;label:string;n?:number})=><button onClick={()=>setLvl(k)} className={`rounded-full px-4 py-2 text-[14px] ${lvl===k?'bg-slate-900 font-semibold text-white':'text-slate-700 hover:bg-slate-100'}`}>{label}{n!==undefined&&<span className={`ml-1.5 rounded-full px-1.5 text-[11.5px] ${lvl===k?'bg-white/20':'bg-slate-200 text-slate-600'}`}>{n}</span>}</button>;
 return <div className='rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-100 sm:p-8'>
  <div className='flex flex-wrap items-start justify-between gap-4'><div><h2 className='text-[28px] font-semibold text-slate-900'>Batch Management</h2><p className='mt-1 text-[15px] text-slate-600'>Track remaining volumes, doses, and expiries across all storage locations.</p></div>
   <div className='flex flex-wrap gap-2'>{meta.can('batches','create')&&<button onClick={()=>setAdd(true)} className='rounded-full bg-[#1976D2] px-4 py-2 text-[14px] font-semibold text-white hover:bg-[#1565C0]'>Quick setup</button>}
    <button onClick={reload} className='rounded-full border border-slate-200 px-4 py-2 text-[14px] font-semibold text-slate-800 hover:bg-slate-50'>Refresh</button>
    <button onClick={exportCsv} className='rounded-full border border-slate-200 px-4 py-2 text-[14px] font-semibold text-slate-800 hover:bg-slate-50'>Export CSV</button></div></div>
  <div className='relative mt-6 max-w-[700px]'><Search size={16} className='absolute left-4 top-1/2 -translate-y-1/2 text-slate-500'/><input aria-label='Search name, batch, location' value={q} onChange={e=>setQ(e.target.value)} placeholder='Search name, batch, location...' className='h-12 w-full rounded-full border border-slate-200 pl-11 pr-4 text-[15px] outline-none focus:border-[#1976D2]'/></div>
  <div className='mt-4 flex flex-wrap items-center gap-3'>
   <div className='inline-flex rounded-full border border-slate-200 p-1'><Seg k='all' label='All'/><Seg k='ok' label='OK' n={okCount}/><Seg k='low' label='Low'/><Seg k='critical' label='Critical'/></div>
   <select data-native aria-label='Expiry' value={exp} onChange={e=>setExp(e.target.value)} className='h-12 rounded-xl border border-slate-200 bg-white px-4 text-[15px]'><option value='any'>Any expiry</option><option value='30'>Expiring soon</option><option value='60'>Expiring in 60 days</option><option value='90'>Expiring in 90 days</option><option value='expired'>Expired</option></select>
   <select data-native aria-label='Location' value={loc} onChange={e=>setLoc(e.target.value)} className='h-12 rounded-xl border border-slate-200 bg-white px-4 text-[15px]'><option value=''>All locations</option>{locs.map(l=><option key={l}>{l}</option>)}</select>
   {/* a blocked, expired or used-up batch is listed under Closed, an available one under Open: picking a status opens that tab */}<select data-native aria-label='Status' value={st} onChange={e=>{const v=e.target.value;setSt(v);if(v)setTab(v==='available'?'open':'closed');}} className='h-12 rounded-xl border border-slate-200 bg-white px-4 text-[15px]'><option value=''>Status</option>{['available','blocked','expired','depleted'].map(s=><option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>)}</select>
   <div className='inline-flex rounded-xl bg-slate-100 p-1'>{(['cards','table','list','daily'] as const).map(v=><button key={v} aria-pressed={view===v} onClick={()=>setView(v)} className={`rounded-lg px-4 py-2 text-[14.5px] capitalize ${view===v?'bg-white font-semibold text-slate-900 shadow-sm':'text-slate-600'}`}>{v}</button>)}</div>
  </div>
  {view==='daily'?<Daily moves={moves}/>:<>
  <div className='mt-5 grid gap-4 md:grid-cols-3'>
   <Kpi icon={<Droplet size={18}/>} tint='bg-sky-50 text-sky-600' label='Total remaining' value={remaining.toLocaleString()} unit='units'/>
   <Kpi icon={<AlertCircle size={18}/>} tint='bg-amber-50 text-amber-600' label='Requiring attention' value={String(attention)}/>
   <Kpi icon={<Syringe size={18}/>} tint='bg-teal-50 text-teal-600' label='Approx. doses remaining' value={remaining.toLocaleString()}/>
  </div>
  <div className='mt-6 flex items-end justify-between border-b border-slate-200'><div className='flex gap-6'>
   {([['open','Open batches',open.length],['closed','Closed batches',closed.length]] as const).map(([k,l,n])=><button key={k} onClick={()=>setTab(k)} className={`-mb-px flex items-center gap-2 border-b-2 pb-3 text-[16px] ${tab===k?'border-slate-900 font-semibold text-slate-900':'border-transparent text-slate-600'}`}>{l}<span className={`rounded-full px-2 text-[12px] ${tab===k?'bg-slate-900 text-white':'bg-slate-100 text-slate-600'}`}>{n}</span></button>)}</div>
   <span className='pb-3 text-[14px] text-slate-500'>Showing {list.length} batches</span></div>
  {loading?<Loading/>:err?<p className='mt-4 text-red-600'>{err}</p>:!list.length?<Empty title='No batches match your filters' sub='Try clearing the search or switching to "All". Batches are created when receiving a purchase order.'/>:
   view==='cards'?<div className='mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>{list.map(b=><div key={b.row.id} className='rounded-2xl border border-slate-200 p-4'><div className='flex items-start justify-between'><div><p className='font-semibold'>{b.name}</p><p className='text-[12.5px] text-slate-500'>Batch {b.batch}</p></div><Status b={b}/></div><Bar b={b}/><p className='mt-3 flex justify-between text-[12.5px] text-slate-500'><span>Expires {fmtDate(b.expiry)}</span><span>{b.location}</span></p></div>)}</div>:
   view==='list'?<ul className='mt-4 divide-y divide-slate-100'>{list.map(b=><li key={b.row.id} className='flex flex-wrap items-center justify-between gap-3 py-3'><span className='flex items-center gap-3'><Package size={16} className='text-slate-400'/><span><b className='font-medium'>{b.name}</b> <span className='text-slate-500'>· {b.batch}</span></span></span><span className='flex items-center gap-4 text-[13px] text-slate-600'><span>{b.left}/{b.start} left</span><span>Exp {fmtDate(b.expiry)}</span><Status b={b}/></span></li>)}</ul>:
   <div className='mt-4 overflow-x-auto rounded-2xl border border-slate-200'><table className='w-full min-w-[900px] text-left text-[14.5px]'><thead className='bg-slate-50 text-[12.5px] font-semibold uppercase tracking-wide text-slate-600'><tr>{['Product / Batch','Status','Remaining','Doses left','Expiry','Opened','Location'].map(h=><th key={h} className='px-6 py-4'>{h}</th>)}</tr></thead>
    <tbody className='divide-y divide-slate-100'>{list.map(b=><tr key={b.row.id}><td className='px-6 py-4'><p className='text-slate-900'>{b.name}</p><p className='text-[13px] text-slate-500'>· {b.batch}</p></td><td className='px-6 py-4'><Status b={b}/></td><td className='px-6 py-4'><Bar b={b} inline/></td><td className='px-6 py-4'>{b.left}</td>
     <td className='px-6 py-4'><p>{fmtDate(b.expiry)}</p>{daysTo(b.expiry)<0&&<p className='text-[12px] font-semibold text-red-600'>Expired</p>}</td><td className='px-6 py-4'>{b.opened?fmtDate(b.opened):'—'}</td><td className='px-6 py-4'>{b.location||'—'}</td></tr>)}</tbody></table></div>}
  </>}
  {add&&<RecordModal resource='batches' title='Quick setup: add a batch' preset={{receivedDate:todayStr(),expiryDate:addDays(todayStr(),365)}} onClose={()=>setAdd(false)} onSaved={()=>{setAdd(false);reload();}}/>}
 </div>;
}

function Kpi({icon,tint,label,value,unit}:{icon:React.ReactNode;tint:string;label:string;value:string;unit?:string}){
 return <div className='flex items-start gap-4 rounded-2xl border border-slate-200 p-5'><span className={`grid h-12 w-12 place-items-center rounded-xl ${tint}`}>{icon}</span><div><p className='text-[12.5px] font-semibold uppercase tracking-wide text-slate-600'>{label}</p><p className='mt-1 text-[28px] font-semibold text-slate-900'>{value}{unit&&<span className='ml-1 text-[18px] font-medium'>{unit}</span>}</p></div></div>;
}
function Status({b}:{b:B}){
 const c=b.health==='ok'?'bg-emerald-50 text-emerald-700':b.health==='low'?'bg-sky-50 text-sky-700':'bg-red-50 text-red-600';
 return <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-medium ${c}`}><span className='h-1.5 w-1.5 rounded-full bg-current'/>{b.label}</span>;
}
function Bar({b,inline}:{b:B;inline?:boolean}){
 const pct=Math.max(0,Math.min(100,Math.round(b.left/b.start*100)));
 return <div className={inline?'flex items-center gap-3':'mt-4'}><div className={`h-2 overflow-hidden rounded-full bg-slate-100 ${inline?'w-32':'w-full'}`}><div className='h-full rounded-full bg-violet-600' style={{width:`${pct}%`}}/></div><span className='whitespace-nowrap text-[14px]'>{b.left} / {b.start}</span></div>;
}
function Daily({moves}:{moves:Row[]}){
 const [span,setSpan]=useState(30);const [order,setOrder]=useState<'old'|'new'>('new');const [quiet,setQuiet]=useState(false);
 const from=addDays(todayStr(),-span);
 const inRange=moves.filter(m=>String(m.payload.movedAt||m.created_at).slice(0,10)>=from);
 const kind=(t:string)=>t==='receipt'?'add':['sale','dispense'].includes(t)?'use':['damage','expiry'].includes(t)?'waste':'';
 const sum=(k:string)=>inRange.filter(m=>kind(String(m.payload.movementType))===k).reduce((s,m)=>s+Math.abs(Number(m.payload.quantity)||0),0);
 const days=new Map<string,Row[]>();inRange.filter(m=>kind(String(m.payload.movementType))).forEach(m=>{const d=String(m.payload.movedAt||m.created_at).slice(0,10);days.set(d,[...(days.get(d)||[]),m]);});
 let keys=[...days.keys()].sort();if(order==='new')keys.reverse();
 return <div className='mt-5'>
  <div className='flex flex-wrap items-center gap-3'><select data-native aria-label='Period' value={span} onChange={e=>setSpan(Number(e.target.value))} className='h-10 rounded-xl border border-slate-200 px-3 text-[14px]'><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select>
   <label className='ml-auto inline-flex items-center gap-2 text-[13.5px] text-slate-600'><input type='checkbox' checked={quiet} onChange={e=>setQuiet(e.target.checked)}/>Show days with no activity</label>
   <div className='inline-flex rounded-lg bg-slate-100 p-1 text-[13px]'>{(['old','new'] as const).map(o=><button key={o} onClick={()=>setOrder(o)} className={`rounded-md px-3 py-1 ${order===o?'bg-white font-semibold shadow-sm':''}`}>{o==='old'?'Oldest first':'Newest first'}</button>)}</div></div>
  <div className='mt-4 grid gap-3 sm:grid-cols-5'>{[['Deliveries',inRange.filter(m=>m.payload.movementType==='receipt').length],['Added',`+${sum('add')}`],['Used',sum('use')],['Wasted',sum('waste')],['Products with activity',new Set(inRange.filter(m=>kind(String(m.payload.movementType))).map(m=>m.payload.product)).size]].map(([l,v])=><div key={String(l)} className='rounded-xl border border-slate-200 p-4'><p className='text-[11.5px] font-semibold uppercase tracking-wide text-slate-500'>{l}</p><p className='mt-1 text-[22px] font-semibold'>{v}</p></div>)}</div>
  {!keys.length&&!quiet?<div className='py-14 text-center'><p className='text-[18px] font-semibold'>Nothing logged in this period</p><p className='mt-1 text-[14px] text-slate-500'>Deliveries and logged usage show here day by day.</p></div>:
   <ul className='mt-5 divide-y divide-slate-100 rounded-2xl border border-slate-200'>{(quiet?Array.from({length:span+1},(_,i)=>addDays(from,i)).sort((a,b)=>order==='new'?b.localeCompare(a):a.localeCompare(b)):keys).map(d=>{const list=days.get(d)||[];return <li key={d} className='px-5 py-3'><p className='text-[13px] font-semibold text-slate-700'>{fmtDate(d)}</p>
    {list.length?<ul className='mt-1 space-y-0.5 text-[13px] text-slate-600'>{list.map(m=><li key={m.id}>{Number(m.payload.quantity)>0?'+':''}{m.payload.quantity} × {m.payload.product} <span className='text-slate-400'>({String(m.payload.movementType).replace(/_/g,' ')})</span></li>)}</ul>:<p className='text-[12.5px] text-slate-400'>No activity</p>}</li>;})}</ul>}
  <p className='mt-3 text-[12px] text-slate-400'>Quantities are in units. Balance is the stock left after each entry.</p>
 </div>;
}
