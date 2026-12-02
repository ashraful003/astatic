'use client';
// Team (Pabau-style). /team lists everyone who can sign in; /team?user=<id> opens that person's
// permissions: categories on the left, switches on the right. A person starts with their role's
// permissions; switching something here gives that person their own setting (Reset brings the role back).
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import {Activity,BarChart3,ChevronLeft,Megaphone,Package,RotateCcw,Search,Settings,Target,UsersRound,Wallet,Contact} from 'lucide-react';
import {api} from '@/lib/api';
import {pretty} from '@/lib/format';
import {useToast} from './ui';
import TeamSchedule from './TeamSchedule';
import TeamTimesheets from './TeamTimesheets';
import TeamLeave from './TeamLeave';

type Member={id:string;status:string;name:string;email:string;role:string;branch:string;lastLogin:string};
type Data={users:Member[];roles:{id:string;roleKey:string}[];matrix:Record<string,Record<string,string[]>>;overrides:Record<string,Record<string,string[]>>;me:string;actions:string[];canManage:boolean;timesheets:any[]|null;leave:any[]|null};
type Perm={area:string;action:string;title:string;desc:string;tag:'VIEW'|'EDIT'};
type Cat={key:string;label:string;icon:React.ComponentType<{size?:number;className?:string}>;desc:string;perms:Perm[]};

const NOUN:Record<string,string>={people:'staff members',admin:'staff logins',crm:'leads',patients:'clients',emr:'medical records',campaigns:'campaigns',communication:'messages',social:'social media accounts',
 inventory:'stock',finance:'invoices and payments',accounts:'expenses and refunds',appointments:'appointments',notifications:'notifications',organization:'clinic settings',catalog:'services and packages'};
const TAG:Record<string,'VIEW'|'EDIT'>={view:'VIEW',export:'VIEW',print:'VIEW',create:'EDIT',edit:'EDIT',archive:'EDIT',approve:'EDIT',manage:'EDIT'};
const SPECIAL:Record<string,[string,string]>={
 'people:view':['Can access teammates page','Will be able to access the Team page and view all staff members.'],
 'people:create':['Can add staff members','Will be able to add doctors and staff to the team.'],
 'people:edit':['Can edit staff details','Will be able to change staff profiles, working hours and attendance.'],
 'people:archive':['Can deactivate staff members','Will be able to switch a staff member to inactive.'],
 'people:approve':['Can approve timesheets and leave','Will be able to approve attendance and time off.'],
 'people:export':['Can export staff list','Will be able to download the staff list.'],
 'people:print':['Can print staff records','Will be able to print staff records.'],
 'people:manage':['Can manage team settings','Will be able to change team settings.'],
 'admin:view':['Can view staff logins','Will be able to see who can sign in and with which role.'],
 'admin:create':['Can invite staff members','Will be able to invite staff members to the clinic account.'],
 'admin:edit':['Can change staff logins','Will be able to change a login’s role or details.'],
 'admin:archive':['Can switch off staff logins','Will be able to stop someone from signing in.'],
 'admin:export':['Can export staff logins','Will be able to download the list of logins.'],
 'admin:manage':['Can manage group permissions','Will be able to adjust group permissions.'],
 'appointments:view':['Can access scheduler page','Will be able to access the Scheduler.'],
 'patients:view':['Can access client cards','Will be able to open client records and history.'],
 'crm:view':['Can access leads page','Will be able to open leads, calls and follow-ups.']};
const P=(area:string,action:string):Perm=>{const s=SPECIAL[`${area}:${action}`];const n=NOUN[area]||area;
 const t:Record<string,[string,string]>={view:[`Can view ${n}`,`Will be able to open ${n}.`],create:[`Can add ${n}`,`Will be able to create new ${n}.`],edit:[`Can edit ${n}`,`Will be able to change existing ${n}.`],
  archive:[`Can archive ${n}`,`Will be able to archive ${n}. History is kept.`],approve:[`Can approve ${n}`,`Will be able to approve, verify or sign off ${n}.`],export:[`Can export ${n}`,`Will be able to download ${n} as CSV or Excel.`],
  print:[`Can print ${n}`,`Will be able to print ${n} and save them as PDF.`],manage:[`Can manage ${n} settings`,`Will be able to change the settings for ${n}.`]};
 const [title,desc]=s||t[action]||[`Can ${action} ${n}`,''];return {area,action,title,desc,tag:TAG[action]||'EDIT'};};
