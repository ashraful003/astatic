'use client';
// Home: greeting card, the week / month / year report, recent activity cards, draft notes, helpful resources, courses that need renewing,
// the quarterly review banner and this quarter's numbers. Every figure is read from the clinic database.
// Customize hides or shows sections; the choice is saved on the user's account.
import React from 'react';
import Link from 'next/link';
import {ArrowRight,BarChart3,BookOpen,CalendarDays,Check,Clock3,FilePenLine,LayoutGrid,Lightbulb,ListChecks,Sparkles} from 'lucide-react';
import {fmtDate,money,pretty} from '@/lib/format';
import {useAuth} from '../AuthProvider';
import {useMeta} from '@/lib/meta';
import {useOrg} from '@/lib/org';
import {Badge,Empty,Loading,dateOnly,todayStr,initials,useRows} from './kit';
import {api} from '@/lib/api';
import {WeatherArt,wxName,type Wx} from './weather';
import HomeReport from './HomeReport';

// the clinic's weather, kept between visits to Home for ten minutes (the server keeps its own copy for fifteen)
const WX_TTL=10*60e3;let wxCache:{at:number;w:Wx|null}|null=null;
const wxFresh=()=>!!wxCache&&Date.now()-wxCache.at<WX_TTL;

const greet=()=>{const h=new Date().getHours();return h<12?'Good morning':h<17?'Good afternoon':'Good evening';};
const t12=(s:string)=>{const h=Number(s.slice(11,13)),m=s.slice(14,16);return Number.isNaN(h)?'':`${h%12||12}:${m} ${h<12?'AM':'PM'}`;};
const aTone=(s:string):'good'|'warn'|'bad'|'info'|'neutral'=>['completed','follow_up'].includes(s)?'good':['checked_in','in_progress'].includes(s)?'warn':['cancelled','no_show'].includes(s)?'bad':'info';
const ago=(v:any)=>{const m=Math.floor((Date.now()-new Date(v).getTime())/6e4);if(Number.isNaN(m))return '';return m<1?'just now':m<60?`${m} minute${m===1?'':'s'} ago`:m<1440?`${Math.floor(m/60)} hour${Math.floor(m/60)===1?'':'s'} ago`:m<2880?'a day ago':`${Math.floor(m/1440)} days ago`;};
const ord=(n:number)=>n+(n%100>=11&&n%100<=13?'th':['th','st','nd','rd'][n%10]||'th');
const longDate=(d:Date)=>`${d.toLocaleDateString('en-GB',{weekday:'long'})} • ${ord(d.getDate())} ${d.toLocaleDateString('en-GB',{month:'long'})} ${d.getFullYear()}`;
const qOf=(d:Date)=>Math.floor(d.getMonth()/3);
const qStart=(y:number,q:number)=>`${y}-${String(q*3+1).padStart(2,'0')}-01`;
const SECTIONS=[{key:'greeting',label:'Greeting'},{key:'report',label:'Report (week, month, year)'},{key:'activity',label:'Recent activity'},{key:'drafts',label:'Draft notes'},{key:'resources',label:'Helpful resources'},{key:'renew',label:'Courses that need renewing'},{key:'review',label:'Quarterly review'},{key:'quarter',label:'This quarter'},{key:'today',label:'Today’s appointments'},{key:'tasks',label:'Your activities'}];
const DEFAULT_OFF=['today','tasks'];
const MOD:Record<string,{label:string;color:string}>={leads:{label:'Leads',color:'#E8590C'},patients:{label:'Clients',color:'#1976D2'},invoices:{label:'Money',color:'#2E7D32'},appointments:{label:'Calendar',color:'#7B4BD6'}};

