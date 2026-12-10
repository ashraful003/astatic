'use client';
// Create / edit a package, Pabau-style: General, Pricing, Availability and Locations tabs on the left,
// a live price breakdown on the right. Services, prices and branches come from the clinic database.
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {ArrowLeft,Check,ChevronDown,MapPin,Minus,Plus,Search,Sparkles,X} from 'lucide-react';
import {api} from '@/lib/api';
import {money} from '@/lib/format';
import {useMeta,Row} from '@/lib/meta';
import {useToast} from './ui';

type Svc={name:string;price:number;category:string;duration:number};
type F={name:string;category:string;description:string;services:string[];sessions:number;mode:'price'|'discount';price:string;discountPercent:string;depositPercent:string;taxRate:string;instalments:string;
 validity:string;validityUnit:'months'|'days';onlineBooking:boolean;availableFrom:string;availableTo:string;maxPerClient:string;terms:string;branches:string[]};
const EMPTY:F={name:'',category:'',description:'',services:[],sessions:1,mode:'price',price:'',discountPercent:'',depositPercent:'',taxRate:'0',instalments:'1',validity:'12',validityUnit:'months',onlineBooking:false,availableFrom:'',availableTo:'',maxPerClient:'',terms:'',branches:[]};
const TABS:[string,string][]=[['general','General'],['pricing','Pricing'],['availability','Availability'],['locations','Locations']];
const TAX=['0','5','7.5','10','15'];
const n=(v:any)=>Number(v)||0;
const r2=(v:number)=>Math.round(v*100)/100;

