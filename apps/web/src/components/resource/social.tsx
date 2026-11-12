'use client';
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Search,Send,Copy,Link2,PlugZap,Unplug,Radio,ShieldCheck,ScrollText,FlaskConical,Plus,Clock,CheckCircle2,AlertTriangle,Inbox as InboxIcon,Facebook,Instagram,MessageCircle,MessagesSquare,ChevronDown,Wifi} from 'lucide-react';
import {api} from '@/lib/api';
import {Row,Resource,Action} from '@/lib/meta';
import {fmtDate,pretty,tone} from '@/lib/format';
import {useToast} from '../ui';

const COLOR:Record<string,string>={Facebook:'#1877F2','Facebook Lead Ads':'#1877F2',Messenger:'#0084FF',Instagram:'#E1306C','Instagram DM':'#E1306C',WhatsApp:'#25D366','WhatsApp Business':'#25D366',Email:'#66757A',SMS:'#C58A22'};
const colorOf=(c:string)=>COLOR[c]||'#66757A';
const rel=(iso?:string)=>{if(!iso)return '';const d=Date.parse(iso);if(isNaN(d))return '';const m=Math.round((Date.now()-d)/60000);if(m<1)return 'now';if(m<60)return `${m}m`;if(m<1440)return `${Math.floor(m/60)}h`;return `${Math.floor(m/1440)}d`;};
const Chip=({s}:{s:string})=><span className={`status ${tone(s)}`}>{pretty(s)}</span>;
const SOCIAL=['Messenger','Instagram','WhatsApp','Facebook'];

