'use client';
// Connecting this computer to the clinic's host server: from the Sync page, or from the sign-in page of a new computer.
import React,{useState} from 'react';
import {AlertTriangle,ArrowRight,Loader2} from 'lucide-react';
import {api} from '@/lib/api';

export function ConnectForm({onDone}:{onDone:(r:{mode:'upload'|'fill';code:string;backup:string})=>void}){
 const [url,setUrl]=useState(''),[code,setCode]=useState(''),[name,setName]=useState('');const [busy,setBusy]=useState(false),[error,setError]=useState(''),[clear,setClear]=useState(false),[agreed,setAgreed]=useState(false);
 const go=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError('');
  try{onDone(await api('/sync/connect',{method:'POST',body:JSON.stringify({url,code,name,clear:clear&&agreed})}));}
  catch(x:any){if(x?.data?.needsClear){setClear(true);setError('');}else setError(x.message);}finally{setBusy(false);}};
 return <form onSubmit={go} className='space-y-4'>
  <div><label className='label' htmlFor='sy-url'>Address of the host server</label><input id='sy-url' className='field' placeholder='https://crm.example.com or 192.168.0.10:4000' value={url} onChange={e=>{setUrl(e.target.value);setClear(false);}} autoComplete='off' spellCheck={false} required/><p className='mt-1 text-[12px] text-muted'>The address of the API. Over the internet it has to start with https://</p></div>
  <div className='grid gap-4 sm:grid-cols-2'><div><label className='label' htmlFor='sy-code'>Connection code</label><input id='sy-code' className='field uppercase tracking-[.18em]' placeholder='ABCDE-FGHJK' value={code} onChange={e=>setCode(e.target.value)} autoComplete='off' spellCheck={false} maxLength={14} required/><p className='mt-1 text-[12px] text-muted'>An admin makes it on the host: Setup, Offline &amp; sync, Devices.</p></div>
   <div><label className='label' htmlFor='sy-name'>Name of this computer</label><input id='sy-name' className='field' placeholder='Reception' value={name} onChange={e=>setName(e.target.value)} maxLength={60} required/></div></div>
  {clear&&<div role='alert' className='rounded-xl border border-amber-300 bg-amber-50 p-3 text-[13px] text-amber-900'><p className='flex gap-2'><AlertTriangle size={16} className='mt-0.5 shrink-0'/><span>The host server already has the clinic’s data, and so does this computer. If you go on, this computer takes over the host’s data. What is here now is kept in a backup first.</span></p>
   <label className='mt-2 flex items-center gap-2 font-semibold'><input type='checkbox' checked={agreed} onChange={e=>setAgreed(e.target.checked)}/>Replace the data on this computer</label></div>}
  {error&&<p role='alert' className='rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700'>{error}</p>}
  <button disabled={busy||(clear&&!agreed)} className='btn-primary w-full !py-3'>{busy?<><Loader2 size={16} className='animate-spin'/> Connecting…</>:<>Connect this computer <ArrowRight size={16}/></>}</button></form>;
}
export function FillProgress({percent,text,detail}:{percent:number;text:string;detail?:string}){
 return <div role='status'><p className='text-[14px] font-semibold'>{text||'Getting ready'}</p><div className='mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100'><div className='h-full rounded-full bg-[#1976D2] transition-[width] duration-500' style={{width:`${Math.max(3,percent)}%`}}/></div>
  <p className='mt-2 text-[12.5px] text-muted'>{percent}% done. Leave this computer on. If the connection is cut it goes on from where it was.</p>{detail&&<p className='mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900'>{detail} Trying again by itself.</p>}</div>;
}
