'use client';
import {useEffect,useMemo,useState} from 'react';
import {Search} from 'lucide-react';
import {api} from '@/lib/api';
import {useOrg} from '@/lib/org';
import {useAuth} from './AuthProvider';
import {Modal} from './ui';
import RxForm,{RxVisit} from './RxForm';

export const RX_FORM_ROLES=['doctor'];// only doctors write prescriptions; everyone else with access can view and print
type Pick={id:string;name:string;code:string;phone:string};

export default function NewRxModal({encounter,onClose,onSaved,patient,presetDoctor}:{encounter?:{id:string;status:string;payload:Record<string,any>}|null;onClose:()=>void;onSaved?:()=>void;patient?:{name:string;code?:string};presetDoctor?:string}){
 const {user}=useAuth();const org=useOrg(true);const isDoc=user?.role==='doctor';
 const [doctors,setDoctors]=useState<string[]>([]);const [doctor,setDoctor]=useState<string>(encounter?String(encounter.payload.doctor||''):presetDoctor||'');
 const [patients,setPatients]=useState<Pick[]|null>(null);const [q,setQ]=useState('');const [pat,setPat]=useState<Pick|null>(null);const [err,setErr]=useState('');
 const docName=isDoc?String(user?.name||''):doctor;const who=isDoc?'':docName?`?doctor=${encodeURIComponent(docName)}`:'';
 useEffect(()=>{if(!isDoc&&!encounter)api<{doctors:string[]}>('/doctor/doctors').then(r=>{setDoctors(r.doctors);setDoctor(d=>d||r.doctors[0]||'');}).catch(e=>setErr(e.message));},[isDoc,encounter]);
 useEffect(()=>{if(!isDoc&&!docName)return;
  const load=isDoc?api<any>('/doctor/patients').then(r=>(r.patients||[]).map((p:any)=>({id:p.id,name:p.name,code:p.code||'',phone:p.phone||''})))
   :api<any>('/modules/patients?limit=1000').then(r=>(r.data||[]).filter((x:any)=>x.status==='active').map((x:any)=>({id:x.id,name:x.payload.name,code:x.payload.patientCode||'',phone:x.payload.phone||''})));
  load.then((list:Pick[])=>{setPatients(list);
   // opened for a known patient (Appointments → Report): pick them straight away
   if(!encounter&&patient){const c=String(patient.code||'').trim().toLowerCase(),n=patient.name.trim().toLowerCase();const m=(c&&list.find(x=>x.code.toLowerCase()===c))||list.find(x=>x.name.trim().toLowerCase()===n);if(m)setPat(m);}
   if(encounter){const m=list.find(x=>x.name.trim().toLowerCase()===String(encounter.payload.patient||'').trim().toLowerCase());if(m)setPat(m);else setErr(`Patient "${encounter.payload.patient}" was not found.`);}}).catch(e=>setErr(e.message));
 },[isDoc,docName,encounter]);
 const shown=useMemo(()=>(patients||[]).filter(p=>!q||`${p.name} ${p.code} ${p.phone}`.toLowerCase().includes(q.toLowerCase())).slice(0,60),[patients,q]);
 const visit:RxVisit|null=encounter?{id:encounter.id,status:encounter.status,symptoms:encounter.payload.symptoms,diagnosis:encounter.payload.diagnosis,visitDate:encounter.payload.visitDate}:null;

 return <Modal wide title={pat?`Prescription — ${pat.name}`:'Add Prescription'} eyebrow={[pat?.code,docName].filter(Boolean).join(' · ')||undefined} onClose={onClose}>
  <div className='p-5 space-y-4'>
   {err&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-3'>{err}</p>}
   {!pat?<>
    {!isDoc&&!encounter&&<div className='flex flex-wrap items-center gap-3'><label className='text-sm text-muted' htmlFor='rx-doc'>Doctor</label><select id='rx-doc' className='field !w-auto' value={doctor} onChange={e=>{setDoctor(e.target.value);}}>{doctors.map(d=><option key={d}>{d}</option>)}</select></div>}
    <div className='relative'><Search size={15} className='absolute left-3 top-3 text-slate-400'/><input autoFocus className='field !pl-9' placeholder='Search patient by name, Patient ID or phone' value={q} onChange={e=>setQ(e.target.value)} aria-label='Search patient'/></div>
    {patients===null?<p className='text-sm text-muted'>Loading patients…</p>:shown.length===0?<p className='text-sm text-muted'>No patient found.{isDoc?' Only patients assigned to you are listed.':''}</p>
    :<ul className='max-h-[calc(50vh/var(--z))] overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-100'>{shown.map(p=><li key={p.id}><button className='w-full text-left flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50' onClick={()=>setPat(p)}>
     <span className='w-9 h-9 rounded-full bg-teal text-white grid place-items-center font-semibold shrink-0'>{p.name[0]}</span><span className='min-w-0'><b className='text-sm block truncate'>{p.name}</b><span className='text-[12px] text-muted'>{[p.code,p.phone].filter(Boolean).join(' · ')}</span></span></button></li>)}</ul>}
   </>
   :<>{!encounter&&<button className='text-[13px] text-teal hover:underline' onClick={()=>setPat(null)}>← Choose another patient</button>}
    <RxForm key={pat.id+docName} bare patientId={pat.id} patientName={pat.name} doctor={docName} who={who} org={org} encounter={visit} onSaved={onSaved}
     doneActions={reset=><>{!encounter&&<button className='btn-outline' onClick={reset}>Another prescription</button>}<button className='btn-outline' onClick={onClose}>Close</button></>}/></>}
  </div></Modal>;
}
