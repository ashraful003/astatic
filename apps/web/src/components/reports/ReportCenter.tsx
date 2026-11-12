'use client';
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Download,Printer,FileSpreadsheet,FileText,RefreshCw,ChevronDown,ChevronLeft,ChevronRight,Search,SlidersHorizontal,X,BarChart3,CalendarRange} from 'lucide-react';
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
 ['week','This week',()=>{const t=new Date();return [ymd(addD(t,-((t.getDay()+6)%7))),ymd(t)]}],['month','This month',()=>{const t=new Date();return [ymd(new Date(t.getFullYear(),t.getMonth(),1)),ymd(t)]}],
 ['lastmonth','Last month',()=>{const t=new Date();return [ymd(new Date(t.getFullYear(),t.getMonth()-1,1)),ymd(new Date(t.getFullYear(),t.getMonth(),0))]}],['30d','Last 30 days',()=>{const t=new Date();return [ymd(addD(t,-30)),ymd(t)]}],
 ['90d','Last 90 days',()=>{const t=new Date();return [ymd(addD(t,-90)),ymd(t)]}],['year','This year',()=>{const t=new Date();return [ymd(new Date(t.getFullYear(),0,1)),ymd(t)]}],['all','Last 3 years',()=>{const t=new Date();return [ymd(addD(t,-1095)),ymd(t)]}]];
const QUICK=['today','week','month','30d','year'];
const DAYS_REPORTS=['cus-inactive','cus-churn','aut-reactivation'];
const NUM=['money','num','pct'];
const cell=(c:Col,v:any)=>{
 if(v===null||v===undefined||v==='')return '—';
 if(c.type==='money')return money(v);if(c.type==='pct')return `${v}%`;if(c.type==='num')return Number(v).toLocaleString();if(c.type==='date')return fmtDate(v);
 if(Array.isArray(v))return v.join(', ');if(typeof v==='boolean')return v?'Yes':'No';return String(v);
};
const xlsEsc=(s:any)=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function downloadXls(name:string,title:string,cols:Col[],rows:Record<string,any>[]){
 const head=`<Row>${cols.map(c=>`<Cell ss:StyleID="h"><Data ss:Type="String">${xlsEsc(c.label)}</Data></Cell>`).join('')}</Row>`;
 const body=rows.map(r=>`<Row>${cols.map(c=>{const v=r[c.key];const num=NUM.includes(c.type||'')&&v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v));return num?`<Cell><Data ss:Type="Number">${Number(v)}</Data></Cell>`:`<Cell><Data ss:Type="String">${xlsEsc(Array.isArray(v)?v.join(', '):v)}</Data></Cell>`;}).join('')}</Row>`).join('');
 const xml=`<?xml version="1.0" encoding="UTF-8"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="h"><Font ss:Bold="1"/><Interior ss:Color="#F4EFE6" ss:Pattern="Solid"/></Style></Styles><Worksheet ss:Name="${xlsEsc(title.slice(0,28)).replace(/[\\/?*[\]:]/g,' ')}"><Table>${head}${body}</Table></Worksheet></Workbook>`;
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([xml],{type:'application/vnd.ms-excel'}));a.download=name;a.click();URL.revokeObjectURL(a.href);
}
let catalogCache:Cat[]|null=null;let optionsCache:any=null;

const Skeleton=({h}:{h:number})=><div className='rounded-2xl bg-white border border-slate-100 animate-pulse' style={{height:h}}/>;
function Card({title,children,right}:{title?:string;children:React.ReactNode;right?:React.ReactNode}){return <section className='bg-white rounded-2xl border border-slate-100 p-5'>{(title||right)&&<div className='flex items-center justify-between mb-4'><h3 className='font-semibold text-[15px]'>{title}</h3>{right}</div>}{children}</section>;}

