'use client';
import {useAuth} from './AuthProvider';
import React,{Suspense,useState} from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {useRouter} from 'next/navigation';
import Shell from './Shell';
const ResourcePage=dynamic(()=>import('./resource/ResourcePage'));
const ReportCenter=dynamic(()=>import('./reports/ReportCenter'));
const AppointmentDesk=dynamic(()=>import('./resource/AppointmentDesk'));
const RxPad=dynamic(()=>import('./RxPad'));
const StockOverview=dynamic(()=>import('./resource/StockOverview'));
import StockTabs,{isStockScreen} from './pabau/StockTabs';
const TransfersPage=dynamic(()=>import('./pabau/stock/TransfersPage'));
const OrdersPage=dynamic(()=>import('./pabau/stock/OrdersPage'));
const BatchesPage=dynamic(()=>import('./pabau/stock/BatchesPage'));
const MovementPage=dynamic(()=>import('./pabau/stock/MovementPage'));
const CUSTOM:Record<string,React.ComponentType>={'products/stock-transfers':TransfersPage,'suppliers/purchase-orders':OrdersPage,'products/batch-expiry':BatchesPage,'products/stock-movement':MovementPage};
import {useMeta} from '@/lib/meta';
const CAL='/module/appointments/calendar';
const CLIENTS='/module/patients/patient-list?card=appointments';
// screens that are not part of the clinic's current design: each one opens the screen that now covers it
const MOVED:Record<string,string>={tasks:'/activities',staff:'/team',
 'leads/distribute':'/leads','leads/follow-ups':'/leads','leads/call-log':'/leads','leads/agent-report':'/analytics','leads/insights':'/analytics',
 'appointments/appointments-report':CAL,'appointments/doctor-schedule':'/team?tab=schedule','appointments/availability':'/team?tab=schedule','appointments/check-in-queue':CAL,
 'patients/patient-report':CLIENTS,'patients/patient-analyze':'/analytics','products/low-stock':'/module/products/stock','products/expiry-alerts':'/module/products/stock','products/product-list':'/module/products/product-list',
 'suppliers/goods-receiving':'/module/suppliers/purchase-orders','suppliers/purchase-history':'/module/suppliers/purchase-orders','invoices/accounts':'/money'};
const STRIP=['services','packages','suppliers','users','integrations','encounters'];
export default function ModulePage({moduleKey,slug}:{moduleKey:string;slug?:string}){
 const meta=useMeta();const router=useRouter();const {user}=useAuth();const [createTick,setCreateTick]=useState(0);const [deskTick,setDeskTick]=useState(0);
 const mod=meta.modules.find(m=>m.key===moduleKey);const sub=mod?.submodules.find(s=>s.slug===slug)||(slug?undefined:mod?.submodules[0]);
 const movedTo=MOVED[`${moduleKey}/${slug||''}`]&&MOVED[`${moduleKey}/${slug||''}`]!==`/module/${moduleKey}/${slug}`?MOVED[`${moduleKey}/${slug||''}`]:MOVED[moduleKey];
 // the Team page needs permission to see users: without it (a doctor, say) the doctor schedule, availability and
 // doctor list open here instead of a page that would only say "no permission"
 const moved=movedTo?.startsWith('/team')&&!meta.can('users','view')?undefined:movedTo;
 React.useEffect(()=>{if(moved)router.replace(moved);},[moved,router]);
 React.useEffect(()=>{if(!moved&&mod&&!slug&&mod.submodules[0])router.replace(`/module/${mod.key}/${mod.submodules[0].slug}`)},[mod,slug,router]);
 if(moved)return <Shell title='Opening…'><div className='panel text-muted'>Opening…</div></Shell>;
 if(!meta.loaded)return <Shell title='Loading…'><div className='panel text-muted'>{meta.error||'Loading workspace…'}</div></Shell>;
 if(!mod||!sub)return <Shell title='Not found'><div className='panel'>Module or sub-module not found.</div></Shell>;
 // the list views check this themselves; the custom screens (stock, orders, transfers, the prescription pad…) showed a
 // raw permission error instead. Reports are left out: the server picks the reports each role may see.
 if(sub.view!=='report'&&!meta.can(sub.resource,'view'))return <Shell title={mod.label}><div className='panel py-16 text-center'><h3 className='font-semibold'>Access denied</h3><p className='mt-1 text-sm text-muted'>Your role ({user?.role}) does not have permission to view {sub.label}.</p></div></Shell>;
 const stock=isStockScreen(mod.key,sub.slug);
 return <Shell title={stock?'Stock':(mod.key==='appointments'&&sub.slug==='calendar')?sub.label:mod.label}>
  {stock&&<StockTabs current={`${mod.key}/${sub.slug}`}/>}
  {mod.submodules.length>1&&STRIP.includes(mod.key)&&!stock&&!(mod.key==='appointments'&&sub.slug==='calendar')&&<nav aria-label='Sub-modules' className='flex gap-1 overflow-x-auto border-b border-slate-200 mb-6 no-print'>{mod.submodules.filter(s=>(mod.key!=='appointments'||sub.slug!=='calendar'||s.slug==='calendar')&&meta.can(s.resource,'view')&&(!s.roles||user?.role==='super_admin'||(!!user&&s.roles.includes(user.role)))).map(s=><Link key={s.slug} href={`/module/${mod.key}/${s.slug}`} aria-current={s.slug===sub.slug?'page':undefined} className={`whitespace-nowrap px-4 py-2.5 text-[13px] border-b-2 -mb-px ${s.slug===sub.slug?'border-gold text-teal font-semibold':'border-transparent text-muted hover:text-teal'}`}>{s.label}</Link>)}</nav>}
  <Suspense fallback={<div className='panel text-muted'>Loading…</div>}>{CUSTOM[`${mod.key}/${sub.slug}`]?React.createElement(CUSTOM[`${mod.key}/${sub.slug}`]):sub.view==='report'?<ReportCenter key={sub.slug} category={sub.slug}/>:sub.view==='stockoverview'?<StockOverview/>:sub.view==='aptdesk'?<><AppointmentDesk title={sub.label} help={sub.help} onCreate={()=>setCreateTick(t=>t+1)} reloadKey={deskTick}/>{mod.submodules.find(s=>s.slug==='appointment-list')&&<ResourcePage key='embedded-create' mod={mod} sub={mod.submodules.find(s=>s.slug==='appointment-list')!} embed={{open:createTick,onChanged:()=>setDeskTick(t=>t+1)}}/>}</>:sub.view==='rxpad'?<RxPad title={sub.label} help={sub.help}/>:<ResourcePage key={`${mod.key}/${sub.slug}`} mod={mod} sub={sub}/>}</Suspense>
 </Shell>;
}
