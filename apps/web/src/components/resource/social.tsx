'use client';
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Search,Send,Copy,Link2,PlugZap,Unplug,Radio,ShieldCheck,ScrollText,FlaskConical,Plus,Clock,CheckCircle2,AlertTriangle,Inbox as InboxIcon} from 'lucide-react';
import {api} from '@/lib/api';
import {Row,Resource,Action} from '@/lib/meta';
import {fmtDate,pretty,tone} from '@/lib/format';
import {useToast} from '../ui';

const COLOR:Record<string,string>={Facebook:'#1877F2','Facebook Lead Ads':'#1877F2',Messenger:'#0084FF',Instagram:'#E1306C','Instagram DM':'#E1306C',WhatsApp:'#25D366','WhatsApp Business':'#25D366',Email:'#66757A',SMS:'#C58A22'};
const colorOf=(c:string)=>COLOR[c]||'#66757A';
const rel=(iso?:string)=>{if(!iso)return '';const d=Date.parse(iso);if(isNaN(d))return '';const m=Math.round((Date.now()-d)/60000);if(m<1)return 'now';if(m<60)return `${m}m`;if(m<1440)return `${Math.floor(m/60)}h`;return `${Math.floor(m/1440)}d`;};
const Chip=({s}:{s:string})=><span className={`status ${tone(s)}`}>{pretty(s)}</span>;
const SOCIAL=['Messenger','Instagram','WhatsApp','Facebook'];

