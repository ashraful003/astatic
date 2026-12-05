'use client';
// Team (Pabau-style). /team lists everyone who can sign in; /team?user=<id> opens that person's
// permissions: categories on the left, switches on the right. A person starts with their role's
// permissions; switching something here gives that person their own setting (Reset brings the role back).
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import {Activity,BarChart3,ChevronDown,ChevronLeft,ChevronRight,Filter,Info,LayoutGrid,List,Megaphone,Package,Plus,RotateCcw,Search,Settings,Target,UserRound,UsersRound,Wallet,Contact,X} from 'lucide-react';
import {useMeta} from '@/lib/meta';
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
  {!uid&&!['schedule','team'].includes(tab)&&<nav className='mb-5 flex flex-wrap gap-2' aria-label='Team sections'>{[['team','Team','/team'],['schedule','Schedule','/team?tab=schedule'],['timesheets','Timesheets','/team?tab=timesheets'],['leave','Leave Tracker','/team?tab=leave']].map(([k,l,h])=><Link key={k} href={h} aria-current={tab===k?'page':undefined} className={`rounded-full px-4 py-2 text-[14px] font-medium ${tab===k?'bg-[#0F1E3D] text-white':'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>{l}</Link>)}
   <Link href='/module/reports/reports?r=fin-doctor-commission' className='rounded-full border border-slate-200 bg-white px-4 py-2 text-[14px] font-medium text-slate-700 hover:bg-slate-50'>Commissions</Link></nav>}
  {err&&<p role='alert' className='mb-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-700'>{err}</p>}
  {!d?(!err&&<div className='h-96 animate-pulse rounded-2xl bg-white'/>)
  :tab==='schedule'&&!uid?<TeamSchedule/>
  :tab==='timesheets'&&!uid?<TeamTimesheets/>
  :tab==='leave'&&!uid?<TeamLeave/>
  :!uid||!m?<>{uid&&!m&&<p className='mb-4 rounded-lg bg-amber-50 px-3 py-2 text-[13.5px] text-amber-800'>That team member was not found.</p>}<TeamDirectory d={d} reload={load}/></>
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

// Team directory (PDF Team page): People as cards or a list, Roles as a permission matrix, Teams by branch, Visibility per role.
const AV=['#F4A261','#2A9D8F','#E76F51','#457B9D','#8E7DBE','#E9C46A','#5FA8D3','#C77DFF'];
const avBg=(s:string)=>AV[[...String(s)].reduce((a,c)=>a+c.charCodeAt(0),0)%AV.length];
const OWNER=['super_admin','clinic_admin'];
function TeamDirectory({d,reload}:{d:Data;reload:()=>Promise<void>}){
 const router=useRouter();const toast=useToast();const meta=useMeta();
 const [view,setView]=useState<'grid'|'list'>('grid');const [q,setQ]=useState('');const [sub,setSub]=useState<'people'|'roles'|'teams'|'visibility'>('people');
 const [filt,setFilt]=useState(false);const [fRole,setFRole]=useState('');const [fStatus,setFStatus]=useState('');
 const [open,setOpen]=useState<Record<string,boolean>>({team:true});const [pend,setPend]=useState<{role:{id:string;roleKey:string};p:Perm;on:boolean}|null>(null);const [busy,setBusy]=useState(false);
 const status=(u:Member)=>u.status!=='active'?pretty(u.status):u.lastLogin?'Active':'Pending';
 const people=d.users.filter(u=>`${u.name} ${u.email}`.toLowerCase().includes(q.trim().toLowerCase())&&(!fRole||u.role===fRole)&&(!fStatus||status(u)===fStatus));
 const usedRoles=[...new Set(d.users.map(u=>u.role))];
 const roleCols=d.roles.filter(r=>usedRoles.includes(r.roleKey)&&r.roleKey!=='super_admin').sort((a,b)=>roleName(a.roleKey).localeCompare(roleName(b.roleKey)));
 const has=(rk:string,p:Perm)=>(d.matrix[rk]?.[p.area]||[]).includes(p.action);
 const save=async()=>{if(!pend)return;const {role,p,on}=pend;const cur:Record<string,string[]>={...(d.matrix[role.roleKey]||{})};const set=new Set(cur[p.area]||[]);
  if(on){set.add(p.action);set.add('view');}else{set.delete(p.action);if(p.action==='view')set.clear();}cur[p.area]=d.actions.filter(a=>set.has(a));
  setBusy(true);try{await api(`/modules/roles/${role.id}/permissions`,{method:'PUT',body:JSON.stringify({permissions:cur})});await reload();toast.push('ok',`${roleName(role.roleKey)}: ${p.title.replace(/^Can /,'')} ${on?'allowed':'removed'}`);setPend(null);}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const canAdd=meta.can('users','create');
 const tabCls=(on:boolean)=>`-mb-px border-b-2 px-1 pb-3 text-[15px] ${on?'border-[#1976D2] font-semibold text-[#1976D2]':'border-transparent text-slate-700 hover:text-slate-900'}`;
 const byBranch=Object.entries(d.users.reduce((m:Record<string,Member[]>,u)=>{(m[u.branch||'All branches']=m[u.branch||'All branches']||[]).push(u);return m;},{}));
 return <section className='rounded-2xl border border-slate-200 bg-white px-6 pb-6 pt-5'>
  <div className='flex flex-wrap items-center gap-3'>
   <h2 className='text-[26px] font-semibold text-slate-900'>Team</h2><span className='rounded-full bg-slate-100 px-2.5 py-0.5 text-[13px] font-semibold text-slate-600'>{d.users.length}</span>
   <div className='ml-auto flex flex-wrap items-center gap-2.5'>
    <label className='relative'><Search size={16} className='pointer-events-none absolute left-4 top-3 text-slate-400'/><input aria-label='Search by name or email' placeholder='Search by name or email' value={q} onChange={e=>setQ(e.target.value)} className='h-10 w-[250px] rounded-full border border-slate-200 bg-slate-50/60 pl-10 pr-3 text-[14px] outline-none focus:border-[#1976D2] focus:bg-white'/></label>
    <div className='relative'><button type='button' onClick={()=>setFilt(f=>!f)} aria-expanded={filt} className={`inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-[14px] font-semibold ${fRole||fStatus?'border-[#1976D2] text-[#1976D2]':'border-slate-200 text-slate-800 hover:bg-slate-50'}`}><Filter size={15}/>Filter</button>
     {filt&&<div className='absolute right-0 top-12 z-30 w-64 space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xl'>
      <label className='block text-[12.5px] font-semibold text-slate-600'>Role<select value={fRole} onChange={e=>setFRole(e.target.value)} className='mt-1 h-9 w-full rounded-lg border border-slate-200 px-2 text-[14px] font-normal'><option value=''>All roles</option>{usedRoles.map(r=><option key={r} value={r}>{roleName(r)}</option>)}</select></label>
      <label className='block text-[12.5px] font-semibold text-slate-600'>Status<select value={fStatus} onChange={e=>setFStatus(e.target.value)} className='mt-1 h-9 w-full rounded-lg border border-slate-200 px-2 text-[14px] font-normal'><option value=''>Any status</option>{['Active','Pending','Inactive','Suspended'].map(s=><option key={s}>{s}</option>)}</select></label>
      <div className='flex justify-between'><button type='button' onClick={()=>{setFRole('');setFStatus('');}} className='text-[13px] font-semibold text-slate-500 hover:text-slate-800'>Clear</button><button type='button' onClick={()=>setFilt(false)} className='rounded-lg bg-[#1976D2] px-3 py-1.5 text-[13px] font-semibold text-white'>Done</button></div></div>}</div>
    <div role='group' aria-label='Layout' className='inline-flex h-10 overflow-hidden rounded-xl border border-slate-200'>{([['grid',LayoutGrid],['list',List]] as const).map(([k,I])=><button key={k} type='button' aria-label={k==='grid'?'Cards':'List'} aria-pressed={view===k} onClick={()=>setView(k)} className={`grid w-11 place-items-center ${view===k?'bg-slate-100 text-slate-900':'text-slate-500 hover:bg-slate-50'}`}><I size={17}/></button>)}</div>
    {canAdd&&<Link href='/module/users/user-list?new=1' className='inline-flex h-10 items-center gap-2 rounded-xl bg-[#1976D2] px-5 text-[14.5px] font-semibold text-white hover:bg-[#1565C0]'><Plus size={16}/>New Staff Member</Link>}
   </div></div>
  <div className='mt-5 flex flex-wrap items-end gap-6 border-b border-slate-200'>
   {([['people','People'],['roles','Roles'],['teams','Teams'],['visibility','Visibility']] as const).map(([k,l])=><button key={k} type='button' onClick={()=>setSub(k)} className={tabCls(sub===k)}>{l}</button>)}
   <span className='flex-1'/>
   {meta.can('users','view')&&<Link href='/module/users/user-list' className={tabCls(false)}>Onboarding</Link>}
   <Link href='/team/commissions' className={tabCls(false)}>Compensation</Link>
   {meta.can('settings','view')&&<Link href='/module/integrations/general-settings' className={tabCls(false)}>Organisation</Link>}
  </div>

  {sub==='people'&&(!people.length?<p className='py-12 text-center text-[14px] text-slate-500'>No one matches.</p>:view==='grid'
   ?<ul className='mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5'>{people.map(u=>{const st=status(u);return <li key={u.id}><button type='button' onClick={()=>router.push(`/team?user=${u.id}`)} className='relative flex h-full w-full flex-col items-center rounded-2xl border border-slate-200 px-4 pb-3 pt-6 text-center transition hover:border-[#1976D2]/60 hover:shadow-sm'>
     {OWNER.includes(u.role)&&<span className='absolute left-3 top-3 rounded-md bg-[#EEF5FD] px-2 py-0.5 text-[11.5px] font-semibold text-[#1F4E86]'>Owner</span>}
     {d.overrides[u.id]&&<span className='absolute right-3 top-3 rounded-md bg-[#FFF6D6] px-2 py-0.5 text-[11px] font-medium text-[#8A6A00]'>Custom</span>}
     <span className='grid h-[58px] w-[58px] place-items-center rounded-full text-[18px] font-semibold text-white' style={{background:avBg(u.name)}}>{ini(u.name)}</span>
     <span className='mt-3 block w-full truncate text-[15.5px] font-semibold text-slate-900'>{u.name}</span>
     <span className='mt-2.5 inline-flex items-center gap-1.5 text-[14px] text-slate-600'><UserRound size={14} className='text-slate-400'/>{roleName(u.role)}</span>
     <span className='mt-4 flex w-full items-center border-t border-slate-100 pt-3'><span className={`rounded-md px-2 py-0.5 text-[12px] font-semibold ${st==='Active'?'bg-emerald-50 text-emerald-700':st==='Pending'?'bg-amber-50 text-amber-700':'bg-slate-100 text-slate-600'}`}>{st}</span><span className='ml-auto truncate text-[12px] text-slate-400'>{u.branch}</span></span></button></li>;})}</ul>
   :<div className='mt-4 overflow-x-auto'><table className='w-full text-left text-[14px]'><thead><tr className='border-b border-slate-200 text-[12px] uppercase tracking-wide text-slate-500'><th className='py-3 pr-3 font-semibold'>Name</th><th className='pr-3 font-semibold'>Email</th><th className='pr-3 font-semibold'>Role</th><th className='pr-3 font-semibold'>Branch</th><th className='pr-3 font-semibold'>Last sign-in</th><th className='font-semibold'>Status</th></tr></thead>
    <tbody>{people.map(u=><tr key={u.id} onClick={()=>router.push(`/team?user=${u.id}`)} className='cursor-pointer border-b border-slate-100 hover:bg-slate-50'><td className='py-3 pr-3'><span className='flex items-center gap-3'><span className='grid h-8 w-8 place-items-center rounded-full text-[12px] font-semibold text-white' style={{background:avBg(u.name)}}>{ini(u.name)}</span><span className='font-semibold text-slate-900'>{u.name}</span></span></td><td className='pr-3 text-slate-600'>{u.email}</td><td className='pr-3'>{roleName(u.role)}</td><td className='pr-3 text-slate-600'>{u.branch||'—'}</td><td className='pr-3 text-slate-600'>{u.lastLogin?new Date(u.lastLogin).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'Never'}</td><td>{status(u)}</td></tr>)}</tbody></table></div>)}

  {sub==='roles'&&<div className='mt-4 overflow-x-auto rounded-xl border border-slate-200'>
   <table className='w-full min-w-[760px] text-[14px]'><thead className='sticky top-0 bg-white'><tr className='border-b border-slate-200'><th className='w-[300px] px-5 py-4 text-left font-semibold normal-case tracking-normal text-slate-700'>Permissions</th>
    {roleCols.map(r=>{const mem=d.users.filter(u=>u.role===r.roleKey);return <th key={r.id} className='px-4 py-3 text-left align-top font-normal normal-case tracking-normal'><p className='text-[15px] font-semibold text-slate-900'>{roleName(r.roleKey)}</p><p className='mt-1 flex items-center gap-1.5 text-[12.5px] text-slate-500'>{mem[0]&&<span className='grid h-5 w-5 place-items-center rounded-full bg-sky-100 text-[9px] font-bold text-sky-800'>{ini(mem[0].name)}</span>}{mem.length} member{mem.length===1?'':'s'}</p></th>;})}</tr></thead>
    <tbody>{CATS.map(c=><React.Fragment key={c.key}>
     <tr className='border-b border-slate-100 bg-slate-50/50'><td className='px-5 py-3'><button type='button' onClick={()=>setOpen(o=>({...o,[c.key]:!o[c.key]}))} aria-expanded={!!open[c.key]} className='inline-flex items-center gap-2 text-[15px] font-semibold text-slate-900'>{open[c.key]?<ChevronDown size={16}/>:<ChevronRight size={16}/>}{c.label}<span className='rounded-full bg-slate-200/70 px-2 text-[12px] font-semibold text-slate-600'>{c.perms.length}</span></button></td>{roleCols.map(r=><td key={r.id} className='px-4 text-[12.5px] text-slate-500'>{c.perms.filter(p=>has(r.roleKey,p)).length}/{c.perms.length}</td>)}</tr>
     {open[c.key]&&c.perms.map(p=><tr key={c.key+p.area+p.action} className='border-b border-slate-100'><td className='py-3 pl-11 pr-5 text-slate-700'><span className='inline-flex items-center gap-2'>{p.title}<span title={p.desc} className='text-sky-500'><Info size={14}/></span></span></td>
      {roleCols.map(r=>{const v=has(r.roleKey,p);return <td key={r.id} className='px-4'><input type='checkbox' aria-label={`${p.title} for ${roleName(r.roleKey)}`} checked={v} disabled={!d.canManage||busy} onChange={()=>setPend({role:r,p,on:!v})} className='h-[18px] w-[18px] cursor-pointer accent-[#1976D2] disabled:cursor-not-allowed'/></td>;})}</tr>)}
    </React.Fragment>)}</tbody></table>
   {!d.canManage&&<p className='border-t border-slate-100 px-5 py-3 text-[13px] text-slate-500'>Only someone who manages permissions can change roles.</p>}</div>}

  {sub==='teams'&&<div className='mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3'>{byBranch.map(([b,list])=><section key={b} className='rounded-2xl border border-slate-200 p-5'><div className='flex items-center justify-between'><h3 className='text-[16px] font-semibold text-slate-900'>{b}</h3><span className='text-[13px] text-slate-500'>{list.length} member{list.length===1?'':'s'}</span></div>
   <ul className='mt-3 space-y-2'>{list.map(u=><li key={u.id}><Link href={`/team?user=${u.id}`} className='flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-slate-50'><span className='grid h-8 w-8 place-items-center rounded-full text-[12px] font-semibold text-white' style={{background:avBg(u.name)}}>{ini(u.name)}</span><span className='min-w-0 flex-1'><span className='block truncate text-[14px] font-medium text-slate-900'>{u.name}</span><span className='block text-[12px] text-slate-500'>{roleName(u.role)}</span></span></Link></li>)}</ul></section>)}</div>}

  {sub==='visibility'&&<div className='mt-5 space-y-3'><p className='text-[13.5px] text-slate-500'>What each role can open. Change it in Roles.</p>{roleCols.map(r=><div key={r.id} className='rounded-xl border border-slate-200 px-5 py-4'><p className='text-[15px] font-semibold text-slate-900'>{roleName(r.roleKey)}</p>
   <div className='mt-2 flex flex-wrap gap-2'>{CATS.map(c=>{const n=c.perms.filter(p=>has(r.roleKey,p)).length;return <span key={c.key} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] ${n?'bg-[#EEF5FD] text-[#1F4E86]':'bg-slate-100 text-slate-400 line-through'}`}><c.icon size={13}/>{c.label}{n?` · ${n}`:''}</span>;})}</div></div>)}</div>}

  {pend&&<div className='fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4' onClick={()=>!busy&&setPend(null)}><div role='dialog' aria-modal='true' aria-label='Apply Changes' onClick={e=>e.stopPropagation()} className='w-full max-w-[370px] rounded-2xl bg-white p-5 shadow-2xl'>
   <div className='flex items-start justify-between'><h3 className='text-[19px] font-semibold text-slate-900'>Apply Changes</h3><button type='button' aria-label='Close' onClick={()=>setPend(null)} className='rounded-lg p-1 text-slate-500 hover:bg-slate-100'><X size={18}/></button></div>
   <p className='mt-3 flex items-center gap-2.5'><span className={`rounded-md px-2.5 py-1 text-[12.5px] font-semibold ${pend.on?'bg-emerald-50 text-emerald-700':'bg-red-50 text-red-600'}`}>{pend.on?'Allow access':'Remove access'}</span><span className='text-[14.5px] text-slate-700'>{roleName(pend.role.roleKey)}</span></p>
   <p className='mt-4 text-[14px] text-slate-700'>The changes you made to this role will affect teammates.</p>
   <ul className='mt-2 list-disc pl-6 text-[14px] text-slate-700'><li>{pend.on?pend.p.desc:pend.p.desc.replace(/^Will be able/,'Will no longer be able')}</li></ul>
   <div className='mt-6 flex justify-end gap-2.5'><button type='button' onClick={()=>setPend(null)} className='rounded-full border border-slate-200 px-5 py-2.5 text-[14.5px] font-semibold text-slate-800 hover:bg-slate-50'>Cancel</button><button type='button' disabled={busy} onClick={save} className='rounded-full bg-[#1976D2] px-5 py-2.5 text-[14.5px] font-semibold text-white hover:bg-[#1565C0] disabled:opacity-60'>{busy?'Applying…':'Apply Changes'}</button></div></div></div>}
 </section>;
}