// ───────────────── Channels hub: connect Facebook, Messenger, Instagram and WhatsApp in a few clicks
const CH:Record<string,{icon:any;color:string;tag:string;gets:string;test:string}>={
 facebook:{icon:Facebook,color:'#1877F2',tag:'Facebook Lead Ads',gets:'New leads from your Facebook ads',test:'Send test lead'},
 messenger:{icon:MessagesSquare,color:'#0084FF',tag:'Messenger',gets:'Messages from your Facebook Page',test:'Send test message'},
 instagram:{icon:Instagram,color:'#E1306C',tag:'Instagram',gets:'Direct messages from Instagram',test:'Send test message'},
 whatsapp:{icon:MessageCircle,color:'#25D366',tag:'WhatsApp Business',gets:'Chats from your WhatsApp number',test:'Send test message'}
};
export function PlatformsView({refreshKey,accountRows,canAct,onAction,onCreate}:{refreshKey:number;accountRows:Row[];canAct:(key:string)=>boolean;onAction:(key:string,row:Row|null)=>void;onCreate:(preset:Record<string,any>)=>void}){
 const toast=useToast();const [d,setD]=useState<any>(null);const [err,setErr]=useState('');const [tech,setTech]=useState(false);
 useEffect(()=>{setErr('');api('/integrations/social/overview').then(setD).catch(e=>setErr(e.message))},[refreshKey]);
 const copy=(t:string)=>{navigator.clipboard?.writeText(t).then(()=>toast.push('ok','Copied'),()=>toast.push('err','Copy failed'));};
 if(err)return <div className='panel text-red-600 text-sm'>{err}</div>;
 if(!d)return <div className='grid md:grid-cols-2 gap-4'>{[0,1,2,3].map(i=><div key={i} className='h-52 rounded-2xl bg-white border border-slate-100 animate-pulse'/>)}</div>;
 const rowOf=(id:string)=>accountRows.find(r=>r.id===id)||null;const rd=d.readiness;
 const isConn=(p:any)=>p.accounts.some((a:any)=>a.status==='connected');
 const done=d.platforms.filter(isConn).length;const metaReady=rd.appIdConfigured&&rd.appSecretConfigured&&rd.redirectConfigured;
 const live=(a:any)=>!!a.webhookStatus&&!/not|fail|error|none/i.test(a.webhookStatus);
 return <div className='space-y-6'>
  <section className='bg-white rounded-2xl border border-slate-100 p-6'>
   <div className='flex flex-wrap items-center justify-between gap-5'>
    <div className='max-w-xl'><h3 className='text-lg font-semibold'>Connect your channels</h3><p className='text-sm text-muted mt-1'>Link Facebook, Instagram and WhatsApp once. New leads and messages then arrive in your CRM and Inbox automatically.</p></div>
   </div>
   <div className='mt-5 flex items-center gap-3'><div className='flex gap-1.5 flex-1 max-w-xs'>{d.platforms.map((p:any)=><span key={p.key} className={`h-1.5 flex-1 rounded-full ${isConn(p)?'bg-teal':'bg-slate-200'}`}/>)}</div><span className='text-[13px] text-muted'><b className='text-ink'>{done}</b> of {d.platforms.length} channels connected</span></div>
  </section>

  {!metaReady&&<section className='rounded-2xl border border-amber-200 bg-amber-50 p-5'>
   <div className='flex gap-3'><AlertTriangle size={18} className='text-amber-600 mt-0.5 shrink-0'/><div className='flex-1'>
    <p className='font-semibold text-amber-900 text-sm'>One-time setup needed before you can connect with Meta</p>
    <p className='text-sm text-amber-800 mt-1'>Your developer needs to add the Meta app details to the server. Until then, use <b>Add account</b> on a channel below (access token or demo mode) to try everything out.</p>
    <button className='text-[13px] text-amber-900 underline mt-2 inline-flex items-center gap-1' onClick={()=>setTech(v=>!v)}>{tech?'Hide':'Show'} technical checklist <ChevronDown size={13} className={tech?'rotate-180':''}/></button>
    {tech&&<ul className='mt-3 space-y-1.5 text-[13px]'>{[['Meta App ID',rd.appIdConfigured,'META_APP_ID'],['App secret (verifies Meta messages)',rd.appSecretConfigured,'META_APP_SECRET'],['Redirect URL',rd.redirectConfigured,'META_REDIRECT_URI']].map(([l,v,k])=><li key={String(k)} className='flex items-center gap-2'>{v?<CheckCircle2 size={14} className='text-green-600'/>:<AlertTriangle size={14} className='text-amber-600'/>}<span className='flex-1'>{l}</span><code className='text-[11px] bg-white/70 rounded px-1.5 py-0.5'>{String(k)}</code></li>)}</ul>}
   </div></div></section>}

  <div className='grid md:grid-cols-2 gap-5'>{d.platforms.map((p:any)=>{const c=CH[p.key]||CH.facebook;const Icon=c.icon;const connected=isConn(p);const anyErr=p.accounts.some((a:any)=>a.status==='error');
   return <section key={p.key} className='bg-white rounded-2xl border border-slate-100 p-5 flex flex-col'>
    <div className='flex items-start justify-between gap-3'>
     <div className='flex items-center gap-3'><span className='w-11 h-11 rounded-xl grid place-items-center text-white shrink-0' style={{background:c.color}}><Icon size={21}/></span><div><h3 className='font-semibold leading-tight'>{c.tag}</h3><p className='text-[12.5px] text-muted mt-0.5'>{c.gets}</p></div></div>
     <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium px-2.5 py-1 rounded-full ${connected?'bg-green-50 text-green-700':anyErr?'bg-red-50 text-red-700':'bg-slate-100 text-slate-600'}`}><i className={`w-1.5 h-1.5 rounded-full ${connected?'bg-green-500':anyErr?'bg-red-500':'bg-slate-400'}`}/>{connected?'Connected':anyErr?'Needs attention':'Not connected'}</span></div>

    <div className='flex-1 mt-4'>
     {p.accounts.length===0?<div className='rounded-xl bg-slate-50 px-4 py-5 text-center'><p className='text-sm text-muted mb-3'>Nothing connected yet.</p>
       {canAct('create')&&<button className='btn-primary' onClick={()=>metaReady&&canAct('oauth')?onAction('oauth',null):onCreate({platform:p.label})}><Plus size={14}/> {metaReady?'Connect':'Add account'}</button>}</div>
      :p.accounts.map((a:any)=>{const row=rowOf(a.id);const ok=a.status==='connected';return <div key={a.id} className='rounded-xl border border-slate-100 p-3.5 mb-3 last:mb-0'>
       <div className='flex items-center justify-between gap-2'><div className='min-w-0'><p className='font-medium text-sm truncate'>{a.accountName}</p>
         <p className='text-[12px] text-muted mt-0.5 flex items-center gap-1.5'>{ok?<><Wifi size={12} className={live(a)?'text-green-600':'text-amber-500'}/>{live(a)?'Receiving live':'Waiting for first message'}{a.lastEventAt?` · last ${rel(a.lastEventAt)} ago`:''}</>:'Not receiving'}{a.simulated?' · demo mode':''}</p></div></div>
       {a.lastError&&<p className='text-[12px] text-red-600 mt-2 break-words'>{a.lastError}</p>}
       {row&&<div className='flex flex-wrap items-center gap-2 mt-3'>
        {!ok&&canAct('connect')&&<button className='btn-primary !py-1.5 !text-[13px]' onClick={()=>onAction('connect',row)}><PlugZap size={13}/> Connect</button>}
        {ok&&<button className='btn-outline !py-1.5 !text-[13px]' onClick={()=>onAction('test_event',row)}><FlaskConical size={13}/> {c.test}</button>}
        {ok&&canAct('disconnect')&&<button className='text-[13px] text-red-600 hover:underline ml-auto inline-flex items-center gap-1' onClick={()=>onAction('disconnect',row)}><Unplug size={13}/> Disconnect</button>}</div>}
      </div>;})}
     {p.accounts.length>0&&canAct('create')&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1 mt-3' onClick={()=>onCreate({platform:p.label})}><Plus size={12}/> Add another account</button>}
    </div>

    <details className='mt-4 pt-3 border-t border-slate-100 group'>
     <summary className='text-[13px] text-muted cursor-pointer list-none inline-flex items-center gap-1 hover:text-ink'><ChevronDown size={14} className='group-open:rotate-180 transition'/> Advanced details</summary>
     <div className='mt-3 space-y-3'>
      <div><p className='text-[12px] text-muted mb-1'>Webhook URL — paste into Meta App → Webhooks (must be public HTTPS)</p>
       <div className='flex gap-2 items-center'><code className='text-[12px] bg-slate-50 rounded-lg px-2.5 py-1.5 flex-1 truncate'>{p.webhookUrl}</code><button className='icon-btn' aria-label='Copy URL' onClick={()=>copy(p.webhookUrl)}><Copy size={14}/></button></div></div>
      {p.accounts.filter((a:any)=>a.verifyToken).slice(0,1).map((a:any)=><div key={a.id}><p className='text-[12px] text-muted mb-1'>Verify token</p><div className='flex gap-2 items-center'><code className='text-[12px] bg-slate-50 rounded-lg px-2.5 py-1.5 flex-1 truncate'>{a.verifyToken}</code><button className='icon-btn' aria-label='Copy token' onClick={()=>copy(a.verifyToken)}><Copy size={14}/></button></div></div>)}
      {p.accounts.map((a:any)=>{const row=rowOf(a.id);return row?<div key={a.id} className='flex flex-wrap gap-1.5 items-center'><span className='text-[12px] text-muted mr-1'>{a.accountName}:</span>
       <button className='btn-outline !py-1 !text-xs' onClick={()=>onAction('webhook_status',row)}><Radio size={12}/> Webhook</button><button className='btn-outline !py-1 !text-xs' onClick={()=>onAction('verify_permissions',row)}><ShieldCheck size={12}/> Permissions</button><button className='btn-outline !py-1 !text-xs' onClick={()=>onAction('view_logs',row)}><ScrollText size={12}/> Logs</button></div>:null;})}
      {p.accounts[0]&&<p className='text-[12px] text-muted'>Permissions: {p.accounts[0].permissionStatus||'—'} · Last sync: {p.accounts[0].lastSync?fmtDate(p.accounts[0].lastSync):'—'}</p>}
     </div></details>
   </section>;})}</div>

  <section className='bg-white rounded-2xl border border-slate-100 p-6'>
   <h3 className='font-semibold mb-4'>How it works</h3>
   <ol className='grid sm:grid-cols-3 gap-5'>{[['Connect','Click “Connect with Meta” and sign in with the account that manages your Page and WhatsApp number.'],['Choose','Pick the Facebook Page, Instagram account and WhatsApp number you want to use.'],['Test','Press the test button on a channel. A sample lead or message should appear in your CRM within seconds.']].map(([t,x],i)=><li key={t} className='flex gap-3'><span className='w-7 h-7 rounded-full bg-cream text-teal grid place-items-center text-sm font-semibold shrink-0'>{i+1}</span><div><p className='font-medium text-sm'>{t}</p><p className='text-[13px] text-muted mt-0.5'>{x}</p></div></li>)}</ol></section>
 </div>;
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
