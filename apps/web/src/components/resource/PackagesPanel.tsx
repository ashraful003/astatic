'use client';
// Client card → Packages: the client's courses, how many sessions are used, and completing or undoing a session.
// Who may do that comes from the action's own roles on the server (doctor, nurse, therapist and the admins).
import React,{useEffect,useState} from 'react';
import {Check,History,Loader2,Package,Undo2,X} from 'lucide-react';
import {useAuth} from '../AuthProvider';
import {useToast} from '../ui';
import {useMeta2} from '@/lib/meta';
import {api} from '@/lib/api';
import {money,fmtDate,pretty} from '@/lib/format';
import {Shell} from './ClientDialogs';
import {Hero} from './ClientExtras';

type Any=Record<string,any>;
const n=(v:any)=>Number(v||0);
const Empty=({text}:{text:string})=><p className='rounded-2xl border border-dashed border-slate-200 py-10 text-center text-sm text-muted'>{text}</p>;
export const done=(c:Any)=>['expired','completed','cancelled','refunded'].includes(c.status);
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const ADMINS=['super_admin','clinic_admin','branch_manager'];
/** sessions bought, used and left on a client's package, and whether it is past its expiry date */
export const count=(c:Any)=>{const tot=n(c.purchased)+n(c.adjustments),used=n(c.redeemed);return {tot,used,left:Math.max(0,tot-used-n(c.expired)-n(c.refunded)),late:c.status==='expired'||(!!c.expiryDate&&String(c.expiryDate).slice(0,10)<today())};};

