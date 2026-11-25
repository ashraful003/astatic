'use client';
// Settings → SMS gateway: so reminders, confirmations and prescriptions are really sent to the patient's phone.
import React,{useEffect,useState} from 'react';
import {MessageSquare,Save,Send,Trash2} from 'lucide-react';
import {api} from '@/lib/api';
import {useToast} from '../ui';

type Cfg={enabled:boolean;method:'GET'|'POST';url:string;body:string;sender:string;success:string;hasKey:boolean;configured:boolean};
const Field=({label,hint,children,wide}:{label:string;hint?:string;children:React.ReactNode;wide?:boolean})=><div className={wide?'md:col-span-2':''}><label className='label'>{label}</label>{children}{hint&&<p className='mt-1 text-[11.5px] text-muted'>{hint}</p>}</div>;

export default function SmsSettings(){
 const toast=useToast();const [cfg,setCfg]=useState<Cfg|null>(null);const [f,setF]=useState<Cfg|null>(null);const [key,setKey]=useState('');const [clear,setClear]=useState(false);
 const [busy,setBusy]=useState(false);const [to,setTo]=useState('');const [testing,setTesting]=useState(false);const [err,setErr]=useState('');
 useEffect(()=>{api<Cfg>('/system/sms-config').then(r=>{setCfg(r);setF(r);}).catch(e=>setErr(e.message));},[]);
 if(err)return <section className='rounded-3xl border border-slate-100 bg-white p-6 text-sm text-red-600'>{err}</section>;
 if(!f||!cfg)return <div className='h-40 animate-pulse rounded-3xl border border-slate-100 bg-white'/>;
 const set=(p:Partial<Cfg>)=>setF(x=>x&&({...x,...p}));
 const dirty=JSON.stringify({...f})!==JSON.stringify(cfg)||!!key||clear;
 const save=async()=>{setBusy(true);
  try{const r=await api<Cfg>('/system/sms-config',{method:'PUT',body:JSON.stringify({enabled:f.enabled,method:f.method,url:f.url,body:f.body,sender:f.sender,success:f.success,apiKey:key,clearKey:clear})});
   setCfg(r);setF(r);setKey('');setClear(false);toast.push('ok',r.configured?'SMS gateway saved. Messages now go out through it.':'SMS settings saved. The gateway is off, so messages are only logged.');}
  catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const test=async()=>{setTesting(true);
  try{const r:any=await api('/system/sms-test',{method:'POST',body:JSON.stringify({to})});toast.push('ok',r.message);}
  catch(e:any){toast.push('err',e.message);}finally{setTesting(false);}};
 return <section className='rounded-3xl border border-slate-100 bg-white p-6'>
  <div className='mb-5 flex items-start gap-3'><span className='grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cream text-teal'><MessageSquare size={18}/></span>
   <div className='flex-1'><h3 className='font-semibold leading-tight'>SMS messages</h3><p className='text-[12.5px] text-muted'>Connect an SMS gateway so reminders, booking confirmations and prescriptions reach the patient’s phone. Until then they are only logged.</p></div>
   <span className={`rounded-full px-3 py-1 text-[12px] font-medium ${cfg.configured?'bg-green-50 text-green-700':'bg-slate-100 text-slate-600'}`}>{cfg.configured?'On':'Off'}</span></div>
  <div className='grid gap-4 md:grid-cols-2'>
   <Field label='Send SMS through my gateway' wide><label className='inline-flex cursor-pointer items-center gap-3'><input type='checkbox' className='h-5 w-5' checked={f.enabled} onChange={e=>set({enabled:e.target.checked})}/><span className='text-sm'>{f.enabled?'On: real messages are sent':'Off: messages are only logged'}</span></label></Field>
   <Field label='Method' hint='Most gateways accept GET. Use POST if yours needs a request body.'><select data-native className='field' value={f.method} onChange={e=>set({method:e.target.value as 'GET'|'POST'})}><option>GET</option><option>POST</option></select></Field>
   <Field label='Sender ID (optional)' hint='The name or number the patient sees, if your gateway allows it'><input className='field' value={f.sender} maxLength={60} onChange={e=>set({sender:e.target.value})}/></Field>
   <Field label='Gateway address' wide hint='Copy the send address from your gateway’s guide and put the placeholders below where the values go.'><input className='field font-mono text-[13px]' value={f.url} maxLength={600} placeholder='https://your-gateway.example/send?api_key={apiKey}&to={to}&sender={sender}&message={message}' onChange={e=>set({url:e.target.value})}/></Field>
   {f.method==='POST'&&<Field label='Request body' wide hint='Form fields like api_key={apiKey}&to={to}&message={message}, or JSON like {"to":"{to}","text":"{message}"}'><textarea className='field font-mono text-[13px]' rows={3} value={f.body} maxLength={2000} onChange={e=>set({body:e.target.value})}/></Field>}
   <Field label='API key' hint={cfg.hasKey&&!clear?'A key is saved. Leave this empty to keep it, or type a new one to replace it.':'Stored privately. It is never shown again.'}>
    <div className='flex gap-2'><input className='field' type='password' autoComplete='new-password' value={key} placeholder={cfg.hasKey&&!clear?'Saved — type to replace':'Paste your API key'} onChange={e=>{setKey(e.target.value);setClear(false);}}/>
     {cfg.hasKey&&<button type='button' className='btn-outline !text-red-600' title='Remove the saved key' onClick={()=>{setClear(true);setKey('');}}><Trash2 size={14}/></button>}</div>{clear&&<p className='mt-1 text-[11.5px] text-red-600'>The saved key will be removed when you save.</p>}</Field>
   <Field label='Success text (optional)' hint='If your gateway answers 200 even on errors, write the word that appears only on success, e.g. “SMS SENT”.'><input className='field' value={f.success} maxLength={120} onChange={e=>set({success:e.target.value})}/></Field>
  </div>
  <div className='mt-4 rounded-2xl bg-slate-50 p-4 text-[12.5px] text-slate-600'>
   <p className='mb-1 font-medium text-slate-700'>Placeholders you can use</p>
   <p><code>{'{to}'}</code> 8801XXXXXXXXX · <code>{'{to_local}'}</code> 01XXXXXXXXX · <code>{'{to_plus}'}</code> +8801XXXXXXXXX · <code>{'{message}'}</code> the text · <code>{'{sender}'}</code> the sender ID · <code>{'{apiKey}'}</code> your key. Values are encoded for you.</p></div>
  <div className='mt-5 flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-5'>
   <div className='flex flex-wrap items-end gap-2'><div><label className='label'>Send a test to</label><input className='field !w-56' type='tel' value={to} placeholder='01XXXXXXXXX' onChange={e=>setTo(e.target.value)}/></div>
    <button type='button' className='btn-outline' disabled={testing||!to.trim()||dirty||!cfg.configured} title={dirty?'Save first':!cfg.configured?'Turn the gateway on and save first':''} onClick={test}><Send size={14}/> {testing?'Sending…':'Send test SMS'}</button></div>
   <button type='button' className='btn-primary' disabled={busy||!dirty} onClick={save}><Save size={14}/> {busy?'Saving…':'Save SMS settings'}</button></div>
 </section>;
}
