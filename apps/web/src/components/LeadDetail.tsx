'use client';
// Leads → lead detail: owner, Mark as lost / won, pipeline stage bar, lead details, highlights, quick note,
// timeline with filters, and the full-page "Add services to lead" editor.
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {Bell,CalendarDays,Check,ChevronDown,ChevronLeft,Clock3,Copy,Heart,Plus,Search,ShoppingCart,Trash2,Trophy,X,XCircle} from 'lucide-react';
import {api} from '@/lib/api';
import {money,pretty} from '@/lib/format';
import {useMeta} from '@/lib/meta';
import {useToast} from './ui';
import {act,InputModal} from './pabau/kit';

type Any=Record<string,any>;
const STAGES=['new','assigned','contacted','interested','follow_up','appointment_booked','visited','consultation_completed','offered'];
const LABEL:Record<string,string>={new:'Open Lead',assigned:'Assigned',contacted:'First Contact',interested:'Interested',follow_up:'Follow-up',appointment_booked:'Consultation Booked',visited:'Visited',consultation_completed:'Consulted',offered:'Offered'};
const CHIPS:[string,string,RegExp][]=[['all','All',/./],['notes','Notes',/note/i],['calls','Calls',/call/i],['messages','Messages',/message|sms|whatsapp|email/i],['stage','Stage',/stage|assign|lost|convert|won/i],['services','Services',/service|offer/i]];
const ini=(s:string)=>String(s||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const when=(v:string)=>{const d=new Date(v);return isNaN(+d)?'—':d.toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});};
const dayKey=(v:string)=>{const d=new Date(v);const t=new Date();const y=new Date(Date.now()-864e5);const f=d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});return d.toDateString()===t.toDateString()?`Today · ${f}`:d.toDateString()===y.toDateString()?`Yesterday · ${f}`:f;};

