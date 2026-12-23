'use client';
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {CalendarDays,MoreVertical,ChevronLeft,ChevronRight,ChevronsLeft,ChevronsRight,Crosshair,Eye,EyeOff,Printer,Upload,GitMerge,Save,Download,Image as ImageIcon} from 'lucide-react';
import {api} from '@/lib/api';
import {useMeta,Resource,Row,Sub} from '@/lib/meta';
import {money,pretty,tone,titleCase,downloadCsv,fmtDate} from '@/lib/format';
import {parseCsv} from '@/lib/csv';
import {parseXlsx,downloadXlsx} from '@/lib/xlsx';
import {useToast} from '../ui';
import {useAuth} from '../AuthProvider';
import {DayGrid,HoverCard} from './DayGrid';
import {rectOf} from '@/lib/zoom';

export const Status=({s}:{s:string})=><span className={`status ${tone(s)}`}>{pretty(s)}</span>;
const titleOf=(res:Resource,r:Row)=>String(r.payload[res.titleField]??r.id.slice(0,8));

export function KanbanView({res,rows,onOpen,onMove,renderMenu}:{res:Resource;rows:Row[];onOpen:(r:Row)=>void;onMove:(r:Row,to:string)=>void;renderMenu:(r:Row)=>React.ReactNode}){
 const [over,setOver]=useState('');
 return <div className='flex gap-3 overflow-x-auto pb-3'>{res.statuses.filter(s=>s!=='archived').map(st=>{const list=rows.filter(r=>r.status===st);
  return <div key={st} onDragOver={e=>{e.preventDefault();setOver(st)}} onDragLeave={()=>setOver('')} onDrop={e=>{e.preventDefault();setOver('');const id=e.dataTransfer.getData('text/plain');const r=rows.find(x=>x.id===id);if(r&&r.status!==st)onMove(r,st)}}
   className={`min-w-[250px] w-[250px] rounded-2xl p-3 border ${over===st?'border-gold bg-cream/60':'border-slate-100 bg-slate-50/70'}`}>
   <div className='flex justify-between items-center mb-3'><span className='text-xs font-semibold uppercase tracking-wide text-ink'>{pretty(st)}</span><span className='text-[11px] bg-white rounded-full px-2 py-0.5 border border-slate-100'>{list.length}</span></div>
   <div className='space-y-2 min-h-[60px]'>{list.map(r=><div key={r.id} draggable onDragStart={e=>e.dataTransfer.setData('text/plain',r.id)} className='bg-white rounded-xl border border-slate-100 p-3 shadow-sm cursor-grab active:cursor-grabbing'>
    <button className='text-left w-full' onClick={()=>onOpen(r)}><p className='text-sm font-semibold truncate'>{titleOf(res,r)}</p><p className='text-[11px] text-muted truncate'>{[r.payload.phone,r.payload.source].filter(Boolean).join(' · ')}</p>
    <div className='flex gap-1.5 mt-2 flex-wrap'>{r.payload.priority&&<span className={`status ${r.payload.priority==='high'?'bad':r.payload.priority==='medium'?'warn':'neutral'}`}>{r.payload.priority}</span>}{r.payload.owner&&<span className='status neutral'>{r.payload.owner}</span>}</div></button>
    <div className='flex justify-end mt-1'>{renderMenu(r)}</div></div>)}</div></div>;})}</div>;
}