const ALL=['view','create','edit','archive','approve','export','print','manage'];
const of=(area:string,acts:string[])=>acts.map(a=>P(area,a));
const CATS:Cat[]=[
 {key:'team',label:'Team',icon:UsersRound,desc:'Will be able to access the Team page and view all staff members.',perms:[P('people','view'),P('appointments','view'),P('admin','manage'),P('admin','create'),...of('people',['create','edit','archive','approve','export','print','manage']),...of('admin',['view','edit','archive'])]},
 {key:'leads',label:'Leads',icon:Target,desc:'Will be able to work with leads, calls and follow-ups.',perms:of('crm',['view','create','edit','archive','approve','print','manage'])},
 {key:'clients',label:'Clients',icon:Contact,desc:'Will be able to open client cards and medical records.',perms:[...of('patients',['view','create','edit','archive','approve','print','manage']),...of('emr',['view','create','edit','archive','approve','print','manage'])]},
 {key:'analytics',label:'Analytics',icon:BarChart3,desc:'Will be able to download lists and reports.',perms:[P('crm','export'),P('patients','export'),P('emr','export'),P('appointments','export'),P('finance','export'),P('accounts','export'),P('campaigns','export')]},
 {key:'inventory',label:'Inventory',icon:Package,desc:'Will be able to manage stock, suppliers and purchase orders.',perms:of('inventory',ALL)},
 {key:'marketing',label:'Marketing',icon:Megaphone,desc:'Will be able to run campaigns, messages and social media.',perms:[...of('campaigns',['view','create','edit','archive','approve','print','manage']),...of('communication',ALL),...of('social',ALL)]},
 {key:'money',label:'Money',icon:Wallet,desc:'Will be able to take payments and manage invoices, refunds and expenses.',perms:[...of('finance',['view','create','edit','archive','approve','print','manage']),...of('accounts',['view','create','edit','archive','approve','print','manage'])]},
 {key:'activities',label:'Activities',icon:Activity,desc:'Will be able to manage appointments and notifications.',perms:[...of('appointments',['create','edit','archive','approve','print','manage']),...of('notifications',ALL)]},
 {key:'setup',label:'Setup',icon:Settings,desc:'Will be able to change clinic settings, services and packages.',perms:[...of('organization',ALL),...of('catalog',ALL)]}];
const BASIC=['view','print'];
const ini=(s:string)=>String(s||'?').replace(/^dr\.?\s+/i,'').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const roleName=(k:string)=>k==='super_admin'?'Super Admin':k==='clinic_admin'?'Clinic Admin':pretty(k).replace(/\b\w/g,c=>c.toUpperCase());

