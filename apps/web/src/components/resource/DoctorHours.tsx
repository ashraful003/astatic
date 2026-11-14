'use client';
import {useMemo,useState} from 'react';
import {Copy} from 'lucide-react';
import {api} from '@/lib/api';
import {Modal,useToast} from '../ui';
import type {Row} from '@/lib/meta';

const DAYS=['Sat','Sun','Mon','Tue','Wed','Thu','Fri'];
const FULL:Record<string,string>={Sat:'Saturday',Sun:'Sunday',Mon:'Monday',Tue:'Tuesday',Wed:'Wednesday',Thu:'Thursday',Fri:'Friday'};
type Day={on:boolean;start:string;end:string};

// Weekly working hours for one doctor. Saves into the same "schedules" records the booking calendar uses.
export default function DoctorHours({doctor,branch,defaultSlot,schedules,onClose,onSaved}:{doctor:string;branch?:string;defaultSlot?:number;schedules:Row[];onClose:()=>void;onSaved:()=>void}){
 const toast=useToast();
 const mine=useMemo(()=>schedules.filter(r=>r.payload.doctor===doctor&&r.payload.type==='available'&&r.payload.day&&r.status!=='archived'),[schedules,doctor]);
 const [slot,setSlot]=useState<string>(String(Number(mine[0]?.payload.slotMinutes)||defaultSlot||30));
 const [days,setDays]=useState<Record<string,Day>>(()=>Object.fromEntries(DAYS.map(d=>{const r=mine.find(x=>x.payload.day===d);return [d,{on:!!r,start:String(r?.payload.startTime||'10:00').slice(0,5),end:String(r?.payload.endTime||'18:00').slice(0,5)}];})));
 const [busy,setBusy]=useState(false);
 const set=(d:string,patch:Partial<Day>)=>setDays(x=>({...x,[d]:{...x[d],...patch}}));
 const firstOn=DAYS.find(d=>days[d].on);
 const copyAll=()=>{const src=days[firstOn||'Sat'];setDays(x=>Object.fromEntries(DAYS.map(d=>[d,x[d].on?{...x[d],start:src.start,end:src.end}:x[d]])));};
 const bad=DAYS.find(d=>days[d].on&&days[d].end<=days[d].start);
 const total=DAYS.reduce((s,d)=>{if(!days[d].on)return s;const [a,b]=[days[d].start,days[d].end].map(t=>Number(t.slice(0,2))*60+Number(t.slice(3,5)));return s+Math.max(0,b-a)/60;},0);

 const save=async()=>{
  if(bad){toast.push('err',`${FULL[bad]}: closing time must be after opening time`);return;}
  setBusy(true);
  try{
   for(const d of DAYS){
    const rows=mine.filter(r=>r.payload.day===d);const v=days[d];
    if(v.on){
     const body={startTime:v.start,endTime:v.end,slotMinutes:Number(slot)||30};
     if(rows[0])await api(`/modules/schedules/${rows[0].id}`,{method:'PATCH',body:JSON.stringify(body)});
     else await api('/modules/schedules',{method:'POST',body:JSON.stringify({doctor,type:'available',day:d,branch:branch||'',...body})});
     for(const extra of rows.slice(1))await api(`/modules/schedules/${extra.id}/actions/archive`,{method:'POST',body:'{}'});
    }else for(const r of rows)await api(`/modules/schedules/${r.id}/actions/archive`,{method:'POST',body:'{}'});
   }
   toast.push('ok','Working hours saved');onSaved();onClose();
  }catch(e:any){toast.push('err',e.message)}finally{setBusy(false)}
 };

 return <Modal title={doctor} eyebrow='Working hours' onClose={onClose}>
  <div className='p-6 space-y-5'>
   <p className='text-sm text-muted'>Choose the days this doctor sees patients and the hours. Patients can only be booked inside these times.</p>
   <ul className='space-y-2'>{DAYS.map(d=>{const v=days[d];return <li key={d} className={`flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 transition ${v.on?'border-slate-200 bg-white':'border-dashed border-slate-200 bg-slate-50/60'}`}>
    <label className='flex items-center gap-3 w-36 cursor-pointer'><button type='button' role='switch' aria-checked={v.on} aria-label={`${FULL[d]} working`} onClick={()=>set(d,{on:!v.on})} className={`relative w-10 h-6 rounded-full transition shrink-0 ${v.on?'bg-teal':'bg-slate-300'}`}><span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${v.on?'left-[18px]':'left-0.5'}`}/></button><span className={`text-sm font-medium ${v.on?'':'text-muted'}`}>{FULL[d]}</span></label>
    {v.on?<div className='flex items-center gap-2'><input type='time' aria-label={`${FULL[d]} start`} className='field !w-32 !py-1.5' value={v.start} onChange={e=>set(d,{start:e.target.value})}/><span className='text-muted text-sm'>to</span><input type='time' aria-label={`${FULL[d]} end`} className={`field !w-32 !py-1.5 ${v.end<=v.start?'!border-red-400':''}`} value={v.end} onChange={e=>set(d,{end:e.target.value})}/></div>:<span className='text-sm text-muted'>Day off</span>}</li>;})}</ul>
   <div className='flex flex-wrap items-end justify-between gap-4'>
    <div><label className='label'>Appointment length</label><select className='field !w-44' value={slot} onChange={e=>setSlot(e.target.value)}>{['10','15','20','30','45','60','90'].map(m=><option key={m} value={m}>{m} minutes</option>)}</select></div>
    <button type='button' className='btn-outline' onClick={copyAll} disabled={!firstOn}><Copy size={14}/> Use the same hours on all working days</button></div>
   <p className='text-[12.5px] text-muted'>{Math.round(total*10)/10} hours per week · {DAYS.filter(d=>days[d].on).length} working days</p>
   <div className='flex justify-end gap-2 pt-2 border-t border-slate-100'><button className='btn-outline' onClick={onClose}>Cancel</button><button className='btn-primary' disabled={busy} onClick={save}>{busy?'Saving…':'Save hours'}</button></div>
  </div></Modal>;
}
