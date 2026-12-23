'use client';
import Link from 'next/link';import {usePathname,useRouter,useSearchParams} from 'next/navigation';import React,{Suspense,useEffect,useMemo,useState} from 'react';import {useAuth} from './AuthProvider';import {apiBase} from '@/lib/api';import {useOrg} from '@/lib/org';import {useMeta} from '@/lib/meta';import {api} from '@/lib/api';import {useToast,Modal} from './ui';import {SyncBadge} from './SyncStatus';import {DEVICE_NAME,deviceOf,isTouch,rectOf,viewport,zoomFor,type UiScale} from '@/lib/zoom';
import {Monitor,Contact,Target,ChartColumnBig,UsersRound,ShoppingCart,Search,Bell,Menu,X,ChevronDown,ChevronLeft,Circle,LogOut,UserRound,LayoutDashboard,ListChecks,Stethoscope,BarChart3,Boxes,BriefcaseMedical,Building2,CalendarCheck,CalendarDays,ClipboardList,HeartPulse,Package,Receipt,Settings,ShieldCheck,Sparkles,Users,ClipboardPen,PanelLeftClose,Megaphone,Wallet,House,Inbox,ChevronRight,CircleHelp,CalendarPlus,UserPlus,Plus,BriefcaseBusiness,FlaskConical,Mail,Pill,CreditCard,Syringe,Share2,Video,PenLine,Globe,FileText,Pencil,Pin,PinOff,Check,LayoutGrid,ReceiptText} from 'lucide-react';
// the prescription symbol: a bold "Rx"
const RxIcon=({size=17}:{size?:number})=><svg width={size} height={size} viewBox='0 0 24 24' fill='none' aria-hidden='true'><text x='12' y='17' textAnchor='middle' fontSize='15' fontWeight='700' fill='currentColor' fontFamily='ui-serif, Georgia, serif' fontStyle='italic'>Rx</text></svg>;
// Setup in the sidebar: lucide's Sun with a smaller centre ring, to match the reference design
const SetupIcon=({size=18}:{size?:number})=><svg xmlns='http://www.w3.org/2000/svg' width={size} height={size} viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth={2} strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'><circle cx='12' cy='12' r='3'/><path d='M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41'/></svg>;
const Icons:Record<string,React.ComponentType<{size?:number}>>={Rx:RxIcon,Megaphone,Wallet,Contact,Target,ChartColumnBig,UsersRound,ShoppingCart,LayoutDashboard,ClipboardPen,ListChecks,Stethoscope,BarChart3,Boxes,BriefcaseMedical,Building2,CalendarCheck,CalendarDays,ClipboardList,HeartPulse,Package,Receipt,Settings,ShieldCheck,Sparkles,Users};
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
 const inRef=React.useRef<HTMLInputElement>(null);
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();inRef.current?.focus();setOpen(true);}};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[]);
 return <div className='relative hidden w-full max-w-[560px] md:block'><div className='group relative w-full'><Search size={17} strokeWidth={2} aria-hidden className='pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-[#1976D2]'/><kbd className='pointer-events-none absolute right-3 top-1/2 z-10 hidden -translate-y-1/2 items-center rounded-md border border-slate-200 bg-white px-1.5 py-1 font-sans text-[11px] font-semibold leading-none text-slate-600 shadow-[0_1px_0_#e2e8f0] lg:inline-flex'>Ctrl K</kbd><input ref={inRef} aria-label='Search workspace' placeholder='Ask Revere anything…' className='h-11 w-full rounded-xl border border-slate-200 bg-[#F8F9FB] pl-11 pr-4 text-[14.5px] text-slate-800 outline-none transition placeholder:text-center placeholder:text-slate-500 hover:border-slate-300 hover:bg-white focus:border-[#1976D2]/50 focus:bg-white focus:shadow-[0_0_0_3px_rgba(25,118,210,.12)] lg:pr-[4.5rem]' value={q} onChange={e=>{setQ(e.target.value);setOpen(true);}} onFocus={()=>setOpen(true)} onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();setCur(c=>Math.min(items.length-1,c+1));}else if(e.key==='ArrowUp'){e.preventDefault();setCur(c=>Math.max(0,c-1));}else if(e.key==='Enter')pickIt(cur);else if(e.key==='Escape')setOpen(false);}}/></div>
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
 return <div role='status' className='fixed top-3 left-1/2 -translate-x-1/2 z-[2000] w-max max-w-[calc(100vw/var(--z)-24px)] bg-amber-500 text-white text-[13px] font-medium rounded-2xl sm:rounded-full px-5 py-2 shadow-lg flex items-center gap-2'><span className='w-2 h-2 shrink-0 rounded-full bg-white animate-pulse'/> Cannot reach the server — retrying. Your data is safe.</div>;
}
function UserMenu(){
 const {user,logout,savePrefs}=useAuth();const router=useRouter();const [open,setOpen]=useState(false);const ref=React.useRef<HTMLDivElement>(null);
 // display size (lib/zoom.ts): Auto picks the standard size for this kind of screen, 100% never scales
 const scale:UiScale=user?.preferences?.uiScale==='100'?'100':'auto';
 const touch=open&&isTouch();const dev=open?deviceOf(window.innerWidth,touch,window.innerHeight):'desktop';const fit=open?Math.round(zoomFor(window.innerWidth,'auto',touch)*100):100;
 const sizeHint=scale==='100'?'Always full size, on every screen.':`${DEVICE_NAME[dev]}: ${fit<100?`fitted to this screen at ${fit}%`:dev==='tablet'?'standard touch size':dev==='phone'?'standard mobile size':'full size'}.`;
 useEffect(()=>{if(!open)return;const off=(e:MouseEvent)=>{if(ref.current&&!ref.current.contains(e.target as Node))setOpen(false);};const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};
  document.addEventListener('mousedown',off);document.addEventListener('keydown',esc);return()=>{document.removeEventListener('mousedown',off);document.removeEventListener('keydown',esc);};},[open]);
 const go=(fn:()=>void)=>()=>{setOpen(false);fn();};
 const role=String(user?.role||'').replace(/_/g,' ');
 const ini=String(user?.name||'').split(/\s+/).filter(Boolean).slice(0,2).map(w=>w.charAt(0)).join('').toUpperCase();
 // the avatar alone, as in the reference top bar: name and role show on hover and at the top of the menu
 return <div ref={ref} className='relative'>
  <button type='button' aria-haspopup='menu' aria-expanded={open} aria-label='Account menu' title={user?`${user.name} · ${role}`:undefined} onClick={()=>setOpen(o=>!o)} className={`flex items-center gap-1.5 rounded-full py-1 pl-1 pr-1.5 transition ${open?'bg-slate-100':'hover:bg-slate-100'}`}>
   <span className='relative'><span className='grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-[#1976D2] to-[#5B3FD6] text-[14px] font-semibold text-white'>{ini}</span><span aria-hidden className='absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500'/></span>
   <ChevronDown size={16} className={`hidden text-slate-500 transition-transform sm:block ${open?'rotate-180':''}`}/>
  </button>
  {open&&<div role='menu' className='absolute right-0 mt-2 w-64 bg-white rounded-2xl border border-slate-100 shadow-xl z-50 overflow-hidden'>
   <div className='px-4 py-3 border-b border-slate-100'><p className='text-sm font-semibold truncate'>{user?.name}</p><p className='text-[12px] text-muted truncate'>{user?.email}</p><p className='mt-1 text-[11px] font-semibold uppercase tracking-wide text-[#1976D2]'>{role}</p></div>
   <button type='button' role='menuitem' onClick={go(()=>router.push('/profile'))} className='w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-left hover:bg-cream/60'><UserRound size={16} className='text-teal'/> Profile</button>
   <div className='border-t border-slate-100 px-4 py-3'>
    <p id='display-size' className='flex items-center gap-2 text-[12.5px] font-semibold text-slate-600'><Monitor size={15} className='text-teal'/> Display size</p>
    <div role='radiogroup' aria-labelledby='display-size' className='mt-2 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1'>
     {([['auto','Auto'],['100','100%']] as const).map(([v,l])=><button key={v} type='button' role='radio' aria-checked={scale===v} onClick={()=>{if(scale!==v)savePrefs({uiScale:v});}} className={`rounded-md py-1.5 text-[13px] font-semibold transition ${scale===v?'bg-white text-[#1976D2] shadow-sm':'text-slate-600 hover:text-slate-900'}`}>{l}</button>)}</div>
    <p className='mt-1.5 text-[11.5px] leading-snug text-slate-500'>{sizeHint}</p></div>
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
 // Escape closes the panel, like the other menus in the header
 useEffect(()=>{if(!open)return;const k=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[open]);
 const readAll=async()=>{try{await api('/modules/notifications/actions/mark_all_read',{method:'POST',body:'{}'});toast.push('ok','All notifications marked read');load();}catch(e:any){toast.push('err',e.message)}};
 const readOne=async(e:React.MouseEvent,i:any)=>{e.stopPropagation();try{await api(`/modules/notifications/${i.id}/actions/mark_read`,{method:'POST',body:'{}'});}catch{}load();};
 const toggleSound=()=>{const v=!sound;savePrefs({bellSound:v});if(v)beep();};
 const openOne=async(i:any)=>{setOpen(false);const to=i.payload.link||NLINK[i.payload.type];try{await api(`/modules/notifications/${i.id}/actions/mark_read`,{method:'POST',body:'{}'});}catch{}load();if(to)router.push(to);};
 return <div className='relative'><button aria-label={n>0?`${n} unread notifications`:'Notifications'} title='Notifications' onClick={()=>{setOpen(o=>!o);load()}} className='relative grid h-10 w-10 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800'><Bell size={21} strokeWidth={1.7} className={n>0?'bell-ring':''}/>
   {n>0&&<span className='absolute -top-0.5 -right-0.5 grid place-items-center'><span className='absolute inline-flex w-4 h-4 rounded-full bg-gold opacity-60 animate-ping'/><span className='relative min-w-[16px] h-4 px-1 bg-gold text-white rounded-full text-[10px] grid place-items-center'>{n>99?'99+':n}</span></span>}</button>
  {open&&<><div className='fixed inset-0 z-30' onClick={()=>setOpen(false)}/><div className='fixed inset-x-3 top-[calc(var(--shell-top,56px)+6px)] bg-white border border-slate-200 rounded-2xl shadow-xl z-40 overflow-hidden sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-1 sm:w-[340px] sm:max-w-[calc(92vw/var(--z))]'><div className='flex justify-between items-center px-4 py-3 border-b border-slate-100'><b className='text-sm'>Notifications{n>0&&<span className='ml-2 text-[11px] font-medium bg-gold/15 text-gold rounded-full px-2 py-0.5'>{n} new</span>}</b><span className='flex items-center gap-3'><button className='text-xs text-muted hover:text-teal' aria-pressed={sound} onClick={toggleSound} title='Play a sound when something new arrives'>{sound?'🔔 Sound on':'🔕 Sound off'}</button>{n>0&&<button className='text-xs text-teal hover:underline' onClick={readAll}>Mark all read</button>}</span></div>
   <div className='max-h-[380px] overflow-y-auto'>{items.length===0?<p className='text-sm text-muted p-6 text-center'>You're all caught up.</p>:items.map(i=><button key={i.id} onClick={()=>openOne(i)} className='w-full text-left flex gap-3 px-4 py-3 border-b border-slate-50 hover:bg-cream/50'><span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${i.payload.priority==='high'||i.payload.priority==='critical'?'bg-red-500':'bg-gold'}`}/><span className='min-w-0 flex-1'><span className='block text-sm font-medium truncate'>{i.payload.title}</span><span className='block text-xs text-muted line-clamp-2'>{i.payload.message}</span><span className='block text-[11px] text-muted/80 mt-0.5'>{ago(i.created_at)}</span></span><span role='button' tabIndex={0} aria-label='Mark as read' title='Mark as read' onClick={e=>readOne(e,i)} onKeyDown={e=>{if(e.key==='Enter')readOne(e as any,i);}} className='self-start text-[11px] text-muted hover:text-teal shrink-0'>✓ Read</span></button>)}</div></div></>}</div>;
}
// Left sidebar and top bar, laid out like the reference video: Home, Calendar, Team, Leads, Clients, Analytics, Stock, Marketing, Money, Activities, Inbox, then More, Setup and Help at the bottom.
// The sidebar starts as an icon rail; clicking an icon opens it. Kept across page changes, a full reload starts closed again.
let railOpen=false;
type NavChild={label:string;href:string};
type NavItem={key:string;label:string;icon:React.ComponentType<{size?:number}>;href:string;children?:NavChild[];starts:string[];badge?:number};
const ACTIVE='#1E88E5';
const count=(n:number)=>n>99?'99+':String(n);
const CAL='/module/appointments/calendar';const APPT='/module/appointments/appointment-list';
const BLUE='#1976D2';

function childOn(c:NavChild,path:string,sp:URLSearchParams){
 const [p,q]=c.href.split('?');if(path!==p)return false;
 if(!q)return !sp.get('tab');
 const want=new URLSearchParams(q);let ok=true;want.forEach((v,k)=>{if(sp.get(k)!==v)ok=false;});return ok;
}

function NavTree({items,compact,onOpen,showFly,hideFly,keepFly}:{items:NavItem[];compact:boolean;onOpen:()=>void;showFly:(it:NavItem,el:HTMLElement)=>void;hideFly:()=>void;keepFly:()=>void}){
 const path=usePathname();const sp=useSearchParams();
 const isOn=(it:NavItem)=>it.key==='calendar'&&path.startsWith(APPT)?false:it.starts.some(s=>s==='/dashboard'?path==='/dashboard':path===s||path.startsWith(s+'/')||(s.endsWith('/')&&path.startsWith(s)));
 // the icon rail marks the open page with a filled blue tile; the open sidebar keeps the light highlight
 return <ul className={compact?'space-y-1':'space-y-0.5'}>{items.map(it=>{const on=isOn(it);const I=it.icon;const lit=on&&compact;
  const label=it.badge?`${it.label}, ${it.badge} new`:it.label;
  return <li key={it.key} onMouseEnter={compact&&it.children?e=>showFly(it,e.currentTarget):undefined} onMouseLeave={compact&&it.children?hideFly:undefined}>
   <Link href={it.href} title={label} aria-label={label} aria-current={on?'page':undefined} onClick={compact?(e:React.MouseEvent)=>{e.preventDefault();onOpen();}:undefined}
    style={lit?{backgroundColor:ACTIVE}:undefined}
    className={`group relative flex items-center ${compact?'mx-auto h-9 w-9 justify-center':'gap-3 px-3 py-2'} rounded-lg text-[14px] transition ${lit?'text-white shadow-[0_2px_8px_rgba(30,136,229,.35)]':on?'bg-[#E8F1FC] font-semibold text-[#1976D2]':'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
    <span className={`shrink-0 ${lit?'text-white':on?'text-[#1976D2]':'text-slate-500 group-hover:text-slate-800'}`}><I size={18}/></span>{!compact&&<span className='truncate'>{it.label}</span>}
    {!!it.badge&&(compact?<span aria-hidden className='absolute -right-2 -top-1.5 min-w-[18px] rounded-full bg-[#EF4444] px-1 text-center text-[10px] font-bold leading-[18px] text-white ring-2 ring-white'>{count(it.badge)}</span>
     :<span aria-hidden className='ml-auto min-w-[20px] rounded-full bg-[#EF4444] px-1.5 text-center text-[11px] font-bold leading-[18px] text-white'>{count(it.badge)}</span>)}
    {!compact&&it.children&&<ChevronRight size={14} className={`ml-auto text-slate-400 transition-transform ${on?'rotate-90':''}`}/>}</Link>
   {!compact&&it.children&&on&&<ul className='ml-[21px] mt-0.5 space-y-0.5 border-l border-slate-200 pb-1 pl-3'>{it.children.map(c=>{const co=childOn(c,path,sp);return <li key={c.href}><Link href={c.href} aria-current={co?'page':undefined} className={`block rounded-md px-2 py-1.5 text-[13.5px] transition ${co?'font-semibold text-[#1976D2]':'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>{c.label}</Link></li>;})}</ul>}
  </li>;})}</ul>;
}

function CreateMenu(){
 const meta=useMeta();const [open,setOpen]=useState(false);const ref=React.useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;const off=(e:MouseEvent)=>{if(ref.current&&!ref.current.contains(e.target as Node))setOpen(false);};const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};document.addEventListener('mousedown',off);document.addEventListener('keydown',esc);return()=>{document.removeEventListener('mousedown',off);document.removeEventListener('keydown',esc);};},[open]);
 const rows:[string,string,React.ComponentType<{size?:number}>,boolean][]=[
  ['Appointment','/module/appointments/appointment-list?new=1',CalendarPlus,meta.can('appointments','create')],
  ['Lead','/leads?new=1',UserPlus,meta.can('leads','create')],
  ['Sale','/module/invoices/invoice-list?new=1',Receipt,meta.can('invoices','create')],
  ['Activity','/activities?create=1',ListChecks,meta.can('tasks','create')]];
 const shown=rows.filter(r=>r[3]);if(!shown.length)return null;
 return <div ref={ref} className='relative'>
  <button type='button' aria-haspopup='menu' aria-expanded={open} aria-label='Create' onClick={()=>setOpen(o=>!o)} className={`inline-flex h-11 items-center gap-2 rounded-xl border px-3 text-[15px] sm:px-4 font-semibold text-[#1976D2] transition ${open?'border-[#1976D2]/40 bg-[#F3F8FE]':'border-slate-200 bg-white hover:border-[#1976D2]/40 hover:bg-[#F3F8FE]'}`}><span className='grid h-[22px] w-[22px] place-items-center rounded-full bg-[#1976D2] text-white'><Plus size={14} strokeWidth={3}/></span><span className='hidden sm:inline'>Create</span></button>
  {open&&<div role='menu' className='absolute right-0 z-50 mt-2 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl'>{shown.map(([label,href,I])=><Link key={label} role='menuitem' href={href} onClick={()=>setOpen(false)} className='flex items-center gap-2.5 px-4 py-2 text-[14px] text-slate-700 hover:bg-slate-50'><span className='text-slate-500'><I size={16}/></span>{label}</Link>)}</div>}
 </div>;
}

type MoreItem={label:string;sub:string;href:string;icon:React.ComponentType<{size?:number}>;isNew?:boolean};
// the More menu: a panel beside the sidebar; Customize pins items into the sidebar itself (saved on the user's account)
function MorePanel({onClose,items,pins,onPins}:{onClose:()=>void;items:MoreItem[];pins:string[];onPins:(p:string[])=>void}){
 const [edit,setEdit]=useState(false);
 React.useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};document.addEventListener('keydown',k);return()=>document.removeEventListener('keydown',k);},[onClose]);
 return <><div className='fixed inset-0 z-[60]' onClick={onClose}/><div role='dialog' aria-label='More' className='fixed bottom-0 left-0 top-0 z-[61] flex w-[264px] flex-col border-r border-slate-200 bg-white shadow-2xl xl:left-[var(--rail-w,64px)]'>
  <p className='px-5 pb-2 pt-5 text-[15px] font-semibold text-slate-900'>More</p>
  {edit&&<p className='mx-4 mb-2 rounded-lg bg-[#E8F1FC] px-3 py-2 text-[12.5px] text-[#1F4E86]'>Pin the items you use most. Pinned items show in the sidebar under Inbox.</p>}
  <ul className='min-h-0 flex-1 overflow-y-auto px-2 pb-2'>{items.map(m=>{const I=m.icon;const pinned=pins.includes(m.href);
   const body=<><span className='mt-0.5 text-slate-600'><I size={17}/></span><span className='min-w-0 flex-1'><span className='block text-[14px] font-semibold text-slate-900'>{m.label}</span><span className='block text-[12px] leading-4 text-slate-500'>{m.sub}</span></span>{m.isNew&&!edit&&<span className='mt-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-500'>NEW</span>}</>;
   return <li key={m.href}>{edit?<button type='button' onClick={()=>onPins(pinned?pins.filter(p=>p!==m.href):[...pins,m.href])} aria-pressed={pinned} className='flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left hover:bg-slate-50'>{body}<span className={`mt-1 grid h-6 w-6 place-items-center rounded-md ${pinned?'bg-[#1976D2] text-white':'border border-slate-300 text-slate-400'}`}>{pinned?<Pin size={13}/>:<PinOff size={13}/>}</span></button>
    :<Link href={m.href} onClick={onClose} className='flex items-start gap-3 rounded-lg px-3 py-2 hover:bg-slate-50'>{body}</Link>}</li>;})}</ul>
  <div className='border-t border-slate-200 px-2 py-2'><button type='button' onClick={()=>setEdit(e=>!e)} className='flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left hover:bg-slate-50'><span className='mt-0.5 text-slate-600'>{edit?<Check size={17}/>:<Pencil size={17}/>}</span><span><span className='block text-[14px] font-semibold text-slate-900'>{edit?'Done':'Customize'}</span><span className='block text-[12.5px] text-slate-500'>{edit?'Close pinning':'Choose what lives in your sidebar'}</span></span></button></div>
 </div></>;
}

