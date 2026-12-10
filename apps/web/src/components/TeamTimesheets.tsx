'use client';
// Team → Timesheets: who came in, when, and for how long. Add, correct, mark present/late/absent/leave,
// remove, filter by period, person and status, and export. Records are the clinic's attendance table.
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {CalendarDays,Clock,Download,Pencil,Plus,Search,Trash2,UserX,Users,X,AlarmClock} from 'lucide-react';
import {api} from '@/lib/api';
import {downloadCsv,fmtDate} from '@/lib/format';
import {useMeta,Row} from '@/lib/meta';
import {useToast} from './ui';

const ST:[string,string,string][]=[['present','Present','bg-green-50 text-green-700'],['late','Late','bg-amber-50 text-amber-800'],['absent','Absent','bg-red-50 text-red-700'],['leave','Leave','bg-purple-50 text-purple-700']];
const ymd=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const back=(n:number)=>ymd(new Date(Date.now()-n*864e5));
const RANGES:[string,string,()=>[string,string]][]=[['week','This week',()=>{const t=new Date();return [ymd(new Date(t.getTime()-((t.getDay()+1)%7)*864e5)),ymd(t)];}],['7d','Last 7 days',()=>[back(6),ymd(new Date())]],['month','This month',()=>[ymd(new Date()).slice(0,8)+'01',ymd(new Date())]],['30d','Last 30 days',()=>[back(29),ymd(new Date())]],['90d','Last 90 days',()=>[back(89),ymd(new Date())]],['all','All time',()=>['2000-01-01','2100-01-01']]];
const mins=(a?:string,b?:string)=>{if(!a||!b)return 0;const [h1,m1]=a.split(':').map(Number),[h2,m2]=b.split(':').map(Number);return Math.max(0,h2*60+m2-(h1*60+m1));};
const hrs=(m:number)=>m?`${Math.floor(m/60)}h ${String(m%60).padStart(2,'0')}m`:'—';
const ini=(s:string)=>String(s||'?').replace(/^dr\.?\s+/i,'').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();

