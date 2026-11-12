'use client';
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {Phone,PhoneCall,CheckCircle2,Clock,AlertCircle,PartyPopper,RefreshCw} from 'lucide-react';
import Shell from '@/components/Shell';
import {api} from '@/lib/api';
import {useMeta} from '@/lib/meta';
import {useAuth} from '@/components/AuthProvider';
import {Modal,FormFields,missingRequired,useToast} from '@/components/ui';
import {pretty,tone,fmtDate} from '@/lib/format';

type Lead={id:string;name:string;phone:string;source:string;interestedService?:string;status:string;priority?:string;lastContactedAt?:string;callCount:number};
type Follow={id:string;title:string;dueDate:string;overdue:boolean;relatedTo:string;lead:Lead|null};
const greet=()=>{const h=new Date().getHours();return h<12?'Good morning':h<17?'Good afternoon':'Good evening';};
const Skeleton=({h=88}:{h?:number})=><div className='rounded-2xl bg-white border border-slate-100 animate-pulse' style={{height:h}}/>;

export default function MyWork({agent}:{agent?:string}){
 const meta=useMeta();const {user}=useAuth();const toast=useToast();
 const [d,setD]=useState<any>(null);const [err,setErr]=useState('');
 const [call,setCall]=useState<{lead:Lead;task?:Follow}|null>(null);const [values,setValues]=useState<Record<string,any>>({});const [busy,setBusy]=useState(false);
 const load=useCallback(()=>{setErr('');api(`/system/my-work${agent?`?agent=${encodeURIComponent(agent)}`:''}`).then(setD).catch(e=>setErr(e.message))},[agent]);
 useEffect(()=>{load()},[load]);
 const inputs=meta.resources.leads?.actions.find(a=>a.key==='log_call')?.inputs||[];
 const openCall=(lead:Lead,task?:Follow)=>{setValues({});setCall({lead,task});};
 const submit=async(e:React.FormEvent)=>{e.preventDefault();if(!call)return;
  const miss=missingRequired(inputs,values);if(miss.length){toast.push('err',`Please fill: ${miss.join(', ')}`);return;}
  setBusy(true);
  try{
   const r:any=await api(`/modules/leads/${call.lead.id}/actions/log_call`,{method:'POST',body:JSON.stringify(values)});
   if(call.task)await api(`/modules/tasks/${call.task.id}/actions/complete`,{method:'POST',body:JSON.stringify({outcome:values.outcome,nextAction:values.nextFollowUp?`Call back ${String(values.nextFollowUp).replace('T',' ')}`:''})}).catch(()=>{});
   toast.push('ok',r.message||'Call logged');setCall(null);load();
  }catch(x:any){toast.push('err',x.message)}finally{setBusy(false)}
 };
 const total=d?d.toDo+d.callsToday:0;const pct=d&&total?Math.round(d.callsToday/total*100):d?100:0;
 const Row=({lead,sub,badge,onCall}:{lead:Lead|null;sub:string;badge?:React.ReactNode;onCall?:()=>void})=>lead?<li className='flex items-center gap-3 py-3'>
  <span className='w-9 h-9 rounded-full bg-cream text-teal grid place-items-center shrink-0'><Phone size={15}/></span>
  <span className='min-w-0 flex-1'><Link href={`/module/leads/lead-list?q=${encodeURIComponent(lead.name)}`} className='block text-sm font-medium truncate hover:underline'>{lead.name}</Link><span className='block text-[12px] text-muted truncate'>{lead.phone||'No phone'} · {sub}</span></span>
  {badge}<button className='btn-primary !py-1.5 !px-3 text-[13px]' onClick={onCall}><PhoneCall size={13}/> Log call</button></li>:null;
 return <Shell title='My Work'>
  <div className='flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6'>
   <div><p className='text-[13px] text-muted'>{new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</p>
    <h2 className='text-2xl font-semibold mt-0.5'>{greet()}{(agent||user?.name)?`, ${(agent||user!.name).split(' ')[0]}`:''}</h2></div>
   <button className='btn-outline self-start' onClick={load}><RefreshCw size={14}/> Refresh</button></div>
  {err&&<div role='alert' className='bg-red-50 text-red-700 rounded-xl p-3 text-sm mb-4'>{err}</div>}

  {!d?<div className='grid gap-4'><Skeleton h={130}/><Skeleton h={220}/></div>:<>
  <section className={`rounded-2xl p-6 mb-6 ${d.toDo===0?'bg-green-50 border border-green-100':'bg-teal text-white'}`}>
   <div className='flex flex-wrap items-center justify-between gap-6'>
    <div>{d.toDo===0?<><p className='text-xl font-semibold text-green-800 inline-flex items-center gap-2'><PartyPopper size={20}/> All clear for today</p><p className='text-sm text-green-700 mt-1'>No new leads or follow-ups waiting. Nice work!</p></>
     :<><p className='text-[13px] text-white/70'>Left to clear today</p><p className='text-5xl font-semibold leading-none mt-1'>{d.toDo}</p><p className='text-sm text-white/70 mt-2'>{d.newLeads.length} new lead{d.newLeads.length===1?'':'s'} to call · {d.followUps.length} follow-up{d.followUps.length===1?'':'s'} due</p></>}</div>
    <div className='min-w-[220px] flex-1 max-w-sm'><div className={`flex justify-between text-[12px] mb-1.5 ${d.toDo===0?'text-green-700':'text-white/70'}`}><span>Today's progress</span><span>{d.callsToday} call{d.callsToday===1?'':'s'} made · {d.connectedToday} connected</span></div>
     <div className={`h-2.5 rounded-full ${d.toDo===0?'bg-green-100':'bg-white/20'}`}><div className={`h-2.5 rounded-full transition-all ${d.toDo===0?'bg-green-600':'bg-gold'}`} style={{width:`${pct}%`}}/></div></div></div></section>

  <div className='grid xl:grid-cols-3 gap-5'>
   <div className='xl:col-span-2 space-y-5'>
    <section className='bg-white rounded-2xl border border-slate-100 p-5'>
     <div className='flex items-center justify-between mb-1'><h3 className='font-semibold'>Follow-up calls due</h3><span className='text-[12px] text-muted'>{d.followUps.length}</span></div>
     {d.followUps.length===0?<p className='text-sm text-muted py-6 text-center'>No follow-ups due. 🎉</p>:<ul className='divide-y divide-slate-100'>{d.followUps.map((f:Follow)=>f.lead?<Row key={f.id} lead={f.lead} sub={f.title} badge={<span className={`text-[12px] whitespace-nowrap inline-flex items-center gap-1 ${f.overdue?'text-red-600':'text-muted'}`}>{f.overdue?<AlertCircle size={13}/>:<Clock size={13}/>}{fmtDate(f.dueDate)}</span>} onCall={()=>openCall(f.lead!,f)}/>
      :<li key={f.id} className='flex items-center gap-3 py-3 text-sm'><span className='flex-1 truncate'>{f.title} — {f.relatedTo}</span><span className='text-[12px] text-muted'>{fmtDate(f.dueDate)}</span><Link className='btn-outline !py-1 !px-2.5 text-[12px]' href='/module/tasks/follow-up-queue'>Open</Link></li>)}</ul>}</section>
    <section className='bg-white rounded-2xl border border-slate-100 p-5'>
     <div className='flex items-center justify-between mb-1'><h3 className='font-semibold'>New leads to call</h3><span className='text-[12px] text-muted'>{d.newLeads.length}</span></div>
     {d.newLeads.length===0?<p className='text-sm text-muted py-6 text-center'>Every assigned lead has been contacted. 🎉</p>:<ul className='divide-y divide-slate-100'>{d.newLeads.map((l:Lead)=><Row key={l.id} lead={l} sub={`${l.source}${l.interestedService?` · ${l.interestedService}`:''}`} badge={l.priority==='high'?<span className='status bad'>High</span>:undefined} onCall={()=>openCall(l)}/>)}</ul>}</section>
   </div>
   <div className='space-y-5'>
    <section className='bg-white rounded-2xl border border-slate-100 p-5'>
     <h3 className='font-semibold mb-3'>My pipeline <span className='text-muted font-normal text-[13px]'>· {d.openLeads} open</span></h3>
     <ul className='space-y-2.5'>{d.byStage.map((s:any)=><li key={s.stage} className='flex items-center justify-between text-sm'><span className='text-muted'>{pretty(s.stage)}</span><b className='tabular-nums'>{s.count}</b></li>)}</ul>
     <Link href='/module/callcenter/lead-queue' className='btn-outline mt-4 w-full justify-center'>Open my lead queue</Link></section>
    <section className='bg-white rounded-2xl border border-slate-100 p-5'>
     <h3 className='font-semibold mb-3'>Calls today</h3>
     {d.recentCalls.length===0?<p className='text-sm text-muted'>No calls logged yet today.</p>:<ul className='space-y-3'>{d.recentCalls.map((c:any,i:number)=><li key={i} className='text-sm'><div className='flex justify-between gap-2'><b className='truncate'>{c.lead}</b><span className={`status ${tone(/^Connected|Appointment/.test(c.outcome)?'connected':'pending')}`}>{c.outcome}</span></div><p className='text-[12px] text-muted truncate'>{c.summary}</p></li>)}</ul>}</section>
   </div></div></>}

  {call&&<Modal title={`Log call — ${call.lead.name}`} eyebrow={call.task?call.task.title:'New lead'} onClose={()=>setCall(null)}>
   <form onSubmit={submit} className='p-6'>
    <p className='text-[13px] text-muted mb-4'>{call.lead.phone} · {pretty(call.lead.status)}{call.lead.callCount?` · ${call.lead.callCount} previous call${call.lead.callCount===1?'':'s'}`:''}</p>
    <FormFields fields={inputs} values={values} onChange={(k,v)=>setValues(x=>({...x,[k]:v}))}/>
    <div className='flex justify-end gap-2 mt-5'><button type='button' className='btn-outline' onClick={()=>setCall(null)}>Cancel</button><button className='btn-primary' disabled={busy}><CheckCircle2 size={14}/> {busy?'Saving…':'Save call'}</button></div></form></Modal>}
 </Shell>;
}
