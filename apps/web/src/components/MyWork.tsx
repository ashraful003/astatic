'use client';
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {Phone,PhoneCall,CheckCircle2,Clock,AlertCircle,PartyPopper,RefreshCw,MessageCircle,CalendarPlus,CalendarClock,XCircle,UserCheck} from 'lucide-react';
import Shell from '@/components/Shell';
import {api} from '@/lib/api';
import {useMeta} from '@/lib/meta';
import {useAuth} from '@/components/AuthProvider';
import {Modal,useToast} from '@/components/ui';
import QuickLog from '@/components/QuickLog';
import {pretty,tone,fmtDate} from '@/lib/format';

type CallRow={outcome:string;channel?:string;tags?:string[];summary:string;calledAt:string;minutes?:number};
type Lead={id:string;name:string;phone:string;email?:string;source:string;campaign?:string;interestedService?:string|string[];status:string;priority?:string;notes?:string;nextFollowUp?:string;createdAt?:string;lastContactedAt?:string;callCount:number;calls?:CallRow[]};
const svcText=(v:any)=>Array.isArray(v)?v.join(', '):String(v||'');
const STAGES:[string,string][]=[['contacted','Contacted'],['interested','Interested'],['consultation_requested','Consultation requested'],['appointment_booked','Appointment booked'],['visited','Visited']];
const LOST=['Price','Not interested','No response','Chose competitor','Location','Timing','Other'];
type Follow={id:string;title:string;dueDate:string;overdue:boolean;relatedTo:string;lead:Lead|null};
const greet=()=>{const h=new Date().getHours();return h<12?'Good morning':h<17?'Good afternoon':'Good evening';};
const Skeleton=({h=88}:{h?:number})=><div className='rounded-2xl bg-white border border-slate-100 animate-pulse' style={{height:h}}/>;

