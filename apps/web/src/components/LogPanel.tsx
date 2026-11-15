'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {Check,CalendarPlus} from 'lucide-react';
import {api} from '@/lib/api';
import {useToast} from './ui';

// Inline "call result" panel. Fewest clicks possible:
//  • didn't reach them (No answer / Busy / Switched off): ONE tap saves it and books the retry
//  • they answered: tap the result → type what was said → Save
export type PLead={id:string;name:string;status:string};
const SPOKE:[string,string][]=[['Connected - Interested','Interested'],['Connected - Needs time','Needs time'],['Appointment booked','Booked appointment'],['Connected - Not interested','Not interested']];
const MISSED:[string,string][]=[['No answer','No answer'],['Busy','Busy'],['Switched off','Switched off']];
const MORE_MISSED:[string,string][]=[['Call back later','Asked to call later'],['Wrong number','Wrong number']];
const CHAT:[string,string][]=[['WhatsApp - Replied','Replied'],['WhatsApp - No reply','No reply yet']];
const TAGS=['Price shared','Services explained','Brochure / photos sent','Invited to visit the clinic','Consultation requested','Spoke to the decision maker'];
const pad=(n:number)=>String(n).padStart(2,'0');
const at=(plusMin:number)=>{const d=new Date(Date.now()+plusMin*60000);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;};
const day=(plusDays:number,h:number)=>{const d=new Date();d.setDate(d.getDate()+plusDays);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(h)}:00`;};
const NEXT:[string,string,()=>string][]=[['none','No follow-up',()=>''],['1h','In 1 hour',()=>at(60)],['eve','Today 6 PM',()=>day(0,18)],['tom','Tomorrow 10 AM',()=>day(1,10)],['pick','Pick a time…',()=>'']];
const DUR:[string,number][]=[['Under 1 min',1],['About 2 min',2],['About 5 min',5],['10 min +',10]];
const chip=(on:boolean,tone='teal')=>`px-3 py-1.5 rounded-lg border text-[13px] transition ${on?(tone==='bad'?'bg-red-600 text-white border-red-600':tone==='good'?'bg-green-700 text-white border-green-700':'bg-teal text-white border-teal'):'bg-white border-slate-200 text-ink/80 hover:border-gold'}`;

export default function LogPanel({lead,taskId,taskTitle,onSaved,onCancel}:{lead:PLead;taskId?:string;taskTitle?:string;onSaved:()=>void;onCancel:()=>void}){
 const toast=useToast();const router=useRouter();
 const [channel,setChannel]=useState<'Phone'|'WhatsApp'>('Phone');const [outcome,setOutcome]=useState('');const [note,setNote]=useState('');const [tags,setTags]=useState<string[]>([]);
 const [dur,setDur]=useState(0);const [next,setNext]=useState('tom');const [pick,setPick]=useState('');const [more,setMore]=useState(false);const [book,setBook]=useState(true);const [busy,setBusy]=useState(false);
 const spoke=/Connected|Appointment|Replied/.test(outcome);

 const send=async(o:string,extra:{note?:string;tags?:string[];dur?:number;next?:string}={})=>{
  setBusy(true);
  try{
   const nx=extra.next??'';
   const r:any=await api(`/modules/leads/${lead.id}/actions/log_call`,{method:'POST',body:JSON.stringify({outcome:o,channel,tags:extra.tags||[],summary:(extra.note||'').trim(),durationMin:extra.dur||0,nextFollowUp:nx||undefined})});
   if(taskId)await api(`/modules/tasks/${taskId}/actions/complete`,{method:'POST',body:JSON.stringify({outcome:o,nextAction:nx?`Call back ${nx.replace('T',' ')}`:''})}).catch(()=>{});
   toast.push('ok',r.message||'Saved');onSaved();
   if(o==='Appointment booked'&&book)router.push(`/module/appointments/appointment-list?new=1&prefill=${encodeURIComponent(JSON.stringify({customer:lead.name,source:'Phone'}))}`);
  }catch(e:any){toast.push('err',e.message)}finally{setBusy(false)}
 };
 const nextVal=next==='pick'?pick:(NEXT.find(n=>n[0]===next)?.[2]()||'');
 const choose=(o:string)=>{setOutcome(o);setNext(/Not interested|Wrong number|Appointment/.test(o)?'none':'tom');};
 const saveSpoke=()=>{if(note.trim().length<5){toast.push('err','Write what you talked about (a few words is enough)');return;}if(next==='pick'&&!pick){toast.push('err','Pick the follow-up time');return;}send(outcome,{note,tags,dur,next:nextVal});};

 return <div className='space-y-4'>
  {taskTitle&&<p className='text-[12.5px] text-muted'>Follow-up: <b className='text-ink'>{taskTitle}</b></p>}
  <div className='flex flex-wrap items-center gap-2'>
   <span className='text-[12px] text-muted mr-1'>I used</span>
   <div className='inline-flex rounded-lg bg-slate-100 p-0.5' role='group'>{(['Phone','WhatsApp'] as const).map(c=><button type='button' key={c} aria-pressed={channel===c} onClick={()=>{setChannel(c);setOutcome('');}} className={`px-3 py-1 rounded-md text-[12.5px] ${channel===c?'bg-white shadow-sm text-teal font-semibold':'text-muted'}`}>{c}</button>)}</div></div>

  <div>
   <p className='text-[12px] font-semibold tracking-[.12em] text-gold mb-2'>HOW DID IT GO?</p>
   {channel==='Phone'?<div className='space-y-2'>
    <div className='flex flex-wrap items-center gap-2'><span className='text-[12px] text-muted w-24'>They answered</span>{SPOKE.map(([v,l])=><button type='button' key={v} disabled={busy} aria-pressed={outcome===v} onClick={()=>choose(v)} className={chip(outcome===v,v==='Connected - Not interested'?'bad':v==='Appointment booked'||v==='Connected - Interested'?'good':'teal')}>{l}</button>)}</div>
    <div className='flex flex-wrap items-center gap-2'><span className='text-[12px] text-muted w-24'>No luck <span className='text-[11px]'>(1 tap saves)</span></span>{MISSED.map(([v,l])=><button type='button' key={v} disabled={busy} onClick={()=>send(v,{next:''})} className={chip(false)}>{l}</button>)}
     {MORE_MISSED.map(([v,l])=><button type='button' key={v} disabled={busy} aria-pressed={outcome===v} onClick={()=>{if(v==='Wrong number')send(v);else choose(v);}} className={chip(outcome===v,v==='Wrong number'?'bad':'teal')}>{l}</button>)}</div></div>
   :<div className='flex flex-wrap items-center gap-2'>{CHAT.map(([v,l])=><button type='button' key={v} disabled={busy} aria-pressed={outcome===v} onClick={()=>{if(v==='WhatsApp - No reply')send(v,{next:''});else choose(v);}} className={chip(outcome===v,v==='WhatsApp - Replied'?'good':'teal')}>{l}{v==='WhatsApp - No reply'?' (1 tap)':''}</button>)}</div>}
  </div>

  {outcome&&!spoke&&outcome==='Call back later'&&<div className='space-y-2'><textarea className='field min-h-[60px]' placeholder='Optional note, e.g. in a meeting, call after 5 pm' value={note} onChange={e=>setNote(e.target.value)}/>
   <div className='flex flex-wrap gap-2'>{NEXT.filter(n=>n[0]!=='none').map(([k,l])=><button type='button' key={k} aria-pressed={next===k} onClick={()=>setNext(k)} className={chip(next===k)}>{l}</button>)}</div>
   {next==='pick'&&<input type='datetime-local' className='field !w-60' value={pick} onChange={e=>setPick(e.target.value)}/>}
   <button type='button' className='btn-primary' disabled={busy||(next==='pick'&&!pick)} onClick={()=>send(outcome,{note,next:nextVal})}><Check size={14}/> Save</button></div>}

  {spoke&&<div className='space-y-4'>
   <div><p className='text-[12px] font-semibold tracking-[.12em] text-gold mb-1.5'>WHAT DID YOU TALK ABOUT? <span className='text-red-600'>*</span></p>
    <textarea autoFocus className={`field min-h-[96px] ${note.trim().length<5?'!border-amber-300':''}`} placeholder='What the customer said and what you explained. A few words is enough.' value={note} onChange={e=>setNote(e.target.value)}/></div>
   <div><p className='text-[12px] font-semibold tracking-[.12em] text-gold mb-1.5'>TICK WHAT YOU DID</p>
    <div className='flex flex-wrap gap-2'>{TAGS.map(t=><label key={t} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[13px] cursor-pointer transition ${tags.includes(t)?'border-teal bg-teal/5':'border-slate-200 hover:border-gold'}`}><input type='checkbox' className='w-4 h-4' checked={tags.includes(t)} onChange={e=>setTags(x=>e.target.checked?[...x,t]:x.filter(y=>y!==t))}/>{t}</label>)}</div></div>
   <div><p className='text-[12px] font-semibold tracking-[.12em] text-gold mb-1.5'>CALL AGAIN</p>
    <div className='flex flex-wrap gap-2'>{NEXT.map(([k,l])=><button type='button' key={k} aria-pressed={next===k} onClick={()=>setNext(k)} className={chip(next===k)}>{l}</button>)}</div>
    {next==='pick'&&<input type='datetime-local' className='field !w-60 mt-2' value={pick} onChange={e=>setPick(e.target.value)}/>}</div>
   {channel==='Phone'&&<div><button type='button' className='text-[12.5px] text-teal hover:underline' onClick={()=>setMore(m=>!m)}>{more?'Hide':'Add'} call length</button>{more&&<div className='flex flex-wrap gap-2 mt-2'>{DUR.map(([l,v])=><button type='button' key={v} aria-pressed={dur===v} onClick={()=>setDur(v)} className={chip(dur===v)}>{l}</button>)}</div>}</div>}
   {outcome==='Appointment booked'&&<label className='flex items-center gap-2.5 text-[13px] rounded-xl bg-green-50 border border-green-100 px-4 py-2.5 cursor-pointer'><input type='checkbox' className='w-4 h-4' checked={book} onChange={e=>setBook(e.target.checked)}/><CalendarPlus size={15} className='text-green-700'/> Open the booking form after saving</label>}
   <div className='flex items-center gap-2'><button type='button' className='btn-primary' disabled={busy||note.trim().length<5} onClick={saveSpoke}><Check size={14}/> {busy?'Saving…':'Save result'}</button><button type='button' className='btn-outline' onClick={onCancel}>Cancel</button></div>
  </div>}

  {!spoke&&outcome!=='Call back later'&&<button type='button' className='text-[12.5px] text-muted hover:text-ink' onClick={onCancel}>Close</button>}
 </div>;
}
