'use client';
// Calendar → appointment drawer → "Consent form": the clinic's paper consent form on its own page.
// Submit saves it to the client's profile (client card → Consent forms).
import {Suspense,useEffect,useState} from 'react';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import {ChevronLeft,Printer} from 'lucide-react';
import Shell from '@/components/Shell';
import {api} from '@/lib/api';
import {useMeta} from '@/lib/meta';
import {useToast} from '@/components/ui';
import ConsentFormSheet,{BLANK_CONSENT} from '@/components/resource/ConsentFormSheet';

type Any=Record<string,any>;
const nowLocal=()=>{const d=new Date();const p=(n:number)=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;};
function ConsentPage(){
 const id=useSearchParams().get('appointment')||'';const toast=useToast();const router=useRouter();const perms=useMeta();
 const [meta,setMeta]=useState<Any|null>(null);const [v,setV]=useState<Any>({...BLANK_CONSENT});const [busy,setBusy]=useState(false);const [err,setErr]=useState('');const [done,setDone]=useState('');
 // the client this form is for (from the appointment's profile) and the current date & time; every field stays editable
 const fill=(m:Any|null)=>{const p=m?.patient;const a=m?.appointment;const now=nowLocal();const doc=a&&(m?.doctors||[]).includes(a.doctor)?a.doctor:'';
  return {...BLANK_CONSENT,date:now,clientDate:now,doctorDate:now,...(p?{name:p.name,age:p.age,gender:p.gender,phone:p.phone,preferredContact:p.preferredContact,allergies:p.allergies,conditions:p.conditions,other:p.other,clientName:p.name,contactId:p.code||p.phone}:{}),
   ...(a?{area:a.service||'',doctor:doc,doctorName:a.doctor||''}:{})};};
 useEffect(()=>{api<Any>(`/modules/consent-forms/meta?appointment=${encodeURIComponent(id)}`).then(m=>{setMeta(m);setV(fill(m));}).catch(e=>{setErr(e.message);setV(fill(null));});},[id]);// eslint-disable-line react-hooks/exhaustive-deps
 const submit=async()=>{setBusy(true);setErr('');try{const r=await api<Any>('/modules/consent-forms',{method:'POST',body:JSON.stringify({appointmentId:id,data:v})});toast.push('ok',r.message);setDone(r.message);
  // saved on the server: open the client's profile on this form, shown as it was filled in
  // (a nurse cannot open the client list, so they go back to the calendar with the client's consent forms open)
  router.push(`${perms.can('patients','view')?'/module/patients/patient-list':'/module/appointments/calendar'}?client=${encodeURIComponent(meta?.patient?.id||'')}&card=consentforms&form=${encodeURIComponent(r.id)}`);}catch(e:any){setErr(e.message);setBusy(false);}};
 const a=meta?.appointment;
 return <div className='mx-auto max-w-[900px] pb-10'>
  <div className='mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden'>
   <Link href='/module/appointments/calendar' className='inline-flex items-center gap-1 text-[15px] text-[#1976D2] hover:underline'><ChevronLeft size={16}/>Calendar</Link>
   {a&&<p className='text-[13.5px] text-slate-500'>Appointment: {a.customer}{a.service?` · ${a.service}`:''}{a.dateTime?` · ${new Date(a.dateTime).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}`:''}</p>}
   <button type='button' onClick={()=>window.print()} className='inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-[14.5px] font-medium hover:bg-slate-50'><Printer size={16}/>Print</button>
  </div>
  {done&&<p role='status' className='mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-[14.5px] text-emerald-800 print:hidden'>{done}. Opening the client's profile…</p>}
  {meta&&!meta.patient&&<p className='mb-4 rounded-xl bg-amber-50 px-4 py-3 text-[14px] text-amber-800 print:hidden'>This appointment is not linked to a client record, so the form cannot be saved to a profile.</p>}
  <ConsentFormSheet value={v} onChange={setV} doctors={meta?.doctors||[]} categories={meta?.categories}/>
  {err&&<p role='alert' className='mt-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-600 print:hidden'>{err}</p>}
  <div className='mt-5 flex justify-end print:hidden'><button type='button' disabled={busy||!meta?.patient||!meta?.canSubmit} onClick={submit} className='h-12 rounded-lg bg-[#1976D2] px-8 text-[16px] font-semibold text-white hover:brightness-105 disabled:opacity-50'>{busy?'Submitting…':'Submit'}</button></div>
 </div>;
}
export default function Page(){return <Shell title='Consent form'><Suspense fallback={<div className='h-96 animate-pulse rounded-2xl bg-white'/>}><ConsentPage/></Suspense></Shell>;}
