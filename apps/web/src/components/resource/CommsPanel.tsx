'use client';
// Client card → Communications (PDF p136): channel filter, upcoming/past counts, jump to a month, print, WhatsApp,
// and a timeline grouped by month and day. Items come from the patient summary (messages, calls, reminders).
import React,{useMemo,useState} from 'react';
import {CalendarDays,Check,Clock3,Mail,MessageCircle,MessageSquare,PhoneCall,Printer,Send} from 'lucide-react';
import {pretty} from '@/lib/format';

type Any=Record<string,any>;
const iconOf=(c:Any)=>c.kind==='call'?PhoneCall:/mail/i.test(String(c.channel))?Mail:/whatsapp/i.test(String(c.channel))?MessageCircle:c.kind==='sent'?Send:MessageSquare;
const waNumber=(ph:string)=>{let d=String(ph||'').replace(/\D/g,'');if(d.startsWith('01')&&d.length===11)d='88'+d;return d;};

export default function CommsPanel({comms,phone}:{comms:Any[];phone?:string}){
 const [ch,setCh]=useState('all');const [jump,setJump]=useState('');
 const now=Date.now();const isUp=(c:Any)=>!!c.at&&new Date(c.at).getTime()>now;
 const channels=useMemo(()=>{const m=new Map<string,number>();for(const c of comms){const k=String(c.kind==='call'?'Calls':c.channel||'Other');m.set(k,(m.get(k)||0)+1);}return [...m.entries()];},[comms]);
 const list=comms.filter(c=>ch==='all'||(c.kind==='call'?'Calls':String(c.channel||'Other'))===ch).slice().sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));
 const up=list.filter(isUp),past=list.filter(c=>!isUp(c));
 const groups=useMemo(()=>{const out:{month:string;key:string;days:{day:string;items:Any[]}[]}[]=[];
  for(const c of past){const d=new Date(c.at||0);const mk=isNaN(d.getTime())?'Undated':`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
   let g=out.find(x=>x.key===mk);if(!g){g={key:mk,month:isNaN(d.getTime())?'Undated':d.toLocaleDateString('en-GB',{month:'long',year:'numeric'}).toUpperCase(),days:[]};out.push(g);}
   const dk=isNaN(d.getTime())?'—':d.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'});let dd=g.days.find(x=>x.day===dk);if(!dd){dd={day:dk,items:[]};g.days.push(dd);}dd.items.push(c);}
  return out;},[past]);
 const ago=(v:any)=>{const t=new Date(v).getTime();if(isNaN(t))return '';const days=Math.floor((now-t)/864e5);return days<1?'today':days<30?`${days} day${days===1?'':'s'} ago`:`${Math.floor(days/30)} mo ago`;};
 const go=(m:string)=>{setJump(m);const el=document.getElementById(`comms-${m}`);if(el)el.scrollIntoView({behavior:'smooth',block:'start'});};
 const Item=({c}:{c:Any})=>{const I=iconOf(c);return <div className='flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3'><span className='mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#F1F5FB] text-[#1E6FB8]'><I size={16}/></span>
  <div className='min-w-0 flex-1'><p className='flex flex-wrap items-center gap-2 text-[14px] font-semibold text-slate-900'>{c.title}{['delivered','sent','read','completed','answered'].includes(String(c.status))&&<Check size={14} className='text-emerald-600'/>}</p>
   <p className='mt-0.5 text-[12px] text-slate-500'>{c.at?new Date(c.at).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):''}{c.channel?` · ${c.channel}`:''}{c.by?` · By ${c.by}`:''}{c.status?` · ${pretty(c.status)}`:''}</p>
   {c.text&&<p className='mt-1 whitespace-pre-line text-[13px] text-slate-700'>{c.text}</p>}</div></div>;};
 return <div>
  <div className='mb-4 flex flex-wrap items-center gap-2'>
   <div className='inline-flex flex-wrap rounded-xl bg-slate-100 p-1'>{[['all','All',comms.length] as [string,string,number],...channels.map(([k,n])=>[k,k,n] as [string,string,number])].map(([k,l,n])=><button key={k} type='button' onClick={()=>setCh(k)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] ${ch===k?'bg-white font-semibold text-slate-900 shadow-sm':'text-slate-600'}`}>{l}<span className='rounded-full bg-slate-200/70 px-1.5 text-[11px]'>{n}</span></button>)}</div>
   <span className='flex-1'/>
   <span className='inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-[12.5px] font-semibold text-amber-700'><Clock3 size={13}/>{up.length} upcoming</span>
   <span className='inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-[12.5px] font-semibold text-emerald-700'><span className='h-1.5 w-1.5 rounded-full bg-current'/>{past.length} past</span>
   {groups.length>1&&<label className='inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-700'><CalendarDays size={14}/><select data-native aria-label='Jump to month' value={jump} onChange={e=>go(e.target.value)} className='bg-transparent outline-none'><option value=''>Jump to date</option>{groups.map(g=><option key={g.key} value={g.key}>{g.month.charAt(0)+g.month.slice(1).toLowerCase()}</option>)}</select></label>}
   <button type='button' onClick={()=>window.print()} className='inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-700 hover:bg-slate-50'><Printer size={14}/>Print all</button>
   {waNumber(phone||'')&&<a href={`https://wa.me/${waNumber(phone||'')}`} target='_blank' rel='noreferrer' className='inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-700 hover:bg-slate-50'><MessageCircle size={14}/>Send WhatsApp</a>}</div>
  {!list.length?<p className='rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-10 text-center text-[13.5px] text-slate-500'>No messages, calls or reminders recorded for this client yet.</p>:<div className='space-y-6'>
   {up.length>0&&<section><p className='mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-amber-700'><Clock3 size={14}/>Upcoming <span className='font-normal normal-case text-slate-500'>Scheduled to send</span></p><div className='space-y-2'>{up.map(c=><Item key={c.kind+c.id} c={c}/>)}</div></section>}
   {past.length>0&&<section><p className='mb-3 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-emerald-700'><span className='grid h-6 w-6 place-items-center rounded-full bg-emerald-50'><Check size={13}/></span>Past <span className='font-normal normal-case text-slate-500'>Sent &amp; delivered</span></p>
    {groups.map(g=><div key={g.key} id={`comms-${g.key}`} className='mb-5 scroll-mt-24'><p className='mb-2 text-[12px] font-semibold tracking-wide text-slate-600'>{g.month}</p>
     {g.days.map(d=><div key={d.day} className='relative border-l-2 border-slate-200 pb-3 pl-5'><span className='absolute -left-[7px] top-1 h-3 w-3 rounded-full bg-emerald-500'/><p className='mb-2 text-[13px] text-slate-800'><b>{d.day}</b><span className='text-slate-500'> · {ago(d.items[0].at)} · {d.items.length} item{d.items.length===1?'':'s'}</span></p><div className='space-y-2'>{d.items.map(c=><Item key={c.kind+c.id} c={c}/>)}</div></div>)}</div>)}</section>}</div>}</div>;
}