// demo mode: the server offers one-click demo sign-ins only outside production, and only then does the sample-data notice show
let demoOn:boolean|null=null;
function useDemoMode(){
 const [on,setOn]=useState(!!demoOn);
 useEffect(()=>{if(demoOn!==null)return;let live=true;
  api<{demoLogins?:Record<string,unknown>}>('/auth/login-screen').then(r=>{demoOn=!!r.demoLogins&&Object.keys(r.demoLogins).length>0;if(live)setOn(demoOn);}).catch(()=>{});
  return()=>{live=false;};},[]);
 return on;
}
// conversations nobody has answered yet: the red count on Inbox, read again when the window gets focus
let inboxNew=0;
function useInboxCount(enabled:boolean){
 const [n,setN]=useState(inboxNew);
 useEffect(()=>{if(!enabled)return;let live=true;
  const load=()=>{api<any>('/modules/conversations?status=new&limit=1').then(d=>{inboxNew=Number(d?.pagination?.total)||0;if(live)setN(inboxNew);}).catch(()=>{});};
  load();window.addEventListener('focus',load);return()=>{live=false;window.removeEventListener('focus',load);};},[enabled]);
 return enabled?n:0;
}
const HEADER_H=64;

// Pages outside /module that are no use without these permissions. Opened anyway (an old link, a typed address), they
// show the "Access denied" panel the module pages show, instead of empty figures and a permission error.
type Can=(resource:string,action:string)=>boolean;
// marketing tabs: [label, slug, the resource a role must see]
const MARKETING_PAGES:[string,string,string][]=[['Ads','ads','campaigns'],['Campaigns','campaigns','campaigns'],['Reviews','reviews','feedback'],['Gift Cards','gift-cards','giftcards'],['Loyalty','loyalty','loyaltyevents'],['Promotions','promotions','promotions'],['Referral','referral','referrals'],['Social','social','socialaccounts'],['Capture Forms','capture-forms','captureforms'],['Workflows','workflows','automations']];
const PAGE_NEEDS:{path:string;label:string;ok:(can:Can)=>boolean}[]=[
 {path:'/money',label:'Money',ok:c=>c('invoices','view')},
 {path:'/leads',label:'Leads',ok:c=>c('leads','view')},
 {path:'/activities',label:'Activities',ok:c=>c('tasks','view')},
 {path:'/team/commissions',label:'Commissions',ok:c=>c('commissionsheets','view')&&c('invoices','view')},
 {path:'/team',label:'Team',ok:c=>c('users','view')},
 {path:'/eod',label:'the End of Day report',ok:c=>c('invoices','view')&&c('payments','view')},
 {path:'/stock/production',label:'Production',ok:c=>c('productionruns','view')},
 {path:'/analytics/medical-data',label:'the Medical Data Report',ok:c=>c('encounters','view')},
 {path:'/analytics/team-report',label:'the Team Report',ok:c=>['appointments','invoices','leads','tasks'].some(r=>c(r,'view'))},
 {path:'/packages/new',label:'the package editor',ok:c=>c('packages','create')||c('packages','edit')},
 {path:'/services/new',label:'the service editor',ok:c=>c('services','create')||c('services','edit')},
 {path:'/services/view',label:'Services',ok:c=>c('services','view')},
 {path:'/claims/view',label:'Claims',ok:c=>c('claims','view')},
 ...MARKETING_PAGES.map(([label,slug,res])=>({path:'/marketing/'+slug,label,ok:(c:Can)=>c(res,'view')})),
];
const pageNeeds=(path:string)=>PAGE_NEEDS.find(g=>path===g.path||path.startsWith(g.path+'/'));

