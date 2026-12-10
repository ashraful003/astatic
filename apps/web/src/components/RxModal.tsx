'use client';
import {useEffect,useState} from 'react';
import {api} from '@/lib/api';
import {useOrg} from '@/lib/org';
import {RxData} from '@/lib/rxPrint';
import {Modal,useToast} from './ui';
import RxPreview from './RxPreview';

export default function RxModal({kind,id,onClose}:{kind:'prescriptions'|'encounters';id:string;onClose:()=>void}){
 const org=useOrg(true);const toast=useToast();
 const [d,setD]=useState<RxData|null>(null);const [err,setErr]=useState('');
 useEffect(()=>{setD(null);setErr('');api<RxData>(`/doctor/rx/${kind}/${id}`).then(setD).catch(e=>setErr(e.message));},[kind,id]);
 return <Modal wide title={d?`Prescription — ${d.patient.name}`:'Prescription'} eyebrow={d?[d.patient.code,d.doctor].filter(Boolean).join(' · '):undefined} onClose={onClose}>
  <div className='p-5'>
   {err?<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-3'>{err}</p>
   :!d?<div className='h-[calc(60vh/var(--z))] rounded-2xl bg-slate-100 animate-pulse'/>
   :<RxPreview data={d} org={org} onPrintBlocked={()=>toast.push('err','Pop-up blocked. Allow pop-ups for this site, then press Print again.')}/>}
  </div></Modal>;
}
