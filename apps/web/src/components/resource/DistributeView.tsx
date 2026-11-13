'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {Minus,Plus,Shuffle,Users,CheckCircle2} from 'lucide-react';
import {api} from '@/lib/api';
import {useToast} from '../ui';

type Agent={name:string;open:number;untouched:number;callsToday:number};
type Ov={autoAssign:boolean;unassigned:number;uncontacted:number;agents:Agent[]};

export default function DistributeView({refreshKey,onDone}:{refreshKey:number;onDone?:()=>void}){
 const toast=useToast();
 const [d,setD]=useState<Ov|null>(null);const [err,setErr]=useState('');const [busy,setBusy]=useState(false);
 const [on,setOn]=useState<Record<string,boolean>>({});const [give,setGive]=useState<Record<string,number>>({});const [again,setAgain]=useState(false);

 const load=useCallback(()=>{setErr('');api<Ov>('/system/distribution').then(r=>{setD(r);setOn(o=>{const n:Record<string,boolean>={};r.agents.forEach(a=>{n[a.name]=o[a.name]??true;});return n;});}).catch(e=>setErr(e.message));},[]);
 useEffect(()=>{load()},[load,refreshKey]);

 const pool=d?d.unassigned+(again?d.uncontacted:0):0;
 const active=useMemo(()=>(d?.agents||[]).filter(a=>on[a.name]),[d,on]);

 // Fair split: everyone gets the same number; the leftovers go to whoever has the fewest open leads.
 const splitEqually=useCallback(()=>{
  if(!d)return;const list=[...active].sort((a,b)=>a.open-b.open);const g:Record<string,number>={};
  if(list.length){const base=Math.floor(pool/list.length);let rest=pool-base*list.length;list.forEach(a=>{g[a.name]=base+(rest>0?1:0);if(rest>0)rest--;});}
  setGive(g);
 },[d,active,pool]);
 // re-split whenever the pool or the set of working agents changes
 useEffect(()=>{splitEqually()},[d?.unassigned,d?.uncontacted,again,JSON.stringify(on)]); // eslint-disable-line

 const total=active.reduce((s,a)=>s+(give[a.name]||0),0);const left=pool-total;
 const setN=(name:string,v:number)=>setGive(g=>({...g,[name]:Math.max(0,Math.min(pool,Math.floor(v)||0))}));

 const assign=async()=>{
  setBusy(true);
  try{const r:any=await api('/system/distribution',{method:'POST',body:JSON.stringify({plan:active.map(a=>({agent:a.name,count:give[a.name]||0})),includeUncontacted:again})});
   toast.push('ok',`${r.assigned} lead${r.assigned===1?'':'s'} assigned${r.remaining?` · ${r.remaining} still unassigned`:''}`);load();onDone?.();
  }catch(e:any){toast.push('err',e.message)}finally{setBusy(false)}
 };
 const toggleAuto=async()=>{if(!d)return;const next=!d.autoAssign;setD({...d,autoAssign:next});try{await api('/system/distribution/auto',{method:'POST',body:JSON.stringify({on:next})});toast.push('ok',next?'New leads will be shared automatically':'New leads will wait here until you divide them');}catch(e:any){setD(d);toast.push('err',e.message)}};

 if(err)return <div className='panel text-red-600 text-sm'>{err}</div>;
 if(!d)return <div className='h-64 rounded-2xl bg-white border border-slate-100 animate-pulse'/>;
 return <div className='space-y-5'>
  <section className={`rounded-2xl p-6 ${d.unassigned?'bg-teal text-white':'bg-green-50 border border-green-100'}`}>
   <div className='flex flex-wrap items-center justify-between gap-5'>
    <div>{d.unassigned?<><p className='text-[13px] text-white/70'>Waiting to be assigned</p><p className='text-5xl font-semibold leading-none mt-1'>{d.unassigned}</p><p className='text-sm text-white/70 mt-2'>lead{d.unassigned===1?'':'s'} without an agent</p></>
     :<><p className='text-xl font-semibold text-green-800 inline-flex items-center gap-2'><CheckCircle2 size={20}/> Every lead has an agent</p><p className='text-sm text-green-700 mt-1'>Nothing waiting. New leads will show up here{d.autoAssign?' only if auto-assign is switched off':''}.</p></>}</div>
    {d.uncontacted>0&&<label className={`flex items-start gap-2.5 text-sm max-w-xs cursor-pointer ${d.unassigned?'text-white/85':'text-green-800'}`}><input type='checkbox' className='mt-1' checked={again} onChange={e=>setAgain(e.target.checked)}/><span>Also re-divide <b>{d.uncontacted}</b> assigned lead{d.uncontacted===1?'':'s'} that nobody has called yet</span></label>}
   </div></section>

  <section className='bg-white rounded-2xl border border-slate-100 p-5'>
   <div className='flex flex-wrap items-center justify-between gap-3 mb-4'>
    <div><h3 className='font-semibold inline-flex items-center gap-2'><Users size={16}/> Agents working today</h3><p className='text-[12.5px] text-muted mt-0.5'>Untick anyone who is off. Change a number to give someone more or fewer.</p></div>
    <button className='btn-outline' onClick={splitEqually} disabled={!pool||!active.length}><Shuffle size={14}/> Split equally</button></div>
   {d.agents.length===0?<p className='text-sm text-muted py-8 text-center'>No call-center agents yet. Add staff with the role “call center agent” (Users → Create Login does it for you).</p>
   :<ul className='divide-y divide-slate-100'>{d.agents.map(a=>{const checked=!!on[a.name];const g=give[a.name]||0;
    return <li key={a.name} className={`flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5 ${checked?'':'opacity-50'}`}>
     <label className='flex items-center gap-3 flex-1 min-w-[200px] cursor-pointer'><input type='checkbox' checked={checked} onChange={e=>setOn(o=>({...o,[a.name]:e.target.checked}))}/>
      <span className='w-9 h-9 rounded-full bg-cream text-teal grid place-items-center font-semibold text-sm shrink-0'>{a.name[0]}</span>
      <span className='min-w-0'><span className='block text-sm font-medium truncate'>{a.name}</span><span className='block text-[12px] text-muted'>{a.open} open · {a.untouched} not called · {a.callsToday} call{a.callsToday===1?'':'s'} today</span></span></label>
     <div className='flex items-center gap-2'>
      <button type='button' aria-label={`Fewer for ${a.name}`} disabled={!checked||g<=0} className='icon-btn' onClick={()=>setN(a.name,g-1)}><Minus size={15}/></button>
      <input aria-label={`Leads for ${a.name}`} type='number' min={0} disabled={!checked} className='field !w-20 text-center !py-1.5 font-semibold' value={checked?g:0} onChange={e=>setN(a.name,Number(e.target.value))}/>
      <button type='button' aria-label={`More for ${a.name}`} disabled={!checked||left<=0} className='icon-btn' onClick={()=>setN(a.name,g+1)}><Plus size={15}/></button></div>
     <span className='w-24 text-right text-[12.5px] text-muted'>→ <b className='text-ink'>{a.open+(checked?g:0)}</b> open</span>
    </li>;})}</ul>}
   <div className='flex flex-wrap items-center justify-between gap-3 mt-4 pt-4 border-t border-slate-100'>
    <p className='text-sm'>Giving out <b>{total}</b> of <b>{pool}</b>{left>0&&<span className='text-amber-700'> · {left} will stay unassigned</span>}{left<0&&<span className='text-red-600'> · {-left} too many</span>}</p>
    <button className='btn-primary' disabled={busy||total<=0||left<0} onClick={assign}>{busy?'Assigning…':`Assign ${total} lead${total===1?'':'s'}`}</button></div>
  </section>

  <section className='bg-white rounded-2xl border border-slate-100 p-5 flex flex-wrap items-center justify-between gap-4'>
   <div className='max-w-xl'><p className='font-medium text-sm'>Auto-assign new leads</p><p className='text-[12.5px] text-muted mt-0.5'>{d.autoAssign?'On: each new lead goes straight to the agent with the fewest open leads.':'Off: new leads wait on this page until you divide them.'}</p></div>
   <button role='switch' aria-checked={d.autoAssign} onClick={toggleAuto} className={`relative w-11 h-6 rounded-full transition ${d.autoAssign?'bg-teal':'bg-slate-300'}`}><span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${d.autoAssign?'left-[22px]':'left-0.5'}`}/></button>
  </section>
 </div>;
}
