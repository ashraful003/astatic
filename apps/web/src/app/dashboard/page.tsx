'use client';
import {useEffect,useMemo,useState} from 'react';import Link from 'next/link';
import {Plus,UserPlus,HeartPulse,CalendarDays,BarChart3,ChevronRight,AlertCircle,Package,Wallet,CalendarX,TrendingUp,TrendingDown,Minus,Banknote,Receipt,Users,PhoneCall,CalendarCheck,Sparkles,CalendarRange} from 'lucide-react';
import Shell from '@/components/Shell';import MyWork from '@/components/MyWork';import DoctorPortal from '@/components/DoctorPortal';import {api} from '@/lib/api';import {useMeta} from '@/lib/meta';import {useAuth} from '@/components/AuthProvider';import {money,pretty,tone,fmtDate} from '@/lib/format';
import {BarChart,LineChart,PieChart} from '@/components/reports/charts';
import {useLive} from '@/lib/live';

const greet=()=>{const h=new Date().getHours();return h<12?'Good morning':h<17?'Good afternoon':'Good evening';};
const ymd=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const addD=(d:Date,k:number)=>{const x=new Date(d);x.setDate(x.getDate()+k);return x;};
const PERIODS:[string,string][]=[['today','Today'],['7d','Last 7 days'],['month','This month'],['30d','Last 30 days'],['year','This year'],['custom','Custom range']];
const range=(p:string,cf:string,ct:string):[string,string]=>{const t=new Date();switch(p){case 'today':return [ymd(t),ymd(t)];case '7d':return [ymd(addD(t,-6)),ymd(t)];case 'month':return [ymd(new Date(t.getFullYear(),t.getMonth(),1)),ymd(t)];case 'year':return [ymd(new Date(t.getFullYear(),0,1)),ymd(t)];case 'custom':return [cf||ymd(addD(t,-29)),ct||ymd(t)];default:return [ymd(addD(t,-29)),ymd(t)];}};
const prevRange=(f:string,t:string):[string,string]=>{const a=new Date(f+'T00:00:00'),b=new Date(t+'T00:00:00');const n=Math.round((b.getTime()-a.getTime())/864e5)+1;return [ymd(addD(a,-n)),ymd(addD(a,-1))];};
const num=(v:any)=>{const m=String(v??'').replace(/[,\s]/g,'').match(/-?\d+(\.\d+)?/);return m?Number(m[0]):0;};
const Skeleton=({h=88}:{h?:number})=><div className='rounded-2xl bg-white border border-slate-100 animate-pulse' style={{height:h}}/>;

type Overall=Record<string,number>;
const toOverall=(r:any):Overall=>{const o:Overall={};for(const x of (r?.rows||[]))o[String(x.metric)]=num(x.value);return o;};
const pick=(o:Overall|null,k:string)=>{if(!o)return 0;const key=Object.keys(o).find(x=>x.toLowerCase().startsWith(k.toLowerCase()));return key?o[key]:0;};

function Delta({now,before,good='up'}:{now:number;before:number;good?:'up'|'down'}){
 if(!before&&!now)return <span className='text-[12px] text-muted inline-flex items-center gap-1'><Minus size={12}/> no change</span>;
 if(!before)return <span className='text-[12px] text-muted'>new this period</span>;
 const pct=Math.round(((now-before)/Math.abs(before))*100);if(pct===0)return <span className='text-[12px] text-muted inline-flex items-center gap-1'><Minus size={12}/> same as before</span>;
 const up=pct>0;const ok=(good==='up')===up;
 return <span className={`text-[12px] font-medium inline-flex items-center gap-1 ${ok?'text-green-700':'text-red-600'}`}>{up?<TrendingUp size={13}/>:<TrendingDown size={13}/>}{up?'+':''}{pct}% <span className='font-normal text-muted'>vs previous</span></span>;
}

