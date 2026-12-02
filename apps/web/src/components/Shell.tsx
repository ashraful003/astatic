'use client';
import Link from 'next/link';import {usePathname,useRouter} from 'next/navigation';import React,{useEffect,useMemo,useState} from 'react';import {useAuth} from './AuthProvider';import {apiBase} from '@/lib/api';import {useOrg} from '@/lib/org';import {useMeta} from '@/lib/meta';import {api} from '@/lib/api';import {useToast,Modal} from './ui';
import {Contact,Target,ChartColumnBig,UsersRound,ShoppingCart,Search,Bell,Menu,X,ChevronDown,ChevronLeft,Circle,LogOut,UserRound,LayoutDashboard,ListChecks,Stethoscope,BarChart3,Boxes,BriefcaseMedical,Building2,CalendarCheck,CalendarDays,ClipboardList,HeartPulse,Package,Receipt,Settings,ShieldCheck,Sparkles,Users,ClipboardPen,PanelLeftClose,PanelLeftOpen} from 'lucide-react';
// the prescription symbol: a bold "Rx"
const RxIcon=({size=17}:{size?:number})=><svg width={size} height={size} viewBox='0 0 24 24' fill='none' aria-hidden='true'><text x='12' y='17' textAnchor='middle' fontSize='15' fontWeight='700' fill='currentColor' fontFamily='ui-serif, Georgia, serif' fontStyle='italic'>Rx</text></svg>;
const Icons:Record<string,React.ComponentType<{size?:number}>>={Rx:RxIcon,Contact,Target,ChartColumnBig,UsersRound,ShoppingCart,LayoutDashboard,ClipboardPen,ListChecks,Stethoscope,BarChart3,Boxes,BriefcaseMedical,Building2,CalendarCheck,CalendarDays,ClipboardList,HeartPulse,Package,Receipt,Settings,ShieldCheck,Sparkles,Users};
function NavIcon({name,size=16}:{name:string;size?:number}){const I=Icons[name]||Circle;return <I size={size}/>;}
function GlobalSearch(){
 const meta=useMeta();const router=useRouter();const [q,setQ]=useState('');const [hits,setHits]=useState<any[]>([]);const [open,setOpen]=useState(false);const [busy,setBusy]=useState(false);const [cur,setCur]=useState(0);
 const words=q.toLowerCase().split(/\s+/).filter(Boolean);
 const pages=useMemo(()=>words.length?meta.modules.flatMap(m=>m.submodules.filter(sb=>meta.can(sb.resource,'view')).map(sb=>({m,sb}))).filter(({m,sb})=>{const h=`${m.label} ${sb.label} ${sb.slug.replace(/-/g,' ')}`.toLowerCase();return words.every(w=>h.includes(w));}).slice(0,5):[],[q,meta.modules]);
 useEffect(()=>{if(q.trim().length<2){setHits([]);setBusy(false);return;}setBusy(true);let live=true;const t=setTimeout(()=>{api<any>(`/system/search?q=${encodeURIComponent(q.trim())}`).then(d=>{if(live){setHits(d.hits||[]);setOpen(true);}}).catch(()=>{if(live)setHits([]);}).finally(()=>live&&setBusy(false));},250);return()=>{live=false;clearTimeout(t);};},[q]);
 const score=(h:any)=>{const t=String(h.title).toLowerCase();return (words.length&&words.every(w=>t.includes(w))?2:0)+(t.startsWith(words[0]||'~')?1:0);};
 const items:{key:string;title:string;sub:string;go:()=>void}[]=[
  ...pages.map(({m,sb})=>({key:`p-${m.key}-${sb.slug}`,title:sb.label,sub:`Page · ${m.label}`,go:()=>router.push(`/module/${m.key}/${sb.slug}`)})),
  ...[...hits].sort((x,y)=>score(y)-score(x)).map(h=>{const mo=meta.moduleOf(h.res);return {key:h.id,title:h.title||'(untitled)',sub:`${h.type}${h.sub?` · ${h.sub}`:''} · ${String(h.status).replace(/_/g,' ')}`,go:()=>{if(mo)router.push(`/module/${mo.mod.key}/${mo.sub.slug}?q=${encodeURIComponent(h.title)}`);}};})];
 useEffect(()=>{setCur(0);},[q,hits.length]);
 const pickIt=(i:number)=>{const it=items[i];if(!it)return;setOpen(false);setQ('');it.go();};
 const show=open&&q.trim().length>=2;
 return <div className='relative hidden md:block'><div className='relative w-64'><Search size={14} className='absolute left-3 top-3 text-muted'/><input aria-label='Search workspace' placeholder='Search anything…' value={q} onChange={e=>{setQ(e.target.value);setOpen(true);}} onFocus={()=>setOpen(true)} onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();setCur(c=>Math.min(items.length-1,c+1));}else if(e.key==='ArrowUp'){e.preventDefault();setCur(c=>Math.max(0,c-1));}else if(e.key==='Enter')pickIt(cur);else if(e.key==='Escape')setOpen(false);}}/></div>
  {show&&<><div className='fixed inset-0 z-30' onClick={()=>setOpen(false)}/><div className='absolute right-0 mt-1 w-[360px] bg-white border border-slate-200 rounded-2xl shadow-xl z-40 max-h-[420px] overflow-y-auto' role='listbox'>
   {items.length===0?<p className='text-sm text-muted px-4 py-5 text-center'>{busy?'Searching…':`Nothing found for “${q.trim()}”. Try fewer or different words.`}</p>
   :items.map((it,i)=><button key={it.key} role='option' aria-selected={i===cur} className={`w-full text-left px-4 py-2.5 border-b border-slate-50 ${i===cur?'bg-cream/60':'hover:bg-cream/40'}`} onMouseEnter={()=>setCur(i)} onClick={()=>pickIt(i)}><p className='text-sm font-medium truncate'>{it.title}</p><p className='text-[11px] text-muted truncate'>{it.sub}</p></button>)}</div></>}</div>;
}
const ago=(v:any)=>{const m=Math.floor((Date.now()-new Date(v).getTime())/6e4);return m<1?'just now':m<60?`${m} min ago`:m<1440?`${Math.floor(m/60)} h ago`:`${Math.floor(m/1440)} d ago`;};
function ConnectionBanner(){
 const [off,setOff]=useState(false);
 useEffect(()=>{const on=()=>setOff(true);window.addEventListener('revere:offline',on);return()=>window.removeEventListener('revere:offline',on);},[]);
 useEffect(()=>{if(!off)return;const base=apiBase();
  const t=setInterval(async()=>{try{const r=await fetch(`${base}/system/health`,{cache:'no-store'});if(r.ok){setOff(false);window.dispatchEvent(new Event('revere:online'));}}catch{}},4000);return()=>clearInterval(t);},[off]);
 if(!off)return null;
 return <div role='status' className='fixed top-3 left-1/2 -translate-x-1/2 z-[2000] bg-amber-500 text-white text-[13px] font-medium rounded-full px-5 py-2 shadow-lg flex items-center gap-2'><span className='w-2 h-2 rounded-full bg-white animate-pulse'/> Cannot reach the server — retrying. Your data is safe.</div>;
}
function UserMenu(){
 const {user,logout}=useAuth();const router=useRouter();const [open,setOpen]=useState(false);const ref=React.useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;const off=(e:MouseEvent)=>{if(ref.current&&!ref.current.contains(e.target as Node))setOpen(false);};const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};
  document.addEventListener('mousedown',off);document.addEventListener('keydown',esc);return()=>{document.removeEventListener('mousedown',off);document.removeEventListener('keydown',esc);};},[open]);
 const go=(fn:()=>void)=>()=>{setOpen(false);fn();};
 return <div ref={ref} className='relative pl-3 border-l border-slate-200'>
  <button type='button' aria-haspopup='menu' aria-expanded={open} aria-label='Account menu' onClick={()=>setOpen(o=>!o)} className={`flex items-center gap-2 rounded-xl pl-1 pr-2 py-1 transition ${open?'bg-slate-100':'hover:bg-slate-50'}`}>
   <span className='w-9 h-9 rounded-full bg-cream text-teal grid place-items-center font-semibold text-sm'>{user?.name?.charAt(0)||''}</span>
   <span className='hidden md:block text-left'><span className='block text-xs font-semibold'>{user?.name}</span><span className='block text-[10px] text-muted capitalize'>{user?.role?.replace(/_/g,' ')}</span></span>
   <ChevronDown size={14} className={`text-muted transition-transform ${open?'rotate-180':''}`}/>
  </button>
  {open&&<div role='menu' className='absolute right-0 mt-2 w-64 bg-white rounded-2xl border border-slate-100 shadow-xl z-50 overflow-hidden'>
   <div className='px-4 py-3 border-b border-slate-100'><p className='text-sm font-semibold truncate'>{user?.name}</p><p className='text-[12px] text-muted truncate'>{user?.email}</p></div>
   <button type='button' role='menuitem' onClick={go(()=>router.push('/profile'))} className='w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-left hover:bg-cream/60'><UserRound size={16} className='text-teal'/> Profile</button>
   <button type='button' role='menuitem' onClick={go(logout)} className='w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-left text-red-600 hover:bg-red-50 border-t border-slate-100'><LogOut size={16}/> Logout</button>
  </div>}
 </div>;
}
export function TwoStep({onClose,forced}:{onClose:()=>void;forced?:boolean}){
 const {user,refresh}=useAuth();const toast=useToast();const [step,setStep]=useState<'idle'|'scan'>('idle');const [sec,setSec]=useState<{secret:string;otpauth:string}|null>(null);const [code,setCode]=useState('');const [pw,setPw]=useState('');const [err,setErr]=useState('');const [busy,setBusy]=useState(false);
 const on=!!user?.mfaEnabled;
 const run=async(fn:()=>Promise<void>)=>{setErr('');setBusy(true);try{await fn();}catch(x:any){setErr(x.message)}finally{setBusy(false)}};
 const start=()=>run(async()=>{setSec(await api('/auth/mfa/setup',{method:'POST'}));setStep('scan');});
 const enable=()=>run(async()=>{await api('/auth/mfa/enable',{method:'POST',body:JSON.stringify({code})});toast.push('ok','Two-step sign-in is on.');await refresh();onClose();});
 const disable=()=>run(async()=>{await api('/auth/mfa/disable',{method:'POST',body:JSON.stringify({code,password:pw})});toast.push('ok','Two-step sign-in is off.');await refresh();onClose();});
 return <Modal title='Two-step sign-in' eyebrow='Account security' onClose={forced?()=>{}:onClose}><div className='p-6 space-y-4'>
  {forced&&!on&&<p className='text-sm bg-cream/70 rounded-lg p-3'>Your role must use two-step sign-in. Set it up once, and you can continue.</p>}
  {!on&&step==='idle'&&<><p className='text-sm text-muted'>After your password, the app asks for a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, Authy…). Even if someone learns your password, they cannot sign in.</p><button className='btn-primary' disabled={busy} onClick={start}>Set up two-step sign-in</button></>}
  {!on&&step==='scan'&&sec&&<><p className='text-sm'>1. In your authenticator app choose <b>Add account → Enter a setup key</b> and type this key:</p><p className='font-mono text-lg tracking-wider bg-slate-50 rounded-lg p-3 select-all break-all'>{sec.secret}</p><p className='text-sm'>2. Type the 6-digit code the app shows now:</p><input className='field text-center tracking-[.4em]' inputMode='numeric' maxLength={7} placeholder='123456' value={code} onChange={e=>setCode(e.target.value)}/><button className='btn-primary' disabled={busy||code.replace(/\s/g,'').length<6} onClick={enable}>Turn on</button></>}
  {on&&<><p className='text-sm text-green-700'>✓ Two-step sign-in is on for your account.</p><p className='text-sm text-muted'>To turn it off, enter your password and a current code.</p><input className='field' type='password' placeholder='Password' autoComplete='current-password' value={pw} onChange={e=>setPw(e.target.value)}/><input className='field text-center tracking-[.4em]' inputMode='numeric' maxLength={7} placeholder='123456' value={code} onChange={e=>setCode(e.target.value)}/><button className='btn-outline' disabled={busy||!pw||code.replace(/\s/g,'').length<6} onClick={disable}>Turn off</button></>}
  {err&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-2'>{err}</p>}
 </div></Modal>;
}
export function ChangePassword({onClose,forced}:{onClose:()=>void;forced?:boolean}){
 const {refresh}=useAuth();const toast=useToast();const [cur,setCur]=useState('');const [nx,setNx]=useState('');const [again,setAgain]=useState('');const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 const rules=[['At least 10 characters',nx.length>=10],['Has letters and numbers',/[A-Za-z]/.test(nx)&&/\d/.test(nx)],['Both new passwords match',!!nx&&nx===again]] as const;
 const save=async(e:React.FormEvent)=>{e.preventDefault();setErr('');setBusy(true);try{await api('/auth/change-password',{method:'POST',body:JSON.stringify({current:cur,next:nx})});toast.push('ok','Password changed. Other devices were signed out.');await refresh();if(forced){window.location.reload();return;} // the page behind was loaded while the password was still temporary, so load it again
  onClose();}catch(x:any){setErr(x.message)}finally{setBusy(false)}};
 return <Modal title={forced?'Choose your own password':'Change your password'} eyebrow='Account' onClose={forced?()=>{}:onClose}><form onSubmit={save} className='p-6 space-y-4'>{forced&&<p className='text-sm bg-cream/70 rounded-lg p-3'>You are using a temporary password. Please choose your own before you continue.</p>}
  <div><label className='label'>Current password</label><input className='field' type='password' autoComplete='current-password' value={cur} onChange={e=>setCur(e.target.value)} required/></div>
  <div><label className='label'>New password</label><input className='field' type='password' autoComplete='new-password' value={nx} onChange={e=>setNx(e.target.value)} required/></div>
  <div><label className='label'>New password again</label><input className='field' type='password' autoComplete='new-password' value={again} onChange={e=>setAgain(e.target.value)} required/></div>
  <ul className='text-[12.5px] space-y-1'>{rules.map(([t,ok])=><li key={t} className={ok?'text-green-700':'text-muted'}>{ok?'✓':'○'} {t}</li>)}</ul>
  {err&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-2'>{err}</p>}
  <div className='flex justify-end gap-2'>{!forced&&<button type='button' className='btn-outline' onClick={onClose}>Cancel</button>}<button className='btn-primary' disabled={busy||!rules.every(r=>r[1])||!cur}>{busy?'Saving…':'Change password'}</button></div></form></Modal>;
}
function Bell2(){
 const meta=useMeta();const NLINK:Record<string,string>=meta.lists.notificationLinks||{};const router=useRouter();const toast=useToast();const [n,setN]=useState(0);const [items,setItems]=useState<any[]>([]);const [open,setOpen]=useState(false);const seen=React.useRef<Set<string>|null>(null);const {user,savePrefs}=useAuth();const sound=user?.preferences?.bellSound!==false;const soundRef=React.useRef(sound);soundRef.current=sound;
 const beep=()=>{try{const A=(window as any).AudioContext||(window as any).webkitAudioContext;const c=new A();const o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=880;g.gain.setValueAtTime(.0001,c.currentTime);g.gain.exponentialRampToValueAtTime(.15,c.currentTime+.02);g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+.4);o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+.45);}catch{}};
 const load=()=>{if(!meta.can('notifications','view'))return;api<any>('/modules/notifications?status=unread&limit=8').then(d=>{setN(d.pagination.total);setItems(d.data);const ids=new Set<string>(d.data.map((x:any)=>x.id));
  if(seen.current&&d.data.some((x:any)=>!seen.current!.has(x.id))){setOpen(true);if(soundRef.current)beep();}
  seen.current=ids;}).catch(()=>{})};
 useEffect(()=>{if(!meta.loaded)return;load();const t=setInterval(load,15000);const f=()=>load();window.addEventListener('focus',f);return()=>{clearInterval(t);window.removeEventListener('focus',f)}},[meta.loaded]);
 const readAll=async()=>{try{await api('/modules/notifications/actions/mark_all_read',{method:'POST',body:'{}'});toast.push('ok','All notifications marked read');load();}catch(e:any){toast.push('err',e.message)}};
 const readOne=async(e:React.MouseEvent,i:any)=>{e.stopPropagation();try{await api(`/modules/notifications/${i.id}/actions/mark_read`,{method:'POST',body:'{}'});}catch{}load();};
 const toggleSound=()=>{const v=!sound;savePrefs({bellSound:v});if(v)beep();};
 const openOne=async(i:any)=>{setOpen(false);const to=i.payload.link||NLINK[i.payload.type];try{await api(`/modules/notifications/${i.id}/actions/mark_read`,{method:'POST',body:'{}'});}catch{}load();if(to)router.push(to);};
 return <div className='relative'><button aria-label={n>0?`${n} unread notifications`:'Notifications'} onClick={()=>{setOpen(o=>!o);load()}} className='relative p-2 rounded-xl hover:bg-slate-50'><Bell size={18} className={n>0?'bell-ring':''}/>
   {n>0&&<span className='absolute -top-0.5 -right-0.5 grid place-items-center'><span className='absolute inline-flex w-4 h-4 rounded-full bg-gold opacity-60 animate-ping'/><span className='relative min-w-[16px] h-4 px-1 bg-gold text-white rounded-full text-[10px] grid place-items-center'>{n>99?'99+':n}</span></span>}</button>
  {open&&<><div className='fixed inset-0 z-30' onClick={()=>setOpen(false)}/><div className='absolute right-0 mt-1 w-[340px] max-w-[92vw] bg-white border border-slate-200 rounded-2xl shadow-xl z-40 overflow-hidden'><div className='flex justify-between items-center px-4 py-3 border-b border-slate-100'><b className='text-sm'>Notifications{n>0&&<span className='ml-2 text-[11px] font-medium bg-gold/15 text-gold rounded-full px-2 py-0.5'>{n} new</span>}</b><span className='flex items-center gap-3'><button className='text-xs text-muted hover:text-teal' aria-pressed={sound} onClick={toggleSound} title='Play a sound when something new arrives'>{sound?'🔔 Sound on':'🔕 Sound off'}</button>{n>0&&<button className='text-xs text-teal hover:underline' onClick={readAll}>Mark all read</button>}</span></div>
   <div className='max-h-[380px] overflow-y-auto'>{items.length===0?<p className='text-sm text-muted p-6 text-center'>You're all caught up.</p>:items.map(i=><button key={i.id} onClick={()=>openOne(i)} className='w-full text-left flex gap-3 px-4 py-3 border-b border-slate-50 hover:bg-cream/50'><span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${i.payload.priority==='high'||i.payload.priority==='critical'?'bg-red-500':'bg-gold'}`}/><span className='min-w-0 flex-1'><span className='block text-sm font-medium truncate'>{i.payload.title}</span><span className='block text-xs text-muted line-clamp-2'>{i.payload.message}</span><span className='block text-[11px] text-muted/80 mt-0.5'>{ago(i.created_at)}</span></span><span role='button' tabIndex={0} aria-label='Mark as read' title='Mark as read' onClick={e=>readOne(e,i)} onKeyDown={e=>{if(e.key==='Enter')readOne(e as any,i);}} className='self-start text-[11px] text-muted hover:text-teal shrink-0'>✓ Read</span></button>)}</div></div></>}</div>;
}
// the desktop sidebar starts as an icon rail; clicking an icon opens it. Kept across page changes, a full reload starts closed again.
let railOpen=false;
export default function Shell({children,title}:{children:React.ReactNode;title:string}){
 const [fly,setFly]=useState<{it:any;left:number;top:number}|null>(null);const flyT=React.useRef<any>(null);
 const showFly=(it:any,el:HTMLElement)=>{clearTimeout(flyT.current);const b=el.getBoundingClientRect();setFly({it,left:b.right+8,top:Math.max(8,Math.min(b.top-6,window.innerHeight-280))});};
 const hideFly=()=>{clearTimeout(flyT.current);flyT.current=setTimeout(()=>setFly(null),180);};const keepFly=()=>clearTimeout(flyT.current);
 const path=usePathname();const {user,loading,savePrefs}=useAuth();const meta=useMeta();const SHORT:Record<string,string>=meta.lists.menuLabels||{};const GROUPS:{name:string;items:string[]}[]=meta.lists.menuGroups||[];const router=useRouter();const [drawer,setDrawer]=useState(false);const [rail,setRailState]=useState(railOpen);const setRail=(v:boolean)=>{railOpen=v;setRailState(v);};
 useEffect(()=>{if(!loading&&!user)router.replace('/login')},[loading,user,router]);useEffect(()=>setDrawer(false),[path]);
 const org=useOrg(!!user);const closed:Record<string,boolean>=user?.preferences?.navClosed||{};
 const toggle=(g:string)=>savePrefs({navClosed:{...closed,[g]:!closed[g]}});
 const groups=GROUPS.map(g=>({name:g.name,items:g.items.map(k=>{if(k==='dashboard')return {key:k,label:user?.role==='call_center_agent'?'My Work':'Dashboard',full:'Dashboard',icon:user?.role==='call_center_agent'?'ListChecks':'LayoutDashboard',href:'/dashboard'};const m=meta.modules.find(x=>x.key===k);if(!m)return null;
   const first=m.submodules[0];if(k!=='reports'&&first&&!meta.can(first.resource,'view'))return null;if(k==='reports'&&!meta.can('invoices','view')&&!meta.can('leads','view')&&!meta.can('campaigns','view'))return null;
   return {key:k,label:SHORT[k]||m.label,full:m.label,icon:k==='prescription'?'Rx':m.icon,href:k==='reports'?'/module/reports':`/module/${k}`};}).filter(Boolean) as any[]})).filter(g=>g.items.length);
 // Calendar sits right under Dashboard (it opens the appointment calendar)
 const CAL='/module/appointments/calendar';
 if(meta.can('appointments','view')){const g=groups.find(x=>x.items.some((it:any)=>it.key==='dashboard'));if(g&&!g.items.some((it:any)=>it.key==='calendar')){const i=g.items.findIndex((it:any)=>it.key==='dashboard');g.items.splice(i+1,0,{key:'calendar',label:'Calendar',full:'Calendar',icon:'CalendarDays',href:CAL});}}
 // Team (members and permissions, with a sub-menu like Pabau) sits under Calendar
 if(meta.can('users','view')){const g=groups.find(x=>x.items.some((it:any)=>it.key==='dashboard'));if(g&&!g.items.some((it:any)=>it.key==='team')){const i=g.items.findIndex((it:any)=>it.key==='calendar');
  const kids=[{label:'Team',href:'/team'},...(meta.can('schedules','view')?[{label:'Schedule',href:'/team?tab=schedule'}]:[]),...(meta.can('attendance','view')?[{label:'Timesheets',href:'/team?tab=timesheets'}]:[]),...(meta.can('invoices','view')?[{label:'Commissions',href:'/module/reports/reports?r=fin-doctor-commission'}]:[]),...(meta.can('schedules','view')?[{label:'Leave Tracker',href:'/team?tab=leave'}]:[])];
  g.items.splice((i<0?g.items.findIndex((it:any)=>it.key==='dashboard'):i)+1,0,{key:'team',label:'Team',full:'Team',icon:'UsersRound',href:'/team',children:kids});}}
 // Analytics (all reports, favourites, folders, custom reports) sits under Team
 if(meta.can('invoices','view')||meta.can('leads','view')||meta.can('campaigns','view')||meta.can('appointments','view')){const g=groups.find(x=>x.items.some((it:any)=>it.key==='dashboard'));if(g&&!g.items.some((it:any)=>it.key==='analytics')){const i=Math.max(g.items.findIndex((it:any)=>it.key==='team'),g.items.findIndex((it:any)=>it.key==='calendar'));g.items.splice((i<0?g.items.findIndex((it:any)=>it.key==='dashboard'):i)+1,0,{key:'analytics',label:'Analytics',full:'Analytics',icon:'ChartColumnBig',href:'/analytics'});}}
 const STOCK='/module/products/stock';
 if(meta.can('products','view')){const g=groups.find(x=>x.items.some((it:any)=>it.key==='dashboard'));if(g&&!g.items.some((it:any)=>it.key==='stock')){const i=['analytics','team','calendar'].map(k=>g.items.findIndex((it:any)=>it.key===k)).find(x=>x>=0)??0;g.items.splice(i+1,0,{key:'stock',label:'Stock',full:'Stock',icon:'ShoppingCart',href:STOCK});}}
 // Leads (Pabau-style list and board) sits under Team
 if(meta.can('leads','view')){const g=groups.find(x=>x.items.some((it:any)=>it.key==='dashboard'));if(g&&!g.items.some((it:any)=>it.key==='leadsview')){const i=['team','calendar'].map(k=>g.items.findIndex((it:any)=>it.key===k)).find(x=>x>=0)??0;g.items.splice(i+1,0,{key:'leadsview',label:'Leads',full:'Leads',icon:'Target',href:'/leads'});}}
 // Clients (client cards open on their appointment timeline) sits under Leads
 if(meta.can('patients','view')){const g=groups.find(x=>x.items.some((it:any)=>it.key==='dashboard'));if(g&&!g.items.some((it:any)=>it.key==='clients')){const i=['leadsview','team','calendar'].map(k=>g.items.findIndex((it:any)=>it.key===k)).find(x=>x>=0)??0;g.items.splice(i+1,0,{key:'clients',label:'Clients',full:'Clients',icon:'Contact',href:'/module/patients/patient-list?card=appointments'});}}
 // Invoices (list → Edit Invoice) sits under End of Day
 const INV='/module/invoices/invoice-list';
 if(meta.can('invoices','view')){const g=groups.find(x=>x.items.some((it:any)=>it.key==='dashboard'));if(g&&!g.items.some((it:any)=>it.key==='invoicelist')){const i=['eod','stock','analytics','team','calendar'].map(k=>g.items.findIndex((it:any)=>it.key===k)).find(x=>x>=0)??0;g.items.splice(i+1,0,{key:'invoicelist',label:'Invoices',full:'Invoices',icon:'Receipt',href:INV});}}
 const isActive=(href0:string)=>{const href=href0.split('?')[0];return href==='/dashboard'?path==='/dashboard':href==='/module/appointments'&&path.startsWith(CAL)?false:href==='/module/products'&&path.startsWith(STOCK)?false:href==='/module/invoices'&&path.startsWith(INV)?false:path===href||path.startsWith(href+'/');};
 const mkNav=(compact:boolean)=><><nav className={`${compact?'px-2':'px-3'} py-4 flex-1 overflow-y-auto nav-scroll`} aria-label='Main'>{groups.map((g,gi)=>{const hasActive=g.items.some((it:any)=>isActive(it.href));const single=g.items.length===1&&String(g.items[0].label).toLowerCase()===g.name.toLowerCase(); // a group with one tab named like itself is just that tab
   const open=compact||single||g.items.some((it:any)=>it.key==='dashboard')||!closed[g.name]||hasActive;
   return <div key={g.name} className={gi?(compact?'mt-2':'mt-4'):''}>
    {compact&&gi>0&&<div className='mx-3 mb-2 border-t border-white/10'/>}
    {!compact&&g.name!=='Overview'&&!single&&!g.items.some((it:any)=>it.key==='dashboard')&&<button onClick={()=>toggle(g.name)} aria-expanded={open} className='w-full flex items-center justify-between px-3 mb-1.5 text-[10.5px] uppercase tracking-[.16em] text-white/40 hover:text-white/70 transition'>{g.name}<ChevronDown size={12} className={`transition-transform ${open?'':'-rotate-90'}`}/></button>}
    {open&&<ul className='space-y-0.5'>{g.items.map((it:any)=>{const on=isActive(it.href);return <li key={it.key} onMouseEnter={it.children?e=>showFly(it,e.currentTarget):undefined} onMouseLeave={it.children?hideFly:undefined} onFocus={it.children?e=>showFly(it,e.currentTarget):undefined} onBlur={it.children?hideFly:undefined}><Link href={it.href} title={it.full} aria-label={it.full} aria-current={on?'page':undefined} onClick={compact?(e:React.MouseEvent)=>{e.preventDefault();setRail(true);}:undefined} className={`group relative flex items-center ${compact?'justify-center px-0':'gap-3 pl-3 pr-2'} py-2 rounded-lg text-[13.5px] transition ${on?'bg-white/12 text-white font-medium':'text-white/65 hover:bg-white/[.07] hover:text-white'}`}>
     {on&&<span className='absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-gold'/>}
     <span className={`shrink-0 ${on?'text-gold':'text-white/50 group-hover:text-white/80'}`}><NavIcon name={it.icon} size={17}/></span>{!compact&&<span className='truncate'>{it.label}</span>}</Link></li>;})}</ul>}
   </div>;})}
  </nav>
</>;
 const nav=mkNav(false);const railNav=mkNav(true);
 const flyEl=fly&&<div role='menu' aria-label={fly.it.full} onMouseEnter={keepFly} onMouseLeave={hideFly} onFocus={keepFly} onBlur={hideFly} className='fixed z-[70] w-56 rounded-xl border border-slate-200 bg-white py-2 shadow-xl' style={{left:fly.left,top:fly.top}}>
  <p className='border-b border-slate-100 px-4 pb-2 text-[11.5px] font-semibold uppercase tracking-[.16em] text-slate-600'>{fly.it.label}</p>
  {fly.it.children.map((c:any)=>{const cur=path+(typeof window!=='undefined'?window.location.search:'');const on=cur===c.href||(c.href==='/team'&&path==='/team'&&!cur.includes('tab='));return <Link key={c.href} role='menuitem' href={c.href} onClick={()=>setFly(null)} aria-current={on?'page':undefined} className={`block px-4 py-2 text-[14px] ${on?'font-semibold text-[#1976D2] bg-[#EEF5FD]':'text-slate-700 hover:bg-slate-50'}`}>{c.label}</Link>;})}</div>;
 const orgWords=String(org.org_name||'').trim().split(/\s+/);const railBrand=<div className='h-[76px] flex items-center justify-center border-b border-white/10 shrink-0'><button type='button' aria-label='Open sidebar' title='Open sidebar' onClick={()=>setRail(true)}>{org.org_logo?<img src={org.org_logo} alt='' className='w-9 h-9 rounded-xl object-cover'/>:<div className='w-9 h-9 rounded-xl bg-gold grid place-items-center font-bold text-teal'>{String(org.org_name||'R').trim().charAt(0)||'R'}</div>}</button></div>;
 const brandFor=(back:boolean)=><div className='h-[76px] px-5 flex items-center gap-3 border-b border-white/10 shrink-0'>{org.org_logo?<img src={org.org_logo} alt='' className='w-9 h-9 rounded-xl object-cover'/>:<div className='w-9 h-9 rounded-xl bg-gold grid place-items-center font-bold text-teal'>{orgWords[0].charAt(0)}</div>}<div className='min-w-0'><div className='tracking-[.22em] font-semibold text-[15px] leading-tight uppercase truncate'>{orgWords[0]}</div><div className='text-[9.5px] text-white/45 tracking-[.18em] mt-0.5 uppercase truncate'>{orgWords.slice(1).join(' ')||org.org_tagline}</div></div>{back&&<button type='button' aria-label='Close sidebar' title='Close sidebar' onClick={()=>setRail(false)} className='ml-auto grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 text-white/80 transition hover:bg-white/20 hover:text-white'><ChevronLeft size={18}/></button>}</div>;
 const brand=brandFor(false);
 return <div className='min-h-screen flex'>{flyEl}
  <aside aria-label='Sidebar' className={`${rail?'w-[252px]':'w-[68px]'} bg-teal text-white flex-shrink-0 hidden xl:flex flex-col no-print sticky top-0 h-screen transition-[width] duration-200 overflow-x-hidden`}>{rail?<>{brandFor(true)}{nav}<button type='button' onClick={()=>setRail(false)} className='m-3 flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] text-white/60 hover:bg-white/[.07] hover:text-white'><PanelLeftClose size={17}/>Collapse sidebar</button></>:<>{railBrand}{railNav}<button type='button' aria-label='Open sidebar' title='Open sidebar' onClick={()=>setRail(true)} className='mx-2 my-3 flex justify-center rounded-lg py-2 text-white/60 hover:bg-white/[.07] hover:text-white'><PanelLeftOpen size={17}/></button></>}</aside>
  {drawer&&<div className='fixed inset-0 z-50 xl:hidden flex'><aside className='w-[264px] bg-teal text-white flex flex-col h-full'>{brand}{nav}</aside><div className='flex-1 bg-black/40' onClick={()=>setDrawer(false)}/></div>}
  <main className='min-w-0 flex-1'><header className='h-[82px] bg-white border-b border-slate-200/70 px-4 md:px-9 flex items-center justify-between sticky top-0 z-20 no-print'>
   <div className='flex items-center gap-3'><button className='xl:hidden p-2 rounded-xl hover:bg-slate-50' aria-label='Open menu' onClick={()=>setDrawer(true)}>{drawer?<X size={20}/>:<Menu size={20}/>}</button><div><p className='text-[11px] text-muted'>{orgWords[0]} / Workspace</p><h1 className='font-semibold text-lg'>{title}</h1></div></div>
   <div className='flex items-center gap-3'><ConnectionBanner/><GlobalSearch/><Bell2/><UserMenu/></div></header>
   <div className='p-4 md:p-9 max-w-[1600px] mx-auto'>{children}</div></main>
  {/* the "choose your own password" step sits at the very top of the page, not inside the sidebar (the page content used to paint over it) */}
  {user?.mustChangePassword?<ChangePassword forced onClose={()=>{}}/>:user?.mfaSetupRequired?<TwoStep forced onClose={()=>{}}/>:null}</div>;
}