export default function TeamPage(){
 const sp=useSearchParams();const router=useRouter();const toast=useToast();
 const tab=sp.get('tab')||'team';const uid=sp.get('user')||'';
 const [d,setD]=useState<Data|null>(null);const [err,setErr]=useState('');const [q,setQ]=useState('');const [cat,setCat]=useState('team');const [pq,setPq]=useState('');const [busy,setBusy]=useState(false);
 const load=useCallback(async()=>{try{setD(await api<Data>('/modules/team'));setErr('');}catch(e:any){setErr(e.message);}},[]);
 useEffect(()=>{load();},[load]);
 const m=d?.users.find(u=>u.id===uid);
 const own=(m&&d?.overrides[m.id])||{};const base=(m&&d?.matrix[m.role])||{};
 const eff=(area:string)=>Array.isArray(own[area])?own[area]:(base[area]||[]);
 const locked=m?.role==='super_admin';
 const isOn=(p:Perm)=>locked||eff(p.area).includes(p.action);
 const term=pq.trim().toLowerCase();const hit=(p:any)=>!term||`${p.title} ${p.desc} ${p.tag}`.toLowerCase().includes(term);
 const shownCats=CATS.filter(c=>c.perms.some(hit));
 const C0=CATS.find(c=>c.key===cat)||CATS[0];const C=term&&!C0.perms.some(hit)&&shownCats.length?shownCats[0]:C0;const shownPerms=C.perms.filter(hit);
 const n=(c:Cat)=>c.perms.filter(isOn).length;
 const custom=Object.keys(own).length>0;
 const canEdit=!!d?.canManage&&!!m&&!locked;
 // set the given (area,action) pairs on or off for this person; "view" is needed for anything else in that area
 const apply=async(changes:{area:string;action:string;on:boolean}[],ok:string)=>{if(!d||!m)return;
  const next:Record<string,string[]>={};
  for(const ch of changes){const cur=new Set(next[ch.area]||eff(ch.area));if(ch.on){cur.add(ch.action);cur.add('view');}else{cur.delete(ch.action);if(ch.action==='view')cur.clear();}next[ch.area]=d.actions.filter(a=>cur.has(a));}
  setBusy(true);try{const r:any=await api(`/modules/team/${m.id}/permissions`,{method:'PUT',body:JSON.stringify({areas:next})});setD({...d,overrides:{...d.overrides,[m.id]:r.areas}});toast.push('ok',ok);}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const reset=async()=>{if(!d||!m)return;setBusy(true);try{await api(`/modules/team/${m.id}/permissions`,{method:'PUT',body:JSON.stringify({areas:Object.fromEntries(Object.keys(own).map(k=>[k,null]))})});const o={...d.overrides};delete o[m.id];setD({...d,overrides:o});toast.push('ok',`${m.name} now follows the ${roleName(m.role)} role again`);}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const members=useMemo(()=>(d?.users||[]).filter(u=>`${u.name} ${u.email} ${u.role}`.toLowerCase().includes(q.trim().toLowerCase())),[d,q]);
 const go=(p:string)=>router.push(p);

 return <div>
  {!uid&&tab!=='schedule'&&<nav className='mb-5 flex flex-wrap gap-2' aria-label='Team sections'>{[['team','Team','/team'],['schedule','Schedule','/team?tab=schedule'],['timesheets','Timesheets','/team?tab=timesheets'],['leave','Leave Tracker','/team?tab=leave']].map(([k,l,h])=><Link key={k} href={h} aria-current={tab===k?'page':undefined} className={`rounded-full px-4 py-2 text-[14px] font-medium ${tab===k?'bg-[#0F1E3D] text-white':'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>{l}</Link>)}
   <Link href='/module/reports/reports?r=fin-doctor-commission' className='rounded-full border border-slate-200 bg-white px-4 py-2 text-[14px] font-medium text-slate-700 hover:bg-slate-50'>Commissions</Link></nav>}
  {err&&<p role='alert' className='mb-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-700'>{err}</p>}
  {!d?(!err&&<div className='h-96 animate-pulse rounded-2xl bg-white'/>)
  :tab==='schedule'&&!uid?<TeamSchedule/>
  :tab==='timesheets'&&!uid?<TeamTimesheets/>
  :tab==='leave'&&!uid?<TeamLeave/>
  :!uid||!m?<section className='rounded-2xl border border-slate-200 bg-white p-5'>
    {uid&&!m&&<p className='mb-4 rounded-lg bg-amber-50 px-3 py-2 text-[13.5px] text-amber-800'>That team member was not found.</p>}
    <div className='flex flex-wrap items-center justify-between gap-3'><h2 className='text-[18px] font-semibold'>Team <span className='text-[14px] font-normal text-slate-500'>({d.users.length})</span></h2>
     <label className='relative block w-full max-w-xs'><Search size={15} className='pointer-events-none absolute left-3 top-3 text-slate-400'/><input aria-label='Search team' placeholder='Search team' value={q} onChange={e=>setQ(e.target.value)} className='h-10 w-full rounded-lg border border-slate-200 pl-9 pr-2 text-[14px] outline-none focus:border-[#1976D2]'/></label></div>
    <ul className='mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>{members.map(u=>{const c=!!d.overrides[u.id];return <li key={u.id}><button type='button' onClick={()=>go(`/team?user=${u.id}`)} className='flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-[#1976D2]/50 hover:shadow-sm'>
     <span className='grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#C9CFE0] text-[13px] font-semibold text-white'>{ini(u.name)}</span>
     <span className='min-w-0 flex-1'><span className='block truncate text-[14.5px] font-semibold text-slate-800'>{u.name}</span><span className='block truncate text-[12.5px] text-slate-500'>{roleName(u.role)}{u.branch?` · ${u.branch}`:''}</span></span>
     <span className='flex flex-col items-end gap-1'>{c&&<span className='rounded-full bg-[#FFF6D6] px-2 py-0.5 text-[11px] font-medium text-[#8A6A00]'>Custom</span>}{u.status!=='active'&&<span className='rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600'>{pretty(u.status)}</span>}</span></button></li>;})}
     {!members.length&&<li className='col-span-full py-8 text-center text-[14px] text-slate-500'>No one matches.</li>}</ul>
   </section>
  :<div className='grid gap-5 lg:grid-cols-[330px_1fr]'>
   <aside className='h-fit rounded-2xl border border-slate-200 bg-white p-3 lg:sticky lg:top-4' aria-label={`${m.name} permission groups`}>
    <button type='button' onClick={()=>go('/team')} className='mb-2 inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[13px] font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-800'><ChevronLeft size={15}/> Team</button>
    <div className='flex items-center gap-3 rounded-xl bg-[#F4F7FA] px-3 py-3'><span className='grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#0F5560] text-[14px] font-semibold text-white'>{ini(m.name)}</span>
     <div className='min-w-0'><p className='truncate text-[15px] font-semibold'>{m.name}</p><p className='truncate text-[12.5px] text-slate-500'>{roleName(m.role)} · {custom?'Custom permissions':'Follows role'}</p></div></div>
    <label className='relative mt-3 block'><Search size={15} className='pointer-events-none absolute left-3.5 top-3.5 text-slate-400'/><input aria-label='Search permissions' placeholder='Search permissions…' value={pq} onChange={e=>setPq(e.target.value)} className='h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-9 text-[14.5px] outline-none focus:border-[#1976D2] focus:ring-2 focus:ring-[#1976D2]/15'/>{pq&&<button type='button' aria-label='Clear permission search' onClick={()=>setPq('')} className='absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full text-slate-500 hover:bg-slate-100'>×</button>}</label>
    {term&&!shownCats.length&&<p className='px-3 py-6 text-center text-[14px] text-slate-500'>No permission matches “{pq}”.</p>}
    <ul className='mt-2' role='tablist' aria-label='Permission groups'>{shownCats.map(c=>{const k=n(c);const I=c.icon;return <li key={c.key}><button type='button' role='tab' aria-selected={C.key===c.key} onClick={()=>setCat(c.key)} className={`flex w-full items-center gap-3.5 rounded-xl px-4 py-3.5 text-left text-[15px] ${C.key===c.key?'bg-[#EEF5FD] font-semibold text-slate-900':'text-slate-800 hover:bg-slate-50'}`}>
     <I size={19} className='shrink-0 text-[#1E88E5]'/><span className='min-w-0 flex-1 truncate font-medium'>{c.label}</span><span className='text-[13px] tabular-nums text-slate-600'>{term?`${c.perms.filter(hit).length} found`:`${k}/${c.perms.length}`}</span><span className={`h-2 w-2 shrink-0 rounded-full ${k?'bg-[#1E88E5]':'bg-[#C4D3E3]'}`}/></button></li>;})}</ul>
   </aside>
   <section className='overflow-hidden rounded-2xl border border-slate-200 bg-white' aria-label={`${C.label} permissions for ${m.name}`}>
    {(locked||!d.canManage||custom)&&<div className={`flex flex-wrap items-center gap-3 border-b px-6 py-3 text-[13px] ${locked?'border-amber-100 bg-amber-50 text-amber-800':custom?'border-[#FCEFC2] bg-[#FFFAEB] text-[#7A5D00]':'border-slate-100 bg-slate-50 text-slate-600'}`}>
     <span className='flex-1'>{locked?'Super Admin always has full access. It cannot be changed.':!d.canManage?'You can see these permissions. Only someone who manages permissions can change them.':`${m.name} has their own permissions. Everyone else with the ${roleName(m.role)} role is not affected.`}</span>
     {custom&&canEdit&&<button type='button' disabled={busy} onClick={reset} className='inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold text-[#1976D2] hover:bg-white disabled:opacity-50'><RotateCcw size={13}/> Reset to role</button>}</div>}
    <div className='flex flex-wrap items-center gap-x-8 gap-y-4 border-b border-slate-100 px-6 py-6'>
     <span className='grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#EEF5FD] text-[#1E88E5]'><C.icon size={22}/></span>
     <div className='w-56 min-w-[180px]'><p className='text-[19px] font-semibold text-slate-900'>{C.label}</p><p className='mt-1 text-[14px] leading-6 text-[#2F6FB5]'>{C.desc}</p></div>
     <div className='flex flex-1 flex-wrap items-center gap-x-6 gap-y-3'>
      <span className='text-[15px] font-semibold tabular-nums text-slate-800'>{n(C)} of {C.perms.length} on</span>
      <span className='h-1.5 min-w-[120px] flex-1 overflow-hidden rounded-full bg-[#E3ECF5]'><span className='block h-full rounded-full bg-[#1E88E5] transition-all' style={{width:`${n(C)/C.perms.length*100}%`}}/></span>
      {canEdit&&<span className='flex items-center gap-1 text-[14.5px] font-semibold text-[#1976D2]'>
       <button type='button' disabled={busy} onClick={()=>apply(C.perms.map(p=>({area:p.area,action:p.action,on:BASIC.includes(p.action)})).sort((a,b)=>Number(a.on)-Number(b.on)),`${C.label}: basics allowed for ${m.name}`)} className='rounded px-1.5 py-1 hover:bg-[#EEF5FD] disabled:opacity-50'>Allow basics</button><span className='text-slate-300'>|</span>
       <button type='button' disabled={busy} onClick={()=>apply(C.perms.map(p=>({area:p.area,action:p.action,on:true})),`${C.label}: all on for ${m.name}`)} className='rounded px-1.5 py-1 hover:bg-[#EEF5FD] disabled:opacity-50'>All on</button><span className='text-slate-300'>|</span>
       <button type='button' disabled={busy} onClick={()=>apply(C.perms.map(p=>({area:p.area,action:p.action,on:false})),`${C.label}: all off for ${m.name}`)} className='rounded px-1.5 py-1 hover:bg-[#EEF5FD] disabled:opacity-50'>All off</button></span>}
     </div>
    </div>
    {term&&<p className='border-b border-slate-100 bg-[#F8FAFC] px-6 py-2.5 text-[13.5px] text-slate-600'>Showing {shownPerms.length} of {C.perms.length} permissions matching “{pq}”</p>}
    <ul>{shownPerms.map(p=>{const v=isOn(p);const id=`perm-${p.area}-${p.action}`;return <li key={id} className='flex items-center gap-5 border-b border-slate-100 px-6 py-5 last:border-0'>
     <div className='min-w-0 flex-1'><p id={`${id}-l`} className='flex flex-wrap items-center gap-2.5 text-[15.5px] font-semibold text-slate-800'>{p.title}<span className='rounded-md border border-[#BFD9F5] bg-[#F3F8FE] px-1.5 py-px text-[11px] font-bold tracking-wider text-[#1E6FB8]'>{p.tag}</span></p><p className='mt-1 text-[14px] text-[#2F6FB5]'>{p.desc}</p></div>
     <span className='w-8 text-right text-[14px] text-[#2F6FB5]'>{v?'On':'Off'}</span>
     <button type='button' role='switch' aria-checked={v} aria-labelledby={`${id}-l`} disabled={!canEdit||busy} onClick={()=>apply([{area:p.area,action:p.action,on:!v}],`${p.title.replace(/^Can /,'')} — ${!v?'on':'off'} for ${m.name}`)} className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-60 ${v?'bg-[#1E88E5]':'bg-[#D3DEEA]'}`}><span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${v?'left-[22px]':'left-0.5'}`}/></button></li>;})}</ul>
   </section>
  </div>}
 </div>;
}
