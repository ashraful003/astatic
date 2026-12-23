'use client';
// Home → Report: pick a week (Saturday to Friday), a month or a year and see what the clinic did in it: sales, money
// taken, new clients, finished visits, no-shows and package sessions, each against the same span of the period before.
// A tile chooses what the chart shows; a day in the chart opens that day's End of Day report, a month opens the month.
// Every figure is worked out on the server from the clinic database (GET /system/home-report).
import React from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {ArrowDownRight,ArrowRight,ArrowUpRight,BarChart3,CalendarDays,ChevronLeft,ChevronRight,Minus,Table2} from 'lucide-react';
import {api} from '@/lib/api';
import {useAuth} from '../AuthProvider';

type Period='week'|'month'|'year';
type MetricKey='sales'|'payments'|'newClients'|'visits'|'noShows'|'sessions';
type Fig=Record<MetricKey,number|null>&{invoices:number|null;refunds:number|null;completion:number|null};
type Point=Record<MetricKey,number|null>&{key:string;from:string;to:string;future:boolean};
type Data={period:Period;from:string;to:string;upTo:string;today:string;previous:{from:string;to:string;upTo:string};firstDay:string;figures:Fig;before:Fig;series:Point[];
 top:{by:'sales'|'visits';rows:{name:string;count:number;amount:number}[];total:number};can:{money:boolean;clients:boolean;visits:boolean;packages:boolean}};

const PERIODS:{key:Period;label:string}[]=[{key:'week',label:'Week'},{key:'month',label:'Month'},{key:'year',label:'Year'}];
const METRICS:{key:MetricKey;label:string;money?:boolean;upIsGood:boolean}[]=[
 {key:'sales',label:'Sales',money:true,upIsGood:true},{key:'payments',label:'Money taken',money:true,upIsGood:true},{key:'newClients',label:'New clients',upIsGood:true},
 {key:'visits',label:'Visits completed',upIsGood:true},{key:'noShows',label:'No-shows',upIsGood:false},{key:'sessions',label:'Package sessions used',upIsGood:true}];
const BAR='#1976D2',BAR_ON='#0D5BAE';

