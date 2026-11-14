'use client';
import Link from 'next/link';import {usePathname,useRouter} from 'next/navigation';import React,{useEffect,useState} from 'react';import {useAuth} from './AuthProvider';import {useOrg} from '@/lib/org';import {useMeta} from '@/lib/meta';import {api} from '@/lib/api';import {useToast} from './ui';
import * as Icons from 'lucide-react';
import {LogOut,Search,Bell,Menu,X,ChevronDown} from 'lucide-react';
const SHORT:Record<string,string>={campaigns:'Marketing',leads:'Leads',customers:'Customers',tasks:'Tasks',conversations:'Messages',social:'Social Channels',encounters:'Clinical Records',staff:'Doctors',packages:'Packages',products:'Inventory',suppliers:'Suppliers',invoices:'Billing',expenses:'Expenses',reports:'Reports',branches:'Branches',integrations:'Settings'};
const GROUPS:{name:string;items:string[]}[]=[
 {name:'Overview',items:['dashboard']},
 {name:'Growth & Relationships',items:['leads','customers','tasks']},
 {name:'Clinic Operations',items:['appointments','patients','encounters','staff','services','packages']},
 {name:'Stock & Finance',items:['products','suppliers','invoices']},
 {name:'Insights & Control',items:['reports','notifications','branches','users','integrations']}
];
function NavIcon({name,size=16}:{name:string;size?:number}){const I=(Icons as any)[name]||Icons.Circle;return <I size={size}/>;}
function GlobalSearch(){
 const meta=useMeta();const router=useRouter();const [q,setQ]=useState('');const [hits,setHits]=useState<any[]>([]);const [open,setOpen]=useState(false);
 useEffect(()=>{if(q.trim().length<2){setHits([]);return;}const t=setTimeout(async()=>{
  const targets=['leads','customers','patients','appointments','invoices','products'].filter(r=>meta.can(r,'view'));
  const out:any[]=[];await Promise.all(targets.map(async r=>{try{const d=await api<any>(`/modules/${r}?q=${encodeURIComponent(q)}&limit=4`);d.data.forEach((x:any)=>out.push({res:r,id:x.id,title:String(x.payload[meta.resources[r].titleField]),status:x.status}));}catch{}}));setHits(out);setOpen(true);},250);return()=>clearTimeout(t);},[q]); // eslint-disable-line
 return <div className='relative hidden md:block'><div className='flex items-center gap-2 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-xs text-muted w-64'><Search size={14}/><input aria-label='Search workspace' className='bg-transparent outline-none flex-1 text-ink' placeholder='Search workspace' value={q} onChange={e=>setQ(e.target.value)} onFocus={()=>hits.length&&setOpen(true)}/></div>
  {open&&hits.length>0&&<><div className='fixed inset-0 z-30' onClick={()=>setOpen(false)}/><div className='absolute right-0 mt-1 w-80 bg-white border border-slate-200 rounded-xl shadow-xl z-40 max-h-96 overflow-y-auto'>{hits.map(h=>{const m=meta.moduleOf(h.res);return <button key={h.id} className='w-full text-left px-3 py-2 hover:bg-cream/50 border-b border-slate-50' onClick={()=>{setOpen(false);setQ('');m&&router.push(`/module/${m.mod.key}/${m.sub.slug}?q=${encodeURIComponent(h.title)}`)}}><p className='text-sm font-medium truncate'>{h.title}</p><p className='text-[11px] text-muted'>{meta.resources[h.res].singular} · {h.status.replace(/_/g,' ')}</p></button>;})}</div></>}</div>;
}
function Bell2(){
 const meta=useMeta();const router=useRouter();const toast=useToast();const [n,setN]=useState(0);const [items,setItems]=useState<any[]>([]);const [open,setOpen]=useState(false);
 const load=()=>{if(!meta.can('notifications','view'))return;api<any>('/modules/notifications?status=unread&limit=6').then(d=>{setN(d.pagination.total);setItems(d.data)}).catch(()=>{})};
 useEffect(()=>{if(!meta.loaded)return;load();const t=setInterval(load,60000);return()=>clearInterval(t)},[meta.loaded]); // eslint-disable-line
 const readAll=async()=>{try{await api('/modules/notifications/actions/mark_all_read',{method:'POST',body:'{}'});toast.push('ok','All notifications marked read');load();}catch(e:any){toast.push('err',e.message)}};
 return <div className='relative'><button aria-label='Notifications' onClick={()=>{setOpen(o=>!o);load()}} className='relative p-2 rounded-xl hover:bg-slate-50'><Bell size={18}/>{n>0&&<span className='absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-gold text-white rounded-full text-[10px] grid place-items-center'>{n>99?'99+':n}</span>}</button>
  {open&&<><div className='fixed inset-0 z-30' onClick={()=>setOpen(false)}/><div className='absolute right-0 mt-1 w-80 bg-white border border-slate-200 rounded-xl shadow-xl z-40'><div className='flex justify-between items-center px-3 py-2 border-b border-slate-100'><b className='text-sm'>Notifications</b><button className='text-xs text-teal underline' onClick={readAll}>Mark all read</button></div>
   {items.length===0?<p className='text-sm text-muted p-4'>You're all caught up.</p>:items.map(i=><div key={i.id} className='px-3 py-2 border-b border-slate-50'><p className='text-sm font-medium'>{i.payload.title}</p><p className='text-xs text-muted'>{i.payload.message}</p></div>)}
   <button className='w-full text-center text-xs py-2 text-teal' onClick={()=>{setOpen(false);router.push('/module/notifications/notification-center')}}>View all</button></div></>}</div>;
}
export default function Shell({children,title}:{children:React.ReactNode;title:string}){
 const path=usePathname();const {user,loading,logout}=useAuth();const meta=useMeta();const router=useRouter();const [drawer,setDrawer]=useState(false);
 useEffect(()=>{if(!loading&&!user)router.replace('/login')},[loading,user,router]);useEffect(()=>setDrawer(false),[path]);
 const org=useOrg(!!user);const [closed,setClosed]=useState<Record<string,boolean>>({});
 useEffect(()=>{try{setClosed(JSON.parse(localStorage.getItem('revere_nav_closed')||'{}'))}catch{}},[]);
 const toggle=(g:string)=>setClosed(c=>{const n={...c,[g]:!c[g]};try{localStorage.setItem('revere_nav_closed',JSON.stringify(n))}catch{}return n;});
 const groups=GROUPS.map(g=>({name:g.name,items:g.items.map(k=>{if(k==='dashboard')return {key:k,label:user?.role==='call_center_agent'?'My Work':'Dashboard',full:'Dashboard',icon:user?.role==='call_center_agent'?'ListChecks':'LayoutDashboard',href:'/dashboard'};const m=meta.modules.find(x=>x.key===k);if(!m)return null;
   const first=m.submodules[0];if(k!=='reports'&&first&&!meta.can(first.resource,'view'))return null;if(k==='reports'&&!meta.can('invoices','view')&&!meta.can('leads','view')&&!meta.can('campaigns','view'))return null;
   return {key:k,label:SHORT[k]||m.label,full:m.label,icon:m.icon,href:k==='reports'?'/module/reports':`/module/${k}`};}).filter(Boolean) as any[]})).filter(g=>g.items.length);
 const isActive=(href:string)=>href==='/dashboard'?path==='/dashboard':path===href||path.startsWith(href+'/');
 const nav=<><nav className='px-3 py-4 flex-1 overflow-y-auto nav-scroll' aria-label='Main'>{groups.map((g,gi)=>{const hasActive=g.items.some((it:any)=>isActive(it.href));const open=!closed[g.name]||hasActive;
   return <div key={g.name} className={gi?'mt-4':''}>
    {g.name!=='Overview'&&<button onClick={()=>toggle(g.name)} aria-expanded={open} className='w-full flex items-center justify-between px-3 mb-1.5 text-[10.5px] uppercase tracking-[.16em] text-white/40 hover:text-white/70 transition'>{g.name}<ChevronDown size={12} className={`transition-transform ${open?'':'-rotate-90'}`}/></button>}
    {open&&<ul className='space-y-0.5'>{g.items.map((it:any)=>{const on=isActive(it.href);return <li key={it.key}><Link href={it.href} title={it.full} aria-current={on?'page':undefined} className={`group relative flex items-center gap-3 pl-3 pr-2 py-2 rounded-lg text-[13.5px] transition ${on?'bg-white/12 text-white font-medium':'text-white/65 hover:bg-white/[.07] hover:text-white'}`}>
     {on&&<span className='absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-gold'/>}
     <span className={`shrink-0 ${on?'text-gold':'text-white/50 group-hover:text-white/80'}`}><NavIcon name={it.icon} size={17}/></span><span className='truncate'>{it.label}</span></Link></li>;})}</ul>}
   </div>;})}
  </nav>
  <div className='p-3 border-t border-white/10'><div className='flex items-center gap-3 rounded-xl bg-white/[.06] px-3 py-2.5'>
   <div className='w-8 h-8 rounded-full bg-gold/90 text-teal grid place-items-center font-semibold text-sm shrink-0'>{user?.name?.[0]||'A'}</div>
   <div className='min-w-0 flex-1'><p className='text-[13px] font-medium truncate leading-tight'>{user?.name||'Admin'}</p><p className='text-[11px] text-white/50 capitalize truncate'>{user?.role?.replace(/_/g,' ')||'Staff'}</p></div>
   <button onClick={logout} title='Sign out' aria-label='Sign out' className='p-1.5 rounded-lg text-white/55 hover:text-white hover:bg-white/10'><LogOut size={16}/></button></div></div></>;
 const orgWords=String(org.org_name||'Clinic').trim().split(/\s+/);const brand=<div className='h-[76px] px-5 flex items-center gap-3 border-b border-white/10 shrink-0'>{org.org_logo?<img src={org.org_logo} alt='' className='w-9 h-9 rounded-xl object-contain bg-white/90 p-0.5'/>:<div className='w-9 h-9 rounded-xl bg-gold grid place-items-center font-bold text-teal'>{orgWords[0][0]}</div>}<div className='min-w-0'><div className='tracking-[.22em] font-semibold text-[15px] leading-tight uppercase truncate'>{orgWords[0]}</div><div className='text-[9.5px] text-white/45 tracking-[.18em] mt-0.5 uppercase truncate'>{orgWords.slice(1).join(' ')||org.org_tagline}</div></div></div>;
 return <div className='min-h-screen flex'>
  <aside className='w-[252px] bg-teal text-white flex-shrink-0 hidden xl:flex flex-col no-print sticky top-0 h-screen'>{brand}{nav}</aside>
  {drawer&&<div className='fixed inset-0 z-50 xl:hidden flex'><aside className='w-[264px] bg-teal text-white flex flex-col h-full'>{brand}{nav}</aside><div className='flex-1 bg-black/40' onClick={()=>setDrawer(false)}/></div>}
  <main className='min-w-0 flex-1'><header className='h-[82px] bg-white border-b border-slate-200/70 px-4 md:px-9 flex items-center justify-between sticky top-0 z-20 no-print'>
   <div className='flex items-center gap-3'><button className='xl:hidden p-2 rounded-xl hover:bg-slate-50' aria-label='Open menu' onClick={()=>setDrawer(true)}>{drawer?<X size={20}/>:<Menu size={20}/>}</button><div><p className='text-[11px] text-muted'>Revere / Workspace</p><h1 className='font-semibold text-lg'>{title}</h1></div></div>
   <div className='flex items-center gap-3'><GlobalSearch/><Bell2/><div className='flex items-center gap-2 pl-3 border-l border-slate-200'><div className='w-9 h-9 rounded-full bg-cream text-teal grid place-items-center font-semibold text-sm'>{user?.name?.[0]||'A'}</div><div className='hidden md:block'><p className='text-xs font-semibold'>{user?.name||'Admin'}</p><p className='text-[10px] text-muted'>{user?.role?.replace(/_/g,' ')||'Staff'}</p></div></div></div></header>
   <div className='p-4 md:p-9 max-w-[1600px] mx-auto'>{children}</div></main></div>;
}
