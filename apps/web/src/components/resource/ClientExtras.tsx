'use client';
// Client card sections: empty-state heroes, Memberships (card + plan details + transactions), Gift cards,
// More → Activities (scheduled / done with a Create menu) and the profile Insurance panel (policies + cases).
import React,{useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {BadgeCheck,Box,CalendarClock,Check,ChevronRight,ClipboardList,FileText,FlaskConical,Gift,History,LayoutGrid,List,MessageSquare,MoreVertical,Package,PauseCircle,Phone,Plus,Receipt,Repeat,ShieldCheck,Stethoscope,Syringe,Trash2,Users,X} from 'lucide-react';
import {api} from '@/lib/api';
import {money,fmtDate,pretty} from '@/lib/format';
import {useMeta} from '@/lib/meta';
import {useToast} from '../ui';
import {act,InputModal} from '../pabau/kit';
import {NewMailDialog} from './ClientDialogs';

type Any=Record<string,any>;
const n=(v:any)=>Number(v)||0;
const pre=(o:Record<string,any>)=>encodeURIComponent(JSON.stringify(o));

export function Hero({tone,icon:I,eyebrow,title,sub,cta,onCta}:{tone:'peach'|'pink'|'lilac'|'sky';icon:React.ComponentType<{size?:number}>;eyebrow:string;title:string;sub:string;cta?:string;onCta?:()=>void}){
 const bg={peach:'from-[#FFF4E8] to-[#FBE3CC]',pink:'from-[#FCE8F3] to-[#F6D3EA]',lilac:'from-[#F1ECFD] to-[#E3D9FA]',sky:'from-[#EAF4FD] to-[#D6E8FA]'}[tone];
 const chip={peach:'bg-[#F59E0B]',pink:'bg-[#D946EF]',lilac:'bg-[#8B5CF6]',sky:'bg-[#1976D2]'}[tone];
 return <div className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${bg} p-8 md:p-10`}>
  <p className='inline-flex items-center gap-2 text-[13px] font-semibold text-slate-700'><span className={`grid h-6 w-6 place-items-center rounded-md text-white ${chip}`}><I size={13}/></span>{eyebrow}</p>
  <h2 className='mt-4 max-w-[460px] text-[32px] font-bold leading-tight text-slate-900'>{title}</h2>
  <p className='mt-2 max-w-[460px] text-[14px] text-slate-600'>{sub}</p>
  {cta&&onCta&&<button type='button' onClick={onCta} className='mt-6 rounded-full bg-[#1565C0] px-5 py-2.5 text-[14px] font-semibold text-white shadow hover:brightness-110'>{cta}</button>}
  <div aria-hidden='true' className='absolute right-10 top-1/2 hidden h-40 w-40 -translate-y-1/2 rotate-12 place-items-center rounded-[36px] bg-white/50 shadow-inner md:grid'><I size={64}/></div>
 </div>;
}

const TIER:Record<string,string>={Silver:'from-[#9CA3AF] to-[#6B7280]',Gold:'from-[#F2C14E] to-[#C8952C]',Platinum:'from-[#64748B] to-[#1E293B]',Bronze:'from-[#C77D43] to-[#8B4A1F]'};
export function MembershipsPanel({mem,name,invoices,onChanged}:{mem:Any[];name:string;invoices:Any[]|null;onChanged:()=>void}){
 const router=useRouter();const meta=useMeta();const toast=useToast();
 const [sub,setSub]=useState<'mine'|'tx'>('mine');const [sel,setSel]=useState(0);const [plans,setPlans]=useState<Any[]>([]);const [dlg,setDlg]=useState<''|'change'|'renew'|'log'|'pause'>('');
 useEffect(()=>{api<any>('/modules/membershipplans?limit=100').then(r=>setPlans((r.data||[]).map((x:Any)=>({id:x.id,status:x.status,...x.payload})))).catch(()=>{});},[]);
 const create=()=>router.push(`/module/packages/memberships?new=1&prefill=${pre({customer:name})}`);
 if(!mem.length)return <Hero tone='peach' icon={BadgeCheck} eyebrow='Memberships' title='Reward your regulars' sub='Sell recurring plans that drive predictable revenue and keep clients coming back month after month.' cta={meta.can('memberships','create')?'Create membership':undefined} onCta={create}/>;
 const m=mem[Math.min(sel,mem.length-1)];const plan=plans.find(p=>p.tier===m.tier&&p.status==='active')||plans.find(p=>p.tier===m.tier);
 const tx=(invoices||[]).flatMap(i=>(i.lines||[]).filter((l:Any)=>/membership/i.test(String(l.description))||l.itemType==='membership').map((l:Any)=>({id:`${i.id}-${l.description}`,date:i.issueDate||String(i.created_at).slice(0,10),no:i.invoiceNo,what:l.description,amount:n(l.amount),status:i.status})));
 const next=(()=>{if(!m.startDate)return '';const d=new Date(`${m.startDate}T00:00`);const now=new Date();while(d<=now)d.setMonth(d.getMonth()+1);if(m.endDate&&d>new Date(`${m.endDate}T00:00`))return '';return d.toISOString().slice(0,10);})();
 const canEdit=meta.can('memberships','edit');
 const run=async(action:string,input:Record<string,any>={})=>{await act('memberships',m.id,action,input);toast.push('ok','Membership updated');setDlg('');onChanged();};
 const patch=async(body:Record<string,any>,msg:string)=>{try{await api(`/modules/memberships/${m.id}`,{method:'PATCH',body:JSON.stringify(body)});toast.push('ok',msg);setDlg('');onChanged();}catch(e:any){toast.push('err',e.message);}};
 return <div>
  <div className='mb-4 flex gap-2'>{([['mine',`Your memberships`,mem.length],['tx','Transactions',tx.length]] as const).map(([k,l,c])=><button key={k} type='button' onClick={()=>setSub(k)} className={`rounded-full px-4 py-1.5 text-[14px] font-medium ${sub===k?'bg-white text-[#1976D2] shadow-sm ring-1 ring-slate-200':'text-slate-600 hover:bg-white'}`}>{l} ({c})</button>)}</div>
  {sub==='tx'?(!tx.length?<p className='rounded-2xl border border-dashed border-slate-200 py-10 text-center text-[14px] text-slate-500'>No membership payments yet.</p>:
   <div className='overflow-x-auto rounded-2xl border border-slate-200 bg-white'><table className='w-full min-w-[600px] text-left text-[14px]'><thead><tr className='border-b border-slate-200 text-[12px] font-semibold uppercase tracking-wide text-slate-500'><th className='px-4 py-3'>Date</th><th>Invoice</th><th>What</th><th>Status</th><th className='px-4 text-right'>Amount</th></tr></thead>
    <tbody>{tx.map(t=><tr key={t.id} className='border-t border-slate-100'><td className='px-4 py-3'>{fmtDate(t.date)}</td><td className='text-[#1976D2]'>{t.no}</td><td>{t.what}</td><td className='capitalize'>{pretty(t.status)}</td><td className='px-4 text-right font-semibold tabular-nums'>{money(t.amount)}</td></tr>)}</tbody></table></div>)
  :<div className='grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]'>
   <div>
    {mem.length>1&&<div className='mb-3 flex flex-wrap gap-2'>{mem.map((x,i)=><button key={x.id} type='button' onClick={()=>setSel(i)} className={`rounded-full px-3 py-1 text-[13px] ${i===sel?'bg-slate-900 text-white':'bg-white text-slate-600 ring-1 ring-slate-200'}`}>{x.tier||'Membership'}</button>)}</div>}
    <div className={`relative flex min-h-[340px] flex-col items-center justify-center rounded-3xl bg-gradient-to-br ${TIER[m.tier]||TIER.Silver} p-6 text-white shadow-lg`}>
     <span className='absolute left-5 top-5 rounded-md bg-white/90 px-2.5 py-1 text-[12px] font-semibold text-slate-700'>{plan?.durationMonths?`${plan.durationMonths}-month plan`:'Monthly plan'}</span>
     <div className='absolute right-5 top-5 flex gap-1.5'>{plan&&plans.filter(p=>p.status==='active').length>1&&plan.tier==='Gold'&&<span className='rounded-md bg-amber-300 px-2 py-0.5 text-[11px] font-bold text-amber-900'>★ POPULAR</span>}<span className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${m.status==='active'?'bg-emerald-400 text-emerald-950':'bg-white/80 text-slate-700'}`}>● {m.status}</span></div>
     <p className='text-[34px] font-bold uppercase tracking-wide'>{plan?.name||`${m.tier||''} Membership`}</p>
     <p className='mt-1 text-[13px] font-semibold uppercase tracking-[.3em] opacity-80'>Membership · {n(m.points)} pts</p>
     {m.benefits&&<p className='mt-4 max-w-[420px] text-center text-[13.5px] opacity-90'>{m.benefits}</p>}</div></div>
   <aside className='space-y-3'>
    <div className='rounded-2xl border border-slate-200 bg-white p-5'><p className='text-[15px] font-semibold'>Plan details</p>
     <dl className='mt-3 space-y-2 text-[13.5px]'>{([['Plan',plan?.name||`${m.tier||'—'} Membership`],['Price',plan?`${money(plan.price)}${plan.durationMonths?` / ${plan.durationMonths} mo`:''}`:'—'],['Points',n(m.points)],['Setup date',fmtDate(m.startDate)],['Activation date',fmtDate(m.startDate)],['Ends',fmtDate(m.endDate)],['Next billing',next?fmtDate(next):'—'],['Payment status',m.status==='suspended'?'Paused':m.status==='expired'?'Ended':'Up to date']] as [string,React.ReactNode][]).map(([k,v])=><div key={k} className='flex justify-between gap-3'><dt className='text-slate-500'>{k}</dt><dd className='text-right font-medium text-slate-800'>{v}</dd></div>)}</dl></div>
    {canEdit&&<div className='overflow-hidden rounded-2xl border border-slate-200 bg-white'>
     {([[Repeat,'Change plan',()=>setDlg('change')],[CalendarClock,m.status==='active'?'Renew / extend':'Reactivate',()=>setDlg('renew')],[PauseCircle,m.status==='suspended'?'Resume membership':'Pause membership',()=>setDlg('pause')],[History,'Event log',()=>setDlg('log')]] as [any,string,()=>void][]).map(([I,l,f])=><button key={l} type='button' onClick={f} className='flex w-full items-center gap-3 border-b border-slate-100 px-5 py-3.5 text-left text-[14px] font-medium last:border-0 hover:bg-slate-50'><I size={17} className='text-slate-500'/>{l}<ChevronRight size={16} className='ml-auto text-slate-400'/></button>)}</div>}
   </aside></div>}
  {dlg==='change'&&<InputModal title='Change plan' intro='Pick the tier this client moves to. Points and dates stay the same.' fields={[{key:'tier',label:'New tier (Silver, Gold or Platinum)',required:true,value:m.tier||''}]} confirm='Change plan' onClose={()=>setDlg('')} onSubmit={async v=>{if(!['Silver','Gold','Platinum'].includes(v.tier))throw new Error('Choose Silver, Gold or Platinum.');await patch({tier:v.tier},'Plan changed');}}/>}
  {dlg==='renew'&&<InputModal title='Renew membership' fields={[{key:'endDate',label:'New end date',type:'date',required:true,value:m.endDate||''}]} confirm='Renew' onClose={()=>setDlg('')} onSubmit={v=>run('renew',v)}/>}
  {dlg==='pause'&&<InputModal title={m.status==='suspended'?'Resume membership':'Pause membership'} intro={m.status==='suspended'?'Billing and benefits start again.':'Benefits stop until you resume it. Nothing is deleted.'} fields={[]} confirm={m.status==='suspended'?'Resume':'Pause'} onClose={()=>setDlg('')} onSubmit={async()=>{await patch({status:m.status==='suspended'?'active':'suspended'},m.status==='suspended'?'Membership resumed':'Membership paused');}}/>}
  {dlg==='log'&&<EventLog resource='memberships' id={m.id} onClose={()=>setDlg('')}/>}
 </div>;
}

