'use client';
// Service details: everything about one service on a single page — price and margin, how it books,
// who does it and where, how it is selling (appointments and invoices), price history and activity.
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import {Ban,Banknote,Building2,CalendarCheck,CalendarPlus,CheckCircle2,ChevronLeft,Clock,FileText,Globe,History,Layers,Package,Pencil,Power,ShieldCheck,SlidersHorizontal,Sparkles,Stethoscope,TrendingUp,UserRound,Users} from 'lucide-react';
import {api} from '@/lib/api';
import {serviceColour} from '@/lib/serviceColour';
import {money,fmtDate} from '@/lib/format';
import {useMeta,Row} from '@/lib/meta';
import {useToast} from './ui';

const n=(v:any)=>Number(v)||0;
const arr=(v:any):string[]=>Array.isArray(v)?v.map((x:any)=>typeof x==='string'?x:x?.name).filter(Boolean):String(v||'').split(/[,;]/).map(x=>x.trim()).filter(Boolean);
const dur=(m:number)=>!m?'—':m<60?`${m} min`:`${Math.floor(m/60)}h${m%60?` ${m%60}m`:''}`;
const FORMS:Record<string,string>={medical:'Medical questionnaire',treatment:'Treatment consent',procedure:'Procedure consent',photo:'Photo consent',data:'Data & privacy consent'};
const ST:Record<string,[string,string]>={pending:['Pending','bg-slate-100 text-slate-700'],confirmed:['Confirmed','bg-blue-50 text-blue-700'],checked_in:['Checked in','bg-indigo-50 text-indigo-700'],in_progress:['In progress','bg-indigo-50 text-indigo-700'],completed:['Completed','bg-green-50 text-green-700'],follow_up:['Follow-up','bg-teal-50 text-teal-700'],cancelled:['Cancelled','bg-red-50 text-red-700'],rescheduled:['Rescheduled','bg-amber-50 text-amber-800'],no_show:['No-show','bg-red-50 text-red-700']};
const ymd=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