/** KPI / statement style reports (Metric | Value | Note): section headers, totals and clean alignment */
function Statement({rows}:{rows:Record<string,any>[]}){
 return <div className='divide-y divide-slate-100'>{rows.map((r,i)=>{
  const section=r.value===''||r.value==='—'&&!r.note&&String(r.metric)===String(r.metric).toUpperCase();const total=!section&&/^[A-Z0-9 &'()\-]{4,}$/.test(String(r.metric));
  if(section)return <div key={i} className='pt-5 pb-2 text-[11px] font-semibold tracking-[.14em] text-gold'>{r.metric}</div>;
  return <div key={i} className={`flex items-baseline gap-4 py-2.5 ${total?'bg-cream/40 -mx-5 px-5 font-semibold':''}`}>
   <div className='flex-1 min-w-0'><p className='text-[14px]'>{r.metric}</p>{r.note&&<p className='text-[12px] text-muted'>{r.note}</p>}</div>
   <p className={`text-[15px] tabular-nums text-right ${total?'font-semibold':'font-medium'}`}>{r.value}</p></div>;})}</div>;
}

export default function ReportCenter({category}:{category:string}){
 const [cats,setCats]=useState<Cat[]|null>(catalogCache);const [opts,setOpts]=useState<any>(optionsCache);const [sel,setSel]=useState('');const [find,setFind]=useState('');
 const [preset,setPreset]=useState('30d');const [from,setFrom]=useState('');const [to,setTo]=useState('');
 const [branch,setBranch]=useState('');const [employee,setEmployee]=useState('');const [doctor,setDoctor]=useState('');const [service,setService]=useState('');const [pkg,setPkg]=useState('');const [q,setQ]=useState('');const [days,setDays]=useState('');
 const [showFilters,setShowFilters]=useState(false);const [menu,setMenu]=useState(false);
 const [data,setData]=useState<Data|null>(null);const [loading,setLoading]=useState(false);const [err,setErr]=useState('');const [sort,setSort]=useState<{k:string;dir:1|-1}|null>(null);const [page,setPage]=useState(1);const [tick,setTick]=useState(0);
 const cat=cats?.find(c=>c.key===category);const rep=cat?.reports.find(r=>r.key===sel);
 useEffect(()=>{if(catalogCache)return;api<any>('/system/reports/catalog').then(r=>{catalogCache=r.categories;setCats(r.categories)}).catch(e=>setErr(e.message));},[]);
 useEffect(()=>{if(optionsCache)return;api<any>('/system/reports/options').then(r=>{optionsCache=r;setOpts(r)}).catch(()=>{});},[]);
 useEffect(()=>{if(!cat)return;const want=new URLSearchParams(window.location.search).get('r');setSel(s=>cat.reports.some(r=>r.key===s)?s:(cat.reports.some(r=>r.key===want)?want!:cat.reports[0]?.key||''));},[cat]);
 // default period follows the chosen report's natural span (e.g. 12 months for yearly reports)
 useEffect(()=>{if(!rep)return;const span=rep.span;const t=new Date();const [f,tt]=span>=1000?PRESETS.find(p=>p[0]==='all')![2]():span>=300?[ymd(addD(t,-365)),ymd(t)]:span>=80?PRESETS.find(p=>p[0]==='90d')![2]():span<=14?[ymd(addD(t,-14)),ymd(t)]:PRESETS.find(p=>p[0]==='30d')![2]();setPreset('auto');setFrom(f);setTo(tt);},[rep?.key]); // eslint-disable-line
 const choose=(p:string)=>{setPreset(p);const pr=PRESETS.find(x=>x[0]===p);if(pr){const [f,t]=pr[2]();setFrom(f);setTo(t);}};
 const run=useCallback(async()=>{
  if(!sel||!from||!to)return;setLoading(true);setErr('');
  const u=new URLSearchParams({from,to});for(const [k,v] of Object.entries({branch,employee,doctor,service,package:pkg,q,days}))if(v)u.set(k,v);
  try{setData(await api<Data>(`/system/reports/run/${sel}?${u}`));setPage(1);setSort(null);}catch(e:any){setErr(e.message);setData(null);}finally{setLoading(false);}
 },[sel,from,to,branch,employee,doctor,service,pkg,q,days]);
 useEffect(()=>{const t=setTimeout(run,300);return()=>clearTimeout(t)},[run,tick]);
 useEffect(()=>{if(sel)window.history.replaceState(null,'',`${window.location.pathname}?r=${sel}`);},[sel]);
 const menuRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{const h=(e:MouseEvent)=>{if(menuRef.current&&!menuRef.current.contains(e.target as Node))setMenu(false)};document.addEventListener('mousedown',h);return()=>document.removeEventListener('mousedown',h);},[]);

 const filters:[string,string,string,(v:string)=>void][]=[['Branch',branch,'branch',setBranch],['Employee',employee,'employee',setEmployee],['Doctor',doctor,'doctor',setDoctor],['Service',service,'service',setService],['Package',pkg,'package',setPkg],['Search',q,'q',setQ],['Inactive days',days,'days',setDays]];
 const active=filters.filter(f=>f[1]);
 const branchName=(id:string)=>opts?.branches?.find((b:any)=>b.id===id)?.name||id;
 const rows=useMemo(()=>{if(!data)return [];if(!sort)return data.rows;const c=data.columns.find(x=>x.key===sort.k);const num=!!c&&NUM.includes(c.type||'');
  return [...data.rows].sort((a,b)=>sort.dir*(num?(Number(a[sort.k])||0)-(Number(b[sort.k])||0):String(a[sort.k]??'').localeCompare(String(b[sort.k]??''),undefined,{numeric:true})));},[data,sort]);
 const PAGE=50,pages=Math.max(1,Math.ceil(rows.length/PAGE));const shown=rows.slice((page-1)*PAGE,page*PAGE);
 const series:Series[]=data?.chart?data.chart.y.map(k=>{const c=data.columns.find(x=>x.key===k);return {key:k,label:c?.label||pretty(k),money:c?.type==='money'};}):[];
 const chartRows=data?.chartData||data?.rows||[];
 const isStatement=!!data&&data.columns.length===3&&data.columns[0].key==='metric'&&data.columns[1].key==='value';
 const filename=(ext:string)=>`revere-${data?.key||'report'}-${from}_${to}.${ext}`;
 const filterText=data?[`Period: ${fmtDate(data.filters.from)} – ${fmtDate(data.filters.to)}`,...['branch','employee','doctor','service','package','q'].filter(k=>data.filters[k]).map(k=>`${k}: ${k==='branch'?branchName(data.filters[k]):data.filters[k]}`)].join(' · '):'';
 const list=cat?.reports.filter(r=>!find||r.title.toLowerCase().includes(find.toLowerCase()))||[];
 const inp='field !py-2 !text-[13px]';

 if(!cats)return <div className='grid gap-4'><Skeleton h={60}/><Skeleton h={300}/></div>;
 if(!cat)return <div className='panel'>This report category is not available for your role.</div>;
 return <div className='flex flex-col lg:flex-row gap-6'>
  {/* report list */}
  <aside className='lg:w-[250px] shrink-0 no-print'>
   <div className='lg:sticky lg:top-[100px]'>
    <p className='text-[11px] font-semibold tracking-[.14em] text-gold mb-2 px-1'>{cat.label.toUpperCase()} · {cat.reports.length}</p>
    <div className='relative mb-2'><Search size={14} className='absolute left-3 top-3 text-muted'/><input aria-label='Find a report' className={`${inp} pl-8`} placeholder='Find a report…' value={find} onChange={e=>setFind(e.target.value)}/></div>
    <label className='sr-only' htmlFor='repsel'>Choose report</label>
    <select id='repsel' className='field lg:hidden' value={sel} onChange={e=>setSel(e.target.value)}>{cat.reports.map(r=><option key={r.key} value={r.key}>{r.title}</option>)}</select>
    <ul className='hidden lg:block max-h-[calc(100vh-240px)] overflow-y-auto pr-1'>{list.map(r=><li key={r.key}><button onClick={()=>setSel(r.key)} aria-current={r.key===sel?'true':undefined} className={`w-full text-left text-[13px] leading-snug px-3 py-2 mb-0.5 rounded-lg border-l-[3px] transition ${r.key===sel?'bg-white border-gold font-semibold text-teal shadow-sm':'border-transparent text-ink/75 hover:bg-white/70'}`}>{r.title}</button></li>)}
     {list.length===0&&<li className='text-[13px] text-muted px-3 py-2'>No report matches.</li>}</ul>
   </div>
  </aside>

  <section className='flex-1 min-w-0'>
   {/* header */}
   <div className='flex flex-wrap items-start justify-between gap-4 mb-5 no-print'>
    <div className='min-w-0'><p className='text-[12px] text-muted'>{cat.label}</p><h2 className='text-[24px] leading-tight font-semibold'>{rep?.title||'Report'}</h2>{rep?.desc&&<p className='text-[13px] text-muted mt-1 max-w-2xl'>{rep.desc}</p>}</div>
    <div className='flex items-center gap-2'>
     <button className='btn-outline !px-3' aria-label='Refresh report' title='Refresh' onClick={()=>setTick(t=>t+1)}><RefreshCw size={15} className={loading?'animate-spin':''}/></button>
     <div className='relative' ref={menuRef}><button className='btn-primary' disabled={!data} aria-haspopup='menu' aria-expanded={menu} onClick={()=>setMenu(m=>!m)}><Download size={15}/> Export <ChevronDown size={14}/></button>
      {menu&&data&&<div role='menu' className='absolute right-0 mt-2 w-52 bg-white border border-slate-200 rounded-xl shadow-xl z-30 py-1.5'>
       {[[FileText,'PDF (print to PDF)',()=>window.print()],[FileSpreadsheet,'Excel (.xls)',()=>downloadXls(filename('xls'),data.title,data.columns,rows)],[Download,'CSV',()=>downloadCsv(filename('csv'),data.columns,rows)],[Printer,'Print',()=>window.print()]].map(([I,l,f]:any)=><button key={l} role='menuitem' className='w-full flex items-center gap-2.5 px-4 py-2 text-[13px] hover:bg-cream/50 text-left' onClick={()=>{setMenu(false);f();}}><I size={15} className='text-teal'/>{l}</button>)}</div>}</div>
    </div>
   </div>

   {/* period + filters */}
   <div className='bg-white rounded-2xl border border-slate-100 p-4 mb-5 no-print'>
    <div className='flex flex-wrap items-center gap-3'>
     <div className='inline-flex bg-slate-100 rounded-xl p-1' role='group' aria-label='Period'>{QUICK.map(k=>{const l=PRESETS.find(p=>p[0]===k)![1];return <button key={k} onClick={()=>choose(k)} aria-pressed={preset===k} className={`px-3 py-1.5 text-[12.5px] rounded-lg transition ${preset===k?'bg-white shadow-sm text-teal font-semibold':'text-muted hover:text-ink'}`}>{l}</button>;})}</div>
     <select aria-label='More periods' className={`${inp} !w-auto`} value={QUICK.includes(preset)?'':preset==='custom'||preset==='auto'?preset:preset} onChange={e=>e.target.value&&choose(e.target.value)}><option value='' disabled>More…</option>{preset==='auto'&&<option value='auto' disabled>Default period</option>}{preset==='custom'&&<option value='custom' disabled>Custom range</option>}{PRESETS.filter(p=>!QUICK.includes(p[0])).map(p=><option key={p[0]} value={p[0]}>{p[1]}</option>)}</select>
     <div className='flex items-center gap-2 text-[13px]'><CalendarRange size={15} className='text-muted'/><input aria-label='From' type='date' className={`${inp} !w-[140px]`} value={from} onChange={e=>{setPreset('custom');setFrom(e.target.value)}}/><span className='text-muted'>→</span><input aria-label='To' type='date' className={`${inp} !w-[140px]`} value={to} onChange={e=>{setPreset('custom');setTo(e.target.value)}}/></div>
     <button className={`btn-outline ml-auto ${showFilters||active.length?'!border-gold !text-teal':''}`} aria-expanded={showFilters} onClick={()=>setShowFilters(s=>!s)}><SlidersHorizontal size={14}/> Filters{active.length>0&&<span className='ml-1 w-5 h-5 rounded-full bg-gold text-white text-[11px] grid place-items-center'>{active.length}</span>}</button>
    </div>
    {showFilters&&<div className='grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4 pt-4 border-t border-slate-100'>
     {opts?.branches?.length>1&&<div><label className='label'>Branch</label><select className={inp} value={branch} onChange={e=>setBranch(e.target.value)}><option value=''>All branches</option>{opts.branches.map((b:any)=><option key={b.id} value={b.id}>{b.name}</option>)}</select></div>}
     <div><label className='label'>Employee</label><select className={inp} value={employee} onChange={e=>setEmployee(e.target.value)}><option value=''>All employees</option>{(opts?.employees||[]).map((x:string)=><option key={x}>{x}</option>)}</select></div>
     <div><label className='label'>Doctor</label><select className={inp} value={doctor} onChange={e=>setDoctor(e.target.value)}><option value=''>All doctors</option>{(opts?.doctors||[]).map((x:string)=><option key={x}>{x}</option>)}</select></div>
     <div><label className='label'>Service</label><select className={inp} value={service} onChange={e=>setService(e.target.value)}><option value=''>All services</option>{(opts?.services||[]).map((x:string)=><option key={x}>{x}</option>)}</select></div>
     <div><label className='label'>Package</label><select className={inp} value={pkg} onChange={e=>setPkg(e.target.value)}><option value=''>All packages</option>{(opts?.packages||[]).map((x:string)=><option key={x}>{x}</option>)}</select></div>
     <div><label className='label'>Keyword</label><div className='relative'><Search size={14} className='absolute left-3 top-3 text-muted'/><input className={`${inp} pl-8`} placeholder='Name, status…' value={q} onChange={e=>setQ(e.target.value)}/></div></div>
     {DAYS_REPORTS.includes(sel)&&<div><label className='label'>Inactive days</label><input type='number' min={7} className={inp} placeholder='90' value={days} onChange={e=>setDays(e.target.value)}/></div>}
    </div>}
    {active.length>0&&<div className='flex flex-wrap gap-2 mt-3'>{active.map(([l,v,k,set])=><span key={k} className='inline-flex items-center gap-1.5 bg-cream text-teal text-[12px] rounded-full pl-3 pr-1.5 py-1'>{l}: <b className='font-semibold'>{k==='branch'?branchName(v):v}</b><button aria-label={`Remove ${l} filter`} className='w-4 h-4 rounded-full hover:bg-white grid place-items-center' onClick={()=>set('')}><X size={11}/></button></span>)}<button className='text-[12px] text-muted underline' onClick={()=>active.forEach(f=>f[3](''))}>Clear all</button></div>}
   </div>

   {err&&<div className='bg-red-50 text-red-700 rounded-xl p-3 text-sm mb-4' role='alert'>{err}</div>}
   {!data&&loading&&<div className='grid gap-4'><div className='grid grid-cols-2 xl:grid-cols-4 gap-4'>{[0,1,2,3].map(i=><Skeleton key={i} h={92}/>)}</div><Skeleton h={300}/><Skeleton h={260}/></div>}

   {data&&<div id='report-print' className={`space-y-5 transition-opacity ${loading?'opacity-50':''}`}>
    <div className='hidden print-only border-b-2 border-[#B89A63] pb-3'><b className='text-xl tracking-[.2em] text-[#17343B]'>REVERE</b> <span className='text-xs'>Aesthetic &amp; Wellness Clinic · Bangladesh</span><div className='text-sm mt-1'>{data.categoryLabel} — <b>{data.title}</b></div><div className='text-xs'>{filterText} · Generated {new Date(data.generatedAt).toLocaleString()}</div></div>
    <p className='text-[12px] text-muted no-print'>{filterText} · {data.rowCount.toLocaleString()} row{data.rowCount===1?'':'s'} · updated {new Date(data.generatedAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</p>

    {data.summary.length>0&&<div className='grid grid-cols-2 xl:grid-cols-4 gap-4'>{data.summary.slice(0,8).map((s,i)=><div key={i} className={`rounded-2xl border p-4 ${i===0?'bg-teal text-white border-teal':'bg-white border-slate-100'}`}>
     <p className={`text-[12.5px] ${i===0?'text-white/70':'text-muted'}`}>{s.label}</p><p className='text-[22px] leading-tight font-semibold mt-1.5 break-words tabular-nums'>{cell({key:'',label:'',type:s.type},s.value)}</p></div>)}</div>}

    {data.chart&&chartRows.length>0&&!isStatement&&<Card title={data.chart.type==='pie'?'Distribution':'Trend & comparison'}>
     {data.chart.type==='pie'?<PieChart data={data.chartData?data.chartData.map((d:any)=>({label:String(d.label),value:Number(d.value)})):data.rows.map(r=>({label:String(r[data.chart!.x]),value:Number(r[data.chart!.y[0]])||0}))} money_={series[0]?.money}/>
      :data.chart.type==='line'?<LineChart rows={chartRows} x={data.chart.x} series={series}/>:<BarChart rows={chartRows} x={data.chart.x} series={series}/>}</Card>}

    <Card title={isStatement?'Statement':'Details'} right={!isStatement&&<span className='text-[12px] text-muted'>{rows.length.toLocaleString()} rows</span>}>
     {isStatement?<Statement rows={data.rows}/>
      :rows.length===0?<div className='py-14 text-center'><BarChart3 className='mx-auto text-gold mb-3' size={30}/><p className='font-medium'>No data for this period</p><p className='text-[13px] text-muted mt-1'>Try a wider date range or clear some filters.</p></div>
      :<><div className='overflow-auto max-h-[68vh] -mx-5 px-5'><table className='w-full min-w-[640px] text-[13px]'><thead className='sticky top-0 z-10'><tr>{data.columns.map(c=><th key={c.key} className={`bg-white ${NUM.includes(c.type||'')?'text-right':'text-left'}`}><button className='inline-flex items-center gap-1 hover:text-teal no-print-btn' onClick={()=>setSort(s=>s?.k===c.key?{k:c.key,dir:s.dir===1?-1:1}:{k:c.key,dir:1})}>{c.label}{sort?.k===c.key&&<span className='text-gold'>{sort.dir===1?'▲':'▼'}</span>}</button></th>)}</tr></thead>
       <tbody>{shown.map((r,i)=><tr key={i} className='hover:bg-cream/30'>{data.columns.map((c,ci)=><td key={c.key} className={`${NUM.includes(c.type||'')?'text-right tabular-nums':''} ${ci===0?'font-medium':''} max-w-[280px] truncate`} title={String(r[c.key]??'')}>{c.type==='status'&&r[c.key]?<Status s={String(r[c.key])}/>:cell(c,r[c.key])}</td>)}</tr>)}</tbody></table></div>
       <div className='flex flex-wrap justify-between items-center gap-3 pt-4 mt-1 border-t border-slate-100 text-[12px] text-muted no-print'><span>{`Showing ${(page-1)*PAGE+1}–${Math.min(page*PAGE,rows.length)} of ${rows.length.toLocaleString()}`}{data.rowCount>=1000?' (first 1,000 rows)':''}</span>
        <div className='flex items-center gap-2'><button className='icon-btn' aria-label='Previous page' disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={16}/></button><span>Page {page} / {pages}</span><button className='icon-btn' aria-label='Next page' disabled={page>=pages} onClick={()=>setPage(p=>p+1)}><ChevronRight size={16}/></button></div></div></>}
    </Card>

    {data.notes.length>0&&<details className='bg-white rounded-2xl border border-slate-100 px-5 py-4 group'><summary className='cursor-pointer text-[14px] font-semibold flex items-center justify-between list-none'>Definitions &amp; assumptions<ChevronDown size={16} className='text-muted group-open:rotate-180 transition'/></summary><ul className='list-disc pl-5 text-[13px] text-muted space-y-1.5 mt-3'>{data.notes.map((n,i)=><li key={i}>{n}</li>)}</ul></details>}
   </div>}
  </section>
 </div>;
}