function EventLog({resource,id,onClose}:{resource:string;id:string;onClose:()=>void}){
 const [rows,setRows]=useState<Any[]|null>(null);
 useEffect(()=>{api<any>(`/modules/${resource}/${id}`).then(r=>{const x=r.data||r;setRows(Array.isArray(x.payload.activity)?x.payload.activity.slice().reverse():[]);}).catch(()=>setRows([]));},[resource,id]);
 return <div className='fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div role='dialog' aria-modal='true' aria-label='Event log' className='max-h-[calc(80vh/var(--z))] w-full max-w-[520px] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl'>
  <div className='flex items-center justify-between'><h3 className='text-[17px] font-semibold'>Event log</h3><button type='button' aria-label='Close' onClick={onClose} className='grid h-8 w-8 place-items-center rounded-full hover:bg-slate-100'><X size={17}/></button></div>
  {rows===null?<div className='mt-4 h-20 animate-pulse rounded-xl bg-slate-50'/>:!rows.length?<p className='mt-4 text-[14px] text-slate-500'>Nothing recorded yet.</p>:<ul className='mt-3 divide-y divide-slate-100'>{rows.map((a,i)=><li key={i} className='py-2.5 text-[14px]'><b>{a.action}</b>{a.note?<span className='text-slate-600'> — {a.note}</span>:null}<p className='text-[12.5px] text-slate-500'>{new Date(a.at).toLocaleString('en-GB')} · {String(a.by||'system').split('@')[0]}</p></li>)}</ul>}</div></div>;
}

