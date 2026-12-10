'use client';
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Search,Send,Copy,PlugZap,Unplug,Radio,ShieldCheck,FlaskConical,Plus,Clock,CheckCircle2,AlertTriangle,Inbox as InboxIcon,Facebook,Instagram,MessageCircle,MessagesSquare,ChevronDown,Wifi,Bell,Star,AtSign,UserRound,Mail,MessageSquare,Phone,ArrowUpDown,RefreshCw,Tag,Check,MoreHorizontal,Archive} from 'lucide-react';
import {useAuth as useAuthInbox} from '../AuthProvider';
import {api} from '@/lib/api';
import {Row,Resource,Action,useMeta} from '@/lib/meta';
import {fmtDate,pretty,tone} from '@/lib/format';
import {useToast} from '../ui';

const COLOR:Record<string,string>={Facebook:'#1877F2','Facebook Lead Ads':'#1877F2',Messenger:'#0084FF',Instagram:'#E1306C','Instagram DM':'#E1306C',WhatsApp:'#25D366','WhatsApp Business':'#25D366',Email:'#66757A',SMS:'#C58A22'};
const colorOf=(c:string)=>COLOR[c]||'#66757A';
const rel=(iso?:string)=>{if(!iso)return '';const d=Date.parse(iso);if(isNaN(d))return '';const m=Math.round((Date.now()-d)/60000);if(m<1)return 'now';if(m<60)return `${m}m`;if(m<1440)return `${Math.floor(m/60)}h`;return `${Math.floor(m/1440)}d`;};
const Chip=({s}:{s:string})=><span className={`status ${tone(s)}`}>{pretty(s)}</span>;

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
       <button className='btn-outline !py-1 !text-xs' onClick={()=>onAction('webhook_status',row)}><Radio size={12}/> Webhook</button><button className='btn-outline !py-1 !text-xs' onClick={()=>onAction('verify_permissions',row)}><ShieldCheck size={12}/> Permissions</button></div>:null;})}
      {p.accounts[0]&&<p className='text-[12px] text-muted'>Permissions: {p.accounts[0].permissionStatus||'—'} · Last sync: {p.accounts[0].lastSync?fmtDate(p.accounts[0].lastSync):'—'}</p>}
     </div></details>
   </section>;})}</div>

  <section className='bg-white rounded-2xl border border-slate-100 p-6'>
   <h3 className='font-semibold mb-4'>How it works</h3>
   <ol className='grid sm:grid-cols-3 gap-5'>{[['Connect','Click “Connect with Meta” and sign in with the account that manages your Page and WhatsApp number.'],['Choose','Pick the Facebook Page, Instagram account and WhatsApp number you want to use.'],['Test','Press the test button on a channel. A sample lead or message should appear in your CRM within seconds.']].map(([t,x],i)=><li key={t} className='flex gap-3'><span className='w-7 h-7 rounded-full bg-cream text-teal grid place-items-center text-sm font-semibold shrink-0'>{i+1}</span><div><p className='font-medium text-sm'>{t}</p><p className='text-[13px] text-muted mt-0.5'>{x}</p></div></li>)}</ol></section>
 </div>;
}

