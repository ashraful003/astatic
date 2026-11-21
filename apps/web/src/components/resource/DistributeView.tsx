'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {Minus,Plus,Shuffle,Users,CheckCircle2,Inbox,PhoneOff,PhoneCall,Briefcase,Search,RotateCcw} from 'lucide-react';
import {api} from '@/lib/api';
import {useToast} from '../ui';
import {useLive} from '@/lib/live';

type Agent={name:string;open:number;untouched:number;callsToday:number;total?:number;receivedThisMonth?:number;converted?:number;limit?:number;paused?:boolean;full?:boolean};
type Src={source:string;unassigned:number;uncontacted:number};
type Ov={autoAssign:boolean;mode?:'least_open'|'equal';unassigned:number;uncontacted:number;sources:Src[];agents:Agent[];unassignedList?:{id:string;code:string;name:string;source:string;createdAt:string}[];inactiveAgents?:{name:string;status:string}[]};
const TONES=['#17343B','#1F6F8B','#6B46C1','#B83280','#C05621','#2F855A'];

export default function DistributeView({refreshKey,onDone}:{refreshKey:number;onDone?:()=>void}){
 const toast=useToast();
 const [d,setD]=useState<Ov|null>(null);const [err,setErr]=useState('');const [busy,setBusy]=useState(false);
 const [on,setOn]=useState<Record<string,boolean>>({});const [give,setGive]=useState<Record<string,number>>({});
 const [again,setAgain]=useState(false);const [source,setSource]=useState('');const [find,setFind]=useState('');const [show,setShow]=useState<'all'|'free'|'busy'>('all');

 const load=useCallback(()=>{setErr('');api<Ov>('/system/distribution').then(r=>{setD(r);setOn(o=>{const n:Record<string,boolean>={};r.agents.forEach(a=>{n[a.name]=o[a.name]??true;});return n;});}).catch(e=>setErr(e.message));},[]);
 useEffect(()=>{load()},[load,refreshKey]);
 useLive(()=>{if(!busy)load();},30000);

 const poolOf=(s:Src)=>s.unassigned+(again?s.uncontacted:0);
 const pool=d?(source?(d.sources.find(s=>s.source===source)?poolOf(d.sources.find(s=>s.source===source)!):0):d.unassigned+(again?d.uncontacted:0)):0;
 const active=useMemo(()=>(d?.agents||[]).filter(a=>on[a.name]),[d,on]);

 const splitEqually=useCallback(()=>{
  if(!d)return;const list=[...active].sort((a,b)=>a.open-b.open);const g:Record<string,number>={};
  if(list.length){const base=Math.floor(pool/list.length);let rest=pool-base*list.length;list.forEach(a=>{g[a.name]=base+(rest>0?1:0);if(rest>0)rest--;});}
  setGive(g);
 },[d,active,pool]);
 useEffect(()=>{splitEqually()},[d?.unassigned,d?.uncontacted,again,source,JSON.stringify(on)]);

 const total=active.reduce((s,a)=>s+(give[a.name]||0),0);const left=pool-total;
 const setN=(name:string,v:number)=>setGive(g=>({...g,[name]:Math.max(0,Math.min(pool,Math.floor(v)||0))}));
 const maxLoad=Math.max(1,...(d?.agents||[]).map(a=>a.open+(on[a.name]?give[a.name]||0:0)));
 const avg=d&&d.agents.length?d.agents.reduce((s,a)=>s+a.open,0)/d.agents.length:0;

 const assign=async()=>{
  setBusy(true);
  try{const r:any=await api('/system/distribution',{method:'POST',body:JSON.stringify({plan:active.map(a=>({agent:a.name,count:give[a.name]||0})),includeUncontacted:again,source})});
   toast.push('ok',`${r.assigned} lead${r.assigned===1?'':'s'} assigned${r.remaining?` · ${r.remaining} still unassigned`:''}`);load();onDone?.();
  }catch(e:any){toast.push('err',e.message)}finally{setBusy(false)}
 };
 const [rules,setRules]=useState<Record<string,{limit:number;paused:boolean}>>({});const [savingRules,setSavingRules]=useState(false);
 useEffect(()=>{if(d)setRules(Object.fromEntries(d.agents.map(a=>[a.name,{limit:a.limit||0,paused:!!a.paused}])));},[d]);
 const saveRules=async(mode?:string)=>{setSavingRules(true);try{const r=await api<Ov>('/system/distribution/settings',{method:'POST',body:JSON.stringify(mode?{mode}:{agents:rules})});setD(r);toast.push('ok',mode?`New leads now go by ${mode==='equal'?'equal share':'fewest open leads'}`:'Agent limits saved');}catch(e:any){toast.push('err',e.message)}finally{setSavingRules(false)}};
 const rulesChanged=!!d&&d.agents.some(a=>(rules[a.name]?.limit||0)!==(a.limit||0)||!!rules[a.name]?.paused!==!!a.paused);
 const [mvFrom,setMvFrom]=useState('');const [mvTo,setMvTo]=useState('auto');const [mvOnly,setMvOnly]=useState(false);
 const move=async()=>{setBusy(true);try{const r:any=await api('/system/distribution/reassign',{method:'POST',body:JSON.stringify({from:mvFrom,to:mvTo,onlyUntouched:mvOnly})});toast.push('ok',`${r.moved} lead${r.moved===1?'':'s'} moved${r.left?` · ${r.left} stayed (no agent free)`:''}`);setMvFrom('');load();onDone?.();}catch(e:any){toast.push('err',e.message)}finally{setBusy(false)}};
 const toggleAuto=async()=>{if(!d)return;const next=!d.autoAssign;setD({...d,autoAssign:next});try{await api('/system/distribution/auto',{method:'POST',body:JSON.stringify({on:next})});toast.push('ok',next?'New leads will be shared automatically':'New leads will wait here until you divide them');}catch(e:any){setD(d);toast.push('err',e.message)}};

 if(err)return <div className='panel text-red-600 text-sm'>{err}</div>;
 if(!d)return <div className='h-64 rounded-2xl bg-white border border-slate-100 animate-pulse'/>;
 const totalOpen=d.agents.reduce((s,a)=>s+a.open,0),totalUntouched=d.agents.reduce((s,a)=>s+a.untouched,0),totalCalls=d.agents.reduce((s,a)=>s+a.callsToday,0);
 const card=([I,l,v,h,c]:any)=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight tabular-nums'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>;
 const rows=d.agents.filter(a=>(!find||a.name.toLowerCase().includes(find.toLowerCase()))&&(show==='all'||(show==='free'?a.open<=avg:a.open>avg)));
 const srcTotal=(s:Src)=>poolOf(s);

 return <div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[Inbox,'Waiting to assign',d.unassigned,d.unassigned?'need an agent':'all assigned','#B7791F'],[Briefcase,'Open leads',totalOpen,`across ${d.agents.length} agent${d.agents.length===1?'':'s'}`,'#17343B'],[PhoneOff,'Not called yet',totalUntouched,'assigned, no call','#C53030'],[PhoneCall,'Calls today',totalCalls,'all agents','#2F855A']] as any[]).map(card)}</div>

  <section className={`rounded-2xl p-5 ${d.unassigned||pool?'bg-teal text-white':'bg-green-50 border border-green-100'}`}>
   <div className='flex flex-wrap items-center justify-between gap-4'>
    <div>{pool>0||d.unassigned>0?<><p className='text-[12px] tracking-[.14em] font-semibold text-gold'>STEP 1 · WHAT TO SHARE</p><p className='text-4xl font-semibold leading-none mt-2'>{pool}<span className='text-base font-normal text-white/70'> lead{pool===1?'':'s'} to divide{source?` from ${source}`:''}</span></p></>
     :<><p className='text-xl font-semibold text-green-800 inline-flex items-center gap-2'><CheckCircle2 size={20}/> Every lead has an agent</p><p className='text-sm text-green-700 mt-1'>Nothing is waiting. New leads show up here{d.autoAssign?' only if auto-assign is switched off':''}.</p></>}</div>
    <div className={`flex items-center gap-3 text-sm ${d.unassigned||pool?'text-white/90':'text-green-800'}`}>
     {d.unassigned>0&&<button className='rounded-full bg-white text-teal font-semibold text-[12.5px] px-3.5 py-1.5 hover:bg-white/90 disabled:opacity-60' disabled={busy} onClick={async()=>{if(!confirm('Give every unassigned lead to a call-center agent using the rules below?'))return;setBusy(true);try{const r:any=await api('/modules/leads/actions/distribute',{method:'POST',body:'{}'});toast.push('ok',r.message||'Distributed');load();onDone?.();}catch(e:any){toast.push('err',e.message)}finally{setBusy(false)}}}>Distribute {d.unassigned} by the rules</button>}
     <span>Auto-assign</span>
     <button role='switch' aria-checked={d.autoAssign} aria-label='Auto-assign new leads' onClick={toggleAuto} className={`relative w-11 h-6 rounded-full transition ${d.autoAssign?'bg-gold':'bg-white/30'}`}><span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${d.autoAssign?'left-[22px]':'left-0.5'}`}/></button></div></div>
   {d.sources.length>0&&<div className='flex flex-wrap items-center gap-1.5 mt-4'><span className={`text-[12px] mr-1 ${d.unassigned||pool?'text-white/70':'text-green-800'}`}>Only from:</span>
    {[{source:'',unassigned:d.unassigned,uncontacted:d.uncontacted} as Src,...d.sources.filter(x=>poolOf(x)>0||x.source===source)].map(s=>{const sel=source===s.source;const n=s.source?srcTotal(s):d.unassigned+(again?d.uncontacted:0);
     return <button key={s.source||'all'} onClick={()=>setSource(s.source)} aria-pressed={sel} className={`px-3 py-1 rounded-full text-[12.5px] border transition ${sel?'bg-white text-teal border-white font-semibold':'border-white/30 text-white/85 hover:bg-white/10'} ${!(d.unassigned||pool)?'!border-green-300 !text-green-800 hover:!bg-green-100':''} ${sel&&!(d.unassigned||pool)?'!bg-green-700 !text-white':''}`}>{s.source||'All sources'} <b>{n}</b></button>;})}</div>}
   {d.uncontacted>0&&<label className={`flex items-start gap-2.5 text-[13px] mt-4 cursor-pointer ${d.unassigned||pool?'text-white/85':'text-green-800'}`}><input type='checkbox' className='mt-0.5' checked={again} onChange={e=>setAgain(e.target.checked)}/><span>Also re-divide <b>{d.uncontacted}</b> assigned lead{d.uncontacted===1?'':'s'} that nobody has called yet</span></label>}
   {(d.unassignedList||[]).length>0&&<div className='mt-4'><p className='text-[12px] text-white/70 mb-1.5'>Waiting without an agent (oldest first)</p><ul className='flex flex-wrap gap-1.5'>{d.unassignedList!.slice(0,12).map(l=><li key={l.id} className='text-[12px] rounded-full bg-white/10 px-2.5 py-1'>{l.code?<b>{l.code} </b>:null}{l.name} · {l.source||'—'}</li>)}{d.unassignedList!.length>12&&<li className='text-[12px] text-white/70 px-1 py-1'>+{d.unassignedList!.length-12} more</li>}</ul></div>}
  </section>

  <section className='bg-white rounded-2xl border border-slate-100 p-5'>
   <div className='flex flex-wrap items-start justify-between gap-3 mb-4'>
    <div><p className='text-[12px] tracking-[.14em] font-semibold text-gold'>AUTOMATIC DISTRIBUTION RULES</p><h3 className='font-semibold mt-0.5'>How new leads are shared {d.autoAssign?'':<span className='text-[12px] font-normal text-amber-700'>· auto-assign is off</span>}</h3>
     <p className='text-[12.5px] text-muted mt-0.5'>Only active call-center agents get leads. A paused agent or one at their limit is skipped. If nobody can take a lead, it stays unassigned and admins are notified.</p></div>
    <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Distribution mode'>{([['least_open','Fewest open leads'],['equal','Equal share']] as const).map(([k,l])=><button key={k} disabled={savingRules} onClick={()=>d.mode!==k&&saveRules(k)} aria-pressed={(d.mode||'least_open')===k} className={`px-3 py-1 rounded-full text-[12.5px] transition ${(d.mode||'least_open')===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div></div>
   {d.agents.length>0&&<div className='overflow-x-auto'><table className='w-full text-[13px]'><thead><tr className='text-left text-[12px] text-muted'><th className='py-1.5 pr-3 font-medium'>Agent</th><th className='py-1.5 pr-3 font-medium'>Open</th><th className='py-1.5 pr-3 font-medium'>This month</th><th className='py-1.5 pr-3 font-medium'>All time</th><th className='py-1.5 pr-3 font-medium'>Sales</th><th className='py-1.5 pr-3 font-medium'>Max open leads</th><th className='py-1.5 font-medium'>Taking new leads</th></tr></thead>
    <tbody>{d.agents.map(a=>{const r=rules[a.name]||{limit:0,paused:false};return <tr key={a.name} className='border-t border-slate-100'>
     <td className='py-2 pr-3 font-medium'>{a.name}{a.full&&!r.paused?<span className='ml-2 text-[11px] rounded-full bg-amber-50 text-amber-700 px-2 py-0.5'>at limit</span>:null}</td><td className='py-2 pr-3 tabular-nums'>{a.open}</td><td className='py-2 pr-3 tabular-nums'>{a.receivedThisMonth??'—'}</td><td className='py-2 pr-3 tabular-nums'>{a.total??'—'}</td><td className='py-2 pr-3 tabular-nums'>{a.converted??'—'}</td>
     <td className='py-2 pr-3'><input type='number' min={0} max={1000} aria-label={`Maximum open leads for ${a.name}`} className='field !w-24 !py-1' value={r.limit} onChange={e=>setRules(x=>({...x,[a.name]:{...r,limit:Math.max(0,Math.floor(Number(e.target.value)||0))}}))}/><span className='text-[11px] text-muted ml-1.5'>{r.limit?'':'no limit'}</span></td>
     <td className='py-2'><button role='switch' aria-checked={!r.paused} aria-label={`${a.name} takes new leads`} onClick={()=>setRules(x=>({...x,[a.name]:{...r,paused:!r.paused}}))} className={`relative w-10 h-5 rounded-full transition ${!r.paused?'bg-teal':'bg-slate-300'}`}><span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${!r.paused?'left-[22px]':'left-0.5'}`}/></button></td></tr>;})}</tbody></table></div>}
   {(d.inactiveAgents||[]).length>0&&<p className='text-[12px] text-muted mt-3'>Inactive (get no leads): {d.inactiveAgents!.map(a=>`${a.name} (${a.status.replace(/_/g,' ')})`).join(', ')}</p>}
   <div className='flex justify-end mt-3'><button className='btn-primary' disabled={!rulesChanged||savingRules} onClick={()=>saveRules()}>{savingRules?'Saving…':'Save agent limits'}</button></div>
  </section>

  {d.agents.length>1&&<section className='bg-white rounded-2xl border border-slate-100 p-5'>
   <p className='text-[12px] tracking-[.14em] font-semibold text-gold'>MOVE LEADS</p><h3 className='font-semibold mt-0.5'>Reassign an agent's open leads</h3>
   <p className='text-[12.5px] text-muted mt-0.5 mb-3'>For example when someone is on leave. Each lead keeps its calls and notes, and the move is saved in its assignment history.</p>
   <div className='grid sm:grid-cols-[1fr_1fr_auto] gap-2 items-center'>
    <select className='field' aria-label='Move leads from' value={mvFrom} onChange={e=>setMvFrom(e.target.value)}><option value=''>From agent…</option>{d.agents.filter(a=>a.open>0).map(a=><option key={a.name} value={a.name}>{a.name} · {a.open} open</option>)}{(d.inactiveAgents||[]).map(a=><option key={a.name} value={a.name}>{a.name} ({a.status.replace(/_/g,' ')})</option>)}</select>
    <select className='field' aria-label='Move leads to' value={mvTo} onChange={e=>setMvTo(e.target.value)}><option value='auto'>Share by the rules above</option>{d.agents.filter(a=>a.name!==mvFrom).map(a=><option key={a.name} value={a.name}>To {a.name}</option>)}</select>
    <button className='btn-primary' disabled={busy||!mvFrom} onClick={move}>Move leads</button></div>
   <label className='flex items-center gap-2 text-[13px] mt-2.5 cursor-pointer'><input type='checkbox' checked={mvOnly} onChange={e=>setMvOnly(e.target.checked)}/> Only leads nobody has called yet</label>
  </section>}

  <section className='bg-white rounded-2xl border border-slate-100 p-5'>
   <div className='flex flex-wrap items-center justify-between gap-3 mb-4'>
    <div><p className='text-[12px] tracking-[.14em] font-semibold text-gold'>STEP 2 · WHO GETS THEM</p><h3 className='font-semibold inline-flex items-center gap-2 mt-0.5'><Users size={16}/> Agents working today</h3><p className='text-[12.5px] text-muted mt-0.5'>Untick anyone who is off. Use + and − to give someone more or fewer.</p></div>
    <div className='flex flex-wrap items-center gap-2'>
     <div className='relative'><Search size={14} className='absolute left-3 top-3 text-muted'/><input aria-label='Find agent' placeholder='Find an agent…' className='!w-44' value={find} onChange={e=>setFind(e.target.value)}/></div>
     <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Workload'>{([['all','All'],['free','Lighter load'],['busy','Busier']] as const).map(([k,l])=><button key={k} onClick={()=>setShow(k)} aria-pressed={show===k} className={`px-3 py-1 rounded-full text-[12.5px] transition ${show===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
     <button className='btn-outline' onClick={splitEqually} disabled={!pool||!active.length}><Shuffle size={14}/> Split equally</button>
     <button className='btn-outline' onClick={()=>setGive({})} disabled={!total} aria-label='Clear numbers'><RotateCcw size={14}/> Clear</button></div></div>
   {d.agents.length===0?<p className='text-sm text-muted py-8 text-center'>No call-center agents yet. Add staff with the role “call center agent” (Users → Create Login does it for you).</p>
   :rows.length===0?<p className='text-sm text-muted py-8 text-center'>No agent matches this filter.</p>
   :<div className='grid md:grid-cols-2 gap-3'>{rows.map(a=>{const checked=!!on[a.name];const g=checked?give[a.name]||0:0;const idx=Math.max(0,d.agents.findIndex(x=>x.name===a.name));const c=TONES[idx%TONES.length];
    return <article key={a.name} className={`rounded-2xl border p-4 transition ${checked?'border-slate-200 bg-white':'border-slate-100 bg-slate-50/60 opacity-60'}`}>
     <div className='flex items-center gap-3'>
      <label className='flex items-center gap-3 flex-1 min-w-0 cursor-pointer'><input type='checkbox' aria-label={`${a.name} is working today`} checked={checked} onChange={e=>setOn(o=>({...o,[a.name]:e.target.checked}))}/>
       <span className='w-10 h-10 rounded-full grid place-items-center font-semibold text-white shrink-0' style={{background:c}}>{a.name[0]}</span>
       <span className='min-w-0'><span className='block text-sm font-semibold truncate'>{a.name}</span><span className='block text-[12px] text-muted'>{a.callsToday} call{a.callsToday===1?'':'s'} today{a.untouched?` · ${a.untouched} not called`:''}</span></span></label>
      <div className='flex items-center gap-1.5'>
       <button type='button' aria-label={`Fewer for ${a.name}`} disabled={!checked||g<=0} className='icon-btn' onClick={()=>setN(a.name,g-1)}><Minus size={15}/></button>
       <input aria-label={`Leads for ${a.name}`} type='number' min={0} disabled={!checked} className='field !w-16 text-center !py-1.5 font-semibold' value={g} onChange={e=>setN(a.name,Number(e.target.value))}/>
       <button type='button' aria-label={`More for ${a.name}`} disabled={!checked||left<=0} className='icon-btn' onClick={()=>setN(a.name,g+1)}><Plus size={15}/></button></div></div>
     <div className='mt-3.5'><div className='flex h-2 rounded-full bg-slate-100 overflow-hidden'><div style={{width:`${a.open/maxLoad*100}%`,background:c}}/><div style={{width:`${g/maxLoad*100}%`,background:`${c}55`}} className='transition-all'/></div>
      <p className='flex justify-between text-[12px] text-muted mt-1.5'><span>{a.open} open now{g>0&&<b className='text-ink'> + {g} new</b>}</span><span>→ <b className='text-ink'>{a.open+g}</b> open</span></p></div>
    </article>;})}</div>}
  </section>

  <div className='sticky bottom-3 z-10 bg-white/95 backdrop-blur rounded-2xl border border-slate-200 shadow-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-3'>
   <p className='text-sm'>Giving out <b>{total}</b> of <b>{pool}</b>{left>0&&<span className='text-amber-700'> · {left} will stay unassigned</span>}{left<0&&<span className='text-red-600'> · {-left} too many</span>}{left===0&&total>0&&<span className='text-green-700'> · everything shared</span>}</p>
   <button className='btn-primary' disabled={busy||total<=0||left<0} onClick={assign}>{busy?'Assigning…':`Assign ${total} lead${total===1?'':'s'}`}</button></div>
 </div>;
}