export default function TeamTimesheets(){
 const meta=useMeta();const toast=useToast();
 const [rows,setRows]=useState<Row[]|null>(null);const [staff,setStaff]=useState<string[]>([]);const [err,setErr]=useState('');
 const [range,setRange]=useState('30d');const [from,setFrom]=useState(back(29));const [to,setTo]=useState(ymd(new Date()));
 const [who,setWho]=useState('');const [st,setSt]=useState('');const [q,setQ]=useState('');
 const [dlg,setDlg]=useState<{id?:string}|null>(null);const [form,setForm]=useState<Record<string,string>>({});const [busy,setBusy]=useState(false);const [del,setDel]=useState<Row|null>(null);
 const canAdd=meta.can('attendance','create');const canEdit=meta.can('attendance','edit');const canDel=meta.can('attendance','archive');
 const load=useCallback(async()=>{try{const r=await api<any>('/modules/attendance?limit=1000');setRows(r.data||[]);setErr('');}catch(e:any){setErr(e.message);}},[]);
 useEffect(()=>{load();api<any>('/modules/team/schedule').then(r=>setStaff((r.staff||[]).map((s:any)=>s.name))).catch(()=>{});},[load]);
 const pick=(k:string)=>{setRange(k);const r=RANGES.find(x=>x[0]===k);if(r){const [f,t]=r[2]();setFrom(f);setTo(t);}};
 // every filter except the status tab, so each tab's count stays the same whichever tab is open
 const base=useMemo(()=>(rows||[]).filter(r=>{const p=r.payload;const d=String(p.date||'');if(d<from||d>to)return false;if(who&&p.staff!==who)return false;if(q.trim()&&!`${p.staff} ${p.notes||''}`.toLowerCase().includes(q.trim().toLowerCase()))return false;return true;})
  .sort((a,b)=>String(b.payload.date).localeCompare(String(a.payload.date))||String(a.payload.staff).localeCompare(String(b.payload.staff))),[rows,from,to,who,q]);
 const list=useMemo(()=>st?base.filter(r=>r.status===st):base,[base,st]);
 const total=list.reduce((s,r)=>s+mins(r.payload.checkIn,r.payload.checkOut),0);
 const count=(s:string)=>s?base.filter(r=>r.status===s).length:base.length;
 const people=[...new Set([...staff,...(rows||[]).map(r=>String(r.payload.staff||''))].filter(Boolean))].sort();
 const open=(r?:Row)=>{setDlg({id:r?.id});setForm(r?{staff:r.payload.staff,date:r.payload.date,checkIn:r.payload.checkIn||'',checkOut:r.payload.checkOut||'',notes:r.payload.notes||'',status:r.status}:{staff:who||people[0]||'',date:ymd(new Date()),checkIn:'09:00',checkOut:'17:00',notes:'',status:'present'});};
 const save=async()=>{if(form.checkIn&&form.checkOut&&mins(form.checkIn,form.checkOut)===0){toast.push('err','Check out must be after check in.');return;}setBusy(true);
  try{const body={staff:form.staff,date:form.date,checkIn:form.checkIn,checkOut:form.checkOut,notes:form.notes};let id=dlg?.id;
   if(id)await api(`/modules/attendance/${id}`,{method:'PATCH',body:JSON.stringify(body)});else{const r:any=await api('/modules/attendance',{method:'POST',body:JSON.stringify(body)});id=(r.data||r).id;}
   const cur=rows?.find(x=>x.id===id);if(form.status&&(dlg?.id?cur?.status!==form.status:form.status!=='present'))await api(`/modules/attendance/${id}/actions/set_status`,{method:'POST',body:JSON.stringify({status:form.status})});
   toast.push('ok',dlg?.id?'Timesheet updated':'Timesheet added');setDlg(null);await load();}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const setStatus=async(r:Row,s:string)=>{try{await api(`/modules/attendance/${r.id}/actions/set_status`,{method:'POST',body:JSON.stringify({status:s})});toast.push('ok',`${r.payload.staff}: ${s}`);await load();}catch(e:any){toast.push('err',e.message);}};
 const remove=async()=>{if(!del)return;setBusy(true);try{await api(`/modules/attendance/${del.id}`,{method:'DELETE'});toast.push('ok','Timesheet removed');setDel(null);await load();}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const csv=()=>downloadCsv(`timesheets-${from}-to-${to}.csv`,[{key:'staff',label:'Team member'},{key:'date',label:'Date'},{key:'checkIn',label:'Check in'},{key:'checkOut',label:'Check out'},{key:'hours',label:'Hours'},{key:'status',label:'Status'},{key:'notes',label:'Notes'}],list.map(r=>({...r.payload,hours:(mins(r.payload.checkIn,r.payload.checkOut)/60).toFixed(2),status:r.status})));
 const field='h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-[14.5px] outline-none focus:border-[#1976D2] focus:ring-2 focus:ring-[#1976D2]/15';

 return <div>
  <div className='mb-4 flex flex-wrap items-center gap-3'><h2 className='text-[22px] font-semibold text-slate-900'>Timesheets <span className='text-[14px] font-normal text-slate-500'>{list.length}</span></h2>
   <div className='ml-auto flex gap-2'><button type='button' disabled={!list.length} onClick={csv} className='inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[14.5px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50'><Download size={16}/> Export CSV</button>
    {canAdd&&<button type='button' onClick={()=>open()} className='inline-flex h-11 items-center gap-2 rounded-xl bg-[#1976D2] px-5 text-[15px] font-semibold text-white hover:brightness-110'><Plus size={17}/> Add timesheet</button>}</div></div>
  <div className='mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3'>
   <label className='relative inline-flex items-center'><CalendarDays size={15} className='pointer-events-none absolute left-3 text-slate-500'/><select data-native aria-label='Period' value={range} onChange={e=>pick(e.target.value)} className='h-11 appearance-none rounded-xl border border-slate-200 bg-white pl-9 pr-4 text-[14.5px]'>{RANGES.map(([k,l])=><option key={k} value={k}>{l}</option>)}<option value='custom'>Custom dates</option></select></label>
   {range==='custom'&&<><input aria-label='From date' type='date' value={from} onChange={e=>setFrom(e.target.value)} className='h-11 rounded-xl border border-slate-200 px-3 text-[14px]'/><input aria-label='To date' type='date' value={to} onChange={e=>setTo(e.target.value)} className='h-11 rounded-xl border border-slate-200 px-3 text-[14px]'/></>}
   <label className='relative inline-flex items-center'><Users size={15} className='pointer-events-none absolute left-3 text-slate-500'/><select data-native aria-label='Team member' value={who} onChange={e=>setWho(e.target.value)} className='h-11 appearance-none rounded-xl border border-slate-200 bg-white pl-9 pr-4 text-[14.5px]'><option value=''>Everyone</option>{people.map(p=><option key={p}>{p}</option>)}</select></label>
   <div className='flex flex-wrap gap-1' role='tablist' aria-label='Status'>{[['','All'],...ST.map(s=>[s[0],s[1]])].map(([k,l])=><button key={k} type='button' role='tab' aria-selected={st===k} onClick={()=>setSt(k)} className={`h-10 rounded-full px-4 text-[14px] ${st===k?'bg-[#0F1E3D] font-medium text-white':'text-slate-600 hover:bg-slate-100'}`}>{l}<span className={`ml-1.5 tabular-nums ${st===k?'text-white/80':'text-slate-400'}`}>{count(k)}</span></button>)}</div>
   <label className='relative ml-auto block w-[220px]'><Search size={15} className='pointer-events-none absolute left-3.5 top-3.5 text-slate-400'/><input aria-label='Search timesheets' placeholder='Search name or note…' value={q} onChange={e=>setQ(e.target.value)} className='h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-[14.5px] outline-none focus:border-[#1976D2]'/></label>
  </div>
  <div className='mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>{([[<Clock key='a' size={17}/>,hrs(total),'Hours worked'],[<Users key='b' size={17}/>,String(new Set(list.map(r=>r.payload.staff)).size),'People'],[<AlarmClock key='c' size={17}/>,String(count('late')),'Late arrivals'],[<UserX key='d' size={17}/>,String(count('absent')),'Absences']] as [React.ReactNode,string,string][]).map(([ic,v,l])=><div key={l} className='rounded-2xl border border-slate-200 bg-white px-5 py-4'><div className='flex items-center gap-3'><span className='grid h-9 w-9 place-items-center rounded-full bg-[#EEF3F8] text-[#3D5A80]'>{ic}</span><p className='text-[22px] font-semibold tabular-nums'>{v}</p></div><p className='mt-1.5 text-[14px] text-slate-600'>{l}</p></div>)}</div>
  {err&&<p role='alert' className='mb-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-700'>{err}</p>}
  {!rows?(!err&&<div className='h-72 animate-pulse rounded-2xl bg-white'/>):<div className='overflow-x-auto rounded-2xl border border-slate-200 bg-white'><table className='plain w-full min-w-[860px] text-left text-[14.5px]'>
   <thead><tr><th className='py-4 !pl-5'>Team member</th><th>Date</th><th>Check in</th><th>Check out</th><th>Hours</th><th>Status</th><th>Notes</th><th><span className='sr-only'>Actions</span></th></tr></thead>
   <tbody>{list.map(r=>{const p=r.payload;const s=ST.find(x=>x[0]===r.status);return <tr key={r.id} className='border-t border-slate-100'>
    <td className='py-3 pl-5'><span className='flex items-center gap-2.5'><span className='grid h-8 w-8 place-items-center rounded-full bg-[#EEF3F8] text-[11.5px] font-semibold text-slate-600'>{ini(p.staff)}</span>{p.staff}</span></td>
    <td>{fmtDate(p.date)}</td><td className='tabular-nums'>{p.checkIn||'—'}</td><td className='tabular-nums'>{p.checkOut||'—'}</td><td className='tabular-nums'>{hrs(mins(p.checkIn,p.checkOut))}</td>
    <td>{canEdit?<select data-native aria-label={`Status for ${p.staff} on ${p.date}`} value={r.status} onChange={e=>setStatus(r,e.target.value)} className={`h-8 rounded-full border-0 px-3 text-[12.5px] font-semibold ${s?.[2]||''}`}>{ST.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>:<span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${s?.[2]||''}`}>{s?.[1]||r.status}</span>}</td>
    <td className='max-w-[220px] truncate text-slate-600'>{p.notes||'—'}</td>
    <td className='pr-4'><div className='flex justify-end gap-1'>{canEdit&&<button type='button' aria-label={`Edit timesheet for ${p.staff} on ${p.date}`} onClick={()=>open(r)} className='grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100'><Pencil size={15}/></button>}{canDel&&<button type='button' aria-label={`Remove timesheet for ${p.staff} on ${p.date}`} onClick={()=>setDel(r)} className='grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600'><Trash2 size={15}/></button>}</div></td></tr>;})}
    {!list.length&&<tr><td colSpan={8} className='py-12 text-center text-slate-500'>No timesheets in this period.</td></tr>}</tbody></table></div>}

  {dlg&&<div className='fixed inset-0 z-[60] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setDlg(null);}}><form onSubmit={e=>{e.preventDefault();save();}} role='dialog' aria-modal='true' aria-labelledby='ts-t' className='w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl'>
   <div className='mb-4 flex items-start justify-between'><h3 id='ts-t' className='text-[18px] font-semibold'>{dlg.id?'Edit timesheet':'Add timesheet'}</h3><button type='button' aria-label='Close' onClick={()=>setDlg(null)} className='grid h-8 w-8 place-items-center rounded-full hover:bg-slate-100'><X size={16}/></button></div>
   <div className='grid grid-cols-2 gap-3'>
    <div className='col-span-2'><label className='label' htmlFor='ts-s'>Team member</label><select id='ts-s' data-native required className={field} value={form.staff||''} onChange={e=>setForm({...form,staff:e.target.value})}>{people.map(p=><option key={p}>{p}</option>)}</select></div>
    <div><label className='label' htmlFor='ts-d'>Date</label><input id='ts-d' type='date' required max={ymd(new Date())} className={field} value={form.date||''} onChange={e=>setForm({...form,date:e.target.value})}/></div>
    <div><label className='label' htmlFor='ts-st'>Status</label><select id='ts-st' data-native className={field} value={form.status||'present'} onChange={e=>setForm({...form,status:e.target.value})}>{ST.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></div>
    <div><label className='label' htmlFor='ts-i'>Check in</label><input id='ts-i' type='time' className={field} value={form.checkIn||''} onChange={e=>setForm({...form,checkIn:e.target.value})}/></div>
    <div><label className='label' htmlFor='ts-o'>Check out</label><input id='ts-o' type='time' className={field} value={form.checkOut||''} onChange={e=>setForm({...form,checkOut:e.target.value})}/></div>
    <div className='col-span-2'><label className='label' htmlFor='ts-n'>Notes (optional)</label><input id='ts-n' className={field} value={form.notes||''} onChange={e=>setForm({...form,notes:e.target.value})}/></div></div>
   <p className='mt-3 text-[13px] text-slate-500'>Hours: <b className='text-slate-800'>{hrs(mins(form.checkIn,form.checkOut))}</b></p>
   <div className='mt-5 flex justify-end gap-2'><button type='button' onClick={()=>setDlg(null)} className='btn-outline'>Cancel</button><button type='submit' disabled={busy} className='rounded-xl bg-[#1976D2] px-5 py-2 text-[14px] font-semibold text-white disabled:opacity-50'>{busy?'Saving…':'Save'}</button></div></form></div>}
  {del&&<div className='fixed inset-0 z-[61] grid place-items-center bg-slate-900/40 p-4'><div role='alertdialog' aria-modal='true' aria-labelledby='ts-del' className='w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl'><h3 id='ts-del' className='text-[17px] font-semibold'>Remove this timesheet?</h3><p className='mt-2 text-[14px] text-slate-600'>{del.payload.staff} · {fmtDate(del.payload.date)}. This cannot be undone.</p>
   <div className='mt-5 flex justify-end gap-2'><button type='button' autoFocus onClick={()=>setDel(null)} className='btn-outline'>No</button><button type='button' disabled={busy} onClick={remove} className='rounded-xl bg-red-600 px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-50'>{busy?'Removing…':'Yes, remove'}</button></div></div></div>}
 </div>;
}
