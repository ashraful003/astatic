'use client';
// Inventory → Stock (Pabau-style overview): item counts, a 30-day stock movement line and where
// purchase orders stand. Every figure comes from the clinic database.
import React,{useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {AlertCircle,LayoutGrid,TrendingDown,Truck} from 'lucide-react';
import {api} from '@/lib/api';
import {fmtDate} from '@/lib/format';

type Day={date:string;count:number;in:number;out:number};
type Data={today:string;from:string;items:{all:number;out:number;low:number;arriving:number;lastCount:string;blocked:number};movements:{total:number;days:Day[]};orders:{open:number;processing:number;sent:number;received:number;complete:number;itemsReceived30:number;spend30:number}|null};
const short=(d:string)=>new Date(d+'T00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});
const tk=(v:number)=>`৳${v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}`;

export default function StockOverview(){
 const [d,setD]=useState<Data|null>(null);const [err,setErr]=useState('');const [span,setSpan]=useState(30);
 useEffect(()=>{let live=true;api<Data>(`/system/stock/overview?days=${span}`).then(x=>{if(live)setD(x);}).catch(e=>{if(live)setErr(e.message);});return()=>{live=false;};},[span]);
 const Span=<div className='flex justify-end'><div role='group' aria-label='Period' className='inline-flex rounded-xl bg-slate-100/70 p-1'>{[7,30,90].map(x=><button key={x} type='button' aria-pressed={span===x} onClick={()=>setSpan(x)} className={`rounded-lg px-3.5 py-1.5 text-[14px] ${span===x?'bg-white font-semibold text-slate-900 shadow-sm':'text-slate-600 hover:text-slate-900'}`}>{x} days</button>)}</div></div>;
 if(err)return <p role='alert' className='rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-700'>{err}</p>;
 if(!d)return <div className='grid gap-4'><div className='grid gap-4 md:grid-cols-4'>{[0,1,2,3].map(i=><div key={i} className='h-36 animate-pulse rounded-2xl bg-white'/>)}</div><div className='h-[420px] animate-pulse rounded-2xl bg-white'/></div>;
 const it=d.items;
 const Kpi=({title,value,icon,sub,link,href,tone}:{title:string;value:number;icon:React.ReactNode;sub?:React.ReactNode;link?:string;href?:string;tone?:string})=><div className='flex min-h-[150px] flex-col rounded-2xl border border-slate-200 bg-white p-5'>
  <div className='flex items-start justify-between gap-2'><p className='text-[14.5px] font-medium text-slate-800'>{title}</p><span className={`grid h-9 w-9 place-items-center rounded-lg ${tone||'bg-[#EEF5FD] text-[#1E88E5]'}`}>{icon}</span></div>
  <p className='mt-2 text-[30px] font-semibold tabular-nums text-slate-900'>{value.toLocaleString()}</p>
  {sub&&<p className='text-[13.5px] text-slate-600'>{sub}</p>}
  {link&&href&&<Link href={href} className='mt-auto pt-2 text-[14px] font-medium text-[#1976D2] hover:underline'>{link}</Link>}</div>;
 const o=d.orders;
 return <div className='space-y-4'>
  {Span}
  <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
   <Kpi title='All items' value={it.all} icon={<LayoutGrid size={18}/>} sub={it.lastCount?`Last stock count adjustment on ${fmtDate(it.lastCount)}`:'No stock count recorded yet'} link='View items' href='/module/products/product-list'/>
   <Kpi title='Out of stock' value={it.out} icon={<AlertCircle size={18}/>} tone={it.out?'bg-red-50 text-red-600':undefined} link='View report' href='/module/reports/reports?r=inv-low'/>
   <Kpi title='Low stock' value={it.low} icon={<TrendingDown size={18}/>} tone={it.low?'bg-amber-50 text-amber-700':undefined} link='Build an order' href='/module/products/low-stock'/>
   <Kpi title='Arriving soon' value={it.arriving} icon={<Truck size={18}/>} sub='Ordered, due within 14 days' link='View orders' href='/module/suppliers/purchase-orders'/>
  </div>
  <div className='grid gap-4 xl:grid-cols-[1fr_360px]'>
   <section className='rounded-2xl border border-slate-200 bg-white p-5' aria-label='Stock movements, last 30 days'>
    <div className='flex items-start justify-between'><div><h3 className='text-[16px] font-semibold text-slate-900'>Stock movements</h3><p className='mt-1 text-[28px] font-semibold tabular-nums text-slate-900'>{d.movements.total.toLocaleString()}</p></div><p className='text-[14px] text-slate-600'>Last {span} days</p></div>
    <Line days={d.movements.days}/>
    <details className='mt-2 text-[13px] text-slate-600'><summary className='cursor-pointer text-[#1976D2]'>Show as table</summary>
     <div className='mt-2 max-h-56 overflow-y-auto'><table className='plain w-full text-left'><thead><tr><th>Date</th><th className='text-right'>Movements</th><th className='text-right'>Units in</th><th className='text-right'>Units out</th></tr></thead><tbody>{d.movements.days.map(x=><tr key={x.date} className='border-t border-slate-100'><td className='py-1.5'>{fmtDate(x.date)}</td><td className='text-right tabular-nums'>{x.count}</td><td className='text-right tabular-nums'>{x.in}</td><td className='text-right tabular-nums'>{x.out}</td></tr>)}</tbody></table></div></details>
   </section>
   <section className='flex flex-col rounded-2xl border border-slate-200 bg-white p-5' aria-label='Purchase orders'>
    <div className='flex items-center justify-between'><h3 className='text-[17px] font-semibold text-slate-900'>Purchase orders</h3><Link href='/module/suppliers/purchase-orders' className='text-[13.5px] text-slate-500 hover:text-[#1976D2]'>All orders</Link></div>
    {!o?<p className='mt-4 text-[14px] text-slate-500'>Your role cannot see purchase orders.</p>:<>
     <dl className='mt-3 divide-y divide-slate-100 text-[15px]'>{([['Open',o.open],['Processing',o.processing],['Sent',o.sent],['Received',o.received],['Complete',o.complete],[`Items received (Last ${span} days)`,o.itemsReceived30]] as [string,number][]).map(([l,v])=><div key={l} className='flex items-center justify-between py-3'><dt className='text-slate-700'>{l}</dt><dd className='font-semibold tabular-nums text-slate-900'>{v.toLocaleString()}</dd></div>)}
      <div className='flex items-center justify-between py-3'><dt className='font-semibold text-slate-900'>Total spend (Last {span} days)</dt><dd className='font-semibold tabular-nums text-slate-900'>{tk(o.spend30)}</dd></div></dl>
     <Link href='/module/suppliers/purchase-orders' className='mt-auto pt-3 text-right text-[14px] font-medium text-[#1976D2] hover:underline'>View all orders</Link></>}
   </section>
  </div>
 </div>;
}

// one series, so no legend: the card title names it. Hover shows that day's numbers.
function Line({days}:{days:Day[]}){
 const W=760,H=300,P={l:34,r:12,t:16,b:30};const box=useRef<SVGSVGElement>(null);const [hi,setHi]=useState<number|null>(null);
 const max=Math.max(10,...days.map(x=>x.count));const top=Math.ceil(max/10)*10;
 const x=(i:number)=>P.l+i*(W-P.l-P.r)/Math.max(1,days.length-1);const y=(v:number)=>H-P.b-v/top*(H-P.t-P.b);
 const path=useMemo(()=>days.map((p,i)=>`${i?'L':'M'}${x(i).toFixed(1)},${y(p.count).toFixed(1)}`).join(''),[days,top]);// eslint-disable-line react-hooks/exhaustive-deps
 const ticks=Array.from({length:top/10+1},(_,i)=>i*10).filter(v=>v>0);
 const move=(e:React.MouseEvent)=>{const r=box.current!.getBoundingClientRect();const px=(e.clientX-r.left)/r.width*W;const i=Math.round((px-P.l)/((W-P.l-P.r)/Math.max(1,days.length-1)));setHi(Math.max(0,Math.min(days.length-1,i)));};
 const h=hi===null?null:days[hi];
 return <div className='relative mt-2'>
  <svg ref={box} viewBox={`0 0 ${W} ${H}`} className='w-full' role='img' aria-label={`Stock movements per day over the last 30 days, highest ${max}`} onMouseMove={move} onMouseLeave={()=>setHi(null)}>
   {ticks.map(v=><g key={v}><line x1={P.l} x2={W-P.r} y1={y(v)} y2={y(v)} stroke='#E6ECF1'/><text x={P.l-8} y={y(v)+4} textAnchor='end' fontSize='12' fill='#6B7A86'>{v}</text></g>)}
   <line x1={P.l} x2={W-P.r} y1={H-P.b} y2={H-P.b} stroke='#E6ECF1'/>
   {days.map((p,i)=>i%6===0||i===days.length-1?<text key={p.date} x={x(i)} y={H-8} textAnchor={i===0?'start':i===days.length-1?'end':'middle'} fontSize='12' fill='#6B7A86'>{short(p.date)}</text>:null)}
   <path d={path} fill='none' stroke='#11807A' strokeWidth='2' strokeLinejoin='round' strokeLinecap='round'/>
   {h&&hi!==null&&<g><line x1={x(hi)} x2={x(hi)} y1={P.t} y2={H-P.b} stroke='#94A3B8' strokeDasharray='3 3'/><circle cx={x(hi)} cy={y(h.count)} r='5' fill='#11807A' stroke='#fff' strokeWidth='2'/></g>}
  </svg>
  {h&&hi!==null&&<div className='pointer-events-none absolute -translate-x-1/2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[12.5px] shadow-lg' style={{left:`${x(hi)/W*100}%`,top:8}}>
   <p className='font-semibold text-slate-900'>{fmtDate(h.date)}</p><p className='text-slate-700'><b className='tabular-nums'>{h.count}</b> movement{h.count===1?'':'s'}</p><p className='text-slate-500'>{h.in} in · {h.out} out</p></div>}
 </div>;
}
