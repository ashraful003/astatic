'use client';
import {useEffect,useState} from 'react';import Link from 'next/link';
import {Plus,UserPlus,HeartPulse,CalendarDays,Megaphone,BarChart3,ChevronRight,AlertCircle,MessageSquare,Package,Wallet,CalendarX} from 'lucide-react';
import Shell from '@/components/Shell';import MyWork from '@/components/MyWork';import {api} from '@/lib/api';import {useMeta} from '@/lib/meta';import {useAuth} from '@/components/AuthProvider';import {money,pretty,tone} from '@/lib/format';

const SCOPES=[['org','Overview'],['branch','Operations']] as const;
const greet=()=>{const h=new Date().getHours();return h<12?'Good morning':h<17?'Good afternoon':'Good evening';};
const Skeleton=({h=88}:{h?:number})=><div className='rounded-2xl bg-white border border-slate-100 animate-pulse' style={{height:h}}/>;

function ClinicDashboard(){
 const meta=useMeta();const {user}=useAuth();const [scope,setScope]=useState<string>('org');const [d,setD]=useState<any>(null);const [error,setError]=useState('');
 useEffect(()=>{setError('');api(`/system/dashboard?scope=${scope==='branch'?'branch':scope}`).then(setD).catch(e=>setError(e.message))},[scope]);
 const k=d?.kpis;
 const kpis:Record<string,[string,any,string?][]>={
  org:[['Revenue (invoiced)',k&&money(k.revenue),'All finalized invoices'],['Collected',k&&money(k.collected),'Verified payments'],['Outstanding',k&&money(k.outstanding),'Unpaid balances'],['Customers',k?.customers,`${k?.patients??'—'} patients`]],
  branch:[['Appointments today',k?.appointmentsToday,`${k?.appointments??'—'} in total`],['Show rate',k&&`${k.showRate}%`,'Attended vs no-show'],['Active packages',k?.activePackages,`${k?.expiringPackages??0} expiring soon`],['Expenses',k&&money(k.expenses),'Excludes rejected']],
  marketing:[['New leads (this month)',k?.newLeadsThisMonth,`${k?.leads??'—'} leads in total`],['Lead conversion',k&&`${k.conversionRate}%`,'Leads converted'],['Cost per lead',k&&money(k.costPerLead),'Campaign spend ÷ leads'],['Active campaigns',k?.activeCampaigns,'Currently running']]
 };
 const quick:[string,string,any,string][]=[['Add lead','/module/leads/lead-list?new=1',UserPlus,'leads'],['Book appointment','/module/appointments/appointment-list?new=1',CalendarDays,'appointments'],['Add patient','/module/patients/patient-list?new=1',HeartPulse,'patients']];
 const attention:[string,number|undefined,any,string,boolean][]=[
  ['Overdue follow-ups',k?.overdueTasks,AlertCircle,'/module/tasks/overdue-tasks',true],['Unanswered messages',k?.unanswered,MessageSquare,'/module/conversations/unified-inbox',true],
  ['Low-stock products',k?.lowStock,Package,'/module/products/low-stock',true],['Packages expiring (30 days)',k?.expiringPackages,CalendarX,'/module/packages/expiring-packages',false],['Outstanding receivables',undefined,Wallet,'/module/invoices/invoice-list',false]];
 const stages=(d?.stages||[]) as {stage:string;count:number}[];const maxStage=Math.max(1,...stages.map(s=>s.count));
 const sources=(d?.sources||[]) as {source:string;count:number}[];const maxSrc=Math.max(1,...sources.map(s=>s.count));
 return <Shell title='Dashboard'>
  <div className='flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6'>
   <div><p className='text-[13px] text-muted'>{new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</p>
    <h2 className='text-2xl font-semibold mt-0.5'>{greet()}{user?.name?`, ${user.name.split(' ')[0]}`:''}</h2></div>
   <div className='flex flex-wrap items-center gap-2'>
    {quick.filter(q=>meta.can(q[3],'create')).map(([l,h,I],i)=><Link key={l} href={h} className={i===0?'btn-primary':'btn-outline'}>{i===0?<Plus size={15}/>:<I size={14}/>}{l}</Link>)}
    {meta.can('invoices','view')&&<Link href='/module/reports' className='btn-outline'><BarChart3 size={14}/> Reports</Link>}
   </div></div>

  <div role='tablist' aria-label='Dashboard view' className='inline-flex bg-white border border-slate-200 rounded-xl p-1 mb-5'>
   {SCOPES.map(([s,l])=><button key={s} role='tab' aria-selected={scope===s} onClick={()=>setScope(s)} className={`px-4 py-1.5 text-[13px] rounded-lg transition ${scope===s?'bg-teal text-white font-medium':'text-muted hover:text-ink'}`}>{l}</button>)}</div>

  {error&&<div role='alert' className='bg-red-50 text-red-700 rounded-xl p-3 text-sm mb-4'>{error}</div>}

  <div className='grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6'>
   {!d?[0,1,2,3].map(i=><Skeleton key={i}/>):kpis[scope].map(([label,value,hint])=><div key={label} className='bg-white rounded-2xl border border-slate-100 p-5'>
    <p className='text-[13px] text-muted'>{label}</p><p className='text-[26px] leading-tight font-semibold mt-2 break-words'>{value??'—'}</p>{hint&&<p className='text-[12px] text-muted mt-1.5'>{hint}</p>}</div>)}</div>

  <div className='grid xl:grid-cols-3 gap-5'>
   <div className='xl:col-span-2 space-y-5'>
    <section className='bg-white rounded-2xl border border-slate-100 p-5' aria-labelledby='h-today'>
     <div className='flex items-center justify-between mb-3'><h3 id='h-today' className='font-semibold'>Today's appointments</h3><Link className='text-[13px] text-teal inline-flex items-center gap-0.5 hover:underline' href='/module/appointments/calendar'>Open calendar <ChevronRight size={14}/></Link></div>
     {!d?<Skeleton h={120}/>:(d.today||[]).length===0?<p className='text-sm text-muted py-6 text-center'>No appointments scheduled for today.</p>
      :<ul className='divide-y divide-slate-100'>{d.today.map((a:any)=><li key={a.id} className='flex items-center gap-4 py-3'>
        <span className='w-14 shrink-0 text-[13px] font-semibold tabular-nums'>{a.time}</span>
        <span className='min-w-0 flex-1'><span className='block text-sm font-medium truncate'>{a.customer}</span><span className='block text-[12px] text-muted truncate'>{a.service}{a.doctor?` · ${a.doctor}`:''}</span></span>
        <span className={`status ${tone(a.status)}`}>{pretty(a.status)}</span></li>)}</ul>}</section>

    <section className='bg-white rounded-2xl border border-slate-100 p-5' aria-labelledby='h-pipe'>
     <div className='flex items-center justify-between mb-4'><h3 id='h-pipe' className='font-semibold'>Lead pipeline</h3><Link className='text-[13px] text-teal inline-flex items-center gap-0.5 hover:underline' href='/module/leads/lead-list?mode=board'>Open pipeline <ChevronRight size={14}/></Link></div>
     {!d?<Skeleton h={160}/>:<div className='space-y-2.5'>{stages.map(s=><div key={s.stage} className='flex items-center gap-3'>
       <span className='w-40 text-[13px] text-muted capitalize shrink-0'>{pretty(s.stage)}</span>
       <div className='flex-1 h-2 rounded-full bg-slate-100'><div className={`h-2 rounded-full ${s.stage==='lost'?'bg-red-300':s.stage==='converted'?'bg-green-600':'bg-gold'}`} style={{width:`${s.count/maxStage*100}%`}}/></div>
       <b className='w-6 text-right text-[13px] tabular-nums'>{s.count}</b></div>)}</div>}</section>
   </div>

   <div className='space-y-5'>
    <section className='bg-white rounded-2xl border border-slate-100 p-5' aria-labelledby='h-att'>
     <h3 id='h-att' className='font-semibold mb-1'>Needs attention</h3><p className='text-[12px] text-muted mb-3'>Items waiting for your team</p>
     <ul>{attention.map(([label,count,I,href,urgent])=>{const hot=urgent&&(count||0)>0;const val=label==='Outstanding receivables'?(k?money(k.outstanding):'—'):(count??'—');
      return <li key={label}><Link href={href} className='flex items-center gap-3 py-2.5 border-b border-slate-100 last:border-0 hover:bg-slate-50 -mx-2 px-2 rounded-lg'>
       <span className={`w-8 h-8 rounded-lg grid place-items-center ${hot?'bg-red-50 text-red-600':'bg-cream text-teal'}`}><I size={16}/></span>
       <span className='flex-1 text-sm'>{label}</span><b className={`text-sm tabular-nums ${hot?'text-red-600':''}`}>{val}</b><ChevronRight size={14} className='text-muted'/></Link></li>;})}</ul>
     {(d?.lowStock||[]).length>0&&<div className='mt-3 pt-3 border-t border-slate-100'><p className='text-[12px] text-muted mb-1.5'>Running low</p>{d.lowStock.slice(0,3).map((p:any)=><p key={p.name} className='text-[13px] flex justify-between'><span className='truncate pr-2'>{p.name}</span><span className='text-muted shrink-0'>{p.quantity} left</span></p>)}</div>}</section>

    <section className='bg-white rounded-2xl border border-slate-100 p-5' aria-labelledby='h-src'>
     <h3 id='h-src' className='font-semibold mb-3'>Top lead sources</h3>
     {!d?<Skeleton h={120}/>:sources.length===0?<p className='text-sm text-muted'>No leads yet.</p>:<ul className='space-y-2.5'>{sources.map(s=><li key={s.source} className='flex items-center gap-3'><span className='w-24 text-[13px] truncate shrink-0'>{s.source}</span><div className='flex-1 h-1.5 rounded-full bg-slate-100'><div className='h-1.5 rounded-full bg-teal' style={{width:`${s.count/maxSrc*100}%`}}/></div><b className='w-5 text-right text-[13px] tabular-nums'>{s.count}</b></li>)}</ul>}</section>
   </div></div>
 </Shell>;
}

export default function Dashboard(){const {user,loading}=useAuth();if(!loading&&user?.role==='call_center_agent')return <MyWork/>;return <ClinicDashboard/>;}