// taka with two decimals, as on the End of Day report, so the two always read the same
const tk=(v:number)=>`${v<0?'-':''}৳${Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const whole=(v:number)=>v.toLocaleString('en-US');
const show=(m:{money?:boolean},v:number)=>m.money?tk(v):whole(v);
// axis ticks: in full below 10,000, short above it
const tick=(v:number,isMoney?:boolean)=>`${isMoney?'৳':''}${v>=1e6?`${+(v/1e6).toFixed(1)}M`:v>=1e4?`${+(v/1e3).toFixed(1)}K`:whole(v)}`;
const niceStep=(max:number)=>{const raw=Math.max(max,1)/4;const p=10**Math.floor(Math.log10(raw));const f=raw/p;return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*p;};

const day=(s:string)=>new Date(`${s}T00:00:00`);
const ymd=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const addDays=(s:string,k:number)=>{const d=day(s);d.setDate(d.getDate()+k);return ymd(d);};
const f=(s:string,o:Intl.DateTimeFormatOptions)=>day(s).toLocaleDateString('en-GB',o);
/** 19 – 25 Dec 2026, 27 Dec 2026 – 2 Jan 2027, 1 – 23 Nov */
function span(from:string,to:string,withYear:boolean){
 const a=day(from),b=day(to);const sameYear=a.getFullYear()===b.getFullYear();const yr=withYear||!sameYear?` ${b.getFullYear()}`:'';
 if(from===to)return `${f(from,{day:'numeric',month:'short'})}${yr}`;
 if(sameYear&&a.getMonth()===b.getMonth())return `${a.getDate()} – ${f(to,{day:'numeric',month:'short'})}${yr}`;
 return `${f(from,{day:'numeric',month:'short',...(sameYear?{}:{year:'numeric'})})} – ${f(to,{day:'numeric',month:'short'})}${yr}`;
}
const title=(p:Period,from:string,to:string)=>p==='week'?span(from,to,true):p==='month'?f(from,{month:'long',year:'numeric'}):from.slice(0,4);
function compareText(d:Data){const p=d.previous;const thisYear=Number(d.today.slice(0,4));
 if(p.upTo===p.to)return d.period==='week'?span(p.from,p.to,Number(p.to.slice(0,4))!==thisYear):d.period==='month'?f(p.from,{month:'long',...(Number(p.from.slice(0,4))!==thisYear?{year:'numeric'}:{})}):p.from.slice(0,4);
 return span(p.from,p.upTo,d.period==='year'||Number(p.upTo.slice(0,4))!==thisYear);}
const bucketName=(p:Period,pt:Point)=>p==='year'?f(pt.from,{month:'long',year:'numeric'}):f(pt.from,{weekday:'short',day:'numeric',month:'short'});
const bucketTick=(p:Period,pt:Point)=>p==='year'?f(pt.from,{month:'short'}):p==='week'?f(pt.from,{weekday:'short',day:'numeric'}):String(day(pt.from).getDate());

function useWidth(){const ref=React.useRef<HTMLDivElement>(null);const [w,setW]=React.useState(0);
 React.useEffect(()=>{const el=ref.current;if(!el)return;const ro=new ResizeObserver(e=>setW(Math.floor(e[0].contentRect.width)));ro.observe(el);setW(el.clientWidth);return()=>ro.disconnect();},[]);
 return [ref,w] as const;}

export default function HomeReport(){
 const {user,savePrefs}=useAuth();const router=useRouter();
 const [period,setPeriod]=React.useState<Period>(()=>{const p=user?.preferences?.homeReport;return p==='week'||p==='year'?p:'month';});
 const [date,setDate]=React.useState('');// empty = the period holding today
 const [d,setD]=React.useState<Data|null>(null);const [busy,setBusy]=React.useState(true);const [err,setErr]=React.useState('');
 const [metric,setMetric]=React.useState<MetricKey|''>('');const [table,setTable]=React.useState(false);
 React.useEffect(()=>{let live=true;setBusy(true);
  api<Data>(`/system/home-report?period=${period}${date?`&date=${date}`:''}`).then(x=>{if(!live)return;setD(x);setErr('');}).catch(e=>{if(live)setErr(e.message);}).finally(()=>{if(live)setBusy(false);});
  return()=>{live=false;};},[period,date]);
 const choose=(p:Period)=>{if(p===period)return;setPeriod(p);setDate('');savePrefs({homeReport:p});};

 const card='rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]';
 const allowed=d?METRICS.filter(m=>d.figures[m.key]!==null):[];
 const active=allowed.find(m=>m.key===metric)||allowed[0];
 const current=!!d&&d.upTo===d.today;const canNext=!!d&&d.to<d.today;
 const go=(k:number)=>{if(!d)return;setDate(k<0?d.previous.from:addDays(d.to,1));};
 const years=d?Array.from({length:Number(d.today.slice(0,4))-Number(d.firstDay.slice(0,4))+1},(_,i)=>Number(d.today.slice(0,4))-i):[];
 const nav='grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30';

 return <section className={`${card} mb-5 p-5 sm:p-6`} aria-labelledby='home-report'>
  {/* one row of controls above the figures: what kind of period, which one */}
  <div className='flex flex-wrap items-center gap-3'>
   <div className='mr-auto'><h3 id='home-report' className='text-[16px] font-semibold text-slate-900'>Report</h3><p className='text-[13px] text-slate-500'>A week, a month or a year at a glance, against the period before.</p></div>
   <div role='radiogroup' aria-label='Report by' className='inline-flex rounded-xl bg-slate-100 p-1'>
    {PERIODS.map(p=><button key={p.key} type='button' role='radio' aria-checked={period===p.key} onClick={()=>choose(p.key)} className={`h-9 rounded-lg px-4 text-[14px] font-semibold transition ${period===p.key?'bg-white text-[#1976D2] shadow-sm':'text-slate-600 hover:text-slate-900'}`}>{p.label}</button>)}</div>
   <div className='flex items-center rounded-xl border border-slate-200 bg-white px-1'>
    <button type='button' aria-label={`Previous ${period}`} disabled={!d} onClick={()=>go(-1)} className={nav}><ChevronLeft size={17}/></button>
    <label className='relative inline-flex h-10 min-w-[150px] cursor-pointer items-center justify-center gap-2 px-2 text-[14px] font-semibold text-slate-800'>
     <CalendarDays size={15} className='shrink-0 text-slate-500'/><span className='whitespace-nowrap'>{d?title(period,d.from,d.to):'…'}</span>
     {d&&(period==='year'
      ?<select data-native aria-label='Choose the year' value={d.from.slice(0,4)} onChange={e=>setDate(`${e.target.value}-01-01`)} className='absolute inset-0 cursor-pointer opacity-0'>{years.map(y=><option key={y} value={y}>{y}</option>)}</select>
      :period==='month'
      ?<input type='month' data-native aria-label='Choose the month' max={d.today.slice(0,7)} value={d.from.slice(0,7)} onChange={e=>{if(e.target.value)setDate(`${e.target.value}-01`);}} className='absolute inset-0 cursor-pointer opacity-0'/>
      :<input type='date' data-native aria-label='Choose a day in the week' max={d.today} value={d.from} onChange={e=>{if(e.target.value)setDate(e.target.value);}} className='absolute inset-0 cursor-pointer opacity-0'/>)}
    </label>
    <button type='button' aria-label={`Next ${period}`} disabled={!canNext} onClick={()=>go(1)} className={nav}><ChevronRight size={17}/></button></div>
   {d&&!current&&<button type='button' onClick={()=>setDate('')} className='h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-[14px] font-medium text-slate-700 hover:bg-slate-50'>This {period}</button>}
  </div>

  {err&&<p role='alert' className='mt-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-700'>{err}</p>}
  {!d?(!err&&<div className='mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3' aria-busy='true'>{Array.from({length:6},(_,i)=><div key={i} className='h-[104px] animate-pulse rounded-xl bg-slate-100'/>)}</div>)
  :<div className={busy?'opacity-60 transition-opacity':'transition-opacity'} aria-busy={busy}>
   <p className='mt-4 text-[13px] text-slate-500'>{current&&d.upTo<d.to?<>Up to today, <b className='font-semibold text-slate-700'>{span(d.from,d.upTo,false)}</b>. </>:null}Changes are against <b className='font-semibold text-slate-700'>{compareText(d)}</b>.</p>
   {/* the figures; each one chooses what the chart below shows */}
   <div className='mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>{allowed.map(m=>{const v=d.figures[m.key] as number,b=d.before[m.key] as number;const on=active?.key===m.key;
    const extra=m.key==='sales'&&d.figures.invoices!==null?`${whole(d.figures.invoices)} invoice${d.figures.invoices===1?'':'s'}`:m.key==='payments'&&d.figures.refunds?`after ${tk(d.figures.refunds)} refunded`:m.key==='visits'&&d.figures.completion!==null?`${d.figures.completion}% of bookings`:'';
    return <button key={m.key} type='button' aria-pressed={on} onClick={()=>setMetric(m.key)} className={`rounded-xl border px-4 py-3.5 text-left transition ${on?'border-[#1976D2] bg-[#F4F8FD] ring-1 ring-[#1976D2]':'border-slate-200 bg-white hover:border-slate-300'}`}>
     <span className='block text-[13px] font-medium text-slate-600'>{m.label}</span>
     <span className='mt-1 block text-[22px] font-semibold leading-tight text-slate-900'>{show(m,v)}</span>
     <span className='mt-1 flex flex-wrap items-center gap-x-2 text-[12.5px]'><Change m={m} v={v} b={b}/>{extra&&<span className='text-slate-500'>· {extra}</span>}</span></button>;})}</div>

   {active&&<div className='mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]'>
    <div className='min-w-0 rounded-xl border border-slate-200 p-4'>
     <div className='mb-2 flex flex-wrap items-center gap-2'><p className='mr-auto text-[14px] font-semibold text-slate-800'>{active.label} by {period==='year'?'month':'day'}</p>
      <button type='button' onClick={()=>setTable(t=>!t)} aria-pressed={table} className='inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-[12.5px] font-medium text-slate-600 hover:bg-slate-50'>{table?<><BarChart3 size={14}/>Chart</>:<><Table2 size={14}/>Table</>}</button></div>
     {table?<ReportTable d={d} m={active}/>:<Bars d={d} m={active} onPick={pt=>{if(period==='year'){setPeriod('month');setDate(pt.from);}else if(d.can.money)router.push(`/eod/report?date=${pt.from}`);}}/>}
     <p className='mt-1 text-[12px] text-slate-500'>{period==='year'?'Choose a month to see its days.':d.can.money?'Choose a day to open its End of Day report.':''}</p>
    </div>
    <Top d={d}/>
   </div>}
   <div className='mt-4 flex flex-wrap items-center justify-end gap-x-5 gap-y-2 text-[13.5px] font-semibold'>
    {d.can.money&&<Link href={`/eod/report?date=${d.upTo}`} className='text-[#1976D2] hover:underline'>End of Day, {f(d.upTo,{day:'numeric',month:'short'})}</Link>}
    <Link href='/analytics' className='inline-flex items-center gap-1.5 text-[#1976D2] hover:underline'>All reports <ArrowRight size={14}/></Link></div>
  </div>}
 </section>;
}

/** +12% vs the period before; green when the change is good, red when it is not, with an arrow so colour is never alone */
function Change({m,v,b}:{m:{upIsGood:boolean;money?:boolean};v:number;b:number}){
 if(v===b)return <span className='inline-flex items-center gap-0.5 text-slate-500'><Minus size={13}/>No change</span>;
 const up=v>b;const good=up===m.upIsGood;const cls=good?'text-emerald-700':'text-red-600';const I=up?ArrowUpRight:ArrowDownRight;
 const text=b===0?'Up from 0':`${up?'+':''}${Math.round((v-b)/Math.abs(b)*100)}%`;
 return <span className={`inline-flex items-center gap-0.5 font-semibold ${cls}`} title={`Before: ${m.money?tk(b):whole(b)}`}><I size={14}/>{text}<span className='sr-only'>{good?' (better)':' (worse)'}</span></span>;
}

function Bars({d,m,onPick}:{d:Data;m:{key:MetricKey;label:string;money?:boolean};onPick:(pt:Point)=>void}){
 const [ref,w]=useWidth();const [on,setOn]=React.useState<number|null>(null);
 const pts=d.series;const vals=pts.map(p=>p.future?0:Math.max(0,Number(p[m.key])||0));const step=niceStep(Math.max(...vals));const top=step*4;
 const H=230,T=14,B=30,L=m.money?62:38,R=8;const pw=Math.max(0,w-L-R),ph=H-T-B;const slot=pts.length?pw/pts.length:0;const bw=Math.max(2,Math.min(24,slot-2));
 const y=(v:number)=>T+ph-(v/top)*ph;const every=Math.max(1,Math.ceil(34/Math.max(slot,1)));
 const pick=on!==null?pts[on]:null;
 return <div ref={ref} className='relative'>
  {w>0&&<svg width={w} height={H} role='img' aria-label={`${m.label} by ${d.period==='year'?'month':'day'}`} className='block' onPointerLeave={()=>setOn(null)}>
   {[0,1,2,3,4].map(i=><g key={i}><line x1={L} x2={w-R} y1={y(step*i)} y2={y(step*i)} stroke={i===0?'#D5DCE3':'#EEF1F4'} strokeWidth={1}/><text x={L-8} y={y(step*i)+4} fontSize={11} textAnchor='end' fill='#64748B'>{tick(step*i,m.money)}</text></g>)}
   {pts.map((p,i)=>{const v=vals[i];const x=L+i*slot+(slot-bw)/2;const h=(v/top)*ph;const r=Math.min(4,bw/2,h);const base=T+ph;
    return <g key={p.key}>
     {v>0&&<path d={`M${x},${base}V${base-h+r}Q${x},${base-h} ${x+r},${base-h}H${x+bw-r}Q${x+bw},${base-h} ${x+bw},${base-h+r}V${base}Z`} fill={on===i?BAR_ON:BAR}/>}
     {i%every===0&&<text x={L+i*slot+slot/2} y={H-10} fontSize={11} textAnchor='middle' fill={p.future?'#A0AEC0':'#475569'}>{bucketTick(d.period,p)}</text>}
     {/* the whole column is the hover and click target, bigger than the bar */}
     {!p.future&&<rect x={L+i*slot} y={T} width={slot} height={ph} fill='transparent' tabIndex={0} role='button' aria-label={`${bucketName(d.period,p)}: ${show(m,v)}`} className='cursor-pointer outline-none focus-visible:fill-slate-100'
      onPointerEnter={()=>setOn(i)} onFocus={()=>setOn(i)} onBlur={()=>setOn(null)} onClick={()=>onPick(p)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onPick(p);}}}/>}
    </g>;})}
  </svg>}
  {pick&&on!==null&&<div role='status' className='pointer-events-none absolute z-10 -translate-x-1/2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-center shadow-lg' style={{left:Math.min(Math.max(L+on*slot+slot/2,70),w-70),top:Math.max(0,y(vals[on])-64)}}>
   <b className='block text-[14px] font-semibold text-slate-900'>{show(m,vals[on])}</b><span className='block whitespace-nowrap text-[12px] text-slate-500'>{bucketName(d.period,pick)}</span></div>}
  {vals.every(v=>!v)&&<p className='pointer-events-none absolute inset-x-0 top-[40%] text-center text-[13px] text-slate-500'>Nothing recorded in this {d.period}.</p>}
 </div>;
}

function ReportTable({d,m}:{d:Data;m:{key:MetricKey;label:string;money?:boolean}}){
 const rows=d.series.filter(p=>!p.future);
 return <div className='max-h-[230px] overflow-y-auto'><table className='w-full text-[13.5px]'><thead className='sticky top-0 bg-white'><tr className='text-left text-[11.5px] uppercase tracking-wide text-slate-500'><th className='py-1.5 font-semibold'>{d.period==='year'?'Month':'Day'}</th><th className='py-1.5 text-right font-semibold'>{m.label}</th></tr></thead>
  <tbody>{rows.map(p=><tr key={p.key} className='border-t border-slate-100'><td className='py-1.5 text-slate-700'>{bucketName(d.period,p)}</td><td className='py-1.5 text-right font-medium text-slate-900'>{show(m,Number(p[m.key])||0)}</td></tr>)}
   <tr className='border-t-2 border-slate-200'><td className='py-1.5 font-semibold text-slate-900'>Total</td><td className='py-1.5 text-right font-semibold text-slate-900'>{show(m,Number(d.figures[m.key])||0)}</td></tr></tbody></table></div>;
}

function Top({d}:{d:Data}){
 const money=d.top.by==='sales';const rows=d.top.rows;const max=Math.max(1,...rows.map(r=>money?r.amount:r.count));
 return <div className='rounded-xl border border-slate-200 p-4'><p className='text-[14px] font-semibold text-slate-800'>Top services</p><p className='mb-3 text-[12px] text-slate-500'>{money?'By sales in this period':'By visits completed in this period'}</p>
  {!rows.length?<p className='py-6 text-center text-[13px] text-slate-500'>No services in this {d.period}.</p>
  :<ol className='space-y-3'>{rows.map(r=>{const v=money?r.amount:r.count;return <li key={r.name}>
    <div className='flex items-baseline justify-between gap-3 text-[13.5px]'><span className='min-w-0 truncate font-medium text-slate-800'>{r.name}</span><span className='shrink-0 font-semibold text-slate-900'>{money?tk(r.amount):whole(r.count)}</span></div>
    <div className='mt-1 flex items-center gap-2'><span className='h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100'><span className='block h-full rounded-full' style={{width:`${v/max*100}%`,background:BAR}}/></span><span className='w-16 shrink-0 text-right text-[11.5px] text-slate-500'>{money?`${whole(r.count)} sold`:`${d.top.total?Math.round(r.count/d.top.total*100):0}%`}</span></div></li>;})}</ol>}
 </div>;
}
