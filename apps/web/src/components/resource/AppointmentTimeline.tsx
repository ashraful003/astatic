'use client';
// Patient card → Appointments (Pabau-style timeline): filter chips, TODAY marker, upcoming cards and
// past visits grouped by month and day, with notes, Raise invoice, reinstate, rebook and quick actions.
import React,{useEffect,useMemo,useState} from 'react';
import {CalendarPlus,ChevronLeft,FileText,Filter,MoreVertical,Pencil,Plus,RotateCcw,X} from 'lucide-react';
import {api} from '@/lib/api';
import {pretty} from '@/lib/format';
import {useToast} from '../ui';

type Any=Record<string,any>;
const ACTIVE=['pending','confirmed','rescheduled','checked_in','in_progress'];
const BADGE:Record<string,[string,string]>={pending:['Waiting','bg-[#EEF3F8] text-slate-700'],confirmed:['Waiting','bg-[#EEF3F8] text-slate-700'],rescheduled:['Rescheduled','bg-[#EEF3F8] text-slate-700'],checked_in:['Arrived','bg-[#E3F2FD] text-[#1565C0]'],in_progress:['With doctor','bg-purple-50 text-purple-700'],completed:['Complete','bg-green-50 text-green-700'],follow_up:['Complete','bg-green-50 text-green-700'],cancelled:['Cancelled','bg-slate-100 text-slate-600'],no_show:['No show','bg-amber-50 text-amber-800']};
const ini=(s:string)=>String(s||'?').replace(/^dr\.?\s+/i,'').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const t12=(dt:string)=>{const h=Number(dt.slice(11,13)),m=dt.slice(14,16);return `${h%12||12}:${m} ${h<12?'AM':'PM'}`;};
const day=(dt:string)=>new Date(String(dt).slice(0,10)+'T00:00');
const local=()=>{const d=new Date();const p=(x:number)=>String(x).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;};
const noteLines=(s:string)=>String(s||'').split('\n').map(x=>x.trim()).filter(Boolean);