export default function PackageEditor(){
 const router=useRouter();const sp=useSearchParams();const id=sp.get('id')||'';const meta=useMeta();const toast=useToast();
 const [tab,setTab]=useState('general');const [f,setF]=useState<F>(EMPTY);const [row,setRow]=useState<Row|null>(null);
 const [svcs,setSvcs]=useState<Svc[]>([]);const [branches,setBranches]=useState<string[]>([]);const [cats,setCats]=useState<string[]>([]);
 const [err,setErr]=useState('');const [busy,setBusy]=useState('');const [dirty,setDirty]=useState(false);const [tried,setTried]=useState(false);
 const [pick,setPick]=useState<number|null>(null);const [pq,setPq]=useState('');
 const set=(p:Partial<F>)=>{setF(x=>({...x,...p}));setDirty(true);};
 useEffect(()=>{(async()=>{try{
  const [s,b,pk]=await Promise.all([api<any>('/modules/services?limit=1000'),api<any>('/modules/branches?limit=1000').catch(()=>({data:[]})),api<any>('/modules/packages?limit=1000')]);
  const list:Svc[]=(s.data||[]).filter((r:Row)=>r.status==='active').map((r:Row)=>({name:String(r.payload.name),price:n(r.payload.price),category:String(r.payload.category||''),duration:n(r.payload.duration)})).sort((a:Svc,b:Svc)=>a.name.localeCompare(b.name));
  setSvcs(list);setBranches((b.data||[]).filter((r:Row)=>r.status==='active').map((r:Row)=>String(r.payload.name)).filter(Boolean));
  setCats([...new Set([...(pk.data||[]).map((r:Row)=>String(r.payload.category||'')),...list.map(x=>x.category)].filter(Boolean))].sort());
  if(id){const r:Row|undefined=(pk.data||[]).find((x:Row)=>x.id===id);if(!r){setErr('That package was not found.');return;}setRow(r);const p=r.payload;
   const months=n(p.validityMonths),days=n(p.validityDays);
   setF({name:p.name||'',category:p.category||'',description:p.description||'',services:Array.isArray(p.services)?p.services:p.services?String(p.services).split(',').map((x:string)=>x.trim()):[],sessions:n(p.sessions)||1,mode:'price',price:p.price?String(p.price):'',discountPercent:p.discountPercent?String(p.discountPercent):'',
    depositPercent:p.depositPercent?String(p.depositPercent):'',taxRate:String(p.taxRate??'0'),instalments:String(p.instalments||1),validity:months?String(months):days?String(days):'',validityUnit:months||!days?'months':'days',
    onlineBooking:!!p.onlineBooking,availableFrom:p.availableFrom||'',availableTo:p.availableTo||'',maxPerClient:p.maxPerClient?String(p.maxPerClient):'',terms:p.terms||'',branches:Array.isArray(p.branches)?p.branches:[]});}
 }catch(e:any){setErr(e.message);}})();},[id]);
 useEffect(()=>{const w=(e:BeforeUnloadEvent)=>{if(dirty){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',w);return()=>window.removeEventListener('beforeunload',w);},[dirty]);

 // the numbers behind the breakdown
 const chosen=f.services.map(s=>svcs.find(x=>x.name===s)).filter(Boolean) as Svc[];
 const perSession=chosen.length?r2(chosen.reduce((s,x)=>s+x.price,0)/chosen.length):0;
 const full=r2(perSession*f.sessions);
 const price=f.mode==='price'?n(f.price):r2(full*(1-Math.min(100,n(f.discountPercent))/100));
 const disc=full>0&&price<full?r2((1-price/full)*100):0;
 const save=Math.max(0,r2(full-price));const tax=r2(price*n(f.taxRate)/100);const total=r2(price+tax);
 const deposit=r2(total*Math.min(100,n(f.depositPercent))/100);const inst=Math.max(1,n(f.instalments));
 const months=f.validityUnit==='months'?n(f.validity):0;const days=f.validityUnit==='days'?n(f.validity):n(f.validity)*30;
 const problems=useMemo(()=>{const p:Record<string,string>={};if(!f.name.trim())p.name='Give the package a name.';if(!f.services.length)p.services='Pick the service you are packaging.';if(f.sessions<1)p.sessions='At least 1 session.';
  if(!(price>0))p.price='Set a package price or a discount.';if(f.mode==='discount'&&(n(f.discountPercent)<0||n(f.discountPercent)>100))p.price='Discount must be 0–100%.';
  if(f.availableFrom&&f.availableTo&&f.availableTo<f.availableFrom)p.dates='“Stop selling” must be after “Start selling”.';if(n(f.depositPercent)<0||n(f.depositPercent)>100)p.deposit='Deposit must be 0–100%.';return p;},[f,price]);
 const tabOf:Record<string,string>={name:'general',services:'general',sessions:'general',price:'pricing',deposit:'pricing',dates:'availability'};
 const bad=(k:string)=>tried&&problems[k];

 const generate=()=>{if(!chosen.length){toast.push('err','Pick a service first, then I can write the description.');setTab('general');return;}
  const svc=chosen.map(x=>x.name).join(' + ');const parts=[`A course of ${f.sessions} ${svc} session${f.sessions>1?'s':''}${chosen[0].duration?` (about ${chosen[0].duration} minutes each)`:''}.`];
  if(save>0)parts.push(`Booked as a package it costs ${money(price)} instead of ${money(full)} — a saving of ${money(save)} (${Math.round(disc)}%).`);else if(price>0)parts.push(`Package price ${money(price)}.`);
  if(n(f.validity))parts.push(`Use the sessions within ${f.validity} ${f.validityUnit} of purchase.`);if(inst>1)parts.push(`Pay in ${inst} instalments.`);
  set({description:parts.join(' ')});toast.push('ok','Description written from the package details — edit it as you like.');};

 const submit=async(activate:boolean)=>{setTried(true);const keys=Object.keys(problems);if(keys.length){setTab(tabOf[keys[0]]||'general');toast.push('err',problems[keys[0]]);return;}
  setBusy(activate?'activate':'save');setErr('');
  const body:any={name:f.name.trim(),category:f.category.trim(),description:f.description.trim(),services:f.services,sessions:f.sessions,listPrice:full||undefined,price,discountPercent:disc,
   depositPercent:n(f.depositPercent)||0,taxRate:n(f.taxRate),instalments:inst,validityDays:days||undefined,validityMonths:months||undefined,onlineBooking:f.onlineBooking,availableFrom:f.availableFrom||undefined,availableTo:f.availableTo||undefined,
   maxPerClient:n(f.maxPerClient)||undefined,branches:f.branches,terms:f.terms.trim()};
  try{let rid=row?.id;
   if(rid)await api(`/modules/packages/${rid}`,{method:'PATCH',body:JSON.stringify(body)});else{const r:any=await api('/modules/packages',{method:'POST',body:JSON.stringify(body)});rid=(r.data||r).id;}
   if(activate&&row?.status!=='published')await api(`/modules/packages/${rid}/actions/publish`,{method:'POST',body:'{}'});
   setDirty(false);toast.push('ok',activate?`${body.name} is active and on sale`:row?'Package saved':`${body.name} saved as a draft`);router.push('/module/packages/package-list');
  }catch(e:any){setErr(e.message);toast.push('err',e.message);}finally{setBusy('');}};
 const leave=()=>{if(dirty&&!confirm('Leave without saving? Your changes will be lost.'))return;router.push('/module/packages/package-list');};

 const card='rounded-2xl border border-slate-200 bg-white p-6';const lbl='mb-1.5 block text-[14px] font-medium text-slate-800';
 const inp=(e?:any)=>`h-12 w-full rounded-xl border bg-white px-4 text-[15px] outline-none focus:ring-2 focus:ring-[#1976D2]/15 ${e?'border-red-400 focus:border-red-500':'border-slate-200 focus:border-[#1976D2]'}`;
 const Head=({no,title,tag,hint}:{no:number;title:string;tag?:string;hint?:string})=><div className='mb-5'><h3 className='flex items-center gap-3 text-[17px] font-semibold text-slate-900'><span className='grid h-7 w-7 place-items-center rounded-full bg-[#EEF3F8] text-[13px] text-slate-600'>{no}</span>{title}</h3>
  {tag&&<p className='mt-3 flex items-center gap-2.5 text-[14px] text-slate-600'><span className='rounded-md bg-[#E3EEF9] px-2.5 py-1 text-[11.5px] font-bold tracking-wider text-[#1E5D99]'>{tag}</span>{hint}</p>}</div>;
 const Err=({k}:{k:string})=>bad(k)?<p className='mt-1.5 text-[13px] text-red-600'>{problems[k]}</p>:null;
 const canEdit=id?meta.can('packages','edit'):meta.can('packages','create');
 const locCount=f.branches.length;

 const filtered=svcs.filter(s=>`${s.name} ${s.category}`.toLowerCase().includes(pq.toLowerCase()));
 const pickRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(pick===null)return;const c=(e:MouseEvent)=>{if(pickRef.current&&!pickRef.current.contains(e.target as Node))setPick(null);};const k=(e:KeyboardEvent)=>{if(e.key==='Escape')setPick(null);};document.addEventListener('mousedown',c);document.addEventListener('keydown',k);return()=>{document.removeEventListener('mousedown',c);document.removeEventListener('keydown',k);};},[pick]);
 const choose=(slot:number,name:string)=>{const s=[...f.services];if(slot>=s.length)s.push(name);else s[slot]=name;set({services:[...new Set(s)]});setPick(null);setPq('');};
 const servicePicker=(slot:number)=>{const cur=svcs.find(x=>x.name===f.services[slot]);const open=pick===slot;
  return <div key={slot} className='relative' ref={open?pickRef:undefined}>
   <button type='button' aria-haspopup='listbox' aria-expanded={open} aria-label={cur?`Service: ${cur.name}`:'Select a service'} onClick={()=>{setPick(open?null:slot);setPq('');}} className={`flex h-[74px] w-full items-center gap-4 rounded-xl border bg-white px-4 text-left ${bad('services')&&!cur?'border-red-400':'border-slate-200 hover:border-slate-300'} ${open?'border-[#1976D2] ring-2 ring-[#1976D2]/15':''}`}>
    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg text-[15px] font-semibold ${cur?'bg-[#1976D2] text-white':'bg-[#EEF3F8] text-slate-400'}`}>{cur?cur.name.slice(0,1).toUpperCase():'?'}</span>
    <span className='min-w-0 flex-1'>{cur?<><span className='block truncate text-[15px] font-semibold text-slate-900'>{cur.name}</span><span className='block truncate text-[13px] text-slate-500'>{[cur.category,cur.duration?`${cur.duration} min`:'',money(cur.price)].filter(Boolean).join(' · ')}</span></>:<span className='text-[15px] text-slate-500'>Select a Service</span>}</span>
    <ChevronDown size={17} className='shrink-0 text-slate-500'/></button>
   {slot>0&&<button type='button' aria-label={`Remove ${cur?.name||'service'}`} onClick={()=>set({services:f.services.filter((_,i)=>i!==slot)})} className='absolute -right-2.5 -top-2.5 grid h-6 w-6 place-items-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm hover:text-red-600'><X size={13}/></button>}
   {open&&<div className='absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl'>
    <label className='relative block border-b border-slate-100 p-2'><Search size={15} className='pointer-events-none absolute left-5 top-5 text-slate-400'/><input autoFocus aria-label='Search services' placeholder='Search services…' value={pq} onChange={e=>setPq(e.target.value)} className='h-10 w-full rounded-lg bg-slate-50 pl-9 pr-3 text-[14px] outline-none'/></label>
    <ul role='listbox' className='max-h-72 overflow-y-auto py-1'>{filtered.map(s=>{const used=f.services.includes(s.name)&&f.services[slot]!==s.name;return <li key={s.name}><button type='button' role='option' aria-selected={f.services[slot]===s.name} disabled={used} onClick={()=>choose(slot,s.name)} className='flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[#F3F8FD] disabled:opacity-40'>
     <span className='min-w-0 flex-1'><span className='block truncate text-[14.5px] font-medium text-slate-800'>{s.name}</span><span className='block text-[12.5px] text-slate-500'>{[s.category,s.duration?`${s.duration} min`:''].filter(Boolean).join(' · ')||'Service'}</span></span>
     <span className='text-[14px] tabular-nums text-slate-700'>{money(s.price)}</span>{f.services[slot]===s.name&&<Check size={15} className='text-[#1976D2]'/>}</button></li>;})}
     {!filtered.length&&<li className='px-4 py-6 text-center text-[14px] text-slate-500'>No service matches “{pq}”.</li>}</ul></div>}</div>;};

 return <div className='-m-4 flex min-h-[calc(100vh/var(--z)-82px)] flex-col bg-[#F4F7FA] md:-m-9'>
  <div className='sticky top-[var(--shell-top,64px)] z-10 border-b border-slate-200 bg-white'>
   <div className='flex flex-wrap items-center gap-3 px-5 pt-4 sm:px-8'>
    <button type='button' aria-label='Back to packages' onClick={leave} className='grid h-9 w-9 place-items-center rounded-full text-slate-600 hover:bg-slate-100'><ArrowLeft size={19}/></button>
    <h1 className='text-[20px] font-semibold text-slate-900'>{id?`Edit Package${row?` · ${row.payload.name}`:''}`:'Create Package'}</h1>
    {row&&<span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${row.status==='published'?'bg-green-50 text-green-700':'bg-amber-50 text-amber-800'}`}>{row.status==='published'?'Active':'Draft'}</span>}
    <div className='ml-auto flex gap-2'>
     <button type='button' onClick={leave} className='h-10 rounded-xl px-4 text-[14.5px] font-medium text-slate-700 hover:bg-slate-100'>Cancel</button>
     {canEdit&&<><button type='button' disabled={!!busy} onClick={()=>submit(false)} className='h-10 rounded-xl border border-slate-200 bg-white px-4 text-[14.5px] font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50'>{busy==='save'?'Saving…':row?'Save changes':'Save as draft'}</button>
      {row?.status!=='published'&&<button type='button' disabled={!!busy} onClick={()=>submit(true)} className='h-10 rounded-xl bg-[#1976D2] px-5 text-[14.5px] font-semibold text-white hover:brightness-110 disabled:opacity-50'>{busy==='activate'?'Activating…':'Save & activate'}</button>}</>}</div></div>
   <nav className='mt-2 flex gap-1 overflow-x-auto px-5 sm:px-8' role='tablist' aria-label='Package sections'>{TABS.map(([k,l])=>{const errs=tried&&Object.keys(problems).some(p=>(tabOf[p]||'general')===k);return <button key={k} type='button' role='tab' aria-selected={tab===k} onClick={()=>setTab(k)} className={`relative inline-flex items-center gap-2 px-4 py-3 text-[15px] ${tab===k?'font-semibold text-[#1565C0]':'text-slate-700 hover:text-slate-900'}`}>
    {l}{k==='locations'&&<span className={`rounded-full px-1.5 text-[11.5px] font-semibold ${tab===k?'bg-[#E3EEF9] text-[#1565C0]':'bg-slate-100 text-slate-600'}`}>{locCount||'All'}</span>}{errs&&<span className='h-1.5 w-1.5 rounded-full bg-red-500' aria-label='has errors'/>}
    {tab===k&&<span className='absolute bottom-0 left-2 right-2 h-[3px] rounded-t bg-[#1976D2]'/>}</button>;})}</nav></div>

  {err&&<p role='alert' className='mx-5 mt-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-700 sm:mx-8'>{err}</p>}
  {!canEdit&&<p className='mx-5 mt-4 rounded-xl bg-amber-50 px-4 py-3 text-[14px] text-amber-800 sm:mx-8'>Your role can look at packages but cannot change them.</p>}
  <div className='grid flex-1 gap-6 p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_400px]'>
   <fieldset disabled={!canEdit} className='min-w-0 space-y-5'>
    {tab==='general'&&<>
     <section className={card} aria-labelledby='pk-s1'><div id='pk-s1'><Head no={1} title='Package details'/></div>
      <label className={lbl} htmlFor='pk-name'>Package name *</label><input id='pk-name' className={inp(bad('name'))} placeholder='e.g. Laser Hair Removal — 6 sessions' value={f.name} onChange={e=>set({name:e.target.value})} maxLength={120}/><Err k='name'/>
      <label className={`${lbl} mt-4`} htmlFor='pk-cat'>Category</label><input id='pk-cat' list='pk-cats' className={inp()} placeholder='Choose or type a category' value={f.category} onChange={e=>set({category:e.target.value})}/><datalist id='pk-cats'>{cats.map(c=><option key={c} value={c}/>)}</datalist>
      <div className='mt-4 flex items-end justify-between gap-3'><label className={lbl} htmlFor='pk-desc'>Description</label>
       <button type='button' onClick={generate} className='mb-1.5 inline-flex items-center gap-1.5 rounded-full bg-[#E3EEF9] px-3.5 py-1.5 text-[13.5px] font-semibold text-[#1565C0] hover:bg-[#D5E6F7]'><Sparkles size={14}/> Generate description</button></div>
      <textarea id='pk-desc' rows={5} className='w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-[15px] outline-none focus:border-[#1976D2] focus:ring-2 focus:ring-[#1976D2]/15' placeholder='Enter description' value={f.description} onChange={e=>set({description:e.target.value})} maxLength={2000}/></section>
     <section className={card} aria-labelledby='pk-s2'><div id='pk-s2'><Head no={2} title='Service & sessions' tag='SERVICE' hint="The treatment you're packaging"/></div>
      <p className={lbl}>Select a service *</p>
      <div className='space-y-3'>{(f.services.length?f.services:['']).map((_,i)=>servicePicker(i))}</div><Err k='services'/>
      {f.services.length>0&&f.services.length<svcs.length&&<button type='button' onClick={()=>{setPick(f.services.length);setPq('');}} className='mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[14px] font-medium text-[#1976D2] hover:bg-[#EEF5FD]'><Plus size={15}/> Add another service</button>}
      {pick===f.services.length&&f.services.length>0&&<div className='mt-2'>{servicePicker(f.services.length)}</div>}
      <div className='mt-5 grid gap-4 sm:grid-cols-2'>
       <div><label className={lbl} htmlFor='pk-sess'>Session count *</label>
        <div className={`flex h-12 items-center rounded-xl border bg-white pl-4 pr-1.5 ${bad('sessions')?'border-red-400':'border-slate-200'}`}><input id='pk-sess' type='number' min={1} max={100} className='w-full bg-transparent text-[15px] outline-none' value={f.sessions||''} onChange={e=>set({sessions:Math.max(0,Math.min(100,Math.floor(n(e.target.value))))})}/>
         <span className='flex items-center rounded-lg border border-slate-200'><button type='button' aria-label='One session fewer' disabled={f.sessions<=1} onClick={()=>set({sessions:Math.max(1,f.sessions-1)})} className='grid h-8 w-8 place-items-center text-slate-600 hover:bg-slate-50 disabled:opacity-40'><Minus size={14}/></button><span className='w-8 text-center text-[14px] tabular-nums' aria-hidden>{f.sessions}</span><button type='button' aria-label='One session more' disabled={f.sessions>=100} onClick={()=>set({sessions:Math.min(100,f.sessions+1)})} className='grid h-8 w-8 place-items-center text-slate-600 hover:bg-slate-50 disabled:opacity-40'><Plus size={14}/></button></span></div><Err k='sessions'/></div>
       <div><p className={lbl}>Value per session</p><div className='flex h-12 items-center justify-between rounded-xl border border-slate-200 bg-[#F6F8FB] px-4 text-[15px]'><span className='font-medium tabular-nums text-slate-800'>{perSession?money(perSession):'–'}</span><span className='text-[13px] text-slate-500'>from service catalog</span></div></div></div></section></>}

    {tab==='pricing'&&<>
     <section className={card}><Head no={3} title='Package price' tag='PRICE' hint='What the client pays for the whole package'/>
      <div className='mb-4 inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1' role='group' aria-label='Price by'>{([['price','Set a price'],['discount','Set a discount']] as const).map(([k,l])=><button key={k} type='button' aria-pressed={f.mode===k} onClick={()=>set(k==='discount'?{mode:k,discountPercent:f.discountPercent||String(Math.round(disc*100)/100||'')}:{mode:k,price:f.price||(price?String(price):'')})} className={`rounded-lg px-4 py-2 text-[14px] ${f.mode===k?'bg-white font-semibold text-slate-900 shadow-sm':'text-slate-600'}`}>{l}</button>)}</div>
      {f.mode==='price'?<><label className={lbl} htmlFor='pk-price'>Package price (৳) *</label><input id='pk-price' type='number' min={0} step='0.01' className={inp(bad('price'))} placeholder={full?String(full):'0'} value={f.price} onChange={e=>set({price:e.target.value})}/>
       {full>0&&<div className='mt-2 flex flex-wrap gap-2'>{[0,10,15,20,25].map(d=><button key={d} type='button' onClick={()=>set({price:String(r2(full*(1-d/100)))})} className='rounded-full border border-slate-200 px-3 py-1 text-[13px] text-slate-700 hover:border-[#1976D2] hover:text-[#1976D2]'>{d?`${d}% off`:'Full value'}</button>)}</div>}</>
      :<><label className={lbl} htmlFor='pk-disc'>Discount on full value (%) *</label><input id='pk-disc' type='number' min={0} max={100} step='0.5' className={inp(bad('price'))} value={f.discountPercent} onChange={e=>set({discountPercent:e.target.value})}/>{!full&&<p className='mt-1.5 text-[13px] text-amber-700'>Pick a service first — the discount comes off its catalog price.</p>}</>}<Err k='price'/></section>
     <section className={card}><Head no={4} title='Tax & payment' tag='CHECKOUT' hint='How the package is charged when it is sold'/>
      <div className='grid gap-4 sm:grid-cols-3'>
       <div><label className={lbl} htmlFor='pk-tax'>Tax / VAT</label><select id='pk-tax' data-native className={inp()} value={f.taxRate} onChange={e=>set({taxRate:e.target.value})}>{TAX.map(t=><option key={t} value={t}>{t==='0'?'No tax':`${t}%`}</option>)}</select></div>
       <div><label className={lbl} htmlFor='pk-dep'>Deposit (%)</label><input id='pk-dep' type='number' min={0} max={100} className={inp(bad('deposit'))} placeholder='None' value={f.depositPercent} onChange={e=>set({depositPercent:e.target.value})}/><Err k='deposit'/></div>
       <div><label className={lbl} htmlFor='pk-inst'>Pay in</label><select id='pk-inst' data-native className={inp()} value={f.instalments} onChange={e=>set({instalments:e.target.value})}>{['1','2','3','4','6','12'].map(x=><option key={x} value={x}>{x==='1'?'Full, up front':`${x} instalments`}</option>)}</select></div></div></section></>}

    {tab==='availability'&&<>
     <section className={card}><Head no={5} title='Validity' tag='EXPIRY' hint='How long the client has to use the sessions'/>
      <div className='grid gap-4 sm:grid-cols-[1fr_180px]'><div><label className={lbl} htmlFor='pk-val'>Valid for</label><input id='pk-val' type='number' min={0} className={inp()} placeholder='Leave empty for 12 months' value={f.validity} onChange={e=>set({validity:e.target.value})}/></div>
       <div><label className={lbl} htmlFor='pk-unit'>Unit</label><select id='pk-unit' data-native className={inp()} value={f.validityUnit} onChange={e=>set({validityUnit:e.target.value as any})}>{['months','days'].map(u=><option key={u}>{u}</option>)}</select></div></div>
      <p className='mt-2 text-[13px] text-slate-500'>Counted from the day the package is sold.</p></section>
     <section className={card}><Head no={6} title='When it can be sold' tag='SALES' hint='Limit the package to a promotion window or a number per client'/>
      <div className='grid gap-4 sm:grid-cols-3'><div><label className={lbl} htmlFor='pk-from'>Start selling</label><input id='pk-from' type='date' className={inp(bad('dates'))} value={f.availableFrom} onChange={e=>set({availableFrom:e.target.value})}/></div>
       <div><label className={lbl} htmlFor='pk-to'>Stop selling</label><input id='pk-to' type='date' min={f.availableFrom||undefined} className={inp(bad('dates'))} value={f.availableTo} onChange={e=>set({availableTo:e.target.value})}/></div>
       <div><label className={lbl} htmlFor='pk-max'>Max per client</label><input id='pk-max' type='number' min={0} className={inp()} placeholder='No limit' value={f.maxPerClient} onChange={e=>set({maxPerClient:e.target.value})}/></div></div><Err k='dates'/>
      <label className='mt-5 flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3.5'><span><span className='block text-[15px] font-medium text-slate-800'>Show in online booking</span><span className='block text-[13px] text-slate-500'>Clients can see and buy this package when booking online.</span></span>
       <button type='button' role='switch' aria-checked={f.onlineBooking} aria-label='Show in online booking' onClick={()=>set({onlineBooking:!f.onlineBooking})} className={`relative h-7 w-12 shrink-0 rounded-full transition ${f.onlineBooking?'bg-[#1976D2]':'bg-slate-300'}`}><span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${f.onlineBooking?'left-[22px]':'left-0.5'}`}/></button></label></section>
     <section className={card}><Head no={7} title='Terms' tag='TERMS' hint='Shown to the client and saved with each version'/>
      <textarea aria-label='Terms and conditions' rows={5} className='w-full resize-y rounded-xl border border-slate-200 px-4 py-3 text-[15px] outline-none focus:border-[#1976D2] focus:ring-2 focus:ring-[#1976D2]/15' placeholder='e.g. Non-refundable after the first session. Sessions cannot be transferred.' value={f.terms} onChange={e=>set({terms:e.target.value})} maxLength={4000}/></section></>}

    {tab==='locations'&&<section className={card}><Head no={8} title='Locations' tag='WHERE' hint='Branches that can sell and redeem this package'/>
     {!branches.length?<p className='rounded-xl bg-slate-50 px-4 py-6 text-center text-[14px] text-slate-500'>No active branches found. The package will be available everywhere.</p>:<>
      <label className='flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-4 py-3.5'><input type='checkbox' className='h-5 w-5 accent-[#1976D2]' checked={!f.branches.length} onChange={()=>set({branches:f.branches.length?[]:[...branches]})}/><span><span className='block text-[15px] font-medium'>All locations</span><span className='block text-[13px] text-slate-500'>Every branch, including ones added later.</span></span></label>
      <ul className='mt-3 grid gap-2 sm:grid-cols-2'>{branches.map(b=>{const on=f.branches.includes(b);return <li key={b}><label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 ${on?'border-[#1976D2] bg-[#F3F8FD]':'border-slate-200'}`}><input type='checkbox' className='h-5 w-5 accent-[#1976D2]' checked={on} onChange={()=>set({branches:on?f.branches.filter(x=>x!==b):[...f.branches,b]})}/><MapPin size={16} className='text-slate-500'/><span className='text-[15px]'>{b}</span></label></li>;})}</ul></>}</section>}
   </fieldset>

   <aside className='h-fit lg:sticky' style={{top:'calc(var(--shell-top,64px) + 128px)'}} aria-label='Price breakdown'>
    <div className='rounded-2xl border border-slate-200 bg-white p-6'>
     <p className='text-[13px] font-semibold uppercase tracking-[.14em] text-slate-700'>Price breakdown</p>
     {!chosen.length?<p className='mt-4 text-[15px] text-slate-600'>Pick a service to see the breakdown</p>:<dl className='mt-4 space-y-3 text-[14.5px]'>
      {chosen.map(s=><div key={s.name} className='flex justify-between gap-3'><dt className='truncate text-slate-600'>{s.name}</dt><dd className='tabular-nums'>{money(s.price)}</dd></div>)}
      <div className='flex justify-between gap-3'><dt className='text-slate-600'>{chosen.length>1?'Average per session':'Per session'} × {f.sessions}</dt><dd className='tabular-nums'>{money(full)}</dd></div>
      {save>0&&<div className='flex justify-between gap-3 text-green-700'><dt>Package discount ({Math.round(disc*10)/10}%)</dt><dd className='tabular-nums'>− {money(save)}</dd></div>}
      <div className='flex justify-between gap-3 border-t border-slate-100 pt-3 font-semibold'><dt>Package price</dt><dd className='tabular-nums'>{price?money(price):'–'}</dd></div>
      {tax>0&&<div className='flex justify-between gap-3'><dt className='text-slate-600'>Tax ({f.taxRate}%)</dt><dd className='tabular-nums'>{money(tax)}</dd></div>}
      {tax>0&&<div className='flex justify-between gap-3 font-semibold'><dt>Client pays</dt><dd className='tabular-nums'>{money(total)}</dd></div>}
      <div className='flex justify-between gap-3'><dt className='text-slate-600'>Each session works out at</dt><dd className='tabular-nums'>{price&&f.sessions?money(r2(price/f.sessions)):'–'}</dd></div>
      {deposit>0&&<div className='flex justify-between gap-3'><dt className='text-slate-600'>Deposit due at sale</dt><dd className='tabular-nums'>{money(deposit)}</dd></div>}
      {inst>1&&<div className='flex justify-between gap-3'><dt className='text-slate-600'>{inst} instalments of</dt><dd className='tabular-nums'>{money(r2((total-deposit)/inst))}</dd></div>}
      {save>0&&<p className='rounded-xl bg-green-50 px-3 py-2.5 text-[13.5px] text-green-800'>Client saves {money(save)} compared with booking {f.sessions} session{f.sessions>1?'s':''} one by one.</p>}
      {price>full&&full>0&&<p className='rounded-xl bg-amber-50 px-3 py-2.5 text-[13.5px] text-amber-800'>The package costs more than booking the sessions one by one.</p>}</dl>}
    </div>
    <div className='mt-4 rounded-2xl border border-slate-200 bg-white p-5 text-[14px]'>
     <p className='text-[13px] font-semibold uppercase tracking-[.14em] text-slate-700'>Summary</p>
     <ul className='mt-3 space-y-1.5 text-slate-600'>
      <li>Valid for <b className='text-slate-800'>{n(f.validity)?`${f.validity} ${f.validityUnit}`:'12 months'}</b></li>
      <li>Sold at <b className='text-slate-800'>{locCount?`${locCount} location${locCount>1?'s':''}`:'all locations'}</b></li>
      <li>{f.onlineBooking?'Shown in online booking':'Not in online booking'}</li>
      {(f.availableFrom||f.availableTo)&&<li>On sale {f.availableFrom||'now'} → {f.availableTo||'no end date'}</li>}
      {n(f.maxPerClient)>0&&<li>Max {f.maxPerClient} per client</li>}</ul></div>
   </aside>
  </div>
 </div>;
}
