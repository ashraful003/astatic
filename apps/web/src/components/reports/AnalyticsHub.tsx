'use client';
// Analytics → All Reports (Pabau-style): report library with categories, favourites, folders,
// shared and personal custom reports, export history, and a custom report builder.
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {Calendar,CalendarClock,Check,Clock,Pause,Send,Download,Filter,Folder,FolderPlus,MoreHorizontal,Pencil,Play,Plus,Save,Search,Share2,Star,Trash2,Wand2,X} from 'lucide-react';
import {api} from '@/lib/api';
import {money,fmtDate,downloadCsv} from '@/lib/format';
import {useToast} from '../ui';

type Field={key:string;label:string;type:string;options:string[]};
type Source={key:string;label:string;fields:Field[]};
type Spec={source:string;fields:string[];filters:{field:string;op:string;value:string}[];range:{preset?:string;from?:string;to?:string}};
type Custom={ref:string;id:string;title:string;desc:string;source:string;owner:string;share:string;mine:boolean;updatedAt:string;spec:Spec};
type Std={ref:string;key:string;title:string;desc:string;cat:string;catLabel:string;section?:string;href?:string;isNew?:boolean};
type Data={categories:{key:string;label:string;count:number}[];reports:Std[];featured:string[];recent:string[];mine:Custom[];shared:Custom[];favourites:string[];folders:{id:string;name:string;items:string[]}[];exports:{id:string;report:string;title:string;format:string;rows:number;at:string}[];sources:Source[]};
type Item={ref:string;title:string;desc:string;tag:string;owner?:string;custom?:Custom;std?:Std};
type View='all'|'shared'|'favs'|'mine'|'scheduled'|'exports'|string;
type Sched={id:string;status:string;report:string;title:string;frequency:string;sendTime:string;recipients:string[];ownerName:string;nextRun:string;lastSentAt:string;lastResult:string;lastOk?:boolean};

const RANGES:[string,string][]=[['today','Today'],['7d','Last 7 days'],['30d','Last 30 days'],['90d','Last 90 days'],['month','This month'],['year','This year'],['all','All time'],['custom','Custom dates']];
const OPS:[string,string][]=[['is','is'],['is_not','is not'],['contains','contains'],['gt','greater than'],['lt','less than'],['empty','is empty'],['not_empty','is not empty']];
const rangeLabel=(r:Spec['range'])=>r.preset&&r.preset!=='custom'?RANGES.find(x=>x[0]===r.preset)?.[1]||'Last 90 days':r.from||r.to?`${r.from?fmtDate(r.from):'…'} – ${r.to?fmtDate(r.to):'today'}`:'Last 90 days';
const cellOf=(t:string,v:any)=>v===''||v===null||v===undefined?'—':t==='money'?money(v):t==='date'?fmtDate(String(v).slice(0,10)):String(v);