export default function AppointmentTimeline({appointments,invoices,orgName,canEdit,canInvoice,onChanged,onRaise,onRebook,onBook,onTogglePanel}:{appointments:Any[];invoices:Any[]|null;orgName:string;canEdit:boolean;canInvoice:boolean;onChanged:()=>Promise<any>|void;onRaise?:(list:Any[])=>void;onRebook?:(a:Any)=>void;onBook?:()=>void;onTogglePanel?:()=>void}){
 const toast=useToast();
 const [chip,setChip]=useState<'all'|'upcoming'|'past'|'cancelled'|'no_show'>('all');
 const [fOpen,setFOpen]=useState(false);const [flt,setFlt]=useState({doctor:'',service:'',from:'',to:''});const [draft,setDraft]=useState(flt);
 const [noteFor,setNoteFor]=useState('');const [note,setNote]=useState('');const [busy,setBusy]=useState('');const [menu,setMenu]=useState('');
 const [dlg,setDlg]=useState<{kind:'reschedule'|'cancel';a:Any}|null>(null);const [edit,setEdit]=useState<{a:Any;i:number;text:string}|null>(null);const [form,setForm]=useState<Any>({});
 useEffect(()=>{if(!menu&&!fOpen)return;const c=()=>{setMenu('');};window.addEventListener('click',c);return()=>window.removeEventListener('click',c);},[menu,fOpen]);
 const now=local();
 const doctors=[...new Set(appointments.map(a=>String(a.doctor||'')).filter(Boolean))].sort();const services=[...new Set(appointments.map(a=>String(a.service||'')).filter(Boolean))].sort();
 const pass=(a:Any)=>(!flt.doctor||a.doctor===flt.doctor)&&(!flt.service||a.service===flt.service)&&(!flt.from||String(a.dateTime).slice(0,10)>=flt.from)&&(!flt.to||String(a.dateTime).slice(0,10)<=flt.to);
 const base=appointments.filter(pass);
 const isUp=(a:Any)=>String(a.dateTime)>=now&&ACTIVE.includes(a.status);
 const groups={all:base,upcoming:base.filter(isUp),past:base.filter(a=>!isUp(a)&&!['cancelled','no_show'].includes(a.status)),cancelled:base.filter(a=>a.status==='cancelled'),no_show:base.filter(a=>a.status==='no_show')};
 const shown=groups[chip];const up=shown.filter(isUp).sort((a,b)=>String(a.dateTime).localeCompare(String(b.dateTime)));const rest=shown.filter(a=>!isUp(a)).sort((a,b)=>String(b.dateTime).localeCompare(String(a.dateTime)));
 const months=useMemo(()=>{const m=new Map<string,Map<string,Any[]>>();for(const a of rest){const mk=String(a.dateTime).slice(0,7),dk=String(a.dateTime).slice(0,10);if(!m.has(mk))m.set(mk,new Map());const d=m.get(mk)!;d.set(dk,[...(d.get(dk)||[]),a]);}return [...m.entries()];},[rest]);
 const invFor=(a:Any)=>(invoices||[]).find(i=>String(i.appointment||'')===a.id&&!['cancelled'].includes(i.status));
 const act=async(a:Any,key:string,body:Any={},ok?:string)=>{setBusy(a.id+key);try{const r:any=await api(`/modules/appointments/${a.id}/actions/${key}`,{method:'POST',body:JSON.stringify(body)});toast.push('ok',ok||r?.message||'Done');await onChanged();return true;}catch(e:any){toast.push('err',e.message);return false;}finally{setBusy('');}};
 const saveNote=async(a:Any)=>{if(!note.trim())return;if(await act(a,'add_note',{note:note.trim()},'Note added')){setNoteFor('');setNote('');}};
 const saveEdit=async()=>{if(!edit)return;const lines=noteLines(edit.a.notes);const t=edit.text.trim();if(t)lines[edit.i]=t.replace(/\s*\n\s*/g,' ');else lines.splice(edit.i,1);setBusy('edit');try{await api(`/modules/appointments/${edit.a.id}`,{method:'PATCH',body:JSON.stringify({notes:lines.join('\n')})});toast.push('ok',t?'Note saved':'Note removed');setEdit(null);await onChanged();}catch(e:any){toast.push('err',e.message);}finally{setBusy('');}};
 const field='h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-[14.5px] outline-none focus:border-[#1976D2] focus:ring-2 focus:ring-[#1976D2]/15';
 const fCount=Object.values(flt).filter(Boolean).length;

 const Menu=({a}:{a:Any})=>{const items:[string,()=>void,boolean][]=[
   ['Open in calendar',()=>{window.location.href=`/module/appointments/calendar?date=${String(a.dateTime).slice(0,10)}`;},true],
   ['Confirm',()=>act(a,'confirm',{}, 'Appointment confirmed'),canEdit&&['pending','rescheduled'].includes(a.status)],
   ['Check in',()=>act(a,'check_in',{},'Checked in'),canEdit&&['pending','confirmed','rescheduled'].includes(a.status)],
   ['Reschedule…',()=>{setForm({dateTime:String(a.dateTime).slice(0,16),reason:''});setDlg({kind:'reschedule',a});},canEdit&&['pending','confirmed','rescheduled'].includes(a.status)],
   ['Mark as no-show',()=>act(a,'no_show',{},'Marked as no-show'),canEdit&&['pending','confirmed','rescheduled'].includes(a.status)],
   ['Rebook',()=>onRebook?.(a),!!onRebook],
   ['Cancel appointment…',()=>{setForm({reason:''});setDlg({kind:'cancel',a});},canEdit&&['pending','confirmed','rescheduled','checked_in'].includes(a.status)]];
  return <div className='relative'><button type='button' aria-label={`More for ${a.service||'appointment'}`} aria-haspopup='menu' aria-expanded={menu===a.id} onClick={e=>{e.stopPropagation();setMenu(m=>m===a.id?'':a.id);}} className='grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100'><MoreVertical size={17}/></button>
   {menu===a.id&&<div role='menu' onClick={e=>e.stopPropagation()} className='absolute right-0 top-full z-30 mt-1 w-56 rounded-xl border border-slate-200 bg-white py-1 shadow-xl'>{items.filter(x=>x[2]).map(([l,fn])=><button key={l} type='button' role='menuitem' onClick={()=>{setMenu('');fn();}} className={`block w-full px-4 py-2 text-left text-[14px] hover:bg-slate-50 ${l.startsWith('Cancel')?'text-red-600':'text-slate-700'}`}>{l}</button>)}</div>}</div>;};
 const Notes=({a}:{a:Any})=><>{noteLines(a.notes).length>0&&<ul className='mt-1.5 space-y-0.5'>{(()=>{const all=noteLines(a.notes);const off=Math.max(0,all.length-3);return all.slice(-3).map((l,i)=><li key={i}>{canEdit?<button type='button' title='Edit note' onClick={()=>setEdit({a,i:off+i,text:l})} className='group inline-flex max-w-full items-center gap-1.5 rounded-md bg-[#FFF4D6] px-2 py-0.5 text-left text-[13px] text-slate-700 hover:ring-1 hover:ring-amber-300'><span className='truncate'>{l}</span><Pencil size={11} className='shrink-0 opacity-0 group-hover:opacity-60'/></button>:<span className='inline-block rounded-md bg-[#FFF4D6] px-2 py-0.5 text-[13px] text-slate-700'>{l}</span>}</li>);})()}</ul>}
  {noteFor===a.id?<form onSubmit={e=>{e.preventDefault();saveNote(a);}} className='mt-2 flex gap-2'><input autoFocus aria-label='New note' className={`${field} h-10`} placeholder='Write a note for this visit…' value={note} onChange={e=>setNote(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){setNoteFor('');}}}/><button type='submit' disabled={!note.trim()||busy===a.id+'add_note'} className='h-10 rounded-xl bg-[#1976D2] px-4 text-[13.5px] font-semibold text-white disabled:opacity-50'>Save</button><button type='button' onClick={()=>setNoteFor('')} className='h-10 rounded-xl px-3 text-[13.5px] text-slate-600 hover:bg-slate-100'>Cancel</button></form>
  :canEdit&&<button type='button' onClick={()=>{setNoteFor(a.id);setNote('');}} className='mt-1 inline-flex items-center gap-1.5 text-[13.5px] text-slate-600 hover:text-[#1976D2]'><Plus size={14}/> Add note</button>}</>;
 const Badge=({s}:{s:string})=>{const [l,c]=BADGE[s]||[pretty(s),'bg-slate-100 text-slate-700'];return <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${c}`}>{l}</span>;};
 const RaiseBtn=({list}:{list:Any[]})=>{const live=list.filter(a=>!['cancelled','no_show'].includes(a.status));if(!canInvoice||!onRaise||!live.length)return null;const inv=live.length===1?invFor(live[0]):undefined;
  return <button type='button' onClick={()=>onRaise(live)} className='inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-[14px] font-medium text-[#1E6FB8] hover:bg-[#F3F9FD]'><FileText size={15}/>{inv?'View invoice':'Raise invoice'}</button>;};

 return <div className='relative'>
  {edit&&<div className='fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4' onClick={()=>setEdit(null)}><div role='dialog' aria-label='Edit note' onClick={e=>e.stopPropagation()} className='w-full max-w-[650px] rounded-2xl bg-white shadow-2xl'>
   <div className='flex items-center justify-between border-b border-slate-100 px-7 py-5'><h3 className='text-[18px] font-semibold'>Edit note</h3><button type='button' aria-label='Close' onClick={()=>setEdit(null)} className='grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100'><X size={18}/></button></div>
   <div className='px-7 py-6'><textarea autoFocus aria-label='Note' value={edit.text} maxLength={1000} onChange={e=>setEdit({...edit,text:e.target.value})} className='h-32 w-full rounded-lg border-2 border-[#1976D2]/60 px-3.5 py-3 text-[15px] outline-none focus:border-[#1976D2]'/>
    <div className='mt-5 flex justify-end gap-3'><button type='button' onClick={()=>setEdit(null)} className='h-11 rounded-full border border-slate-200 px-5 text-[15px] font-semibold text-slate-800 hover:bg-slate-50'>Cancel</button><button type='button' disabled={busy==='edit'} onClick={saveEdit} className='h-11 rounded-full bg-[#1565C0] px-5 text-[15px] font-semibold text-white disabled:opacity-50'>{busy==='edit'?'Saving…':'Save note'}</button></div></div></div></div>}
  <div className='mb-4 flex flex-wrap items-center gap-2'>
   {onTogglePanel&&<button type='button' aria-label='Show or hide the profile' onClick={onTogglePanel} className='hidden h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-white lg:grid'><ChevronLeft size={17}/></button>}
   <div className='flex flex-wrap gap-1.5' role='tablist' aria-label='Appointments'>{([['all','All'],['upcoming','Upcoming'],['past','Past'],['cancelled','Cancelled'],['no_show','No-shows']] as const).map(([k,l])=><button key={k} type='button' role='tab' aria-selected={chip===k} onClick={()=>setChip(k)} className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-[14.5px] font-medium ${chip===k?'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200':'text-slate-600 hover:bg-white'}`}>{l}<span className='rounded-md bg-slate-100 px-1.5 text-[12px] text-slate-600'>{groups[k].length}</span></button>)}</div>
   <div className='relative ml-auto'><button type='button' aria-label='Filter appointments' aria-expanded={fOpen} onClick={e=>{e.stopPropagation();setDraft(flt);setFOpen(v=>!v);}} className={`relative grid h-10 w-10 place-items-center rounded-lg ${fCount?'bg-[#EEF5FD] text-[#1976D2]':'text-slate-600 hover:bg-white'}`}><Filter size={18}/>{fCount>0&&<span className='absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-[#1976D2] text-[10px] font-bold text-white'>{fCount}</span>}</button>
    {fOpen&&<div onClick={e=>e.stopPropagation()} className='absolute right-0 top-full z-30 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-4 shadow-xl' role='dialog' aria-label='Filter appointments'>
     <p className='mb-3 text-[14px] font-semibold'>Filter appointments</p>
     <label className='label' htmlFor='tl-doc'>Doctor</label><select id='tl-doc' data-native className={field} value={draft.doctor} onChange={e=>setDraft({...draft,doctor:e.target.value})}><option value=''>Any doctor</option>{doctors.map(x=><option key={x}>{x}</option>)}</select>
     <label className='label mt-3' htmlFor='tl-svc'>Service</label><select id='tl-svc' data-native className={field} value={draft.service} onChange={e=>setDraft({...draft,service:e.target.value})}><option value=''>Any service</option>{services.map(x=><option key={x}>{x}</option>)}</select>
     <div className='mt-3 grid grid-cols-2 gap-2'><div><label className='label' htmlFor='tl-f'>From</label><input id='tl-f' type='date' className={field} value={draft.from} onChange={e=>setDraft({...draft,from:e.target.value})}/></div><div><label className='label' htmlFor='tl-t'>To</label><input id='tl-t' type='date' className={field} value={draft.to} onChange={e=>setDraft({...draft,to:e.target.value})}/></div></div>
     <div className='mt-4 flex justify-between'><button type='button' onClick={()=>{const e={doctor:'',service:'',from:'',to:''};setDraft(e);setFlt(e);setFOpen(false);}} className='text-[13.5px] text-slate-600 hover:underline'>Clear</button><button type='button' onClick={()=>{setFlt(draft);setFOpen(false);}} className='rounded-lg bg-[#1976D2] px-4 py-1.5 text-[13.5px] font-semibold text-white'>Apply</button></div></div>}</div>
  </div>

  <div className='relative flex gap-3'>
   {onBook&&canEdit&&<button type='button' aria-label='Book a new appointment' title='Book a new appointment' onClick={onBook} className='sticky top-2 grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#1E88E5] text-white shadow hover:brightness-110'><Pencil size={17}/></button>}
   <div className='relative min-w-0 flex-1 pl-9'>
    <span aria-hidden className='absolute bottom-2 left-[11px] top-3 w-px bg-slate-200'/>
    <div className='relative mb-4 flex items-center'><span aria-hidden className='absolute -left-9 grid h-6 w-6 place-items-center rounded-full border-2 border-[#1E88E5] bg-white'><span className='h-3 w-3 rounded-full bg-[#1E88E5]'/></span><span className='rounded-full border border-slate-200 bg-white px-3.5 py-1 text-[13px] font-semibold text-slate-800'>TODAY · {new Date().toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</span></div>
    {!shown.length&&<p className='mb-4 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-[14px] text-slate-500'>{fCount?'No appointments match the filter.':chip==='all'?'No appointments yet.':`No ${chip==='no_show'?'no-shows':chip} appointments.`}</p>}
    {up.map(a=>{const d=day(a.dateTime);return <div key={a.id} className='relative mb-3'><span aria-hidden className='absolute -left-9 top-6 h-6 w-6 rounded-full border-2 border-slate-300 bg-white'/>
     <div className='flex flex-wrap items-start gap-4 rounded-2xl border border-slate-200 bg-white p-4'>
      <div className='w-14 text-center'><p className='text-[22px] font-semibold leading-none'>{d.getDate()}</p><p className='mt-1 text-[11.5px] font-semibold uppercase text-slate-600'>{d.toLocaleDateString('en-GB',{month:'short'})}</p><p className='text-[11px] text-slate-400'>{d.getFullYear()}</p></div>
      <span className='grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#E5E9F0] text-[12px] font-semibold text-slate-700' title={a.doctor}>{ini(a.doctor)}</span>
      <div className='min-w-0 flex-1'><p className='flex flex-wrap items-center gap-2 text-[15.5px] font-semibold text-slate-900'>{a.service||'Consultation'}<Badge s={a.status}/></p>
       <p className='mt-0.5 text-[13.5px] text-slate-600'>({d.toLocaleDateString('en-GB',{weekday:'short'})}) {d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})} @ {t12(String(a.dateTime))} @ {a.branch||orgName}{a.doctor?` · ${a.doctor}`:''}</p><Notes a={a}/></div>
      <div className='flex items-center gap-1'><RaiseBtn list={[a]}/><Menu a={a}/></div></div></div>;})}
    {rest.length>0&&<div className='relative mb-3 mt-5 flex items-center gap-2'><span aria-hidden className='absolute -left-9 grid h-6 w-6 place-items-center rounded-full bg-white'><span className='h-4 w-4 rounded-full bg-[#1E88E5]'/></span><span className='text-[13.5px] font-bold uppercase tracking-wider text-slate-800'>{chip==='cancelled'?'Cancelled':chip==='no_show'?'No-shows':'Past'}</span><span className='text-[13px] text-slate-500'>{rest.length} appointment{rest.length===1?'':'s'}</span></div>}
    {months.map(([mk,days])=><div key={mk}>
     <div className='relative mb-2 mt-4 flex items-center gap-2'><span aria-hidden className='absolute -left-[33px] h-4 w-4 rounded-full border-2 border-slate-300 bg-white'/><span className='text-[13px] font-semibold uppercase tracking-wider text-slate-700'>{new Date(mk+'-01T00:00').toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</span><span className='text-[12.5px] text-slate-500'>{[...days.values()].reduce((s,l)=>s+l.length,0)} appointments</span></div>
     {[...days.entries()].map(([dk,list])=>{const d=new Date(dk+'T00:00');return <div key={dk} className='relative mb-4'><span aria-hidden className='absolute -left-9 top-1.5 h-6 w-6 rounded-full border-2 border-slate-300 bg-white'/>
      <div className='mb-2 flex items-center gap-2'><p className='text-[13.5px] font-semibold uppercase tracking-wide text-slate-800'>{d.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</p><span className='rounded-md bg-slate-100 px-1.5 text-[12px] text-slate-600'>{list.length}</span><span className='ml-auto'><RaiseBtn list={list}/></span></div>
      <ul className='divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-[#F8FAFC]'>{list.map(a=><li key={a.id} className='flex flex-wrap items-start gap-4 px-4 py-3.5'>
       <p className='w-16 shrink-0 pt-0.5 text-[16px] font-semibold leading-tight text-slate-800'>{t12(String(a.dateTime)).replace(' ',' ')}</p>
       <span className='grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#E5E9F0] text-[12px] font-semibold text-slate-700' title={a.doctor}>{ini(a.doctor)}</span>
       <div className='min-w-0 flex-1'><p className='flex flex-wrap items-center gap-2 text-[15px] font-semibold text-slate-900'>{a.service||'Consultation'}<Badge s={a.status}/></p><p className='text-[13.5px] text-slate-600'>{a.branch||orgName}{a.doctor?` · ${a.doctor}`:''}</p>{a.cancelReason&&<p className='text-[13px] italic text-slate-600'>Cancel reason: {a.cancelReason}</p>}<Notes a={a}/></div>
       <div className='flex items-center gap-1.5'>{['cancelled','no_show'].includes(a.status)&&canEdit&&<button type='button' disabled={busy===a.id+'reinstate'} onClick={()=>act(a,'reinstate',{},'Appointment reinstated')} className='inline-flex h-10 items-center gap-2 rounded-full bg-[#1E88E5] px-4 text-[14px] font-semibold text-white hover:brightness-110 disabled:opacity-50'><RotateCcw size={15}/> {busy===a.id+'reinstate'?'Reinstating…':'Reinstate'}</button>}
        {['cancelled','no_show'].includes(a.status)&&onRebook&&<button type='button' aria-label='Rebook' title='Rebook' onClick={()=>onRebook(a)} className='grid h-10 w-10 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'><CalendarPlus size={16}/></button>}
        {!['cancelled','no_show'].includes(a.status)&&<Menu a={a}/>}</div></li>)}</ul></div>;})}
    </div>)}
   </div>
  </div>

  {dlg&&<div className='fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)setDlg(null);}}>
   <form onSubmit={async e=>{e.preventDefault();const ok=dlg.kind==='reschedule'?await act(dlg.a,'reschedule',{dateTime:form.dateTime,reason:form.reason},'Appointment rescheduled'):await act(dlg.a,'cancel',{reason:form.reason},'Appointment cancelled');if(ok)setDlg(null);}} role='dialog' aria-modal='true' aria-labelledby='tl-d' className='w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl'>
    <div className='flex items-start justify-between'><div><h3 id='tl-d' className='text-[17px] font-semibold'>{dlg.kind==='reschedule'?'Reschedule appointment':'Cancel appointment'}</h3><p className='text-[13px] text-slate-500'>{dlg.a.service||'Consultation'} · {String(dlg.a.dateTime).replace('T',' ')}</p></div><button type='button' aria-label='Close' onClick={()=>setDlg(null)} className='grid h-8 w-8 place-items-center rounded-full hover:bg-slate-100'><X size={16}/></button></div>
    {dlg.kind==='reschedule'&&<><label className='label mt-4' htmlFor='tl-dt'>New date and time</label><input id='tl-dt' required type='datetime-local' className={field} value={form.dateTime||''} onChange={e=>setForm({...form,dateTime:e.target.value})}/></>}
    <label className='label mt-3' htmlFor='tl-r'>Reason</label><input id='tl-r' required autoFocus className={field} placeholder={dlg.kind==='cancel'?'e.g. Work':'e.g. Patient asked for a later time'} value={form.reason||''} onChange={e=>setForm({...form,reason:e.target.value})}/>
    <div className='mt-5 flex justify-end gap-2'><button type='button' onClick={()=>setDlg(null)} className='btn-outline'>{dlg.kind==='cancel'?'Keep it':'Cancel'}</button><button type='submit' className={`rounded-xl px-4 py-2 text-[14px] font-semibold text-white ${dlg.kind==='cancel'?'bg-red-600':'bg-[#1976D2]'}`}>{dlg.kind==='cancel'?'Yes, cancel':'Reschedule'}</button></div>
   </form></div>}
 </div>;
}