export default function HomePage(){
 const {user,savePrefs}=useAuth();const meta=useMeta();const org=useOrg();const today=todayStr();
 const canAp=meta.can('appointments','view'),canInv=meta.can('invoices','view'),canLead=meta.can('leads','view'),canTask=meta.can('tasks','view'),canEnc=meta.can('encounters','view'),canPt=meta.can('patients','view'),canPk=meta.can('customerpackages','view');
 const [mounted,setMounted]=React.useState(false);const [now,setNow]=React.useState<Date|null>(null);
 React.useEffect(()=>{setMounted(true);setNow(new Date());const t=setInterval(()=>setNow(new Date()),30000);return()=>clearInterval(t);},[]);
 // undefined while it loads; null when weather is off or cannot be had, and then the local time shows instead
 const [wx,setWx]=React.useState<Wx|null|undefined>(()=>wxFresh()?wxCache!.w:undefined);
 React.useEffect(()=>{let live=true;
  const load=()=>{if(wxFresh()){setWx(wxCache!.w);return;}api<{weather:Wx|null}>('/system/weather').then(r=>{wxCache={at:Date.now(),w:r.weather||null};if(live)setWx(wxCache.w);}).catch(()=>{if(live)setWx(null);});};
  load();const t=setInterval(load,WX_TTL);return()=>{live=false;clearInterval(t);};},[]);
 const [custom,setCustom]=React.useState(false);const custRef=React.useRef<HTMLDivElement>(null);
 React.useEffect(()=>{if(!custom)return;const h=(e:MouseEvent)=>{if(custRef.current&&!custRef.current.contains(e.target as Node))setCustom(false);};document.addEventListener('mousedown',h);return()=>document.removeEventListener('mousedown',h);},[custom]);
 const saved=user?.preferences?.homeSections as Record<string,boolean>|undefined;
 const on=(k:string)=>saved&&k in saved?!!saved[k]:!DEFAULT_OFF.includes(k);
 const toggle=(k:string)=>savePrefs({homeSections:{...(saved||{}),[k]:!on(k)}});

 const d=now||new Date();const y=d.getFullYear(),q=qOf(d);const thisQ=qStart(y,q);const lastQ=q===0?qStart(y-1,3):qStart(y,q-1);
 const prevLabel=`Q${q===0?4:q}`;
 const leads=useRows(canLead?'leads':'',{limit:4,sort:'updated_at'});
 const pts=useRows(canPt?'patients':'',{limit:4,sort:'updated_at'});
 const inv=useRows(canInv?'invoices':'',{limit:600});
 const aps=useRows(canAp?'appointments':'',{dateField:'dateTime',from:lastQ,to:today,limit:2000});
 // a doctor's draft notes are the ones they are still writing themselves, not a colleague's on a shared patient
 const drafts=useRows(canEnc?'encounters':'',{status:'draft',limit:5,...(user?.role==='doctor'&&user.name?{where:{doctor:user.name}}:{})});
 const packs=useRows(canPk?'customerpackages':'',{limit:400});
 const tasks=useRows(canTask?'tasks':'',{statuses:['pending','in_progress','overdue'],limit:400});
 const newPts=useRows(canPt?'patients':'',{dateField:'created_at',from:lastQ,to:today,limit:2000});

 const recent=[
  ...leads.rows.map(r=>({id:r.id,key:'leads',name:String(r.payload.name||'Lead'),sub:'Lead · '+(pretty(r.status)||'New').replace(/^./,(c:string)=>c.toUpperCase()),when:r.updated_at,href:'/leads'})),
  ...pts.rows.map(r=>({id:r.id,key:'patients',name:String(r.payload.name||'Client'),sub:'Client card',when:r.updated_at,href:`/module/patients/patient-list?card=appointments&q=${encodeURIComponent(String(r.payload.name||''))}`})),
  ...[...inv.rows].sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at))).slice(0,4).map(r=>({id:r.id,key:'invoices',name:String(r.payload.customer||'Walk-in'),sub:`Invoice ${r.payload.invoiceNo||''}`.trim(),when:r.updated_at,href:'/money?tab=invoices'})),
 ].sort((a,b)=>String(b.when).localeCompare(String(a.when))).slice(0,6);

 const renew=packs.rows.filter(r=>r.status!=='cancelled'&&(Number(r.payload.purchased)||0)>0).map(r=>{const p=r.payload;const used=Number(p.redeemed)||0,total=Number(p.purchased)||0;const exp=dateOnly(p.expiryDate);const soon=!!exp&&exp<=dateOnly(new Date(Date.now()+30*864e5).toISOString());return {r,used,total,exp,need:used>=total||(Number(p.available)||0)<=0||r.status==='expired'||soon};}).filter(x=>x.need).sort((a,b)=>(a.exp||'9').localeCompare(b.exp||'9'));

 const paid=(r:any)=>!['draft','cancelled','refunded'].includes(r.status);
 const sales=(from:string,to:string)=>inv.rows.filter(r=>paid(r)&&dateOnly(r.payload.issueDate)>=from&&dateOnly(r.payload.issueDate)<to).reduce((a,r)=>a+(Number(r.payload.total)||(r.payload.lines||[]).reduce((s:number,l:any)=>s+(Number(l.amount)||0),0)),0);
 const nowSales=sales(thisQ,'9999'),prevSales=sales(lastQ,thisQ);
 const growth=prevSales>0?Math.round((nowSales-prevSales)/prevSales*100):null;
 const qAps=aps.rows.filter(r=>dateOnly(r.payload.dateTime)>=thisQ);const done=qAps.filter(r=>r.status==='completed').length;const closed=qAps.filter(r=>['completed','no_show','cancelled'].includes(r.status)).length;
 const newClients=newPts.rows.filter(r=>dateOnly(r.created_at)>=thisQ).length;

 const sched=aps.rows.filter(r=>dateOnly(r.payload.dateTime)===today&&r.status!=='archived').sort((a,b)=>String(a.payload.dateTime).localeCompare(String(b.payload.dateTime)));
 const mine=tasks.rows.filter(r=>String(r.payload.assignee||'').toLowerCase()===String(user?.name||'').toLowerCase()&&dateOnly(r.payload.dueDate)<=today).sort((a,b)=>String(a.payload.dueDate).localeCompare(String(b.payload.dueDate)));
 const place=String(org.org_address||'').split(/\n|,/).map(s=>s.trim()).filter(Boolean).slice(-2).join(', ');
 const card='rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]';
 const showRight=(on('drafts')&&canEnc)||on('resources');

 return <div className='mx-auto max-w-[1440px]'>
  <div className='mb-5 flex justify-end'><div ref={custRef} className='relative'>
   <button type='button' onClick={()=>setCustom(c=>!c)} aria-expanded={custom} className='inline-flex h-10 items-center gap-2 rounded-full bg-[#141B34] px-4 text-[14px] font-semibold text-white hover:bg-[#1F2847]'><LayoutGrid size={16}/>Customize</button>
   {custom&&<div className='absolute right-0 top-12 z-30 w-[260px] rounded-xl border border-slate-200 bg-white p-2 shadow-xl'><p className='px-2 pb-1.5 pt-1 text-[12px] font-semibold uppercase tracking-wide text-slate-500'>Show on Home</p>
    {SECTIONS.map(s=><button key={s.key} type='button' onClick={()=>toggle(s.key)} className='flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-[14px] text-slate-700 hover:bg-slate-50'><span className={`grid h-[18px] w-[18px] place-items-center rounded border ${on(s.key)?'border-[#1976D2] bg-[#1976D2] text-white':'border-slate-300 bg-white'}`}>{on(s.key)&&<Check size={13}/>}</span>{s.label}</button>)}</div>}
  </div></div>

  {/* greeting: who is signed in and today's date on the left; the clinic, local time and a large icon on the right, as in the reference */}
  {on('greeting')&&<section className={`${card} mb-5 flex items-center gap-5 px-8 py-7`}>
   <span className='relative shrink-0'><span className='grid h-[62px] w-[62px] place-items-center rounded-full bg-gradient-to-br from-[#1976D2] to-[#5B3FD6] text-[20px] font-semibold text-white'>{mounted?initials(String(user?.name||'')):''}</span><span className='absolute bottom-0 right-0 h-[18px] w-[18px] rounded-full border-[3px] border-white bg-emerald-500' aria-label='Online'/></span>
   <div className='min-w-0 flex-1'><p className='text-[15px] text-slate-500'>{mounted?greet():'Welcome'},</p><h2 className='truncate text-[24px] font-semibold leading-tight text-slate-900'>{mounted?user?.name:''}</h2><p className='mt-0.5 min-h-[20px] text-[14.5px] font-semibold text-[#1976D2]'>{now?longDate(now):''}</p></div>
   {/* the weather where the clinic is, as in the reference; the local time when there is no weather to show */}
   <div className='hidden items-center gap-5 border-l border-slate-200 pl-8 text-right sm:flex' title={wx&&now?`Local time ${now.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}`:undefined}>
    <div><p className='text-[14px] font-medium text-slate-700'>{wx?wx.place:place||org.org_name||'Your clinic'}</p>
     <p className='text-[13px] text-slate-500'>{wx?wxName(wx.code,wx.isDay):'Local time'}</p>
     <p className='text-[27px] font-semibold leading-tight tabular-nums text-slate-900'>{wx?`${Math.round(wx.temperature)}°C`:now?now.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):''}</p></div>
    {wx?<WeatherArt code={wx.code} isDay={wx.isDay} size={58}/>:<Clock3 size={46} strokeWidth={1.5} className='text-sky-300'/>}</div>
  </section>}

  {on('report')&&<HomeReport/>}

  {(on('activity')||showRight)&&<div className={`mb-5 grid gap-5 ${on('activity')&&showRight?'lg:grid-cols-[1fr_320px]':''}`}>
   {on('activity')&&<section className={`${card} p-5`}><h3 className='mb-4 text-[16px] font-semibold text-slate-900'>Recent activity</h3>
    {(leads.loading||pts.loading||inv.loading)&&!recent.length?<Loading rows={3}/>:!recent.length?<Empty title='No activity yet' sub='Clients, leads and sales you work on show up here.'/>
    :<div className='grid gap-3 sm:grid-cols-2'>{recent.map(x=>{const m=MOD[x.key];return <Link key={x.key+x.id} href={x.href} className='flex min-h-[88px] gap-3.5 rounded-xl border border-slate-200/80 bg-white px-4 py-4 transition hover:border-[#1976D2]/40 hover:shadow-[0_2px_8px_rgba(15,23,42,0.06)]'>
     <span className='grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sky-50 text-[13px] font-semibold text-[#1F3B5B]'>{x.key==='invoices'?<BarChart3 size={17} className='text-[#1976D2]'/>:initials(x.name)}</span>
     <span className='min-w-0'><span className='block truncate text-[15px] font-semibold text-slate-900'>{x.name}</span><span className='block truncate text-[13px] text-slate-500'>{x.sub}</span><span className='mt-1 block text-[12.5px]'><span className='font-semibold' style={{color:m.color}}>{m.label}</span><span className='text-slate-400'> • {ago(x.when)}</span></span></span></Link>;})}</div>}
   </section>}
   {showRight&&<div className='space-y-5'>
    {on('drafts')&&canEnc&&<section className={`${card} p-5`}><h3 className='mb-2 inline-flex items-center gap-2 text-[14px] font-semibold uppercase tracking-wide text-slate-800'><span className='grid h-7 w-7 place-items-center rounded-md bg-violet-50 text-violet-500'><FilePenLine size={15}/></span>Draft notes</h3>
     {drafts.loading?<Loading rows={2}/>:!drafts.rows.length?<p className='text-[13px] leading-5 text-slate-500'>No drafts. Treatment notes you save as a draft show up here.</p>
     :<ul className='divide-y divide-slate-100'>{drafts.rows.map(r=><li key={r.id}><Link href={`/module/encounters/consultation?q=${encodeURIComponent(String(r.payload.patient||''))}`} className='block py-2'><span className='block truncate text-[13.5px] font-medium text-slate-900'>{r.payload.patient}</span><span className='block text-[12px] text-slate-500'>{r.payload.doctor} · {r.payload.visitDate?fmtDate(r.payload.visitDate):'no date'}</span></Link></li>)}</ul>}</section>}
    {on('resources')&&<section className={`${card} p-5`}><div className='mb-3 flex items-center justify-between'><h3 className='text-[14px] font-semibold uppercase tracking-wide text-slate-800'>Helpful resources</h3><Link href='/help' className='text-[13px] font-semibold text-[#1976D2] hover:underline'>Help center</Link></div>
     {[{t:'Knowledge Base',k:'Guides',s:'Step-by-step articles & how-tos',I:BookOpen,bg:'bg-sky-50 text-[#1976D2]',h:'/help'},{t:'Submit an idea',k:'Feedback',s:'Help shape what we build next',I:Lightbulb,bg:'bg-amber-50 text-amber-500',h:'/help#contact'}].map(x=><Link key={x.t} href={x.h} className='mb-2.5 flex items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-3 last:mb-0 hover:bg-slate-50'><span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${x.bg}`}><x.I size={17}/></span><span className='min-w-0 flex-1'><span className='block text-[14px] font-semibold text-slate-900'>{x.t}</span><span className='block text-[10.5px] font-semibold uppercase tracking-wide text-slate-400'>{x.k}</span><span className='block truncate text-[12px] text-slate-500'>{x.s}</span></span><ArrowRight size={16} className='text-slate-400'/></Link>)}</section>}
   </div>}
  </div>}

  {on('renew')&&canPk&&<section className={`${card} mb-4 px-6 py-5`}><div className='mb-2 flex items-center justify-between'><h3 className='text-[15px] font-semibold text-slate-900'>Courses that need renewing</h3><Link href='/module/packages/package-list' className='text-[13px] font-semibold text-[#1976D2] hover:underline'>Packages</Link></div>
   {packs.loading?<Loading rows={3}/>:!renew.length?<p className='py-3 text-[13px] text-slate-500'>Every client course still has sessions left.</p>
   :<ul className='divide-y divide-slate-100'>{renew.slice(0,8).map(({r,used,total,exp})=><li key={r.id}><Link href={canPt?`/module/patients/patient-list?card=packages&q=${encodeURIComponent(String(r.payload.customer||''))}`:`/module/packages/purchase-history?q=${encodeURIComponent(String(r.payload.customer||''))}`} className='flex items-start gap-3 py-3'><span className='w-[3px] self-stretch rounded-full bg-red-500'/><span className='min-w-0 flex-1'><span className='block truncate text-[14px] font-semibold text-slate-900'>{r.payload.customer}</span><span className='block truncate text-[13px] text-slate-500'>{r.payload.package}{r.payload.invoiceNo?` • ${r.payload.invoiceNo}`:''}</span><span className='block text-[12.5px] font-semibold text-red-600'>{used} of {total} visits{exp?` • Expires ${fmtDate(exp)}`:''}</span></span><span className='mt-0.5 rounded-md bg-red-50 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-red-600'>Needs new</span></Link></li>)}</ul>}
   {renew.length>8&&<p className='pt-1 text-[12.5px] text-slate-500'>and {renew.length-8} more</p>}</section>}

  {on('review')&&<section className='relative mb-4 overflow-hidden rounded-2xl bg-[#1E2230] px-6 py-8 text-center text-white'>
   <span className='pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-[#B58BB8]/80'/><span className='pointer-events-none absolute -bottom-24 right-24 h-44 w-44 rounded-full bg-[#B58BB8]/40'/>
   <div className='relative flex flex-col items-center gap-4 sm:flex-row sm:justify-center'><div className='sm:flex-1'><p className='text-[22px] font-semibold'>Your {prevLabel} Quarterly Review is ready!</p><p className='mt-1 text-[13.5px] text-white/80'>Review your personalised clinic performance</p></div>
    <Link href='/analytics' className='relative rounded-xl bg-[#F4511E] px-6 py-3 text-[15px] font-semibold text-white shadow-lg hover:bg-[#E64A19] sm:mr-4'>View now</Link></div></section>}

  {on('quarter')&&<section className='mb-4 flex flex-wrap items-center gap-5 rounded-2xl border border-slate-200/80 bg-gradient-to-r from-[#F5F7FF] to-[#F2EEFF] px-6 py-5'>
   <span className='grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-400 to-[#1976D2] text-white'><Sparkles size={18}/></span>
   <div className='min-w-[220px] flex-1'><p className='font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#1976D2]'>This quarter so far</p><p className='text-[16px] font-semibold text-slate-900'>Look back on how Q{q+1} is going</p><p className='text-[13px] text-slate-500'>Sales, new clients and finished visits compared with {prevLabel}.</p></div>
   <div className='flex gap-7 border-l border-slate-200 pl-6'>
    <div><p className='text-[17px] font-semibold text-slate-900'>{newPts.loading?'…':newClients}</p><p className='text-[12px] text-slate-500'>New clients</p></div>
    {canInv&&<div><p className='text-[17px] font-semibold text-slate-900'>{inv.loading?'…':growth===null?money(nowSales):`${growth>=0?'+':''}${growth}%`}</p><p className='text-[12px] text-slate-500'>{growth===null?'Sales':'Sales vs last quarter'}</p></div>}
    {canAp&&<div><p className='text-[17px] font-semibold text-slate-900'>{aps.loading?'…':closed?`${(done/closed*100).toFixed(2)}%`:'—'}</p><p className='text-[12px] text-slate-500'>Visits completed</p></div>}</div>
   <Link href='/analytics' className='inline-flex items-center gap-2 rounded-full bg-[#1976D2] px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-[#1565C0]'>See reports <ArrowRight size={15}/></Link></section>}

  {(on('today')&&canAp||on('tasks')&&canTask)&&<div className='mb-4 grid gap-4 lg:grid-cols-2'>
   {on('today')&&canAp&&<section className={`${card} p-5`}><div className='mb-3 flex items-center justify-between'><h3 className='inline-flex items-center gap-2 text-[15px] font-semibold text-slate-900'><CalendarDays size={17} className='text-[#1976D2]'/>Today’s appointments</h3><Link href='/module/appointments/calendar' className='text-[13px] font-medium text-[#1976D2] hover:underline'>Open calendar</Link></div>
    {aps.loading?<Loading rows={3}/>:!sched.length?<Empty title='Nothing booked for today' sub='New bookings appear here as they are made.'/>:<ul className='divide-y divide-slate-100'>{sched.slice(0,8).map(r=><li key={r.id} className='flex items-center gap-3 py-2.5'><span className='w-[72px] shrink-0 text-[13px] font-semibold tabular-nums text-slate-800'>{t12(String(r.payload.dateTime))}</span><span className='min-w-0 flex-1'><span className='block truncate text-[14px] font-medium text-slate-900'>{r.payload.customer}</span><span className='block truncate text-[12.5px] text-slate-500'>{r.payload.service||'Appointment'}{r.payload.doctor?` · ${r.payload.doctor}`:''}</span></span><Badge tone={aTone(r.status)}>{pretty(r.status)}</Badge></li>)}</ul>}</section>}
   {on('tasks')&&canTask&&<section className={`${card} p-5`}><div className='mb-3 flex items-center justify-between'><h3 className='inline-flex items-center gap-2 text-[15px] font-semibold text-slate-900'><ListChecks size={17} className='text-[#1976D2]'/>Your activities</h3><Link href='/activities' className='text-[13px] font-medium text-[#1976D2] hover:underline'>See all</Link></div>
    {tasks.loading?<Loading rows={3}/>:!mine.length?<Empty title='You are all caught up' sub='Activities assigned to you that are due show up here.'/>:<ul className='divide-y divide-slate-100'>{mine.slice(0,6).map(r=>{const late=dateOnly(r.payload.dueDate)<today;return <li key={r.id} className='py-2.5'><Link href='/activities' className='block'><span className='block truncate text-[14px] font-medium text-slate-900'>{r.payload.title}</span><span className={`block text-[12.5px] ${late?'text-red-600':'text-slate-500'}`}>{r.payload.type||'Task'} · {late?'overdue since ':'due '}{fmtDate(r.payload.dueDate)}</span></Link></li>;})}</ul>}</section>}
  </div>}
 </div>;
}