export function InboxView({res,tick,rowActions,onAction,onReply,onDetail,onCreate}:{res:Resource;tick:number;rowActions:(r:Row)=>Action[];onAction:(a:Action,r:Row)=>void;onReply:(r:Row,text:string)=>Promise<boolean>;onDetail:(r:Row)=>void;onCreate?:()=>void}){
 const meta=useMeta();const L_=meta.lists;const SOCIAL:string[]=L_.socialChannels||[];const QUICK:[string,string][]=L_.inboxQuickActions||[];const toast=useToast();
 const {user}=useAuthInbox();
 const [rows,setRows]=useState<Row[]>([]);const [calls,setCalls]=useState<Row[]>([]);const [q,setQ]=useState('');const [showQ,setShowQ]=useState(false);
 const [folder,setFolder]=useState('all');const [label,setLabel]=useState('');const [mate,setMate]=useState('');const [chan,setChan]=useState('');
 const [kind,setKind]=useState<'chats'|'calls'>('chats');const [state,setState]=useState<'open'|'closed'>('open');const [newest,setNewest]=useState(true);
 const [sel,setSel]=useState('');const [text,setText]=useState('');const [sending,setSending]=useState(false);const [loading,setLoading]=useState(true);const [err,setErr]=useState('');const [more,setMore]=useState(false);
 const end=useRef<HTMLDivElement>(null);
 const load=useCallback(async()=>{try{const u=new URLSearchParams({limit:'500',sort:'updated_at',dir:'DESC'});const r=await api<any>(`/modules/${res.key}?${u}`);setRows(r.data);setErr('');}catch(e:any){setErr(e.message)}finally{setLoading(false)}
  if(meta.can('calllogs','view'))api<any>('/modules/calllogs?limit=300&sort=calledAt&dir=DESC').then(r=>setCalls(r.data)).catch(()=>{});},[res.key]);// eslint-disable-line
 useEffect(()=>{const t=setTimeout(load,150);return()=>clearTimeout(t)},[load,tick]);
 useEffect(()=>{const t=setInterval(load,15000);return()=>clearInterval(t)},[load]);
 const isClosed=(r:Row)=>['resolved','closed'].includes(r.status);
 const me=String(user?.name||'').toLowerCase();const meMail=String(user?.email||'').toLowerCase();
 const mine=(r:Row)=>{const a=String(r.payload.assignedTo||'').toLowerCase();return !!a&&(a===me||a===meMail);};
 const unread=(r:Row)=>r.status==='new';
 const FOLD:[string,string,any,(r:Row)=>boolean][]=[['all','All conversations',InboxIcon,()=>true],['unread','Unread',Bell,unread],['starred','Starred',Star,r=>!!r.payload.starred],['mine','Mine',AtSign,mine],['unassigned','Unassigned',UserRound,r=>!r.payload.assignedTo]];
 const fold=FOLD.find(f=>f[0]===folder)!;
 const labels=[...new Set(rows.flatMap(r=>r.payload.tags||[]))].sort();
 const mates=[...new Set(rows.map(r=>String(r.payload.assignedTo||'')).filter(Boolean))].sort();
 const chans=[...new Set(rows.map(r=>String(r.payload.channel||'')).filter(Boolean))].sort();
 const w=q.trim().toLowerCase();
 const base=rows.filter(r=>fold[3](r)&&(!label||(r.payload.tags||[]).includes(label))&&(!mate||r.payload.assignedTo===mate)&&(!chan||r.payload.channel===chan)&&(!w||`${r.payload.customer} ${r.payload.lastMessage} ${r.payload.subject}`.toLowerCase().includes(w)));
 const openN=base.filter(r=>!isClosed(r)).length,closedN=base.length-openN;
 const shown=base.filter(r=>state==='closed'?isClosed(r):!isClosed(r)).sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at))*(newest?1:-1));
 const callList=calls.filter(c=>!w||`${c.payload.lead} ${c.payload.phone} ${c.payload.summary}`.toLowerCase().includes(w));
 useEffect(()=>{if(kind==='chats'&&!shown.some(r=>r.id===sel))setSel(shown[0]?.id||'');},[shown.map(r=>r.id).join(),kind]);// eslint-disable-line
 const cur=rows.find(r=>r.id===sel)||null;
 const msgs=useMemo(()=>cur?[...(cur.payload.messages||[])].reverse():[],[cur]);
 useEffect(()=>{end.current?.scrollIntoView({block:'end'})},[sel,msgs.length]);
 const social=cur&&SOCIAL.includes(cur.payload.channel);
 const exp=cur?.payload.windowExpiresAt?Date.parse(cur.payload.windowExpiresAt):0;const left=exp?Math.round((exp-Date.now())/60000):0;
 const windowClosed=!!social&&!!exp&&left<=0;const closed=!!cur&&isClosed(cur);
 const avail=cur?rowActions(cur):[];const has=(k:string)=>avail.find(a=>a.key===k);
 const canReply=!!cur&&!!has('reply')&&!closed&&!windowClosed;
 const send=async()=>{if(!cur||!text.trim()||sending)return;setSending(true);try{const ok=await onReply(cur,text.trim());if(ok)setText('');await load();}finally{setSending(false)}};
 const star=async()=>{if(!cur)return;try{await api(`/modules/${res.key}/${cur.id}`,{method:'PATCH',body:JSON.stringify({starred:!cur.payload.starred})});await load();}catch(e:any){toast.push('err',e.message);}};
 const run=(k:string)=>{const a=has(k);if(a&&cur)onAction(a,cur);};
 const ini=(s:string)=>String(s||'?').split(/[\s@]+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase();
 const day=(iso:string)=>{const d=new Date(iso);if(isNaN(+d))return '';const h=(Date.now()-+d)/36e5;return h<24?`${Math.max(1,Math.round(h))}h`:d.toLocaleDateString('en-GB',{month:'short',day:'numeric'});};
 const side=(on:boolean)=>`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[14px] ${on?'bg-[#EEF5FD] font-semibold text-slate-900':'text-slate-700 hover:bg-slate-50'}`;
 const pick=(f:string,l='',m='',c='')=>{setFolder(f);setLabel(l);setMate(m);setChan(c);setKind('chats');};
 const Icon=({c}:{c:string})=>{const I=c==='Email'?Mail:c==='SMS'?MessageSquare:c==='WhatsApp'?MessageCircle:c==='Instagram'?Instagram:c==='Facebook'||c==='Messenger'?Facebook:MessagesSquare;return <I size={13}/>;};
 return <div className='overflow-hidden rounded-2xl border border-slate-200 bg-white'>
  <div className='grid min-h-[640px] lg:grid-cols-[230px_320px_1fr]'>
   <aside className='hidden max-h-[calc(80vh/var(--z))] flex-col overflow-y-auto border-r border-slate-200 bg-slate-50/40 px-2 pb-3 lg:flex' aria-label='Inbox folders'>
    <div className='flex items-start justify-between px-3 pb-3 pt-4'><div><h2 className='text-[19px] font-bold text-slate-900'>Inbox</h2><p className='text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500'>{label||mate||chan||fold[1]}</p></div>
     {onCreate&&<button type='button' aria-label='New conversation' title='New conversation' onClick={onCreate} className='grid h-8 w-8 place-items-center rounded-full bg-[#141B34] text-white hover:bg-[#1F2847]'><Plus size={16}/></button>}</div>
    {FOLD.map(([k,l,I,f])=><button key={k} type='button' onClick={()=>pick(k)} className={side(folder===k&&!label&&!mate&&!chan)}><I size={15} className='text-slate-500'/><span className='flex-1 text-left'>{l}</span><span className='text-[13px] text-slate-500'>{rows.filter(f).length}</span></button>)}
    <p className='mt-4 px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500'>Labels</p>
    {labels.length?labels.map(t=><button key={t} type='button' onClick={()=>pick('all',t)} className={side(label===t)}><span className='h-2 w-2 rounded-full' style={{background:colorOf(t)==='#66757A'?'#2BB3A3':colorOf(t)}}/><span className='flex-1 truncate text-left capitalize'>{t}</span><span className='text-[13px] text-slate-500'>{rows.filter(r=>(r.payload.tags||[]).includes(t)).length}</span></button>):<p className='px-3 py-1 text-[12.5px] text-slate-400'>Add a tag to a conversation to make a label.</p>}
    <p className='mt-4 px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500'>Teammates</p>
    {mates.map(m=><button key={m} type='button' onClick={()=>pick('all','',m)} className={side(mate===m)}><span className='grid h-5 w-5 place-items-center rounded-full bg-sky-100 text-[9px] font-bold text-sky-800'>{ini(m)}</span><span className='flex-1 truncate text-left'>{m}</span><span className='text-[13px] text-slate-500'>{rows.filter(r=>r.payload.assignedTo===m).length}</span></button>)}
    <p className='mt-4 px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500'>Channels</p>
    {chans.map(c=><button key={c} type='button' onClick={()=>pick('all','','',c)} className={side(chan===c)}><span className='text-slate-500'><Icon c={c}/></span><span className='flex-1 text-left'>{c}</span><span className='text-[13px] text-slate-500'>{rows.filter(r=>r.payload.channel===c).length}</span></button>)}
    {meta.can('calllogs','view')&&<button type='button' onClick={()=>setKind('calls')} className={side(kind==='calls')}><Phone size={14} className='text-slate-500'/><span className='flex-1 text-left'>Calls</span><span className='text-[13px] text-slate-500'>{calls.length}</span></button>}
   </aside>
   <section className='flex max-h-[calc(80vh/var(--z))] min-w-0 flex-col border-r border-slate-200' aria-label='Conversations'>
    <div className='flex items-center gap-3 px-4 pb-2 pt-4'><button type='button' onClick={()=>setKind('chats')} className={`text-[19px] font-bold ${kind==='chats'?'text-slate-900':'text-slate-400'}`}>Chats</button><span className='rounded-md bg-slate-100 px-1.5 text-[12px] font-semibold text-slate-600'>{base.length}</span>
     {meta.can('calllogs','view')&&<><button type='button' onClick={()=>setKind('calls')} className={`text-[19px] font-bold ${kind==='calls'?'text-slate-900':'text-slate-400'}`}>Calls</button><span className='rounded-md bg-slate-100 px-1.5 text-[12px] font-semibold text-slate-600'>{calls.length}</span></>}
     <span className='ml-auto flex items-center gap-1 text-slate-500'><button type='button' aria-label='Search' onClick={()=>setShowQ(s=>!s)} className='rounded-md p-1.5 hover:bg-slate-100'><Search size={16}/></button><button type='button' aria-label='Reverse order' onClick={()=>setNewest(n=>!n)} className='rounded-md p-1.5 hover:bg-slate-100'><ArrowUpDown size={16}/></button><button type='button' aria-label='Refresh' onClick={()=>{setLoading(true);load();}} className='rounded-md p-1.5 hover:bg-slate-100'><RefreshCw size={16}/></button></span></div>
    {showQ&&<div className='px-4 pb-2'><input autoFocus aria-label='Search conversations' placeholder='Search name or message…' value={q} onChange={e=>setQ(e.target.value)} className='h-9 w-full rounded-lg border border-slate-200 px-3 text-[14px] outline-none focus:border-[#1976D2]'/></div>}
    {kind==='chats'&&<div className='flex items-center gap-2 border-b border-slate-100 px-4 pb-3'>{(['open','closed'] as const).map(s=><button key={s} type='button' onClick={()=>setState(s)} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13.5px] capitalize ${state===s?'bg-[#141B34] font-semibold text-white':'text-slate-600 hover:bg-slate-100'}`}>{s}<span className={`rounded-md px-1.5 text-[11.5px] ${state===s?'bg-white/20':'bg-slate-100'}`}>{s==='open'?openN:closedN}</span></button>)}
     <button type='button' onClick={()=>setNewest(n=>!n)} className='ml-auto inline-flex items-center gap-1 text-[13px] text-slate-600'><ArrowUpDown size={13}/>{newest?'Newest first':'Oldest first'}</button></div>}
    <div className='flex-1 overflow-y-auto'>{loading?<p className='p-4 text-sm text-slate-500'>Loading…</p>:err?<p className='p-4 text-sm text-red-600'>{err}</p>
     :kind==='calls'?(callList.length?callList.map(c=><div key={c.id} className='border-b border-slate-100 px-4 py-3'><div className='flex justify-between gap-2'><b className='truncate text-[14.5px] text-slate-900'>{c.payload.lead}</b><span className='shrink-0 text-[12px] text-slate-500'>{day(c.payload.calledAt||c.created_at)}</span></div><p className='text-[12.5px] text-slate-500'>{c.payload.phone} · {pretty(c.status)}{c.payload.durationMin?` · ${c.payload.durationMin} min`:''}{c.payload.agent?` · ${c.payload.agent}`:''}</p>{c.payload.summary&&<p className='truncate text-[13px] text-slate-600'>{c.payload.summary}</p>}</div>):<p className='p-8 text-center text-sm text-slate-500'>No calls logged.</p>)
     :shown.length===0?<div className='p-8 text-center text-sm text-slate-500'><InboxIcon className='mx-auto mb-2 text-slate-300'/>No {state} conversations here.</div>
     :shown.map(r=><button key={r.id} type='button' onClick={()=>setSel(r.id)} className={`flex w-full gap-3 border-b border-l-[3px] border-b-slate-100 px-3.5 py-3 text-left ${r.id===sel?'border-l-[#1976D2] bg-[#EEF5FD]':'border-l-transparent hover:bg-slate-50'}`}>
      <span className='grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#EEF2D9] text-[13px] font-semibold text-slate-700'>{ini(r.payload.customer)}</span>
      <span className='min-w-0 flex-1'><span className='flex items-center justify-between gap-2'><b className='truncate text-[14.5px] text-slate-900'>{r.payload.customer}</b><span className='shrink-0 text-[12px] text-slate-500'>{day(r.updated_at)}</span></span>
       <span className='mt-0.5 flex gap-1.5 text-[13px] text-slate-600'><span className='mt-0.5 shrink-0 text-slate-400'><Icon c={r.payload.channel}/></span><span className='line-clamp-2'>{r.payload.lastMessage||r.payload.subject||'—'}</span></span></span>
      {unread(r)&&<span className='mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#1976D2]' aria-label='Unread'/>}</button>)}</div>
   </section>
   <section className='flex max-h-[calc(80vh/var(--z))] min-w-0 flex-col' aria-label='Conversation'>
    {!cur||kind==='calls'?<div className='m-auto p-10 text-sm text-slate-500'>{kind==='calls'?'Calls are logged from the Leads screen.':'Select a conversation'}</div>:<>
     <header className='border-b border-slate-200 px-5 py-3'>
      <div className='flex flex-wrap items-start gap-3'><span className='grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#EEF2D9] text-[13px] font-semibold text-slate-700'>{ini(cur.payload.customer)}</span>
       <div className='min-w-0 flex-1'><button type='button' className='truncate text-left text-[17px] font-bold text-slate-900 hover:underline' onClick={()=>onDetail(cur)}>{cur.payload.customer}</button>
        <p className='flex items-center gap-1.5 truncate text-[12.5px] text-slate-500'><Icon c={cur.payload.channel}/>{cur.payload.channel}{cur.payload.account?` · ${cur.payload.account}`:''} · {cur.payload.assignedTo?`assigned to ${cur.payload.assignedTo}`:'unassigned'}</p></div>
       <div className='flex items-center gap-1 text-slate-500'>
        {has('assign')&&<button type='button' title='Assign' aria-label='Assign' onClick={()=>run('assign')} className='rounded-lg p-2 hover:bg-slate-100'><UserRound size={17}/></button>}
        {has('add_tag')&&<button type='button' title='Add label' aria-label='Add label' onClick={()=>run('add_tag')} className='rounded-lg p-2 hover:bg-slate-100'><Tag size={17}/></button>}
        {has('resolve')&&<button type='button' title='Resolve' aria-label='Resolve' onClick={()=>run('resolve')} className='rounded-lg p-2 hover:bg-slate-100'><Check size={17}/></button>}
        {meta.can(res.key,'edit')&&<button type='button' title={cur.payload.starred?'Unstar':'Star'} aria-label='Star' aria-pressed={!!cur.payload.starred} onClick={star} className={`rounded-lg p-2 hover:bg-slate-100 ${cur.payload.starred?'text-amber-500':''}`}><Star size={17} fill={cur.payload.starred?'currentColor':'none'}/></button>}
        <div className='relative'><button type='button' aria-label='More actions' aria-expanded={more} onClick={()=>setMore(m=>!m)} className='rounded-lg p-2 hover:bg-slate-100'><MoreHorizontal size={17}/></button>
         {more&&<div className='absolute right-0 top-10 z-30 w-52 rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl' onMouseLeave={()=>setMore(false)}>{QUICK.filter(([k])=>has(k)&&!['close','reopen'].includes(k)).map(([k,l])=><button key={k} type='button' onClick={()=>{setMore(false);run(k);}} className='block w-full px-4 py-2 text-left text-[14px] text-slate-700 hover:bg-slate-50'>{l}</button>)}</div>}</div>
        {closed?has('reopen')&&<button type='button' onClick={()=>run('reopen')} className='ml-1 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-[14px] font-semibold text-slate-800 hover:bg-slate-50'>Reopen</button>
         :has('close')&&<button type='button' onClick={()=>run('close')} className='ml-1 inline-flex items-center gap-1.5 rounded-lg bg-[#1976D2] px-3.5 py-2 text-[14px] font-semibold text-white hover:bg-[#1565C0]'><Archive size={15}/>Close</button>}</div></div>
      <div className='mt-2 flex flex-wrap gap-2 pl-[52px]'>
       {cur.payload.linkedCustomer?<span className='rounded-md bg-emerald-50 px-2.5 py-1 text-[12.5px] font-semibold text-emerald-700'>Client: {cur.payload.linkedCustomer}</span>:<span className='rounded-md bg-slate-100 px-2.5 py-1 text-[12.5px] text-slate-600'>Not a patient</span>}
       {!cur.payload.linkedCustomer&&has('link_customer')&&<button type='button' onClick={()=>run('link_customer')} className='inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-[12.5px] font-semibold text-[#1976D2]'><UserRound size={13}/>Link patient</button>}
       {!cur.payload.linkedCustomer&&has('convert_customer')&&<button type='button' onClick={()=>run('convert_customer')} className='inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-[12.5px] font-semibold text-[#1976D2]'><Plus size={13}/>Create new</button>}
       {(cur.payload.tags||[]).map((t:string)=><span key={t} className='rounded-md bg-slate-100 px-2 py-1 text-[12px] capitalize text-slate-600'>{t}</span>)}
       {social&&exp>0&&<span className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] ${windowClosed?'bg-red-50 text-red-600':left<180?'bg-amber-50 text-amber-700':'bg-emerald-50 text-emerald-700'}`}><Clock size={11}/>{windowClosed?'Window closed':`${Math.floor(left/60)}h ${left%60}m to reply`}</span>}</div></header>
     <div className='min-h-[260px] flex-1 space-y-3 overflow-y-auto bg-slate-50/40 p-5'>
      {msgs.map((m:any,i:number)=><div key={i} className={`flex items-end gap-2 ${m.dir==='out'?'justify-end':''}`}>{m.dir!=='out'&&<span className='grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#EEF2D9] text-[10px] font-semibold text-slate-700'>{ini(cur.payload.customer)}</span>}
       <div className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-[14px] ${m.dir==='out'?'rounded-br-sm bg-[#1976D2] text-white':'rounded-bl-sm border border-slate-200 bg-white text-slate-800'}`}>
        <p className='whitespace-pre-wrap break-words'>{m.text}</p>
        <p className={`mt-1 text-[11px] ${m.status==='failed'?'text-red-200':m.dir==='out'?'text-white/70':'text-slate-400'}`}>{fmtDate(m.at)}{m.dir==='out'?` · ${m.by||''} · ${m.status||''}`:''}{m.error?` — ${m.error}`:''}</p></div></div>)}
      <div ref={end}/></div>
     {windowClosed&&<div className='mx-5 mt-3 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-800'>The 24-hour {cur.payload.channel} window has closed. {cur.payload.channel==='WhatsApp'?'Send an approved template with “Use Template”.':'You can only reply within 24 hours of the customer\'s last message.'}</div>}
     <div className='p-4'><div className='rounded-2xl border border-slate-200 p-2 focus-within:border-[#1976D2]'>
      <textarea aria-label='Reply' disabled={!canReply} rows={2} className='w-full resize-none bg-transparent px-2 py-1 text-[14px] outline-none disabled:cursor-not-allowed' placeholder={closed?'This conversation is closed. Reopen it to reply.':windowClosed?'Reply window closed':'Write a reply… (Ctrl+Enter to send)'} value={text} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey))send()}}/>
      <div className='flex items-center justify-between gap-2'><div className='flex gap-1'>{has('use_template')&&<button type='button' onClick={()=>run('use_template')} className='rounded-lg px-2.5 py-1.5 text-[13px] text-slate-600 hover:bg-slate-100'>Template</button>}{has('add_note')&&<button type='button' onClick={()=>run('add_note')} className='rounded-lg px-2.5 py-1.5 text-[13px] text-slate-600 hover:bg-slate-100'>Note</button>}{has('schedule')&&<button type='button' onClick={()=>run('schedule')} className='rounded-lg px-2.5 py-1.5 text-[13px] text-slate-600 hover:bg-slate-100'>Schedule</button>}</div>
       <button type='button' className='inline-flex items-center gap-1.5 rounded-xl bg-[#1976D2] px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-50' disabled={!canReply||!text.trim()||sending} onClick={send}><Send size={15}/>{sending?'Sending…':'Send'}</button></div></div></div></>}
   </section></div></div>;
}