const iso=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const addDays=(d:Date,n:number)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x;};
export function CalendarView({res,rows:allRows,dateField,onRange,onOpen,onSlot,filters,columns,summary,extra}:{res:Resource;rows:Row[];dateField:string;onRange:(from:string,to:string)=>void;onOpen:(r:Row)=>void;onSlot:(dt:string,doctor?:string)=>void;filters?:React.ReactNode;columns?:string[];summary?:React.ReactNode;extra?:React.ReactNode}){
 const [showOff,setShowOff]=useState(false);const [showSum,setShowSum]=useState(false);const [kebab,setKebab]=useState(false);
 const rows=useMemo(()=>res.key==='appointments'&&!showOff?allRows.filter(r=>!['cancelled','no_show'].includes(r.status)):allRows,[allRows,showOff,res.key]);
 const [mode,setMode]=useState<'day'|'week'|'month'>(res.key==='appointments'?'day':'month');const [cursor,setCursor]=useState(()=>new Date());
 const range=useMemo(()=>{
  if(mode==='day')return [iso(cursor),iso(cursor)];
  // appointments: the week starts on the chosen day (today by default) so past days don't come first
  if(mode==='week'){const s=res.key==='appointments'?cursor:addDays(cursor,-cursor.getDay());return [iso(s),iso(addDays(s,6))];}
  // appointments: the month is the next 30 days from the chosen day, so it shows what is coming (incl. next month's first days)
  if(res.key==='appointments'){const first=new Date(cursor.getFullYear(),cursor.getMonth(),1);const s=addDays(first,-((first.getDay()+6)%7));return [iso(s),iso(addDays(s,41))];}
  const first=new Date(cursor.getFullYear(),cursor.getMonth(),1);const s=addDays(first,-first.getDay());return [iso(s),iso(addDays(s,41))];
 },[mode,cursor,res.key]);
 useEffect(()=>{onRange(range[0],range[1])},[range,onRange]);
 const rolling=false;
 const days=useMemo(()=>{const out:Date[]=[];let d=new Date(range[0]+'T00:00');const end=new Date(range[1]+'T00:00');while(d<=end){out.push(d);d=addDays(d,1);}return out;},[range]);
 const by=(day:string)=>rows.filter(r=>String(r.payload[dateField]||'').slice(0,10)===day).sort((a,b)=>String(a.payload[dateField]).localeCompare(String(b.payload[dateField])));
 const step=(n:number)=>setCursor(c=>mode==='month'?(rolling?addDays(c,n*30):new Date(c.getFullYear(),c.getMonth()+n,1)):addDays(c,n*(mode==='week'?7:1)));
 const label=mode==='month'&&!rolling?cursor.toLocaleDateString('en-GB',{month:'long',year:'numeric'}):mode!=='day'?`${fmtDate(range[0])} – ${fmtDate(range[1])}`:fmtDate(iso(cursor));
 const time=(r:Row)=>String(r.payload[dateField]||'').slice(11,16);
 const chip=(r:Row)=><button key={r.id} onClick={e=>{e.stopPropagation();onOpen(r)}} title={`${titleOf(res,r)} — ${pretty(r.status)}`} className={`w-full text-left truncate text-[11px] rounded-md px-1.5 py-0.5 mb-0.5 border ${tone(r.status)==='good'?'bg-green-50 border-green-100 text-green-800':tone(r.status)==='bad'?'bg-red-50 border-red-100 text-red-700':tone(r.status)==='warn'?'bg-amber-50 border-amber-100 text-amber-800':'bg-slate-50 border-slate-100'}`}>{time(r)&&<b>{time(r)} </b>}{titleOf(res,r)}</button>;
 const pab=res.key==='appointments';const longDay=cursor.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'});
 return <div className={pab?'':'panel'}>
  {pab&&<><div className='no-print mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-white px-1 py-1'>
   <div className='flex items-center gap-3'>
    <button type='button' role='switch' aria-checked={showOff} onClick={()=>setShowOff(v=>!v)} title={showOff?'Hide cancelled and no-show':'Show cancelled and no-show'} className='inline-flex items-center gap-2 text-[12.5px] text-slate-600'><span className={`relative h-6 w-11 rounded-full transition ${showOff?'bg-[#1E9BD7]':'bg-slate-300'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${showOff?'left-[22px]':'left-0.5'}`}/></span><span className='hidden sm:inline'>Cancelled</span></button>
    <button type='button' aria-pressed={showSum} onClick={()=>setShowSum(v=>!v)} title={showSum?"Hide today's report":"Show today's report"} className='grid h-8 w-8 place-items-center rounded-full text-[#1E9BD7] hover:bg-[#E8F5FC]'>{showSum?<EyeOff size={17}/>:<Eye size={17}/>}</button>
    {filters}</div>
   <div className='flex max-w-full items-center rounded-xl border border-slate-200 bg-white px-1 py-1 shadow-sm'>
    <button className='hidden h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 sm:grid' aria-label='Back one week' onClick={()=>setCursor(c=>addDays(c,-7))}><ChevronsLeft size={16}/></button>
    <button className='grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100' aria-label={mode==='day'?'Previous day':'Previous'} onClick={()=>step(-1)}><ChevronLeft size={16}/></button>
    {/* one fixed width for the date label, so Day ("Thu, 10 Dec 2026"), Week ("10 Dec 2026 – 16 Dec 2026") and Month ("December 2026") leave the rest of the toolbar, and its wrapping, exactly as it is */}
    <label className='relative flex min-w-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-2 py-1 text-[15px] font-semibold text-slate-800 hover:bg-slate-50 sm:min-w-[17.5rem] sm:px-4 sm:text-[17px]'>{mode==='day'?longDay:label}<CalendarDays size={15} className='text-[#1976D2]'/><input type='date' aria-label='Go to date' value={iso(cursor)} onChange={e=>{if(e.target.value)setCursor(new Date(e.target.value+'T00:00'));}} className='absolute inset-0 cursor-pointer opacity-0'/></label>
    <button className='grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100' aria-label={mode==='day'?'Next day':'Next'} onClick={()=>step(1)}><ChevronRight size={16}/></button>
    <button className='hidden h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 sm:grid' aria-label='Forward one week' onClick={()=>setCursor(c=>addDays(c,7))}><ChevronsRight size={16}/></button></div>
   <div className='flex flex-wrap items-center justify-end gap-2'>
    <div className='relative'><button type='button' aria-haspopup='menu' aria-expanded={kebab} aria-label='More calendar options' onClick={()=>setKebab(v=>!v)} className='grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100'><MoreVertical size={17}/></button>
     {kebab&&<><div className='fixed inset-0 z-30' onClick={()=>setKebab(false)}/><div role='menu' className='absolute right-0 z-40 mt-1 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl'>
      <button type='button' role='menuitem' onClick={()=>{setKebab(false);setCursor(new Date());}} className='flex w-full items-center gap-2.5 px-4 py-2 text-left text-[14px] text-slate-700 hover:bg-slate-50'><Crosshair size={15}/> Go to today</button>
      <button type='button' role='menuitem' onClick={()=>{setKebab(false);window.print();}} className='flex w-full items-center gap-2.5 px-4 py-2 text-left text-[14px] text-slate-700 hover:bg-slate-50'><Printer size={15}/> Print</button></div></>}</div>
    <div className='inline-flex rounded-lg bg-slate-100 p-0.5' role='group' aria-label='Calendar view'>{(['day','week','month'] as const).map(m=><button key={m} type='button' aria-pressed={mode===m} onClick={()=>setMode(m)} className={`rounded-md px-3.5 py-1.5 text-[14px] font-medium capitalize transition ${mode===m?'bg-[#1976D2] text-white shadow-sm':'text-slate-600 hover:text-slate-900'}`}>{m}</button>)}</div>
    {extra}</div>
  </div>{showSum&&summary}</>}
  {!pab&&<div className='flex flex-wrap items-center gap-2 justify-between mb-4 no-print'>
   <div className='flex items-center gap-2'><button className='btn-outline' onClick={()=>setCursor(new Date())}>Today</button><button className='icon-btn' aria-label='Previous' onClick={()=>step(-1)}><ChevronLeft size={16}/></button><button className='icon-btn' aria-label='Next' onClick={()=>step(1)}><ChevronRight size={16}/></button><b className='text-sm ml-1'>{label}</b></div>
   <div className='flex flex-wrap items-center gap-2'>{filters}<div className='inline-flex rounded-xl border border-slate-200 overflow-hidden'>{(['day','week','month'] as const).map(m=><button key={m} onClick={()=>setMode(m)} className={`px-3 py-1.5 text-xs capitalize ${mode===m?'bg-teal text-white':'bg-white text-muted'}`}>{m}</button>)}</div><button className='btn-outline' onClick={()=>window.print()}><Printer size={14}/> Print</button></div>
  </div>}
  {mode==='month'&&res.key!=='appointments'?<div className='grid grid-cols-7 text-[10px] uppercase tracking-wider text-muted mb-1'>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=><div key={d} className='px-2 py-1'>{d}</div>)}</div>:null}
  {mode==='day'&&res.key==='appointments'?<DayGrid res={res} rows={rows} dateField={dateField} day={range[0]} columns={columns||[]} onOpen={onOpen} onSlot={onSlot}/>
  // Week / Month for appointments: the same doctor-column time grid as Day, one per date (month = that month's own dates)
  :mode==='month'&&res.key==='appointments'?<ApptMonth days={days} month={cursor.getMonth()} by={by} dateField={dateField} onOpen={onOpen} onSlot={onSlot}/>
  :res.key==='appointments'?<div className='space-y-5'>{days.map(d=>{const key=iso(d);const n=by(key).length;const today=key===iso(new Date());
    return <section key={key}>
     <div className='flex items-baseline gap-2 mb-2'><h4 className={`text-sm font-semibold ${today?'text-gold':''}`}>{d.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}{today?' · Today':''}</h4><span className='text-[12px] text-muted'>{n} appointment{n===1?'':'s'}</span></div>
     {n?<DayGrid res={res} rows={rows} dateField={dateField} day={key} columns={columns||[]} onOpen={onOpen} onSlot={onSlot}/>
      :<button type='button' onClick={()=>onSlot(`${key}T10:00`)} className='w-full rounded-xl border border-dashed border-slate-200 px-4 py-3 text-left text-[12.5px] text-muted hover:bg-cream/30'>No appointments. Click to add one.</button>}
    </section>;})}</div>
  :<div className={mode==='month'?'grid grid-cols-7 gap-px bg-slate-100 border border-slate-100 rounded-xl overflow-hidden':mode==='week'?'grid grid-cols-1 md:grid-cols-7 gap-2':'grid gap-2'}>
   {days.map(d=>{const key=iso(d);const list=by(key);const out=mode==='month'&&d.getMonth()!==cursor.getMonth();
    return <div key={key} onClick={()=>onSlot(`${key}T10:00`)} className={`${mode==='month'?'bg-white min-h-[96px] p-1.5':'rounded-xl border border-slate-100 p-3 min-h-[120px]'} ${out?'opacity-45':''} cursor-pointer hover:bg-cream/30`}>
     <div className={`text-[11px] mb-1 ${key===iso(new Date())?'font-bold text-gold':'text-muted'}`}>{mode==='month'?d.getDate():d.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})}</div>
     {list.slice(0,mode==='month'?3:50).map(chip)}{mode==='month'&&list.length>3&&<div className='text-[10px] text-muted'>+{list.length-3} more</div>}
     {mode!=='month'&&list.length===0&&<p className='text-[11px] text-muted'>No items. Click to add.</p>}</div>;})}
  </div>}</div>;
}