export default function ServiceDetails(){
 const router=useRouter();const sp=useSearchParams();const id=sp.get('id')||'';const meta=useMeta();const toast=useToast();
 const [svc,setSvc]=useState<Row|null>(null);const [err,setErr]=useState('');const [busy,setBusy]=useState(false);const [tab,setTab]=useState<'upcoming'|'recent'>('upcoming');
 const [appts,setAppts]=useState<Row[]>([]);const [invs,setInvs]=useState<Row[]>([]);const [hist,setHist]=useState<Row[]>([]);const [pkgs,setPkgs]=useState<Row[]>([]);
 const load=useCallback(async()=>{if(!id){setErr('No service chosen.');return;}try{
  const r:any=await api(`/modules/services/${id}`);const row:Row=r.data||r;setSvc(row);const name=String(row.payload.name);
  const w=encodeURIComponent(JSON.stringify({service:name}));const q=encodeURIComponent(name);const safe=(p:Promise<any>)=>p.then(x=>(x.data||[]) as Row[]).catch(()=>[] as Row[]);
  const [a,i,h,p]=await Promise.all([meta.can('appointments','view')?safe(api(`/modules/appointments?limit=1000&where=${w}`)):Promise.resolve([]),meta.can('invoices','view')?safe(api(`/modules/invoices?limit=1000&q=${q}`)):Promise.resolve([]),
   safe(api(`/modules/pricehistory?limit=200&where=${w}`)),meta.can('packages','view')?safe(api(`/modules/packages?limit=1000&q=${q}`)):Promise.resolve([])]);
  setAppts(a);setInvs(i);setHist(h);setPkgs(p.filter(x=>x.status!=='archived'&&arr(x.payload.services).some(s=>s.toLowerCase()===name.toLowerCase())));setErr('');
 }catch(e:any){setErr(e.message);}},[id,meta]);
 useEffect(()=>{if(meta.loaded)load();},[load,meta.loaded]);

 const p=svc?.payload||{};const name=String(p.name||'');
 const price=n(p.price),disc=n(p.discountPercent),sell=Math.round(price*(1-Math.min(100,disc)/100)*100)/100,cost=p.costPrice===''||p.costPrice===undefined?null:n(p.costPrice);
 const margin=cost!==null&&sell>0?Math.round((sell-cost)/sell*1000)/10:null;const tax=n(p.taxRate);
 const today=ymd(new Date());const since=ymd(new Date(Date.now()-90*864e5));
 const stats=useMemo(()=>{const last=appts.filter(a=>String(a.payload.dateTime||'').slice(0,10)>=since&&String(a.payload.dateTime||'').slice(0,10)<=today);
  const done=last.filter(a=>['completed','follow_up'].includes(a.status)).length;const noshow=last.filter(a=>a.status==='no_show').length;const cancel=last.filter(a=>a.status==='cancelled').length;
  let revenue=0,sold=0;for(const i of invs){if(['draft','cancelled'].includes(i.status))continue;if(String(i.payload.issueDate||i.created_at).slice(0,10)<since)continue;for(const l of i.payload.lines||[])if(String(l.description||'').toLowerCase()===name.toLowerCase()){revenue+=n(l.amount);sold+=n(l.quantity)||1;}}
  const byDoc=new Map<string,number>();for(const a of last)if(a.payload.doctor)byDoc.set(a.payload.doctor,(byDoc.get(a.payload.doctor)||0)+1);
  return {booked:last.length,done,noshow,cancel,revenue:Math.round(revenue*100)/100,sold,byDoc:[...byDoc.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5)};},[appts,invs,name,since,today]);
 const upcoming=appts.filter(a=>String(a.payload.dateTime||'')>=today&&!['cancelled','no_show','completed','rescheduled'].includes(a.status)).sort((a,b)=>String(a.payload.dateTime).localeCompare(String(b.payload.dateTime)));
 const recent=appts.filter(a=>String(a.payload.dateTime||'').slice(0,10)<today||['completed','cancelled','no_show'].includes(a.status)).sort((a,b)=>String(b.payload.dateTime).localeCompare(String(a.payload.dateTime)));
 const shown=(tab==='upcoming'?upcoming:recent).slice(0,8);

 const act=async(key:'activate'|'deactivate')=>{if(!svc)return;setBusy(true);try{await api(`/modules/services/${svc.id}/actions/${key}`,{method:'POST',body:'{}'});toast.push('ok',key==='activate'?`${name} is active`:`${name} is inactive — it can no longer be booked`);await load();}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const book=()=>router.push(`/module/appointments/appointment-list?new=1&prefill=${encodeURIComponent(JSON.stringify({service:name,duration:n(p.duration)||undefined}))}`);
 const canEdit=meta.can('services','edit');const canBook=meta.can('appointments','create')&&svc?.status==='active';

 const card='rounded-2xl border border-slate-200 bg-white p-6';
 const H=({icon,title,action}:{icon:React.ReactNode;title:string;action?:React.ReactNode})=><div className='mb-4 flex items-center gap-2.5'><span className='grid h-8 w-8 place-items-center rounded-lg bg-[#EEF3F8] text-[#3D5A80]'>{icon}</span><h2 className='text-[16.5px] font-semibold text-slate-900'>{title}</h2>{action&&<span className='ml-auto'>{action}</span>}</div>;
 const KV=({k,v,strong}:{k:string;v:React.ReactNode;strong?:boolean})=><div className='flex items-baseline justify-between gap-4 py-2'><dt className='text-[14px] text-slate-600'>{k}</dt><dd className={`text-right text-[14.5px] tabular-nums ${strong?'font-semibold text-slate-900':'text-slate-800'}`}>{v}</dd></div>;
 const Chips=({items,empty,tone='slate'}:{items:string[];empty:string;tone?:string})=>items.length?<div className='flex flex-wrap gap-2'>{items.map(x=><span key={x} className={`rounded-full px-3 py-1 text-[13.5px] ${tone==='blue'?'bg-[#E3EEF9] text-[#1565C0]':'bg-slate-100 text-slate-700'}`}>{x}</span>)}</div>:<p className='text-[14px] text-slate-500'>{empty}</p>;
 const editLink=(t:string)=>canEdit?<Link href={`/services/new?id=${id}&tab=${t}`} className='inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[13.5px] font-medium text-[#1976D2] hover:bg-[#EEF5FD]'><Pencil size={13}/> Edit</Link>:null;

 if(err)return <div className='rounded-2xl border border-red-100 bg-red-50 px-5 py-4 text-[14.5px] text-red-700'>{err} <Link href='/module/services/service-list' className='ml-2 font-medium underline'>Back to services</Link></div>;
 if(!svc)return <div className='space-y-4'><div className='h-40 animate-pulse rounded-2xl bg-white'/><div className='grid gap-4 lg:grid-cols-3'>{[0,1,2].map(i=><div key={i} className='h-64 animate-pulse rounded-2xl bg-white'/>)}</div></div>;
 const colour=serviceColour(p);const rules=Array.isArray(p.pricingRules)?p.pricingRules:[];const specials=Array.isArray(p.specialPrices)?p.specialPrices:Object.entries(p.branchPrices||{}).map(([k,v])=>({scope:'branch',name:k,price:v}));
 const activity=Array.isArray(p.activity)?p.activity.slice(0,8):[];

 return <div className='space-y-5'>
  <Link href='/module/services/service-list' className='inline-flex items-center gap-1 text-[14px] font-medium text-slate-600 hover:text-slate-900'><ChevronLeft size={16}/> Services</Link>
  <section className='overflow-hidden rounded-2xl border border-slate-200 bg-white'>
   <div className='h-2' style={{background:colour}}/>
   <div className='flex flex-wrap items-start gap-5 p-6'>
    <span className='grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-white' style={{background:colour}}><Sparkles size={28}/></span>
    <div className='min-w-0 flex-1'>
     <div className='flex flex-wrap items-center gap-2'>{p.category&&<span className='rounded-full bg-[#E3EEF9] px-2.5 py-0.5 text-[12.5px] font-medium text-[#1565C0]'>{p.category}</span>}
      <span className={`rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold ${svc.status==='active'?'bg-green-50 text-green-700':'bg-slate-100 text-slate-600'}`}>{svc.status==='active'?'Active':svc.status==='inactive'?'Inactive':svc.status}</span>
      {p.onlineBooking!==false&&<span className='inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[12.5px] text-slate-700'><Globe size={12}/> Online booking</span>}
      {p.requiresConsultation&&<span className='inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[12.5px] text-amber-800'><Stethoscope size={12}/> Consultation first</span>}</div>
     <h1 className='mt-2 text-[26px] font-semibold leading-tight text-slate-900'>{name}</h1>
     <p className='mt-1.5 max-w-3xl text-[14.5px] text-slate-600'>{p.description||'No description yet.'}</p>
     <div className='mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-slate-700'><span className='inline-flex items-center gap-1.5'><Clock size={15} className='text-slate-500'/> {dur(n(p.duration))}{n(p.bufferMinutes)>0&&<span className='text-slate-500'> + {p.bufferMinutes} min {p.extraTimeType==='blocked'?'blocked':'processing'}</span>}</span>
      <span className='inline-flex items-center gap-1.5'><Users size={15} className='text-slate-500'/> {arr(p.doctors).length||'Any'} doctor{arr(p.doctors).length===1?'':'s'}</span>
      <span className='inline-flex items-center gap-1.5'><Building2 size={15} className='text-slate-500'/> {arr(p.branches).length?`${arr(p.branches).length} branch${arr(p.branches).length>1?'es':''}`:'All branches'}</span></div></div>
    <div className='flex flex-col items-end gap-3'>
     <div className='text-right'><p className='text-[28px] font-semibold tabular-nums text-slate-900'>{money(sell)}</p>{disc>0&&<p className='text-[13px] text-slate-500'><s>{money(price)}</s> <span className='font-medium text-red-600'>−{disc}%</span></p>}{tax>0&&<p className='text-[12.5px] text-slate-500'>+ VAT {tax}%</p>}</div>
     <div className='flex flex-wrap justify-end gap-2'>
      {canBook&&<button type='button' onClick={book} className='inline-flex h-10 items-center gap-2 rounded-xl bg-[#1976D2] px-4 text-[14px] font-semibold text-white hover:brightness-110'><CalendarPlus size={16}/> Book</button>}
      {canEdit&&<Link href={`/services/new?id=${id}`} className='inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[14px] font-semibold text-slate-800 hover:bg-slate-50'><Pencil size={15}/> Edit</Link>}
      {canEdit&&(svc.status==='active'?<button type='button' disabled={busy} onClick={()=>act('deactivate')} className='inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[14px] font-medium text-slate-700 hover:border-red-200 hover:text-red-600 disabled:opacity-50'><Power size={15}/> Deactivate</button>
       :svc.status==='inactive'?<button type='button' disabled={busy} onClick={()=>act('activate')} className='inline-flex h-10 items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 text-[14px] font-semibold text-green-700 disabled:opacity-50'><CheckCircle2 size={15}/> Activate</button>:null)}</div></div></div></section>

  <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>{([[<CalendarCheck key='a' size={18}/>,String(stats.booked),'Bookings · last 90 days',`${stats.done} completed`],[<Banknote key='b' size={18}/>,money(stats.revenue),'Revenue · last 90 days',`${stats.sold} sold on invoices`],[<Ban key='c' size={18}/>,stats.booked?`${Math.round((stats.noshow+stats.cancel)/stats.booked*100)}%`:'—','Cancelled or no-show',`${stats.cancel} cancelled · ${stats.noshow} no-show`],[<TrendingUp key='d' size={18}/>,String(upcoming.length),'Upcoming bookings',upcoming[0]?`Next ${fmtDate(String(upcoming[0].payload.dateTime))}`:'None booked']] as [React.ReactNode,string,string,string][]).map(([ic,v,l,s])=>
   <div key={l} className='rounded-2xl border border-slate-200 bg-white px-5 py-4'><div className='flex items-center gap-3'><span className='grid h-10 w-10 place-items-center rounded-full bg-[#EEF3F8] text-[#3D5A80]'>{ic}</span><p className='text-[22px] font-semibold tabular-nums'>{v}</p></div><p className='mt-2 text-[14px] font-medium text-slate-700'>{l}</p><p className='text-[13px] text-slate-500'>{s}</p></div>)}</div>

  <div className='grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]'>
   <div className='space-y-5'>
    <section className={card}><H icon={<CalendarCheck size={16}/>} title='Appointments' action={<div className='inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5' role='tablist' aria-label='Appointments'>{([['upcoming',`Upcoming ${upcoming.length}`],['recent',`Recent ${recent.length}`]] as const).map(([k,l])=><button key={k} type='button' role='tab' aria-selected={tab===k} onClick={()=>setTab(k)} className={`rounded-md px-3 py-1 text-[13px] ${tab===k?'bg-white font-semibold shadow-sm':'text-slate-600'}`}>{l}</button>)}</div>}/>
     {!meta.can('appointments','view')?<p className='text-[14px] text-slate-500'>Your role cannot see appointments.</p>:!shown.length?<p className='rounded-xl bg-slate-50 px-4 py-8 text-center text-[14px] text-slate-500'>{tab==='upcoming'?'Nothing booked for this service yet.':'No past appointments.'}{tab==='upcoming'&&canBook&&<button type='button' onClick={book} className='ml-2 font-medium text-[#1976D2] hover:underline'>Book one</button>}</p>
     :<ul className='divide-y divide-slate-100'>{shown.map(a=>{const s=ST[a.status]||[a.status,'bg-slate-100 text-slate-700'];const dt=String(a.payload.dateTime||'');return <li key={a.id} className='flex items-center gap-4 py-3'>
      <div className='w-16 shrink-0 rounded-xl bg-[#F4F7FA] py-1.5 text-center'><p className='text-[11px] font-semibold uppercase text-slate-500'>{dt?new Date(dt).toLocaleDateString('en-GB',{month:'short'}):''}</p><p className='text-[18px] font-semibold leading-tight'>{dt?new Date(dt).getDate():'—'}</p></div>
      <div className='min-w-0 flex-1'><p className='truncate text-[14.5px] font-semibold text-slate-900'>{a.payload.customer}</p><p className='truncate text-[13px] text-slate-500'>{dt?new Date(dt).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):''} · {a.payload.doctor||'No doctor'}{a.payload.branch?` · ${a.payload.branch}`:''}</p></div>
      <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${s[1]}`}>{s[0]}</span></li>;})}</ul>}
     {(tab==='upcoming'?upcoming:recent).length>8&&<Link href={`/module/appointments/appointment-list?q=${encodeURIComponent(name)}`} className='mt-3 inline-block text-[13.5px] font-medium text-[#1976D2] hover:underline'>See all {(tab==='upcoming'?upcoming:recent).length} appointments</Link>}</section>

    <div className='grid gap-5 lg:grid-cols-2'>
     <section className={card}><H icon={<FileText size={16}/>} title='Before the treatment' action={editLink('general')}/>
      <p className='text-[13px] font-semibold uppercase tracking-wider text-slate-500'>Preparation</p><p className='mt-1 whitespace-pre-line text-[14.5px] text-slate-700'>{p.preparation||'No preparation instructions.'}</p>
      <p className='mt-4 text-[13px] font-semibold uppercase tracking-wider text-slate-500'>Forms required</p><div className='mt-2'><Chips items={arr(p.requiredForms).map(k=>FORMS[k]||k)} empty='No forms required.' tone='blue'/></div></section>
     <section className={card}><H icon={<ShieldCheck size={16}/>} title='Restrictions' action={editLink('restrictions')}/>
      <dl className='divide-y divide-slate-100'><KV k='Minimum age' v={n(p.minAge)?`${p.minAge}+`:'No limit'}/><KV k='Available to' v={p.genderRestriction==='female'?'Female clients':p.genderRestriction==='male'?'Male clients':'Everyone'}/><KV k='Max bookings per day' v={n(p.maxPerDay)||'No limit'}/><KV k='Days between treatments' v={n(p.minDaysBetween)||'No minimum'}/><KV k='Consultation first' v={p.requiresConsultation?'Required':'Not needed'}/></dl></section></div>

    <section className={card}><H icon={<History size={16}/>} title='Price history & activity'/>
     {!hist.length&&!activity.length?<p className='text-[14px] text-slate-500'>No changes recorded yet.</p>:<ol className='relative space-y-4 border-l border-slate-200 pl-5'>
      {hist.sort((a,b)=>String(b.payload.effectiveFrom).localeCompare(String(a.payload.effectiveFrom))).slice(0,5).map(h=><li key={h.id} className='relative'><span className='absolute -left-[26px] top-1 h-3 w-3 rounded-full border-2 border-white bg-[#1976D2]'/><p className='text-[14.5px] font-medium'>Price {money(h.payload.oldPrice)} → {money(h.payload.newPrice)} <span className={`ml-1 rounded-full px-2 py-px text-[11.5px] ${h.status==='scheduled'?'bg-amber-50 text-amber-800':'bg-slate-100 text-slate-600'}`}>{h.status==='scheduled'?'Scheduled':'Applied'}</span></p><p className='text-[13px] text-slate-500'>From {fmtDate(h.payload.effectiveFrom)}{h.payload.changedBy?` · ${h.payload.changedBy}`:''}{h.payload.reason?` · ${h.payload.reason}`:''}</p></li>)}
      {activity.map((a:any,i:number)=><li key={i} className='relative'><span className='absolute -left-[26px] top-1 h-3 w-3 rounded-full border-2 border-white bg-slate-300'/><p className='text-[14.5px] font-medium'>{a.action}{a.note?<span className='font-normal text-slate-600'> — {a.note}</span>:''}</p><p className='text-[13px] text-slate-500'>{fmtDate(a.at)}{a.by?` · ${String(a.by).replace(/@.*/,'')}`:''}</p></li>)}</ol>}</section>
   </div>

   <aside className='space-y-5'>
    <section className={card}><H icon={<Banknote size={16}/>} title='Pricing' action={editLink('pricing')}/>
     <dl className='divide-y divide-slate-100'><KV k='Default price' v={money(price)}/>{disc>0&&<KV k={`Standing discount (${disc}%)`} v={`− ${money(price-sell)}`}/>}<KV k='Sells at' v={money(sell)} strong/>
      <KV k='Tax' v={tax?`VAT ${tax}% · ${money(Math.round(sell*tax)/100)}`:'No tax'}/><KV k='Cost price' v={cost===null?'Not set':money(cost)}/>
      {margin!==null&&<KV k='Margin' v={<span className={margin<0?'text-red-600':'text-green-700'}>{money(sell-(cost||0))} · {margin}%</span>}/>}
      {n(p.depositPercent)>0&&<KV k='Deposit to book' v={`${p.depositPercent}% · ${money(Math.round(sell*n(p.depositPercent))/100)}`}/>}</dl>
     {specials.length>0&&<><p className='mt-4 text-[13px] font-semibold uppercase tracking-wider text-slate-500'>Special prices</p><ul className='mt-2 space-y-1.5'>{specials.map((s:any,i:number)=><li key={i} className='flex items-center justify-between rounded-lg bg-[#F8FAFC] px-3 py-2 text-[14px]'><span className='inline-flex items-center gap-2'>{s.scope==='doctor'?<UserRound size={14} className='text-slate-500'/>:<Building2 size={14} className='text-slate-500'/>}{s.name}</span><b className='tabular-nums'>{money(s.price)}</b></li>)}</ul></>}
     {rules.length>0&&<><p className='mt-4 flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-wider text-slate-500'><SlidersHorizontal size={13}/> Pricing rules</p><ul className='mt-2 space-y-1.5'>{rules.map((r:any,i:number)=>{const c=n(r.change);const after=r.kind==='fixed'?price+c:price*(1+c/100);return <li key={i} className='rounded-lg bg-[#F8FAFC] px-3 py-2 text-[14px]'><div className='flex justify-between gap-2'><span className='font-medium'>{r.name}</span><b className='tabular-nums'>{money(Math.max(0,Math.round(after*100)/100))}</b></div><p className='text-[12.5px] text-slate-500'>{(r.days||[]).join(', ')||'Every day'}{r.from||r.to?` · ${r.from||'open'}–${r.to||'close'}`:''} · {r.kind==='fixed'?`${c>0?'+':''}${money(c)}`:`${c>0?'+':''}${c}%`}</p></li>;})}</ul></>}</section>

    <section className={card}><H icon={<Users size={16}/>} title='Team & locations' action={editLink('assign')}/>
     <p className='text-[13px] font-semibold uppercase tracking-wider text-slate-500'>Doctors</p><div className='mt-2'><Chips items={arr(p.doctors)} empty='Any doctor can be booked.'/></div>
     <p className='mt-4 text-[13px] font-semibold uppercase tracking-wider text-slate-500'>Branches</p><div className='mt-2'><Chips items={arr(p.branches)} empty='Offered at every branch.'/></div>
     {stats.byDoc.length>0&&<><p className='mt-4 text-[13px] font-semibold uppercase tracking-wider text-slate-500'>Most booked with · 90 days</p><ul className='mt-2 space-y-2'>{stats.byDoc.map(([d,c])=><li key={d} className='text-[14px]'><div className='flex justify-between'><span>{d}</span><span className='tabular-nums text-slate-600'>{c}</span></div><span className='mt-1 block h-1.5 overflow-hidden rounded-full bg-[#E3ECF5]'><span className='block h-full rounded-full bg-[#1976D2]' style={{width:`${c/stats.byDoc[0][1]*100}%`}}/></span></li>)}</ul></>}</section>

    <section className={card}><H icon={<Globe size={16}/>} title='Online booking' action={editLink('online')}/>
     <dl className='divide-y divide-slate-100'><KV k='Bookable online' v={p.onlineBooking!==false?'Yes':'No'}/>{p.onlineBooking!==false&&<><KV k='Shown as' v={p.onlineName||name}/><KV k='Minimum notice' v={n(p.minNoticeHours)?`${p.minNoticeHours} hours`:'Any time'}/></>}</dl>
     {p.onlineNotes&&<p className='mt-3 rounded-lg bg-[#F8FAFC] px-3 py-2 text-[13.5px] text-slate-600'>{p.onlineNotes}</p>}</section>

    <section className={card}><H icon={<Layers size={16}/>} title='Addons & packages' action={editLink('addons')}/>
     <p className='text-[13px] font-semibold uppercase tracking-wider text-slate-500'>Addons</p><div className='mt-2'><Chips items={arr(p.addons)} empty='No addons.'/></div>
     <p className='mt-4 text-[13px] font-semibold uppercase tracking-wider text-slate-500'>In packages</p>
     {pkgs.length?<ul className='mt-2 space-y-1.5'>{pkgs.map(k=><li key={k.id}><Link href={`/packages/new?id=${k.id}`} className='flex items-center justify-between rounded-lg bg-[#F8FAFC] px-3 py-2 text-[14px] hover:bg-[#EEF5FD]'><span className='inline-flex items-center gap-2'><Package size={14} className='text-slate-500'/>{k.payload.name}</span><span className='tabular-nums text-slate-600'>{k.payload.sessions}× · {money(k.payload.price)}</span></Link></li>)}</ul>:<p className='mt-1 text-[14px] text-slate-500'>Not part of any package.</p>}</section>
   </aside>
  </div>
 </div>;
}