// ───────────────── Platforms overview (Connect / Disconnect / Webhook status / Last sync / Permissions / Logs)
export function PlatformsView({refreshKey,accountRows,canAct,onAction,onCreate}:{refreshKey:number;accountRows:Row[];canAct:(key:string)=>boolean;onAction:(key:string,row:Row|null)=>void;onCreate:(preset:Record<string,any>)=>void}){
 const toast=useToast();const [d,setD]=useState<any>(null);const [err,setErr]=useState('');
 useEffect(()=>{setErr('');api('/integrations/social/overview').then(setD).catch(e=>setErr(e.message))},[refreshKey]);
 const copy=(t:string)=>{navigator.clipboard?.writeText(t).then(()=>toast.push('ok','Copied'),()=>toast.push('err','Copy failed'));};
 if(err)return <div className='panel text-red-600 text-sm'>{err}</div>;if(!d)return <div className='panel text-muted'>Loading…</div>;
 const rowOf=(id:string)=>accountRows.find(r=>r.id===id)||null;
 const rd=d.readiness;
 return <div className='space-y-5'>
  <div className='panel flex flex-wrap items-center justify-between gap-3'>
   <div><h3 className='font-semibold'>Meta connection</h3><p className='text-xs text-muted mt-1 max-w-2xl'>Admin connects Revere's Meta account once, then selects the Facebook Page, Instagram account and WhatsApp Business number to use. Without a configured Meta app you can still use “Connect Account” with a System User token, or demo mode.</p></div>
   {canAct('oauth')&&<button className='btn-primary' onClick={()=>onAction('oauth',null)}><Link2 size={15}/> Connect with Meta</button>}
  </div>
  <div className='grid sm:grid-cols-3 gap-3'>{[['Meta App ID',rd.appIdConfigured],['App secret (signature check)',rd.appSecretConfigured],['OAuth redirect URI',rd.redirectConfigured]].map(([l,v])=><div key={String(l)} className='stat flex items-center gap-2'>{v?<CheckCircle2 size={16} className='text-green-600'/>:<AlertTriangle size={16} className='text-amber-600'/>}<div><span>{l}</span><b className='!text-sm'>{v?'Configured':'Not configured'}</b></div></div>)}</div>
  {!rd.appSecretConfigured&&<div className='bg-amber-50 text-amber-800 rounded-xl p-3 text-sm'>Webhooks from Meta are rejected until <b>META_APP_SECRET</b> is set (or a <code>meta_app_secret</code> setting), because their signature cannot be verified.{rd.unsignedAllowed?' Unsigned webhooks are currently ALLOWED (development only).':''}</div>}
  <div className='grid md:grid-cols-2 gap-5'>{d.platforms.map((p:any)=>{const connected=p.accounts.some((a:any)=>a.status==='connected');const anyErr=p.accounts.some((a:any)=>a.status==='error');
   return <section key={p.key} className='panel'>
    <div className='flex items-center justify-between mb-4'><div className='flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center text-white font-bold' style={{background:colorOf(p.label)}}>{p.label[0]}</span><div><h3 className='font-semibold'>{p.label}</h3><p className='text-[11px] text-muted'>{p.key==='facebook'?'Instant-form leads → CRM':p.key==='whatsapp'?'WhatsApp Cloud API → Inbox':'Direct messages → Inbox'}</p></div></div>
     <span className={`status ${connected?'good':anyErr?'bad':'neutral'}`}>{connected?'Connected':anyErr?'Error':'Not connected'}</span></div>
    {p.accounts.length===0&&<p className='text-sm text-muted mb-3'>No account added yet.</p>}
    {p.accounts.map((a:any)=>{const row=rowOf(a.id);return <div key={a.id} className='rounded-xl border border-slate-100 p-3 mb-3'>
     <div className='flex justify-between gap-2'><div className='min-w-0'><p className='font-medium text-sm truncate'>{a.accountName}</p><p className='text-[11px] text-muted truncate'>ID: {a.accountId||'—'}{a.simulated?' · demo mode':''}</p></div><Chip s={a.status}/></div>
     <dl className='grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] mt-2'><dt className='text-muted'>Webhook</dt><dd>{pretty(a.webhookStatus)}</dd><dt className='text-muted'>Last sync</dt><dd>{a.lastSync?fmtDate(a.lastSync):'—'}</dd><dt className='text-muted'>Last event</dt><dd>{a.lastEventAt?fmtDate(a.lastEventAt):'—'}</dd><dt className='text-muted'>Permissions</dt><dd className='truncate' title={a.permissionStatus}>{a.permissionStatus||'—'}</dd></dl>
     {a.lastError&&<p className='text-[11px] text-red-600 mt-2 break-words'>{a.lastError}</p>}
     {row&&<div className='flex flex-wrap gap-1.5 mt-3'>
      {a.status!=='connected'&&canAct('connect')&&<button className='btn-primary !py-1.5 !text-xs' onClick={()=>onAction('connect',row)}><PlugZap size={13}/> Connect</button>}
      {a.status==='connected'&&canAct('disconnect')&&<button className='btn-outline !py-1 !text-xs !text-red-600' onClick={()=>onAction('disconnect',row)}><Unplug size={13}/> Disconnect</button>}
      <button className='btn-outline !py-1 !text-xs' onClick={()=>onAction('webhook_status',row)}><Radio size={13}/> Webhook</button>
      <button className='btn-outline !py-1 !text-xs' onClick={()=>onAction('verify_permissions',row)}><ShieldCheck size={13}/> Permissions</button>
      <button className='btn-outline !py-1 !text-xs' onClick={()=>onAction('test_event',row)}><FlaskConical size={13}/> Test event</button>
      <button className='btn-outline !py-1 !text-xs' onClick={()=>onAction('view_logs',row)}><ScrollText size={13}/> Logs</button></div>}
    </div>;})}
    {canAct('create')&&<button className='text-xs text-teal underline inline-flex items-center gap-1' onClick={()=>onCreate({platform:p.label})}><Plus size={12}/> Add another {p.label} account</button>}
    <div className='mt-4 pt-3 border-t border-slate-100'><p className='text-[11px] text-muted mb-1'>Webhook callback URL (paste in Meta App → Webhooks; must be public HTTPS)</p>
     <div className='flex gap-2 items-center'><code className='text-[11px] bg-slate-50 rounded-lg px-2 py-1.5 flex-1 truncate'>{p.webhookUrl}</code><button className='icon-btn' aria-label='Copy URL' onClick={()=>copy(p.webhookUrl)}><Copy size={14}/></button></div></div>
   </section>;})}</div></div>;
}

