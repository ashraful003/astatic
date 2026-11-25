'use client';
// Patients → Report: patients who came in to show their test reports to a doctor.
// The front desk adds them, the doctor confirms the report was reviewed, and they leave the list.
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {CheckCircle2,Clock,Plus,RefreshCw,Search,Trash2,UserPlus,X} from 'lucide-react';
import {api} from '@/lib/api';
import {useMeta2 as useMeta,Row} from '@/lib/meta';
import {useToast} from '../ui';
import {useAuth} from '../AuthProvider';

type Pat={id:string;name:string;code:string;phone:string};
const hm=(iso:string)=>{const d=new Date(iso);return isNaN(+d)?'':d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});};
const day=(iso:string)=>{const d=new Date(iso);return isNaN(+d)?'':d.toLocaleDateString('en-GB',{day:'2-digit',month:'short'});};
const waited=(iso:string,now:number)=>{const m=Math.max(0,Math.round((now-Date.parse(iso))/60000));return m<1?'just now':m<60?`${m} min`:`${Math.floor(m/60)} h ${m%60} min`;};

export default function ReportQueue(){
 const meta=useMeta();const toast=useToast();const {user}=useAuth();
 const [rows,setRows]=useState<Row[]|null>(null);const [err,setErr]=useState('');const [busy,setBusy]=useState('');const [now,setNow]=useState(Date.now());
 const canAdd=meta.can('reportvisits','create');
 const act=(k:string)=>meta.resources.reportvisits?.actions.find(a=>a.key===k&&a.scope==='row');
 const canConfirm=!!act('confirm')&&meta.allowed('reportvisits',act('confirm')!);const canRemove=!!act('remove')&&meta.allowed('reportvisits',act('remove')!);
 const load=useCallback(()=>api<{data:Row[]}>('/modules/reportvisits?status=waiting&limit=500').then(r=>{setRows(r.data);setErr('');}).catch(e=>setErr(e.message)),[]);
 // new arrivals show up for the doctor without a refresh
 useEffect(()=>{if(!meta.loaded)return;load();const t=setInterval(()=>{if(document.visibilityState==='visible')load();},15000);const c=setInterval(()=>setNow(Date.now()),30000);return()=>{clearInterval(t);clearInterval(c);};},[meta.loaded,load]);
 const sorted=useMemo(()=>[...(rows||[])].sort((a,b)=>String(a.payload.arrivedAt||a.created_at).localeCompare(String(b.payload.arrivedAt||b.created_at))),[rows]);

 const [ask,setAsk]=useState<Row|null>(null);
 useEffect(()=>{if(!ask)return;const h=(e:KeyboardEvent)=>{if(e.key==='Escape')setAsk(null);};document.addEventListener('keydown',h);return()=>document.removeEventListener('keydown',h);},[ask]);
 const run=async(r:Row,k:'confirm'|'remove')=>{setBusy(r.id+k);
  try{const x:any=await api(`/modules/reportvisits/${r.id}/actions/${k}`,{method:'POST',body:'{}'});toast.push('ok',x.message||'Done');setRows(l=>(l||[]).filter(i=>i.id!==r.id));}
  catch(e:any){toast.push('err',e.message);}finally{setBusy('');}};

 return <section aria-label='Waiting to show reports' className='space-y-4'>
  <div className='flex flex-wrap items-end justify-between gap-3'>
   <div><h2 className='text-[26px] font-medium leading-tight text-slate-900'>Waiting to show reports <span className='text-[15px] font-medium text-slate-800'>({sorted.length})</span></h2>
    <p className='mt-1 text-[17px] italic text-slate-500'>{user?.role==='doctor'?'Patients who came to show you their reports':'Patients who came to show their reports to a doctor'}</p></div>
   <button type='button' className='btn-outline' onClick={load}><RefreshCw size={14}/> Refresh</button></div>
  {canAdd&&<AddForm onAdded={load}/>}
  {err&&<p role='alert' className='rounded-lg bg-red-50 p-3 text-sm text-red-700'>{err}</p>}
  {rows===null&&!err?<div className='h-40 animate-pulse rounded-2xl border border-slate-100 bg-white'/>
  :!sorted.length?<div className='rounded-2xl border border-slate-100 bg-white py-14 text-center text-sm text-muted'>No one is waiting to show reports.{canAdd?' Add a patient above when they arrive.':''}</div>
  :<ol className='overflow-hidden rounded-2xl border border-slate-100 bg-white'>{sorted.map((r,i)=>{const p=r.payload;const at=String(p.arrivedAt||r.created_at);
   return <li key={r.id} className='flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-slate-100 px-5 py-3.5 last:border-0 hover:bg-slate-50'>
    <span className='w-6 text-sm tabular-nums text-muted'>{i+1}</span>
    <div className='min-w-[190px] flex-1'><p className='text-[16px] font-medium text-slate-900'>{p.patient}</p><p className='text-[12.5px] text-muted'>{[p.patientCode,p.doctor&&`for ${p.doctor}`].filter(Boolean).join(' · ')}</p></div>
    <p className='min-w-[160px] max-w-[320px] flex-1 text-[13.5px] text-slate-700'>{p.reportNote?String(p.reportNote):<span className='text-muted'>No report named</span>}</p>
    <p className='inline-flex min-w-[130px] items-center gap-1.5 text-[13px] text-slate-600'><Clock size={14}/> {hm(at)} · {day(at)}<span className='text-muted'>({waited(at,now)})</span></p>
    <div className='ml-auto flex items-center gap-2'>
     {canConfirm&&<button type='button' disabled={!!busy} className='inline-flex items-center gap-1.5 rounded bg-[#2F855A] px-4 py-2 text-[14px] font-medium text-white hover:brightness-110 disabled:opacity-50' onClick={()=>setAsk(r)}><CheckCircle2 size={16}/> {busy===r.id+'confirm'?'Saving…':'Confirm reviewed'}</button>}
     {canRemove&&<button type='button' disabled={!!busy} aria-label={`Remove ${p.patient}`} title='Remove from the list (added by mistake or left)' className='icon-btn !text-red-600' onClick={()=>{if(confirm(`Remove ${p.patient} from the waiting list?`))run(r,'remove');}}><Trash2 size={16}/></button>}</div>
   </li>;})}</ol>}
  {ask&&<div className='fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)setAsk(null);}}>
   <div role='dialog' aria-modal='true' aria-labelledby='rv-ask' className='w-full max-w-[420px] rounded-2xl bg-white p-6 shadow-2xl'>
    <h3 id='rv-ask' className='text-[19px] font-semibold text-slate-900'>Confirm report reviewed?</h3>
    <p className='mt-2 text-[14.5px] text-slate-600'>Have you reviewed <b className='font-medium text-slate-900'>{String(ask.payload.patient)}</b>'s report{ask.payload.reportNote?` (${String(ask.payload.reportNote)})`:''}? The patient will leave this list.</p>
    <div className='mt-6 flex justify-end gap-3'>
     <button type='button' autoFocus className='btn-outline' onClick={()=>setAsk(null)}>No</button>
     <button type='button' disabled={!!busy} className='rounded bg-[#2F855A] px-6 py-2 text-[14px] font-medium text-white hover:brightness-110 disabled:opacity-50' onClick={async()=>{const r=ask;await run(r,'confirm');setAsk(null);}}>{busy?'Saving…':'Yes'}</button></div></div></div>}
 </section>;
}

