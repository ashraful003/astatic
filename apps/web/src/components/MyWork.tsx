'use client';
import {useMeta} from '@/lib/meta';
import {useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {PhoneCall,Clock,AlertCircle,PartyPopper,RefreshCw,CalendarPlus,CalendarClock,XCircle,UserCheck,ChevronDown,Search,Inbox,Layers} from 'lucide-react';
import Shell from '@/components/Shell';
import {api} from '@/lib/api';
import {useAuth} from '@/components/AuthProvider';
import {Modal,useToast} from '@/components/ui';
import LogPanel from '@/components/LogPanel';
import {useLive} from '@/lib/live';
import {pretty,fmtDate,money} from '@/lib/format';

type CallRow={outcome:string;channel?:string;tags?:string[];summary:string;calledAt:string;minutes?:number};
type Lead={id:string;code?:string;name:string;phone:string;email?:string;source:string;campaign?:string;interestedService?:string|string[];status:string;priority?:string;notes?:string;nextFollowUp?:string;createdAt?:string;lastContactedAt?:string;callCount:number;calls?:CallRow[]};
const svcText=(v:any)=>Array.isArray(v)?v.join(', '):String(v||'');
type Follow={id:string;title:string;dueDate:string;overdue:boolean;relatedTo:string;lead:Lead|null};

const greet=()=>{const h=new Date().getHours();return h<12?'Good morning':h<17?'Good afternoon':'Good evening';};
const Skeleton=({h=88}:{h?:number})=><div className='rounded-2xl bg-white border border-slate-100 animate-pulse' style={{height:h}}/>;
type Kind='today'|'new'|'missed'|'open';
type Item={key:string;kind:Kind;lead:Lead;task?:Follow};
const KIND:Record<Kind,[string,string,string]>={today:['Follow-up today','#B7791F','#FDF3DC'],new:['New lead','#6B46C1','#EEE9FB'],missed:['Missed','#C53030','#FCE8E8'],open:['In progress','#1F6F8B','#E3F1F7']};

export default function MyWork({agent}:{agent?:string}){
 const L_=useMeta().lists;const STAGES:[string,string][]=L_.leadStages||[];const LOST:string[]=L_.lostReasons||[];
 const {user}=useAuth();const toast=useToast();
 const [d,setD]=useState<any>(null);const [err,setErr]=useState('');
 const [view,setView]=useState<Lead|null>(null);const [stage,setStage]=useState('');const [fuTitle,setFuTitle]=useState('');const [fuDate,setFuDate]=useState('');const [lostWhy,setLostWhy]=useState('');const [mode,setMode]=useState<''|'stage'|'follow'|'lost'|'offer'|'handover'>('');const [handTo,setHandTo]=useState('');const [wbusy,setWbusy]=useState(false);
 const [offerPkg,setOfferPkg]=useState('');const [offerPrice,setOfferPrice]=useState('');
 const [tab,setTab]=useState('todo');const [q,setQ]=useState('');const [highOnly,setHighOnly]=useState(false);const [openKey,setOpenKey]=useState('');
 const load=useCallback(()=>{setErr('');return api(`/system/my-work${agent?`?agent=${encodeURIComponent(agent)}`:''}`).then(setD).catch(e=>setErr(e.message))},[agent]);
 useEffect(()=>{load()},[load]);
 useLive(()=>{if(!openKey&&!view)load();},30000);
 const quick=async(action:string,body:any,okMsg:string)=>{if(!view)return;setWbusy(true);try{const r:any=await api(`/modules/leads/${view.id}/actions/${action}`,{method:'POST',body:JSON.stringify(body)});toast.push('ok',r.message||okMsg);setMode('');setView(null);load();}catch(e:any){toast.push('err',e.message)}finally{setWbusy(false)}};
 const openView=(l:Lead)=>{setView(l);setMode('');setStage('');setFuTitle(`Call back ${l.name}`);setFuDate('');setLostWhy('');setOfferPkg('');setOfferPrice('');};
 const dayS=(()=>{const t=new Date();return `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`;})();

 const items:Item[]=useMemo(()=>{
  if(!d)return [];const out:Item[]=[];const seen=new Set<string>();
  const fu:Follow[]=[...d.followUps].filter((f:Follow)=>f.lead).sort((a:Follow,b:Follow)=>String(a.dueDate).localeCompare(String(b.dueDate)));
  fu.filter(f=>String(f.dueDate).slice(0,10)===dayS).forEach(f=>{out.push({key:'t'+f.id,kind:'today',lead:f.lead!,task:f});seen.add(f.lead!.id);});
  [...d.newLeads].sort((a:Lead,b:Lead)=>(a.priority==='high'?0:1)-(b.priority==='high'?0:1)).forEach((l:Lead)=>{if(!seen.has(l.id)){out.push({key:'n'+l.id,kind:'new',lead:l});seen.add(l.id);}});
  fu.filter(f=>String(f.dueDate).slice(0,10)!==dayS).forEach(f=>{if(!seen.has(f.lead!.id)){out.push({key:'m'+f.id,kind:'missed',lead:f.lead!,task:f});seen.add(f.lead!.id);}});
  (d.inProgress||[]).forEach((l:Lead)=>{if(!seen.has(l.id)){out.push({key:'o'+l.id,kind:'open',lead:l});seen.add(l.id);}});
  return out;},[d,dayS]);
 const count=(k:Kind)=>items.filter(i=>i.kind===k).length;
 const shown=items.filter(i=>(tab==='todo'?i.kind!=='open':i.kind===tab)&&(!highOnly||i.lead.priority==='high')&&(!q||`${i.lead.name} ${i.lead.phone} ${svcText(i.lead.interestedService)} ${i.lead.source}`.toLowerCase().includes(q.toLowerCase())));
 const todoN=items.filter(i=>i.kind!=='open').length;
 const done=d?d.callsToday:0;const total=done+todoN;const pct=total?Math.round(done/total*100):100;

 const saved=async(it:Item)=>{const idx=shown.findIndex(x=>x.key===it.key);const nxt=shown[idx+1]||shown[idx-1];await load();setOpenKey(nxt&&nxt.lead.id!==it.lead.id?nxt.key:'');};

 const Card=({it}:{it:Item})=>{const l=it.lead;const [kl,kc,kb]=KIND[it.kind];const open=openKey===it.key;
  const due=it.task?(String(it.task.dueDate).slice(0,10)===dayS?`Today ${String(it.task.dueDate).slice(11,16)}`:`${Math.max(1,Math.round((Date.parse(dayS)-Date.parse(String(it.task.dueDate).slice(0,10)))/864e5))} day(s) late`):'';
  const last=(l.calls||[])[0];
  return <li className={`rounded-2xl border bg-white transition ${open?'border-teal shadow-md':'border-slate-100 hover:border-slate-200'}`}>
   <button type='button' onClick={()=>setOpenKey(open?'':it.key)} aria-expanded={open} className='w-full flex items-center gap-3 px-4 py-3.5 text-left'>
    <span className='w-10 h-10 rounded-full grid place-items-center font-semibold shrink-0' style={{background:kb,color:kc}}>{l.name[0]}</span>
    <span className='min-w-0 flex-1'><span className='flex items-center gap-2'><span className='font-semibold text-sm truncate'>{l.name}</span>{l.priority==='high'&&<span className='text-[11px] font-medium rounded-full px-2 py-0.5 bg-red-50 text-red-700 shrink-0'>High</span>}</span>
     <span className='block text-[12.5px] text-muted truncate'>{l.code?`${l.code} · `:''}{l.phone||'No phone'} · {svcText(l.interestedService)||'Service not set'} · {l.source}</span></span>
    <span className='hidden sm:flex flex-col items-end gap-1 shrink-0'><span className='text-[11.5px] font-medium rounded-full px-2.5 py-0.5' style={{background:kb,color:kc}}>{kl}</span><span className={`text-[12px] ${it.kind==='missed'?'text-red-600':'text-muted'}`}>{due||pretty(l.status)}</span></span>
    <ChevronDown size={16} className={`text-muted shrink-0 transition ${open?'rotate-180':''}`}/></button>
   {open&&<div className='px-4 pb-4 pt-3 border-t border-slate-100 space-y-3.5'>
    <div className='flex flex-wrap items-start justify-between gap-x-4 gap-y-2'>
     <div className='min-w-0 text-[13px] space-y-1'>
      <p><span className='text-muted'>Phone </span><b className='font-semibold select-all text-[14px]'>{l.phone||'—'}</b><span className='text-muted'> · {pretty(l.status)} · {l.callCount} call{l.callCount===1?'':'s'} · from {l.source}{l.campaign?` (${l.campaign})`:''}</span></p>
      {l.notes&&<p className='text-ink/80'><span className='text-muted'>Notes: </span>{l.notes}</p>}
      {last&&<p className='text-ink/80'><span className='text-muted'>Last call, {fmtDate(last.calledAt)}: </span><b className='font-medium'>{last.outcome}</b> — {last.summary}</p>}</div>
     <div className='flex items-center gap-3 text-[12.5px] shrink-0'>
      <Link className='text-teal hover:underline inline-flex items-center gap-1' href={`/module/appointments/appointment-list?new=1&prefill=${encodeURIComponent(JSON.stringify({customer:l.name,source:'Phone'}))}`}><CalendarPlus size={13}/> Book</Link>
      <button type='button' className='text-teal hover:underline' onClick={()=>openView(l)}>More…</button></div></div>
    <LogPanel lead={l} taskId={it.task?.id} taskTitle={it.task?.title} onSaved={()=>saved(it)} onCancel={()=>setOpenKey('')}/>
   </div>}
  </li>;};

 const stat=(k:string,l:string,v:number,c:string,I:any)=><button key={k} onClick={()=>setTab(k)} aria-pressed={tab===k} className={`text-left rounded-xl border px-3.5 py-2.5 flex items-center gap-3 transition ${tab===k?'border-teal bg-teal/5':'border-slate-200 bg-white hover:border-slate-300'}`}><span className='w-8 h-8 rounded-lg grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={15}/></span><span><span className='block text-[11.5px] text-muted leading-tight'>{l}</span><span className='block text-lg font-semibold leading-tight tabular-nums'>{v}</span></span></button>;

 return <Shell title='My Work'>
  <div className='flex flex-wrap items-end justify-between gap-3 mb-5'>
   <div><p className='text-[13px] text-muted'>{new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</p>
    <h2 className='text-2xl font-semibold mt-0.5'>{greet()}{(agent||user?.name)?`, ${(agent||user!.name).split(' ')[0]}`:''}</h2></div>
   <button className='btn-outline' onClick={()=>load()}><RefreshCw size={14}/> Refresh</button></div>
  {err&&<div role='alert' className='bg-red-50 text-red-700 rounded-xl p-3 text-sm mb-4'>{err}</div>}

  {!d?<div className='grid gap-4'><Skeleton h={110}/><Skeleton h={320}/></div>:<>
  <section className={`rounded-2xl p-5 mb-5 ${todoN===0?'bg-green-50 border border-green-100':'bg-teal text-white'}`}>
   <div className='flex flex-wrap items-center justify-between gap-5'>
    <div>{todoN===0?<><p className='text-xl font-semibold text-green-800 inline-flex items-center gap-2'><PartyPopper size={20}/> All clear for today</p><p className='text-sm text-green-700 mt-1'>{done} call{done===1?'':'s'} made. Nothing waiting. Nice work!</p></>
     :<><p className='text-[12px] tracking-[.14em] font-semibold text-gold'>LEFT TO CLEAR TODAY</p><p className='mt-1'><span className='text-4xl font-semibold leading-none'>{todoN}</span><span className='text-sm text-white/70 ml-2'>{count('new')} new · {count('today')} follow-up{count('today')===1?'':'s'} today · {count('missed')} missed</span></p></>}</div>
    <div className='min-w-[220px] flex-1 max-w-md'><div className={`flex justify-between text-[12px] mb-1.5 ${todoN===0?'text-green-700':'text-white/70'}`}><span>Today's progress</span><span>{done} done · {d.connectedToday} connected</span></div>
     <div className={`h-2.5 rounded-full ${todoN===0?'bg-green-100':'bg-white/20'}`}><div className={`h-2.5 rounded-full transition-all ${todoN===0?'bg-green-600':'bg-gold'}`} style={{width:`${pct}%`}}/></div></div></div></section>

  <div className='grid xl:grid-cols-3 gap-5'>
   <div className='xl:col-span-2 space-y-4'>
    <div className='grid grid-cols-2 lg:grid-cols-5 gap-2'>{[stat('todo','To do now',todoN,'#17343B',Layers),stat('new','New calls',count('new'),'#6B46C1',Inbox),stat('today','Follow-ups today',count('today'),'#B7791F',Clock),stat('missed','Missed',count('missed'),'#C53030',AlertCircle),stat('open','Other open',count('open'),'#1F6F8B',PhoneCall)]}</div>
    <div className='flex flex-wrap items-center gap-2'>
     <div className='relative flex-1 min-w-[200px]'><Search size={14} className='absolute left-3 top-3 text-muted'/><input aria-label='Search my leads' placeholder='Search name, phone or service…' value={q} onChange={e=>setQ(e.target.value)}/></div>
     <label className='inline-flex items-center gap-2 text-[13px] rounded-xl border border-slate-200 bg-white px-3 py-2 cursor-pointer'><input type='checkbox' className='w-4 h-4' checked={highOnly} onChange={e=>setHighOnly(e.target.checked)}/> High priority only</label></div>
    {shown.length===0?<div className='bg-white rounded-2xl border border-slate-100 py-14 text-center text-sm text-muted'>{q||highOnly?'No lead matches.':tab==='todo'?'Nothing left to do right now.':'Nothing here.'}</div>
    :<ul className='space-y-2.5'>{shown.map(it=><Card key={it.key} it={it}/>)}</ul>}
    <p className='text-[12px] text-muted text-center'>Tap a lead, tap how the call went. “No answer”, “Busy” and “Switched off” save with one tap and the retry is booked for you.</p>
   </div>
   <div className='space-y-4'>
    <section className='bg-white rounded-2xl border border-slate-100 p-5'>
     <h3 className='font-semibold mb-3'>Calls today <span className='text-muted font-normal text-[13px]'>· {done}</span></h3>
     {d.recentCalls.length===0?<p className='text-sm text-muted'>No calls logged yet today.</p>:<ul className='space-y-3'>{d.recentCalls.map((c:any,i:number)=><li key={i} className='text-sm'><div className='flex justify-between gap-2'><b className='truncate'>{c.lead}</b><span className='text-[11.5px] text-muted shrink-0'>{c.channel||'Phone'}</span></div><p className='text-[12px]' style={{color:/Interested|Appointment|Replied/.test(c.outcome)?'#2F855A':/Not interested|Wrong/.test(c.outcome)?'#C53030':'#66757A'}}>{c.outcome}</p><p className='text-[12px] text-muted truncate'>{c.summary}</p></li>)}</ul>}</section>
    <section className='bg-white rounded-2xl border border-slate-100 p-5'>
     <h3 className='font-semibold mb-3'>My pipeline <span className='text-muted font-normal text-[13px]'>· {d.openLeads} open</span></h3>
     <ul className='space-y-2'>{d.byStage.map((s:any)=><li key={s.stage} className='flex items-center gap-3 text-[13px]'><span className='w-36 text-muted'>{pretty(s.stage)}</span><div className='flex-1 h-1.5 rounded-full bg-slate-100'><div className='h-1.5 rounded-full bg-gold' style={{width:`${d.openLeads?s.count/d.openLeads*100:0}%`}}/></div><b className='w-5 text-right tabular-nums'>{s.count}</b></li>)}</ul>
     <Link href='/module/leads/lead-list' className='btn-outline mt-4 w-full justify-center'>Open all my leads</Link></section>
    {d.sales&&<section className='bg-white rounded-2xl border border-slate-100 p-5'>
     <h3 className='font-semibold mb-3'>My sales <span className='text-muted font-normal text-[13px]'>· this month</span></h3>
     <div className='grid grid-cols-2 gap-2'>{[['Sold',money(d.sales.sold)],['Collected',money(d.sales.collected)],['Still due',money(d.sales.due)],['Total sales (all time)',money(d.sales.allTime)]].map(([k,v])=><div key={k} className='rounded-xl bg-slate-50 px-3 py-2.5'><p className='text-[11.5px] text-muted'>{k}</p><p className='font-semibold tabular-nums'>{v}</p></div>)}</div>
     {d.pipeline&&<ul className='mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12.5px]'>{[['Total assigned leads',d.pipeline.assigned],['Follow-ups completed',d.pipeline.followUpsCompleted],['Appointment booked',d.pipeline.appointmentBooked],['Consultation completed',d.pipeline.consultationCompleted],['Package offered',d.pipeline.packageOffered],['Sales completed',d.pipeline.converted],['Lost leads',d.pipeline.lost],['Waiting for payment',d.pipeline.pendingSales],['Follow-up today',d.pipeline.followUpToday],['Overdue follow-ups',d.pipeline.overdue]].map(([k,v])=><li key={k} className='flex justify-between gap-2'><span className='text-muted'>{k}</span><b className='tabular-nums'>{v}</b></li>)}</ul>}
     <p className='text-[11.5px] text-muted mt-3'>A sale counts when the customer pays the invoice.</p></section>}
    {d.recommendations&&<section className='bg-white rounded-2xl border border-slate-100 p-5'>
     <h3 className='font-semibold mb-1'>Doctor recommendations <span className='text-muted font-normal text-[13px]'>· {d.recommendations.length}</span></h3>
     <p className='text-[12px] text-muted mb-3'>Treatment plans for your customers. Offer the matching service or package — you can read these but not change them.</p>
     {d.recommendations.length===0?<p className='text-sm text-muted'>No open treatment plans yet.</p>:<ul className='space-y-3'>{d.recommendations.slice(0,8).map((p:any)=><li key={p.id} className='text-sm'>
      <div className='flex justify-between gap-2'><b className='truncate'>{p.patient}</b><span className='text-[11.5px] text-muted shrink-0'>{pretty(p.status)}</span></div>
      <p className='text-[12.5px]'>{p.procedure}{p.sessions?` × ${p.sessions}`:''}{p.frequency?` · ${p.frequency}`:''}</p>
      <p className='text-[12px] text-muted truncate'>{p.doctor}{p.diagnosis?` · ${p.diagnosis}`:''}{p.followUpDate?` · follow-up ${p.followUpDate}`:''}</p></li>)}</ul>}</section>}
   </div></div></>}

  {view&&<Modal title={view.name} eyebrow={`${view.code?view.code+' · ':''}${pretty(view.status)} · ${view.source||'Lead'}`} onClose={()=>setView(null)}>
   <div className='p-6 space-y-5'>
    <div className='grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm'>
     <div><p className='text-[12px] text-muted'>Phone</p><p className='font-medium'>{view.phone||'—'}</p></div>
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
      
      <Link className='btn-outline' href={`/module/appointments/appointment-list?new=1&prefill=${encodeURIComponent(JSON.stringify({customer:view.name,source:'Phone'}))}`}><CalendarPlus size={14}/> Book appointment</Link>
      <button className='btn-outline' onClick={()=>setMode(mode==='follow'?'':'follow')}><CalendarClock size={14}/> Follow-up</button>
      <button className='btn-outline' onClick={()=>setMode(mode==='stage'?'':'stage')}>Move stage</button>
      <button className='btn-outline !text-green-700' onClick={()=>setMode(mode==='offer'?'':'offer')}><UserCheck size={14}/> Offer treatment / package</button>
      <button className='btn-outline' onClick={()=>{setHandTo('');setMode(mode==='handover'?'':'handover');}}>Hand over</button>
      <button className='btn-outline !text-red-600' onClick={()=>setMode(mode==='lost'?'':'lost')}><XCircle size={14}/> Lost</button></div>
     {mode==='handover'&&<div className='mt-3 space-y-2'><div className='grid sm:grid-cols-[1fr_auto] gap-2'><select className='field' value={handTo} onChange={e=>setHandTo(e.target.value)}><option value=''>Hand over to…</option>{(d?.agents||[]).map((a:any)=><option key={a.name} value={a.name} disabled={!a.available}>{a.name} · {a.open} open{a.available?'':' (not taking leads)'}</option>)}</select>
      <button className='btn-primary' disabled={wbusy||!handTo} onClick={()=>quick('assign',{owner:handTo},'Handed over')}>Hand over</button></div>
      <p className='text-[12px] text-muted'>The lead, its calls and history move to that agent. Who had it before is kept in the assignment history.</p></div>}
     {mode==='follow'&&<div className='grid sm:grid-cols-[1fr_190px_auto] gap-2 mt-3'><input className='field' placeholder='What to do' value={fuTitle} onChange={e=>setFuTitle(e.target.value)}/><input type='datetime-local' className='field' value={fuDate} onChange={e=>setFuDate(e.target.value)}/><button className='btn-primary' disabled={wbusy||!fuTitle||!fuDate} onClick={()=>quick('schedule_followup',{title:fuTitle,dueDate:fuDate},'Follow-up created')}>Save</button></div>}
     {mode==='stage'&&<div className='grid sm:grid-cols-[1fr_auto] gap-2 mt-3'><select className='field' value={stage} onChange={e=>setStage(e.target.value)}><option value=''>Choose a stage…</option>{STAGES.filter(([k])=>k!==view.status).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select><button className='btn-primary' disabled={wbusy||!stage} onClick={()=>quick('change_stage',{stage},'Stage changed')}>Move</button></div>}
     {mode==='offer'&&<div className='mt-3 space-y-2'><div className='grid sm:grid-cols-[1fr_150px_auto] gap-2'><input className='field' placeholder='Service or package offered' value={offerPkg} onChange={e=>setOfferPkg(e.target.value)}/><input type='number' min={0} className='field' placeholder='Price ৳' value={offerPrice} onChange={e=>setOfferPrice(e.target.value)}/><button className='btn-primary' disabled={wbusy||!offerPkg.trim()} onClick={()=>quick('offer',{package:offerPkg.trim(),...(offerPrice?{price:Number(offerPrice)}:{})},'Offer recorded')}>Save offer</button></div>
      <p className='text-[12px] text-muted'>The sale completes by itself when the customer pays the invoice.</p></div>}
     {mode==='lost'&&<div className='grid sm:grid-cols-[1fr_auto] gap-2 mt-3'><select className='field' value={lostWhy} onChange={e=>setLostWhy(e.target.value)}><option value=''>Why was it lost?…</option>{LOST.map(x=><option key={x}>{x}</option>)}</select><button className='btn-primary !bg-red-600' disabled={wbusy||!lostWhy} onClick={()=>quick('mark_lost',{lostReason:lostWhy},'Marked lost')}>Mark lost</button></div>}
    </div></div></Modal>}
 </Shell>;
}
