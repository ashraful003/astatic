'use client';
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {Phone,MessageCircle,Check,Timer,CalendarPlus} from 'lucide-react';
import {api} from '@/lib/api';
import {Modal,useToast} from './ui';
import {pretty} from '@/lib/format';

export type QLead={id:string;name:string;phone?:string;status:string;callCount?:number};
type Task={id:string;title:string};

const SPOKE:[string,string][]=[['Connected - Interested','Interested'],['Connected - Needs time','Needs time'],['Appointment booked','Appointment booked'],['Connected - Not interested','Not interested']];
const MISSED:[string,string][]=[['No answer','No answer'],['Busy','Busy'],['Switched off','Switched off'],['Call back later','Asked to call later'],['Wrong number','Wrong number']];
const CHAT:[string,string][]=[['WhatsApp - Replied','Replied'],['WhatsApp - No reply','No reply yet']];
const TAGS=['Price shared','Services explained','Brochure / photos sent','Invited to visit the clinic','Consultation requested','Spoke to the decision maker'];
const pad=(n:number)=>String(n).padStart(2,'0');
const at=(plusMin:number)=>{const d=new Date(Date.now()+plusMin*60000);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;};
const day=(plusDays:number,h:number)=>{const d=new Date();d.setDate(d.getDate()+plusDays);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(h)}:00`;};
const NEXT:[string,string,()=>string][]=[['none','No follow-up',()=>''],['1h','In 1 hour',()=>at(60)],['eve','Today 6 PM',()=>day(0,18)],['tom','Tomorrow 10 AM',()=>day(1,10)],['pick','Pick a time…',()=>'']];
const DUR:[string,number][]=[['Under 1 min',1],['About 2 min',2],['About 5 min',5],['10 min +',10]];
const needsNothing=(o:string)=>/Not interested|Wrong number|Appointment booked/.test(o);
const retryBy=(o:string)=>/No answer|Busy|Switched off|No reply/.test(o);

export default function QuickLog({lead,task,onClose,onSaved}:{lead:QLead;task?:Task|null;onClose:()=>void;onSaved:()=>void}){
 const toast=useToast();const router=useRouter();
 const [channel,setChannel]=useState<'Phone'|'WhatsApp'>('Phone');const [outcome,setOutcome]=useState('');const [tags,setTags]=useState<string[]>([]);
 const [dur,setDur]=useState(0);const [next,setNext]=useState('');const [pick,setPick]=useState('');const [note,setNote]=useState('');const [book,setBook]=useState(true);const [busy,setBusy]=useState(false);
 const [t0,setT0]=useState<number|null>(null);const [secs,setSecs]=useState(0);const timer=useRef<any>(null);
 useEffect(()=>{if(t0===null)return;timer.current=setInterval(()=>setSecs(Math.round((Date.now()-t0)/1000)),1000);return()=>clearInterval(timer.current);},[t0]);
 const startTimer=()=>{if(t0===null){setT0(Date.now());setSecs(0);}};
 const phoneDigits=String(lead.phone||'').replace(/\D/g,'');
 const pickOutcome=(o:string)=>{setOutcome(o);setNext(needsNothing(o)?'none':retryBy(o)?'auto':/Needs time|Interested|Call back/.test(o)?'tom':'none');};
 const nextVal=next==='pick'?pick:next==='auto'||next==='none'||!next?'':(NEXT.find(n=>n[0]===next)?.[2]()||'');
 const minutes=t0!==null&&secs>0?Math.max(1,Math.round(secs/60)):dur;
 const chat=channel==='WhatsApp';
 const mm=`${pad(Math.floor(secs/60))}:${pad(secs%60)}`;

 const save=async()=>{
  if(!outcome){toast.push('err','Tap how the call went');return;}
  if(next==='pick'&&!pick){toast.push('err','Pick the follow-up date and time');return;}
  setBusy(true);
  try{
   const r:any=await api(`/modules/leads/${lead.id}/actions/log_call`,{method:'POST',body:JSON.stringify({outcome,channel,tags,summary:note.trim(),durationMin:/Connected|Appointment|Replied/.test(outcome)?minutes:0,nextFollowUp:nextVal||undefined})});
   if(task)await api(`/modules/tasks/${task.id}/actions/complete`,{method:'POST',body:JSON.stringify({outcome,nextAction:nextVal?`Call back ${nextVal.replace('T',' ')}`:''})}).catch(()=>{});
   toast.push('ok',r.message||'Saved');onSaved();onClose();
   if(outcome==='Appointment booked'&&book)router.push(`/module/appointments/appointment-list?new=1&prefill=${encodeURIComponent(JSON.stringify({customer:lead.name,source:'Phone'}))}`);
  }catch(e:any){toast.push('err',e.message)}finally{setBusy(false)}
 };
 const chip=(on:boolean,tone='teal')=>`px-3.5 py-2 rounded-xl border text-[13px] transition text-left ${on?(tone==='bad'?'bg-red-600 text-white border-red-600':tone==='good'?'bg-green-700 text-white border-green-700':'bg-teal text-white border-teal'):'bg-white border-slate-200 text-ink/80 hover:border-gold'}`;

 return <Modal wide title={`Call result — ${lead.name}`} eyebrow={task?task.title:`${pretty(lead.status)}${lead.callCount?` · call #${lead.callCount+1}`:' · first call'}`} onClose={onClose}>
  <div className='p-6 space-y-6'>
   {/* 1. reach the customer on your own phone / WhatsApp */}
   <div className='rounded-2xl bg-slate-50 p-4 flex flex-wrap items-center gap-3'>
    <div className='min-w-0 flex-1'><p className='text-[12px] text-muted'>Customer</p><p className='font-semibold'>{lead.name}</p><p className='text-sm text-muted'>{lead.phone||'No phone number on record'}</p></div>
    {lead.phone&&<><a href={`tel:${lead.phone}`} onClick={()=>{setChannel('Phone');startTimer();}} className='btn-primary'><Phone size={14}/> Call</a>
     <a href={`https://wa.me/${phoneDigits}`} target='_blank' rel='noreferrer' onClick={()=>{setChannel('WhatsApp');startTimer();}} className='btn-outline !text-green-700'><MessageCircle size={14}/> WhatsApp</a></>}
    {t0!==null&&<span className='inline-flex items-center gap-1.5 text-sm font-medium bg-white border border-slate-200 rounded-full px-3 py-1.5 tabular-nums'><Timer size={14} className='text-amber-600'/> {mm}</span>}
   </div>
   <p className='text-[12.5px] text-muted -mt-3'>Call from your own phone or WhatsApp, then come back here and tap the result. No typing needed.</p>

   {/* 2. channel */}
   <div><p className='text-[12px] font-semibold tracking-[.12em] text-gold mb-2'>1 · HOW DID YOU REACH THEM?</p>
    <div className='inline-flex rounded-xl bg-slate-100 p-1' role='group'>{(['Phone','WhatsApp'] as const).map(c=><button type='button' key={c} aria-pressed={channel===c} onClick={()=>{setChannel(c);if(outcome&&(c==='WhatsApp')!==outcome.startsWith('WhatsApp'))setOutcome('');}} className={`px-4 py-1.5 rounded-lg text-[13px] ${channel===c?'bg-white shadow-sm text-teal font-semibold':'text-muted'}`}>{c==='Phone'?'Phone call':'WhatsApp chat'}</button>)}</div></div>

   {/* 3. result */}
   <div><p className='text-[12px] font-semibold tracking-[.12em] text-gold mb-2'>2 · HOW DID IT GO?</p>
    {chat?<div className='flex flex-wrap gap-2'>{CHAT.map(([v,l])=><button type='button' key={v} aria-pressed={outcome===v} onClick={()=>pickOutcome(v)} className={chip(outcome===v,v==='WhatsApp - Replied'?'good':'teal')}>{l}</button>)}</div>
    :<div className='space-y-3'>
     <div><p className='text-[12px] text-muted mb-1.5'>They picked up</p><div className='flex flex-wrap gap-2'>{SPOKE.map(([v,l])=><button type='button' key={v} aria-pressed={outcome===v} onClick={()=>pickOutcome(v)} className={chip(outcome===v,v==='Connected - Not interested'?'bad':v==='Appointment booked'||v==='Connected - Interested'?'good':'teal')}>{l}</button>)}</div></div>
     <div><p className='text-[12px] text-muted mb-1.5'>Could not talk</p><div className='flex flex-wrap gap-2'>{MISSED.map(([v,l])=><button type='button' key={v} aria-pressed={outcome===v} onClick={()=>pickOutcome(v)} className={chip(outcome===v,v==='Wrong number'?'bad':'teal')}>{l}</button>)}</div></div></div>}</div>

   {/* 4. what was done */}
   <div><p className='text-[12px] font-semibold tracking-[.12em] text-gold mb-2'>3 · WHAT DID YOU DO? <span className='font-normal tracking-normal text-muted'>(tick all that apply)</span></p>
    <div className='grid sm:grid-cols-2 gap-2'>{TAGS.map(t=><label key={t} className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] cursor-pointer transition ${tags.includes(t)?'border-teal bg-teal/5':'border-slate-200 hover:border-gold'}`}><input type='checkbox' className='w-4 h-4' checked={tags.includes(t)} onChange={e=>setTags(x=>e.target.checked?[...x,t]:x.filter(y=>y!==t))}/>{t}</label>)}</div></div>

   {/* 5. duration */}
   {outcome&&/Connected|Appointment|Replied/.test(outcome)&&<div><p className='text-[12px] font-semibold tracking-[.12em] text-gold mb-2'>HOW LONG DID YOU TALK?{t0!==null&&secs>0&&<span className='font-normal tracking-normal text-muted'> · timer says {mm}</span>}</p>
    <div className='flex flex-wrap gap-2'>{DUR.map(([l,v])=><button type='button' key={v} aria-pressed={minutes===v&&t0===null} onClick={()=>{setDur(v);setT0(null);clearInterval(timer.current);}} className={chip(t0===null&&dur===v)}>{l}</button>)}</div></div>}

   {/* 6. next step */}
   {outcome&&<div><p className='text-[12px] font-semibold tracking-[.12em] text-gold mb-2'>4 · WHEN TO CALL AGAIN?</p>
    {next==='auto'&&<p className='text-[12.5px] text-muted mb-2'>We will remind you tomorrow at 10 AM. Choose another time if you prefer.</p>}
    <div className='flex flex-wrap gap-2'>{NEXT.map(([k,l])=><button type='button' key={k} aria-pressed={next===k} onClick={()=>setNext(k)} className={chip(next===k)}>{l}</button>)}</div>
    {next==='pick'&&<input type='datetime-local' className='field !w-64 mt-2' value={pick} onChange={e=>setPick(e.target.value)}/>}</div>}

   {/* 7. optional note */}
   <div><p className='text-[12px] font-semibold tracking-[.12em] text-gold mb-2'>NOTE <span className='font-normal tracking-normal text-muted'>(optional — only if there is something worth remembering)</span></p>
    <textarea className='field min-h-[70px]' placeholder='e.g. Wants the weekend slot. Husband will decide.' value={note} onChange={e=>setNote(e.target.value)}/></div>

   {outcome==='Appointment booked'&&<label className='flex items-center gap-2.5 text-[13px] rounded-xl bg-green-50 border border-green-100 px-4 py-3 cursor-pointer'><input type='checkbox' className='w-4 h-4' checked={book} onChange={e=>setBook(e.target.checked)}/><CalendarPlus size={15} className='text-green-700'/> Open the booking form after saving, so the appointment goes in the calendar</label>}

   <div className='flex items-center justify-end gap-2 pt-2 border-t border-slate-100'>
    <button type='button' className='btn-outline' onClick={onClose}>Cancel</button>
    <button type='button' className='btn-primary' disabled={busy||!outcome} onClick={save}><Check size={14}/> {busy?'Saving…':'Save result'}</button></div>
  </div></Modal>;
}
