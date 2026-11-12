'use client';
import {useEffect,useState} from 'react';import Link from 'next/link';import Shell from '@/components/Shell';import {api} from '@/lib/api';import {useMeta} from '@/lib/meta';import {money,downloadCsv} from '@/lib/format';
import {Users,CalendarDays,HeartPulse,Wallet,Plus,UserPlus,Megaphone,BarChart3,Download,AlertTriangle} from 'lucide-react';
const SCOPES=[['org','Organization'],['branch','Branch'],['marketing','Marketing'],['operations','Operations']] as const;
export default function Dashboard(){
 const meta=useMeta();const [scope,setScope]=useState<string>('org');const [d,setD]=useState<any>(null);const [error,setError]=useState('');
 useEffect(()=>{setD(null);api(`/system/dashboard?scope=${scope}`).then(setD).catch(e=>setError(e.message))},[scope]);
 const k=d?.kpis;
 const cards:Record<string,[string,any,any][]>={
  org:[['Total leads',k?.leads,Users],['Appointments',k?.appointments,CalendarDays],['Patients',k?.patients,HeartPulse],['Invoiced',k&&money(k.revenue),Wallet],['Collected',k&&money(k.collected),Wallet],['Outstanding',k&&money(k.outstanding),Wallet]],
  branch:[['Appointments today',k?.appointmentsToday,CalendarDays],['Show rate',k&&`${k.showRate}%`,CalendarDays],['Overdue follow-ups',k?.overdueTasks,AlertTriangle],['Low-stock items',k?.lowStock,AlertTriangle],['Active packages',k?.activePackages,HeartPulse],['Expenses',k&&money(k.expenses),Wallet]],
  marketing:[['New leads this month',k?.newLeadsThisMonth,Users],['Lead conversion',k&&`${k.conversionRate}%`,BarChart3],['Cost per lead',k&&money(k.costPerLead),Wallet],['Active campaigns',k?.activeCampaigns,Megaphone],['Customers',k?.customers,Users],['Total leads',k?.leads,Users]],
  operations:[['Appointments today',k?.appointmentsToday,CalendarDays],['Overdue follow-ups',k?.overdueTasks,AlertTriangle],['Low-stock items',k?.lowStock,AlertTriangle],['Show rate',k&&`${k.showRate}%`,CalendarDays],['Outstanding',k&&money(k.outstanding),Wallet],['Patients',k?.patients,HeartPulse]]
 };
 const quick:[string,string,any,string][]=[['Add Lead','/module/leads/lead-list?new=1',UserPlus,'leads'],['Add Patient','/module/patients/patient-list?new=1',HeartPulse,'patients'],['Book Appointment','/module/appointments/appointment-list?new=1',CalendarDays,'appointments'],['Create Campaign','/module/campaigns/campaigns?new=1',Megaphone,'campaigns'],['View Reports','/module/reports',BarChart3,'invoices']];
 const max=Math.max(1,...(d?.stages||[]).map((s:any)=>s.count));
 return <Shell title='Dashboard'>
  <div className='flex flex-col md:flex-row md:justify-between md:items-end gap-3 mb-6'><div><p className='text-xs text-gold uppercase tracking-[.18em]'>{new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</p><h2 className='text-2xl font-semibold mt-1'>Clinic overview</h2></div>
   <div className='flex flex-wrap gap-2'>{quick.filter(q=>meta.can(q[3],'view')).map(([l,h,I])=><Link key={l} href={h} className={l==='Add Lead'?'btn-primary':'btn-outline'}><I size={14}/>{l}</Link>)}
   <button className='btn-outline' onClick={()=>k&&downloadCsv('dashboard-kpis.csv',[{key:'kpi',label:'KPI'},{key:'value',label:'Value'}],Object.entries(k).map(([kpi,value])=>({kpi,value})))}><Download size={14}/>Export</button></div></div>
  <div role='tablist' className='flex gap-1 border-b border-slate-200 mb-5'>{SCOPES.map(([s,l])=><button key={s} role='tab' aria-selected={scope===s} onClick={()=>setScope(s)} className={`px-4 py-2.5 text-[13px] border-b-2 -mb-px ${scope===s?'border-gold text-teal font-semibold':'border-transparent text-muted'}`}>{l} Overview</button>)}</div>
  {error&&<div className='text-red-600 text-sm mb-4'>{error}</div>}
  <div className='grid sm:grid-cols-2 2xl:grid-cols-3 gap-4 mb-6'>{cards[scope].map(([label,value,Icon])=><div className='stat-card' key={label}><div className='flex justify-between'><span className='text-sm text-muted'>{label}</span><span className='w-9 h-9 rounded-xl bg-cream text-teal grid place-items-center'><Icon size={17}/></span></div><b className='text-2xl mt-4 block'>{value??'—'}</b></div>)}</div>
  <div className='grid xl:grid-cols-2 gap-5'>
   <section className='panel'><h3 className='font-semibold mb-4'>Lead pipeline</h3>{(d?.stages||[]).map((s:any)=><div key={s.stage} className='flex items-center gap-3 mb-2'><span className='w-44 text-xs capitalize'>{s.stage.replace(/_/g,' ')}</span><div className='flex-1 h-2 rounded-full bg-slate-100'><div className='h-2 rounded-full bg-gold' style={{width:`${s.count/max*100}%`}}/></div><b className='text-xs w-6 text-right'>{s.count}</b></div>)}</section>
   <section className='panel'><h3 className='font-semibold mb-4'>Top lead sources</h3>{(d?.sources||[]).map((s:any)=><div key={s.source} className='flex justify-between text-sm py-2 border-b border-slate-100 last:border-0'><span>{s.source}</span><b>{s.count}</b></div>)}</section>
   <section className='panel'><div className='flex justify-between mb-3'><h3 className='font-semibold'>Today's appointments</h3><Link className='text-xs text-teal underline' href='/module/appointments/calendar'>Open calendar</Link></div>{(d?.today||[]).length===0?<p className='text-sm text-muted'>No appointments today.</p>:d.today.map((a:any)=><div key={a.id} className='flex justify-between text-sm py-2 border-b border-slate-100 last:border-0'><span><b>{a.time}</b> {a.customer} · {a.service}</span><span className='text-muted'>{a.doctor}</span></div>)}</section>
   <section className='panel'><div className='flex justify-between mb-3'><h3 className='font-semibold'>Action queues</h3></div>
    <Link href='/module/tasks/overdue-tasks' className='flex justify-between py-2 border-b border-slate-100 text-sm'><span>Overdue follow-ups</span><b>{k?.overdueTasks??'—'}</b></Link>
    <Link href='/module/products/low-stock' className='flex justify-between py-2 border-b border-slate-100 text-sm'><span>Low-stock products</span><b>{k?.lowStock??'—'}</b></Link>
    <Link href='/module/invoices/invoice-list' className='flex justify-between py-2 text-sm'><span>Outstanding receivables</span><b>{k?money(k.outstanding):'—'}</b></Link>
    {(d?.lowStock||[]).map((p:any)=><p key={p.name} className='text-xs text-muted pt-1'>⚠ {p.name}: {p.quantity} left (reorder {p.reorder})</p>)}</section>
  </div></Shell>;
}
