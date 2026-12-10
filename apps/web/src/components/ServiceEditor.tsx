'use client';
// Create / edit a service, Pabau-style: General, Assign, Pricing, Online Booking, Forms, Addons and
// Restrictions tabs. Categories, doctors, branches and add-ons come from the clinic database.
import React,{useEffect,useMemo,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {ChevronLeft,Clock,MapPin,Plus,SlidersHorizontal,Trash2,UserRound,X} from 'lucide-react';
import {api} from '@/lib/api';
import {SERVICE_COLOURS,serviceColour} from '@/lib/serviceColour';
import {money} from '@/lib/format';
import {useMeta,Row} from '@/lib/meta';
import {useToast} from './ui';

type Rule={name:string;days:string[];from:string;to:string;kind:'percent'|'fixed';change:string};
type Special={scope:'branch'|'doctor';name:string;price:string};
type F={name:string;category:string;description:string;colour:string;requiresConsultation:boolean;preparation:string;doctors:string[];branches:string[];
 price:string;costPrice:string;duration:string;taxRate:string;bufferMinutes:string;extraTimeType:'processing'|'blocked';discountPercent:string;pricingRules:Rule[];specialPrices:Special[];
 onlineBooking:boolean;onlineName:string;onlineNotes:string;depositPercent:string;minNoticeHours:string;requiredForms:string[];addons:string[];
 minAge:string;genderRestriction:'any'|'female'|'male';maxPerDay:string;minDaysBetween:string};
const EMPTY:F={name:'',category:'',description:'',colour:'#1976D2',requiresConsultation:false,preparation:'',doctors:[],branches:[],price:'',costPrice:'',duration:'30',taxRate:'0',bufferMinutes:'',extraTimeType:'processing',discountPercent:'',pricingRules:[],specialPrices:[],
 onlineBooking:true,onlineName:'',onlineNotes:'',depositPercent:'',minNoticeHours:'',requiredForms:[],addons:[],minAge:'',genderRestriction:'any',maxPerDay:'',minDaysBetween:''};
const TABS:[string,string][]=[['general','General'],['assign','Assign'],['pricing','Pricing'],['online','Online Booking'],['forms','Forms'],['addons','Addons'],['restrictions','Restrictions']];
const DURS=[5,10,15,20,25,30,35,40,45,50,55,60,75,90,105,120,150,180,210,240,300,360,420,480];
const dur=(m:number)=>m<60?`${m}min`:`${Math.floor(m/60)}h${m%60?` ${m%60}min`:''}`;
const TAX=['0','5','7.5','10','15'];
const DAYS=['Sat','Sun','Mon','Tue','Wed','Thu','Fri'];
const FORMS:[string,string][]=[['medical','Medical questionnaire'],['treatment','Treatment consent'],['procedure','Procedure consent'],['photo','Photo consent'],['data','Data & privacy consent']];
const COLOURS=SERVICE_COLOURS;
const n=(v:any)=>Number(v)||0;

export default function ServiceEditor(){
 const router=useRouter();const sp=useSearchParams();const id=sp.get('id')||'';const meta=useMeta();const toast=useToast();
 const [tab,setTab]=useState(sp.get('tab')||'general');const [f,setF]=useState<F>(EMPTY);const [row,setRow]=useState<Row|null>(null);
 const [cats,setCats]=useState<string[]>([]);const [doctors,setDoctors]=useState<string[]>([]);const [branches,setBranches]=useState<string[]>([]);const [others,setOthers]=useState<{name:string;kind:string;price:number}[]>([]);
 const [err,setErr]=useState('');const [busy,setBusy]=useState(false);const [dirty,setDirty]=useState(false);const [tried,setTried]=useState(false);
 const [extra,setExtra]=useState(false);const [rules,setRules]=useState(false);const [aq,setAq]=useState('');
 const set=(p:Partial<F>)=>{setF(x=>({...x,...p}));setDirty(true);};
 useEffect(()=>{(async()=>{try{
  const get=(k:string)=>api<any>(`/modules/${k}?limit=1000`).then(r=>(r.data||[]) as Row[]).catch(()=>[] as Row[]);
  const [sv,sc,st,br,pr]=await Promise.all([get('services'),get('servicecategories'),get('staff'),get('branches'),get('products')]);
  setCats([...new Set([...sc.filter(r=>r.status!=='archived'&&r.status!=='inactive').map(r=>String(r.payload.name)),...sv.map(r=>String(r.payload.category||''))].filter(Boolean))].sort());
  setDoctors(st.filter(r=>r.payload.role==='doctor'&&!['inactive','archived'].includes(r.status)).map(r=>String(r.payload.name)).sort());
  setBranches(br.filter(r=>r.status==='active').map(r=>String(r.payload.name)).filter(Boolean));
  setOthers([...sv.filter(r=>r.status==='active'&&r.id!==id).map(r=>({name:String(r.payload.name),kind:'Service',price:n(r.payload.price)})),...pr.filter(r=>r.status==='active').map(r=>({name:String(r.payload.name),kind:'Product',price:n(r.payload.sellingPrice)}))]);
  if(id){const r=sv.find(x=>x.id===id);if(!r){setErr('That service was not found.');return;}setRow(r);const p=r.payload;const arr=(v:any)=>Array.isArray(v)?v:v?String(v).split(',').map((x:string)=>x.trim()).filter(Boolean):[];
   const sp0:Special[]=Array.isArray(p.specialPrices)?p.specialPrices:Object.entries(p.branchPrices||{}).map(([k,v])=>({scope:'branch' as const,name:k,price:String(v)}));
   setF({...EMPTY,name:p.name||'',category:p.category||'',description:p.description||'',colour:serviceColour(p),requiresConsultation:!!p.requiresConsultation,preparation:p.preparation||'',doctors:arr(p.doctors),branches:arr(p.branches),
    price:p.price!==undefined?String(p.price):'',costPrice:p.costPrice?String(p.costPrice):'',duration:String(p.duration||30),taxRate:String(p.taxRate??'0'),bufferMinutes:p.bufferMinutes?String(p.bufferMinutes):'',extraTimeType:p.extraTimeType||'processing',discountPercent:p.discountPercent?String(p.discountPercent):'',
    pricingRules:Array.isArray(p.pricingRules)?p.pricingRules:[],specialPrices:sp0.map(x=>({...x,price:String(x.price)})),onlineBooking:p.onlineBooking!==false,onlineName:p.onlineName||'',onlineNotes:p.onlineNotes||'',depositPercent:p.depositPercent?String(p.depositPercent):'',minNoticeHours:p.minNoticeHours?String(p.minNoticeHours):'',
    requiredForms:arr(p.requiredForms),addons:arr(p.addons),minAge:p.minAge?String(p.minAge):'',genderRestriction:p.genderRestriction||'any',maxPerDay:p.maxPerDay?String(p.maxPerDay):'',minDaysBetween:p.minDaysBetween?String(p.minDaysBetween):''});
   setExtra(!!n(p.bufferMinutes));setRules(Array.isArray(p.pricingRules)&&p.pricingRules.length>0);}
 }catch(e:any){setErr(e.message);}})();},[id]);
 useEffect(()=>{const w=(e:BeforeUnloadEvent)=>{if(dirty){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',w);return()=>window.removeEventListener('beforeunload',w);},[dirty]);

 const problems=useMemo(()=>{const p:Record<string,string>={};if(!f.name.trim())p.name='Give the service a name.';if(f.price===''||n(f.price)<0)p.price='Set the default price (0 is allowed).';
  if(n(f.costPrice)<0)p.price='Cost price cannot be negative.';if(f.discountPercent&&(n(f.discountPercent)<0||n(f.discountPercent)>100))p.price='Discount must be 0–100%.';
  if(f.pricingRules.some(r=>!r.name.trim()||!r.change||(r.from&&r.to&&r.to<=r.from)))p.rules='Each pricing rule needs a name, an amount, and an end time after the start.';
  if(f.specialPrices.some(s=>!s.name||s.price===''))p.special='Pick who each special price is for and set the price.';
  if(n(f.depositPercent)<0||n(f.depositPercent)>100)p.online='Deposit must be 0–100%.';return p;},[f]);
 const tabOf:Record<string,string>={name:'general',price:'pricing',rules:'pricing',special:'pricing',online:'online'};
 const bad=(k:string)=>tried&&problems[k];
 const price=n(f.price),cost=n(f.costPrice),tax=Math.round(price*n(f.taxRate))/100,margin=price>0&&f.costPrice!==''?Math.round((price-cost)/price*1000)/10:null;

 const submit=async()=>{setTried(true);const ks=Object.keys(problems);if(ks.length){setTab(tabOf[ks[0]]||'general');toast.push('err',problems[ks[0]]);return;}
  setBusy(true);setErr('');
  const body:any={name:f.name.trim(),category:f.category.trim(),description:f.description.trim(),colour:f.colour,requiresConsultation:f.requiresConsultation,preparation:f.preparation.trim(),doctors:f.doctors,branches:f.branches,
   price,costPrice:f.costPrice===''?'':cost,duration:n(f.duration),taxRate:n(f.taxRate),bufferMinutes:extra?n(f.bufferMinutes):0,extraTimeType:f.extraTimeType,discountPercent:n(f.discountPercent),
   pricingRules:rules?f.pricingRules.map(r=>({...r,name:r.name.trim(),change:n(r.change)})):[],specialPrices:f.specialPrices.map(s=>({...s,price:n(s.price)})),
   onlineBooking:f.onlineBooking,onlineName:f.onlineName.trim(),onlineNotes:f.onlineNotes.trim(),depositPercent:n(f.depositPercent),minNoticeHours:n(f.minNoticeHours),requiredForms:f.requiredForms,addons:f.addons,
   minAge:n(f.minAge)||'',genderRestriction:f.genderRestriction,maxPerDay:n(f.maxPerDay)||'',minDaysBetween:n(f.minDaysBetween)||''};
  try{if(row)await api(`/modules/services/${row.id}`,{method:'PATCH',body:JSON.stringify(body)});else await api('/modules/services',{method:'POST',body:JSON.stringify(body)});
   setDirty(false);toast.push('ok',row?'Service saved':`${body.name} created`);router.push('/module/services/service-list');}
  catch(e:any){setErr(e.message);toast.push('err',e.message);}finally{setBusy(false);}};
 const leave=()=>{if(dirty&&!confirm('Leave without saving? Your changes will be lost.'))return;router.push('/module/services/service-list');};

 const canEdit=id?meta.can('services','edit'):meta.can('services','create');
 const card='rounded-2xl border border-slate-200 bg-white p-6 sm:p-8';const lbl='mb-2 block text-[15px] font-medium text-slate-800';
 const inp=(e?:any)=>`h-14 w-full rounded-xl border bg-white px-4 text-[15.5px] outline-none focus:ring-2 focus:ring-[#1976D2]/15 ${e?'border-red-400 focus:border-red-500':'border-slate-200 focus:border-[#1976D2]'}`;
 const money0=(v:string,on:(v:string)=>void,idv:string,e?:any,ph='0.00')=><div className='relative'><span className='pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[15.5px] text-slate-500'>৳</span><input id={idv} type='number' min={0} step='0.01' inputMode='decimal' className={`${inp(e)} pl-8`} placeholder={ph} value={v} onChange={x=>on(x.target.value)}/></div>;
 const Err=({k}:{k:string})=>bad(k)?<p className='mt-2 text-[13.5px] text-red-600'>{problems[k]}</p>:null;
 const Toggle=({on,label,onChange}:{on:boolean;label:string;onChange:()=>void})=><button type='button' role='switch' aria-checked={on} aria-label={label} onClick={onChange} className={`relative h-7 w-12 shrink-0 rounded-full transition ${on?'bg-[#1976D2]':'bg-slate-300'}`}><span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${on?'left-[22px]':'left-0.5'}`}/></button>;
 const Check=({on,label,sub,onChange,icon}:{on:boolean;label:string;sub?:string;onChange:()=>void;icon?:React.ReactNode})=><label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 ${on?'border-[#1976D2] bg-[#F3F8FD]':'border-slate-200 hover:border-slate-300'}`}><input type='checkbox' className='h-5 w-5 accent-[#1976D2]' checked={on} onChange={onChange}/>{icon}<span className='min-w-0'><span className='block text-[15px]'>{label}</span>{sub&&<span className='block text-[13px] text-slate-500'>{sub}</span>}</span></label>;
 const toggleIn=(k:'doctors'|'branches'|'requiredForms'|'addons',v:string)=>set({[k]:f[k].includes(v)?f[k].filter(x=>x!==v):[...f[k],v]} as any);
 const setRule=(i:number,p:Partial<Rule>)=>set({pricingRules:f.pricingRules.map((r,j)=>j===i?{...r,...p}:r)});
 const setSp=(i:number,p:Partial<Special>)=>set({specialPrices:f.specialPrices.map((r,j)=>j===i?{...r,...p}:r)});
 const ruleText=(r:Rule)=>{const c=n(r.change);const amt=r.kind==='percent'?`${c>0?'+':''}${c}%`:`${c>0?'+':''}${money(c)}`;const after=r.kind==='percent'?price*(1+c/100):price+c;return `${amt} → ${money(Math.max(0,Math.round(after*100)/100))}`;};

 return <div className='-m-4 flex min-h-[calc(100vh/var(--z)-82px)] flex-col bg-[#F4F7FA] md:-m-9'>
  <div className='sticky top-[var(--shell-top,64px)] z-10 border-b border-slate-200 bg-white'>
   <div className='flex flex-wrap items-center gap-3 px-5 pt-4 sm:px-8'>
    <button type='button' aria-label='Back to services' onClick={leave} className='grid h-9 w-9 place-items-center rounded-full text-slate-700 hover:bg-slate-100'><ChevronLeft size={20}/></button>
    <h1 className='text-[20px] font-semibold text-slate-900'>{id?`Edit Service${row?` · ${row.payload.name}`:''}`:'Create Service'}</h1>
    <div className='ml-auto flex gap-2'><button type='button' onClick={leave} className='h-10 rounded-xl px-4 text-[14.5px] font-medium text-slate-700 hover:bg-slate-100'>Cancel</button>
     {canEdit&&<button type='button' disabled={busy} onClick={submit} className='h-10 rounded-xl bg-[#1976D2] px-5 text-[14.5px] font-semibold text-white hover:brightness-110 disabled:opacity-50'>{busy?'Saving…':row?'Save changes':'Create service'}</button>}</div></div>
   <nav className='mt-2 flex gap-1 overflow-x-auto px-3 sm:px-6' role='tablist' aria-label='Service sections'>{TABS.map(([k,l])=>{const errs=tried&&Object.keys(problems).some(p=>(tabOf[p]||'general')===k);return <button key={k} type='button' role='tab' aria-selected={tab===k} onClick={()=>setTab(k)} className={`relative inline-flex shrink-0 items-center gap-1.5 px-4 py-3 text-[15px] ${tab===k?'font-semibold text-[#1565C0]':'text-slate-700 hover:text-slate-900'}`}>{l}
    {k==='assign'&&f.doctors.length>0&&<span className='rounded-full bg-slate-100 px-1.5 text-[11.5px] text-slate-600'>{f.doctors.length}</span>}{k==='forms'&&f.requiredForms.length>0&&<span className='rounded-full bg-slate-100 px-1.5 text-[11.5px] text-slate-600'>{f.requiredForms.length}</span>}{k==='addons'&&f.addons.length>0&&<span className='rounded-full bg-slate-100 px-1.5 text-[11.5px] text-slate-600'>{f.addons.length}</span>}
    {errs&&<span className='h-1.5 w-1.5 rounded-full bg-red-500' aria-label='has errors'/>}{tab===k&&<span className='absolute bottom-0 left-2 right-2 h-[3px] rounded-t bg-[#1976D2]'/>}</button>;})}</nav></div>

  {err&&<p role='alert' className='mx-5 mt-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-700 sm:mx-8'>{err}</p>}
  {!canEdit&&<p className='mx-5 mt-4 rounded-xl bg-amber-50 px-4 py-3 text-[14px] text-amber-800 sm:mx-8'>Your role can look at services but cannot change them.</p>}
  <fieldset disabled={!canEdit} className='mx-auto w-full max-w-[1080px] space-y-5 p-5 sm:p-8'>
   {tab==='general'&&<section className={card}><h2 className='text-[19px] font-semibold'>Service details</h2><p className='mt-1 text-[14.5px] text-slate-600'>What the service is called and how it shows on the calendar.</p>
    <div className='mt-6 grid gap-5 sm:grid-cols-2'>
     <div className='sm:col-span-2'><label className={lbl} htmlFor='sv-name'>Service name *</label><input id='sv-name' className={inp(bad('name'))} placeholder='e.g. Hydrafacial — Signature' maxLength={120} value={f.name} onChange={e=>set({name:e.target.value})}/><Err k='name'/></div>
     <div><label className={lbl} htmlFor='sv-cat'>Category</label><input id='sv-cat' list='sv-cats' className={inp()} placeholder='Choose or type a category' value={f.category} onChange={e=>set({category:e.target.value})}/><datalist id='sv-cats'>{cats.map(c=><option key={c} value={c}/>)}</datalist></div>
     <div><p className={lbl}>Calendar colour</p><div className='flex h-14 flex-wrap items-center gap-2'>{COLOURS.map(c=><button key={c} type='button' aria-label={`Colour ${c}`} aria-pressed={f.colour.toUpperCase()===c} onClick={()=>set({colour:c})} className={`h-8 w-8 rounded-full ring-offset-2 ${f.colour.toUpperCase()===c?'ring-2 ring-slate-800':''}`} style={{background:c}}/>)}</div></div>
     <div className='sm:col-span-2'><label className={lbl} htmlFor='sv-desc'>Description</label><textarea id='sv-desc' rows={4} maxLength={2000} className='w-full rounded-xl border border-slate-200 px-4 py-3 text-[15.5px] outline-none focus:border-[#1976D2]' placeholder='What the client gets' value={f.description} onChange={e=>set({description:e.target.value})}/></div>
     <div className='sm:col-span-2'><label className={lbl} htmlFor='sv-prep'>Preparation instructions</label><textarea id='sv-prep' rows={3} maxLength={2000} className='w-full rounded-xl border border-slate-200 px-4 py-3 text-[15.5px] outline-none focus:border-[#1976D2]' placeholder='e.g. No makeup on the day. Avoid sun for 48 hours before.' value={f.preparation} onChange={e=>set({preparation:e.target.value})}/></div></div></section>}

   {tab==='assign'&&<><section className={card}><h2 className='text-[19px] font-semibold'>Who performs it</h2><p className='mt-1 text-[14.5px] text-slate-600'>Only these doctors can be booked for this service. Leave all unticked to allow any doctor.</p>
     {!doctors.length?<p className='mt-5 rounded-xl bg-slate-50 px-4 py-6 text-center text-[14px] text-slate-500'>No active doctors found.</p>:<div className='mt-5 grid gap-2 sm:grid-cols-2'>{doctors.map(d=><Check key={d} on={f.doctors.includes(d)} label={d} icon={<UserRound size={16} className='text-slate-500'/>} onChange={()=>toggleIn('doctors',d)}/>)}</div>}</section>
    <section className={card}><h2 className='text-[19px] font-semibold'>Locations</h2><p className='mt-1 text-[14.5px] text-slate-600'>Branches that offer this service. Leave all unticked for every branch.</p>
     {!branches.length?<p className='mt-5 rounded-xl bg-slate-50 px-4 py-6 text-center text-[14px] text-slate-500'>No active branches found.</p>:<div className='mt-5 grid gap-2 sm:grid-cols-2'>{branches.map(b=><Check key={b} on={f.branches.includes(b)} label={b} icon={<MapPin size={16} className='text-slate-500'/>} onChange={()=>toggleIn('branches',b)}/>)}</div>}</section></>}

   {tab==='pricing'&&<><section className={card} aria-label='Pricing'>
     <p className='border-b border-slate-100 pb-5 text-[14.5px] text-slate-700'>Book in the calendar and sell at checkout.</p>
     <div className='mt-6 grid gap-x-6 gap-y-6 sm:grid-cols-2'>
      <div><label className={lbl} htmlFor='sv-price'>Default price <span className='text-slate-500'>*</span></label>{money0(f.price,v=>set({price:v}),'sv-price',bad('price'))}<Err k='price'/></div>
      <div><label className={lbl} htmlFor='sv-cost'>Cost price <span className='ml-1 text-[14px] font-normal text-[#1E6FB8]'>Optional</span></label>{money0(f.costPrice,v=>set({costPrice:v}),'sv-cost')}
       {margin!==null&&<p className={`mt-2 text-[13.5px] ${margin<0?'text-red-600':'text-slate-600'}`}>Margin {money(price-cost)} ({margin}%)</p>}</div>
      <div><label className={lbl} htmlFor='sv-dur'>Duration</label><select id='sv-dur' data-native className={inp()} value={f.duration} onChange={e=>set({duration:e.target.value})}>{[...new Set([...DURS,n(f.duration)].filter(Boolean))].sort((a,b)=>a-b).map(m=><option key={m} value={m}>{dur(m)}</option>)}</select></div>
      <div><label className={lbl} htmlFor='sv-tax'>Tax</label><select id='sv-tax' data-native className={inp()} value={f.taxRate} onChange={e=>set({taxRate:e.target.value})}>{[...new Set([...TAX,String(n(f.taxRate))])].map(t=><option key={t} value={t}>{t==='0'?'No tax':`VAT ${t}%`}</option>)}</select>
       {tax>0&&<p className='mt-2 text-[13.5px] text-slate-600'>Client pays {money(price+tax)} incl. {money(tax)} tax</p>}</div></div>
     {extra?<div className='mt-6 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4'><div className='flex items-start justify-between gap-3'><p className='flex items-center gap-2 text-[15px] font-semibold text-slate-800'><Clock size={16}/> Extra time</p><button type='button' aria-label='Remove extra time' onClick={()=>{setExtra(false);set({bufferMinutes:''});}} className='grid h-8 w-8 place-items-center rounded-full text-slate-500 hover:bg-white hover:text-red-600'><X size={16}/></button></div>
       <div className='mt-3 grid gap-4 sm:grid-cols-2'><div><label className={lbl} htmlFor='sv-buf'>Minutes after the service</label><select id='sv-buf' data-native className={inp()} value={f.bufferMinutes||'10'} onChange={e=>set({bufferMinutes:e.target.value})}>{[5,10,15,20,30,45,60,90].map(m=><option key={m} value={m}>{dur(m)}</option>)}</select></div>
        <div><p className={lbl}>Type</p><div className='flex gap-2'>{([['processing','Processing','Doctor is free for other clients'],['blocked','Blocked','Nobody can be booked']] as const).map(([k,l,h])=><button key={k} type='button' aria-pressed={f.extraTimeType===k} onClick={()=>set({extraTimeType:k})} className={`flex-1 rounded-xl border px-3 py-2 text-left ${f.extraTimeType===k?'border-[#1976D2] bg-white':'border-slate-200'}`}><span className='block text-[14.5px] font-medium'>{l}</span><span className='block text-[12px] text-slate-500'>{h}</span></button>)}</div></div></div>
       <p className='mt-3 text-[13.5px] text-slate-600'>The calendar holds {dur(n(f.duration)+n(f.bufferMinutes||10))} for each booking.</p></div>
     :<button type='button' onClick={()=>{setExtra(true);set({bufferMinutes:f.bufferMinutes||'10'});}} className='mt-6 inline-flex h-12 items-center gap-2 rounded-full border border-slate-200 bg-white px-5 text-[15.5px] font-semibold text-[#1565C0] hover:bg-[#F3F8FD]'><Plus size={17}/> Add extra time</button>}
     <div className='mt-4'>{!rules?<button type='button' onClick={()=>{setRules(true);if(!f.pricingRules.length)set({pricingRules:[{name:'Weekend',days:['Fri','Sat'],from:'',to:'',kind:'percent',change:'10'}]});}} className='inline-flex h-12 items-center gap-2 rounded-full border border-slate-200 bg-white px-5 text-[15px] font-semibold text-slate-800 hover:bg-slate-50'><SlidersHorizontal size={16}/> Pricing Rules</button>
      :<div className='rounded-xl border border-slate-200 bg-[#F8FAFC] p-4'><div className='flex items-center justify-between gap-3'><p className='flex items-center gap-2 text-[15px] font-semibold text-slate-800'><SlidersHorizontal size={16}/> Pricing rules</p><button type='button' onClick={()=>{setRules(false);set({pricingRules:[]});}} className='text-[13.5px] font-medium text-slate-500 hover:text-red-600'>Remove all</button></div>
       <p className='mt-1 text-[13.5px] text-slate-600'>Change the price on certain days or at certain times, for example a weekend or evening rate.</p>
       <ul className='mt-3 space-y-3'>{f.pricingRules.map((r,i)=><li key={i} className='rounded-xl border border-slate-200 bg-white p-4'>
        <div className='flex flex-wrap items-end gap-3'><div className='min-w-[180px] flex-1'><label className='mb-1 block text-[13px] text-slate-600' htmlFor={`pr-n${i}`}>Rule name</label><input id={`pr-n${i}`} className='h-11 w-full rounded-lg border border-slate-200 px-3 text-[14.5px]' value={r.name} onChange={e=>setRule(i,{name:e.target.value})}/></div>
         <div><label className='mb-1 block text-[13px] text-slate-600' htmlFor={`pr-f${i}`}>From</label><input id={`pr-f${i}`} type='time' className='h-11 rounded-lg border border-slate-200 px-3 text-[14.5px]' value={r.from} onChange={e=>setRule(i,{from:e.target.value})}/></div>
         <div><label className='mb-1 block text-[13px] text-slate-600' htmlFor={`pr-t${i}`}>To</label><input id={`pr-t${i}`} type='time' className='h-11 rounded-lg border border-slate-200 px-3 text-[14.5px]' value={r.to} onChange={e=>setRule(i,{to:e.target.value})}/></div>
         <div><label className='mb-1 block text-[13px] text-slate-600' htmlFor={`pr-k${i}`}>Change by</label><div className='flex'><select id={`pr-k${i}`} data-native className='h-11 rounded-l-lg border border-slate-200 bg-white px-2 text-[14.5px]' value={r.kind} onChange={e=>setRule(i,{kind:e.target.value as any})}><option value='percent'>%</option><option value='fixed'>৳</option></select><input aria-label='Amount (use minus for a discount)' type='number' className='h-11 w-24 rounded-r-lg border border-l-0 border-slate-200 px-3 text-[14.5px]' value={r.change} onChange={e=>setRule(i,{change:e.target.value})}/></div></div>
         <button type='button' aria-label={`Remove rule ${r.name||i+1}`} onClick={()=>set({pricingRules:f.pricingRules.filter((_,j)=>j!==i)})} className='grid h-11 w-11 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600'><Trash2 size={16}/></button></div>
        <div className='mt-3 flex flex-wrap items-center gap-1.5'>{DAYS.map(d=>{const on=r.days.includes(d);return <button key={d} type='button' aria-pressed={on} onClick={()=>setRule(i,{days:on?r.days.filter(x=>x!==d):[...r.days,d]})} className={`h-8 rounded-full px-3 text-[13px] ${on?'bg-[#1976D2] text-white':'border border-slate-200 text-slate-700'}`}>{d}</button>;})}
         <span className='ml-auto text-[13.5px] text-slate-600'>{r.days.length?r.days.join(', '):'Every day'}{r.from||r.to?` · ${r.from||'open'}–${r.to||'close'}`:''} · <b className='text-slate-800'>{ruleText(r)}</b></span></div></li>)}</ul>
       <Err k='rules'/><button type='button' onClick={()=>set({pricingRules:[...f.pricingRules,{name:'',days:[],from:'',to:'',kind:'percent',change:''}]})} className='mt-3 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[14px] font-medium text-[#1976D2] hover:bg-[#EEF5FD]'><Plus size={15}/> Add rule</button></div>}</div>
    </section>
    <section className={card} aria-labelledby='sv-sp'><h2 id='sv-sp' className='text-[19px] font-semibold'>Special Pricing</h2><p className='mt-1 text-[14.5px] text-slate-600'>A different price at a branch or with a particular doctor. It replaces the default price.</p>
     <div className='mt-5 grid gap-4 sm:grid-cols-2'><div><label className={lbl} htmlFor='sv-disc'>Standing discount (%)</label><input id='sv-disc' type='number' min={0} max={100} className={inp()} placeholder='None' value={f.discountPercent} onChange={e=>set({discountPercent:e.target.value})}/>
      {n(f.discountPercent)>0&&price>0&&<p className='mt-2 text-[13.5px] text-slate-600'>Sells at {money(Math.round(price*(1-n(f.discountPercent)/100)*100)/100)}</p>}</div></div>
     {f.specialPrices.length>0&&<ul className='mt-5 space-y-2'>{f.specialPrices.map((s,i)=><li key={i} className='flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-3'>
      <select aria-label='Applies to' data-native className='h-11 rounded-lg border border-slate-200 bg-white px-3 text-[14.5px]' value={s.scope} onChange={e=>setSp(i,{scope:e.target.value as any,name:''})}><option value='branch'>Branch</option><option value='doctor'>Doctor</option></select>
      <select aria-label={s.scope==='branch'?'Branch':'Doctor'} data-native className='h-11 min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-[14.5px]' value={s.name} onChange={e=>setSp(i,{name:e.target.value})}><option value=''>Choose…</option>{(s.scope==='branch'?branches:doctors).map(x=><option key={x} disabled={f.specialPrices.some((o,j)=>j!==i&&o.scope===s.scope&&o.name===x)}>{x}</option>)}</select>
      <div className='relative w-40'><span className='pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500'>৳</span><input aria-label='Special price' type='number' min={0} className='h-11 w-full rounded-lg border border-slate-200 pl-7 pr-3 text-[14.5px]' value={s.price} onChange={e=>setSp(i,{price:e.target.value})}/></div>
      <button type='button' aria-label='Remove special price' onClick={()=>set({specialPrices:f.specialPrices.filter((_,j)=>j!==i)})} className='grid h-11 w-11 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600'><Trash2 size={16}/></button></li>)}</ul>}
     <Err k='special'/><button type='button' onClick={()=>set({specialPrices:[...f.specialPrices,{scope:branches.length?'branch':'doctor',name:'',price:f.price}]})} className='mt-4 inline-flex h-11 items-center gap-2 rounded-full border border-slate-200 px-4 text-[14.5px] font-semibold text-[#1565C0] hover:bg-[#F3F8FD]'><Plus size={16}/> Add special price</button></section></>}

   {tab==='online'&&<section className={card}><div className='flex items-start justify-between gap-4'><div><h2 className='text-[19px] font-semibold'>Online booking</h2><p className='mt-1 text-[14.5px] text-slate-600'>Let clients book this service themselves.</p></div><Toggle on={f.onlineBooking} label='Bookable online' onChange={()=>set({onlineBooking:!f.onlineBooking})}/></div>
    {f.onlineBooking&&<div className='mt-6 grid gap-5 sm:grid-cols-2'>
     <div className='sm:col-span-2'><label className={lbl} htmlFor='sv-on'>Name clients see</label><input id='sv-on' className={inp()} placeholder={f.name||'Same as the service name'} value={f.onlineName} onChange={e=>set({onlineName:e.target.value})}/></div>
     <div><label className={lbl} htmlFor='sv-dep'>Deposit to book (%)</label><input id='sv-dep' type='number' min={0} max={100} className={inp(bad('online'))} placeholder='No deposit' value={f.depositPercent} onChange={e=>set({depositPercent:e.target.value})}/>{n(f.depositPercent)>0&&price>0&&<p className='mt-2 text-[13.5px] text-slate-600'>{money(Math.round(price*n(f.depositPercent))/100)} taken when booking</p>}<Err k='online'/></div>
     <div><label className={lbl} htmlFor='sv-notice'>Minimum notice</label><select id='sv-notice' data-native className={inp()} value={f.minNoticeHours||'0'} onChange={e=>set({minNoticeHours:e.target.value})}>{[['0','Any time'],['1','1 hour'],['2','2 hours'],['4','4 hours'],['12','12 hours'],['24','1 day'],['48','2 days'],['72','3 days']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>
     <div className='sm:col-span-2'><label className={lbl} htmlFor='sv-onn'>Note shown when booking</label><textarea id='sv-onn' rows={3} className='w-full rounded-xl border border-slate-200 px-4 py-3 text-[15.5px] outline-none focus:border-[#1976D2]' placeholder='e.g. Please arrive 10 minutes early.' value={f.onlineNotes} onChange={e=>set({onlineNotes:e.target.value})}/></div></div>}</section>}

   {tab==='forms'&&<section className={card}><h2 className='text-[19px] font-semibold'>Forms</h2><p className='mt-1 text-[14.5px] text-slate-600'>Forms the client must complete before this service.</p>
    <div className='mt-5 grid gap-2 sm:grid-cols-2'>{FORMS.map(([k,l])=><Check key={k} on={f.requiredForms.includes(k)} label={l} onChange={()=>toggleIn('requiredForms',k)}/>)}</div></section>}

   {tab==='addons'&&<section className={card}><h2 className='text-[19px] font-semibold'>Addons</h2><p className='mt-1 text-[14.5px] text-slate-600'>Extras offered with this service at booking and checkout.</p>
    {f.addons.length>0&&<div className='mt-4 flex flex-wrap gap-2'>{f.addons.map(a=><span key={a} className='inline-flex items-center gap-1.5 rounded-full bg-[#E3EEF9] px-3 py-1.5 text-[14px] text-[#1565C0]'>{a}<button type='button' aria-label={`Remove ${a}`} onClick={()=>toggleIn('addons',a)}><X size={14}/></button></span>)}</div>}
    <input aria-label='Search services and products' placeholder='Search services and products…' value={aq} onChange={e=>setAq(e.target.value)} className={`${inp()} mt-4`}/>
    <ul className='mt-2 max-h-[420px] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200'>{others.filter(o=>o.name.toLowerCase().includes(aq.toLowerCase())).slice(0,200).map(o=><li key={`${o.kind}-${o.name}`}><label className='flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-slate-50'><input type='checkbox' className='h-5 w-5 accent-[#1976D2]' checked={f.addons.includes(o.name)} onChange={()=>toggleIn('addons',o.name)}/><span className='flex-1 text-[15px]'>{o.name}</span><span className='rounded-full bg-slate-100 px-2 text-[12px] text-slate-600'>{o.kind}</span><span className='w-24 text-right text-[14px] tabular-nums'>{money(o.price)}</span></label></li>)}
     {!others.length&&<li className='px-4 py-6 text-center text-[14px] text-slate-500'>No other services or products yet.</li>}</ul></section>}

   {tab==='restrictions'&&<section className={card}><h2 className='text-[19px] font-semibold'>Restrictions</h2><p className='mt-1 text-[14.5px] text-slate-600'>Who can have this service and how often.</p>
    <div className='mt-6 grid gap-5 sm:grid-cols-2'>
     <div><label className={lbl} htmlFor='sv-age'>Minimum age</label><input id='sv-age' type='number' min={0} max={100} className={inp()} placeholder='No limit' value={f.minAge} onChange={e=>set({minAge:e.target.value})}/></div>
     <div><label className={lbl} htmlFor='sv-gen'>Available to</label><select id='sv-gen' data-native className={inp()} value={f.genderRestriction} onChange={e=>set({genderRestriction:e.target.value as any})}><option value='any'>Everyone</option><option value='female'>Female clients only</option><option value='male'>Male clients only</option></select></div>
     <div><label className={lbl} htmlFor='sv-max'>Max bookings per day</label><input id='sv-max' type='number' min={0} className={inp()} placeholder='No limit' value={f.maxPerDay} onChange={e=>set({maxPerDay:e.target.value})}/></div>
     <div><label className={lbl} htmlFor='sv-gap'>Days between treatments</label><input id='sv-gap' type='number' min={0} className={inp()} placeholder='No minimum' value={f.minDaysBetween} onChange={e=>set({minDaysBetween:e.target.value})}/></div></div>
    <label className='mt-6 flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3.5'><span><span className='block text-[15px] font-medium'>Consultation required first</span><span className='block text-[13px] text-slate-500'>The client needs a consultation before booking this service.</span></span><Toggle on={f.requiresConsultation} label='Consultation required first' onChange={()=>set({requiresConsultation:!f.requiresConsultation})}/></label></section>}
  </fieldset>
 </div>;
}