export default function PackagesPanel({packages,ledger,invoices,onChanged,onCreate}:{packages:Any[]|null;ledger?:Any[]|null;invoices:Any[]|null;onChanged:()=>Promise<any>|void;onCreate?:()=>void}){
 const meta=useMeta2();const {user}=useAuth();const toast=useToast();
 const [tab,setTab]=useState<'active'|'expired'>('active');const [usageId,setUsageId]=useState('');const [ask,setAsk]=useState<{kind:'complete'|'undo';id:string}|null>(null);
 const res=meta.resources.customerpackages;const may=(key:string)=>{const a=res?.actions.find(x=>x.key===key);return !!a&&meta.allowed('customerpackages',a);};
 const canComplete=may('redeem'),canUndo=may('undo_session'),isAdmin=ADMINS.includes(String(user?.role));
 if(packages===null)return <Empty text='Your role cannot see packages.'/>;
 if(!packages.length)return <Hero tone='lilac' icon={Package} eyebrow='Packages' title='Bundle treatments, boost retention' sub='Group services into pre-paid courses that lock in revenue and simplify the client journey.' cta={onCreate?'Create package':undefined} onCta={onCreate}/>;
 /** why no session can be completed now, in words; empty when it can */
 const whyNot=(c:Any)=>{const {left,late}=count(c);
  if(c.awaitingPayment)return 'Sessions unlock when the invoice is paid.';if(['suspended','cancelled','refunded'].includes(c.status))return `This package is ${pretty(c.status).toLowerCase()}.`;
  if(left<=0)return 'All sessions are used.';if(late&&!isAdmin)return 'Expired. An admin can extend it or allow one more session.';
  return canComplete?'':'Only a doctor or an admin can complete a session.';};
 const list=packages.filter(x=>tab==='active'?!done(x):done(x));const usage=packages.find(x=>x.id===usageId),asked=packages.find(x=>x.id===ask?.id);
 const run=async(c:Any,kind:'complete'|'undo',text:string)=>{const {late}=count(c);
  const x:any=await api(`/modules/customerpackages/${c.id}/actions/${kind==='undo'?'undo_session':'redeem'}`,{method:'POST',body:JSON.stringify(kind==='undo'?{reason:text}:{...(text?{note:text}:{}),...(late?{adminOverride:true}:{})})});
  setAsk(null);toast.push('ok',x.message);await onChanged();
  // the last session moves the package to the other list: follow it there
  if(x.record)setTab(done(x.record)?'expired':'active');};
 const buttons=(c:Any)=>{const {used,tot}=count(c);const why=whyNot(c);return <>
  {why?<p className='min-w-0 flex-1 text-[12.5px] text-slate-500'>{why}</p>
  :<button type='button' onClick={()=>setAsk({kind:'complete',id:c.id})} className='inline-flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-[#1976D2] px-4 py-2.5 text-[14px] font-semibold text-white hover:bg-[#1565C0]'><Check size={16} className='shrink-0'/><span className='whitespace-nowrap'><span className='sm:hidden'>Session {used+1} of {tot} done</span><span className='hidden sm:inline'>Complete session {used+1} of {tot}</span></span></button>}
  {canUndo&&used>0&&!['cancelled','refunded'].includes(c.status)&&<button type='button' onClick={()=>setAsk({kind:'undo',id:c.id})} title='Take back the last completed session' className='inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2.5 text-[13.5px] font-semibold text-slate-600 hover:bg-slate-50'><Undo2 size={15}/> Undo</button>}</>;};
 return <div className='space-y-4'>
  <div className='flex gap-2'>{(['active','expired'] as const).map(k=>{const c=packages.filter(x=>k==='active'?!done(x):done(x)).length;return <button key={k} type='button' onClick={()=>setTab(k)} className={`rounded-full px-4 py-1.5 text-[14px] font-medium capitalize ${tab===k?'bg-[#1976D2] text-white':'bg-white text-slate-700 hover:bg-slate-100'}`}>{k==='active'?'Active':'Finished / expired'} <span className='opacity-70'>({c})</span></button>;})}</div>
  {!list.length?<Empty text={tab==='active'?'No active package.':'No finished or expired package.'}/>
  :<div className='grid gap-4 lg:grid-cols-2'>{list.map(c=>{const {tot,used,left}=count(c);const ready=!whyNot(c);const inv=(invoices||[]).find(i=>i.invoiceNo===c.invoiceNo);const each=inv&&tot?n((inv.lines||[]).find((l:Any)=>l.itemType==='package'&&String(l.description).startsWith(String(c.package)))?.unitPrice??inv.total)/tot:null;
   return <article key={c.id} aria-label={c.package} className='flex flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition hover:shadow-md'>
    <button type='button' onClick={()=>setUsageId(c.id)} title='Show the usage history' className='flex w-full items-start justify-between gap-3 bg-[#0F2A44] px-4 py-3 text-left text-white hover:bg-[#14375A]'><span className='flex min-w-0 items-center gap-3'><span className='grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-white/30 text-[11px] font-semibold'>{used}/{tot}</span><span className='min-w-0'><span className='block text-[11px] opacity-70'>#{String(c.invoiceNo||'')}</span><span className='block text-[15px] font-semibold'>{c.package}</span></span></span><span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${c.status==='active'?'bg-[#2F9E78]':c.awaitingPayment?'bg-amber-500':'bg-slate-500'}`}>{c.awaitingPayment?'Awaiting payment':pretty(c.status)}</span></button>
    <div className='flex flex-1 flex-col p-4'><div className='flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted'><span>Sessions</span><span className='normal-case tracking-normal'>{left} remaining</span></div>
     <div className='mt-2 flex flex-wrap items-center gap-1.5'>{Array.from({length:Math.min(tot,12)}).map((_,i)=>{const cls='grid h-7 w-7 place-items-center rounded-full border text-[11px] font-semibold ';
      return i<used?<span key={i} title={`Session ${i+1}: completed`} className={cls+'border-[#2F9E78] bg-[#2F9E78] text-white'}><Check size={13}/></span>
       :i===used&&ready?<button key={i} type='button' onClick={()=>setAsk({kind:'complete',id:c.id})} aria-label={`Complete session ${i+1} of ${tot}`} title={`Session ${i+1}: click when it is done`} className={cls+'border-[#1E9BD7] bg-[#1E9BD7] text-white ring-[#1E9BD7]/25 hover:ring-4'}>{i+1}</button>
       :<span key={i} title={`Session ${i+1}: not used`} className={cls+'border-slate-300 text-slate-400'}>{i+1}</span>;})}{tot>12&&<span className='text-[12px] text-muted'>+{tot-12}</span>}</div>
     <div className='mb-4 mt-3 grid grid-cols-3 gap-2 text-[12.5px]'><div><p className='text-muted'>Value each</p><p className='font-medium tabular-nums'>{each!==null?money(each):'—'}</p></div><div><p className='text-muted'>Bought</p><p className='font-medium'>{fmtDate(c.purchaseDate)}</p></div><div><p className='text-muted'>Expires</p><p className='font-medium'>{fmtDate(c.expiryDate)}</p></div></div>
     <div className='mt-auto flex items-center gap-2 border-t border-slate-100 pt-3'>{buttons(c)}<button type='button' onClick={()=>setUsageId(c.id)} aria-label='Usage history' title='Usage history' className='grid h-[42px] w-[42px] shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50'><History size={16}/></button></div></div></article>;})}</div>}
  {usage&&<UsageDialog pack={usage} rows={(ledger||[]).filter(l=>l.customerPackage===usage.id)} onClose={()=>setUsageId('')}>{buttons(usage)}</UsageDialog>}
  {ask&&asked&&<SessionDialog kind={ask.kind} pack={asked} onClose={()=>setAsk(null)} onSave={t=>run(asked,ask.kind,t)}/>}
 </div>;
}

/** Escape closes the dialog on top only, not the client card behind it */
function useEscape(close:()=>void){useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.stopImmediatePropagation();close();}};window.addEventListener('keydown',k,true);return()=>window.removeEventListener('keydown',k,true);},[close]);}

