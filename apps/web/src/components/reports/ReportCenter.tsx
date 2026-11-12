'use client';
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {Download,Printer,FileSpreadsheet,FileText,RefreshCw,ArrowUpDown,ChevronLeft,ChevronRight,Search} from 'lucide-react';
import {api} from '@/lib/api';
import {money,fmtDate,downloadCsv,pretty} from '@/lib/format';
import {Status} from '../resource/views';
import {BarChart,LineChart,PieChart,Series} from './charts';

type Col={key:string;label:string;type?:string};
type Report={key:string;title:string;desc:string;span:number};
type Cat={key:string;label:string;reports:Report[]};
type Data={key:string;title:string;categoryLabel:string;description:string;filters:any;summary:{label:string;value:any;type?:string}[];chart:{type:'bar'|'line'|'pie';x:string;y:string[]}|null;chartData:any[]|null;columns:Col[];rows:Record<string,any>[];rowCount:number;notes:string[];generatedAt:string};
const ymd=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const addD=(d:Date,k:number)=>{const x=new Date(d);x.setDate(x.getDate()+k);return x;};
const PRESETS:[string,string,()=>[string,string]][]=[
 ['today','Today',()=>{const t=new Date();return [ymd(t),ymd(t)]}],['yesterday','Yesterday',()=>{const t=addD(new Date(),-1);return [ymd(t),ymd(t)]}],
 ['week','This week',()=>{const t=new Date();const s=addD(t,-((t.getDay()+6)%7));return [ymd(s),ymd(t)]}],['month','This month',()=>{const t=new Date();return [ymd(new Date(t.getFullYear(),t.getMonth(),1)),ymd(t)]}],
 ['lastmonth','Last month',()=>{const t=new Date();return [ymd(new Date(t.getFullYear(),t.getMonth()-1,1)),ymd(new Date(t.getFullYear(),t.getMonth(),0))]}],['30d','Last 30 days',()=>{const t=new Date();return [ymd(addD(t,-30)),ymd(t)]}],
 ['90d','Last 90 days',()=>{const t=new Date();return [ymd(addD(t,-90)),ymd(t)]}],['year','This year',()=>{const t=new Date();return [ymd(new Date(t.getFullYear(),0,1)),ymd(t)]}],['all','Last 3 years',()=>{const t=new Date();return [ymd(addD(t,-1095)),ymd(t)]}]];
const DAYS_REPORTS=['cus-inactive','cus-churn','aut-reactivation'];
const cell=(c:Col,v:any)=>{
 if(v===null||v===undefined||v==='')return '—';
 if(c.type==='money')return money(v);if(c.type==='pct')return `${v}%`;if(c.type==='num')return Number(v).toLocaleString();if(c.type==='date')return fmtDate(v);
 if(Array.isArray(v))return v.join(', ');if(typeof v==='boolean')return v?'Yes':'No';return String(v);
};
const xlsEsc=(s:any)=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function downloadXls(name:string,title:string,cols:Col[],rows:Record<string,any>[]){
 const head=`<Row>${cols.map(c=>`<Cell ss:StyleID="h"><Data ss:Type="String">${xlsEsc(c.label)}</Data></Cell>`).join('')}</Row>`;
 const body=rows.map(r=>`<Row>${cols.map(c=>{const v=r[c.key];const num=['money','num','pct'].includes(c.type||'')&&v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v));return num?`<Cell><Data ss:Type="Number">${Number(v)}</Data></Cell>`:`<Cell><Data ss:Type="String">${xlsEsc(Array.isArray(v)?v.join(', '):v)}</Data></Cell>`;}).join('')}</Row>`).join('');
 const xml=`<?xml version="1.0" encoding="UTF-8"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="h"><Font ss:Bold="1"/><Interior ss:Color="#F4EFE6" ss:Pattern="Solid"/></Style></Styles><Worksheet ss:Name="${xlsEsc(title.slice(0,28)).replace(/[\\/?*[\]:]/g,' ')}"><Table>${head}${body}</Table></Worksheet></Workbook>`;
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([xml],{type:'application/vnd.ms-excel'}));a.download=name;a.click();URL.revokeObjectURL(a.href);
}
let catalogCache:Cat[]|null=null;let optionsCache:any=null;