export default function Shell({children,title}:{children:React.ReactNode;title:string}){
 // page content renders after mount: it is built from data the browser loads, so the server copy never matched it (hydration errors)
 const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 const [fly,setFly]=useState<{it:NavItem;left:number;top:number}|null>(null);const flyT=React.useRef<any>(null);
 const showFly=(it:NavItem,el:HTMLElement)=>{clearTimeout(flyT.current);const b=rectOf(el);setFly({it,left:b.right+8,top:Math.max(8,Math.min(b.top-6,viewport().height-320))});};
 const hideFly=()=>{clearTimeout(flyT.current);flyT.current=setTimeout(()=>setFly(null),180);};const keepFly=()=>clearTimeout(flyT.current);
 const path=usePathname();const {user,loading,savePrefs}=useAuth();const meta=useMeta();const router=useRouter();const [drawer,setDrawer]=useState(false);const [rail,setRailState]=useState(railOpen);const setRail=(v:boolean)=>{railOpen=v;setRailState(v);};const [more,setMore]=useState(false);
 useEffect(()=>{if(!loading&&!user)router.replace('/login')},[loading,user,router]);useEffect(()=>{setDrawer(false);setMore(false);},[path]);
 // the menu drawer (phones and tablets) closes with Escape too
 useEffect(()=>{if(!drawer)return;const k=(e:KeyboardEvent)=>{if(e.key==='Escape')setDrawer(false);};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[drawer]);
 const org=useOrg(!!user);const can=meta.can;
 // a page that needs permissions waits for them, so it never starts loading data the role cannot see
 const need=pageNeeds(path||'');const denied=!!need&&meta.loaded&&!!user&&!need.ok(can);
 const guarded=meta.loaded?children:<div className='panel text-muted'>{meta.error||'Loading…'}</div>;
 const demo=useDemoMode();const showDemo=demo&&!!user&&user.preferences?.demoBanner!==false;const bannerH=showDemo?40:0;
 const inboxN=useInboxCount(meta.loaded&&can('conversations','view'));
 const orgName=String(org.org_name||'Revere Clinic').trim();
 useEffect(()=>{if(title)document.title=`${title} | ${orgName}`;},[title,orgName]);

 const items:NavItem[]=[];
 items.push({key:'home',label:'Home',icon:House,href:'/dashboard',starts:['/dashboard']});
 if(can('appointments','view'))items.push({key:'calendar',label:'Calendar',icon:CalendarDays,href:CAL,starts:['/module/appointments']});
 if(can('appointments','view'))items.push({key:'appointments',label:'Appointments',icon:CalendarCheck,href:APPT,starts:[APPT]});
 if(can('users','view'))items.push({key:'team',label:'Team',icon:UsersRound,href:'/team',starts:['/team','/users'],children:[{label:'Team',href:'/team'},...(can('schedules','view')?[{label:'Schedule',href:'/team?tab=schedule'}]:[]),...(can('attendance','view')?[{label:'Timesheets',href:'/team?tab=timesheets'}]:[]),...(can('commissionsheets','view')||can('invoices','view')?[{label:'Commissions',href:'/team/commissions'}]:[]),...(can('schedules','view')?[{label:'Leave Tracker',href:'/team?tab=leave'}]:[])]});
 if(can('leads','view'))items.push({key:'leads',label:'Leads',icon:Target,href:'/leads',starts:['/leads','/module/leads']});
 if(can('patients','view'))items.push({key:'clients',label:'Clients',icon:Contact,href:'/module/patients/patient-list?card=appointments',starts:['/module/patients','/module/encounters','/module/packages']});
 if(can('invoices','view')||can('leads','view')||can('appointments','view')||can('campaigns','view'))items.push({key:'analytics',label:'Analytics',icon:ChartColumnBig,href:'/analytics',starts:['/analytics','/eod','/data-hub','/module/reports'],children:[{label:'Reports',href:'/analytics'},{label:'Team Report',href:'/analytics/team-report'},...(can('invoices','view')?[{label:'End of Day',href:'/eod/report'}]:[]),...(can('customers','view')||can('leads','view')?[{label:'Data Hub',href:'/data-hub'}]:[]),...(can('encounters','view')?[{label:'Medical Data Report',href:'/analytics/medical-data'}]:[])]});
 if(can('products','view'))items.push({key:'stock',label:'Stock',icon:ShoppingCart,href:'/module/products/stock',starts:['/module/products','/module/suppliers/purchase-orders','/stock']});
 const MKT=MARKETING_PAGES;
 const mk=MKT.filter(([,,r])=>can(r,'view'));
 if(mk.length)items.push({key:'marketing',label:'Marketing',icon:Megaphone,href:'/marketing/'+mk[0][1],starts:['/marketing'],children:mk.map(([label,slug])=>({label,href:'/marketing/'+slug}))});
 if(can('invoices','view'))items.push({key:'money',label:'Money',icon:Wallet,href:'/money',starts:['/money','/module/invoices']});
 if(can('tasks','view'))items.push({key:'activities',label:'Activities',icon:ListChecks,href:'/activities',starts:['/activities']});
 if(can('conversations','view'))items.push({key:'inbox',label:'Inbox',icon:Inbox,href:'/inbox',starts:['/inbox'],badge:inboxN});

 const moreItems:MoreItem[]=[
  ...(can('cases','view')?[{label:'Cases',sub:'Track client cases end to end',href:'/module/more/cases',icon:BriefcaseBusiness}]:[]),
  ...(can('labs','view')?[{label:'Labs',sub:'Lab orders and incoming results',href:'/module/more/labs',icon:FlaskConical}]:[]),
  ...(can('letters','view')?[{label:'Letters',sub:'Write and send client letters',href:'/module/more/letters',icon:Mail}]:[]),
  ...(can('encounters','view')?[{label:'Prescriptions',sub:'Create and manage prescriptions',href:'/module/prescription/write',icon:Pill}]:[]),
  ...(can('memberships','view')?[{label:'Memberships',sub:'Plans, payments and members',href:'/module/packages/memberships',icon:CreditCard}]:[]),
  ...(can('vaccines','view')?[{label:'Vaccines',sub:'Vaccination records and schedules',href:'/module/more/vaccines',icon:Syringe}]:[]),
  ...(can('carereferrals','view')?[{label:'Referrals',sub:'Incoming and outgoing referrals',href:'/module/more/referrals',icon:Share2}]:[]),
  ...(can('videoconsults','view')?[{label:'Video',sub:'Video consultations',href:'/module/more/video',icon:Video}]:[]),
  ...(can('scribenotes','view')?[{label:'AI Scribe',sub:'AI-written consultation notes',href:'/module/more/ai-scribe',icon:PenLine,isNew:true}]:[]),
  ...(can('onlinebookings','view')?[{label:'Online Bookings',sub:'Your online booking portal',href:'/module/more/online-bookings',icon:Globe}]:[]),
  ...(can('quotes','view')?[{label:'Quotes',sub:'Create and send quotes',href:'/module/more/quotes',icon:FileText}]:[]),
  ...(can('claims','view')?[{label:'Claims',sub:'Insurance claims and remittances',href:'/module/more/claims',icon:ShieldCheck}]:[]),
  ...(can('treatmentplans','view')?[{label:'Plans',sub:'Build and send treatment plans',href:'/module/encounters/treatment-plan',icon:ClipboardList}]:[]),
  ...(can('services','view')?[{label:'Services',sub:'Treatments, categories and prices',href:'/module/services/service-list',icon:Sparkles}]:[]),
  ...(can('packages','view')?[{label:'Packages & Memberships',sub:'Courses of sessions and member plans',href:'/module/packages/package-list',icon:Package}]:[]),
  ...(can('suppliers','view')?[{label:'Suppliers',sub:'Who you buy stock from',href:'/module/suppliers/supplier-list',icon:Building2}]:[]),
  ...(can('encounters','view')?[{label:'Medical records',sub:'Consultations, diagnoses and treatment plans',href:'/module/encounters/consultation',icon:HeartPulse}]:[]),
  ...(can('refunds','view')?[{label:'Refund requests',sub:'Approve or decline refunds',href:'/module/invoices/refund-requests',icon:Receipt}]:[])];
 const pins:string[]=Array.isArray(user?.preferences?.sidebarPins)?user!.preferences!.sidebarPins:[];
 moreItems.filter(m=>pins.includes(m.href)).forEach(m=>items.push({key:'pin-'+m.href,label:m.label,icon:m.icon,href:m.href,starts:[m.href.split('?')[0]]}));
 const canSetup=can('users','view')||can('integrations','view')||can('settings','view');

 const mk2=(compact:boolean)=><div className='flex min-h-0 flex-1 flex-col'>
  <nav className={`${compact?'px-2':'px-3'} flex-1 overflow-y-auto py-3 nav-scroll`} aria-label='Main'><Suspense fallback={null}><NavTree items={items} compact={compact} onOpen={()=>setRail(true)} showFly={showFly} hideFly={hideFly} keepFly={keepFly}/></Suspense></nav>
  {/* More, Setup and Help: on the icon rail each sits between short dividers, Setup in light blue, as in the reference */}
  <div className={`border-t border-slate-200 ${compact?'flex flex-col items-center px-2 py-2.5':'space-y-0.5 px-3 py-3'}`}>
   {[{key:'more',label:'More',icon:LayoutGrid,go:()=>setMore(m=>!m),show:moreItems.length>0},{key:'setup',label:'Setup',icon:SetupIcon,href:'/setup',show:canSetup},{key:'help',label:'Help',icon:CircleHelp,href:'/help',show:true}].filter(x=>x.show).map((x,i)=>{const I=x.icon;const on=x.href?path===x.href:more;const lit=on&&compact;
    // Setup sits on a pale cyan tile: on the rail the whole button is the tile; on the open sidebar the tile is around
    // the icon, and its negative margin keeps the row height and the label in line with More and Help
    const setup=x.key==='setup';
    const cls=`group flex items-center ${compact?'h-9 w-9 justify-center':'w-full gap-3 px-3 py-2'} rounded-lg text-[14px] transition ${lit?'text-white shadow-[0_2px_8px_rgba(30,136,229,.35)]':on?'bg-[#E8F1FC] font-semibold text-[#1976D2]':setup&&compact?'bg-[#E0F3F9] hover:bg-[#CDEBF5]':'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`;
    const tone=lit?'text-white':on?'text-[#1976D2]':setup?'text-[#3A9FB6] group-hover:text-[#2B8BA1]':'text-slate-500 group-hover:text-slate-800';
    const icon=setup&&!compact?<span className={`-m-1.5 grid h-[30px] w-[30px] shrink-0 place-items-center rounded-lg ${on?'bg-white':'bg-[#E0F3F9]'} ${tone}`}><I size={16}/></span>:<span className={tone}><I size={18}/></span>;
    const inner=<>{icon}{!compact&&<span>{x.label}</span>}</>;const bg=lit?{backgroundColor:ACTIVE}:undefined;
    const el=x.href?<Link href={x.href} title={x.label} aria-label={x.label} style={bg} className={cls}>{inner}</Link>:<button type='button' title={x.label} aria-label={x.label} aria-expanded={more} onClick={x.go} style={bg} className={cls}>{inner}</button>;
    return <React.Fragment key={x.key}>{compact&&i>0&&<span aria-hidden className='my-2.5 block w-8 border-t border-slate-200'/>}{el}</React.Fragment>;})}</div></div>;
 const nav=mk2(false);const railNav=mk2(true);

 const flyEl=fly&&<div role='menu' aria-label={fly.it.label} onMouseEnter={keepFly} onMouseLeave={hideFly} className='fixed z-[70] w-56 rounded-xl border border-slate-200 bg-white py-2 shadow-xl' style={{left:fly.left,top:fly.top}}>
  <p className='border-b border-slate-100 px-4 pb-2 text-[12px] font-semibold uppercase tracking-[.14em] text-slate-500'>{fly.it.label}</p>
  {fly.it.children?.map(c=><Link key={c.href} role='menuitem' href={c.href} onClick={()=>setFly(null)} className='block px-4 py-2 text-[14px] text-slate-700 hover:bg-slate-50'>{c.label}</Link>)}</div>;

 const words=orgName.split(/\s+/);
 const logo=org.org_logo?<img src={org.org_logo} alt='' className='h-9 w-9 rounded-lg object-cover'/>:<span className='grid h-9 w-9 place-items-center rounded-lg bg-[#1976D2] text-[16px] font-bold text-white'>{words[0].charAt(0)||'R'}</span>;
 const closeBtn=<button type='button' onClick={()=>setRail(false)} className='flex items-center gap-2.5 rounded-lg px-2 py-2 text-[13px] text-slate-500 hover:bg-slate-100 hover:text-slate-800'><PanelLeftClose size={16}/>Close sidebar</button>;
 const quick='hidden h-10 w-10 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 sm:grid';
 // --banner-h and --shell-top: how much of the window the notice and the top bar take, for anything that sticks below them
 return <div className={`flex min-h-screen bg-white ${showDemo?'pt-10 print:pt-0':''}`} style={{['--banner-h' as any]:`${bannerH}px`,['--shell-top' as any]:`${bannerH+HEADER_H}px`}}>{flyEl}{more&&<div style={{['--rail-w' as any]:rail?'232px':'64px'}}><MorePanel onClose={()=>setMore(false)} items={moreItems} pins={pins} onPins={p=>savePrefs({sidebarPins:p})}/></div>}
  {showDemo&&<div role='note' className='no-print fixed inset-x-0 top-0 z-[25] flex h-10 items-center gap-2.5 bg-gradient-to-r from-[#4A35C4] via-[#6A46D6] to-[#9466E6] px-4 text-[14px] text-white md:px-5'>
   <Sparkles size={15} aria-hidden className='shrink-0'/><p className='min-w-0 truncate'><b className='font-semibold'>Demo mode</b> — this account is using sample data.</p>
   <button type='button' onClick={()=>savePrefs({demoBanner:false})} className='ml-auto shrink-0 rounded-full border border-white/70 px-3.5 py-1 text-[13px] font-semibold text-white transition hover:bg-white/15'>Hide notice</button></div>}
  <aside aria-label='Sidebar' style={{top:'var(--banner-h)',height:'calc(100vh / var(--z) - var(--banner-h))'}} className={`${rail?'w-[232px]':'w-[64px]'} sticky hidden flex-shrink-0 flex-col border-r border-slate-200 bg-white no-print transition-[width] duration-200 xl:flex`}>
   <div className={`flex shrink-0 items-center ${rail?'px-3':'justify-center'}`} style={{height:HEADER_H}}>{rail?closeBtn:<button type='button' aria-label='Open sidebar' title='Open sidebar' onClick={()=>setRail(true)} className='grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900'><Menu size={20}/></button>}</div>
   <div aria-hidden className='mx-3 border-t border-slate-200'/>
   {rail?nav:railNav}</aside>
  {drawer&&<div className='fixed inset-0 z-50 flex xl:hidden'><aside role='dialog' aria-modal='true' aria-label='Menu' className='flex h-full w-[264px] max-w-[85vw] flex-col bg-white shadow-xl'><div className='flex items-center gap-2.5 border-b border-slate-200 px-4 py-3'>{logo}<span className='truncate text-[15px] font-semibold text-slate-900'>{orgName}</span><button className='ml-auto rounded-lg p-1.5 text-slate-500 hover:bg-slate-100' aria-label='Close menu' onClick={()=>setDrawer(false)}><X size={18}/></button></div>{nav}</aside><div className='flex-1 bg-black/40' onClick={()=>setDrawer(false)}/></div>}
  <main className={`min-w-0 flex-1 ${path==='/dashboard'?'bg-[#F5F6F8]':'bg-white'}`}>
   <header style={{top:'var(--banner-h)',height:HEADER_H}} className='sticky z-20 flex items-center gap-3 border-b border-slate-200 bg-white px-3 no-print md:gap-4 md:px-6'>
    <button className='rounded-lg p-2 text-slate-600 hover:bg-slate-100 xl:hidden' aria-label='Open menu' onClick={()=>setDrawer(true)}><Menu size={20}/></button>
    <Link href='/dashboard' className='flex shrink-0 items-center gap-2.5' aria-label={`${orgName} home`}>{logo}<span className='hidden text-[22px] font-semibold tracking-tight text-slate-900 sm:block'>{words[0]}</span></Link>
    <div className='mx-auto flex min-w-0 flex-1 justify-center'><GlobalSearch/></div>
    <div className='flex shrink-0 items-center gap-1'><ConnectionBanner/><SyncBadge/><CreateMenu/>
     <span className='ml-2 hidden items-center gap-1 sm:flex'>{can('appointments','view')&&<Link href={CAL} aria-label='Calendar' title='Calendar' className={quick}><CalendarDays size={21} strokeWidth={1.7}/></Link>}
      {can('invoices','view')&&<Link href='/money' aria-label='Money' title='Money' className={quick}><ReceiptText size={21} strokeWidth={1.7}/></Link>}</span>
     <Bell2/><span className='ml-1.5'><UserMenu/></span></div></header>
   <div className='mx-auto max-w-[1600px] p-4 md:p-7'>{!mounted?null:denied?<div className='panel py-16 text-center'><h3 className='font-semibold'>Access denied</h3><p className='mt-1 text-sm text-muted'>Your role ({user?.role}) does not have permission to view {need!.label}.</p></div>:need?guarded:children}</div></main>
  {user?.mustChangePassword?<ChangePassword forced onClose={()=>{}}/>:user?.mfaSetupRequired?<TwoStep forced onClose={()=>{}}/>:null}</div>;
}