function SessionDialog({kind,pack,onClose,onSave}:{kind:'complete'|'undo';pack:Any;onClose:()=>void;onSave:(text:string)=>Promise<void>}){
 const {tot,used,left,late}=count(pack);const [text,setText]=useState('');const [busy,setBusy]=useState(false);const [err,setErr]=useState('');const undo=kind==='undo';useEscape(onClose);
 const title=undo?`Undo session ${used}?`:`Complete session ${used+1} of ${tot}?`;
 return <Shell label={title} onClose={onClose} width={460}><form onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);setErr('');try{await onSave(text.trim());}catch(x:any){setErr(x.message);setBusy(false);}}}>
  <div className='flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-4'><div><h3 className='text-[17px] font-semibold'>{title}</h3><p className='text-[13px] text-slate-500'>{pack.package}</p></div><button type='button' aria-label='Close' onClick={onClose} className='grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100'><X size={17}/></button></div>
  <div className='space-y-4 px-6 py-5'><p className='text-[14px] text-slate-700'>{undo?`The last completed session is taken back. ${left+1} of ${tot} will be left.`:`Do this when the treatment has been given. ${left-1} of ${tot} will be left.`}</p>
   {!undo&&late&&<p className='rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-900'>This package expired on {fmtDate(pack.expiryDate)}. As an admin you can still allow this session.</p>}
   <label className='block'><span className='text-[13px] text-slate-600'>{undo?'Reason':'Note (optional)'}</span><input autoFocus value={text} onChange={e=>setText(e.target.value)} maxLength={200} required={undo} placeholder={undo?'e.g. Marked by mistake':'e.g. Went well, no reaction'} className='mt-1 h-11 w-full rounded-lg border border-slate-200 px-3 text-[14px] outline-none focus:border-[#1976D2]'/></label>
   {err&&<p role='alert' className='rounded-lg bg-red-50 p-2.5 text-[13px] text-red-600'>{err}</p>}</div>
  <div className='flex justify-end gap-2 border-t border-slate-100 px-6 py-4'><button type='button' onClick={onClose} className='btn-outline'>Cancel</button><button type='submit' disabled={busy||(undo&&!text.trim())} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-50 ${undo?'bg-slate-800':'bg-[#1976D2]'}`}>{busy?<Loader2 size={15} className='animate-spin'/>:undo?<Undo2 size={15}/>:<Check size={15}/>}{undo?'Undo session':'Complete session'}</button></div></form></Shell>;
}

function UsageDialog({pack,rows,children,onClose}:{pack:Any;rows:Any[];children:React.ReactNode;onClose:()=>void}){
 useEscape(onClose);const {tot,used}=count(pack);const list=[...rows].sort((a,b)=>n(a.at)&&n(b.at)?n(a.at)-n(b.at):String(a.created_at||a.entryDate).localeCompare(String(b.created_at||b.entryDate)));
 const what=(l:Any)=>l.entryType==='redeem'?'Session used':String(l.reference||'').startsWith('UNDO:')?'Session undone':pretty(String(l.entryType));
 return <div className='fixed inset-0 z-[75] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div role='dialog' aria-modal='true' aria-label={`Usage history — ${pack.package}`} className='flex max-h-[calc(92vh/var(--z))] w-full max-w-[760px] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl'>
  <div className='flex items-start justify-between bg-[#0F2A44] px-5 py-4 text-white'><div><p className='text-[17px] font-semibold'>{pack.package}</p><p className='text-[12.5px] opacity-75'>#{pack.invoiceNo} · bought {fmtDate(pack.purchaseDate)} · expires {fmtDate(pack.expiryDate)}</p></div><button type='button' aria-label='Close' onClick={onClose} className='grid h-8 w-8 place-items-center rounded-full bg-white/15 hover:bg-white/25'><X size={16}/></button></div>
  <div className='overflow-y-auto p-5'><div className='mb-3 flex justify-between'><p className='font-semibold'>Usage history</p><p className='text-[13px] text-muted'>{used} of {tot} sessions used</p></div>
   {!list.length?<p className='py-6 text-center text-sm text-muted'>No session movements recorded yet.</p>:<div className='overflow-x-auto'><table className='w-full min-w-[560px] text-left text-[13.5px]'><thead><tr className='text-[11px] uppercase tracking-wider text-muted'><th className='py-2'>#</th><th>Date</th><th>What happened</th><th>Sessions</th><th>Left</th><th>Reference</th><th>By</th></tr></thead>
    <tbody>{list.map((l,i)=><tr key={l.id} className='border-t border-slate-100'><td className='py-2.5 text-muted'>{i+1}</td><td>{fmtDate(String(l.entryDate||l.created_at).slice(0,10))}</td><td><span className={`rounded-full px-2 py-0.5 text-[11.5px] font-medium capitalize ${l.entryType==='redeem'?'bg-green-50 text-green-700':l.entryType==='purchase'?'bg-blue-50 text-blue-700':'bg-slate-100 text-slate-700'}`}>{what(l)}</span></td><td className='tabular-nums'>{n(l.sessions)>0?'+':''}{n(l.sessions)}</td><td className='tabular-nums'>{l.balanceAfter}</td><td className='text-[12.5px] text-muted'>{String(l.reference||'').replace(/^(UNDO:)?APT:.*/,'Appointment').replace(/^(UNDO:)?MANUAL-.*/,'Marked by hand')}</td><td className='text-[12.5px] text-muted'>{String(l.actor||'').split('@')[0]}</td></tr>)}</tbody></table></div>}
  </div><div className='flex items-center gap-2 border-t border-slate-100 px-5 py-4'>{children}</div></div></div>;
}