export type CardAction='resume'|'renew'|'extend'|'invoice';
export function SessionCard({row,big,isAdmin,canComplete,canUndo,onComplete,onUndo,onAction,onOpen}:{row:Row;big?:boolean;isAdmin:boolean;canComplete:boolean;canUndo:boolean;onComplete:(override:boolean)=>void|Promise<void>;onUndo:()=>void|Promise<void>;onAction:(a:CardAction)=>void|Promise<void>;onOpen?:()=>void}){
 const p=row.payload;const total=Number(p.purchased||0)+Number(p.adjustments||0);const used=Number(p.redeemed||0);
 const left=Math.max(0,total-used-Number(p.expired||0)-Number(p.refunded||0));
 const expired=row.status==='expired';const waiting=!!p.awaitingPayment;const finished=total>0&&left===0&&!expired;
 const days=p.expiryDate?Math.ceil((Date.parse(p.expiryDate)-Date.now())/864e5):null;
 const [busy,setBusy]=useState(false);
 const run=async(fn:()=>void|Promise<void>)=>{if(busy)return;setBusy(true);try{await fn()}finally{setBusy(false)}};
 const R=big?44:30,S=big?104:72,C=2*Math.PI*R,pct=total?Math.min(1,used/total):0;
 const color=finished?'#258653':expired?'#B94141':'#B89A63';
 const dots=Math.min(total,14);
 const blocked=!['active','expired','completed'].includes(row.status)&&!waiting;
 const chip=blocked?<span className='status warn'>{pretty(row.status)}</span>:expired?<span className='status bad'>Expired</span>:waiting?<span className='status warn'>Awaiting payment</span>:finished?<span className='status good'>All sessions used</span>:days!==null&&days<=14&&left>0?<span className='status warn'>Expires in {Math.max(0,days)} day{days===1?'':'s'}</span>:<span className='status good'>Active</span>;
 const base='w-full rounded-xl font-semibold border transition ';
 const btn=busy?<button disabled className={base+'py-3 text-sm bg-slate-50 text-slate-400 border-slate-200'}>Saving…</button>
  :waiting?<button onClick={()=>onAction('invoice')} className={base+'py-3 text-sm bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'}>Collect payment →</button>
  :row.status==='suspended'?<button onClick={()=>run(()=>onAction('resume'))} className={base+'py-3 text-sm bg-amber-500 text-white border-amber-500 hover:bg-amber-600'}>Resume Package</button>
  :blocked?<button disabled className={base+'py-3 text-sm bg-slate-50 text-slate-400 border-slate-200 capitalize'}>{pretty(row.status)}</button>
  :expired?(isAdmin?<div className='flex gap-2'><button onClick={()=>onAction('extend')} className={base+'flex-1 py-3 text-sm bg-red-600 text-white border-red-600 hover:bg-red-700'}>Extend Validity</button><button onClick={()=>onComplete(true)} className={base+'!w-auto px-3 py-3 text-xs bg-white text-red-700 border-red-200 hover:bg-red-50'}>Override once</button></div>:<button disabled className={base+'py-3 text-sm bg-slate-50 text-slate-400 border-slate-200'}>Expired — ask an admin to extend</button>)
  :finished?<button onClick={()=>run(()=>onAction('renew'))} className={base+'py-3 text-sm bg-green-600 text-white border-green-600 hover:bg-green-700'}>✓ All {total} used — Renew Package</button>
  :!canComplete?<button disabled className={base+'py-3 text-sm bg-slate-50 text-slate-400 border-slate-200'}>Only doctors / authorised staff can complete</button>
  :<button onClick={()=>run(()=>onComplete(false))} className={base+`${big?'py-4 text-base':'py-3 text-sm'} font-bold text-white bg-teal border-teal hover:bg-[#244a52] shadow-md active:scale-[.98]`}>Complete Session +1</button>;
 return <div className={`rounded-2xl border border-slate-100 bg-white ${big?'p-5 shadow-sm':'p-4 shadow-sm hover:shadow-md hover:border-gold/50 transition'}`}>
  <div className='flex items-start justify-between gap-2 mb-3'><button className='text-left min-w-0' onClick={onOpen} disabled={!onOpen}><p className={`font-semibold truncate ${big?'text-lg':'text-sm'}`}>{p.package}</p><p className='text-xs text-muted truncate'>{p.customer} · {total} sessions</p></button>{chip}</div>
  <div className='flex items-center gap-4'>
   <div className='relative shrink-0' style={{width:S,height:S}}><svg width={S} height={S} className='-rotate-90'><circle cx={S/2} cy={S/2} r={R} stroke='#EEF1F2' strokeWidth={big?10:8} fill='none'/><circle cx={S/2} cy={S/2} r={R} stroke={color} strokeWidth={big?10:8} fill='none' strokeLinecap='round' strokeDasharray={C} strokeDashoffset={C*(1-pct)} style={{transition:'stroke-dashoffset .6s ease'}}/></svg>
    <div className='absolute inset-0 grid place-items-center text-center'><div><b className={big?'text-2xl':'text-lg'}>{used}<span className='text-muted font-normal'>/{total}</span></b><p className='text-[10px] text-muted -mt-0.5'>completed</p></div></div></div>
   <div className='flex-1 min-w-0'>
    <div className='flex gap-5 mb-2'><div><p className='text-[11px] text-muted'>Remaining</p><b className={big?'text-2xl':'text-lg'} style={{color:left===0?'#258653':undefined}}>{left}</b></div><div><p className='text-[11px] text-muted'>Valid until</p><b className='text-sm'>{fmtDate(p.expiryDate)}</b></div></div>
    <div className='flex flex-wrap gap-1.5' aria-label={`${used} of ${total} sessions completed`}>{Array.from({length:dots}).map((_,i)=>{const isUsed=i<used,next=i===used&&!finished&&!expired&&!waiting&&!blocked;return <span key={i} title={`Session ${i+1}${isUsed?' — completed':''}`} className={`grid place-items-center rounded-full text-[10px] font-bold ${big?'w-7 h-7':'w-5 h-5'} ${isUsed?'bg-gold text-white':next?'border-2 border-gold text-gold bg-cream animate-pulse':'bg-slate-100 text-slate-400'}`}>{isUsed?'✓':i+1}</span>;})}{total>dots&&<span className='text-[11px] text-muted self-center'>+{total-dots}</span>}</div></div></div>
  <div className='mt-4 flex gap-2 items-stretch'><div className='flex-1'>{btn}</div>{canUndo&&used>0&&<button disabled={busy} onClick={()=>run(()=>{if(window.confirm('Reverse the most recent completed session?'))return onUndo();})} className='px-4 rounded-xl border border-slate-200 text-sm text-muted hover:text-ink hover:border-gold bg-white'>Undo</button>}</div>
  {big&&<p className='text-[11px] text-muted mt-3'>A session is deducted only when authorised staff complete the treatment — booking an appointment never deducts.</p>}
 </div>;
}
export function SessionGrid({rows,res,isAdmin,canComplete,canUndo,onComplete,onUndo,onAction,onOpen}:{rows:Row[];res:Resource;isAdmin:boolean;canComplete:boolean;canUndo:boolean;onComplete:(r:Row,override:boolean)=>void|Promise<void>;onUndo:(r:Row)=>void|Promise<void>;onAction:(r:Row,a:CardAction)=>void|Promise<void>;onOpen:(r:Row)=>void}){
 void res;
 if(!rows.length)return <div className='panel text-center text-muted py-14'>No customer packages match. Use “Assign Package” to sell one.</div>;
 return <div className='grid md:grid-cols-2 2xl:grid-cols-3 gap-4'>{rows.map(r=><SessionCard key={r.id} row={r} isAdmin={isAdmin} canComplete={canComplete} canUndo={canUndo} onComplete={o=>onComplete(r,o)} onUndo={()=>onUndo(r)} onAction={a=>onAction(r,a)} onOpen={()=>onOpen(r)}/>)}</div>;
}

export function TodayReport({doctor,refreshKey}:{doctor:string;refreshKey:number}){
 const [rows,setRows]=useState<Row[]|null>(null);
 // clinic-local date (not UTC), so the report flips at local midnight
 const nowD=new Date();const day=`${nowD.getFullYear()}-${String(nowD.getMonth()+1).padStart(2,'0')}-${String(nowD.getDate()).padStart(2,'0')}`;
 useEffect(()=>{const f=doctor?`&f=${encodeURIComponent(JSON.stringify({doctor}))}`:'';
  api<any>(`/modules/appointments?limit=500&dateField=dateTime&from=${day}&to=${day}${f}`).then(r=>setRows(r.data)).catch(()=>setRows([]));},[doctor,refreshKey,day]);
 if(!rows)return <div className='panel mb-4 text-muted text-sm'>Loading today's report…</div>;
 const c=(s:string[])=>rows.filter(r=>s.includes(r.status)).length;
 const attended=c(['completed','follow_up','checked_in','in_progress']),noShow=c(['no_show']);
 const byDoc=new Map<string,number>();rows.forEach(r=>byDoc.set(r.payload.doctor||'Unassigned',(byDoc.get(r.payload.doctor||'Unassigned')||0)+1));
 const items:[string,number|string,string][]=[['Total today',rows.length,''],['Pending',c(['pending']),'warn'],['Confirmed',c(['confirmed','rescheduled']),''],['Checked-in / in progress',c(['checked_in','in_progress']),''],['Completed',c(['completed']),'good'],['Cancelled / no-show',c(['cancelled','no_show']),'bad'],['Show rate',attended+noShow?`${Math.round(attended/(attended+noShow)*100)}%`:'—','']];
 return <div className='panel mb-4 no-print'>
  <div className='flex flex-wrap justify-between items-baseline gap-2 mb-3'><h3 className='font-semibold text-sm'>Today's report{doctor?` — ${doctor}`:''} <span className='text-muted font-normal'>· {fmtDate(day)}</span></h3>
   <span className='text-[11px] text-muted'>{[...byDoc.entries()].map(([d,n])=>`${d}: ${n}`).join(' · ')||'No appointments today'}</span></div>
  <div className='grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3'>{items.map(([l,v,t])=><div key={l} className='stat'><span>{l}</span><b className={t==='good'?'text-green-700':t==='bad'?'text-red-600':t==='warn'?'text-amber-700':''}>{v}</b></div>)}</div></div>;
}