export function GiftCardsPanel({name,invoices}:{name:string;invoices:Any[]|null}){
 const router=useRouter();const meta=useMeta();
 const bought=(invoices||[]).filter(i=>i.status!=='cancelled').flatMap(i=>(i.lines||[]).filter((l:Any)=>l.itemType==='giftcard'||/gift ?card|voucher/i.test(String(l.description))).map((l:Any,k:number)=>({id:`${i.id}-${k}`,date:i.issueDate||String(i.created_at).slice(0,10),no:i.invoiceNo,what:l.description,amount:n(l.amount),code:l.code||l.giftCode||''})));
 const create=()=>router.push('/marketing/gift-cards');
 if(!bought.length)return <Hero tone='pink' icon={Gift} eyebrow='Gift Cards' title='Turn gifts into new clients' sub='Sell digital and printed gift cards that bring fresh faces through the door — and keep them coming back.' cta={meta.can('giftcards','view')?'Create gift card':undefined} onCta={create}/>;
 return <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>{bought.map(g=><div key={g.id} className='overflow-hidden rounded-2xl bg-gradient-to-br from-[#7C3AED] to-[#C026D3] p-5 text-white shadow'>
  <p className='text-[11px] font-semibold uppercase tracking-[.2em] opacity-80'>Gift card</p><p className='mt-6 text-[30px] font-bold tabular-nums'>{money(g.amount)}</p><p className='mt-1 truncate text-[14px] opacity-90'>{g.what}</p>
  <p className='mt-4 text-[12px] opacity-75'>Bought {fmtDate(g.date)} · {g.no}{g.code?` · ${g.code}`:''}</p></div>)}
  <span className='sr-only'>{name}</span></div>;
}

