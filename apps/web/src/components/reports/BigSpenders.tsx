'use client';
// Big Spender report (Pabau-style): pick a period and a segment (client, service, category, employee,
// payment method or location); a pie of the biggest and a ranked list with amount and share.
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {CalendarDays,ChevronDown,ChevronRight,Download,PieChart,Printer,Search,Table2,Users,Wallet,Crown,Layers} from 'lucide-react';
import {api} from '@/lib/api';
import {downloadCsv} from '@/lib/format';

type RowT={label:string;value:number;count:number;share:number};
type Data={from:string;to:string;segment:string;total:number;count:number;rows:RowT[]};
const SEG:[string,string][]=[['client','Client'],['service','Service'],['category','Category'],['employee','Employee'],['method','Payment method'],['location','Location']];
// eight categorical hues in fixed order (validated palette); everything after the eighth folds into Other
const HUES=['#2a78d6','#eb6834','#1baf7a','#eda100','#e87ba4','#008300','#6250d6','#e34948'];const OTHER='#b8bcc4';
const ymd=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const back=(n:number)=>ymd(new Date(Date.now()-n*864e5));
const PRESETS:[string,string,()=>[string,string]][]=[['30d','Last 30 days',()=>[back(30),ymd(new Date())]],['90d','Last 90 days',()=>[back(90),ymd(new Date())]],['month','This month',()=>[ymd(new Date()).slice(0,8)+'01',ymd(new Date())]],['year','This year',()=>[ymd(new Date()).slice(0,5)+'01-01',ymd(new Date())]],['12m','Last 12 months',()=>[back(364),ymd(new Date())]],['all','All time',()=>['2000-01-01',ymd(new Date())]]];
const bdt=(v:number)=>`BDT ${v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const fmt=(s:string)=>new Date(s+'T00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});

export default function BigSpenders(){
 const sp=useSearchParams();
 const [seg,setSeg]=useState(()=>SEG.some(s=>s[0]===sp.get('segment'))?String(sp.get('segment')):'client');
 const [preset,setPreset]=useState('12m');const [from,setFrom]=useState(()=>back(364));const [to,setTo]=useState(()=>ymd(new Date()));
 const [d,setD]=useState<Data|null>(null);const [err,setErr]=useState('');const [busy,setBusy]=useState(false);
 const [q,setQ]=useState('');const [top,setTop]=useState(0);const [view,setView]=useState<'pie'|'table'>('pie');const [hi,setHi]=useState<number|null>(null);const [tip,setTip]=useState<{x:number;y:number}|null>(null);const [rangeOpen,setRangeOpen]=useState(false);
 const load=useCallback(async()=>{setBusy(true);setErr('');try{setD(await api<Data>(`/system/reports/big-spenders?segment=${seg}&from=${from}&to=${to}`));}catch(e:any){setErr(e.message);setD(null);}finally{setBusy(false);}},[seg,from,to]);
 useEffect(()=>{load();window.history.replaceState(null,'',`${window.location.pathname}?segment=${seg}`);},[load,seg]);
 useEffect(()=>{if(!rangeOpen)return;const c=()=>setRangeOpen(false);window.addEventListener('click',c);return()=>window.removeEventListener('click',c);},[rangeOpen]);
 const rows=useMemo(()=>(d?.rows||[]).map((r,i)=>({...r,rank:i,color:i<HUES.length?HUES[i]:OTHER})),[d]);
 const list=useMemo(()=>{const w=q.trim().toLowerCase();const l=rows.filter(r=>!w||r.label.toLowerCase().includes(w));return top?l.slice(0,top):l;},[rows,q,top]);
 // pie: the eight biggest, then one Other slice
 const slices=useMemo(()=>{const pos=rows.filter(r=>r.value>0);const head=pos.slice(0,HUES.length);const rest=pos.slice(HUES.length);const other=rest.reduce((s,r)=>s+r.value,0);
  return [...head.map(r=>({label:r.label,value:r.value,color:r.color,share:r.share,count:r.count})),...(other>0?[{label:`Other (${rest.length})`,value:other,color:OTHER,share:d?.total?Math.round(other/d.total*1000)/10:0,count:rest.reduce((s,r)=>s+r.count,0)}]:[])];},[rows,d]);
 const sum=slices.reduce((s,x)=>s+x.value,0);
 const arcs=useMemo(()=>{let a=-Math.PI/2;return slices.map(s=>{const t=sum?s.value/sum*Math.PI*2:0;const a0=a,a1=a+t;a=a1;const R=150,cx=170,cy=170;const large=t>Math.PI?1:0;
  const p=t>=Math.PI*2-1e-6?`M ${cx} ${cy-R} A ${R} ${R} 0 1 1 ${cx-0.01} ${cy-R} Z`:`M ${cx} ${cy} L ${cx+R*Math.cos(a0)} ${cy+R*Math.sin(a0)} A ${R} ${R} 0 ${large} 1 ${cx+R*Math.cos(a1)} ${cy+R*Math.sin(a1)} Z`;return {...s,path:p,mid:(a0+a1)/2};});},[slices,sum]);
 const segLabel=SEG.find(s=>s[0]===seg)?.[1]||'Client';
 const choose=(k:string)=>{setPreset(k);const p=PRESETS.find(x=>x[0]===k);if(p){const [f,t]=p[2]();setFrom(f);setTo(t);}setRangeOpen(false);};
 const csv=()=>{if(!d)return;downloadCsv(`big-spenders-${seg}-${from}-to-${to}.csv`,[{key:'rank',label:'Rank'},{key:'label',label:segLabel},{key:'value',label:'Amount (BDT)'},{key:'share',label:'Share %'},{key:'count',label:seg==='client'||seg==='location'?'Invoices':seg==='method'?'Payments':'Items'}],list.map(r=>({rank:r.rank+1,label:r.label,value:r.value,share:r.share,count:r.count})));};
 const linkFor=(label:string)=>seg==='client'?`/module/patients/patient-list?q=${encodeURIComponent(label)}`:seg==='service'?`/module/services?q=${encodeURIComponent(label)}`:'';
 const top1=rows[0];const avg=d&&d.count?d.total/d.count:0;
 const H=hi===null?null:slices[hi];

 return <div className='mx-auto max-w-[1220px]'>
  <div className='no-print mb-5 flex flex-wrap items-end gap-3'>
   <div><nav aria-label='Breadcrumb' className='flex items-center gap-1.5 text-[14px] text-slate-600'><Link href='/analytics' className='hover:text-[#1976D2]'>Analytics</Link><ChevronRight size={14}/><Link href='/analytics' className='hover:text-[#1976D2]'>Reports</Link></nav><h2 className='mt-1 text-[30px] font-semibold text-slate-900'>Big Spender Report</h2><p className='text-[14px] text-slate-500'>Who and what brought in the most money, {fmt(from)} – {fmt(to)}.</p></div>
   <div className='ml-auto flex flex-wrap items-center gap-2'>
    <button type='button' disabled={!d} onClick={csv} className='inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[14.5px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50'><Download size={16}/> Export CSV</button>
    <button type='button' disabled={!d} onClick={()=>window.print()} className='inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[14.5px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50'>Print <Printer size={16} className='text-slate-500'/></button>
    <button type='button' onClick={load} disabled={busy} className='h-11 rounded-xl bg-[#1976D2] px-6 text-[15px] font-semibold text-white hover:brightness-110 disabled:opacity-70'>{busy?'Running…':'Run'}</button></div>
  </div>
  <div className='no-print mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4'>
   <div className='relative'><button type='button' aria-haspopup='menu' aria-expanded={rangeOpen} onClick={e=>{e.stopPropagation();setRangeOpen(v=>!v);}} className='inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[14.5px] text-slate-800 hover:bg-slate-50'><CalendarDays size={16}/>{preset==='custom'?`${fmt(from)} – ${fmt(to)}`:PRESETS.find(p=>p[0]===preset)?.[1]}<ChevronDown size={15} className='text-slate-500'/></button>
    {rangeOpen&&<div role='menu' onClick={e=>e.stopPropagation()} className='absolute left-0 top-full z-30 mt-1 w-72 rounded-xl border border-slate-200 bg-white py-1 shadow-xl'>{PRESETS.map(([k,l])=><button key={k} type='button' role='menuitemradio' aria-checked={preset===k} onClick={()=>choose(k)} className={`block w-full px-4 py-2 text-left text-[14px] hover:bg-slate-50 ${preset===k?'font-semibold text-[#1565C0]':'text-slate-700'}`}>{l}</button>)}
     <div className='border-t border-slate-100 px-4 py-2.5'><p className='mb-1.5 text-[12px] font-semibold uppercase tracking-wider text-slate-500'>Custom dates</p><div className='grid grid-cols-2 gap-2'><input aria-label='From date' type='date' max={to} className='h-9 rounded-lg border border-slate-200 px-2 text-[13px]' value={from} onChange={e=>{if(e.target.value){setFrom(e.target.value);setPreset('custom');}}}/><input aria-label='To date' type='date' min={from} max={ymd(new Date())} className='h-9 rounded-lg border border-slate-200 px-2 text-[13px]' value={to} onChange={e=>{if(e.target.value){setTo(e.target.value);setPreset('custom');}}}/></div></div></div>}</div>
   <label className='inline-flex items-center gap-3 text-[14.5px] font-medium text-[#3D6FA8]'>Segment By<span className='relative'><select data-native aria-label='Segment by' value={seg} onChange={e=>setSeg(e.target.value)} className='h-11 w-[240px] appearance-none rounded-xl border border-slate-200 bg-white pl-4 pr-9 text-[15px] font-medium text-slate-900'>{SEG.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select><ChevronDown size={16} className='pointer-events-none absolute right-3 top-3.5 text-slate-500'/></span></label>
   <label className='relative block w-[220px]'><Search size={15} className='pointer-events-none absolute left-3.5 top-3.5 text-slate-400'/><input aria-label={`Search ${segLabel.toLowerCase()}`} placeholder={`Search ${segLabel.toLowerCase()}…`} value={q} onChange={e=>setQ(e.target.value)} className='h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-[14.5px] outline-none focus:border-[#1976D2]'/></label>
   <label className='inline-flex items-center gap-2 text-[14px] text-slate-600'>Show<select data-native aria-label='How many to show' value={top} onChange={e=>setTop(Number(e.target.value))} className='h-11 rounded-xl border border-slate-200 bg-white px-3 text-[14.5px] text-slate-900'><option value={0}>All</option><option value={10}>Top 10</option><option value={20}>Top 20</option><option value={50}>Top 50</option></select></label>
   <div className='ml-auto inline-flex rounded-xl bg-[#EEF3F8] p-1' role='tablist' aria-label='View'>{([['pie','Chart',PieChart],['table','Table',Table2]] as const).map(([k,l,I])=><button key={k} type='button' role='tab' aria-selected={view===k} onClick={()=>setView(k)} className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-[14px] font-medium ${view===k?'bg-white text-slate-900 shadow-sm':'text-slate-600'}`}><I size={15}/>{l}</button>)}</div>
  </div>
  {err&&<p role='alert' className='mb-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-700'>{err}</p>}
  {!d?(!err&&<div className='h-[520px] animate-pulse rounded-2xl bg-white'/>):<>
   <div className='mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>{([[<Wallet key='a' size={17}/>,bdt(d.total),'Total spend'],[<Users key='b' size={17}/>,String(d.count),`${segLabel}${seg==='client'?'s':''} with spend`],[<Layers key='c' size={17}/>,bdt(avg),`Average per ${segLabel.toLowerCase()}`],[<Crown key='d' size={17}/>,top1?`${top1.share}%`:'—',top1?`Top: ${top1.label}`:'No spend yet']] as [React.ReactNode,string,string][]).map(([ic,v,l])=><div key={l} className='rounded-2xl border border-slate-200 bg-white px-5 py-5'><div className='flex items-center gap-3'><span className='grid h-9 w-9 place-items-center rounded-full bg-[#EEF3F8] text-[#3D5A80]'>{ic}</span><p className='truncate text-[22px] font-semibold tabular-nums text-slate-900'>{v}</p></div><p className='mt-2 truncate text-[14px] text-slate-600'>{l}</p></div>)}</div>
   <section className='rounded-2xl border border-slate-200 bg-white p-6' aria-label={`Spend by ${segLabel.toLowerCase()}`}>
    {!rows.length?<p className='py-16 text-center text-[15px] text-slate-500'>No sales in this period. Choose a longer date range.</p>
    :view==='pie'?<div className='grid items-start gap-8 lg:grid-cols-[380px_1fr]'>
      <div className='relative mx-auto' onMouseLeave={()=>{setHi(null);setTip(null);}}>
       <svg viewBox='0 0 340 340' className='h-[340px] w-[340px]' role='img' aria-label={`Pie chart of spend by ${segLabel.toLowerCase()}: ${slices.map(s=>`${s.label} ${s.share}%`).join(', ')}`}>
        {arcs.map((a,i)=><path key={a.label} d={a.path} fill={a.color} stroke='#fff' strokeWidth='2' opacity={hi===null||hi===i?1:0.35} onMouseMove={e=>{const r=(e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();setHi(i);setTip({x:e.clientX-r.left,y:e.clientY-r.top});}} style={{cursor:'pointer',transition:'opacity .15s'}}/>)}</svg>
       {H&&tip&&<div className='pointer-events-none absolute z-10 min-w-[170px] rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xl' style={{left:Math.min(tip.x+14,220),top:tip.y+14}}><p className='text-[14px] font-semibold text-slate-900'>{H.label}</p><p className='mt-1 text-[14px] tabular-nums text-slate-700'>{bdt(H.value)}</p><p className='text-[12.5px] text-slate-500'>{H.share}% of total</p></div>}
      </div>
      <ul className='max-h-[460px] divide-y divide-slate-100 overflow-y-auto pr-1'>{list.map(r=>{const i=r.rank<HUES.length?r.rank:(slices.length-1);const lk=linkFor(r.label);return <li key={r.label} onMouseEnter={()=>{setHi(i);setTip(null);}} onMouseLeave={()=>setHi(null)} className={`grid grid-cols-[1fr_auto_64px] items-center gap-4 py-2.5 text-[14.5px] ${hi===i?'bg-slate-50':''}`}>
       <span className='flex min-w-0 items-center gap-3'><span className='h-3 w-3 shrink-0 rounded-full' style={{background:r.color}} aria-hidden/>{lk?<Link href={lk} className='truncate text-slate-800 hover:text-[#1976D2] hover:underline'>{r.label}</Link>:<span className='truncate text-slate-800'>{r.label}</span>}</span>
       <span className='text-right font-semibold tabular-nums text-slate-900'>{bdt(r.value)}</span><span className='text-right tabular-nums text-slate-600'>{r.share}%</span></li>;})}
       {!list.length&&<li className='py-8 text-center text-[14px] text-slate-500'>No {segLabel.toLowerCase()} matches “{q}”.</li>}</ul>
     </div>
    :<div className='overflow-x-auto'><table className='plain w-full min-w-[640px] text-left text-[14.5px]'><thead><tr><th className='w-14'>#</th><th>{segLabel}</th><th className='text-right'>Amount</th><th className='text-right'>Share</th><th className='text-right'>{seg==='client'||seg==='location'?'Invoices':seg==='method'?'Payments':'Items'}</th></tr></thead>
      <tbody>{list.map(r=>{const lk=linkFor(r.label);return <tr key={r.label} className='border-t border-slate-100'><td className='py-2.5 text-slate-500'>{r.rank+1}</td><td><span className='inline-flex items-center gap-2.5'><span className='h-3 w-3 rounded-full' style={{background:r.color}}/>{lk?<Link href={lk} className='hover:text-[#1976D2] hover:underline'>{r.label}</Link>:r.label}</span></td><td className='text-right font-semibold tabular-nums'>{bdt(r.value)}</td><td className='text-right tabular-nums'>{r.share}%</td><td className='text-right tabular-nums'>{r.count}</td></tr>;})}</tbody></table></div>}
    <p className='mt-4 text-[12.5px] text-slate-500'>{seg==='method'?'From verified payments, less refunds.':'From finalised invoices (drafts and cancelled bills are left out).'} The eight biggest get their own colour; the rest share grey as “Other”.</p>
   </section></>}
 </div>;
}