export function GalleryView({res,rows,onOpen}:{res:Resource;rows:Row[];onOpen:(r:Row)=>void}){
 void res;
 if(!rows.length)return <div className='panel text-center text-muted py-14'>No photos yet. Use “Upload File” (a photo consent must be recorded for the patient).</div>;
 return <div className='grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-4'>{rows.map(r=>{const url=r.payload.file?.dataUrl;
  return <button key={r.id} onClick={()=>onOpen(r)} className='panel !p-0 overflow-hidden text-left hover:border-gold/60'><div className='aspect-square bg-cream/60 grid place-items-center overflow-hidden'>{url?<img src={url} alt={r.payload.fileName} className='w-full h-full object-cover'/>:<ImageIcon className='text-gold' size={34}/>}</div>
   <div className='p-3'><p className='text-xs font-semibold truncate'>{r.payload.fileName}</p><p className='text-[11px] text-muted truncate'>{r.payload.patient} · {r.payload.category}</p></div></button>;})}</div>;
}

export function AnalyticsView({res,sub,refreshKey}:{res:Resource;sub:Sub;refreshKey:number}){
 const [d,setD]=useState<any>(null);const [err,setErr]=useState('');
 useEffect(()=>{setErr('');api(`/modules/${res.key}/stats?groupBy=${encodeURIComponent(sub.groupBy||'status')}${sub.filter?.status?`&statuses=${sub.filter.status.join(',')}`:''}`).then(setD).catch(e=>setErr(e.message))},[res.key,sub.groupBy,sub.filter,refreshKey]);
 if(err)return <div className='panel text-red-600 text-sm'>{err}</div>;
 if(!d)return <div className='grid gap-4'><div className='grid sm:grid-cols-3 gap-4'>{[0,1,2].map(i=><div key={i} className='h-24 rounded-2xl bg-white border border-slate-100 animate-pulse'/>)}</div><div className='h-64 rounded-2xl bg-white border border-slate-100 animate-pulse'/></div>;
 const groups:any[]=d.groups;const total:number=d.total||0;const max=Math.max(1,...groups.map(g=>g.count));const cols:string[]=(d.numeric||[]).filter((c:string)=>c!=='score');const fieldOf=(k:string)=>res.fields.find(f=>f.key===k);
 const fmt=(k:string,v:number)=>k==='stockValue'||fieldOf(k)?.type==='currency'?money(v):String(v);
 const label=titleCase(d.groupBy);const hasConv=groups.some(g=>g.statuses&&g.statuses.converted!==undefined)||res.statuses.includes('converted');
 const conv=(g:any)=>g.count?Math.round(((g.statuses?.converted||0)/g.count)*100):0;
 const top=groups[0];const bestConv=hasConv?[...groups].filter(g=>g.count>=2).sort((a,b)=>conv(b)-conv(a))[0]:undefined;
 const exp=()=>downloadCsv(`${res.key}-${sub.slug}.csv`,[{key:'key',label},{key:'count',label:'Count'},...cols.map(c=>({key:c,label:titleCase(c)}))],groups.map(g=>({key:g.key,count:g.count,...g.sums})));
 const Tile=({t,v,s}:{t:string;v:React.ReactNode;s?:string})=><div className='bg-white rounded-2xl border border-slate-100 p-5'><p className='text-[13px] text-muted'>{t}</p><p className='text-[26px] leading-tight font-semibold mt-2 truncate'>{v}</p>{s&&<p className='text-[12px] text-muted mt-1.5 truncate'>{s}</p>}</div>;
 const dot=['#17343B','#B89A63','#3F8F6B','#D08A3C','#C25B5B','#6B8E9B','#8A6F3E','#4F7C82'];
 return <div className='space-y-4'>
  <div className='grid sm:grid-cols-3 gap-4'>
   <Tile t={`Total ${res.label.toLowerCase()}`} v={total} s={`across ${groups.length} ${label.toLowerCase()}${groups.length===1?'':'s'}`}/>
   <Tile t={`Top ${label.toLowerCase()}`} v={top?top.key:'—'} s={top?`${top.count} · ${Math.round(top.count/Math.max(total,1)*100)}% of total`:undefined}/>
   {hasConv?<Tile t='Best conversion' v={bestConv?`${conv(bestConv)}%`:'—'} s={bestConv?`${bestConv.key} (min. 2 records)`:'Not enough data yet'}/>:<Tile t='Average per group' v={groups.length?Math.round(total/groups.length*10)/10:0} s='records'/>}
  </div>
  <section className='bg-white rounded-2xl border border-slate-100 p-5'>
   <div className='flex justify-between items-center mb-4 gap-3'><div><h3 className='font-semibold'>By {label.toLowerCase()}</h3><p className='text-[12px] text-muted'>Ranked by volume · share of {total} record(s)</p></div><button className='btn-outline' onClick={exp}><Download size={14}/> CSV</button></div>
   {groups.length===0?<p className='text-muted text-sm py-10 text-center'>No data for this view yet.</p>:<div className='overflow-x-auto'><table className='w-full min-w-[620px] text-sm'><thead><tr className='text-[12px] text-muted'><th className='text-left font-medium pb-2'>{label}</th><th className='text-left font-medium pb-2 w-[34%]'>Share</th><th className='text-right font-medium pb-2'>Count</th>{cols.map(c=><th key={c} className='text-right font-medium pb-2'>{titleCase(c)}</th>)}{hasConv&&<th className='text-right font-medium pb-2'>Converted</th>}</tr></thead>
   <tbody>{groups.map((g,i)=>{const pct=Math.round(g.count/Math.max(total,1)*100);return <tr key={g.key} className='border-t border-slate-100'>
    <td className='py-3 pr-3'><span className='inline-flex items-center gap-2 font-medium'><i className='w-2.5 h-2.5 rounded-full shrink-0' style={{background:dot[i%dot.length]}}/>{g.key}</span></td>
    <td className='py-3 pr-3'><div className='flex items-center gap-2'><div className='flex-1 h-2 rounded-full bg-slate-100'><div className='h-2 rounded-full' style={{width:`${g.count/max*100}%`,background:dot[i%dot.length]}}/></div><span className='w-9 text-right text-[12px] text-muted tabular-nums'>{pct}%</span></div></td>
    <td className='py-3 text-right font-semibold tabular-nums'>{g.count}</td>{cols.map(c=><td key={c} className='py-3 text-right tabular-nums'>{fmt(c,g.sums[c]||0)}</td>)}
    {hasConv&&<td className='py-3 text-right tabular-nums'>{conv(g)}% <span className='text-[12px] text-muted'>({g.statuses?.converted||0})</span></td>}</tr>;})}</tbody></table></div>}
   {sub.help&&<p className='text-xs text-muted mt-4'>{sub.help}</p>}
  </section></div>;
}