const TYPES=['All','Recall','Meeting','Call','Email','WhatsApp','Visit','Other'];
export function ActivitiesPanel({name,phone,patient}:{name:string;phone?:string;patient?:Any}){
 const [mail,setMail]=useState(false);
 const router=useRouter();const meta=useMeta();const toast=useToast();
 const [rows,setRows]=useState<Any[]|null>(null);const [f,setF]=useState('All');const [menu,setMenu]=useState(false);const [done,setDone]=useState<Any|null>(null);const [tick,setTick]=useState(0);
 useEffect(()=>{let live=true;api<any>(`/modules/tasks?q=${encodeURIComponent(name)}&limit=300&sort=dueDate&dir=ASC`).then(r=>{if(live)setRows((r.data||[]).filter((x:Any)=>String(x.payload.relatedTo||'').toLowerCase()===name.toLowerCase()||String(x.payload.title||'').toLowerCase().includes(name.toLowerCase())));}).catch(()=>live&&setRows([]));return()=>{live=false;};},[name,tick]);
 useEffect(()=>{if(!menu)return;const c=()=>setMenu(false);window.addEventListener('click',c);return()=>window.removeEventListener('click',c);},[menu]);
 const [consent,setConsent]=useState(false);
 const go=(u:string)=>{setMenu(false);if(u==='#consent'){setConsent(true);return;}if(u==='#mail'){setMail(true);return;}router.push(u);};
 const items:[boolean,any,string,string,string][]=[
  [meta.can('tasks','create'),ClipboardList,'Activity','Log a call, email or anything else',`/module/tasks/task-list?new=1&prefill=${pre({relatedType:'Customer',relatedTo:name,title:`Follow up with ${name}`})}`],
  [true,MessageSquare,'Communication','Email | SMS | WhatsApp | Letter',patient?.id?'#mail':`/inbox?to=${encodeURIComponent(phone||name)}`],
  [meta.can('encounters','create'),Stethoscope,'Treatment note','Start a new treatment note',`/module/encounters/consultation?new=1&prefill=${pre({patient:name})}`],
  [meta.can('consents','create'),FileText,'Consent form','Create a consent form','#consent'],
  [meta.can('labs','create'),FlaskConical,'Order labs','Request bloods or diagnostics from a lab',`/module/more/labs?new=1&prefill=${pre({patient:name})}`],
  [meta.can('prescriptions','create'),Receipt,'Prescription','Prescribe medication with allergy & interaction checks',`/module/prescription/write?patient=${encodeURIComponent(name)}`],
  [meta.can('vaccines','create'),Syringe,'Schedule vaccine','Plan a vaccination course with dose dates',`/module/more/vaccines?new=1&prefill=${pre({patient:name})}`],
  [meta.can('invoices','create'),Box,'Sale','Take a payment or raise an invoice at the point of sale',`/module/invoices/invoice-list?new=1&prefill=${pre({customer:name})}`],
  [meta.can('quotes','create'),Package,'Quote','Price up a treatment plan for the client',`/module/more/quotes?new=1&prefill=${pre({customer:name})}`]];
 const list=(rows||[]).filter(r=>f==='All'||r.payload.type===f);
 const open=list.filter(r=>['pending','escalated'].includes(r.status));const closed=list.filter(r=>!['pending','escalated'].includes(r.status));
 const row=(r:Any)=>{const isDone=!open.includes(r);return <li key={r.id} className='flex items-start gap-3 rounded-xl border border-slate-100 bg-white px-4 py-3'>
  <button type='button' aria-label={isDone?'Done':`Mark ${r.payload.title} done`} disabled={isDone||!meta.can('tasks','edit')} onClick={()=>setDone(r)} className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border ${isDone?'border-[#1976D2] bg-[#1976D2] text-white':'border-slate-300 hover:border-[#1976D2]'}`}>{isDone&&<Check size={12}/>}</button>
  <div className='min-w-0 flex-1'><p className={`text-[14px] font-semibold ${isDone?'text-slate-500':'text-slate-900'}`}>{r.payload.title}</p>
   <p className='text-[12.5px] text-slate-500'>Due {r.payload.dueDate?new Date(r.payload.dueDate).toLocaleString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—'}{r.payload.assignee?` · ${r.payload.assignee}`:''}</p>
   <div className='mt-1.5 flex flex-wrap gap-2 text-[12.5px]'>{r.payload.type&&<span className='rounded-md bg-sky-50 px-2 py-0.5 font-medium text-sky-700'>{r.payload.type}</span>}{r.payload.priority&&<span className='rounded-md bg-slate-100 px-2 py-0.5 capitalize text-slate-600'>{r.payload.priority}</span>}{(r.payload.outcome||r.payload.nextAction)&&<span className='text-slate-600'>{r.payload.outcome||r.payload.nextAction}</span>}</div></div>
  <span className={`rounded-md px-2 py-0.5 text-[12px] font-semibold capitalize ${isDone?'bg-emerald-50 text-emerald-700':'bg-amber-50 text-amber-700'}`}>{pretty(r.status)}</span></li>;};
 return <div className='relative'>
  <div className='flex flex-wrap items-center gap-2'>{TYPES.map(t=><button key={t} type='button' onClick={()=>setF(t)} className={`rounded-lg px-3 py-1.5 text-[13px] font-medium ${f===t?'bg-white text-[#1976D2] shadow-sm ring-1 ring-slate-200':'text-slate-600 hover:bg-white'}`}>{t==='All'?'ALL':t}</button>)}
   <div className='relative ml-auto'><button type='button' aria-haspopup='menu' aria-expanded={menu} onClick={e=>{e.stopPropagation();setMenu(m=>!m);}} className='inline-flex items-center gap-1.5 rounded-full bg-[#1976D2] px-4 py-2 text-[13.5px] font-semibold text-white'><Plus size={15}/> Create</button>
    {menu&&<div role='menu' onClick={e=>e.stopPropagation()} className='absolute right-0 z-30 mt-2 w-[300px] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl'><p className='px-2 py-1 text-[13px] font-semibold text-slate-500'>Create</p>
     {items.filter(x=>x[0]).map(([,I,l,h,u])=><button key={l} type='button' role='menuitem' onClick={()=>go(u)} className='flex w-full items-start gap-3 rounded-xl px-2 py-2 text-left hover:bg-slate-50'><span className='grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-600'><I size={15}/></span><span><b className='block text-[14px] font-semibold text-slate-800'>{l}</b><span className='text-[12px] text-slate-500'>{h}</span></span></button>)}</div>}</div></div>
  {rows===null?<div className='mt-4 h-32 animate-pulse rounded-2xl bg-white'/>:!list.length?<p className='mt-4 rounded-2xl border border-dashed border-slate-200 py-10 text-center text-[14px] text-slate-500'>No activities for this client yet.</p>:<>
   {open.length>0&&<><p className='mt-5 text-center text-[12.5px] font-semibold uppercase tracking-wider text-slate-500'>Scheduled</p><ul className='mt-2 space-y-2'>{open.map(row)}</ul></>}
   {closed.length>0&&<><p className='mt-5 text-center text-[12.5px] font-semibold uppercase tracking-wider text-slate-500'>Done</p><ul className='mt-2 space-y-2'>{closed.map(row)}</ul></>}</>}
  {mail&&patient?.id&&<NewMailDialog patient={patient} onClose={()=>setMail(false)}/>}
  {consent&&<InputModal title='Consent form' intro={`For ${name}. The client signs it at their next visit.`} fields={[{key:'type',label:'Type (treatment, photo, data or procedure)',required:true,value:'treatment'},{key:'details',label:'What they are agreeing to',type:'textarea',required:true},{key:'expiresAt',label:'Expires on',type:'date'}]} confirm='Create consent form' onClose={()=>setConsent(false)} onSubmit={async v=>{if(!['treatment','photo','data','procedure'].includes(v.type))throw new Error('Type must be treatment, photo, data or procedure.');await api('/modules/consents',{method:'POST',body:JSON.stringify({patient:name,type:v.type,details:v.details,...(v.expiresAt?{expiresAt:v.expiresAt}:{})})});toast.push('ok','Consent form created');setConsent(false);}}/>}
  {done&&<InputModal title='Complete activity' intro={done.payload.title} fields={[{key:'outcome',label:'Outcome',required:true},{key:'nextAction',label:'Next step'}]} confirm='Mark done' onClose={()=>setDone(null)} onSubmit={async v=>{await act('tasks',done.id,'complete',v);toast.push('ok','Activity completed');setDone(null);setTick(t=>t+1);}}/>}
 </div>;
}

export function InsurancePanel({patient,onChanged}:{patient:Any;onChanged:()=>void}){
 const router=useRouter();const meta=useMeta();const toast=useToast();
 const name=String(patient.name||'');const policies:Any[]=Array.isArray(patient.insurancePolicies)?patient.insurancePolicies.filter((x:any)=>x&&typeof x==='object'):[];
 const [cases,setCases]=useState<Any[]|null>(null);const [claims,setClaims]=useState<Any[]>([]);const [add,setAdd]=useState(false);const [menu,setMenu]=useState(-1);
 useEffect(()=>{if(!name)return;let live=true;const q=encodeURIComponent(name);
  api<any>(`/modules/cases?q=${q}&limit=100`).then(r=>live&&setCases((r.data||[]).filter((x:Any)=>String(x.payload.patient||'').toLowerCase()===name.toLowerCase()))).catch(()=>live&&setCases([]));
  api<any>(`/modules/claims?q=${q}&limit=200`).then(r=>live&&setClaims((r.data||[]).filter((x:Any)=>String(x.payload.patient||'').toLowerCase()===name.toLowerCase()))).catch(()=>{});
  return()=>{live=false;};},[name]);
 const save=async(list:Any[],msg:string)=>{try{await api(`/modules/patients/${patient.id}/insurance`,{method:'PUT',body:JSON.stringify({policies:list})});toast.push('ok',msg);onChanged();}catch(e:any){toast.push('err',e.message);throw e;}};
 const canEdit=meta.can('patients','edit')&&!!patient.id;
 const billed=claims.reduce((s,c)=>s+n(c.payload.claimAmount),0),paid=claims.reduce((s,c)=>s+n(c.payload.paidAmount),0);
 return <div className='space-y-5'>
  <div><p className='mb-2 text-[12px] font-semibold uppercase tracking-[.12em] text-slate-700'>Insurance policies <span className='ml-1 rounded-full bg-slate-100 px-1.5 text-[11px] text-slate-500'>{policies.length}</span></p>
   {policies.map((x,i)=><div key={i} className='relative mb-2 rounded-xl border border-slate-200 p-3'>
    <div className='flex items-start gap-2.5'><span className='grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#1E3A8A] text-white'><ShieldCheck size={16}/></span><div className='min-w-0 flex-1'><p className='text-[14px] font-semibold'>{x.insurer}</p>{x.address&&<p className='text-[12.5px] text-slate-500'>{x.address}</p>}
     <div className='mt-1.5 flex flex-wrap gap-1.5'><span className='rounded-md bg-slate-100 px-2 py-0.5 text-[12px] font-medium'># {x.policyNo}</span>{x.holder&&<span className='rounded-md bg-slate-100 px-2 py-0.5 text-[12px]'>{x.holder}</span>}</div>
     {x.phone&&<a href={`tel:${x.phone}`} className='mt-1.5 inline-flex items-center gap-1 text-[12.5px] text-slate-600'><Phone size={12}/>{x.phone}</a>}</div>
     {canEdit&&<button type='button' aria-label='Policy options' onClick={()=>setMenu(m=>m===i?-1:i)} className='rounded p-1 text-slate-500 hover:bg-slate-100'><MoreVertical size={15}/></button>}</div>
    {menu===i&&<div className='absolute right-2 top-9 z-10 w-40 rounded-lg border border-slate-200 bg-white py-1 shadow-lg'><button type='button' onClick={()=>{setMenu(-1);void save(policies.filter((_,k)=>k!==i),'Policy removed').catch(()=>{});}} className='flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-red-600 hover:bg-red-50'><Trash2 size={13}/> Remove policy</button></div>}</div>)}
   {canEdit&&<button type='button' onClick={()=>setAdd(true)} className='flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 py-2.5 text-[13.5px] font-medium text-[#1976D2] hover:bg-sky-50'><Plus size={14}/> New Policy</button>}
   {!policies.length&&!canEdit&&<p className='text-[13px] text-slate-500'>No insurance on file.</p>}</div>
  <div><p className='mb-2 text-[12px] font-semibold uppercase tracking-[.12em] text-slate-700'>Case details <span className='ml-1 rounded-full bg-slate-100 px-1.5 text-[11px] text-slate-500'>{cases?.length??0}</span></p>
   {(cases||[]).map(c=><div key={c.id} className='mb-2 rounded-xl border border-slate-200 p-3'>
    <div className='flex items-start gap-2.5'><span className='grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#1E3A8A] text-white'><Users size={15}/></span><div className='min-w-0 flex-1'><p className='truncate text-[14px] font-semibold'>{c.payload.title}</p>
     <div className='mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px]'><span className='text-slate-500'>#{c.payload.caseNo}</span><span className={`rounded px-1.5 py-0.5 font-semibold uppercase ${c.status==='closed'?'bg-slate-100 text-slate-500':'bg-emerald-50 text-emerald-700'}`}>{pretty(c.status)}</span>{c.payload.dueDate&&<span className='rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-700'>Due {fmtDate(c.payload.dueDate)}</span>}</div></div>
     <button type='button' onClick={()=>router.push(`/module/more/cases?q=${encodeURIComponent(String(c.payload.caseNo||''))}`)} className='text-[13px] font-semibold text-[#1976D2] hover:underline'>View</button></div>
    <div className='mt-3 grid grid-cols-3 gap-2 text-[12px]'><div><p className='text-slate-500'>Billed</p><p className='font-semibold tabular-nums'>{money(billed)}</p></div><div><p className='text-slate-500'>Paid</p><p className='font-semibold tabular-nums'>{money(paid)}</p></div><div><p className='text-slate-500'>Outstanding</p><p className='font-semibold tabular-nums'>{money(Math.max(0,billed-paid))}</p></div></div>
    {claims.length>0&&<p className='mt-2 text-[12px] text-slate-500'>Claim submissions <span className='ml-1 rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700'>{claims.filter(x=>x.status==='paid').length} Paid</span></p>}</div>)}
   {meta.can('cases','create')&&<button type='button' onClick={()=>router.push(`/module/more/cases?new=1&prefill=${pre({patient:name,category:'Insurance',title:`Insurance case — ${name}`})}`)} className='flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 py-2.5 text-[13.5px] font-medium text-[#1976D2] hover:bg-sky-50'><Plus size={14}/> Add Case</button>}</div>
  {add&&<InputModal title='New Policy' fields={[{key:'insurer',label:'Insurer',required:true},{key:'policyNo',label:'Policy / membership number',required:true},{key:'holder',label:'Policy holder'},{key:'phone',label:'Insurer phone'},{key:'address',label:'Insurer address'}]} confirm='Add policy' onClose={()=>setAdd(false)} onSubmit={async v=>{await save([...policies,{insurer:v.insurer.trim(),policyNo:v.policyNo.trim(),holder:v.holder.trim(),phone:v.phone.trim(),address:v.address.trim()}],'Policy added');setAdd(false);}}/>}
 </div>;
}

export const ViewToggle=({grid,setGrid}:{grid:boolean;setGrid:(g:boolean)=>void})=><div className='flex gap-1'>{([[true,LayoutGrid,'Card view'],[false,List,'List view']] as const).map(([g,I,l])=><button key={l} type='button' aria-label={l} aria-pressed={grid===g} onClick={()=>setGrid(g)} className={`grid h-8 w-8 place-items-center rounded-lg ${grid===g?'bg-white text-[#1976D2] shadow-sm ring-1 ring-slate-200':'text-slate-500'}`}><I size={15}/></button>)}</div>;
