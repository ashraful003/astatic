'use client';
// Settings → Organization Setup → Locations: the hospital's branches, from MySQL. An admin adds a location, changes its
// details and switches it off or on again (its history is kept); everyone else only looks. The server holds the same rule.
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {Clock,Mail,MapPin,Pencil,Phone,Plus,Power,UserRound} from 'lucide-react';
import {api} from '@/lib/api';
import {useMeta} from '@/lib/meta';
import {Modal,useToast} from '../ui';

type Loc={id:string;status:string;created_at?:string;payload:Record<string,any>};
// newest first: the location added last is at the top; ones added in the same second go by name
const added=(r:Loc)=>{const n=Date.parse(String(r.created_at||''));return Number.isFinite(n)?n:0;};
const BLANK={name:'',code:'',phone:'',email:'',address:'',manager:'',timezone:'Asia/Dhaka',openingHours:'',holidays:'',invoicePrefix:''};
type Form=typeof BLANK;
const KEYS=Object.keys(BLANK) as (keyof Form)[];

export default function HospitalLocations({canEdit}:{canEdit:boolean}){
 const toast=useToast();const ZONES:string[]=useMeta().lists.timezones||[];
 const [rows,setRows]=useState<Loc[]|null>(null);const [err,setErr]=useState('');
 const [form,setForm]=useState<{id:string;v:Form}|null>(null);const [off,setOff]=useState<Loc|null>(null);
 const [busy,setBusy]=useState(false);const [staff,setStaff]=useState<string[]>([]);
 const load=useCallback(()=>api<{data:Loc[]}>('/modules/branches?limit=500').then(r=>{setRows(r.data);setErr('');}).catch(e=>setErr(e.message)),[]);
 useEffect(()=>{load();},[load]);
 // Settings → Locations jumps straight here once the list is in. This is the last section: the Email and SMS cards above
 // load on their own and push it down, so it is kept in view while the page settles, until the person scrolls themselves
 useEffect(()=>{if(!rows||location.hash!=='#locations')return;const el=document.getElementById('locations');if(!el)return;
  const go=()=>el.scrollIntoView({block:'start'});go();const ro=new ResizeObserver(go);ro.observe(document.body);
  const EV=['wheel','touchstart','keydown','mousedown'];let t=0;
  const stop=()=>{ro.disconnect();clearTimeout(t);EV.forEach(e=>removeEventListener(e,stop));};
  EV.forEach(e=>addEventListener(e,stop,{passive:true}));t=window.setTimeout(stop,4000);return stop;},[!!rows]);// eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{if(form&&!staff.length)api<{data:Loc[]}>('/modules/staff?limit=500').then(r=>setStaff([...new Set(r.data.map(x=>String(x.payload.name||'')).filter(Boolean))].sort())).catch(()=>{});},[!!form]);// eslint-disable-line react-hooks/exhaustive-deps
 const list=useMemo(()=>(rows||[]).filter(r=>r.status!=='archived').sort((a,b)=>added(b)-added(a)||String(a.payload.name).localeCompare(String(b.payload.name))),[rows]);
 const open=(r?:Loc)=>setForm({id:r?.id||'',v:r?Object.fromEntries(KEYS.map(k=>[k,String(r.payload[k]??'')])) as Form:{...BLANK}});
 const set=(k:keyof Form,val:string)=>setForm(f=>f&&{...f,v:{...f.v,[k]:val}});
 const save=async(e:React.FormEvent)=>{e.preventDefault();if(!form)return;setBusy(true);
  const body=Object.fromEntries(KEYS.map(k=>[k,form.v[k].trim()]));
  try{if(form.id)await api(`/modules/branches/${form.id}`,{method:'PATCH',body:JSON.stringify(body)});else await api('/modules/branches',{method:'POST',body:JSON.stringify(body)});
   toast.push('ok',form.id?`${body.name} saved`:`${body.name} added`);setForm(null);await load();}
  catch(x:any){toast.push('err',x.message);}finally{setBusy(false);}};
 const turn=async(r:Loc,on:boolean)=>{setBusy(true);
  try{await api(`/modules/branches/${r.id}/actions/${on?'activate':'deactivate'}`,{method:'POST',body:JSON.stringify({})});toast.push('ok',`${r.payload.name} is ${on?'on':'off'} now`);setOff(null);await load();}
  catch(x:any){toast.push('err',x.message);}finally{setBusy(false);}};
 const active=list.filter(r=>r.status==='active').length;

 return <section id='locations' className='bg-white rounded-3xl border border-slate-100 p-6 scroll-mt-24'>
  <div className='flex flex-wrap items-start gap-3 mb-5'><span className='w-10 h-10 rounded-xl bg-cream text-teal grid place-items-center shrink-0'><MapPin size={18}/></span>
   <div className='flex-1 min-w-[180px]'><h3 className='font-semibold leading-tight'>Locations</h3><p className='text-[12.5px] text-muted mt-0.5'>The hospital’s branches, with their contact details and opening hours.{rows&&` ${list.length} location${list.length===1?'':'s'}, ${active} active, newest first.`}</p></div>
   {canEdit&&<button type='button' className='btn-primary' onClick={()=>open()}><Plus size={14}/> Add location</button>}</div>
  {err?<p role='alert' className='text-sm text-red-600'>{err}</p>
  :!rows?<div className='space-y-2'>{[0,1,2].map(i=><div key={i} className='h-16 rounded-2xl bg-slate-50 animate-pulse'/>)}</div>
  :!list.length?<p className='rounded-2xl bg-slate-50 px-4 py-6 text-center text-[13.5px] text-muted'>No locations yet.{canEdit&&' Use Add location to add the first one.'}</p>
  :<ul className='divide-y divide-slate-100 rounded-2xl border border-slate-100'>{list.map(r=>{const p=r.payload;const on=r.status==='active';
   return <li key={r.id} className={`flex flex-wrap items-start gap-3 px-4 py-3.5 ${on?'':'bg-slate-50/70'}`}>
    <div className='min-w-0 flex-1 basis-[260px]'>
     <p className='flex flex-wrap items-center gap-2'><b className={`text-[14.5px] font-semibold ${on?'text-slate-900':'text-slate-500'}`}>{p.name}</b>
      <span className='rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11.5px] text-slate-600'>{p.code}</span>
      <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${on?'bg-emerald-50 text-emerald-700':'bg-slate-200 text-slate-600'}`}>{on?'Active':'Off'}</span></p>
     {p.address&&<p className='mt-1 text-[13px] text-slate-600'>{p.address}</p>}
     <p className='mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted'>
      {p.phone&&<span className='inline-flex items-center gap-1'><Phone size={12}/>{p.phone}</span>}
      {p.email&&<span className='inline-flex items-center gap-1 break-all'><Mail size={12}/>{p.email}</span>}
      {p.manager&&<span className='inline-flex items-center gap-1'><UserRound size={12}/>{p.manager}</span>}
      {p.openingHours&&<span className='inline-flex items-center gap-1'><Clock size={12}/>{p.openingHours}</span>}</p></div>
    {canEdit&&<div className='flex shrink-0 gap-2'>
     <button type='button' className='btn-outline' aria-label={`Edit ${p.name}`} onClick={()=>open(r)}><Pencil size={14}/> Edit</button>
     {on?<button type='button' className='btn-outline' aria-label={`Switch off ${p.name}`} onClick={()=>setOff(r)}><Power size={14}/> Switch off</button>
      :<button type='button' className='btn-outline' disabled={busy} aria-label={`Switch on ${p.name}`} onClick={()=>turn(r,true)}><Power size={14}/> Switch on</button>}</div>}
   </li>;})}</ul>}

  {form&&<Modal title={form.id?`Edit ${form.v.name||'location'}`:'Add location'} eyebrow='Hospital information' onClose={()=>!busy&&setForm(null)}>
   <form onSubmit={save} className='grid gap-4 p-6 md:grid-cols-2'>
    <div><label className='label' htmlFor='loc-name'>Location name *</label><input id='loc-name' className='field' required maxLength={120} value={form.v.name} onChange={e=>set('name',e.target.value)} placeholder='e.g. Revere Banani Branch'/></div>
    <div><label className='label' htmlFor='loc-code'>Code *</label><input id='loc-code' className='field font-mono uppercase placeholder:font-sans placeholder:normal-case' required maxLength={20} value={form.v.code} onChange={e=>set('code',e.target.value.toUpperCase())} placeholder='e.g. REV-BAN'/><p className='text-[11.5px] text-muted mt-1'>A short code, different for each location.</p></div>
    <div><label className='label' htmlFor='loc-phone'>Phone</label><input id='loc-phone' className='field' type='tel' value={form.v.phone} onChange={e=>set('phone',e.target.value)} placeholder='+880 1X XX XXX XXX'/></div>
    <div><label className='label' htmlFor='loc-email'>Email</label><input id='loc-email' className='field' type='email' value={form.v.email} onChange={e=>set('email',e.target.value)} placeholder='branch@yourclinic.com'/></div>
    <div className='md:col-span-2'><label className='label' htmlFor='loc-address'>Address</label><textarea id='loc-address' className='field' rows={2} maxLength={300} value={form.v.address} onChange={e=>set('address',e.target.value)}/></div>
    <div><label className='label' htmlFor='loc-manager'>Manager</label><input id='loc-manager' className='field' list='loc-staff' maxLength={120} value={form.v.manager} onChange={e=>set('manager',e.target.value)}/><datalist id='loc-staff'>{staff.map(s=><option key={s} value={s}/>)}</datalist></div>
    <div><label className='label' htmlFor='loc-tz'>Time zone</label><select id='loc-tz' className='field' value={form.v.timezone} onChange={e=>set('timezone',e.target.value)}>{ZONES.map(z=><option key={z}>{z}</option>)}{!ZONES.includes(form.v.timezone)&&<option>{form.v.timezone}</option>}</select></div>
    <div><label className='label' htmlFor='loc-hours'>Opening hours</label><input id='loc-hours' className='field' maxLength={200} value={form.v.openingHours} onChange={e=>set('openingHours',e.target.value)} placeholder='Sat–Thu 10:00–20:00'/></div>
    <div><label className='label' htmlFor='loc-hol'>Holidays</label><input id='loc-hol' className='field' maxLength={200} value={form.v.holidays} onChange={e=>set('holidays',e.target.value)} placeholder='e.g. Friday, Eid days'/></div>
    <div><label className='label' htmlFor='loc-prefix'>Invoice prefix</label><input id='loc-prefix' className='field uppercase placeholder:normal-case' maxLength={10} value={form.v.invoicePrefix} onChange={e=>set('invoicePrefix',e.target.value.toUpperCase())} placeholder='e.g. BAN'/></div>
    <div className='flex items-end justify-end gap-2 md:col-span-2'>
     <button type='button' className='btn-outline' disabled={busy} onClick={()=>setForm(null)}>Cancel</button>
     <button type='submit' className='btn-primary' disabled={busy}>{busy?'Saving…':form.id?'Save changes':'Add location'}</button></div>
   </form></Modal>}

  {off&&<Modal title={`Switch off ${off.payload.name}?`} onClose={()=>!busy&&setOff(null)}>
   <div className='space-y-5 p-6'><p className='text-[14px] text-slate-700'>It stops showing as an active location. Its history is kept, and you can switch it on again at any time.</p>
    <div className='flex justify-end gap-2'><button type='button' className='btn-outline' disabled={busy} onClick={()=>setOff(null)}>Cancel</button>
     <button type='button' className='btn-primary !bg-red-600' disabled={busy} onClick={()=>turn(off,false)}>{busy?'Switching off…':'Switch off'}</button></div></div></Modal>}
 </section>;
}