export default function ReportCenter({category}:{category:string}){
 const [cats,setCats]=useState<Cat[]|null>(catalogCache);const [opts,setOpts]=useState<any>(optionsCache);const [sel,setSel]=useState('');
 const [preset,setPreset]=useState('30d');const [from,setFrom]=useState('');const [to,setTo]=useState('');
 const [branch,setBranch]=useState('');const [employee,setEmployee]=useState('');const [doctor,setDoctor]=useState('');const [service,setService]=useState('');const [pkg,setPkg]=useState('');const [q,setQ]=useState('');const [days,setDays]=useState('');
 const [data,setData]=useState<Data|null>(null);const [loading,setLoading]=useState(false);const [err,setErr]=useState('');const [sort,setSort]=useState<{k:string;dir:1|-1}|null>(null);const [page,setPage]=useState(1);const [tick,setTick]=useState(0);
 const cat=cats?.find(c=>c.key===category);const rep=cat?.reports.find(r=>r.key===sel);
 useEffect(()=>{if(catalogCache)return;api<any>('/system/reports/catalog').then(r=>{catalogCache=r.categories;setCats(r.categories)}).catch(e=>setErr(e.message));},[]);
 useEffect(()=>{if(optionsCache)return;api<any>('/system/reports/options').then(r=>{optionsCache=r;setOpts(r)}).catch(()=>{});},[]);
 useEffect(()=>{if(!cat)return;const want=new URLSearchParams(window.location.search).get('r');setSel(s=>cat.reports.some(r=>r.key===s)?s:(cat.reports.some(r=>r.key===want)?want!:cat.reports[0]?.key||''));},[cat]);
 // default period follows the chosen report's natural span (e.g. 12 months for yearly reports) until the user picks a preset
 useEffect(()=>{if(!rep)return;const span=rep.span;const t=new Date();const [f,tt]=span>=1000?PRESETS.find(p=>p[0]==='all')![2]():span>=300?[ymd(addD(t,-365)),ymd(t)]:span>=80?PRESETS.find(p=>p[0]==='90d')![2]():span<=14?[ymd(addD(t,-14)),ymd(t)]:PRESETS.find(p=>p[0]==='30d')![2]();setPreset('auto');setFrom(f);setTo(tt);},[rep?.key]); // eslint-disable-line
 const choose=(p:string)=>{setPreset(p);const pr=PRESETS.find(x=>x[0]===p);if(pr){const [f,t]=pr[2]();setFrom(f);setTo(t);}};
 const run=useCallback(async()=>{
  if(!sel||!from||!to)return;setLoading(true);setErr('');
  const u=new URLSearchParams({from,to});for(const [k,v] of Object.entries({branch,employee,doctor,service,package:pkg,q,days}))if(v)u.set(k,v);
  try{setData(await api<Data>(`/system/reports/run/${sel}?${u}`));setPage(1);setSort(null);}catch(e:any){setErr(e.message);setData(null);}finally{setLoading(false);}
 },[sel,from,to,branch,employee,doctor,service,pkg,q,days]);
 useEffect(()=>{const t=setTimeout(run,300);return()=>clearTimeout(t)},[run,tick]);
 useEffect(()=>{if(sel)window.history.replaceState(null,'',`${window.location.pathname}?r=${sel}`);},[sel]);

 const rows=useMemo(()=>{if(!data)return [];if(!sort)return data.rows;const c=data.columns.find(x=>x.key===sort.k);const num=c&&['money','num','pct'].includes(c.type||'');
  return [...data.rows].sort((a,b)=>sort.dir*(num?(Number(a[sort.k])||0)-(Number(b[sort.k])||0):String(a[sort.k]??'').localeCompare(String(b[sort.k]??''),undefined,{numeric:true})));},[data,sort]);
 const PAGE=50,pages=Math.max(1,Math.ceil(rows.length/PAGE));const shown=rows.slice((page-1)*PAGE,page*PAGE);
 const series:Series[]=data?.chart?data.chart.y.map(k=>{const c=data.columns.find(x=>x.key===k);return {key:k,label:c?.label||pretty(k),money:c?.type==='money'};}):[];
 const chartRows=data?.chartData||data?.rows||[];
 const filename=(ext:string)=>`revere-${data?.key||'report'}-${from}_${to}.${ext}`;
 const filterText=data?[`Period: ${fmtDate(data.filters.from)} – ${fmtDate(data.filters.to)}`,...['branch','employee','doctor','service','package','q'].filter(k=>data.filters[k]).map(k=>`${k}: ${data.filters[k]}`)].join(' · '):'';

 if(!cats)return <div className='panel text-muted'>{err||'Loading reports…'}</div>;
 if(!cat)return <div className='panel'>This report category is not available for your role.</div>;
 const sel$='field !py-2';
 return <div>
  <div className='flex flex-col lg:flex-row gap-5'>
   <aside className='lg:w-[270px] shrink-0 no-print'>
    <div className='panel !p-3'><p className='text-[11px] uppercase tracking-widest text-gold px-2 mb-2'>{cat.label} ({cat.reports.length})</p>
     <label className='sr-only' htmlFor='repsel'>Choose report</label>
     <select id='repsel' className='field lg:hidden' value={sel} onChange={e=>setSel(e.target.value)}>{cat.reports.map(r=><option key={r.key} value={r.key}>{r.title}</option>)}</select>
     <ul className='hidden lg:block max-h-[70vh] overflow-y-auto'>{cat.reports.map(r=><li key={r.key}><button onClick={()=>setSel(r.key)} aria-current={r.key===sel?'true':undefined} className={`w-full text-left text-[13px] px-3 py-2 rounded-lg mb-0.5 ${r.key===sel?'bg-cream text-teal font-semibold':'text-ink/80 hover:bg-slate-50'}`}>{r.title}</button></li>)}</ul></div>
   </aside>
   <section className='flex-1 min-w-0'>
    <div className='panel mb-4 no-print'>
     <div className='flex flex-wrap gap-1.5 mb-3'>{PRESETS.map(([k,l])=><button key={k} onClick={()=>choose(k)} className={`text-xs px-3 py-1.5 rounded-full border ${preset===k?'bg-teal text-white border-teal':'bg-white text-muted border-slate-200'}`}>{l}</button>)}</div>
     <div className='grid sm:grid-cols-2 lg:grid-cols-4 gap-3'>
      <div><label className='label'>From</label><input type='date' className={sel$} value={from} onChange={e=>{setPreset('custom');setFrom(e.target.value)}}/></div>
      <div><label className='label'>To</label><input type='date' className={sel$} value={to} onChange={e=>{setPreset('custom');setTo(e.target.value)}}/></div>
      {opts?.branches?.length>1&&<div><label className='label'>Branch</label><select className={sel$} value={branch} onChange={e=>setBranch(e.target.value)}><option value=''>All branches</option>{opts.branches.map((b:any)=><option key={b.id} value={b.id}>{b.name}</option>)}</select></div>}
      <div><label className='label'>Employee</label><select className={sel$} value={employee} onChange={e=>setEmployee(e.target.value)}><option value=''>All employees</option>{(opts?.employees||[]).map((x:string)=><option key={x}>{x}</option>)}</select></div>
      <div><label className='label'>Doctor</label><select className={sel$} value={doctor} onChange={e=>setDoctor(e.target.value)}><option value=''>All doctors</option>{(opts?.doctors||[]).map((x:string)=><option key={x}>{x}</option>)}</select></div>
      <div><label className='label'>Service</label><select className={sel$} value={service} onChange={e=>setService(e.target.value)}><option value=''>All services</option>{(opts?.services||[]).map((x:string)=><option key={x}>{x}</option>)}</select></div>
      <div><label className='label'>Package</label><select className={sel$} value={pkg} onChange={e=>setPkg(e.target.value)}><option value=''>All packages</option>{(opts?.packages||[]).map((x:string)=><option key={x}>{x}</option>)}</select></div>
      <div><label className='label'>Search</label><div className='relative'><Search size={14} className='absolute left-3 top-3 text-muted'/><input className={`${sel$} pl-8`} placeholder='Name, status, keyword…' value={q} onChange={e=>setQ(e.target.value)}/></div></div>
      {DAYS_REPORTS.includes(sel)&&<div><label className='label'>Inactive days</label><input type='number' min={7} className={sel$} placeholder='90' value={days} onChange={e=>setDays(e.target.value)}/></div>}
     </div>
     <div className='flex flex-wrap gap-2 mt-4'><button className='btn-primary' onClick={()=>setTick(t=>t+1)}><RefreshCw size={14}/> Generate</button>
      <button className='btn-outline' disabled={!data} onClick={()=>window.print()}><FileText size={14}/> Export PDF</button>
      <button className='btn-outline' disabled={!data} onClick={()=>data&&downloadXls(filename('xls'),data.title,data.columns,rows)}><FileSpreadsheet size={14}/> Export Excel</button>
      <button className='btn-outline' disabled={!data} onClick={()=>data&&downloadCsv(filename('csv'),data.columns,rows)}><Download size={14}/> CSV</button>
      <button className='btn-outline' disabled={!data} onClick={()=>window.print()}><Printer size={14}/> Print</button>
      {(branch||employee||doctor||service||pkg||q||days)&&<button className='btn-outline' onClick={()=>{setBranch('');setEmployee('');setDoctor('');setService('');setPkg('');setQ('');setDays('')}}>Clear filters</button>}</div>
    </div>
    {err&&<div className='bg-red-50 text-red-700 rounded-xl p-3 text-sm mb-4' role='alert'>{err}</div>}
    {loading&&!data&&<div className='panel text-muted'>Generating report…</div>}
    {data&&<div id='report-print' className={loading?'opacity-60 transition':''}>
     <div className='hidden print-only mb-4 border-b-2 border-[#B89A63] pb-3'><b className='text-xl tracking-[.2em] text-[#17343B]'>REVERE</b> <span className='text-xs'>Aesthetic &amp; Wellness Clinic · Bangladesh</span><div className='text-sm mt-1'>{data.categoryLabel} — <b>{data.title}</b></div><div className='text-xs'>{filterText} · Generated {new Date(data.generatedAt).toLocaleString()}</div></div>
     <div className='mb-4'><p className='text-xs uppercase tracking-widest text-gold no-print'>{data.categoryLabel}</p><h2 className='text-xl font-semibold no-print'>{data.title}</h2><p className='text-xs text-muted no-print'>{filterText} · {data.rowCount} row{data.rowCount===1?'':'s'} · generated {new Date(data.generatedAt).toLocaleTimeString()}</p>{data.description&&<p className='text-xs text-muted mt-1 no-print'>{data.description}</p>}</div>
     {data.summary.length>0&&<div className='grid grid-cols-2 xl:grid-cols-4 gap-3 mb-4'>{data.summary.map((s,i)=><div className='stat' key={i}><span>{s.label}</span><b className='!text-lg break-words'>{cell({key:'',label:'',type:s.type},s.value)}</b></div>)}</div>}
     {data.chart&&chartRows.length>0&&<div className='panel mb-4'><h3 className='font-semibold text-sm mb-3'>{data.chart.type==='pie'?'Distribution':'Chart'}</h3>
      {data.chart.type==='pie'?<PieChart data={data.chartData?data.chartData.map((d:any)=>({label:String(d.label),value:Number(d.value)})):data.rows.map(r=>({label:String(r[data.chart!.x]),value:Number(r[data.chart!.y[0]])||0}))} money_={series[0]?.money}/>
       :data.chart.type==='line'?<LineChart rows={chartRows} x={data.chart.x} series={series}/>:<BarChart rows={chartRows} x={data.chart.x} series={series}/>}</div>}
     <div className='panel'><div className='overflow-x-auto'><table className='w-full min-w-[640px]'><thead><tr>{data.columns.map(c=><th key={c.key} className={['money','num','pct'].includes(c.type||'')?'text-right':'text-left'}><button className='inline-flex items-center gap-1 no-print-btn' onClick={()=>setSort(s=>s?.k===c.key?{k:c.key,dir:s.dir===1?-1:1}:{k:c.key,dir:1})}>{c.label}<ArrowUpDown size={10} className={sort?.k===c.key?'text-gold':'opacity-30'}/></button></th>)}</tr></thead>
      <tbody>{shown.length===0?<tr><td colSpan={data.columns.length} className='text-center text-muted py-12'>No data for this report in the selected period and filters.</td></tr>:shown.map((r,i)=><tr key={i} className='hover:bg-slate-50/60'>{data.columns.map(c=><td key={c.key} className={`${['money','num','pct'].includes(c.type||'')?'text-right tabular-nums':''} max-w-[260px] truncate`} title={String(r[c.key]??'')}>{c.type==='status'&&r[c.key]?<Status s={String(r[c.key])}/>:cell(c,r[c.key])}</td>)}</tr>)}</tbody></table></div>
      <div className='flex justify-between items-center pt-4 text-xs text-muted no-print'><span>{rows.length?`Showing ${(page-1)*PAGE+1}–${Math.min(page*PAGE,rows.length)} of ${rows.length}`:'0 rows'}{data.rowCount>=1000?' (first 1,000 rows)':''}</span><div className='flex items-center gap-2'><button className='icon-btn' aria-label='Previous page' disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={16}/></button>Page {page} / {pages}<button className='icon-btn' aria-label='Next page' disabled={page>=pages} onClick={()=>setPage(p=>p+1)}><ChevronRight size={16}/></button></div></div></div>
     {data.notes.length>0&&<div className='panel mt-4'><h4 className='font-semibold text-sm mb-2'>Definitions &amp; notes</h4><ul className='list-disc pl-5 text-xs text-muted space-y-1'>{data.notes.map((n,i)=><li key={i}>{n}</li>)}</ul></div>}
    </div>}
   </section>
  </div></div>;
}
