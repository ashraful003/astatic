'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {Check,CalendarPlus,ArrowRight} from 'lucide-react';
import {api} from '@/lib/api';
import {useToast} from './ui';

// Inline "call result" panel. Fewest clicks possible:
//  • no luck (No answer / Busy / Switched off): ONE tap saves it and books the retry
//  • they answered: tap the result → tap a ready phrase (or type) → Save   (3 taps)
export type PLead={id:string;name:string;status:string};
const SPOKE:[string,string,string][]=[['Connected - Interested','Interested','good'],['Connected - Needs time','Needs time','teal'],['Appointment booked','Booked appointment','good'],['Connected - Not interested','Not interested','bad']];
const MISSED:[string,string][]=[['No answer','No answer'],['Busy','Busy'],['Switched off','Switched off']];
const PHRASES:Record<string,string[]>={
 'Connected - Interested':['Asked about price','Wants weekend slot','Wants doctor consultation','Will decide with family','Price list sent'],
 'Connected - Needs time':['Will decide with family','Waiting for salary','Comparing other clinics','Call after a few days','Busy right now'],
 'Appointment booked':['Booked consultation','Booked patch test','Date and time confirmed','Asked to arrive 10 min early'],
 'Connected - Not interested':['Price too high','Not needed right now','Chose another clinic','Too far from home','Just enquiring'],
 'WhatsApp - Replied':['Sent price list','Sent photos','Asked me to call','Wants more details']};
