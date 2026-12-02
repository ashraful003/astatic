'use client';
import {useAuth} from './AuthProvider';
import React,{Suspense,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import Shell from './Shell';
import ResourcePage from './resource/ResourcePage';
import ReportCenter from './reports/ReportCenter';
import AppointmentDesk from './resource/AppointmentDesk';
import RxPad from './RxPad';
import StockOverview from './resource/StockOverview';
import {useMeta} from '@/lib/meta';
export default function ModulePage({moduleKey,slug}:{moduleKey:string;slug?:string}){
 const meta=useMeta();const router=useRouter();const {user}=useAuth();const [createTick,setCreateTick]=useState(0);const [deskTick,setDeskTick]=useState(0);
 const mod=meta.modules.find(m=>m.key===moduleKey);const sub=mod?.submodules.find(s=>s.slug===slug)||(slug?undefined:mod?.submodules[0]);
 React.useEffect(()=>{if(mod&&!slug&&mod.submodules[0])router.replace(`/module/${mod.key}/${mod.submodules[0].slug}`)},[mod,slug,router]);
 if(!meta.loaded)return <Shell title='Loading…'><div className='panel text-muted'>{meta.error||'Loading workspace…'}</div></Shell>;
 if(!mod||!sub)return <Shell title='Not found'><div className='panel'>Module or sub-module not found.</div></Shell>;
 return <Shell title={(mod.key==='appointments'&&sub.slug==='calendar')||(mod.key==='products'&&sub.slug==='stock')?sub.label:mod.label}>
  {mod.submodules.length>1&&mod.key!=='patients'&&!(mod.key==='appointments'&&sub.slug==='calendar')&&!(mod.key==='products'&&sub.slug==='stock')&&<nav aria-label='Sub-modules' className='flex gap-1 overflow-x-auto border-b border-slate-200 mb-6 no-print'>{mod.submodules.filter(s=>(mod.key!=='appointments'||sub.slug!=='calendar'||s.slug==='calendar')&&meta.can(s.resource,'view')&&(!s.roles||user?.role==='super_admin'||(!!user&&s.roles.includes(user.role)))).map(s=><Link key={s.slug} href={`/module/${mod.key}/${s.slug}`} aria-current={s.slug===sub.slug?'page':undefined} className={`whitespace-nowrap px-4 py-2.5 text-[13px] border-b-2 -mb-px ${s.slug===sub.slug?'border-gold text-teal font-semibold':'border-transparent text-muted hover:text-teal'}`}>{s.label}</Link>)}</nav>}
  <Suspense fallback={<div className='panel text-muted'>Loading…</div>}>{sub.view==='report'?<ReportCenter key={sub.slug} category={sub.slug}/>:sub.view==='stockoverview'?<StockOverview/>:sub.view==='aptdesk'?<><AppointmentDesk title={sub.label} help={sub.help} onCreate={()=>setCreateTick(t=>t+1)} reloadKey={deskTick}/>{mod.submodules.find(s=>s.slug==='appointment-list')&&<ResourcePage key='embedded-create' mod={mod} sub={mod.submodules.find(s=>s.slug==='appointment-list')!} embed={{open:createTick,onChanged:()=>setDeskTick(t=>t+1)}}/>}</>:sub.view==='rxpad'?<RxPad title={sub.label} help={sub.help}/>:<ResourcePage key={`${mod.key}/${sub.slug}`} mod={mod} sub={sub}/>}</Suspense>
 </Shell>;
}