export default function AnalyticsHub(){
 const router=useRouter();const toast=useToast();
 const [d,setD]=useState<Data|null>(null);const [err,setErr]=useState('');
 const [view,setView]=useState<View>('all');const [chip,setChip]=useState('featured');const [q,setQ]=useState('');
 const [menu,setMenu]=useState('');const [newFolder,setNewFolder]=useState<string|null>(null);const [rename,setRename]=useState<{id:string;name:string}|null>(null);
 const [builder,setBuilder]=useState<{spec?:Spec;id?:string;name?:string;desc?:string;share?:string;run?:boolean}|null>(null);
 const [confirm,setConfirm]=useState<{title:string;body:string;go:()=>Promise<void>}|null>(null);
 const [sched,setSched]=useState<Sched[]>([]);const [sForm,setSForm]=useState<{id?:string;report:string;frequency:string;sendTime:string;recipients:string}|null>(null);const [sBusy,setSBusy]=useState(false);
 const load=useCallback(async()=>{try{setD(await api<Data>('/system/analytics'));setErr('');}catch(e:any){setErr(e.message);}api<Sched[]>('/system/analytics/scheduled').then(setSched).catch(()=>{});},[]);
 useEffect(()=>{load();},[load]);
 useEffect(()=>{const c=()=>setMenu('');window.addEventListener('click',c);return()=>window.removeEventListener('click',c);},[]);
 const stdItem=(r:Std):Item=>({ref:r.ref,title:r.title,desc:r.desc,tag:r.catLabel,std:r});
 const canBuild=!!d?.sources.length;// a role with no source to build from (a nurse) is not offered the builder
 const cusItem=(c:Custom):Item=>({ref:c.ref,title:c.title,desc:c.desc||`Custom report on ${d?.sources.find(s=>s.key===c.source)?.label||c.source}`,tag:'Custom',owner:c.mine?'':c.owner,custom:c});
 const byRef=useMemo(()=>{const m=new Map<string,Item>();if(d){d.reports.forEach(r=>m.set(r.ref,stdItem(r)));[...d.mine,...d.shared].forEach(c=>m.set(c.ref,cusItem(c)));}return m;},[d]);// eslint-disable-line react-hooks/exhaustive-deps
 const total=d?d.reports.length+d.mine.length+d.shared.length:0;
 const folder=view.startsWith('folder:')?d?.folders.find(f=>f.id===view.slice(7)):undefined;
 const items=useMemo(()=>{if(!d)return [];let list:Item[]=[];
  if(view==='all'){list=chip==='featured'?d.featured.map(r=>byRef.get(r)!).filter(Boolean):chip==='custom'?[...d.mine,...d.shared].map(cusItem):chip==='all'?[...byRef.values()]:d.reports.filter(r=>r.cat===chip).map(stdItem);}
  else if(view==='shared')list=d.shared.map(cusItem);else if(view==='mine')list=d.mine.map(cusItem);
  else if(view==='favs')list=d.favourites.map(r=>byRef.get(r)!).filter(Boolean);else if(folder)list=folder.items.map(r=>byRef.get(r)!).filter(Boolean);
  const w=q.trim().toLowerCase();if(w)list=(view==='all'?[...byRef.values()]:list).filter(i=>`${i.title} ${i.desc} ${i.tag}`.toLowerCase().includes(w));
  return list;},[d,view,chip,q,byRef,folder]);// eslint-disable-line react-hooks/exhaustive-deps
 const isFav=(ref:string)=>!!d?.favourites.includes(ref);
 const catView=view==='all'&&!q&&!['featured','custom','all'].includes(chip);
 const sections:[string,Item[]][]=catView?[...new Set(items.map(i=>i.std?.section||'Reports'))].map(o=>[o,items.filter(i=>(i.std?.section||'Reports')===o)] as [string,Item[]])
  :[[q?`Results for “${q}”`:view==='all'?(chip==='featured'?'Featured':chip==='custom'?'Custom reports':'All reports'):view==='shared'?'Shared with me':view==='favs'?'Favourites':view==='mine'?'My reports':(folder?.name||'Folder'),items]];
 const showTag=!catView;
 // reports without their own description get one from their title
 const many=(w:string)=>/(appointment|sale|lead|invoice|payment|purchase|expense|refund|visit)$/i.test(w)?`${w}s`:w;
 const describe=(t:string)=>{const base=t.replace(/\s*report$/i,'').trim();const low=base.charAt(0).toLowerCase()+base.slice(1);
  let m=/^(.+?)-wise (.+)$/i.exec(base);if(m)return `${many(m[2])} split by ${m[1].toLowerCase()}, with totals for the period.`;
  m=/^(.+?) by (.+)$/i.exec(base);if(m)return `${m[1]} broken down by ${m[2].toLowerCase()}.`;
  m=/^(daily|weekly|monthly|yearly)\s+(.+)$/i.exec(base);if(m)return `${many(m[2])} ${({daily:'day by day',weekly:'week by week',monthly:'month by month',yearly:'year by year'} as any)[m[1].toLowerCase()]}, so you can spot busy and quiet periods.`;
  if(/cancel/i.test(base))return 'Every cancellation in the period, with the reason and who it was with.';
  if(/no.?show/i.test(base))return 'Patients who did not turn up, so you can follow up and rebook.';
  if(/complet/i.test(base))return 'Visits that were completed, by doctor and service.';
  if(/utili[sz]/i.test(base))return 'How much of the available time was booked — by doctor and day.';
  if(/overdue|expir|upcoming/i.test(base))return `${base} — what needs attention next.`;
  if(/top|popular|least/i.test(base))return `${base}, ranked for the period.`;
  return `Everything about ${low} for the dates you choose.`;};
 // a small chart mark per report (Pabau shows one beside every report)
 const bars=(ref:string)=>{let h=0;for(const c of ref)h=(h*31+c.charCodeAt(0))>>>0;const n=3+(h%2);return Array.from({length:n},()=>14);};
 const call=async(fn:()=>Promise<any>,ok?:string)=>{try{await fn();if(ok)toast.push('ok',ok);await load();}catch(e:any){toast.push('err',e.message);}};
 const fav=(ref:string)=>call(()=>api('/system/analytics/favourites',{method:'POST',body:JSON.stringify({report:ref})}));
 const recent=(d?.recent||[]).map(r=>byRef.get(r)!).filter(Boolean);
 const open=(i:Item)=>{void api('/system/analytics/views',{method:'POST',body:JSON.stringify({report:i.ref})}).catch(()=>{});
  if(i.std?.href)router.push(i.std.href);else if(i.std)router.push(`/module/reports/reports?r=${i.std.key}`);else if(i.custom)setBuilder({spec:i.custom.spec,id:i.custom.mine?i.custom.id:undefined,name:i.custom.title,desc:i.custom.desc,share:i.custom.share,run:true});};
 const nav:[View,string,number][]=d?[['all','All Reports',total],['shared','Shared with me',d.shared.length],['favs','Favourites',d.favourites.length],['mine','My reports',d.mine.length],['scheduled','Scheduled reports',sched.length],['exports','Exports',d.exports.length]]:[];
 const heading=view==='all'?'All Reports':view==='shared'?'Shared with me':view==='favs'?'Favourites':view==='mine'?'My reports':view==='scheduled'?'Scheduled reports':view==='exports'?'Exports':folder?.name||'Folder';
 const saveSched=async()=>{if(!sForm)return;setSBusy(true);try{const body=JSON.stringify({...sForm,recipients:sForm.recipients.split(/[,;\s]+/).filter(Boolean)});
  if(sForm.id)await api(`/system/analytics/scheduled/${sForm.id}`,{method:'PATCH',body});else await api('/system/analytics/scheduled',{method:'POST',body});
  toast.push('ok',sForm.id?'Schedule updated':'Report scheduled');setSForm(null);await load();}catch(e:any){toast.push('err',e.message);}finally{setSBusy(false);}};
 const sendSched=async(x:Sched)=>{try{const o:any=await api(`/system/analytics/scheduled/${x.id}/send`,{method:'POST',body:'{}'});toast.push(o.ok?'ok':'err',o.result);await load();}catch(e:any){toast.push('err',e.message);}};
 const saveFolder=async()=>{const nm=(newFolder||'').trim();if(!nm){setNewFolder(null);return;}try{const f:any=await api('/system/analytics/folders',{method:'POST',body:JSON.stringify({name:nm})});setNewFolder(null);await load();setView(`folder:${f.id}`);toast.push('ok',`Folder “${nm}” created`);}catch(e:any){toast.push('err',e.message);}};

 return <div className='-mx-1 grid gap-5 lg:grid-cols-[250px_1fr]'>
  <aside className='h-fit rounded-2xl border border-slate-200 bg-white p-3 lg:sticky lg:top-4' aria-label='Analytics sections'>
   <h2 className='px-4 pb-3 pt-2 text-[20px] font-semibold text-slate-900'>Analytics</h2>
   <ul className='space-y-1'>{nav.map(([k,l,n])=><li key={k}><button type='button' aria-current={view===k?'page':undefined} onClick={()=>{setView(k);setQ('');}} className={`relative flex w-full items-center justify-between rounded-lg px-4 py-3 text-left text-[15px] ${view===k?'bg-[#EAF2FC] font-semibold text-[#1565C0]':'text-slate-800 hover:bg-slate-50'}`}>{view===k&&<span className='absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#1976D2]'/>}{l}<span className={`rounded-full px-2 py-px text-[12px] font-semibold tabular-nums ${view===k?'bg-white text-[#1565C0]':'bg-slate-100 text-slate-500'}`}>{n}</span></button></li>)}
   </ul>
   <p className='mt-6 px-4 text-[12px] font-semibold uppercase tracking-[.18em] text-slate-600'>Folders</p>
   <ul className='mt-2 space-y-1'>{(d?.folders||[]).map(f=><li key={f.id} className='group relative'>
    {rename?.id===f.id?<form onSubmit={e=>{e.preventDefault();const nm=rename.name.trim();setRename(null);if(nm&&nm!==f.name)call(()=>api(`/system/analytics/folders/${f.id}`,{method:'PATCH',body:JSON.stringify({name:nm})}),'Folder renamed');}} className='px-1'><input autoFocus aria-label='Folder name' className='h-9 w-full rounded-md border border-slate-300 px-2 text-[14px]' value={rename.name} onChange={e=>setRename({...rename,name:e.target.value})} onBlur={e=>e.currentTarget.form?.requestSubmit()}/></form>
    :<button type='button' aria-current={view===`folder:${f.id}`?'page':undefined} onClick={()=>{setView(`folder:${f.id}`);setQ('');}} className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 pr-16 text-left text-[14px] ${view===`folder:${f.id}`?'bg-[#EEF5FD] font-semibold text-[#1976D2]':'text-slate-700 hover:bg-slate-50'}`}><Folder size={15} className='shrink-0'/><span className='truncate'>{f.name}</span><span className='ml-auto rounded-full bg-slate-100 px-2 text-[11.5px] text-slate-500'>{f.items.length}</span></button>}
    {rename?.id!==f.id&&<span className='absolute right-9 top-1.5 hidden gap-0.5 group-hover:flex group-focus-within:flex touch:flex'><button type='button' aria-label={`Rename ${f.name}`} onClick={()=>setRename({id:f.id,name:f.name})} className='grid h-7 w-7 place-items-center rounded text-slate-400 hover:bg-white hover:text-slate-700'><Pencil size={13}/></button><button type='button' aria-label={`Delete ${f.name}`} onClick={()=>setConfirm({title:`Delete folder “${f.name}”?`,body:'The reports inside stay in All Reports. Only the folder is removed.',go:async()=>{await call(()=>api(`/system/analytics/folders/${f.id}`,{method:'DELETE'}),'Folder deleted');if(view===`folder:${f.id}`)setView('all');}})} className='grid h-7 w-7 place-items-center rounded text-slate-400 hover:bg-white hover:text-red-600'><Trash2 size={13}/></button></span>}</li>)}</ul>
   {newFolder!==null?<form onSubmit={e=>{e.preventDefault();saveFolder();}} className='mt-2 flex gap-1 px-1'><input autoFocus aria-label='New folder name' placeholder='Folder name' className='h-9 min-w-0 flex-1 rounded-md border border-slate-300 px-2 text-[14px]' value={newFolder} onChange={e=>setNewFolder(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setNewFolder(null);}}/><button type='submit' aria-label='Create folder' className='grid h-9 w-9 place-items-center rounded-md bg-[#1976D2] text-white'><Check size={15}/></button></form>
   :<button type='button' onClick={()=>setNewFolder('')} className='mt-2 flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-[14px] font-medium text-slate-700 hover:bg-slate-50'><Plus size={15}/> Create Folder</button>}
  </aside>

  <section className='min-w-0'>
   <div className='flex flex-wrap items-end justify-between gap-3'>
    <div><p className='text-[12px] font-medium uppercase tracking-[.16em] text-slate-500'>Analytics / {view==='all'?'Reports':heading}</p><h2 className='text-[30px] font-semibold tracking-tight text-slate-900'>{heading}</h2></div>
    {canBuild&&<button type='button' onClick={()=>setBuilder({})} className='inline-flex h-11 items-center gap-2 rounded-full bg-[#1E88E5] px-5 text-[14.5px] font-semibold text-white shadow-sm hover:brightness-110'><Wand2 size={16}/> Build a custom report</button>}</div>
   {err&&<p role='alert' className='mt-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-700'>{err}</p>}
   {!['exports','scheduled'].includes(view)&&<label className='relative mt-5 block max-w-[620px]'><Search size={16} className='pointer-events-none absolute left-3.5 top-3.5 text-slate-400'/><input aria-label='Search for a report' placeholder='Search for a report' value={q} onChange={e=>setQ(e.target.value)} className='h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-[14.5px] outline-none focus:border-[#1976D2] focus:ring-2 focus:ring-[#1976D2]/15'/></label>}
   {view==='all'&&!q&&d&&<div className='mt-4 flex flex-wrap gap-2' role='tablist' aria-label='Report categories'>
    {[['featured','Featured',d.featured.length],...d.categories.filter(c=>c.count).map(c=>[c.key,c.label,c.count]),...(d.mine.length+d.shared.length?[['custom','Custom',d.mine.length+d.shared.length]]:[])].map(([k,l,n]:any)=><button key={k} type='button' role='tab' aria-selected={chip===k} onClick={()=>setChip(k)} className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[14px] font-medium transition ${chip===k?'border-[#0F1E3D] bg-[#0F1E3D] text-white':'border-slate-200 bg-white text-slate-700 hover:border-slate-300'}`}>{k==='featured'&&<Star size={14} className={chip===k?'fill-white':''}/>}{l}<span className={`rounded-full px-1.5 text-[11.5px] tabular-nums ${chip===k?'bg-white/20':'bg-slate-100 text-slate-500'}`}>{n}</span></button>)}</div>}

   {view==='all'&&!q&&canBuild&&<div className='mt-5 grid gap-5 overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B1638] via-[#0E2257] to-[#123A8C] p-6 text-white md:grid-cols-[1fr_320px] md:p-8'>
    <div><p className='inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[.16em] text-[#E3E85B]'><Wand2 size={14}/> Custom builder</p>
     <h2 className='mt-3 text-[24px] font-semibold'>Build a report from scratch</h2>
     <p className='mt-2 max-w-xl text-[14.5px] text-white/80'>Pick any source — clients, invoices, appointments — choose the fields, set filters, save and share with your team.</p>
     <button type='button' onClick={()=>setBuilder({})} className='mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-[#E3E85B] px-5 text-[14.5px] font-semibold text-[#0B1638] hover:brightness-105'><Plus size={16}/> Start a custom report</button></div>
    <div aria-hidden className='rounded-xl border border-white/15 bg-white/5 p-4 text-[12.5px]'>
     <p className='flex items-center gap-2 text-white/70'>SOURCE <span className='rounded-full bg-[#1E88E5] px-2.5 py-0.5 font-semibold text-white'>Invoices</span></p>
     <p className='mt-3 text-white/70'>FIELDS</p><div className='mt-1.5 flex gap-1.5'>{['Client','Total','Status'].map(x=><span key={x} className='rounded-md bg-[#1AA7A0] px-2 py-0.5 font-semibold'>{x}</span>)}</div>
     <p className='mt-3 flex items-center gap-2 rounded-md bg-white/10 px-2.5 py-1.5'><Filter size={13}/> Status = unpaid</p>
     <p className='mt-2 flex items-center gap-2 rounded-md bg-white/10 px-2.5 py-1.5'><Calendar size={13}/> Last 90 days</p></div>
   </div>}
   {view==='all'&&!q&&chip==='featured'&&recent.length>0&&<section className='mt-6' aria-label='Recently viewed'>
    <h3 className='flex items-center gap-2 px-1 text-[17px] font-semibold text-slate-900'><Clock size={17} className='text-[#1976D2]'/> Recently viewed</h3>
    <ul className='mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>{recent.map(i=><li key={i.ref}><button type='button' onClick={()=>open(i)} className='group flex h-full w-full flex-col rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-left transition hover:border-[#1976D2]/50 hover:shadow-sm'>
     <span className='text-[11.5px] font-semibold uppercase tracking-wider text-[#1E6FB8]'>{i.custom?'Custom':i.tag}</span>
     <span className='mt-1 text-[15px] font-semibold text-slate-900 group-hover:text-[#1976D2]'>{i.title}</span>
     <span className='mt-0.5 line-clamp-2 text-[13.5px] text-[#2F6FB5]'>{i.desc||describe(i.title)}</span></button></li>)}</ul></section>}

   {!d&&!err?<div className='mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>{[0,1,2,3,4,5].map(i=><div key={i} className='h-32 animate-pulse rounded-2xl bg-white'/>)}</div>
   :view==='scheduled'?<div className='mt-5 space-y-4'>
    <div className='flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4'><p className='text-[14px] text-slate-600'>Reports emailed as CSV on a schedule. Each one runs with your permissions.</p><button type='button' onClick={()=>setSForm({report:d?.reports[0]?.key||'',frequency:'Weekly',sendTime:'08:00',recipients:''})} className='inline-flex h-10 items-center gap-2 rounded-full bg-[#1976D2] px-4 text-[14px] font-semibold text-white hover:bg-[#1565C0]'><CalendarClock size={16}/>Schedule a report</button></div>
    {!sched.length?<p className='rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-[14px] text-slate-500'>No scheduled reports yet.</p>
    :<div className='overflow-x-auto rounded-2xl border border-slate-200 bg-white'><table className='plain w-full min-w-[760px] text-left text-[14px]'><thead><tr><th className='px-5 pt-4'>Report</th><th className='pt-4'>How often</th><th className='pt-4'>Recipients</th><th className='pt-4'>Next send</th><th className='pt-4'>Last send</th><th className='pt-4'><span className='sr-only'>Actions</span></th></tr></thead>
     <tbody>{sched.map(x=><tr key={x.id} className='border-t border-slate-100 align-top'><td className='px-5 py-3'><p className='font-semibold text-slate-900'>{x.title}</p><p className='text-[12.5px] text-slate-500'>by {x.ownerName||'—'}{x.status==='paused'?' · paused':''}</p></td><td className='py-3'>{x.frequency} at {x.sendTime}</td><td className='max-w-[220px] py-3 text-slate-600'>{(x.recipients||[]).join(', ')}</td>
      <td className='py-3 text-slate-600'>{x.status==='paused'?'—':x.nextRun?new Date(x.nextRun).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'—'}</td><td className='max-w-[240px] py-3'>{x.lastSentAt?<><p className='text-slate-600'>{new Date(x.lastSentAt).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})}</p><p className={`text-[12.5px] ${x.lastOk?'text-emerald-700':'text-amber-700'}`}>{x.lastResult}</p></>:<span className='text-slate-400'>Not sent yet</span>}</td>
      <td className='py-3 pr-4'><div className='flex justify-end gap-1'><button type='button' title='Send now' aria-label={`Send ${x.title} now`} onClick={()=>sendSched(x)} className='grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100'><Send size={15}/></button><button type='button' title={x.status==='paused'?'Resume':'Pause'} aria-label={x.status==='paused'?'Resume':'Pause'} onClick={()=>call(()=>api(`/system/analytics/scheduled/${x.id}`,{method:'PATCH',body:JSON.stringify({status:x.status==='paused'?'active':'paused'})}),x.status==='paused'?'Schedule resumed':'Schedule paused')} className='grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100'>{x.status==='paused'?<Play size={15}/>:<Pause size={15}/>}</button><button type='button' title='Edit' aria-label='Edit schedule' onClick={()=>setSForm({id:x.id,report:x.report,frequency:x.frequency,sendTime:x.sendTime,recipients:(x.recipients||[]).join(', ')})} className='grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100'><Pencil size={15}/></button><button type='button' title='Delete' aria-label='Delete schedule' onClick={()=>setConfirm({title:`Delete the schedule for “${x.title}”?`,body:'The report stops being emailed. The report itself stays.',go:()=>call(()=>api(`/system/analytics/scheduled/${x.id}`,{method:'DELETE'}),'Schedule deleted')})} className='grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600'><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div>}
    {sForm&&<div className='fixed inset-0 z-[70] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget&&!sBusy)setSForm(null);}}><form onSubmit={e=>{e.preventDefault();saveSched();}} role='dialog' aria-modal='true' aria-label='Schedule a report' className='w-full max-w-[440px] space-y-3 rounded-2xl bg-white p-5 shadow-2xl'>
     <div className='flex items-center justify-between'><h3 className='text-[18px] font-semibold text-slate-900'>{sForm.id?'Edit schedule':'Schedule a report'}</h3><button type='button' aria-label='Close' onClick={()=>setSForm(null)} className='rounded-lg p-1 text-slate-500 hover:bg-slate-100'><X size={18}/></button></div>
     <label className='block text-[13px] font-semibold text-slate-700'>Report<select data-native required disabled={!!sForm.id} value={sForm.report} onChange={e=>setSForm({...sForm,report:e.target.value})} className='mt-1 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[14px] font-normal disabled:bg-slate-50'>{(d?.categories||[]).map(c=><optgroup key={c.key} label={c.label}>{(d?.reports||[]).filter(x=>x.cat===c.key).map(x=><option key={x.key} value={x.key}>{x.title}</option>)}</optgroup>)}</select></label>
     <div className='grid grid-cols-2 gap-3'><label className='block text-[13px] font-semibold text-slate-700'>How often<select data-native value={sForm.frequency} onChange={e=>setSForm({...sForm,frequency:e.target.value})} className='mt-1 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[14px] font-normal'>{['Daily','Weekly','Monthly'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label className='block text-[13px] font-semibold text-slate-700'>Send at<input type='time' required value={sForm.sendTime} onChange={e=>setSForm({...sForm,sendTime:e.target.value})} className='mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 text-[14px] font-normal'/></label></div>
     <label className='block text-[13px] font-semibold text-slate-700'>Email to<textarea required rows={2} placeholder='name@clinic.com, other@clinic.com' value={sForm.recipients} onChange={e=>setSForm({...sForm,recipients:e.target.value})} className='mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-[14px] font-normal'/></label>
     <p className='text-[12.5px] text-slate-500'>Weekly reports go out on the same weekday as today; monthly ones on the same date. Each email covers the report’s usual period.</p>
     <div className='flex justify-end gap-2 pt-1'><button type='button' onClick={()=>setSForm(null)} className='rounded-full border border-slate-200 px-4 py-2 text-[14px] font-semibold text-slate-800'>Cancel</button><button type='submit' disabled={sBusy} className='rounded-full bg-[#1976D2] px-5 py-2 text-[14px] font-semibold text-white disabled:opacity-60'>{sBusy?'Saving…':sForm.id?'Save':'Schedule'}</button></div></form></div>}
   </div>
   :view==='exports'?<div className='mt-5 overflow-x-auto rounded-2xl border border-slate-200 bg-white'>
     {!d?.exports.length?<p className='px-6 py-12 text-center text-[14px] text-slate-500'>Nothing exported yet. Reports you download as CSV, Excel or PDF, or print, show up here.</p>
     :<table className='plain w-full min-w-[620px] text-left text-[14px]'><thead><tr><th className='px-5 pt-4'>Report</th><th className='pt-4'>Format</th><th className='pt-4 text-right'>Rows</th><th className='pt-4'>Exported</th><th className='pt-4'><span className='sr-only'>Open</span></th></tr></thead>
      <tbody>{d.exports.map(x=>{const it=byRef.get(x.report);return <tr key={x.id} className='border-t border-slate-100'><td className='px-5 py-3 font-medium text-slate-800'>{x.title||it?.title||'Report'}</td><td className='uppercase text-slate-600'>{x.format}</td><td className='text-right tabular-nums'>{x.rows.toLocaleString()}</td><td className='text-slate-600'>{new Date(x.at).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}</td><td className='pr-5 text-right'>{it&&<button type='button' onClick={()=>open(it)} className='text-[13.5px] font-medium text-[#1976D2] hover:underline'>Open</button>}</td></tr>;})}</tbody></table>}</div>
   :!items.length?<div className='mt-5 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center'><p className='text-[15px] font-medium text-slate-700'>{q?`No report matches “${q}”.`:view==='favs'?'No favourites yet.':view==='shared'?'Nobody has shared a report with you yet.':view==='mine'?'You have not saved a custom report yet.':folder?'This folder is empty.':'No reports here.'}</p>
     <p className='mt-1 text-[13.5px] text-slate-500'>{view==='favs'?'Tap the star on any report to keep it here.':folder?'Use the ⋯ menu on a report and choose “Add to folder”.':view==='mine'||view==='shared'?'Build a custom report and save it — share it with everyone to show it here for your team.':''}</p></div>
   :<div className='mt-6 rounded-2xl border border-slate-200 bg-white px-2 py-3'>{sections.map(([title,list])=><section key={title} aria-label={title} className='[&+section]:mt-4'>
     <h3 className='px-4 pb-2 pt-3 text-[12.5px] font-semibold uppercase tracking-[.14em] text-[#24405F]'>{title}</h3>
     <ul>{list.map(i=><li key={i.ref} className='group relative flex items-center gap-3 rounded-xl px-3 py-3.5 hover:bg-[#F3F8FD]'>
      <button type='button' aria-label={isFav(i.ref)?`Remove ${i.title} from favourites`:`Add ${i.title} to favourites`} aria-pressed={isFav(i.ref)} onClick={()=>fav(i.ref)} className='grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-amber-500'><Star size={17} className={isFav(i.ref)?'fill-amber-400 text-amber-400':''}/></button>
      <button type='button' onClick={()=>open(i)} className='min-w-0 flex-1 text-left'><p className='flex flex-wrap items-center gap-2 text-[15px] font-semibold text-slate-900 group-hover:text-[#1976D2]'>{i.title}{i.std?.isNew&&<span className='rounded-full bg-[#DDF3FA] px-2 py-px text-[11px] font-bold tracking-wider text-[#0B7EA3]'>NEW</span>}{i.custom&&<span className='rounded-md bg-[#E6F6F5] px-1.5 py-px text-[10.5px] font-bold tracking-wider text-[#137A73]'>CUSTOM</span>}{showTag&&!i.custom&&<span className='rounded-full bg-[#EEF5FD] px-2 py-px text-[11px] font-medium text-[#1E6FB8]'>{i.tag}</span>}</p>
       <p className='mt-0.5 truncate text-[14px] text-[#2F6FB5]'>{i.desc||describe(i.title)}{i.custom?` · ${i.custom.mine?(i.custom.share==='everyone'?'Shared with everyone':'Only you'):`By ${i.owner||'a colleague'}`}`:''}</p></button>
      <span aria-hidden className='hidden shrink-0 items-end gap-[3px] sm:flex' title=''>{bars(i.ref).map((h,k)=><span key={k} className='w-[2.5px] rounded-sm bg-[#2B3F5C]' style={{height:h}}/>)}</span>
      <div className='flex shrink-0 items-center'>
       <div className='relative'><button type='button' aria-label={`More for ${i.title}`} aria-haspopup='menu' aria-expanded={menu===i.ref} onClick={e=>{e.stopPropagation();setMenu(m=>m===i.ref?'':i.ref);}} className='grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700'><MoreHorizontal size={16}/></button>
        {menu===i.ref&&<div role='menu' onClick={e=>e.stopPropagation()} className='absolute right-0 top-full z-20 mt-1 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-[13.5px] shadow-xl'>
         <p className='px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400'>Add to folder</p>
         {(d?.folders||[]).length?d!.folders.map(f=>{const inF=f.items.includes(i.ref);return <button key={f.id} type='button' role='menuitemcheckbox' aria-checked={inF} onClick={()=>{setMenu('');call(()=>api(`/system/analytics/folders/${f.id}/items${inF?`?report=${encodeURIComponent(i.ref)}`:''}`,{method:inF?'DELETE':'POST',body:inF?undefined:JSON.stringify({report:i.ref})}),inF?`Removed from “${f.name}”`:`Added to “${f.name}”`);}} className='flex w-full items-center gap-2 px-3 py-2 text-left text-slate-700 hover:bg-slate-50'><Folder size={14}/><span className='truncate'>{f.name}</span>{inF&&<Check size={14} className='ml-auto text-[#1976D2]'/>}</button>;})
          :<p className='px-3 py-2 text-slate-500'>No folders yet.</p>}
         <button type='button' role='menuitem' onClick={()=>{setMenu('');setNewFolder('');}} className='flex w-full items-center gap-2 border-t border-slate-100 px-3 py-2 text-left text-slate-700 hover:bg-slate-50'><FolderPlus size={14}/> New folder</button>
         {i.custom?.mine&&<><button type='button' role='menuitem' onClick={()=>{setMenu('');open(i);}} className='flex w-full items-center gap-2 border-t border-slate-100 px-3 py-2 text-left text-slate-700 hover:bg-slate-50'><Pencil size={14}/> Edit report</button>
          <button type='button' role='menuitem' onClick={()=>{setMenu('');setConfirm({title:`Delete “${i.title}”?`,body:'The saved report is removed for you and for anyone you shared it with.',go:()=>call(()=>api(`/system/analytics/custom/${i.custom!.id}`,{method:'DELETE'}),'Report deleted')});}} className='flex w-full items-center gap-2 px-3 py-2 text-left text-red-600 hover:bg-red-50'><Trash2 size={14}/> Delete report</button></>}
        </div>}</div></div>
     </li>)}</ul></section>)}</div>}
  </section>
  {builder&&d&&<Builder sources={d.sources} init={builder} onClose={()=>setBuilder(null)} onSaved={async()=>{await load();}}/>}
  {confirm&&<div className='fixed inset-0 z-[60] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)setConfirm(null);}}><div role='alertdialog' aria-modal='true' aria-labelledby='an-c' className='w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl'>
   <h3 id='an-c' className='text-[17px] font-semibold'>{confirm.title}</h3><p className='mt-2 text-[14px] text-slate-600'>{confirm.body}</p>
   <div className='mt-5 flex justify-end gap-2'><button type='button' autoFocus onClick={()=>setConfirm(null)} className='btn-outline'>No</button><button type='button' onClick={async()=>{const c=confirm;setConfirm(null);await c.go();}} className='rounded-xl bg-red-600 px-4 py-2 text-[14px] font-semibold text-white hover:brightness-110'>Yes, delete</button></div></div></div>}
 </div>;
}

type Result={columns:{key:string;label:string;type:string}[];rows:Record<string,any>[];rowCount:number;truncated:boolean;summary:{label:string;value:number;type:string}[];from:string;to:string};
function Builder({sources,init,onClose,onSaved}:{sources:Source[];init:{spec?:Spec;id?:string;name?:string;desc?:string;share?:string;run?:boolean};onClose:()=>void;onSaved:()=>Promise<void>}){
 const toast=useToast();
 const first=sources.find(s=>s.key==='invoices')||sources[0];
 const [spec,setSpec]=useState<Spec>(()=>init.spec||{source:first?.key||'',fields:first?first.fields.filter(f=>['customer','name','total','status','invoiceNo'].includes(f.key)).slice(0,4).map(f=>f.key):[],filters:[],range:{preset:'90d'}});
 const [res,setRes]=useState<Result|null>(null);const [busy,setBusy]=useState(false);const [err,setErr]=useState('');const [fq,setFq]=useState('');
 const [save,setSave]=useState<{name:string;desc:string;share:string}|null>(null);const [id,setId]=useState(init.id);
 const src=sources.find(s=>s.key===spec.source);const fld=(k:string)=>src?.fields.find(f=>f.key===k);
 const run=useCallback(async(s:Spec=spec)=>{setBusy(true);setErr('');try{setRes(await api<Result>('/system/analytics/custom/run',{method:'POST',body:JSON.stringify(s)}));}catch(e:any){setErr(e.message);setRes(null);}finally{setBusy(false);}},[spec]);
 useEffect(()=>{if(init.run&&init.spec)run(init.spec);},[]);// eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!save)onClose();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[onClose,save]);
 const setSource=(k:string)=>{const s=sources.find(x=>x.key===k);setSpec({source:k,fields:(s?.fields||[]).slice(0,4).map(f=>f.key),filters:[],range:spec.range});setRes(null);};
 const toggleField=(k:string)=>setSpec(s=>({...s,fields:s.fields.includes(k)?s.fields.filter(x=>x!==k):[...s.fields,k].slice(0,20)}));
 const setFilter=(i:number,p:Partial<Spec['filters'][0]>)=>setSpec(s=>({...s,filters:s.filters.map((f,j)=>j===i?{...f,...p}:f)}));
 const doSave=async()=>{if(!save)return;setBusy(true);setErr('');try{const body=JSON.stringify({name:save.name,description:save.desc,share:save.share,spec});
  if(id)await api(`/system/analytics/custom/${id}`,{method:'PUT',body});else{const r:any=await api('/system/analytics/custom',{method:'POST',body});setId(r.id);}
  setSave(null);toast.push('ok',save.share==='everyone'?'Report saved and shared with everyone':'Report saved to My reports');await onSaved();}catch(e:any){setErr(e.message);}finally{setBusy(false);}};
 const exportCsv=()=>{if(!res)return;downloadCsv(`${(init.name||src?.label||'custom-report').replace(/[^\w-]+/g,'-').toLowerCase()}.csv`,res.columns,res.rows);
  if(id)void api('/system/analytics/exports',{method:'POST',body:JSON.stringify({report:`custom:${id}`,title:save?.name||init.name||'Custom report',format:'csv',rows:res.rowCount})}).catch(()=>{});};
 const field='h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[14px] outline-none focus:border-[#1976D2] focus:ring-2 focus:ring-[#1976D2]/15';
 return <div className='fixed inset-0 z-[46] flex flex-col bg-[#F4F7FA]' role='dialog' aria-modal='true' aria-label='Custom report builder'>
  <header className='flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6'>
   <div className='flex items-center gap-3'><button type='button' aria-label='Close builder' onClick={onClose} className='grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100'><X size={19}/></button>
    <div><p className='text-[11.5px] font-semibold uppercase tracking-[.16em] text-[#B8860B]'>Custom builder</p><p className='text-[17px] font-semibold text-slate-900'>{init.name||'New custom report'}</p></div></div>
   <div className='flex flex-wrap gap-2'>
    <button type='button' disabled={!res||!res.rows.length} onClick={exportCsv} className='inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-[14px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50'><Download size={15}/> Export CSV</button>
    <button type='button' onClick={()=>setSave({name:init.name||'',desc:init.desc||'',share:init.share||'me'})} className='inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-[14px] font-medium text-slate-700 hover:bg-slate-50'><Save size={15}/> {id?'Save changes':'Save report'}</button>
    <button type='button' disabled={busy||!spec.fields.length} onClick={()=>run()} className='inline-flex h-10 items-center gap-2 rounded-full bg-[#1E88E5] px-5 text-[14px] font-semibold text-white hover:brightness-110 disabled:opacity-50'><Play size={15}/> {busy&&!save?'Running…':'Run report'}</button></div>
  </header>
  <div className='grid min-h-0 flex-1 lg:grid-cols-[340px_1fr]'>
   <aside className='min-h-0 overflow-y-auto border-r border-slate-200 bg-white p-5'>
    <p className='text-[12px] font-semibold uppercase tracking-[.14em] text-slate-500'>1 · Source</p>
    <div className='mt-2 flex flex-wrap gap-1.5'>{sources.map(s=><button key={s.key} type='button' aria-pressed={spec.source===s.key} onClick={()=>setSource(s.key)} className={`rounded-full border px-3 py-1.5 text-[13px] font-medium ${spec.source===s.key?'border-[#1976D2] bg-[#1976D2] text-white':'border-slate-200 text-slate-700 hover:border-slate-300'}`}>{s.label}</button>)}</div>
    <p className='mt-6 text-[12px] font-semibold uppercase tracking-[.14em] text-slate-500'>2 · Fields <span className='font-normal normal-case tracking-normal'>({spec.fields.length} chosen)</span></p>
    {spec.fields.length>0&&<div className='mt-2 flex flex-wrap gap-1.5'>{spec.fields.map(k=><span key={k} className='inline-flex items-center gap-1 rounded-md bg-[#E6F6F5] px-2 py-1 text-[12.5px] font-medium text-[#137A73]'>{fld(k)?.label||k}<button type='button' aria-label={`Remove ${fld(k)?.label||k}`} onClick={()=>toggleField(k)} className='text-[#137A73]/70 hover:text-[#137A73]'><X size={12}/></button></span>)}</div>}
    <input aria-label='Find a field' placeholder='Find a field…' value={fq} onChange={e=>setFq(e.target.value)} className={`${field} mt-2 h-9`}/>
    <ul className='mt-2 max-h-56 overflow-y-auto rounded-lg border border-slate-100'>{(src?.fields||[]).filter(f=>f.label.toLowerCase().includes(fq.toLowerCase())).map(f=><li key={f.key}><label className='flex cursor-pointer items-center gap-2.5 px-3 py-2 text-[13.5px] hover:bg-slate-50'><input type='checkbox' checked={spec.fields.includes(f.key)} onChange={()=>toggleField(f.key)} className='h-4 w-4 accent-[#1976D2]'/>{f.label}<span className='ml-auto text-[11px] text-slate-400'>{f.type}</span></label></li>)}</ul>
    <p className='mt-6 text-[12px] font-semibold uppercase tracking-[.14em] text-slate-500'>3 · Filters</p>
    <div className='mt-2 space-y-2'>{spec.filters.map((f,i)=>{const fd=fld(f.field);return <div key={i} className='rounded-lg border border-slate-200 p-2.5'>
     <div className='flex gap-1.5'><select aria-label='Filter field' value={f.field} onChange={e=>setFilter(i,{field:e.target.value,value:''})} className={`${field} h-9 flex-1`}>{(src?.fields||[]).map(x=><option key={x.key} value={x.key}>{x.label}</option>)}</select><button type='button' aria-label='Remove filter' onClick={()=>setSpec(s=>({...s,filters:s.filters.filter((_,j)=>j!==i)}))} className='grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-red-600'><X size={15}/></button></div>
     <div className='mt-1.5 flex gap-1.5'><select aria-label='Filter condition' value={f.op} onChange={e=>setFilter(i,{op:e.target.value})} className={`${field} h-9 w-[130px] shrink-0`}>{OPS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
      {!['empty','not_empty'].includes(f.op)&&(fd?.options?.length&&['is','is_not'].includes(f.op)?<select aria-label='Filter value' value={f.value} onChange={e=>setFilter(i,{value:e.target.value})} className={`${field} h-9 min-w-0 flex-1`}><option value=''>Choose…</option>{fd.options.map(o=><option key={o} value={o}>{o.replace(/_/g,' ')}</option>)}</select>
       :<input aria-label='Filter value' type={fd?.type==='date'?'date':fd?.type==='money'||fd?.type==='num'?'number':'text'} value={f.value} onChange={e=>setFilter(i,{value:e.target.value})} className={`${field} h-9 min-w-0 flex-1`}/>)}</div></div>;})}
     <button type='button' disabled={!src||spec.filters.length>=10} onClick={()=>setSpec(s=>({...s,filters:[...s.filters,{field:src!.fields.find(x=>x.key==='status')?.key||src!.fields[0].key,op:'is',value:''}]}))} className='inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13.5px] font-medium text-[#1976D2] hover:bg-[#EEF5FD] disabled:opacity-50'><Plus size={14}/> Add filter</button></div>
    <p className='mt-6 text-[12px] font-semibold uppercase tracking-[.14em] text-slate-500'>4 · Date range</p>
    <select aria-label='Date range' value={spec.range.preset||'custom'} onChange={e=>setSpec(s=>({...s,range:e.target.value==='custom'?{preset:'custom',from:s.range.from||'',to:s.range.to||''}:{preset:e.target.value}}))} className={`${field} mt-2`}>{RANGES.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
    {(spec.range.preset==='custom')&&<div className='mt-2 grid grid-cols-2 gap-2'><input aria-label='From date' type='date' value={spec.range.from||''} onChange={e=>setSpec(s=>({...s,range:{...s.range,from:e.target.value}}))} className={`${field} h-9`}/><input aria-label='To date' type='date' value={spec.range.to||''} onChange={e=>setSpec(s=>({...s,range:{...s.range,to:e.target.value}}))} className={`${field} h-9`}/></div>}
    <p className='mt-2 text-[12px] text-slate-500'>Dates use each source’s own date (invoice date, payment date, appointment time…).</p>
   </aside>
   <main className='min-h-0 overflow-y-auto p-5 sm:p-6'>
    <div className='rounded-2xl bg-gradient-to-br from-[#0B1638] to-[#123A8C] p-5 text-[13px] text-white'>
     <div className='flex flex-wrap items-center gap-2'><span className='text-white/60'>SOURCE</span><span className='rounded-full bg-[#1E88E5] px-2.5 py-0.5 font-semibold'>{src?.label||'—'}</span><span className='ml-3 text-white/60'>FIELDS</span>{spec.fields.length?spec.fields.map(k=><span key={k} className='rounded-md bg-[#1AA7A0] px-2 py-0.5 font-semibold'>{fld(k)?.label||k}</span>):<span className='text-white/60'>none yet</span>}</div>
     <div className='mt-3 flex flex-wrap gap-2'>{spec.filters.filter(f=>f.value||['empty','not_empty'].includes(f.op)).map((f,i)=><span key={i} className='inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1'><Filter size={12}/>{fld(f.field)?.label} {OPS.find(o=>o[0]===f.op)?.[1]} {f.value.replace(/_/g,' ')}</span>)}<span className='inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1'><Calendar size={12}/>{rangeLabel(spec.range)}</span></div></div>
    {err&&<p role='alert' className='mt-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-700'>{err}</p>}
    {!res?<div className='mt-5 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center'><p className='text-[15px] font-medium text-slate-700'>{busy?'Running your report…':'Choose a source and fields, then press Run report.'}</p><p className='mt-1 text-[13.5px] text-slate-500'>Results come straight from the clinic database and respect what your role can see.</p></div>
    :<>
     <div className='mt-5 flex flex-wrap gap-3'>{res.summary.map(s=><div key={s.label} className='rounded-xl border border-slate-200 bg-white px-4 py-3'><p className='text-[12px] text-slate-500'>{s.label}</p><p className='text-[20px] font-semibold tabular-nums'>{s.type==='money'?money(s.value):Number(s.value).toLocaleString()}</p></div>)}
      <div className='rounded-xl border border-slate-200 bg-white px-4 py-3'><p className='text-[12px] text-slate-500'>Period</p><p className='text-[14px] font-medium'>{res.from?fmtDate(res.from):'Start'} – {res.to?fmtDate(res.to):'Today'}</p></div></div>
     <div className='mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white'>{!res.rows.length?<p className='px-6 py-10 text-center text-[14px] text-slate-500'>No records match these filters.</p>
      :<table className='w-full min-w-[640px] text-left text-[13.5px]'><thead><tr>{res.columns.map(c=><th key={c.key} className={c.type==='money'||c.type==='num'?'text-right':''}>{c.label}</th>)}</tr></thead>
       <tbody>{res.rows.slice(0,300).map((r,i)=><tr key={i} className='border-t border-slate-100'>{res.columns.map(c=><td key={c.key} className={`px-2.5 py-2 ${c.type==='money'||c.type==='num'?'text-right tabular-nums':''} ${c.key==='status'?'capitalize':''}`}>{cellOf(c.type,c.key==='status'?String(r[c.key]).replace(/_/g,' '):r[c.key])}</td>)}</tr>)}</tbody></table>}
      {res.rows.length>300&&<p className='border-t border-slate-100 px-4 py-2.5 text-[12.5px] text-slate-500'>Showing the first 300 of {res.rowCount.toLocaleString()} rows. Export CSV to get {res.truncated?'the first 5,000':'all of them'}.</p>}</div></>}
   </main>
  </div>
  {save&&<div className='fixed inset-0 z-[47] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)setSave(null);}}><form onSubmit={e=>{e.preventDefault();doSave();}} role='dialog' aria-modal='true' aria-labelledby='sv-t' className='w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl'>
   <h3 id='sv-t' className='text-[17px] font-semibold'>{id?'Save changes':'Save report'}</h3>
   <label className='label mt-4' htmlFor='sv-n'>Report name</label><input id='sv-n' autoFocus required maxLength={80} className={field} value={save.name} onChange={e=>setSave({...save,name:e.target.value})} placeholder='e.g. Unpaid invoices this quarter'/>
   <label className='label mt-3' htmlFor='sv-d'>Description (optional)</label><input id='sv-d' maxLength={240} className={field} value={save.desc} onChange={e=>setSave({...save,desc:e.target.value})}/>
   <fieldset className='mt-4'><legend className='label'>Who can see it</legend><div className='mt-1 grid grid-cols-2 gap-2'>{[['me','Only me'],['everyone','Everyone in the clinic']].map(([k,l])=><label key={k} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-[13.5px] ${save.share===k?'border-[#1976D2] bg-[#EEF5FD]':'border-slate-200'}`}><input type='radio' name='share' checked={save.share===k} onChange={()=>setSave({...save,share:k})} className='accent-[#1976D2]'/>{l}</label>)}</div>
    {save.share==='everyone'&&<p className='mt-2 text-[12.5px] text-slate-500'>Colleagues see it under “Shared with me”. Each person only sees the records their own role allows.</p>}</fieldset>
   {err&&<p className='mt-3 rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700'>{err}</p>}
   <div className='mt-5 flex justify-end gap-2'><button type='button' onClick={()=>setSave(null)} className='btn-outline'>Cancel</button><button type='submit' disabled={busy} className='rounded-xl bg-[#1976D2] px-4 py-2 text-[14px] font-semibold text-white hover:brightness-110 disabled:opacity-50'>{busy?'Saving…':'Save'}</button></div></form></div>}
 </div>;
}