const TAGS=['Price shared','Services explained','Brochure / photos sent','Invited to visit the clinic','Consultation requested','Spoke to decision maker'];
const pad=(n:number)=>String(n).padStart(2,'0');
const at=(plusMin:number)=>{const d=new Date(Date.now()+plusMin*60000);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;};
const day=(plusDays:number,h:number)=>{const d=new Date();d.setDate(d.getDate()+plusDays);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(h)}:00`;};
const NEXT:[string,string,()=>string][]=[['none','None',()=>''],['1h','1 hour',()=>at(60)],['eve','Today 6 PM',()=>day(0,18)],['tom','Tomorrow 10 AM',()=>day(1,10)],['3d','In 3 days',()=>day(3,10)],['pick','Pick…',()=>'']];
const MIN:[string,number][]=[['<1',1],['2',2],['5',5],['10+',10]];
const tone=(on:boolean,t='teal')=>on?(t==='bad'?'bg-red-600 text-white border-red-600':t==='good'?'bg-green-700 text-white border-green-700':'bg-teal text-white border-teal'):'bg-white border-slate-200 text-ink/80 hover:border-gold';
const big=(on:boolean,t:string)=>`flex-1 min-w-[120px] px-3 py-2.5 rounded-xl border text-[13.5px] font-medium transition ${tone(on,t)}`;
const small=(on:boolean,t='teal')=>`px-3 py-1.5 rounded-lg border text-[12.5px] transition ${tone(on,t)}`;
const lbl='text-[11px] font-semibold tracking-[.12em] text-gold';

export default function LogPanel({lead,taskId,taskTitle,onSaved,onCancel}:{lead:PLead;taskId?:string;taskTitle?:string;onSaved:()=>void;onCancel:()=>void}){
 const toast=useToast();const router=useRouter();
 const [channel,setChannel]=useState<'Phone'|'WhatsApp'>('Phone');const [outcome,setOutcome]=useState('');const [note,setNote]=useState('');const [tags,setTags]=useState<string[]>([]);
 const [dur,setDur]=useState(0);const [next,setNext]=useState('tom');const [pick,setPick]=useState('');const [busy,setBusy]=useState(false);
 const spoke=/Connected|Appointment|Replied/.test(outcome);const chat=channel==='WhatsApp';

 const send=async(o:string,extra:{note?:string;tags?:string[];dur?:number;next?:string}={})=>{
  setBusy(true);
  try{
   const nx=extra.next??'';
   const r:any=await api(`/modules/leads/${lead.id}/actions/log_call`,{method:'POST',body:JSON.stringify({outcome:o,channel,tags:extra.tags||[],summary:(extra.note||'').trim(),durationMin:extra.dur||0,nextFollowUp:nx||undefined})});
   if(taskId)await api(`/modules/tasks/${taskId}/actions/complete`,{method:'POST',body:JSON.stringify({outcome:o,nextAction:nx?`Call back ${nx.replace('T',' ')}`:''})}).catch(()=>{});
   toast.push('ok',r.message||'Saved');onSaved();
   if(o==='Appointment booked')router.push(`/module/appointments/appointment-list?new=1&prefill=${encodeURIComponent(JSON.stringify({customer:lead.name,source:'Phone'}))}`);
  }catch(e:any){toast.push('err',e.message)}finally{setBusy(false)}
 };
 const nextVal=next==='pick'?pick:(NEXT.find(n=>n[0]===next)?.[2]()||'');
 const choose=(o:string)=>{setOutcome(o);setNext(/Not interested|Wrong number|Appointment/.test(o)?'none':'tom');};
 const addPhrase=(p:string)=>setNote(n=>n.includes(p)?n:(n.trim()?`${n.trim().replace(/[.,]$/,'')}. ${p}`:p));
 const noteOk=note.trim().length>=5;
 const saveSpoke=()=>{if(!noteOk){toast.push('err','Tap a phrase or write a few words about the talk');return;}if(next==='pick'&&!pick){toast.push('err','Pick the follow-up time');return;}send(outcome,{note,tags,dur,next:nextVal});};
 const chatOutcomes:[string,string,string][]=[['WhatsApp - Replied','Replied','good']];

 return <div className='space-y-3.5' onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&spoke&&!busy)saveSpoke();}}>
  <div className='flex flex-wrap items-center justify-between gap-2'>
   <p className={lbl}>HOW DID IT GO?{taskTitle&&<span className='ml-2 font-normal tracking-normal text-muted normal-case'>· {taskTitle}</span>}</p>
   <div className='inline-flex rounded-lg bg-slate-100 p-0.5' role='group' aria-label='Channel'>{(['Phone','WhatsApp'] as const).map(c=><button type='button' key={c} aria-pressed={channel===c} onClick={()=>{setChannel(c);setOutcome('');}} className={`px-2.5 py-1 rounded-md text-[12px] ${channel===c?'bg-white shadow-sm text-teal font-semibold':'text-muted'}`}>{c}</button>)}</div></div>

  {/* 1 — result */}
  {chat?<div className='flex flex-wrap gap-2'>
    {chatOutcomes.map(([v,l,t])=><button type='button' key={v} disabled={busy} aria-pressed={outcome===v} onClick={()=>choose(v)} className={big(outcome===v,t)}>{l}</button>)}
    <button type='button' disabled={busy} onClick={()=>send('WhatsApp - No reply',{next:''})} className={big(false,'teal')}>No reply yet <span className='text-[11px] text-muted'>· saves</span></button></div>
  :<>
   <div className='flex flex-wrap gap-2'>{SPOKE.map(([v,l,t])=><button type='button' key={v} disabled={busy} aria-pressed={outcome===v} onClick={()=>choose(v)} className={big(outcome===v,t)}>{l}</button>)}</div>
   <div className='flex flex-wrap items-center gap-2'><span className='text-[12px] text-muted'>Could not talk — one tap saves:</span>
    {MISSED.map(([v,l])=><button type='button' key={v} disabled={busy} onClick={()=>send(v,{next:''})} className={small(false)}>{l}</button>)}
    <button type='button' disabled={busy} onClick={()=>send('Wrong number')} className={small(false,'bad')}>Wrong number</button></div></>}

  {/* 2 — what was said: ready phrases + free text */}
  {spoke&&<div className='space-y-3.5 rounded-2xl bg-slate-50/70 border border-slate-100 p-3.5'>
   <div><p className={`${lbl} mb-1.5`}>WHAT WAS SAID <span className='text-red-600'>*</span></p>
    <div className='flex flex-wrap gap-1.5 mb-2'>{(PHRASES[outcome]||[]).map(p=><button type='button' key={p} onClick={()=>addPhrase(p)} className={`px-2.5 py-1 rounded-full border text-[12.5px] transition ${note.includes(p)?'bg-teal/10 border-teal text-teal':'bg-white border-slate-200 text-ink/80 hover:border-gold'}`}>+ {p}</button>)}</div>
    <textarea autoFocus className={`field min-h-[64px] ${noteOk?'':'!border-amber-300'}`} placeholder='Tap a phrase above, or type in your own words…' value={note} onChange={e=>setNote(e.target.value)}/></div>

   <div className='flex flex-wrap items-center gap-x-4 gap-y-2.5'>
    <div className='flex flex-wrap items-center gap-1.5'><span className='text-[12px] text-muted mr-1'>Tick</span>{TAGS.map(t=><label key={t} className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12.5px] cursor-pointer transition ${tags.includes(t)?'border-teal bg-teal/5 text-teal':'border-slate-200 bg-white hover:border-gold'}`}><input type='checkbox' className='w-3.5 h-3.5' checked={tags.includes(t)} onChange={e=>setTags(x=>e.target.checked?[...x,t]:x.filter(y=>y!==t))}/>{t}</label>)}</div></div>

   <div className='flex flex-wrap items-center gap-x-5 gap-y-2'>
    <div className='flex flex-wrap items-center gap-1.5'><span className='text-[12px] text-muted mr-1'>Call again</span>{NEXT.map(([k,l])=><button type='button' key={k} aria-pressed={next===k} onClick={()=>setNext(k)} className={small(next===k)}>{l}</button>)}{next==='pick'&&<input type='datetime-local' className='field !w-52 !py-1 !text-[12.5px]' value={pick} onChange={e=>setPick(e.target.value)}/>}</div>
    {!chat&&<div className='flex items-center gap-1.5'><span className='text-[12px] text-muted mr-1'>Talked (min)</span>{MIN.map(([l,v])=><button type='button' key={v} aria-pressed={dur===v} onClick={()=>setDur(dur===v?0:v)} className={small(dur===v)}>{l}</button>)}</div>}</div>

   <div className='flex flex-wrap items-center gap-3 pt-1'>
    <button type='button' className='btn-primary' disabled={busy||!noteOk} onClick={saveSpoke}>{busy?'Saving…':<>{outcome==='Appointment booked'?'Save & book':'Save & next'} <ArrowRight size={14}/></>}</button>
    <button type='button' className='btn-outline' onClick={onCancel}>Cancel</button>
    <span className='text-[12px] text-muted'>{noteOk?(outcome==='Appointment booked'?<span className='inline-flex items-center gap-1'><CalendarPlus size={12}/> Booking form opens next · Ctrl+Enter to save</span>:'Ctrl+Enter to save'):'Add what was said to save'}</span></div>
  </div>}

  {!spoke&&<button type='button' className='text-[12.5px] text-muted hover:text-ink' onClick={onCancel}>Close</button>}
 </div>;
}