// front desk: who came, which doctor they came for, and what they brought
function AddForm({onAdded}:{onAdded:()=>void}){
 const toast=useToast();const [q,setQ]=useState('');const [hits,setHits]=useState<Pat[]>([]);const [open,setOpen]=useState(false);const [pat,setPat]=useState<Pat|null>(null);
 const [docs,setDocs]=useState<string[]>([]);const [doc,setDoc]=useState('');const [note,setNote]=useState('');const [busy,setBusy]=useState(false);const [docErr,setDocErr]=useState('');
 const box=useRef<HTMLDivElement>(null);
 useEffect(()=>{api<{data:Row[]}>('/modules/staff?limit=300').then(r=>{const l=[...new Set(r.data.filter(x=>x.status==='active'&&x.payload.role==='doctor').map(x=>String(x.payload.name||'')))].filter(Boolean).sort();setDocs(l);}).catch(e=>setDocErr(e.message));},[]);
 useEffect(()=>{if(!open||pat)return;const t=setTimeout(()=>{api<{data:Row[]}>(`/modules/patients?q=${encodeURIComponent(q)}&limit=8`).then(r=>setHits(r.data.filter(x=>x.status==='active').map(x=>({id:x.id,name:String(x.payload.name),code:String(x.payload.patientCode||''),phone:String(x.payload.phone||'')})))).catch(()=>setHits([]));},220);return()=>clearTimeout(t);},[q,open,pat]);
 useEffect(()=>{if(!open)return;const h=(e:MouseEvent)=>{if(!box.current?.contains(e.target as Node))setOpen(false);};document.addEventListener('mousedown',h);return()=>document.removeEventListener('mousedown',h);},[open]);
 const choose=(p:Pat)=>{setPat(p);setQ(p.name);setOpen(false);};
 const submit=async(e:React.FormEvent)=>{e.preventDefault();if(!pat){toast.push('err','Search and choose the patient first.');return;}if(!doc){toast.push('err','Choose the doctor.');return;}
  setBusy(true);try{await api('/modules/reportvisits',{method:'POST',body:JSON.stringify({patient:pat.name,doctor:doc,reportNote:note.trim()})});toast.push('ok',`${pat.name} added to the waiting list.`);setPat(null);setQ('');setNote('');onAdded();}
  catch(x:any){toast.push('err',x.message);}finally{setBusy(false);}};
 return <form onSubmit={submit} className='rounded-2xl border border-slate-100 bg-white p-4' aria-label='Add a patient who came to show reports'>
  <p className='mb-3 inline-flex items-center gap-2 text-[15px] font-semibold text-slate-800'><UserPlus size={17}/> Patient came to show a report</p>
  <div className='grid gap-3 md:grid-cols-[1.4fr_1fr_1.4fr_auto] md:items-end'>
   <div ref={box} className='relative'><label className='label' htmlFor='rv-pat'>Patient</label>
    <div className='relative'><input id='rv-pat' className='field !pr-9' placeholder='Search by name, ID or phone' autoComplete='off' value={q} onFocus={()=>{if(!pat)setOpen(true);}} onChange={e=>{setQ(e.target.value);setPat(null);setOpen(true);}}/>
     {pat?<button type='button' aria-label='Choose another patient' className='absolute right-2 top-2.5 text-slate-400 hover:text-red-600' onClick={()=>{setPat(null);setQ('');setOpen(true);}}><X size={16}/></button>:<Search size={16} className='pointer-events-none absolute right-3 top-3 text-slate-400'/>}</div>
    {open&&!pat&&<ul className='absolute left-0 right-0 z-30 mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg'>{hits.length?hits.map(h=><li key={h.id}><button type='button' className='block w-full px-4 py-2 text-left text-[14px] hover:bg-slate-50' onClick={()=>choose(h)}><b className='font-medium'>{h.name}</b><span className='block text-[12px] text-muted'>{[h.code,h.phone].filter(Boolean).join(' · ')}</span></button></li>):<li className='px-4 py-3 text-sm text-muted'>{q.trim()?'No patient found.':'Type to search.'}</li>}</ul>}</div>
   <div><label className='label' htmlFor='rv-doc'>Doctor</label>
    <select data-native id='rv-doc' className='field' value={doc} onChange={e=>setDoc(e.target.value)}><option value=''>{docErr?'Could not load doctors':'Choose a doctor'}</option>{docs.map(d=><option key={d}>{d}</option>)}</select></div>
   <div><label className='label' htmlFor='rv-note'>Report (optional)</label><input id='rv-note' className='field' maxLength={300} placeholder='e.g. CBC, Ultrasound, Skin biopsy' value={note} onChange={e=>setNote(e.target.value)}/></div>
   <button className='btn-primary' disabled={busy}><Plus size={15}/> {busy?'Adding…':'Add to list'}</button></div>
 </form>;
}