// ───────────────── Unified Inbox (Facebook · Messenger · Instagram · WhatsApp · Email · SMS)
const QUICK:[string,string][]=[['assign','Assign Employee'],['create_lead','Create Lead'],['convert_customer','Convert to Customer'],['add_note','Add Note'],['add_tag','Add Tag'],['create_followup','Create Follow-up'],['book_appointment','Book Appointment'],['update_contact','Customer Info'],['use_template','Use Template'],['close','Close Conversation'],['reopen','Reopen']];
export function InboxView({res,tick,rowActions,onAction,onReply,onDetail}:{res:Resource;tick:number;rowActions:(r:Row)=>Action[];onAction:(a:Action,r:Row)=>void;onReply:(r:Row,text:string)=>Promise<boolean>;onDetail:(r:Row)=>void}){
 const [rows,setRows]=useState<Row[]>([]);const [q,setQ]=useState('');const [src,setSrc]=useState('');const [st,setSt]=useState('');const [sel,setSel]=useState('');const [text,setText]=useState('');const [sending,setSending]=useState(false);const [loading,setLoading]=useState(true);const [err,setErr]=useState('');
 const end=useRef<HTMLDivElement>(null);
 const load=useCallback(async()=>{try{const u=new URLSearchParams({limit:'200',sort:'updated_at',dir:'DESC',q,status:st});const r=await api<any>(`/modules/${res.key}?${u}`);setRows(r.data);setErr('');setSel(s=>s&&r.data.some((x:Row)=>x.id===s)?s:(r.data[0]?.id||''));}catch(e:any){setErr(e.message)}finally{setLoading(false)}},[res.key,q,st]);
 useEffect(()=>{const t=setTimeout(load,200);return()=>clearTimeout(t)},[load,tick]);
 useEffect(()=>{const t=setInterval(load,15000);return()=>clearInterval(t)},[load]);
 const counts=useMemo(()=>{const c:Record<string,number>={};rows.forEach(r=>{c[r.payload.channel]=(c[r.payload.channel]||0)+1});return c;},[rows]);
 const shown=rows.filter(r=>!src||r.payload.channel===src);
 const cur=rows.find(r=>r.id===sel)||null;
 const msgs=useMemo(()=>cur?[...(cur.payload.messages||[])].reverse():[],[cur]);
 useEffect(()=>{end.current?.scrollIntoView({block:'end'})},[sel,msgs.length]);
 const social=cur&&SOCIAL.includes(cur.payload.channel);
 const exp=cur?.payload.windowExpiresAt?Date.parse(cur.payload.windowExpiresAt):0;
 const left=exp?Math.round((exp-Date.now())/60000):0;
 const windowClosed=!!social&&!!exp&&left<=0;
 const closed=!!cur&&['resolved','closed'].includes(cur.status);
 const avail=cur?rowActions(cur):[];const has=(k:string)=>avail.find(a=>a.key===k);
 const canReply=!!cur&&!!has('reply')&&!closed&&!windowClosed;
 const send=async()=>{if(!cur||!text.trim()||sending)return;setSending(true);try{const ok=await onReply(cur,text.trim());if(ok){setText('');}await load();}finally{setSending(false)}};
 const tabs=['', 'Facebook','Messenger','Instagram','WhatsApp','Email','SMS'];
 return <div className='panel !p-0 overflow-hidden'>
  <div className='grid lg:grid-cols-[340px_1fr] min-h-[600px]'>
   <aside className='border-r border-slate-100 flex flex-col max-h-[78vh]'>
    <div className='p-3 border-b border-slate-100 space-y-2'>
     <div className='relative'><Search size={15} className='absolute left-3 top-3 text-muted'/><input aria-label='Search conversations' className='field pl-9' placeholder='Search customer or message…' value={q} onChange={e=>setQ(e.target.value)}/></div>
     <div className='flex gap-1 flex-wrap'>{tabs.map(t=><button key={t||'all'} onClick={()=>setSrc(t)} className={`text-[11px] px-2.5 py-1 rounded-full border ${src===t?'bg-teal text-white border-teal':'bg-white text-muted border-slate-200'}`}>{t||'All'}{t?` ${counts[t]||0}`:` ${rows.length}`}</button>)}</div>
     <select aria-label='Status filter' className='field !py-1.5' value={st} onChange={e=>setSt(e.target.value)}><option value=''>All statuses</option>{res.statuses.map(s=><option key={s} value={s}>{pretty(s)}</option>)}</select></div>
    <div className='overflow-y-auto flex-1'>{loading?<p className='p-4 text-sm text-muted'>Loading…</p>:err?<p className='p-4 text-sm text-red-600'>{err}</p>:shown.length===0?<div className='p-8 text-center text-muted text-sm'><InboxIcon className='mx-auto mb-2 text-gold'/>No conversations here yet.</div>
     :shown.map(r=><button key={r.id} onClick={()=>setSel(r.id)} className={`w-full text-left px-3 py-3 border-b border-slate-50 flex gap-3 hover:bg-cream/40 ${r.id===sel?'bg-cream/60':''}`}>
      <span className='relative shrink-0 w-10 h-10 rounded-full grid place-items-center text-white font-semibold text-sm' style={{background:colorOf(r.payload.channel)}}>{String(r.payload.customer||'?')[0]?.toUpperCase()}</span>
      <span className='min-w-0 flex-1'><span className='flex justify-between gap-2'><b className={`text-sm truncate ${r.status==='new'?'text-ink':'font-medium'}`}>{r.payload.customer}</b><span className='text-[10px] text-muted shrink-0'>{rel(r.updated_at)}</span></span>
       <span className='block text-[12px] text-muted truncate'>{r.payload.lastMessage||'—'}</span>
       <span className='flex gap-1.5 mt-1 items-center'><span className='text-[10px] px-1.5 py-0.5 rounded-md text-white' style={{background:colorOf(r.payload.channel)}}>{r.payload.channel}</span><Chip s={r.status}/>{(r.payload.tags||[]).includes('test')&&<span className='status neutral'>test</span>}</span></span></button>)}</div>
   </aside>
   <section className='flex flex-col max-h-[78vh] min-w-0'>
    {!cur?<div className='m-auto text-muted text-sm p-10'>Select a conversation</div>:<>
     <header className='p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2'>
      <div className='min-w-0'><button className='font-semibold text-left hover:underline truncate' onClick={()=>onDetail(cur)}>{cur.payload.customer}</button>
       <p className='text-[11px] text-muted truncate'>{cur.payload.channel}{cur.payload.account?` · ${cur.payload.account}`:''}{cur.payload.assignedTo?` · assigned to ${cur.payload.assignedTo}`:' · unassigned'}{cur.payload.linkedCustomer?` · customer: ${cur.payload.linkedCustomer}`:''}</p></div>
      <div className='flex items-center gap-2 flex-wrap'>{(cur.payload.tags||[]).map((t:string)=><span key={t} className='status neutral'>{t}</span>)}<Chip s={cur.status}/>
       {social&&exp>0&&<span className={`status ${windowClosed?'bad':left<180?'warn':'good'} inline-flex items-center gap-1`}><Clock size={11}/>{windowClosed?'Window closed':`${Math.floor(left/60)}h ${left%60}m to reply`}</span>}</div></header>
     <div className='flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50 min-h-[260px]'>
      {msgs.map((m:any,i:number)=><div key={i} className={`flex ${m.dir==='out'?'justify-end':''}`}><div className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm shadow-sm ${m.dir==='out'?'bg-cream rounded-br-sm':'bg-white rounded-bl-sm border border-slate-100'}`}>
       <p className='whitespace-pre-wrap break-words'>{m.text}</p>
       <p className={`text-[10px] mt-1 ${m.status==='failed'?'text-red-600':'text-muted'}`}>{fmtDate(m.at)}{m.dir==='out'?` · ${m.by||''} · ${m.status||''}`:''}{m.error?` — ${m.error}`:''}</p></div></div>)}
      <div ref={end}/></div>
     {windowClosed&&<div className='mx-4 mt-3 text-xs bg-amber-50 text-amber-800 rounded-xl p-2.5'>The 24-hour {cur.payload.channel} window has closed. {cur.payload.channel==='WhatsApp'?'Send an approved template with “Use Template”.':'You can only reply within 24 hours of the customer\'s last message.'}</div>}
     {!cur.payload.leadId&&social&&<div className='mx-4 mt-3 text-xs bg-slate-100 rounded-xl p-2.5'>No phone number on record. Use <b>Customer Info</b> to save it from the customer.</div>}
     <div className='p-4 border-t border-slate-100'>
      <div className='flex gap-2 items-end'><textarea aria-label='Reply' disabled={!canReply} rows={2} className='field resize-none' placeholder={closed?'Conversation is closed — reopen to reply':windowClosed?'Reply window closed':'Write a reply… (Ctrl+Enter to send)'} value={text} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey))send()}}/>
       <button className='btn-primary !py-3' disabled={!canReply||!text.trim()||sending} onClick={send}><Send size={15}/> {sending?'Sending…':'Reply'}</button></div>
      <div className='flex flex-wrap gap-1.5 mt-3'>{QUICK.map(([k,l])=>{const a=has(k);if(!a)return null;return <button key={k} className={`btn-outline !py-1 !text-xs ${k==='close'?'!text-red-600':k==='convert_customer'?'!text-green-700':''}`} onClick={()=>onAction(a,cur)}>{l}</button>;})}</div>
     </div></>}
   </section></div></div>;
}
