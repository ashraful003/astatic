'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {useRouter} from 'next/navigation';
import {Download,Printer,PhoneCall,PhoneIncoming,CalendarCheck,BadgeCheck,Inbox,Trophy,AlertCircle,Clock,ChevronRight} from 'lucide-react';
import {api} from '@/lib/api';
import {downloadCsv} from '@/lib/format';

type Row={agent:string;received:number;phone?:number;whatsapp?:number;outcomes?:Record<string,number>;tags?:Record<string,number>;calls:number;connected:number;connectRate:number;avgMinutes:number;interested:number;appointments:number;converted:number;open:number;notCalled:number;followUpsDue:number};
type Rep={from:string;to:string;rows:Row[];totals:Record<string,any>};

const iso=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const PRESETS:[string,string,()=>[string,string]][]=[
 ['today','Today',()=>{const t=iso(new Date());return [t,t];}],
 ['yesterday','Yesterday',()=>{const d=new Date();d.setDate(d.getDate()-1);const t=iso(d);return [t,t];}],
 ['week','This week',()=>{const d=new Date();const s=new Date(d);s.setDate(d.getDate()-((d.getDay()+1)%7));return [iso(s),iso(d)];}],
 ['month','This month',()=>{const d=new Date();return [iso(new Date(d.getFullYear(),d.getMonth(),1)),iso(d)];}]
];
const AVATAR=['#17343B','#B89A63','#3F8F6B','#D08A3C','#6B8E9B','#C25B5B'];
const nice=(a:string,b:string)=>{const f=(s:string)=>new Date(s+'T00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});return a===b?f(a):`${f(a)} – ${f(b)}`;};

const Stat=({icon:I,value,label,tone}:{icon:any;value:number|string;label:string;tone:string})=>
 <div className='rounded-xl bg-slate-50/80 px-3 py-2.5'><div className='flex items-center gap-1.5 text-[11.5px] text-muted'><I size={13} className={tone}/>{label}</div><div className='text-xl font-semibold tabular-nums mt-0.5'>{value}</div></div>;

export default function AgentReportView({refreshKey}:{refreshKey:number}){
 const router=useRouter();
 const [preset,setPreset]=useState('today');const [[from,to],setRange]=useState<[string,string]>(PRESETS[0][2]());
 const [agent,setAgent]=useState('');const [agents,setAgents]=useState<string[]>([]);
 const [d,setD]=useState<Rep|null>(null);const [err,setErr]=useState('');
 const load=useCallback(()=>{setErr('');api<Rep>(`/system/agent-report?from=${from}&to=${to}${agent?`&agent=${encodeURIComponent(agent)}`:''}`).then(r=>{setD(r);if(!agent)setAgents(r.rows.map(x=>x.agent));}).catch(e=>setErr(e.message))},[from,to,agent]);
 useEffect(()=>{load()},[load,refreshKey]);
 const pick=(k:string)=>{setPreset(k);const p=PRESETS.find(x=>x[0]===k);if(p)setRange(p[2]());};
 const T=(k:string)=>d?.totals[k]??0;
 const sorted=useMemo(()=>[...(d?.rows||[])].sort((a,b)=>b.calls-a.calls||b.connected-a.connected||a.agent.localeCompare(b.agent)),[d]);
 const best=sorted[0]&&sorted[0].calls>0&&sorted.length>1?sorted[0].agent:'';
 const exp=()=>{if(!d)return;downloadCsv(`agent-report-${from}-to-${to}.csv`,[{key:'agent',label:'Agent'},{key:'received',label:'Leads received'},{key:'calls',label:'Calls made'},{key:'connected',label:'Connected'},{key:'connectRate',label:'Connect rate %'},{key:'avgMinutes',label:'Avg call (min)'},{key:'appointments',label:'Appointments'},{key:'converted',label:'Converted'},{key:'open',label:'Open leads'},{key:'notCalled',label:'Not called yet'},{key:'followUpsDue',label:'Follow-ups due'}],d.rows as any);};

 // funnel: how far the period's work went
 const steps:[string,number,string][]=[['Calls made',T('calls'),'#17343B'],['Connected',T('connected'),'#3F8F6B'],['Appointments',T('appointments'),'#D08A3C'],['Converted',T('converted'),'#B89A63']];
 const top=Math.max(1,...steps.map(s=>s[1]));
 const pending=T('notCalled')+T('followUpsDue');

 return <div className='space-y-6'>
  {/* hero */}
  <section className='rounded-3xl bg-gradient-to-br from-teal to-teal/80 text-white p-6 md:p-7 relative overflow-hidden'>
   <div className='absolute -right-10 -top-10 w-48 h-48 rounded-full bg-white/5'/><div className='absolute right-24 -bottom-16 w-40 h-40 rounded-full bg-gold/10'/>
   <div className='relative flex flex-wrap items-end justify-between gap-6'>
    <div><p className='text-[12px] uppercase tracking-[.18em] text-white/60'>Call center · {nice(from,to)}</p>
     <p className='text-4xl md:text-5xl font-semibold mt-2 leading-none'>{d?T('calls'):'–'} <span className='text-lg font-normal text-white/70'>calls made</span></p>
     <p className='text-sm text-white/70 mt-3'>{d?`${T('connected')} connected · ${T('appointments')} appointments · ${T('converted')} converted`:'Loading…'}</p></div>
    <div className={`rounded-2xl px-5 py-4 backdrop-blur ${pending?'bg-amber-400/20 border border-amber-300/30':'bg-green-400/20 border border-green-300/30'}`}>
     <p className='text-[12px] text-white/70'>Still to do right now</p><p className='text-3xl font-semibold leading-tight'>{d?pending:'–'}</p>
     <p className='text-[12px] text-white/70'>{d?`${T('notCalled')} not called · ${T('followUpsDue')} follow-ups`:''}</p></div>
   </div></section>

  {/* filters */}
  <div className='flex flex-wrap items-center gap-2 no-print'>
   <div className='inline-flex rounded-full bg-white border border-slate-200 p-1' role='group' aria-label='Period'>{PRESETS.map(([k,l])=><button key={k} onClick={()=>pick(k)} aria-pressed={preset===k} className={`px-4 py-1.5 rounded-full text-[13px] transition ${preset===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
   <div className='inline-flex items-center gap-1.5 bg-white border border-slate-200 rounded-full pl-3 pr-2 py-1'><input type='date' aria-label='From' className='bg-transparent text-[13px] outline-none' value={from} max={to} onChange={e=>{setPreset('custom');setRange([e.target.value,to]);}}/><span className='text-muted text-xs'>→</span><input type='date' aria-label='To' className='bg-transparent text-[13px] outline-none' value={to} min={from} onChange={e=>{setPreset('custom');setRange([from,e.target.value]);}}/></div>
   <select aria-label='Agent' className='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none' value={agent} onChange={e=>setAgent(e.target.value)}><option value=''>All agents</option>{agents.map(a=><option key={a}>{a}</option>)}</select>
   <div className='ml-auto flex gap-2'><button className='btn-outline !rounded-full' onClick={exp} disabled={!d}><Download size={14}/> CSV</button><button className='btn-outline !rounded-full' onClick={()=>window.print()}><Printer size={14}/> Print</button></div>
  </div>
  {err&&<div className='panel text-red-600 text-sm'>{err}</div>}

  {/* funnel */}
  <section className='bg-white rounded-3xl border border-slate-100 p-6'>
   <h3 className='font-semibold mb-4'>From call to sale</h3>
   <ul className='space-y-3'>{steps.map(([l,v,c],i)=><li key={l} className='flex items-center gap-3'>
    <span className='w-32 text-[13px] text-muted shrink-0'>{l}</span>
    <div className='flex-1 h-7 rounded-full bg-slate-100 overflow-hidden'><div className='h-full rounded-full flex items-center justify-end pr-3 text-[12px] font-semibold text-white transition-all duration-500' style={{width:`${Math.max(v?8:0,v/top*100)}%`,background:c}}>{v>0?v:''}</div></div>
    <span className='w-12 text-right text-[12px] text-muted tabular-nums'>{i>0&&steps[i-1][1]>0?`${Math.round(v/steps[i-1][1]*100)}%`:''}</span></li>)}</ul>
   <p className='text-[11.5px] text-muted mt-3'>The percentage is the share of the step above that moved on.</p>
  </section>

  {/* how the calls ended + what was done */}
  {d&&T('calls')>0&&(()=>{const oc=Object.entries((d.totals.outcomes||{}) as Record<string,number>).sort((a,b)=>b[1]-a[1]);const tg=Object.entries((d.totals.tags||{}) as Record<string,number>).sort((a,b)=>b[1]-a[1]);const mx=Math.max(1,...oc.map(x=>x[1]));const good=(o:string)=>/Interested|Appointment|Replied/.test(o);const bad=(o:string)=>/Not interested|Wrong/.test(o);
   return <section className='grid lg:grid-cols-3 gap-4'>
    <div className='lg:col-span-2 bg-white rounded-3xl border border-slate-100 p-6'><h3 className='font-semibold mb-4'>How the calls ended</h3>
     <ul className='space-y-2.5'>{oc.map(([o,n])=><li key={o} className='flex items-center gap-3 text-[13px]'><span className='w-44 shrink-0 text-muted truncate'>{o}</span><div className='flex-1 h-5 rounded-full bg-slate-100 overflow-hidden'><div className='h-full rounded-full' style={{width:`${n/mx*100}%`,background:good(o)?'#3F8F6B':bad(o)?'#C25B5B':'#B89A63'}}/></div><b className='w-8 text-right tabular-nums'>{n}</b></li>)}</ul></div>
    <div className='space-y-4'>
     <div className='bg-white rounded-3xl border border-slate-100 p-5'><h3 className='font-semibold mb-3'>Phone vs WhatsApp</h3><div className='grid grid-cols-2 gap-2'><Stat icon={PhoneCall} value={T('phone')} label='Phone calls' tone='text-teal'/><Stat icon={PhoneIncoming} value={T('whatsapp')} label='WhatsApp' tone='text-green-600'/></div></div>
     <div className='bg-white rounded-3xl border border-slate-100 p-5'><h3 className='font-semibold mb-3'>What agents did on calls</h3>{tg.length===0?<p className='text-sm text-muted'>No boxes ticked yet.</p>:<ul className='space-y-1.5'>{tg.map(([t,n])=><li key={t} className='flex justify-between text-[13px]'><span className='text-muted'>{t}</span><b className='tabular-nums'>{n}</b></li>)}</ul>}</div></div>
   </section>;})()}

  {/* agent cards */}
  <section>
   <div className='flex items-end justify-between mb-3'><h3 className='font-semibold'>Agents</h3><p className='text-[12px] text-muted'>Most calls first</p></div>
   {!d?<div className='grid md:grid-cols-2 gap-4'>{[0,1,2,3].map(i=><div key={i} className='h-64 rounded-3xl bg-white border border-slate-100 animate-pulse'/>)}</div>
   :sorted.length===0?<div className='panel text-sm text-muted text-center py-10'>No call-center agents found.</div>
   :<div className='grid md:grid-cols-2 gap-4'>{sorted.map((r,i)=>{const col=AVATAR[i%AVATAR.length];
    return <article key={r.agent} className='bg-white rounded-3xl border border-slate-100 p-5 hover:shadow-md transition'>
     <header className='flex items-center gap-3'>
      <span className='w-11 h-11 rounded-full grid place-items-center text-white font-semibold shrink-0' style={{background:col}}>{r.agent[0]}</span>
      <div className='min-w-0 flex-1'><h4 className='font-semibold truncate leading-tight'>{r.agent}</h4><p className='text-[12px] text-muted'>{r.open} open lead{r.open===1?'':'s'} · {r.received} received{r.calls?` · ${r.phone||0} phone · ${r.whatsapp||0} WhatsApp`:''}</p></div>
      {best===r.agent&&<span className='inline-flex items-center gap-1 text-[11.5px] font-medium bg-amber-50 text-amber-700 border border-amber-200 rounded-full px-2.5 py-1'><Trophy size={12}/> Top caller</span>}
     </header>
     <div className='grid grid-cols-4 gap-2 mt-4'>
      <Stat icon={PhoneCall} value={r.calls} label='Calls' tone='text-teal'/><Stat icon={PhoneIncoming} value={r.connected} label='Connected' tone='text-green-600'/>
      <Stat icon={CalendarCheck} value={r.appointments} label='Appts' tone='text-amber-600'/><Stat icon={BadgeCheck} value={r.converted} label='Sold' tone='text-gold'/></div>
     <div className='mt-4'><div className='flex justify-between text-[12px] text-muted mb-1.5'><span>Connect rate</span><span className='tabular-nums'><b className='text-ink'>{r.calls?`${r.connectRate}%`:'—'}</b>{r.avgMinutes?` · avg ${r.avgMinutes} min`:''}</span></div>
      <div className='h-2 rounded-full bg-slate-100'><div className='h-2 rounded-full bg-green-500 transition-all duration-500' style={{width:`${r.calls?r.connectRate:0}%`}}/></div></div>
     <footer className='flex flex-wrap items-center gap-2 mt-4 pt-4 border-t border-slate-100'>
      {r.notCalled>0&&<span className='inline-flex items-center gap-1 text-[12px] bg-amber-50 text-amber-800 rounded-full px-2.5 py-1'><Inbox size={12}/> {r.notCalled} not called</span>}
      {r.followUpsDue>0&&<span className='inline-flex items-center gap-1 text-[12px] bg-red-50 text-red-700 rounded-full px-2.5 py-1'><Clock size={12}/> {r.followUpsDue} follow-up{r.followUpsDue===1?'':'s'} due</span>}
      {r.notCalled===0&&r.followUpsDue===0&&<span className='inline-flex items-center gap-1 text-[12px] bg-green-50 text-green-700 rounded-full px-2.5 py-1'><AlertCircle size={12} className='hidden'/>All clear</span>}
      <span className='ml-auto flex gap-3 text-[12.5px] no-print'>
       <button className='text-teal hover:underline inline-flex items-center' onClick={()=>router.push(`/module/leads/call-log?q=${encodeURIComponent(r.agent)}`)}>Calls<ChevronRight size={13}/></button>
       <button className='text-teal hover:underline inline-flex items-center' onClick={()=>router.push(`/module/leads/lead-list?owner=${encodeURIComponent(r.agent)}`)}>Leads<ChevronRight size={13}/></button></span>
     </footer></article>;})}</div>}
  </section>
 </div>;
}