export function AvailabilityView({onPick}:{onPick:(p:{doctor:string;dateTime:string;service:string})=>void}){
 const pad=(n:number)=>String(n).padStart(2,'0');const iso=(d:Date)=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
 const [docs,setDocs]=useState<string[]>([]);const [svcs,setSvcs]=useState<string[]>([]);const [doctor,setDoctor]=useState('');const [service,setService]=useState('');
 const [date,setDate]=useState(iso(new Date()));const [d,setD]=useState<any>(null);const [err,setErr]=useState('');const [loading,setLoading]=useState(false);
 const [freeOnly,setFreeOnly]=useState(false);const [part,setPart]=useState<''|'morning'|'afternoon'|'evening'>('');
 // the doctors: from the staff list when this role may open it, otherwise the booking list (the call center books but
 // cannot open the staff list); a signed-in doctor starts on their own diary
 const meta=useMeta();const {user}=useAuth();const canStaff=meta.can('staff','view');
 useEffect(()=>{if(!meta.loaded)return;(canStaff?api<any>('/modules/staff?limit=100&where='+encodeURIComponent(JSON.stringify({role:'doctor'}))).then(r=>r.data.filter((x:Row)=>x.status==='active').map((x:Row)=>String(x.payload.name)) as string[]):api<{doctors:string[]}>('/modules/appointments/doctors').then(r=>r.doctors))
  .then(n=>{setDocs(n);const me=user?.role==='doctor'?n.find(x=>x.toLowerCase()===String(user.name||'').toLowerCase()):undefined;setDoctor(me||n[0]||'');}).catch(e=>setErr(e.message));},[meta.loaded,canStaff]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{api<any>('/modules/services?limit=100&statuses=active').then(r=>setSvcs(r.data.map((x:Row)=>x.payload.name)))},[]);
 useEffect(()=>{if(!doctor)return;setErr('');setLoading(true);api(`/modules/appointments/availability?doctor=${encodeURIComponent(doctor)}&date=${date}&service=${encodeURIComponent(service)}`).then(setD).catch(e=>setErr(e.message)).finally(()=>setLoading(false));},[doctor,date,service]);
 const days=useMemo(()=>Array.from({length:7},(_,i)=>{const x=new Date();x.setDate(x.getDate()+i);return {v:iso(x),w:x.toLocaleDateString('en-GB',{weekday:'short'}),n:x.getDate(),m:x.toLocaleDateString('en-GB',{month:'short'}),label:i===0?'Today':i===1?'Tomorrow':''};}),[]);
 const shift=(n:number)=>{const x=new Date(date+'T00:00');x.setDate(x.getDate()+n);setDate(iso(x));};
 const slots:{time:string;available:boolean;reason?:string}[]=d?.slots||[];
 const free=slots.filter(s=>s.available).length;const booked=slots.length-free;
 const hr=(t:string)=>Number(String(t).slice(0,2));
 const PARTS:[('morning'|'afternoon'|'evening'),string,(h:number)=>boolean][]=[['morning','Morning',h=>h<12],['afternoon','Afternoon',h=>h>=12&&h<17],['evening','Evening',h=>h>=17]];
 const nextFree=slots.find(s=>s.available);
 const niceDate=new Date(date+'T00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});
 const AVC=['#17343B','#B89A63','#3F8F6B','#D08A3C','#6B8E9B'];
 return <div className='space-y-5'>
  <section className='bg-white rounded-3xl border border-slate-100 p-5 space-y-5'>
   <div><p className='text-[12px] text-muted mb-2'>Doctor</p>
    <div className='flex flex-wrap gap-2'>{docs.length===0?<p className='text-sm text-muted'>No active doctors found.</p>:docs.map((n,i)=><button key={n} onClick={()=>setDoctor(n)} aria-pressed={doctor===n} className={`inline-flex items-center gap-2.5 rounded-full pl-1.5 pr-4 py-1.5 border text-sm transition ${doctor===n?'border-teal bg-teal text-white shadow-sm':'border-slate-200 bg-white hover:border-slate-300'}`}><span className='w-7 h-7 rounded-full grid place-items-center text-[12px] font-semibold text-white' style={{background:doctor===n?'rgba(255,255,255,.25)':AVC[i%AVC.length]}}>{n.replace(/^Dr\.?\s*/i,'')[0]}</span>{n}</button>)}</div></div>
   <div><p className='text-[12px] text-muted mb-2'>Day</p>
    <div className='flex flex-wrap items-center gap-2'>
     <button className='icon-btn' aria-label='Previous day' onClick={()=>shift(-1)}><ChevronLeft size={16}/></button>
     {days.map(x=><button key={x.v} onClick={()=>setDate(x.v)} aria-pressed={date===x.v} className={`w-[62px] rounded-2xl border py-2 text-center transition ${date===x.v?'border-teal bg-teal text-white shadow-sm':'border-slate-200 bg-white hover:border-slate-300'}`}><span className={`block text-[11px] ${date===x.v?'text-white/70':'text-muted'}`}>{x.label||x.w}</span><span className='block text-lg font-semibold leading-tight'>{x.n}</span><span className={`block text-[10.5px] ${date===x.v?'text-white/70':'text-muted'}`}>{x.m}</span></button>)}
     <button className='icon-btn' aria-label='Next day' onClick={()=>shift(1)}><ChevronRight size={16}/></button>
     <input type='date' aria-label='Pick a date' className='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal ml-1' value={date} onChange={e=>e.target.value&&setDate(e.target.value)}/></div></div>
   <div className='flex flex-wrap items-center gap-2'>
    <select aria-label='Service' className='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal' value={service} onChange={e=>setService(e.target.value)}><option value=''>Any service (30 min slots)</option>{svcs.map(x=><option key={x}>{x}</option>)}</select>
    <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Time of day'>{([['','All day'],['morning','Morning'],['afternoon','Afternoon'],['evening','Evening']] as const).map(([k,l])=><button key={k||'all'} onClick={()=>setPart(k)} aria-pressed={part===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${part===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
    <label className='inline-flex items-center gap-2 text-[13px] cursor-pointer ml-1'><input type='checkbox' checked={freeOnly} onChange={e=>setFreeOnly(e.target.checked)}/> Free slots only</label></div>
  </section>

  {err&&<div className='rounded-2xl bg-red-50 text-red-700 text-sm px-4 py-3'>{err}</div>}
  {d?.message&&<div className='rounded-3xl bg-amber-50 border border-amber-100 text-amber-900 px-5 py-4 text-sm'><p className='font-medium'>{doctor} is not available on {niceDate}</p><p className='mt-1 text-amber-800'>{d.message}</p></div>}

  {!d?.message&&<section className='bg-white rounded-3xl border border-slate-100 p-5'>
   <div className='flex flex-wrap items-end justify-between gap-4 mb-5'>
    <div><h3 className='font-semibold'>{niceDate}</h3><p className='text-[12.5px] text-muted mt-0.5'>{loading?'Checking…':d?`${doctor} · ${d.step} min slots · ${d.source==='schedule'?'from the doctor\'s schedule':'default clinic hours'}`:''}</p></div>
    {d&&<div className='flex gap-3'><div className='rounded-2xl bg-green-50 px-4 py-2 text-center'><p className='text-xl font-semibold text-green-700 leading-tight'>{free}</p><p className='text-[11.5px] text-green-700'>free</p></div><div className='rounded-2xl bg-slate-100 px-4 py-2 text-center'><p className='text-xl font-semibold text-slate-600 leading-tight'>{booked}</p><p className='text-[11.5px] text-slate-600'>taken</p></div></div>}</div>
   {d&&nextFree&&<button onClick={()=>onPick({doctor,service,dateTime:`${date}T${nextFree.time}`})} className='mb-5 inline-flex items-center gap-2 rounded-full bg-cream text-teal px-4 py-2 text-[13px] font-medium hover:brightness-95'>Next free slot: <b>{nextFree.time}</b> · Book it</button>}
   {d&&free===0&&slots.length>0&&<p className='mb-4 text-sm text-amber-800 bg-amber-50 rounded-xl px-3 py-2'>Fully booked on this day. Try another day or doctor.</p>}
   {PARTS.filter(([k])=>!part||part===k).map(([k,label,test])=>{const list=slots.filter(s=>test(hr(s.time))&&(!freeOnly||s.available));if(!list.length)return null;
    return <div key={k} className='mb-5 last:mb-0'><p className='text-[12px] uppercase tracking-wide text-muted mb-2'>{label} <span className='normal-case'>· {list.filter(s=>s.available).length} free</span></p>
     <div className='grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8 gap-2'>{list.map(s=><button key={s.time} disabled={!s.available} title={s.available?'Book this time':(s.reason||'Not available')} onClick={()=>onPick({doctor,service,dateTime:`${date}T${s.time}`})} className={`rounded-xl border px-2 py-2.5 text-sm tabular-nums transition ${s.available?'border-green-200 bg-green-50 text-green-800 font-medium hover:bg-green-100 hover:shadow-sm':'border-slate-100 bg-slate-50 text-slate-400 line-through cursor-not-allowed'}`}>{s.time}</button>)}</div></div>;})}
   {d&&slots.length>0&&PARTS.every(([k,,test])=>(part&&part!==k)||!slots.some(s=>test(hr(s.time))&&(!freeOnly||s.available)))&&<p className='text-sm text-muted text-center py-6'>No slots match this filter.</p>}
   {d&&slots.length===0&&!d.message&&<p className='text-sm text-muted text-center py-8'>No slots on this day.</p>}
   <div className='flex gap-4 text-[12px] text-muted mt-5 pt-4 border-t border-slate-100'><span className='inline-flex items-center gap-1.5'><i className='w-3 h-3 rounded bg-green-200'/> Free: click to book</span><span className='inline-flex items-center gap-1.5'><i className='w-3 h-3 rounded bg-slate-200'/> Taken or off</span></div>
  </section>}
 </div>;
}

export function DuplicatesView({res,refreshKey,onChanged}:{res:Resource;refreshKey:number;onChanged:()=>void}){
 const [d,setD]=useState<any>(null);const [keep,setKeep]=useState<Record<number,string>>({});const [sel,setSel]=useState<Record<string,boolean>>({});const toast=useToast();
 useEffect(()=>{api(`/modules/${res.key}/duplicates`).then(setD).catch(e=>toast.push('err',e.message))},[res.key,refreshKey]);
 const merge=async(gi:number,g:any)=>{const keepId=keep[gi]||g.members[0].id;const ids=g.members.filter((m:any)=>m.id!==keepId&&sel[m.id]!==false).map((m:any)=>m.id);if(!ids.length)return;
  if(!confirm(`Merge ${ids.length} record(s) into the selected one? This is audited.`))return;
  try{const r=await api<any>(`/modules/${res.key}/merge`,{method:'POST',body:JSON.stringify({keepId,mergeIds:ids})});toast.push('ok',r.message);onChanged();}catch(e:any){toast.push('err',e.message)}};
 if(!d)return <div className='panel text-muted'>Loading…</div>;
 if(!d.groups.length)return <div className='panel text-center text-muted py-14'>No likely duplicates found (matched on normalized phone / email).</div>;
 return <div className='space-y-4'>{d.groups.map((g:any,gi:number)=><div key={gi} className='panel'><div className='flex justify-between items-center mb-3'><p className='text-sm'><b>{g.matchedOn}</b> match: {g.value}</p><button className='btn-primary' onClick={()=>merge(gi,g)}><GitMerge size={15}/> Merge selected into kept record</button></div>
  <table className='w-full'><thead><tr><th>Keep</th><th>Merge</th><th className='text-left'>Name</th><th className='text-left'>Phone</th><th className='text-left'>Email</th><th className='text-left'>Source</th><th className='text-left'>Status</th></tr></thead>
  <tbody>{g.members.map((m:any)=>{const keepId=keep[gi]||g.members[0].id;return <tr key={m.id}><td><input type='radio' name={`k${gi}`} checked={keepId===m.id} onChange={()=>setKeep(k=>({...k,[gi]:m.id}))}/></td><td><input type='checkbox' disabled={keepId===m.id} checked={keepId!==m.id&&sel[m.id]!==false} onChange={e=>setSel(s=>({...s,[m.id]:e.target.checked}))}/></td><td className='font-medium'>{m.name}</td><td>{m.phone}</td><td>{m.email||'—'}</td><td>{m.source||'—'}</td><td><Status s={m.status}/></td></tr>;})}</tbody></table></div>)}</div>;
}

export function MatrixView(){
 const meta=useMeta();const toast=useToast();const [roles,setRoles]=useState<Row[]>([]);const [sel,setSel]=useState('');const [perm,setPerm]=useState<Record<string,string[]>>({});const [dirty,setDirty]=useState(false);
 const load=useCallback(()=>api<any>('/modules/roles?limit=100').then(r=>{setRoles(r.data);if(!sel&&r.data[0]){setSel(r.data[0].id);setPerm(r.data[0].payload.permissions||{});}}),[sel]);
 useEffect(()=>{load()},[]);
 const role=roles.find(r=>r.id===sel);const locked=role?.payload.roleKey==='super_admin';
 const pick=(id:string)=>{if(dirty&&!confirm('Discard unsaved permission changes?'))return;setSel(id);setPerm(roles.find(r=>r.id===id)?.payload.permissions||{});setDirty(false);};
 const toggle=(a:string,x:string)=>{if(locked||!meta.can('roles','manage'))return;setPerm(p=>{const cur=new Set(p[a]||[]);cur.has(x)?cur.delete(x):cur.add(x);return {...p,[a]:[...cur]};});setDirty(true);};
 const save=async()=>{try{await api(`/modules/roles/${sel}/permissions`,{method:'PUT',body:JSON.stringify({permissions:perm})});toast.push('ok','Permissions saved (applies within ~30s) and audited');setDirty(false);load();}catch(e:any){toast.push('err',e.message)}};
 return <div className='panel'><div className='flex flex-wrap gap-2 items-end justify-between mb-5'><div className='min-w-[240px]'><label className='label'>Role</label><select className='field' value={sel} onChange={e=>pick(e.target.value)}>{roles.map(r=><option key={r.id} value={r.id}>{pretty(r.payload.roleKey)}</option>)}</select></div>
  <button className='btn-primary' disabled={!dirty||locked||!meta.can('roles','manage')} onClick={save}><Save size={15}/> Save permissions</button></div>
  {locked&&<p className='text-xs text-amber-700 bg-amber-50 rounded-lg p-2 mb-3'>Super Admin always has full access and cannot be edited.</p>}
  <div className='overflow-x-auto'><table className='w-full min-w-[720px]'><thead><tr><th className='text-left'>Area</th>{meta.actions.map(a=><th key={a} className='capitalize'>{a}</th>)}</tr></thead>
  <tbody>{meta.areas.map(a=><tr key={a.key}><td className='font-medium'>{a.label}</td>{meta.actions.map(x=><td key={x} className='text-center'><input type='checkbox' aria-label={`${a.label} ${x}`} disabled={locked} checked={locked||(perm[a.key]||[]).includes(x)} onChange={()=>toggle(a.key,x)}/></td>)}</tr>)}</tbody></table></div>
  <p className='text-xs text-muted mt-3'>Permissions are enforced by the API on every request, not only in the UI. Users cannot grant more than they hold.</p></div>;
}

export function AuditView(){
 const [q,setQ]=useState('');const [page,setPage]=useState(1);const [d,setD]=useState<any>(null);const [err,setErr]=useState('');
 useEffect(()=>{const t=setTimeout(()=>{setErr('');api(`/system/audit?q=${encodeURIComponent(q)}&page=${page}&limit=50`).then(setD).catch(e=>setErr(e.message))},200);return()=>clearTimeout(t)},[q,page]);
 const exportCsv=()=>d&&downloadCsv('audit-log.csv',[{key:'created_at',label:'Time'},{key:'user_email',label:'User'},{key:'action',label:'Action'},{key:'module_key',label:'Module'},{key:'record_id',label:'Record'},{key:'details',label:'Details'}],d.data.map((r:any)=>({...r,details:typeof r.details==='string'?r.details:JSON.stringify(r.details)})));
 const pages=d?Math.max(1,Math.ceil(d.pagination.total/50)):1;
 return <div className='panel'><div className='flex flex-wrap gap-2 justify-between mb-4'><input className='field max-w-sm' placeholder='Search action, module or user…' value={q} onChange={e=>{setPage(1);setQ(e.target.value)}}/><button className='btn-outline' onClick={exportCsv}><Download size={14}/> Export Audit</button></div>
  {err&&<p className='text-red-600 text-sm'>{err}</p>}
  <div className='overflow-x-auto'><table className='w-full min-w-[760px]'><thead><tr><th className='text-left'>Time</th><th className='text-left'>User</th><th className='text-left'>Action</th><th className='text-left'>Module</th><th className='text-left'>Details</th></tr></thead>
  <tbody>{(d?.data||[]).map((r:any)=><tr key={r.id}><td className='whitespace-nowrap'>{fmtDate(r.created_at)}</td><td>{r.user_email||'system'}</td><td><span className='status neutral'>{r.action}</span></td><td>{r.module_key||'—'}</td><td className='max-w-[360px] truncate text-muted' title={typeof r.details==='string'?r.details:JSON.stringify(r.details)}>{typeof r.details==='string'?r.details:JSON.stringify(r.details)}</td></tr>)}{d&&!d.data.length&&<tr><td colSpan={5} className='text-center text-muted py-10'>No audit events match.</td></tr>}</tbody></table></div>
  <div className='flex justify-between items-center pt-4 text-xs text-muted'><span>{d?.pagination.total??0} event(s) · append-only</span><div className='flex items-center gap-2'><button className='icon-btn' disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={16}/></button>Page {page}/{pages}<button className='icon-btn' disabled={page>=pages} onClick={()=>setPage(p=>p+1)}><ChevronRight size={16}/></button></div></div></div>;
}

export function OverviewView(){
 const [d,setD]=useState<any>(null);const [b,setB]=useState<Row[]>([]);
 useEffect(()=>{api('/system/dashboard?scope=org').then(setD).catch(()=>{});api<any>('/modules/branches?limit=50').then(r=>setB(r.data)).catch(()=>{})},[]);
 const k=d?.kpis;
 return <div className='space-y-5'><div className='grid grid-cols-2 xl:grid-cols-4 gap-3'>{[['Branches',b.length],['Active branches',b.filter(x=>x.status==='active').length],['Customers',k?.customers??'—'],['Patients',k?.patients??'—'],['Invoiced',k?money(k.revenue):'—'],['Collected',k?money(k.collected):'—'],['Outstanding',k?money(k.outstanding):'—'],['Appointments',k?.appointments??'—']].map(([l,v])=><div className='stat' key={String(l)}><span>{l}</span><b>{v}</b></div>)}</div>
  <div className='panel'><h3 className='font-semibold mb-3'>Branches</h3><table className='w-full'><thead><tr><th className='text-left'>Branch</th><th className='text-left'>Code</th><th className='text-left'>Manager</th><th className='text-left'>Hours</th><th className='text-left'>Status</th></tr></thead><tbody>{b.map(x=><tr key={x.id}><td className='font-medium'>{x.payload.name}</td><td>{x.payload.code}</td><td>{x.payload.manager||'—'}</td><td>{x.payload.openingHours||'—'}</td><td><Status s={x.status}/></td></tr>)}</tbody></table>
  <p className='text-xs text-muted mt-3'>One organization, multiple branches. Customer identity is organization-wide; appointments, invoices, stock and cash sessions are branch-scoped. Deactivating a branch preserves history.</p></div></div>;
}

const autoSample=(fields:Resource['fields']):{keys:string[];rows:string[][]}=>{
 const use=fields.filter(f=>['text','number','currency','date','select','email','phone'].includes(f.type)).slice(0,8);
 const val=(f:any,i:number)=>f.type==='select'?(f.options?.[i%f.options.length]||''):f.type==='number'||f.type==='currency'?String((i+1)*10):f.type==='date'?`2026-11-${String(10+i).padStart(2,'0')}`:f.type==='email'?`example${i+1}@example.com`:f.type==='phone'?`0171100000${i+1}`:`${f.label} ${i+1}`;
 return {keys:use.map(f=>f.key),rows:[0,1,2,3,4].map(i=>use.map(f=>val(f,i)))};
};
const hint=(f:any)=>f.type==='select'?`One of: ${(f.options||[]).join(', ')}`:f.type==='list'?'Several values separated by commas':f.type==='date'?'Date as YYYY-MM-DD, e.g. 2026-11-20':f.type==='datetime'?'Date and time, e.g. 2026-11-20 14:30':f.type==='phone'?'Bangladesh mobile, e.g. 01711000001':f.type==='email'?'A valid email address':f.type==='number'||f.type==='currency'?'A number only (no ৳ or commas)':f.type==='boolean'?'Yes or No':'Plain text';
export function ImportPanel({res,onDone}:{res:Resource;onDone:()=>void}){
 const SAMPLES:Record<string,{keys:string[];rows:string[][]}>=useMeta().lists.importSamples||{};
 const toast=useToast();const [headers,setHeaders]=useState<string[]>([]);const [data,setData]=useState<string[][]>([]);const [map,setMap]=useState<Record<string,string>>({});const [prev,setPrev]=useState<any>(null);const [busy,setBusy]=useState(false);const [fileName,setFileName]=useState('');
 const fields=res.fields.filter(f=>!f.readOnly&&!f.hidden&&f.type!=='file'&&f.type!=='secret');
 const onFile=async(f:File)=>{let rows:string[][];try{rows=/\.xlsx$/i.test(f.name)?await parseXlsx(await f.arrayBuffer()):parseCsv(await f.text());}catch(e:any){toast.push('err',e.message||'Could not read this file');return;}if(rows.length<2){toast.push('err','The file needs a header row and at least one data row');return;}
  const h=rows[0].map(x=>x.trim());setFileName(f.name);setHeaders(h);setData(rows.slice(1));setPrev(null);
  const m:Record<string,string>={};for(const fl of fields){const hit=h.find(x=>x.toLowerCase().replace(/[^a-z]/g,'')===fl.key.toLowerCase()||x.toLowerCase().replace(/[^a-z]/g,'')===fl.label.toLowerCase().replace(/[^a-z]/g,''));if(hit)m[fl.key]=hit;}setMap(m);};
 const tidy=(f:any,v:string)=>{let x=String(v).trim();if(f.type==='phone'&&/^\d{10}$/.test(x))x='0'+x;
  if((f.type==='date'||f.type==='datetime')&&/^\d{5}(\.\d+)?$/.test(x)){const ms=Math.round((Number(x)-25569)*864e5);const d=new Date(ms);const iso=d.toISOString();x=f.type==='date'?iso.slice(0,10):iso.slice(0,16);}
  if(f.type==='select'&&f.options){const hit=f.options.find((o:string)=>o.toLowerCase().replace(/[^a-z0-9]/g,'')===x.toLowerCase().replace(/[^a-z0-9]/g,''));if(hit)x=hit;}
  if(f.type==='boolean')return /^(y|yes|true|1)$/i.test(x);
  return x;};
 const build=()=>data.map(r=>{const o:Record<string,any>={};for(const [k,h] of Object.entries(map)){const i=headers.indexOf(h);const f=fields.find(z=>z.key===k);if(i>=0&&r[i]!=='')o[k]=f?tidy(f,r[i]):r[i];}return o;});
 const [prog,setProg]=useState('');
 const run=async(preview:boolean)=>{setBusy(true);try{const all=build();
  if(preview){setPrev(await api<any>(`/modules/${res.key}/import`,{method:'POST',body:JSON.stringify({rows:all,preview:true})}));return;}
  const CH=25;let created=0,failed=0;const batch=Math.random().toString(36).slice(2)+Date.now().toString(36);const errors:any[]=[],warnings:string[]=[];
  for(let i=0;i<all.length;i+=CH){setProg(`Importing ${Math.min(i+CH,all.length)} of ${all.length}…`);const r=await api<any>(`/modules/${res.key}/import`,{method:'POST',body:JSON.stringify({rows:all.slice(i,i+CH),preview:false,file:fileName,batch})});created+=r.created;failed+=r.failed;(r.errors||[]).forEach((e:any)=>errors.push({...e,row:e.row+i}));warnings.push(...(r.warnings||[]));}
  toast.push(failed?'info':'ok',`${created} imported, ${failed} failed${warnings.length?`. Duplicates flagged: ${warnings.length}`:''}${errors[0]?`. First problem: row ${errors[0].row} — ${errors[0].message}`:''}`);onDone();setData([]);setHeaders([]);setPrev(null);
 }catch(e:any){toast.push('err',e.message)}finally{setBusy(false);setProg('');}};
 const sample=SAMPLES[res.key]||autoSample(fields);
 const template=()=>{
  const cols=sample.keys.map(k=>fields.find(f=>f.key===k)).filter(Boolean) as any[];
  const head=cols.map(f=>f.label+(f.required?' *':''));
  const cleanHead=cols.map(f=>f.label);
  const data=[cleanHead,...sample.rows.map(r=>cols.map(f=>r[sample.keys.indexOf(f.key)]??''))];
  const info=[['Column','Required?','What to type','Example'],...cols.map(f=>[f.label,f.required?'Yes':'No',hint(f),sample.rows[0][sample.keys.indexOf(f.key)]||'']),
   ['','','',''],['How to use','','',''],['1','Keep the first row (the column names) exactly as it is.','',''],['2','Delete the 5 example rows and type your own, one person or item per row.','',''],['3','Save the file as .xlsx and upload it on the same page. Up to 2,000 rows.','',''],['4','Columns marked Yes in “Required?” must be filled, otherwise that row is skipped.','','']];
  void head;
  downloadXlsx(`${res.key}-upload-sample.xlsx`,[{name:'Fill this sheet',rows:data,widths:cols.map(f=>Math.max(16,Math.min(34,String(f.label).length+12)))},{name:'How to fill',rows:info,widths:[26,12,60,34],note:false}]);
 };
 return <div className='p-6'><div className='flex flex-wrap gap-2 items-center mb-4'><label className='btn-outline cursor-pointer'><Upload size={14}/> Upload Excel file<input type='file' accept='.xlsx,.csv,text/csv' className='hidden' onChange={e=>{const f=e.target.files?.[0];if(f)onFile(f);e.target.value='';}}/></label><button className='btn-outline' onClick={template}><Download size={14}/> Download Excel sample</button><span className='text-xs text-muted'>The sample has the right columns and 5 example rows, plus a “How to fill” sheet. Fill it, save as .xlsx, upload here (max 2,000 rows; .csv also works).</span></div>
  {headers.length>0&&<><h4 className='font-semibold text-sm mb-2'>Map columns</h4><div className='grid md:grid-cols-2 gap-3 mb-4'>{fields.map(f=><div key={f.key}><label className='label'>{f.label}{f.required&&' *'}</label><select className='field' value={map[f.key]||''} onChange={e=>setMap(m=>({...m,[f.key]:e.target.value}))}><option value=''>— not imported —</option>{headers.map(h=><option key={h}>{h}</option>)}</select></div>)}</div>
  <div className='flex gap-2 mb-3'><button className='btn-outline' disabled={busy} onClick={()=>run(true)}>Preview validation</button><button className='btn-primary' disabled={busy||!prev||prev.valid===0} onClick={()=>run(false)}>{prog||`Import ${prev?`${prev.valid} valid row(s)`:''}`}</button></div>
  {prev&&<div className='rounded-xl border border-slate-100 p-3 text-sm'><p><b>{prev.total}</b> rows · <span className='text-green-700'>{prev.valid} valid</span> · <span className='text-red-600'>{prev.invalid} invalid</span> (invalid rows are skipped on import)</p>{prev.errors.slice(0,8).map((e:any)=><p key={e.row} className='text-xs text-red-600 mt-1'>Row {e.row}: {e.message}</p>)}</div>}</>}</div>;
}
export function ImportPage({res,onDone}:{res:Resource;onDone:()=>void}){return <div className='panel !p-0'><ImportPanel res={res} onDone={onDone}/></div>;}

// Calendar → Month (appointments): Monday–Sunday grid with week numbers; each visit shows its time and "service - client".
const APPT_DOT:Record<string,string>={pending:'bg-sky-400',confirmed:'bg-sky-400',rescheduled:'bg-sky-400',checked_in:'bg-blue-600',in_progress:'bg-purple-500',completed:'bg-green-500',follow_up:'bg-green-500',cancelled:'bg-slate-300',no_show:'bg-amber-500'};
const hm=(d:Date)=>d.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'});
function ApptMonth({days,month,by,dateField,onOpen,onSlot}:{days:Date[];month:number;by:(day:string)=>Row[];dateField:string;onOpen:(r:Row)=>void;onSlot:(dt:string,doctor?:string)=>void}){
 const [more,setMore]=useState('');const today=iso(new Date());
 // the same appointment popup as the Day and Week views: hold the pointer (or focus) on an appointment to open it
 const [hov,setHov]=useState<{r:Row;rect:DOMRect;start:number}|null>(null);const tmr=useRef<any>(null);
 const showHov=(r:Row,el:HTMLElement,start:number)=>{clearTimeout(tmr.current);tmr.current=setTimeout(()=>setHov({r,rect:rectOf(el),start}),220);};
 const hideHov=()=>{clearTimeout(tmr.current);tmr.current=setTimeout(()=>setHov(null),160);};
 const keepHov=()=>clearTimeout(tmr.current);
 useEffect(()=>()=>clearTimeout(tmr.current),[]);
 const weeks=Array.from({length:Math.ceil(days.length/7)},(_,i)=>days.slice(i*7,i*7+7));
 return <div className='overflow-x-auto rounded-xl border border-slate-200 bg-white'><div className='min-w-[900px]'>
  <div className='grid grid-cols-[48px_repeat(7,1fr)] border-b border-slate-200'><span/>{['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(d=><div key={d} className='border-l border-slate-200 py-4 text-center text-[15px] font-medium text-slate-700'>{d}</div>)}</div>
  {weeks.map((w,wi)=><div key={wi} className='grid grid-cols-[48px_repeat(7,1fr)] border-b border-slate-200 last:border-b-0'>
   <div className='flex justify-center pt-8'><span className={`grid h-8 w-10 place-items-center rounded-md text-[12.5px] font-semibold ${w.some(d=>iso(d)===today)?'bg-[#1E88E5] text-white':'text-slate-500'}`}>W{wi+1}</span></div>
   {w.map(d=>{const key=iso(d);const list=by(key);const out=d.getMonth()!==month;const open=more===key;const shown=open?list:list.slice(0,4);
    return <div key={key} onClick={()=>onSlot(`${key}T10:00`)} className={`min-h-[150px] cursor-pointer border-l border-slate-200 p-1 hover:bg-slate-50/60 ${out?'bg-slate-50/50':''}`}>
     <p className={`mb-1 pr-1.5 text-right text-[14px] ${key===today?'font-bold text-[#1E88E5]':out?'text-slate-300':'text-slate-700'}`}>{d.getDate()}</p>
     <div className={`space-y-1 ${out?'opacity-40':''}`}>{shown.map(r=>{const p=r.payload;const s=new Date(String(p[dateField]));const e=new Date(s.getTime()+(Number(p.duration)||30)*60000);
      const mins=isNaN(+s)?0:s.getHours()*60+s.getMinutes();
      return <button key={r.id} type='button' onClick={ev=>{ev.stopPropagation();clearTimeout(tmr.current);setHov(null);onOpen(r);}} onMouseEnter={ev=>showHov(r,ev.currentTarget,mins)} onMouseLeave={hideHov} onFocus={ev=>showHov(r,ev.currentTarget,mins)} onBlur={hideHov} className={`block w-full rounded-md border border-slate-200 px-1.5 py-1 text-left text-[12.5px] leading-snug hover:border-[#1E88E5] hover:bg-[#F3F9FD] ${['cancelled','no_show'].includes(r.status)?'line-through decoration-slate-400':''}`}>
       <span className='flex items-center gap-1 font-semibold text-slate-800'><span className={`h-1.5 w-1.5 shrink-0 rounded-full ${APPT_DOT[r.status]||'bg-slate-400'}`}/>{isNaN(+s)?'':`${hm(s)} - ${hm(e)}`}</span>
       <span className='line-clamp-2 text-slate-700'>{p.service||'Appointment'} - {p.customer||'—'}</span></button>;})}
      {list.length>4&&<button type='button' onClick={ev=>{ev.stopPropagation();setMore(open?'':key);}} className='w-full rounded px-1.5 py-0.5 text-left text-[12px] font-semibold text-[#1E88E5] hover:underline'>{open?'Show less':`+${list.length-4} more`}</button>}</div></div>;})}
  </div>)}
 </div>{hov&&<HoverCard key={hov.r.id} r={hov.r} rect={hov.rect} start={hov.start} onEnter={keepHov} onLeave={hideHov} onEdit={()=>{const h=hov;clearTimeout(tmr.current);setHov(null);onOpen(h.r);}}/>}</div>;
}