export default function MyWork({agent}:{agent?:string}){
 const meta=useMeta();const {user}=useAuth();const toast=useToast();
 const [d,setD]=useState<any>(null);const [err,setErr]=useState('');
 const [view,setView]=useState<Lead|null>(null);const [stage,setStage]=useState('');const [fuTitle,setFuTitle]=useState('');const [fuDate,setFuDate]=useState('');const [lostWhy,setLostWhy]=useState('');const [mode,setMode]=useState<''|'stage'|'follow'|'lost'>('');const [wbusy,setWbusy]=useState(false);
 const [call,setCall]=useState<{lead:Lead;task?:Follow}|null>(null);
 const load=useCallback(()=>{setErr('');api(`/system/my-work${agent?`?agent=${encodeURIComponent(agent)}`:''}`).then(setD).catch(e=>setErr(e.message))},[agent]);
 useEffect(()=>{load()},[load]);
 const openCall=(lead:Lead,task?:Follow)=>{setCall({lead,task});};
 const quick=async(action:string,body:any,okMsg:string)=>{if(!view)return;setWbusy(true);try{const r:any=await api(`/modules/leads/${view.id}/actions/${action}`,{method:'POST',body:JSON.stringify(body)});toast.push('ok',r.message||okMsg);setMode('');setView(null);load();}catch(e:any){toast.push('err',e.message)}finally{setWbusy(false)}};
 const openView=(l:Lead)=>{setView(l);setMode('');setStage('');setFuTitle(`Call back ${l.name}`);setFuDate('');setLostWhy('');};
 const dayS=(()=>{const t=new Date();return `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`;})();
 // today's follow-ups first (by time), then the ones missed earlier (oldest first)
 const followSorted:Follow[]=d?[...d.followUps].sort((a:Follow,b:Follow)=>{const at=String(a.dueDate).slice(0,10)===dayS?0:1,bt=String(b.dueDate).slice(0,10)===dayS?0:1;return at-bt||String(a.dueDate).localeCompare(String(b.dueDate));}):[];
 const followToday=followSorted.filter(f=>String(f.dueDate).slice(0,10)===dayS).length,followLate=followSorted.length-followToday;
 const jump=(id:string)=>document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'});
 const total=d?d.toDo+d.callsToday:0;const pct=d&&total?Math.round(d.callsToday/total*100):d?100:0;
 const Row=({lead,sub,badge,onCall}:{lead:Lead|null;sub:string;badge?:React.ReactNode;onCall?:()=>void})=>lead?<li className='flex items-center gap-3 py-3'>
  <span className='w-9 h-9 rounded-full bg-cream text-teal grid place-items-center shrink-0'><Phone size={15}/></span>
  <span className='min-w-0 flex-1'><button type='button' onClick={()=>openView(lead)} className='block text-left text-sm font-medium truncate hover:underline max-w-full'>{lead.name}</button><span className='block text-[12px] text-muted truncate'>{lead.phone||'No phone'} · {sub}</span></span>
  {badge}{lead.phone&&<a href={`tel:${lead.phone}`} aria-label={`Call ${lead.name}`} title='Call from your phone' className='icon-btn'><Phone size={15}/></a>}{lead.phone&&<a href={`https://wa.me/${String(lead.phone).replace(/\D/g,'')}`} target='_blank' rel='noreferrer' aria-label={`WhatsApp ${lead.name}`} title='Open WhatsApp' className='icon-btn !text-green-700'><MessageCircle size={15}/></a>}<button className='btn-primary !py-1.5 !px-3 text-[13px]' onClick={onCall}><PhoneCall size={13}/> Log result</button></li>:null;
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

  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6'>{([
   ['new-calls','New calls to make',d.newLeads.length,'first call, fresh leads','#6B46C1',PhoneCall],
   ['follow-calls','Follow-up calls today',followToday,'planned for today','#B7791F',Clock],
   ['follow-calls','Missed follow-ups',followLate,'from earlier days','#C53030',AlertCircle],
   ['calls-done','Calls made today',d.callsToday,`${d.connectedToday} connected`,'#2F855A',CheckCircle2]] as any[]).map(([id,l,v,h,c,I])=><button key={l} onClick={()=>jump(id)} className='text-left bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3 hover:shadow-md transition'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><span className='min-w-0'><span className='block text-[12px] text-muted'>{l}</span><span className='block text-2xl font-semibold leading-tight tabular-nums'>{v}</span><span className='block text-[11.5px] text-muted truncate'>{h}</span></span></button>)}</div>

  <div className='grid xl:grid-cols-3 gap-5'>
   <div className='xl:col-span-2 space-y-5'>
    <section id='follow-calls' className='bg-white rounded-2xl border border-slate-100 p-5 scroll-mt-24'>
     <div className='flex items-center justify-between mb-1'><h3 className='font-semibold'>Follow-up calls</h3><span className='text-[12px] text-muted'>{followToday} today{followLate?` · ${followLate} missed`:''}</span></div>
     {d.followUps.length===0?<p className='text-sm text-muted py-6 text-center'>No follow-ups due. 🎉</p>:<ul className='divide-y divide-slate-100'>{followSorted.map((f:Follow)=>f.lead?<Row key={f.id} lead={f.lead} sub={f.title} badge={<span className={`text-[12px] whitespace-nowrap inline-flex items-center gap-1 ${f.overdue?'text-red-600':'text-muted'}`}>{f.overdue?<AlertCircle size={13}/>:<Clock size={13}/>}{fmtDate(f.dueDate)}</span>} onCall={()=>openCall(f.lead!,f)}/>
      :<li key={f.id} className='flex items-center gap-3 py-3 text-sm'><span className='flex-1 truncate'>{f.title} — {f.relatedTo}</span><span className='text-[12px] text-muted'>{fmtDate(f.dueDate)}</span><Link className='btn-outline !py-1 !px-2.5 text-[12px]' href='/module/leads/follow-ups'>Open</Link></li>)}</ul>}</section>
    <section id='new-calls' className='bg-white rounded-2xl border border-slate-100 p-5 scroll-mt-24'>
     <div className='flex items-center justify-between mb-1'><h3 className='font-semibold'>New calls to make</h3><span className='text-[12px] text-muted'>{d.newLeads.length}</span></div>
     {d.newLeads.length===0?<p className='text-sm text-muted py-6 text-center'>Every assigned lead has been contacted. 🎉</p>:<ul className='divide-y divide-slate-100'>{d.newLeads.map((l:Lead)=><Row key={l.id} lead={l} sub={`${l.source}${l.interestedService?` · ${svcText(l.interestedService)}`:''}`} badge={l.priority==='high'?<span className='status bad'>High</span>:undefined} onCall={()=>openCall(l)}/>)}</ul>}</section>
    <section className='bg-white rounded-2xl border border-slate-100 p-5'>
     <div className='flex items-center justify-between mb-1'><h3 className='font-semibold'>My other open leads</h3><span className='text-[12px] text-muted'>{(d.inProgress||[]).length}</span></div>
     <p className='text-[12px] text-muted mb-1'>Already contacted and on their way to a sale. Oldest contact first, so nobody is forgotten.</p>
     {(d.inProgress||[]).length===0?<p className='text-sm text-muted py-6 text-center'>No other open leads.</p>:<ul className='divide-y divide-slate-100'>{(d.inProgress as Lead[]).map(l=><Row key={l.id} lead={l} sub={`${pretty(l.status)} · ${l.lastContactedAt?`last call ${fmtDate(l.lastContactedAt)}`:'not called yet'}`} badge={l.priority==='high'?<span className='status bad'>High</span>:undefined} onCall={()=>openCall(l)}/>)}</ul>}</section>
   </div>
   <div className='space-y-5'>
    <section className='bg-white rounded-2xl border border-slate-100 p-5'>
     <h3 className='font-semibold mb-3'>My pipeline <span className='text-muted font-normal text-[13px]'>· {d.openLeads} open</span></h3>
     <ul className='space-y-2.5'>{d.byStage.map((s:any)=><li key={s.stage} className='flex items-center justify-between text-sm'><span className='text-muted'>{pretty(s.stage)}</span><b className='tabular-nums'>{s.count}</b></li>)}</ul>
     <Link href='/module/leads/lead-list' className='btn-outline mt-4 w-full justify-center'>Open all my leads</Link></section>
    <section id='calls-done' className='bg-white rounded-2xl border border-slate-100 p-5 scroll-mt-24'>
     <h3 className='font-semibold mb-3'>Calls today</h3>
     {d.recentCalls.length===0?<p className='text-sm text-muted'>No calls logged yet today.</p>:<ul className='space-y-3'>{d.recentCalls.map((c:any,i:number)=><li key={i} className='text-sm'><div className='flex justify-between gap-2'><b className='truncate'>{c.lead}</b><span className={`status ${tone(/^Connected|Appointment/.test(c.outcome)?'connected':'pending')}`}>{c.outcome}</span></div><p className='text-[12px] text-muted truncate'>{c.summary}</p></li>)}</ul>}</section>
   </div></div></>}

  {view&&<Modal title={view.name} eyebrow={`${pretty(view.status)} · ${view.source||'Lead'}`} onClose={()=>setView(null)}>
   <div className='p-6 space-y-5'>
    <div className='grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm'>
     <div><p className='text-[12px] text-muted'>Phone</p><p className='font-medium'>{view.phone?<a className='text-teal hover:underline' href={`tel:${view.phone}`}>{view.phone}</a>:'—'}</p></div>
     <div><p className='text-[12px] text-muted'>Email</p><p className='font-medium break-all'>{view.email||'—'}</p></div>
     <div><p className='text-[12px] text-muted'>Interested in</p><p className='font-medium'>{svcText(view.interestedService)||'—'}</p></div>
     <div><p className='text-[12px] text-muted'>Priority</p><p className='font-medium capitalize'>{view.priority||'—'}</p></div>
     <div><p className='text-[12px] text-muted'>Came from</p><p className='font-medium'>{view.source||'—'}{view.campaign?` · ${view.campaign}`:''}</p></div>
     <div><p className='text-[12px] text-muted'>Calls so far</p><p className='font-medium'>{view.callCount}{view.lastContactedAt?` · last ${fmtDate(view.lastContactedAt)}`:''}</p></div>
     {view.nextFollowUp&&<div className='sm:col-span-2'><p className='text-[12px] text-muted'>Next call planned</p><p className='font-medium'>{String(view.nextFollowUp).replace('T',' ')}</p></div>}</div>
    {view.notes&&<div className='rounded-xl bg-slate-50 px-4 py-3 text-sm'><p className='text-[12px] text-muted mb-0.5'>Notes</p>{view.notes}</div>}
    <div><p className='text-[12px] font-semibold tracking-[.12em] text-gold mb-2'>RECENT CALLS</p>
     {(view.calls||[]).length===0?<p className='text-sm text-muted'>No calls yet.</p>:<ul className='space-y-2'>{view.calls!.map((c,i)=><li key={i} className='text-sm flex gap-3'><span className='w-2 h-2 rounded-full bg-gold mt-1.5 shrink-0'/><span><b className='font-medium'>{c.outcome}</b> <span className='text-[12px] text-muted'>· {c.channel||'Phone'} · {fmtDate(c.calledAt)}{c.minutes?` · ${c.minutes} min`:''}</span><span className='block text-[13px] text-muted'>{c.summary}</span>{(c.tags||[]).length>0&&<span className='flex flex-wrap gap-1 mt-1'>{c.tags!.map(t=><span key={t} className='text-[11px] bg-slate-100 rounded-full px-2 py-0.5'>{t}</span>)}</span>}</span></li>)}</ul>}</div>
    <div className='border-t border-slate-100 pt-4'>
     <div className='flex flex-wrap gap-2'>
      <button className='btn-primary' onClick={()=>{const l=view;setView(null);openCall(l);}}><PhoneCall size={14}/> Log result</button>
      {view.phone&&<a className='btn-outline' target='_blank' rel='noreferrer' href={`https://wa.me/${String(view.phone).replace(/\D/g,'')}`}><MessageCircle size={14}/> WhatsApp</a>}
      <Link className='btn-outline' href={`/module/appointments/appointment-list?new=1&prefill=${encodeURIComponent(JSON.stringify({customer:view.name,source:'Phone'}))}`}><CalendarPlus size={14}/> Book appointment</Link>
      <button className='btn-outline' onClick={()=>setMode(mode==='follow'?'':'follow')}><CalendarClock size={14}/> Follow-up</button>
      <button className='btn-outline' onClick={()=>setMode(mode==='stage'?'':'stage')}>Move stage</button>
      <button className='btn-outline !text-green-700' disabled={wbusy} onClick={()=>{if(confirm('Mark this lead as a sale? A customer record will be created.'))quick('convert',{},'Converted');}}><UserCheck size={14}/> Sale done</button>
      <button className='btn-outline !text-red-600' onClick={()=>setMode(mode==='lost'?'':'lost')}><XCircle size={14}/> Lost</button></div>
     {mode==='follow'&&<div className='grid sm:grid-cols-[1fr_190px_auto] gap-2 mt-3'><input className='field' placeholder='What to do' value={fuTitle} onChange={e=>setFuTitle(e.target.value)}/><input type='datetime-local' className='field' value={fuDate} onChange={e=>setFuDate(e.target.value)}/><button className='btn-primary' disabled={wbusy||!fuTitle||!fuDate} onClick={()=>quick('schedule_followup',{title:fuTitle,dueDate:fuDate},'Follow-up created')}>Save</button></div>}
     {mode==='stage'&&<div className='grid sm:grid-cols-[1fr_auto] gap-2 mt-3'><select className='field' value={stage} onChange={e=>setStage(e.target.value)}><option value=''>Choose a stage…</option>{STAGES.filter(([k])=>k!==view.status).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select><button className='btn-primary' disabled={wbusy||!stage} onClick={()=>quick('change_stage',{stage},'Stage changed')}>Move</button></div>}
     {mode==='lost'&&<div className='grid sm:grid-cols-[1fr_auto] gap-2 mt-3'><select className='field' value={lostWhy} onChange={e=>setLostWhy(e.target.value)}><option value=''>Why was it lost?…</option>{LOST.map(x=><option key={x}>{x}</option>)}</select><button className='btn-primary !bg-red-600' disabled={wbusy||!lostWhy} onClick={()=>quick('mark_lost',{lostReason:lostWhy},'Marked lost')}>Mark lost</button></div>}
    </div></div></Modal>}

  {call&&<QuickLog lead={call.lead} task={call.task} onClose={()=>setCall(null)} onSaved={load}/>}
 </Shell>;
}
