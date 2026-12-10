'use client';
// Setup → Clinic email: the account invoices (with the PDF attached), supplier restock requests and scheduled reports
// are emailed from. Saving with it on signs in to the email server first, so a wrong password is never saved.
import React,{useEffect,useState} from 'react';
import {Mail,Save,Send,Trash2} from 'lucide-react';
import {api} from '@/lib/api';
import {knownMailServer,isGmail} from '@/lib/invoiceShare';
import {useToast} from '../ui';

type Cfg={enabled:boolean;address:string;senderName:string;host:string;port:number;user:string;hasPassword:boolean;connected:boolean;server:boolean};
type Form={enabled:boolean;address:string;senderName:string;host:string;port:string;user:string};
const Field=({label,hint,children,wide}:{label:string;hint?:React.ReactNode;children:React.ReactNode;wide?:boolean})=><div className={wide?'md:col-span-2':''}><label className='label'>{label}</label>{children}{hint&&<p className='mt-1 text-[11.5px] text-muted'>{hint}</p>}</div>;
const toForm=(c:Cfg):Form=>({enabled:c.enabled,address:c.address,senderName:c.senderName,host:c.host,port:c.port?String(c.port):'',user:c.user});

export default function EmailSettings(){
 const toast=useToast();const [cfg,setCfg]=useState<Cfg|null>(null);const [f,setF]=useState<Form|null>(null);const [pass,setPass]=useState('');const [clear,setClear]=useState(false);
 const [busy,setBusy]=useState(false);const [to,setTo]=useState('');const [testing,setTesting]=useState(false);const [err,setErr]=useState('');
 useEffect(()=>{api<Cfg>('/system/email-config').then(r=>{setCfg(r);setF(toForm(r));}).catch(e=>setErr(e.message));},[]);
 if(err)return <section className='rounded-3xl border border-slate-100 bg-white p-6 text-sm text-red-600'>{err}</section>;
 if(!f||!cfg)return <div className='h-40 animate-pulse rounded-3xl border border-slate-100 bg-white'/>;
 const set=(p:Partial<Form>)=>setF(x=>x&&({...x,...p}));
 // a known address fills its server in
 const setAddress=(address:string)=>{const k=knownMailServer(address);set(k?{address,host:k.host,port:String(k.port)}:{address});};
 const dirty=JSON.stringify(f)!==JSON.stringify(toForm(cfg))||!!pass||clear;
 const gmail=isGmail(f.address)||/(^|\.)gmail\.com$/i.test(f.host);
 const save=async()=>{setBusy(true);
  try{const r=await api<Cfg>('/system/email-config',{method:'PUT',body:JSON.stringify({...f,password:pass,clearPassword:clear})});
   setCfg(r);setF(toForm(r));setPass('');setClear(false);
   toast.push('ok',r.connected?`Connected. Invoices and other emails now go out from ${r.address}.`:'Saved. The clinic’s email is off, so the CRM does not send email from it.');}
  catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const test=async()=>{setTesting(true);
  try{const r:any=await api('/system/email-test',{method:'POST',body:JSON.stringify({to})});toast.push('ok',r.message);}
  catch(e:any){toast.push('err',e.message);}finally{setTesting(false);}};
 const state=cfg.connected?['Connected','bg-green-50 text-green-700']:cfg.server?['Server settings','bg-blue-50 text-blue-700']:['Off','bg-slate-100 text-slate-600'];
 return <section id='email' className='scroll-mt-24 rounded-3xl border border-slate-100 bg-white p-6'>
  <div className='mb-5 flex items-start gap-3'><span className='grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cream text-teal'><Mail size={18}/></span>
   <div className='flex-1'><h3 className='font-semibold leading-tight'>Clinic email</h3><p className='text-[12.5px] text-muted'>Invoices (with the PDF attached), supplier restock requests and scheduled reports are emailed from this account.{!cfg.connected&&cfg.server?' Until it is connected here, the email settings on the server are used.':''}</p></div>
   <span className={`rounded-full px-3 py-1 text-[12px] font-medium ${state[1]}`}>{state[0]}</span></div>
  <div className='grid gap-4 md:grid-cols-2'>
   <Field label='Send email from this account' wide><label className='inline-flex cursor-pointer items-center gap-3'><input type='checkbox' className='h-5 w-5' checked={f.enabled} onChange={e=>set({enabled:e.target.checked})}/><span className='text-sm'>{f.enabled?'On: the CRM sends email from this address':'Off: the CRM does not send email from it'}</span></label></Field>
   <Field label='Email address'><input className='field' type='email' name='clinic-email' autoComplete='off' value={f.address} maxLength={200} placeholder='clinic@gmail.com' onChange={e=>setAddress(e.target.value)}/></Field>
   <Field label='Name clients see (optional)' hint='Leave empty to use the clinic’s name'><input className='field' value={f.senderName} maxLength={80} onChange={e=>set({senderName:e.target.value})}/></Field>
   <Field label={gmail?'Gmail App password':'Password'} hint={cfg.hasPassword&&!clear?'A password is saved. Leave this empty to keep it, or type a new one to replace it.':'Stored privately. It is never shown again.'}>
    <div className='flex gap-2'><input className='field' type='password' name='clinic-email-password' autoComplete='new-password' value={pass} placeholder={cfg.hasPassword&&!clear?'Saved — type to replace':gmail?'16 letters':''} onChange={e=>{setPass(e.target.value);setClear(false);}}/>
     {cfg.hasPassword&&<button type='button' className='btn-outline !text-red-600' title='Remove the saved password' onClick={()=>{setClear(true);setPass('');}}><Trash2 size={14}/></button>}</div>{clear&&<p className='mt-1 text-[11.5px] text-red-600'>The saved password will be removed when you save.</p>}</Field>
   <Field label='Sign-in name (optional)' hint='Only if the email server wants a different name than the address'><input className='field' name='clinic-email-user' autoComplete='off' value={f.user} maxLength={200} onChange={e=>set({user:e.target.value})}/></Field>
   <Field label='SMTP server' hint='Filled in for Gmail, Outlook, Yahoo and Zoho addresses'><input className='field font-mono text-[13px]' value={f.host} maxLength={200} placeholder='smtp.gmail.com' onChange={e=>set({host:e.target.value})}/></Field>
   <Field label='Port' hint='587 or 465 for most servers'><input className='field' inputMode='numeric' value={f.port} placeholder='587' onChange={e=>set({port:e.target.value.replace(/\D/g,'').slice(0,5)})}/></Field>
  </div>
  <div className='mt-4 rounded-2xl bg-slate-50 p-4 text-[12.5px] leading-relaxed text-slate-600'>
   <p className='mb-1 font-medium text-slate-700'>Gmail</p>
   <p>Turn on 2-Step Verification in the Google account, then make an App password at <a className='font-semibold text-[#1976D2] hover:underline' href='https://myaccount.google.com/apppasswords' target='_blank' rel='noopener noreferrer'>myaccount.google.com/apppasswords</a> and paste its 16 letters above. The normal Gmail password does not work. Emails sent this way also appear in that Gmail’s Sent folder.</p></div>
  <div className='mt-5 flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-5'>
   <div className='flex flex-wrap items-end gap-2'><div><label className='label'>Send a test to</label><input className='field !w-64' type='email' value={to} placeholder='you@example.com' onChange={e=>setTo(e.target.value)}/></div>
    <button type='button' className='btn-outline' disabled={testing||!to.trim()||dirty||!(cfg.connected||cfg.server)} title={dirty?'Save first':!(cfg.connected||cfg.server)?'Connect the email first':''} onClick={test}><Send size={14}/> {testing?'Sending…':'Send test email'}</button></div>
   <button type='button' className='btn-primary' disabled={busy||!dirty} onClick={save}><Save size={14}/> {busy?(f.enabled?'Checking…':'Saving…'):'Save email settings'}</button></div>
 </section>;
}