export default function LeadDetail(){
 const sp=useSearchParams();const id=sp.get('id')||'';const meta=useMeta();const toast=useToast();
 const [r,setR]=useState<Any|null>(null);const [err,setErr]=useState('');const [lm,setLm]=useState<{owners:string[]}|null>(null);
 const [note,setNote]=useState('');const [noting,setNoting]=useState(false);const [chip,setChip]=useState('all');const [order,setOrder]=useState<'new'|'old'>('new');
 const [dlg,setDlg]=useState<''|'lost'|'won'|'services'|'owner'>('');const [busy,setBusy]=useState(false);
 const load=useCallback(()=>api<Any>(`/modules/leads/${id}`).then(setR).catch(e=>setErr(e.message)),[id]);
 useEffect(()=>{if(id)load();api<any>('/system/leads/meta').then(setLm).catch(()=>{});},[id,load]);
 const run=async(fn:()=>Promise<any>,ok:string)=>{setBusy(true);try{const x:any=await fn();toast.push('ok',x?.message||ok);await load();return true;}catch(e:any){toast.push('err',e.message);return false;}finally{setBusy(false);}};
 const acts=useMemo(()=>{const a:Any[]=Array.isArray(r?.payload.activity)?r!.payload.activity:[];const re=CHIPS.find(c=>c[0]===chip)![2];const l=a.filter(x=>re.test(`${x.action} ${x.note}`));return order==='new'?l:[...l].reverse();},[r,chip,order]);
 if(!id)return <p className='p-10 text-center text-slate-500'>No lead picked. <Link href='/leads' className='text-[#1976D2] underline'>Back to leads</Link></p>;
 if(err)return <p role='alert' className='m-6 rounded-xl bg-red-50 p-4 text-red-600'>{err}</p>;
 if(!r)return <div className='h-96 animate-pulse rounded-2xl bg-white'/>;
 const p=r.payload;const st=String(r.status);const working=!['converted','lost','archived'].includes(st);const canEdit=meta.can('leads','edit');
 const idx=STAGES.indexOf(st);const allActs:Any[]=Array.isArray(p.activity)?p.activity:[];const last=allActs[0];
 const counts=Object.fromEntries(CHIPS.map(([k,,re])=>[k,allActs.filter(x=>re.test(`${x.action} ${x.note}`)).length]));
 const items:Any[]=Array.isArray(p.quoteItems)?p.quoteItems:[];
 const rows:[string,React.ReactNode][]=[['Lead ID',p.leadCode?<span className='inline-flex items-center gap-2'>{p.leadCode}<button type='button' onClick={()=>{navigator.clipboard?.writeText(p.leadCode);toast.push('ok','Copied');}} className='inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-0.5 text-[12.5px] hover:bg-slate-200'><Copy size={11}/>Copy</button></span>:''],['Mobile',p.phone],['Email',p.email],['Lead source',p.source],['Campaign',p.campaign],['Interested in',(p.interestedService||[]).join(', ')],['Priority',p.priority&&pretty(p.priority)],['Next follow-up',p.nextFollowUp&&when(p.nextFollowUp)],['Marketing consent',p.consent===undefined?'':p.consent?'Yes':'No'],['Lost reason',p.lostReason]];
 if(dlg==='services')return <LeadServices lead={r} owners={lm?.owners||[]} onClose={()=>setDlg('')} onSaved={()=>{setDlg('');load();}}/>;
 return <div className='-m-4 min-h-[calc(100vh/var(--z)-4rem)] bg-[#F4F6F9] p-4 sm:-m-6 sm:p-6'>
  <div className='rounded-2xl border border-slate-200 bg-white'>
   <div className='px-6 pt-4'><Link href='/leads' className='inline-flex items-center gap-1 text-[15px] text-[#1976D2] hover:underline'><ChevronLeft size={16}/>Leads</Link></div>
   <div className='flex flex-wrap items-center gap-3 px-6 pb-3 pt-2'>
    <h1 className='mr-2 text-[20px] font-semibold text-slate-900'>{p.name}</h1>
    {canEdit&&working&&<button type='button' onClick={()=>setDlg('services')} className='inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-4 text-[14.5px] text-slate-700 hover:bg-slate-50'><Plus size={15}/>{items.length?`${items.length} service${items.length>1?'s':''} · ${money(p.estimatedValue||0)}`:'Add services to lead'}</button>}
    <div className='ml-auto flex flex-wrap items-center gap-2'>
     <button type='button' disabled={!canEdit||!lm} onClick={()=>setDlg('owner')} className='inline-flex h-10 items-center gap-2 rounded-lg px-3 text-[14.5px] text-slate-800 hover:bg-slate-50'><span className='grid h-7 w-7 place-items-center rounded-full bg-[#28393F] text-[10.5px] font-semibold text-white'>{ini(p.owner||'?')}</span>{p.owner||'Unassigned'}<ChevronDown size={15}/></button>
     {working&&canEdit&&<><button type='button' onClick={()=>setDlg('lost')} className='inline-flex h-10 items-center gap-2 rounded-full bg-[#FDECEC] px-4 text-[14.5px] font-semibold text-[#D64545] hover:bg-[#FBE0E0]'><XCircle size={16}/>Mark As Lost</button>
      <button type='button' onClick={()=>setDlg('won')} className='inline-flex h-10 items-center gap-2 rounded-full bg-[#E6F6EC] px-4 text-[14.5px] font-semibold text-[#1E8E4E] hover:bg-[#D9F1E2]'><Trophy size={16}/>Mark As Won</button></>}
     {!working&&<span className={`rounded-full px-4 py-2 text-[14px] font-semibold ${st==='converted'?'bg-[#E6F6EC] text-[#1E8E4E]':'bg-[#FDECEC] text-[#D64545]'}`}>{st==='converted'?'Won':pretty(st)}</span>}
    </div></div>
   <div className='mx-3 flex overflow-x-auto [scrollbar-width:none]'>{STAGES.map((s,i)=>{const on=i<=idx;const can=canEdit&&working&&!['new','assigned'].includes(s)&&s!==st;return <button key={s} type='button' disabled={!can||busy} title={can?`Move to ${LABEL[s]}`:LABEL[s]} onClick={()=>run(()=>act('leads',r.id,'change_stage',{stage:s}),`Moved to ${LABEL[s]}`)} style={{clipPath:i===0?'polygon(0 0,calc(100% - 12px) 0,100% 50%,calc(100% - 12px) 100%,0 100%)':'polygon(0 0,calc(100% - 12px) 0,100% 50%,calc(100% - 12px) 100%,0 100%,12px 50%)'}} className={`-ml-1 h-10 min-w-[190px] flex-1 shrink-0 whitespace-nowrap px-5 text-[14px] font-medium leading-none first:ml-0 ${i===idx?'bg-[#6B8BE8] text-white':on?'bg-[#DCE5FA] text-[#3B5BC4]':'bg-[#F1F3F6] text-slate-500'} ${can?'hover:brightness-95':''}`}>{LABEL[s]}</button>;})}</div>
   <p className='px-9 py-3 text-[15px] text-slate-500'>Lead pipeline / {LABEL[st]||pretty(st)}</p>
  </div>

  <div className='mt-4 grid gap-4 lg:grid-cols-[440px_1fr]'>
   <aside className='rounded-2xl border border-slate-200 bg-white'>
    <div className='flex items-center justify-between border-b border-slate-100 px-5 py-4'><h2 className='text-[16px] font-semibold'>Lead details</h2><Link href={`/module/leads/lead-list?q=${encodeURIComponent(p.leadCode||p.name)}`} className='text-[15px] text-[#1976D2] hover:underline'>Actions</Link></div>
    <div className='relative px-5 pb-5 pt-6 text-center'><Bell size={18} className='absolute right-6 top-5 text-slate-500'/>
     <div className='mx-auto grid h-[112px] w-[112px] place-items-center rounded-full bg-[#2E5A47] text-[34px] font-semibold text-white'>{ini(p.name)}</div>
     <p className='mt-4 text-[18px] font-semibold'>{p.name}</p>
     <p className='mt-1 text-[13px] text-slate-500'>{[p.gender,p.leadCode&&`ID ${p.leadCode}`].filter(Boolean).join(' · ')}</p>
     <p className='mt-1 inline-flex items-center gap-1.5 text-[14px] text-slate-700'><span className={`h-2 w-2 rounded-full ${working?'bg-green-500':'bg-slate-400'}`}/>{working?'Active':pretty(st)}</p>
     <div className='mt-3 flex flex-wrap justify-center gap-2 text-[12.5px]'>{st==='new'&&<span className='rounded-full border border-slate-200 px-2.5 py-0.5 text-slate-500'>● New Lead</span>}{p.priority&&<span className='rounded-full bg-[#E0F7FA] px-2.5 py-0.5 text-[#00838F]'>● {pretty(p.priority)} priority</span>}{p.source&&<span className='rounded-full bg-[#F3E8FD] px-2.5 py-0.5 text-[#7B3FBF]'>● {p.source}</span>}</div>
    </div>
    <div className='border-t border-slate-100 px-5 py-4'><p className='mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold uppercase tracking-[.14em] text-slate-700'><ChevronDown size={14}/>Details</p>
     <dl className='space-y-3.5 text-[14px]'>{rows.filter(([,v])=>v).map(([k,v])=><div key={k}><dt className='text-[12.5px] text-slate-500'>{k}</dt><dd className='mt-0.5 break-words text-slate-900'>{v}</dd></div>)}</dl></div>
    {!!items.length&&<div className='border-t border-slate-100 px-5 py-4'><p className='mb-2 text-[12.5px] font-semibold uppercase tracking-[.14em] text-slate-700'>Services</p><ul className='space-y-1.5 text-[14px]'>{items.map((x,i)=><li key={i} className='flex justify-between gap-2'><span>{x.service} ×{x.qty}</span><span className='tabular-nums'>{money(x.price*x.qty-x.discount)}</span></li>)}</ul></div>}
   </aside>

   <section className='min-w-0 space-y-4'>
    <div className='rounded-2xl border border-slate-200 bg-white p-5'><h2 className='mb-4 text-[16px] font-semibold'>Lead highlights</h2>
     <div className='grid gap-4 sm:grid-cols-3 sm:divide-x sm:divide-slate-100'>
      <div className='flex gap-3'><span className='grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#E5F4FA] text-[#1A8CB8]'><CalendarDays size={17}/></span><div><p className='text-[12px] font-semibold uppercase tracking-wider text-slate-500'>Create date</p><p className='text-[15px] font-semibold'>{when(r.created_at)}</p></div></div>
      <div className='flex gap-3 sm:pl-4'><span className='grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#E6F6EC] text-[#1E8E4E]'><Check size={17}/></span><div><p className='text-[12px] font-semibold uppercase tracking-wider text-slate-500'>Pipeline stage</p><p className='text-[15px] font-semibold text-[#1E8E4E]'>{LABEL[st]||pretty(st)}</p><p className='text-[13px] text-slate-500'>Lead pipeline</p></div></div>
      <div className='flex gap-3 sm:pl-4'><span className='grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#FFF4E5] text-[#D9822B]'><Clock3 size={17}/></span><div><p className='text-[12px] font-semibold uppercase tracking-wider text-slate-500'>Last activity</p><p className='text-[15px] font-semibold'>{last?when(last.at):'—'}</p>{last&&<p className='text-[13px] text-slate-500'>{last.action} · {last.by}</p>}</div></div>
     </div></div>
    {canEdit&&(noting?<form onSubmit={e=>{e.preventDefault();if(note.trim())run(()=>act('leads',r.id,'add_note',{note:note.trim()}),'Note added').then(ok=>{if(ok){setNote('');setNoting(false);}});}} className='rounded-2xl border border-slate-200 bg-white p-4'><textarea autoFocus aria-label='Note' value={note} maxLength={2000} onChange={e=>setNote(e.target.value)} className='h-24 w-full resize-none rounded-lg border border-slate-200 p-3 text-[15px] outline-none focus:border-[#1976D2]'/><div className='mt-2 flex justify-end gap-2'><button type='button' onClick={()=>{setNoting(false);setNote('');}} className='h-9 rounded-lg px-4 text-[14px] hover:bg-slate-100'>Cancel</button><button type='submit' disabled={!note.trim()||busy} className='h-9 rounded-lg bg-[#1976D2] px-4 text-[14px] font-semibold text-white disabled:opacity-50'>Save note</button></div></form>
     :<button type='button' onClick={()=>setNoting(true)} className='w-full rounded-2xl border border-slate-200 bg-white px-5 py-4 text-left text-[15px] text-slate-600 hover:border-slate-300'>Click to take a note</button>)}
    <div className='rounded-2xl border border-slate-200 bg-white p-5'><h2 className='mb-4 text-[18px] font-semibold'>Timeline</h2>
     <div className='mb-5 flex flex-wrap items-center gap-2'>{CHIPS.map(([k,l])=><button key={k} type='button' aria-pressed={chip===k} onClick={()=>setChip(k)} className={`inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-[14.5px] font-medium ${chip===k?'bg-[#E8F1FC] text-[#1565C0]':'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>{l}<span className='rounded-md bg-white/80 px-1.5 text-[12px]'>{counts[k]}</span></button>)}
      <select data-native aria-label='Order' value={order} onChange={e=>setOrder(e.target.value as 'new'|'old')} className='ml-auto h-9 rounded-lg border border-slate-200 px-2 text-[14px]'><option value='new'>Newest first</option><option value='old'>Oldest first</option></select></div>
     {!acts.length?<p className='py-10 text-center text-[14px] text-slate-500'>Nothing here yet.</p>:<ol className='space-y-4'>{acts.map((x,i)=>{const head=i===0||dayKey(acts[i-1].at)!==dayKey(x.at);const isNote=/note/i.test(x.action);return <li key={i}>{head&&<p className='mb-2 pl-12 text-[14px] font-semibold text-slate-600'>{dayKey(x.at)}</p>}
      <div className='flex gap-3'><span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border ${isNote?'border-amber-200 bg-amber-50 text-amber-600':'border-slate-200 bg-white text-slate-500'}`}>{isNote?'✎':'•'}</span><div className={`min-w-0 flex-1 rounded-xl border px-4 py-3 ${isNote?'border-amber-200 bg-[#FFF9E0]':'border-slate-200 bg-white'}`}><p className='flex flex-wrap justify-between gap-2 text-[14.5px]'><span><b>{x.action}</b> <span className='text-slate-500'>by {x.by}</span></span><span className='text-[13px] text-slate-500'>{when(x.at)}</span></p>{x.note&&<p className='mt-1.5 whitespace-pre-wrap text-[14.5px] text-slate-700'>{x.note}</p>}</div></div></li>;})}</ol>}
    </div>
   </section>
  </div>
  {dlg==='lost'&&<LostDialog onClose={()=>setDlg('')} onSubmit={async(reason,n)=>{if(await run(()=>act('leads',r.id,'mark_lost',{lostReason:reason,note:n}),'Marked as lost'))setDlg('');}}/>}
  {dlg==='won'&&<InputModal title='Mark as won' intro={`${p.name} becomes a client once they have paid an invoice. This closes the lead as a sale.`} fields={[]} confirm='Mark As Won' onClose={()=>setDlg('')} onSubmit={async()=>{await act('leads',r.id,'convert',{});toast.push('ok','Lead won');setDlg('');load();}}/>}
  {dlg==='owner'&&lm&&<div className='fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4' onClick={()=>setDlg('')}><div role='dialog' aria-label='Lead owner' onClick={e=>e.stopPropagation()} className='w-full max-w-sm rounded-2xl bg-white p-2 shadow-2xl'><p className='px-3 py-2 text-[15px] font-semibold'>Lead owner</p><ul className='max-h-80 overflow-y-auto'>{lm.owners.map(o=><li key={o}><button type='button' disabled={busy} onClick={()=>run(()=>act('leads',r.id,'assign',{owner:o}),`Assigned to ${o}`).then(()=>setDlg(''))} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[14.5px] hover:bg-slate-50 ${o===p.owner?'font-semibold text-[#1976D2]':''}`}><span className='grid h-7 w-7 place-items-center rounded-full bg-[#28393F] text-[10.5px] font-semibold text-white'>{ini(o)}</span>{o}{o===p.owner&&<Check size={15} className='ml-auto'/>}</button></li>)}</ul></div></div>}
 </div>;
}

function LostDialog({onClose,onSubmit}:{onClose:()=>void;onSubmit:(reason:string,note:string)=>Promise<void>}){
 const [reason,setReason]=useState('');const [n,setN]=useState('');const [busy,setBusy]=useState(false);
 return <div className='fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4' onClick={onClose}><div role='dialog' aria-label='Mark as lost' onClick={e=>e.stopPropagation()} className='w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl'>
  <h3 className='text-[18px] font-semibold'>Mark as lost</h3><p className='mt-1 text-[14px] text-slate-600'>Why didn’t this lead go ahead?</p>
  <div className='mt-4 flex flex-wrap gap-2'>{['Price','Not interested','No response','Chose competitor','Location','Timing','Other'].map(x=><button key={x} type='button' aria-pressed={reason===x} onClick={()=>setReason(x)} className={`rounded-full border px-3.5 py-1.5 text-[14px] ${reason===x?'border-[#D64545] bg-[#FDECEC] text-[#D64545]':'border-slate-200 hover:bg-slate-50'}`}>{x}</button>)}</div>
  <textarea aria-label='Note' placeholder='Add a note (optional)' value={n} maxLength={1000} onChange={e=>setN(e.target.value)} className='mt-4 h-20 w-full resize-none rounded-lg border border-slate-200 p-3 text-[14.5px] outline-none focus:border-[#1976D2]'/>
  <div className='mt-4 flex justify-end gap-2'><button type='button' onClick={onClose} className='h-10 rounded-full px-4 font-semibold hover:bg-slate-100'>Cancel</button><button type='button' disabled={!reason||busy} onClick={async()=>{setBusy(true);await onSubmit(reason,n);setBusy(false);}} className='h-10 rounded-full bg-[#D64545] px-5 font-semibold text-white disabled:opacity-40'>Mark As Lost</button></div>
 </div></div>;
}

function LeadServices({lead,owners,onClose,onSaved}:{lead:Any;owners:string[];onClose:()=>void;onSaved:()=>void}){
 const toast=useToast();const [svc,setSvc]=useState<Any[]|null>(null);const [items,setItems]=useState<Any[]>(Array.isArray(lead.payload.quoteItems)?lead.payload.quoteItems:[]);const [pick,setPick]=useState(false);const [q,setQ]=useState('');const [cat,setCat]=useState('');const [busy,setBusy]=useState(false);
 useEffect(()=>{api<{data:Any[]}>('/modules/services?limit=500').then(r=>setSvc(r.data.filter(x=>x.status!=='archived'))).catch(()=>setSvc([]));},[]);
 const orig=JSON.stringify(lead.payload.quoteItems||[]);const dirty=JSON.stringify(items)!==orig;
 const cats=useMemo(()=>{const m=new Map<string,number>();for(const s of svc||[]){const c=s.payload.category||'Service';m.set(c,(m.get(c)||0)+1);}return [...m.entries()];},[svc]);
 const found=(svc||[]).filter(s=>(!cat||(s.payload.category||'Service')===cat)&&(!q||String(s.payload.name).toLowerCase().includes(q.toLowerCase())));
 const add=(s:Any)=>{setItems(l=>[...l,{serviceId:s.id,service:s.payload.name,employee:lead.payload.owner||'',price:Number(s.payload.price)||0,qty:1,discount:0}]);setPick(false);setQ('');setCat('');};
 const upd=(i:number,k:string,v:any)=>setItems(l=>l.map((x,j)=>j===i?{...x,[k]:v}:x));
 const sub=items.reduce((a,x)=>a+Number(x.price)*Number(x.qty),0),disc=items.reduce((a,x)=>a+Number(x.discount||0),0);
 const save=async()=>{setBusy(true);try{await api(`/modules/leads/${lead.id}/services`,{method:'PUT',body:JSON.stringify({items})});toast.push('ok','Services saved');onSaved();}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const cell='h-10 w-full rounded-lg border border-slate-200 px-2.5 text-[14px] outline-none focus:border-[#1976D2]';
 return <div className='fixed inset-0 z-[70] flex flex-col bg-[#F7F8FA]' role='dialog' aria-label='Add services to lead'>
  <header className='flex items-center gap-3 border-b border-slate-200 bg-white px-5 py-5'><button type='button' aria-label='Back' onClick={()=>{if(!dirty||confirm('Discard your changes?'))onClose();}} className='grid h-9 w-9 place-items-center rounded-lg hover:bg-slate-100'><ChevronLeft size={19}/></button><h2 className='flex-1 text-[19px] text-slate-800'>Add services to lead</h2><button type='button' disabled={!dirty||busy} onClick={save} className='h-11 rounded-lg bg-[#1976D2] px-5 text-[15px] font-semibold text-white disabled:bg-slate-100 disabled:text-slate-500'>{busy?'Saving…':'Save Changes'}</button></header>
  <div className='flex-1 overflow-y-auto p-4 sm:p-8'><div className='relative mx-auto max-w-[1500px] rounded-xl bg-white'>
   <div className='flex items-center justify-between px-5 py-4'><h3 className='text-[18px] font-semibold'>Items</h3><button type='button' aria-expanded={pick} onClick={()=>setPick(v=>!v)} className='inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#5BB8D6] px-4 font-semibold text-white hover:brightness-105'><Plus size={15}/>Add<ChevronDown size={15}/></button></div>
   <div className='overflow-x-auto'><table className='w-full min-w-[820px] text-[14px]'><thead className='bg-slate-50 text-left text-slate-600'><tr><th className='px-5 py-3 font-medium'>Employee</th><th className='px-3 py-3 font-medium'>Item</th><th className='w-32 px-3 py-3 font-medium'>Unit price</th><th className='w-24 px-3 py-3 font-medium'>Quantity</th><th className='w-32 px-3 py-3 font-medium'>Discount</th><th className='w-32 px-3 py-3 text-right font-medium'>Total</th><th className='w-12'/></tr></thead>
    <tbody>{items.map((x,i)=><tr key={i} className='border-t border-slate-100'><td className='px-5 py-2.5'><select data-native aria-label='Employee' value={x.employee} onChange={e=>upd(i,'employee',e.target.value)} className={cell}><option value=''>—</option>{[...new Set([...owners,x.employee].filter(Boolean))].map(o=><option key={o}>{o}</option>)}</select></td><td className='px-3 py-2.5 font-medium'>{x.service}</td><td className='px-3 py-2.5'><input aria-label='Unit price' type='number' min={0} value={x.price} onChange={e=>upd(i,'price',e.target.value)} className={cell}/></td><td className='px-3 py-2.5'><input aria-label='Quantity' type='number' min={1} max={99} value={x.qty} onChange={e=>upd(i,'qty',e.target.value)} className={cell}/></td><td className='px-3 py-2.5'><input aria-label='Discount' type='number' min={0} value={x.discount} onChange={e=>upd(i,'discount',e.target.value)} className={cell}/></td><td className='px-3 py-2.5 text-right tabular-nums'>{money(Number(x.price)*Number(x.qty)-Number(x.discount||0))}</td><td><button type='button' aria-label={`Remove ${x.service}`} onClick={()=>setItems(l=>l.filter((_,j)=>j!==i))} className='rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600'><Trash2 size={15}/></button></td></tr>)}</tbody></table></div>
   {!items.length&&<div className='py-16 text-center'><ShoppingCart size={40} className='mx-auto text-slate-700'/><p className='mt-4 text-[16px] text-slate-700'>Your order is empty. You haven&apos;t added any items yet</p><button type='button' onClick={()=>setPick(true)} className='mt-6 h-12 rounded-lg bg-[#1565C0] px-6 text-[16px] font-semibold text-white'>Add item to sale</button></div>}
   <div className='grid grid-cols-4 gap-2 bg-slate-50 px-5 py-3 text-right text-[14px] text-slate-600'><span>Subtotal</span><span>Total Discount</span><span>Tax</span><span>Total</span></div>
   <div className='grid grid-cols-4 gap-2 px-5 py-4 text-right text-[15px] tabular-nums'><span>{money(sub)}</span><span>{money(disc)}</span><span>{money(0)}</span><span className='font-semibold'>{money(sub-disc)}</span></div>
   {pick&&<div className='absolute right-5 top-16 z-10 flex max-h-[460px] w-[min(440px,calc(100%-2.5rem))] flex-col rounded-xl border border-slate-200 bg-white shadow-2xl'>
    <div className='flex items-center justify-between border-b border-slate-100 px-5 py-4'><p className='text-[17px] font-semibold'>{cat?<button type='button' onClick={()=>setCat('')} className='inline-flex items-center gap-1'><ChevronLeft size={16}/>{cat}</button>:'Add Service'}</p><button type='button' aria-label='Close' onClick={()=>setPick(false)} className='rounded p-1 text-slate-500 hover:bg-slate-100'><X size={16}/></button></div>
    <label className='mx-5 my-3 flex items-center gap-2 rounded-lg border border-slate-200 px-3'><input autoFocus value={q} onChange={e=>setQ(e.target.value)} placeholder='Scan barcode or search any item' className='h-11 flex-1 text-[14.5px] outline-none'/><Search size={16} className='text-slate-500'/></label>
    <div className='min-h-0 flex-1 overflow-y-auto px-3 pb-3'>{!svc?<p className='p-4 text-center text-slate-500'>Loading…</p>:!q&&!cat?cats.map(([c,n])=><button key={c} type='button' onClick={()=>setCat(c)} className='flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-slate-50'><span className='grid h-11 w-11 place-items-center rounded-lg bg-slate-500 text-white'><Heart size={17}/></span><span className='text-[14.5px] font-medium'>{c} ({n})</span></button>)
     :found.length?found.map(s=><button key={s.id} type='button' onClick={()=>add(s)} className='flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-slate-50'><span><span className='block text-[14.5px] font-medium'>{s.payload.name}</span>{s.payload.duration&&<span className='text-[12.5px] text-slate-500'>{s.payload.duration} min</span>}</span><span className='text-[14px] tabular-nums'>{money(Number(s.payload.price)||0)}</span></button>):<p className='p-4 text-center text-[14px] text-slate-500'>No services match.</p>}</div>
   </div>}
  </div></div>
 </div>;
}
