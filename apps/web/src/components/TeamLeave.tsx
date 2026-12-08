'use client';
// Team → Leave Tracker: who is off and when. Book leave or a holiday, change it, cancel it,
// and filter by person, type and when. Bookings are the clinic's schedule records of type leave/holiday.
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {CalendarDays,CalendarOff,Download,Palmtree,Pencil,Plus,Search,Trash2,Users,X} from 'lucide-react';
import {api} from '@/lib/api';
import {downloadCsv,fmtDate} from '@/lib/format';
import {useMeta,Row} from '@/lib/meta';
import {useToast} from './ui';

const TYPES:[string,string,string][]=[['leave','Leave','bg-purple-50 text-purple-700'],['holiday','Holiday','bg-sky-50 text-sky-700']];
const ymd=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const dayCount=(a?:string,b?:string)=>{if(!a)return 0;const e=b&&b>=a?b:a;return Math.round((Date.parse(e)-Date.parse(a))/864e5)+1;};
const WHEN:[string,string][]=[['upcoming','Upcoming & current'],['current','Off today'],['past','Past'],['all','All']];
const ini=(s:string)=>String(s||'?').replace(/^dr\.?\s+/i,'').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();

export default function TeamLeave(){
 const meta=useMeta();const toast=useToast();
 const [rows,setRows]=useState<Row[]|null>(null);const [staff,setStaff]=useState<string[]>([]);const [err,setErr]=useState('');
 const [when,setWhen]=useState('upcoming');const [who,setWho]=useState('');const [type,setType]=useState('');const [q,setQ]=useState('');
 const [dlg,setDlg]=useState<{id?:string}|null>(null);const [form,setForm]=useState<Record<string,string>>({});const [busy,setBusy]=useState(false);const [del,setDel]=useState<Row|null>(null);
 const canAdd=meta.can('schedules','create');const canEdit=meta.can('schedules','edit');const canDel=meta.can('schedules','archive');
 const today=ymd(new Date());
 const load=useCallback(async()=>{try{const r=await api<any>('/modules/schedules?limit=1000');setRows((r.data||[]).filter((x:Row)=>x.status==='active'&&['leave','holiday'].includes(x.payload.type)));setErr('');}catch(e:any){setErr(e.message);}},[]);
 useEffect(()=>{load();api<any>('/modules/team/schedule').then(r=>setStaff((r.staff||[]).map((s:any)=>s.name))).catch(()=>{});},[load]);
 const end=(p:any)=>String(p.dateTo||p.dateFrom||'');
 const list=useMemo(()=>(rows||[]).filter(r=>{const p=r.payload;const f=String(p.dateFrom||''),t=end(p);
   if(when==='upcoming'&&t&&t<today)return false;if(when==='current'&&!(f&&f<=today&&t>=today))return false;if(when==='past'&&!(t&&t<today))return false;
   if(who&&p.doctor!==who)return false;if(type&&p.type!==type)return false;if(q.trim()&&!`${p.doctor} ${p.reason||''}`.toLowerCase().includes(q.trim().toLowerCase()))return false;return true;})
  .sort((a,b)=>when==='past'?String(b.payload.dateFrom).localeCompare(String(a.payload.dateFrom)):String(a.payload.dateFrom).localeCompare(String(b.payload.dateFrom))),[rows,when,who,type,q,today]);
 const offToday=(rows||[]).filter(r=>r.payload.dateFrom&&r.payload.dateFrom<=today&&end(r.payload)>=today);
 const upcoming=(rows||[]).filter(r=>String(r.payload.dateFrom||'')>today);
 const yr=today.slice(0,4);const daysYear=(rows||[]).filter(r=>String(r.payload.dateFrom||'').startsWith(yr)).reduce((s,r)=>s+dayCount(r.payload.dateFrom,r.payload.dateTo),0);
 const people=[...new Set([...staff,...(rows||[]).map(r=>String(r.payload.doctor||''))].filter(Boolean))].sort();
 const open=(r?:Row)=>{setDlg({id:r?.id});setForm(r?{doctor:r.payload.doctor,type:r.payload.type,dateFrom:r.payload.dateFrom||'',dateTo:r.payload.dateTo||'',reason:r.payload.reason||''}:{doctor:who||people[0]||'',type:'leave',dateFrom:today,dateTo:today,reason:''});};
 const save=async()=>{if(!form.dateFrom){toast.push('err','Choose the first day off.');return;}if(form.dateTo&&form.dateTo<form.dateFrom){toast.push('err','Last day must be on or after the first day.');return;}
  setBusy(true);try{const body={doctor:form.doctor,type:form.type,dateFrom:form.dateFrom,dateTo:form.dateTo||form.dateFrom,reason:form.reason};
   if(dlg?.id)await api(`/modules/schedules/${dlg.id}`,{method:'PATCH',body:JSON.stringify(body)});else await api('/modules/schedules',{method:'POST',body:JSON.stringify(body)});
   toast.push('ok',dlg?.id?'Leave updated':'Leave booked');setDlg(null);await load();}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const remove=async()=>{if(!del)return;setBusy(true);try{await api(`/modules/schedules/${del.id}/actions/archive`,{method:'POST',body:'{}'});toast.push('ok','Leave cancelled');setDel(null);await load();}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const csv=()=>downloadCsv(`leave-${today}.csv`,[{key:'doctor',label:'Team member'},{key:'type',label:'Type'},{key:'dateFrom',label:'From'},{key:'dateTo',label:'To'},{key:'days',label:'Days'},{key:'reason',label:'Reason'}],list.map(r=>({...r.payload,dateTo:end(r.payload),days:dayCount(r.payload.dateFrom,r.payload.dateTo)})));
 const field='h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-[14.5px] outline-none focus:border-[#1976D2] focus:ring-2 focus:ring-[#1976D2]/15';
 const stateOf=(p:any)=>{const f=String(p.dateFrom||''),t=end(p);if(!f)return ['Recurring','bg-slate-100 text-slate-600'];if(t<today)return ['Taken','bg-slate-100 text-slate-600'];if(f<=today)return ['Off now','bg-amber-50 text-amber-800'];return ['Booked','bg-green-50 text-green-700'];};

 return <div>
  <div className='mb-4 flex flex-wrap items-center gap-3'><h2 className='text-[22px] font-semibold text-slate-900'>Leave Tracker <span className='text-[14px] font-normal text-slate-500'>{list.length}</span></h2>
   <div className='ml-auto flex gap-2'><button type='button' disabled={!list.length} onClick={csv} className='inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[14.5px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50'><Download size={16}/> Export CSV</button>
    {canAdd&&<button type='button' onClick={()=>open()} className='inline-flex h-11 items-center gap-2 rounded-xl bg-[#1976D2] px-5 text-[15px] font-semibold text-white hover:brightness-110'><Plus size={17}/> Book leave</button>}</div></div>
  <div className='mb-4 grid gap-3 sm:grid-cols-3'>{([[<CalendarOff key='a' size={17}/>,offToday.length,'Off today',offToday.map(r=>r.payload.doctor).join(', ')],[<CalendarDays key='b' size={17}/>,upcoming.length,'Upcoming bookings',''],[<Palmtree key='c' size={17}/>,daysYear,`Days off booked in ${yr}`,'']] as [React.ReactNode,number,string,string][]).map(([ic,v,l,sub])=><div key={l} className='rounded-2xl border border-slate-200 bg-white px-5 py-4'><div className='flex items-center gap-3'><span className='grid h-9 w-9 place-items-center rounded-full bg-[#EEF3F8] text-[#3D5A80]'>{ic}</span><p className='text-[22px] font-semibold tabular-nums'>{v}</p></div><p className='mt-1.5 text-[14px] text-slate-600'>{l}</p>{sub&&<p className='mt-0.5 truncate text-[13px] text-slate-500'>{sub}</p>}</div>)}</div>
  <div className='mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3'>
   <div className='flex flex-wrap gap-1' role='tablist' aria-label='When'>{WHEN.map(([k,l])=><button key={k} type='button' role='tab' aria-selected={when===k} onClick={()=>setWhen(k)} className={`h-10 rounded-full px-4 text-[14px] ${when===k?'bg-[#0F1E3D] font-medium text-white':'text-slate-600 hover:bg-slate-100'}`}>{l}</button>)}</div>
   <label className='relative inline-flex items-center'><Users size={15} className='pointer-events-none absolute left-3 text-slate-500'/><select data-native aria-label='Team member' value={who} onChange={e=>setWho(e.target.value)} className='h-11 appearance-none rounded-xl border border-slate-200 bg-white pl-9 pr-4 text-[14.5px]'><option value=''>Everyone</option>{people.map(p=><option key={p}>{p}</option>)}</select></label>
   <select data-native aria-label='Type' value={type} onChange={e=>setType(e.target.value)} className='h-11 rounded-xl border border-slate-200 bg-white px-3 text-[14.5px]'><option value=''>All types</option>{TYPES.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
   <label className='relative ml-auto block w-[220px]'><Search size={15} className='pointer-events-none absolute left-3.5 top-3.5 text-slate-400'/><input aria-label='Search leave' placeholder='Search name or reason…' value={q} onChange={e=>setQ(e.target.value)} className='h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-[14.5px] outline-none focus:border-[#1976D2]'/></label>
  </div>
  {err&&<p role='alert' className='mb-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-700'>{err}</p>}
  {!rows?(!err&&<div className='h-72 animate-pulse rounded-2xl bg-white'/>):<div className='overflow-x-auto rounded-2xl border border-slate-200 bg-white'><table className='plain w-full min-w-[820px] text-left text-[14.5px]'>
   <thead><tr><th className='py-4 !pl-5'>Team member</th><th>Type</th><th>From</th><th>To</th><th>Days</th><th>State</th><th>Reason</th><th><span className='sr-only'>Actions</span></th></tr></thead>
   <tbody>{list.map(r=>{const p=r.payload;const t=TYPES.find(x=>x[0]===p.type);const [sl,sc]=stateOf(p);return <tr key={r.id} className='border-t border-slate-100'>
    <td className='py-3 pl-5'><span className='flex items-center gap-2.5'><span className='grid h-8 w-8 place-items-center rounded-full bg-[#EEF3F8] text-[11.5px] font-semibold text-slate-600'>{ini(p.doctor)}</span>{p.doctor}</span></td>
    <td><span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${t?.[2]||''}`}>{t?.[1]||p.type}</span></td>
    <td>{p.dateFrom?fmtDate(p.dateFrom):(p.day?`Every ${p.day}`:'—')}</td><td>{p.dateFrom?fmtDate(end(p)):'—'}</td><td className='tabular-nums'>{p.dateFrom?dayCount(p.dateFrom,p.dateTo):'—'}</td>
    <td><span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${sc}`}>{sl}</span></td>
    <td className='max-w-[220px] truncate text-slate-600'>{p.reason||'—'}</td>
    <td className='pr-4'><div className='flex justify-end gap-1'>{canEdit&&<button type='button' aria-label={`Edit leave for ${p.doctor}`} onClick={()=>open(r)} className='grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100'><Pencil size={15}/></button>}{canDel&&<button type='button' aria-label={`Cancel leave for ${p.doctor}`} onClick={()=>setDel(r)} className='grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600'><Trash2 size={15}/></button>}</div></td></tr>;})}
    {!list.length&&<tr><td colSpan={8} className='py-12 text-center text-slate-500'>No leave matches these filters.</td></tr>}</tbody></table></div>}

  {dlg&&<div className='fixed inset-0 z-[60] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setDlg(null);}}><form onSubmit={e=>{e.preventDefault();save();}} role='dialog' aria-modal='true' aria-labelledby='lv-t' className='w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl'>
   <div className='mb-4 flex items-start justify-between'><h3 id='lv-t' className='text-[18px] font-semibold'>{dlg.id?'Edit leave':'Book leave'}</h3><button type='button' aria-label='Close' onClick={()=>setDlg(null)} className='grid h-8 w-8 place-items-center rounded-full hover:bg-slate-100'><X size={16}/></button></div>
   <div className='grid grid-cols-2 gap-3'>
    <div className='col-span-2'><label className='label' htmlFor='lv-s'>Team member</label><select id='lv-s' data-native required className={field} value={form.doctor||''} onChange={e=>setForm({...form,doctor:e.target.value})}>{people.map(p=><option key={p}>{p}</option>)}</select></div>
    <div className='col-span-2'><label className='label'>Type</label><div className='flex gap-2'>{TYPES.map(([k,l])=><button key={k} type='button' aria-pressed={form.type===k} onClick={()=>setForm({...form,type:k})} className={`h-10 flex-1 rounded-xl border text-[14px] font-medium ${form.type===k?'border-[#1976D2] bg-[#1976D2]/5 text-[#1976D2]':'border-slate-200 text-slate-700'}`}>{l}</button>)}</div></div>
    <div><label className='label' htmlFor='lv-f'>First day</label><input id='lv-f' type='date' required className={field} value={form.dateFrom||''} onChange={e=>setForm({...form,dateFrom:e.target.value,dateTo:form.dateTo&&form.dateTo<e.target.value?e.target.value:form.dateTo})}/></div>
    <div><label className='label' htmlFor='lv-e'>Last day</label><input id='lv-e' type='date' min={form.dateFrom} className={field} value={form.dateTo||''} onChange={e=>setForm({...form,dateTo:e.target.value})}/></div>
    <div className='col-span-2'><label className='label' htmlFor='lv-r'>Reason (optional)</label><input id='lv-r' className={field} value={form.reason||''} onChange={e=>setForm({...form,reason:e.target.value})}/></div></div>
   <p className='mt-3 text-[13px] text-slate-500'>Days off: <b className='text-slate-800'>{dayCount(form.dateFrom,form.dateTo)}</b></p>
   <div className='mt-5 flex justify-end gap-2'><button type='button' onClick={()=>setDlg(null)} className='btn-outline'>Cancel</button><button type='submit' disabled={busy} className='rounded-xl bg-[#1976D2] px-5 py-2 text-[14px] font-semibold text-white disabled:opacity-50'>{busy?'Saving…':'Save'}</button></div></form></div>}
  {del&&<div className='fixed inset-0 z-[61] grid place-items-center bg-slate-900/40 p-4'><div role='alertdialog' aria-modal='true' aria-labelledby='lv-del' className='w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl'><h3 id='lv-del' className='text-[17px] font-semibold'>Cancel this leave?</h3><p className='mt-2 text-[14px] text-slate-600'>{del.payload.doctor} · {del.payload.dateFrom?`${fmtDate(del.payload.dateFrom)} – ${fmtDate(end(del.payload))}`:'recurring'}. The booking is archived and kept in history.</p>
   <div className='mt-5 flex justify-end gap-2'><button type='button' autoFocus onClick={()=>setDel(null)} className='btn-outline'>Keep it</button><button type='button' disabled={busy} onClick={remove} className='rounded-xl bg-red-600 px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-50'>{busy?'Cancelling…':'Yes, cancel'}</button></div></div></div>}
 </div>;
}