function Section({title,hint,href,link,children}:{title:string;hint?:string;href?:string;link?:string;children:React.ReactNode}){
 return <section className='bg-white rounded-2xl border border-slate-100 p-5'><div className='flex items-start justify-between gap-3 mb-4'><div><h3 className='font-semibold'>{title}</h3>{hint&&<p className='text-[12px] text-muted mt-0.5'>{hint}</p>}</div>{href&&<Link className='text-[13px] text-teal inline-flex items-center gap-0.5 hover:underline shrink-0' href={href}>{link||'Open'} <ChevronRight size={14}/></Link>}</div>{children}</section>;
}

function ClinicDashboard(){
 const meta=useMeta();const {user}=useAuth();
 const [period,setPeriod]=useState('30d');const [cf,setCf]=useState('');const [ct,setCt]=useState('');
 const [now,setNow]=useState<Overall|null>(null);const [before,setBefore]=useState<Overall|null>(null);
 const [trend,setTrend]=useState<any>(null);const [src,setSrc]=useState<any>(null);const [svc,setSvc]=useState<any>(null);const [apt,setApt]=useState<any>(null);
 const [d,setD]=useState<any>(null);const [error,setError]=useState('');const [busy,setBusy]=useState(true);
 const [from,to]=useMemo(()=>range(period,cf,ct),[period,cf,ct]);
 const [pf,pt]=useMemo(()=>prevRange(from,to),[from,to]);
 const canReports=meta.can('expenses','view'); // the money cards and profit story are for accounts-level roles

 const [live,setLive]=useState(0);useLive(()=>setLive(x=>x+1),60000);
 useEffect(()=>{api<any>('/system/dashboard?scope=org').then(setD).catch(e=>setError(e.message));},[live]);
 useEffect(()=>{
  if(!canReports||from>to)return;let live=true;setBusy(prev=>now===null?true:prev); // refreshes after the first load happen quietly
  const run=(k:string,f:string,t:string)=>api<any>(`/system/reports/run/${k}?from=${f}&to=${t}`).catch(()=>null);
  Promise.all([run('exec-overall',from,to),run('exec-overall',pf,pt),run('sal-daily',from,to),run('lead-source',from,to),run('exec-top-services',from,to),run('apt-daily',from,to)]).then(([a,b,t,s,v,p])=>{
   if(!live)return;setNow(a?toOverall(a):null);setBefore(b?toOverall(b):null);setTrend(t);setSrc(s);setSvc(v);setApt(p);setBusy(false);});
  return()=>{live=false;};
 },[from,to,pf,pt,canReports,live]);

 const k=d?.kpis;const loaded=!busy||!canReports;
 const rev=pick(now,'Revenue'),col=pick(now,'Collected'),exp=pick(now,'Expenses'),net=pick(now,'Net profit');
 const prev={rev:pick(before,'Revenue'),col:pick(before,'Collected'),exp:pick(before,'Expenses'),net:pick(before,'Net profit')};
 const collectRate=rev>0?Math.min(100,Math.round(col/rev*100)):0;
 const leads=pick(now,'New leads'),conv=pick(now,'Lead conversion'),appts=pick(now,'Appointments'),newCus=pick(now,'New customers'),noShow=pick(now,'No-show');
 const money4:[string,string,number,number,any,string,'up'|'down'][]=[
  ['Revenue','Billed to customers',rev,prev.rev,Receipt,'#17343B','up'],['Collected','Cash received',col,prev.col,Banknote,'#2F855A','up'],['Expenses','Money spent',exp,prev.exp,Wallet,'#B7791F','down'],['Profit','Collected minus expenses',net,prev.net,TrendingUp,net>=0?'#2F855A':'#C53030','up']];
 const ops:[string,string,number|string,number,any,string,'up'|'down'][]=[
  ['New leads','People who enquired',leads,leads&&before?pick(before,'New leads'):0,PhoneCall,'#6B46C1','up'],['Appointments','Booked in this period',appts,pick(before,'Appointments'),CalendarCheck,'#1F6F8B','up'],['New customers','First-time customers',newCus,pick(before,'New customers'),Users,'#B83280','up'],['Lead conversion',`${noShow}% no-show`,`${conv}%`,pick(before,'Lead conversion'),Sparkles,'#C05621','up']];

 // plain-language summary so the owner understands the period in one read
 const insights:string[]=[];
 if(now){
  if(rev>0)insights.push(`You billed ${money(rev)} and collected ${money(col)} (${collectRate}%).`);else insights.push('No sales recorded in this period.');
  if(prev.rev>0&&rev>0){const p=Math.round((rev-prev.rev)/prev.rev*100);insights.push(`Revenue is ${p>=0?'up':'down'} ${Math.abs(p)}% compared with the previous period.`);}
  if(net<0)insights.push(`Expenses are higher than cash collected by ${money(Math.abs(net))}.`);else if(rev>0)insights.push(`You are ${money(net)} in profit.`);
  if(k?.overdueTasks>0)insights.push(`${k.overdueTasks} follow-up${k.overdueTasks===1?' is':'s are'} overdue.`);
 }
 const attention:[string,number|string|undefined,any,string,boolean][]=[
  ['Overdue follow-ups',k?.overdueTasks,AlertCircle,'/module/tasks/overdue-tasks',true],['Low-stock products',k?.lowStock,Package,'/module/products/low-stock',true],['Packages expiring soon',k?.expiringPackages,CalendarX,'/module/packages/expiring-packages',false],['Unpaid balances',k?money(k.outstanding):undefined,Wallet,'/module/invoices/invoice-list',false]];
 const quick:[string,string,any,string][]=[['Add lead','/module/leads/lead-list?new=1',UserPlus,'leads'],['Book appointment','/module/appointments/appointment-list?new=1',CalendarDays,'appointments'],['Add patient','/module/patients/patient-list?new=1',HeartPulse,'patients']];
 const stages=(d?.stages||[]) as {stage:string;count:number}[];const maxStage=Math.max(1,...stages.map(s=>s.count));
 const aptTotals=apt?.summary?Object.fromEntries(apt.summary.map((s:any)=>[String(s.label).replace(/^Total /,''),Number(s.value)||0])):{};
 const aptPie=[['Completed',aptTotals['Completed']],['Confirmed',aptTotals['Confirmed']],['Cancelled',aptTotals['Cancelled']],['No-show',aptTotals['No-show']]].map(([label,value])=>({label:String(label),value:Number(value)||0})).filter(x=>x.value>0);
 const srcRows=(src?.rows||[]).slice(0,6);const svcRows=(svc?.rows||[]).slice(0,6);
 const trendRows=(trend?.rows||[]);
 const lbl=period==='custom'?`${fmtDate(from)} – ${fmtDate(to)}`:`${fmtDate(from)}${from===to?'':` – ${fmtDate(to)}`}`;
 const card=([label,hint,v,b,I,c,good]:any,isMoney:boolean)=><div key={label} className='bg-white rounded-2xl border border-slate-100 p-5'>
  <div className='flex items-center gap-2.5 mb-3'><span className='w-9 h-9 rounded-xl grid place-items-center' style={{background:`${c}1a`,color:c}}><I size={17}/></span><div><p className='text-[13px] font-medium leading-tight'>{label}</p><p className='text-[11.5px] text-muted'>{hint}</p></div></div>
  <p className='text-[26px] leading-tight font-semibold tabular-nums break-words' style={label==='Profit'&&Number(v)<0?{color:'#C53030'}:undefined}>{typeof v==='string'?v:isMoney?money(v):Number(v).toLocaleString()}</p>
  <div className='mt-1.5'>{canReports&&before?<Delta now={typeof v==='string'?num(v):Number(v)} before={b} good={good}/>:null}</div></div>;

 return <Shell title='Dashboard'>
  <div className='flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-5'>
   <div><p className='text-[13px] text-muted'>{new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</p>
    <h2 className='text-2xl font-semibold mt-0.5'>{greet()}{user?.name?`, ${user.name.split(' ')[0]}`:''}</h2></div>
   <div className='flex flex-wrap items-center gap-2'>
    {quick.filter(q=>meta.can(q[3],'create')).map(([l,h,I],i)=><Link key={l} href={h} className={i===0?'btn-primary':'btn-outline'}>{i===0?<Plus size={15}/>:<I size={14}/>}{l}</Link>)}
    {canReports&&<Link href='/module/reports' className='btn-outline'><BarChart3 size={14}/> All reports</Link>}</div></div>

  {error&&<div role='alert' className='bg-red-50 text-red-700 rounded-xl p-3 text-sm mb-4'>{error}</div>}

  {canReports&&<div className='bg-white rounded-2xl border border-slate-100 p-3 mb-5 flex flex-wrap items-center gap-2'>
   <CalendarRange size={16} className='text-muted ml-1'/>
   <div className='inline-flex bg-slate-100 rounded-xl p-1' role='group' aria-label='Period'>{PERIODS.filter(p=>p[0]!=='custom').map(([k,l])=><button key={k} onClick={()=>setPeriod(k)} aria-pressed={period===k} className={`px-3 py-1.5 text-[12.5px] rounded-lg transition ${period===k?'bg-white shadow-sm text-teal font-semibold':'text-muted hover:text-ink'}`}>{l}</button>)}
    <button onClick={()=>{setPeriod('custom');if(!cf){setCf(from);setCt(to);}}} aria-pressed={period==='custom'} className={`px-3 py-1.5 text-[12.5px] rounded-lg transition ${period==='custom'?'bg-white shadow-sm text-teal font-semibold':'text-muted hover:text-ink'}`}>Custom</button></div>
   {period==='custom'&&<div className='flex items-center gap-2'><input aria-label='From' type='date' className='field !py-1.5 !text-[13px] !w-[140px]' value={cf} onChange={e=>setCf(e.target.value)}/><span className='text-muted'>→</span><input aria-label='To' type='date' className='field !py-1.5 !text-[13px] !w-[140px]' value={ct} onChange={e=>setCt(e.target.value)}/></div>}
   <span className='ml-auto text-[12.5px] text-muted'>Showing <b className='text-ink'>{lbl}</b> · compared with {fmtDate(pf)} – {fmtDate(pt)}</span></div>}

  {canReports&&<>
   <div className='rounded-2xl bg-teal text-white p-5 mb-5'>
    <p className='text-[11px] tracking-[.14em] font-semibold text-gold mb-2'>AT A GLANCE</p>
    {!now?<div className='h-10 rounded bg-white/10 animate-pulse'/>:<p className='text-[15px] leading-relaxed text-white/90'>{insights.join(' ')}</p>}</div>

   <div className='grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-4'>{!loaded||!now?[0,1,2,3].map(i=><Skeleton key={i} h={130}/>):money4.map(m=>card(m,true))}</div>
   <div className='grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6'>{!loaded||!now?[0,1,2,3].map(i=><Skeleton key={i} h={130}/>):ops.map(m=>card(m,false))}</div>

   <div className='grid xl:grid-cols-3 gap-5 mb-5'>
    <div className='xl:col-span-2'><Section title='Sales and cash collected' hint='Day by day. The gap between the lines is money still to collect.' href='/module/reports?r=sal-daily' link='Full report'>
     {busy&&!trend?<Skeleton h={260}/>:trendRows.length===0?<p className='text-sm text-muted py-10 text-center'>No sales in this period.</p>
      :<LineChart rows={trendRows} x='period' series={[{key:'sales',label:'Sales',money:true},{key:'collected',label:'Collected',money:true}]}/>}</Section></div>
    <Section title='Appointments' hint='How bookings ended' href='/module/reports?r=apt-daily' link='Report'>
     {busy&&!apt?<Skeleton h={220}/>:aptPie.length===0?<p className='text-sm text-muted py-10 text-center'>No appointments in this period.</p>:<PieChart data={aptPie}/>}</Section>
   </div>

   <div className='grid lg:grid-cols-2 gap-5 mb-5'>
    <Section title='Top services by revenue' hint='What customers pay for most' href='/module/reports?r=exec-top-services' link='Report'>
     {busy&&!svc?<Skeleton h={220}/>:svcRows.length===0?<p className='text-sm text-muted py-10 text-center'>No service sales in this period.</p>:<BarChart rows={svcRows} x='service' series={[{key:'revenue',label:'Revenue',money:true}]}/>}</Section>
    <Section title='Where leads come from' hint='Enquiries and how many became customers' href='/module/reports?r=lead-source' link='Report'>
     {busy&&!src?<Skeleton h={220}/>:srcRows.length===0?<p className='text-sm text-muted py-10 text-center'>No leads in this period.</p>:<BarChart rows={srcRows} x='key' series={[{key:'count',label:'Leads'},{key:'converted',label:'Converted'}]}/>}</Section>
   </div></>}

  <div className='grid xl:grid-cols-3 gap-5'>
   <div className='xl:col-span-2 space-y-5'>
    <Section title="Today's appointments" href='/module/appointments/calendar' link='Open calendar'>
     {!d?<Skeleton h={120}/>:(d.today||[]).length===0?<p className='text-sm text-muted py-6 text-center'>No appointments scheduled for today.</p>
      :<ul className='divide-y divide-slate-100'>{d.today.map((a:any)=><li key={a.id} className='flex items-center gap-4 py-3'>
        <span className='w-14 shrink-0 text-[13px] font-semibold tabular-nums'>{a.time}</span>
        <span className='min-w-0 flex-1'><span className='block text-sm font-medium truncate'>{a.customer}</span><span className='block text-[12px] text-muted truncate'>{a.service}{a.doctor?` · ${a.doctor}`:''}</span></span>
        <span className={`status ${tone(a.status)}`}>{pretty(a.status)}</span></li>)}</ul>}</Section>
    <Section title='Lead pipeline' hint='Where every lead is right now' href='/module/leads/lead-list?mode=board' link='Open pipeline'>
     {!d?<Skeleton h={160}/>:<div className='space-y-2.5'>{stages.map(s=><div key={s.stage} className='flex items-center gap-3'>
       <span className='w-40 text-[13px] text-muted capitalize shrink-0'>{pretty(s.stage)}</span>
       <div className='flex-1 h-2 rounded-full bg-slate-100'><div className={`h-2 rounded-full ${s.stage==='lost'?'bg-red-300':s.stage==='converted'?'bg-green-600':'bg-gold'}`} style={{width:`${s.count/maxStage*100}%`}}/></div>
       <b className='w-6 text-right text-[13px] tabular-nums'>{s.count}</b></div>)}</div>}</Section>
   </div>
   <div className='space-y-5'>
    <Section title='Needs attention' hint='Things waiting for your team'>
     <ul>{attention.map(([label,val,I,href,urgent])=>{const hot=urgent&&Number(val)>0;
      return <li key={label}><Link href={href} className='flex items-center gap-3 py-2.5 border-b border-slate-100 last:border-0 hover:bg-slate-50 -mx-2 px-2 rounded-lg'>
       <span className={`w-8 h-8 rounded-lg grid place-items-center ${hot?'bg-red-50 text-red-600':'bg-cream text-teal'}`}><I size={16}/></span>
       <span className='flex-1 text-sm'>{label}</span><b className={`text-sm tabular-nums ${hot?'text-red-600':''}`}>{val??'—'}</b><ChevronRight size={14} className='text-muted'/></Link></li>;})}</ul>
     {(d?.lowStock||[]).length>0&&<div className='mt-3 pt-3 border-t border-slate-100'><p className='text-[12px] text-muted mb-1.5'>Running low</p>{d.lowStock.slice(0,3).map((p:any)=><p key={p.name} className='text-[13px] flex justify-between'><span className='truncate pr-2'>{p.name}</span><span className='text-muted shrink-0'>{p.quantity} left</span></p>)}</div>}</Section>
   </div></div>
 </Shell>;
}

export default function Dashboard(){const {user,loading}=useAuth();if(!loading&&user?.role==='call_center_agent')return <MyWork/>;if(!loading&&user?.role==='doctor')return <DoctorPortal/>;return <ClinicDashboard/>;}
