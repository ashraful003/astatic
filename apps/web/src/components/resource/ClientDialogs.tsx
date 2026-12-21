'use client';
// Client dialogs shared by the client card and the calendar's client overview: Add Allergy (type → name,
// severity, reaction), Client alerts, Add a form (from the form library) and Add a payment card.
import React,{useEffect,useState} from 'react';
import {AlertTriangle,Ban,CalendarDays,ClipboardList,CreditCard,Leaf,Pill,Plus,Search,Trash2,X} from 'lucide-react';
import {api} from '@/lib/api';
import {useToast} from '../ui';

type Any=Record<string,any>;
const lines=(v:any)=>String(v||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
const real=(x:string)=>!/^(none|no|nil|n\/a|-)$/i.test(x.trim());
export const Shell=({label,onClose,children,width=520,head}:{label:string;onClose:()=>void;children:React.ReactNode;width?:number;head?:React.ReactNode})=>
 <div className='fixed inset-0 z-[90] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div role='dialog' aria-modal='true' aria-label={label} style={{maxWidth:width}} className='max-h-[calc(92vh/var(--z))] w-full overflow-y-auto rounded-2xl bg-white shadow-2xl'>{head}{children}</div></div>;

const SEV:[string,string,string][]=[['Fatal','border-t-red-600 text-red-700','●'],['Severe','border-t-red-400 text-red-600','▲'],['Moderate to severe','border-t-orange-400 text-orange-600','▲'],['Moderate','border-t-amber-400 text-amber-600','▲'],['Mild to moderate','border-t-yellow-400 text-yellow-600','▲'],['Mild','border-t-lime-500 text-lime-700','▲'],['Unknown','border-t-slate-300 text-slate-500','?']];
const KINDS:[string,string,string,any][]=[['drug','Specific Drug allergy','A confirmed reaction to a specific medication',Pill],['other','Non-Drug allergy','Food, environmental or other non-medication allergies',Leaf],['nkda','No Known Drug Allergies (NKDA)','Mark that this patient has no known drug allergies',Ban]];

export function AddAllergyDialog({patient,when,onClose,onSaved}:{patient:Any;when?:string;onClose:()=>void;onSaved:()=>void}){
 const toast=useToast();const [kind,setKind]=useState('');const [name,setName]=useState('');const [sev,setSev]=useState('');const [reaction,setReaction]=useState('');const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 const save=async(again:boolean)=>{if(!kind){setErr('Choose the allergy type.');return;}
  if(kind!=='nkda'&&!name.trim()){setErr(kind==='drug'?'Enter the drug name.':'Enter what the client is allergic to.');return;}
  if(kind!=='nkda'&&!sev){setErr('Choose how severe the reaction is.');return;}
  setBusy(true);setErr('');
  try{const cur=lines(patient.allergies).filter(real).filter(x=>!/^NKDA\b/i.test(x));
   const line=kind==='nkda'?'NKDA — No known drug allergies':`${name.trim()} — ${sev}${kind==='drug'?' (drug)':' (non-drug)'}${reaction.trim()?` · Reaction: ${reaction.trim()}`:''}`;
   if(kind==='nkda'&&cur.some(x=>/\(drug\)/.test(x)))throw new Error('This client already has a drug allergy recorded. Remove it first.');
   const next=kind==='nkda'?[...cur.filter(x=>!/\(drug\)/.test(x)),line]:[...cur,line];
   await api(`/modules/patients/${patient.id}`,{method:'PATCH',body:JSON.stringify({allergies:next.join('\n')})});
   patient.allergies=next.join('\n');toast.push('ok','Allergy added');onSaved();
   if(again){setKind('');setName('');setSev('');setReaction('');}else onClose();}
  catch(e:any){setErr(e.message);}finally{setBusy(false);}};
 return <Shell label='Add Allergy' onClose={onClose} width={kind&&kind!=='nkda'?560:500}>
  <div className='flex items-center justify-between gap-3 border-b border-slate-100 px-6 py-4'><h3 className='text-[17px] font-semibold'>Add Allergy</h3>
   <div className='flex items-center gap-2'>{when&&<span className='inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-[11.5px] text-slate-600'><CalendarDays size={13}/><span><b className='block text-[9.5px] uppercase tracking-wider text-slate-400'>Appointment</b>{when}</span></span>}<button type='button' aria-label='Close' onClick={onClose} className='grid h-8 w-8 place-items-center rounded-full text-slate-500 hover:bg-slate-100'><X size={17}/></button></div></div>
  <div className='space-y-4 px-6 py-5'>
   <p className='text-[13px] font-semibold text-slate-700'>Allergy type</p>
   {kind&&kind!=='nkda'?<button type='button' onClick={()=>setKind('')} className='flex w-full items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-left text-[14px] hover:bg-slate-50'>{(()=>{const k=KINDS.find(x=>x[0]===kind)!;const I=k[3];return <><I size={17} className='text-[#1976D2]'/><span className='flex-1 font-medium'>{k[1]}</span><span className='text-[12px] text-slate-500'>Change</span></>;})()}</button>
   :<div className='space-y-2'>{KINDS.map(([k,l,h,I])=><button key={k} type='button' aria-pressed={kind===k} onClick={()=>{setKind(k);setErr('');}} className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left ${kind===k?'border-[#1976D2] bg-[#F3F8FD]':'border-slate-200 hover:bg-slate-50'}`}><span className='mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600'><I size={16}/></span><span><b className='block text-[14px] font-semibold'>{l}</b><span className='text-[12.5px] text-slate-500'>{h}</span></span></button>)}</div>}
   {kind&&kind!=='nkda'&&<>
    <p className='pt-1 text-[14px] font-semibold'>General</p>
    <label className='block'><span className='flex items-center justify-between text-[13px] text-slate-600'>{kind==='drug'?'Name':'Allergen'}{kind==='drug'&&<span className='rounded bg-slate-100 px-1.5 text-[10.5px] font-semibold text-slate-500'>Drug</span>}</span><input autoFocus value={name} onChange={e=>setName(e.target.value)} placeholder={kind==='drug'?'Enter name':'e.g. Peanuts, latex, pollen'} maxLength={80} className='mt-1 h-11 w-full rounded-lg border border-slate-200 px-3 text-[14px] outline-none focus:border-[#1976D2]'/></label>
    <div><p className='text-[13px] text-slate-600'>Severity</p><div className='mt-1.5 grid grid-cols-3 gap-2'>{SEV.map(([l,c,ic])=><button key={l} type='button' aria-pressed={sev===l} onClick={()=>setSev(l)} className={`rounded-lg border border-t-[3px] px-2 py-2.5 text-center text-[13px] ${c} ${sev===l?'bg-slate-50 ring-2 ring-[#1976D2]':'border-slate-200 bg-white hover:bg-slate-50'}`}><span className='block text-[12px]'>{ic}</span><span className='font-medium text-slate-800'>{l}</span></button>)}</div></div>
    <label className='block'><span className='text-[13px] text-slate-600'>Reaction</span><textarea rows={2} value={reaction} onChange={e=>setReaction(e.target.value)} placeholder='e.g. Hives, swelling, anaphylaxis' maxLength={200} className='mt-1 w-full rounded-lg border border-slate-200 p-3 text-[14px] outline-none focus:border-[#1976D2]'/></label></>}
   {err&&<p role='alert' className='rounded-lg bg-red-50 p-2.5 text-[13px] text-red-600'>{err}</p>}
  </div>
  <div className='flex justify-end gap-2 border-t border-slate-100 px-6 py-4'><button type='button' onClick={onClose} className='btn-outline'>Cancel</button><button type='button' disabled={busy} onClick={()=>save(true)} className='btn-outline'>Save and add another</button><button type='button' disabled={busy} onClick={()=>save(false)} className='rounded-xl bg-[#1976D2] px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-50'>Add Allergy</button></div>
 </Shell>;
}

export function ClientAlertsDialog({patient,onClose,onSaved}:{patient:Any;onClose:()=>void;onSaved:()=>void}){
 const toast=useToast();const [list,setList]=useState<string[]>(lines(patient.alerts).filter(real));const [text,setText]=useState('');const [busy,setBusy]=useState(false);
 const put=async(next:string[],msg:string)=>{setBusy(true);try{await api(`/modules/patients/${patient.id}`,{method:'PATCH',body:JSON.stringify({alerts:next.join('\n')})});patient.alerts=next.join('\n');setList(next);toast.push('ok',msg);onSaved();}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 return <Shell label='Client alerts' onClose={onClose} width={560} head={<div className='flex items-start gap-3 bg-[#C62828] px-6 py-5 text-white'><span className='grid h-9 w-9 place-items-center rounded-lg bg-white/15'><AlertTriangle size={18}/></span><div className='flex-1'><p className='text-[11px] font-semibold uppercase tracking-wider text-white/70'>Client alerts</p><p className='text-[18px] font-semibold'>{list.length} active alert{list.length===1?'':'s'}</p><p className='text-[13px] text-white/80'>Things the team should know before treating this client.</p></div><button type='button' aria-label='Close' onClick={onClose} className='grid h-8 w-8 place-items-center rounded-full bg-white/15 hover:bg-white/25'><X size={16}/></button></div>}>
  <div className='px-6 py-5'>
   {list.length?<ul className='space-y-2'>{list.map((a,i)=><li key={i} className='flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-[14px] text-amber-900'><AlertTriangle size={15} className='mt-0.5 shrink-0'/><span className='flex-1'>{a}</span><button type='button' aria-label={`Remove alert ${a}`} disabled={busy} onClick={()=>put(list.filter((_,k)=>k!==i),'Alert removed')} className='text-amber-700 hover:text-red-600'><Trash2 size={14}/></button></li>)}</ul>:<p className='py-6 text-center text-[14px] text-slate-500'>No active alerts.</p>}
   <p className='mt-5 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500'>Add alert</p>
   <textarea rows={3} value={text} onChange={e=>setText(e.target.value)} maxLength={300} placeholder='What does the team need to know before treating this client?' className='mt-1.5 w-full rounded-lg border border-slate-200 p-3 text-[14px] outline-none focus:border-[#1976D2]'/>
   <div className='mt-3 flex justify-end'><button type='button' disabled={busy||!text.trim()} onClick={async()=>{await put([...list,text.trim()],'Alert added');setText('');}} className='inline-flex items-center gap-1.5 rounded-full bg-[#1976D2] px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-40'><Plus size={15}/> Add alert</button></div></div>
 </Shell>;
}

export function AddFormPopover({patient,onClose,onSaved,className=''}:{patient:Any;onClose:()=>void;onSaved:()=>void;className?:string}){
 const toast=useToast();const [forms,setForms]=useState<Any[]|null>(null);const [q,setQ]=useState('');const [busy,setBusy]=useState('');
 useEffect(()=>{api<any>('/modules/captureforms?limit=200').then(r=>setForms((r.data||[]).filter((x:Any)=>x.status!=='archived'&&['Consent','Questionnaire'].includes(String(x.payload.type))))).catch(()=>setForms([]));},[]);
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[onClose]);
 const add=async(f:Any)=>{setBusy(f.id);try{await api('/modules/consents',{method:'POST',body:JSON.stringify({patient:patient.name,type:f.payload.type==='Consent'?'treatment':'data',form:f.payload.name,details:`${f.payload.name} (${f.payload.type}) sent to the client to fill in`})});toast.push('ok',`${f.payload.name} added`);onSaved();onClose();}catch(e:any){toast.push('err',e.message);}finally{setBusy('');}};
 const list=(forms||[]).filter(f=>!q.trim()||String(f.payload.name).toLowerCase().includes(q.trim().toLowerCase()));
 return <div role='dialog' aria-label='Add a form' onMouseDown={e=>e.stopPropagation()} className={`z-[85] w-[300px] rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl ${className}`}>
  <div className='flex items-start justify-between'><div><p className='text-[14px] font-semibold'>Add a form</p><p className='text-[12px] text-slate-500'>Choose from your library</p></div><button type='button' aria-label='Close' onClick={onClose} className='rounded p-1 text-slate-400 hover:bg-slate-100'><X size={15}/></button></div>
  <label className='relative mt-2 block'><Search size={14} className='pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400'/><input autoFocus value={q} onChange={e=>setQ(e.target.value)} placeholder='Search forms...' className='h-9 w-full rounded-lg border border-slate-200 pl-8 pr-2 text-[13px]'/></label>
  <ul className='mt-2 max-h-64 overflow-y-auto'>{forms===null?<li className='h-16 animate-pulse rounded-lg bg-slate-50'/>:!list.length?<li className='px-2 py-4 text-center text-[13px] text-slate-500'>No consent forms or questionnaires in your library yet.</li>:list.map(f=><li key={f.id}><button type='button' disabled={!!busy} onClick={()=>add(f)} className='flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-slate-50'><span className={`grid h-7 w-7 place-items-center rounded-md ${f.payload.type==='Consent'?'bg-emerald-50 text-emerald-600':'bg-amber-50 text-amber-600'}`}><ClipboardList size={14}/></span><span className='min-w-0 flex-1'><b className='block truncate text-[13.5px] font-medium'>{f.payload.name}</b><span className='text-[11.5px] text-slate-500'>{f.payload.type==='Consent'?'Consent form':'Questionnaire'}</span></span><span className='grid h-6 w-6 place-items-center rounded-full bg-[#1976D2] text-white'>{busy===f.id?'…':<Plus size={13}/>}</span></button></li>)}</ul>
 </div>;
}

export function PaymentCardDialog({onClose}:{onClose:()=>void}){
 return <Shell label='Add a payment card' onClose={onClose} width={440}>
  <div className='px-6 py-5'><div className='flex items-start justify-between'><div><h3 className='text-[17px] font-semibold'>Add a payment card</h3><p className='text-[13px] text-slate-500'>Save a card to file for future invoices and memberships.</p></div><button type='button' aria-label='Close' onClick={onClose} className='grid h-8 w-8 place-items-center rounded-full text-slate-500 hover:bg-slate-100'><X size={17}/></button></div>
   <div className='mt-4 rounded-2xl bg-gradient-to-br from-[#1F2A44] to-[#0B1222] p-5 text-white shadow-lg'><span className='block h-7 w-10 rounded-md bg-gradient-to-br from-amber-200 to-amber-400'/><p className='mt-6 font-mono text-[17px] tracking-[.25em] opacity-80'>•••• •••• •••• ••••</p>
    <div className='mt-5 flex justify-between text-[11px] uppercase tracking-wider'><span><span className='block opacity-60'>Cardholder</span><b className='text-[13px]'>Cardholder name</b></span><span className='text-right'><span className='block opacity-60'>Expires</span><b className='text-[13px]'>MM/YY</b></span></div></div>
   <p className='mt-5 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500'>Cards already on file</p><p className='mt-1 text-[13.5px] text-slate-500'>No cards saved on this wallet yet.</p>
   <p className='mt-4 flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-[13px] text-red-700'><CreditCard size={16} className='mt-0.5 shrink-0'/>Card payments are not available right now. No card payment gateway is set up for this clinic — please contact your administrator.</p>
   <div className='mt-5 flex justify-end'><button type='button' onClick={onClose} className='btn-outline'>Close</button></div></div>
 </Shell>;
}

// Create → Communication: a message to this client by email, SMS or WhatsApp, sent through the clinic's message log.
export function NewMailDialog({patient,onClose,onSent}:{patient:Any;onClose:()=>void;onSent?:()=>void}){
 const toast=useToast();const [channel,setChannel]=useState(patient.email?'Email':'SMS');const [subject,setSubject]=useState('');const [text,setText]=useState('');const [busy,setBusy]=useState(false);const [err,setErr]=useState('');const [big,setBig]=useState(false);
 const to=channel==='Email'?patient.email:patient.phone;
 const send=async()=>{if(!text.trim()){setErr('Write the message first.');return;}setBusy(true);setErr('');try{await api(`/modules/patients/${patient.id}/message`,{method:'POST',body:JSON.stringify({channel,subject,message:text})});toast.push('ok',`${channel} sent to ${patient.name}`);onSent?.();onClose();}catch(e:any){setErr(e.message);}finally{setBusy(false);}};
 return <div className={`fixed z-[90] ${big?'inset-6':'bottom-6 right-6 w-[min(640px,calc(100vw/var(--z)-3rem))]'} flex flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200`} role='dialog' aria-label={`${patient.name} - New mail`}>
  <div className='flex items-center gap-2 bg-[#1F2A33] px-4 py-2.5 text-white'><span className='grid h-7 w-7 place-items-center rounded-full bg-white/15 text-[11px] font-semibold'>{String(patient.name||'?').split(' ').map((x:string)=>x[0]).slice(0,2).join('')}</span><p className='flex-1 truncate text-[14px] font-semibold'>{patient.name} - New {channel==='Email'?'mail':'message'}</p><button type='button' aria-label={big?'Smaller':'Full screen'} onClick={()=>setBig(b=>!b)} className='rounded px-1.5 text-[13px] hover:bg-white/10'>{big?'–':'⤢'}</button><button type='button' aria-label='Close' onClick={onClose} className='rounded p-1 hover:bg-white/10'><X size={15}/></button></div>
  <div className='flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2 text-[13px]'><span className='font-semibold uppercase tracking-wider text-slate-500'>Details</span>
   {(['Email','SMS','WhatsApp'] as const).map(c=><button key={c} type='button' aria-pressed={channel===c} onClick={()=>setChannel(c)} className={`rounded-full px-3 py-1 ${channel===c?'bg-[#1976D2] text-white':'bg-slate-100 text-slate-600'}`}>{c}</button>)}
   <span className='truncate text-slate-600'>{to||<span className='text-red-600'>No {channel==='Email'?'email':'mobile number'} on file</span>}</span></div>
  {channel==='Email'&&<input value={subject} onChange={e=>setSubject(e.target.value)} placeholder='What is this about?' maxLength={160} className='border-b border-slate-100 px-4 py-2.5 text-[14px] outline-none'/>}
  <textarea autoFocus value={text} onChange={e=>setText(e.target.value)} maxLength={4000} placeholder={`Write to ${patient.name}…`} className={`${big?'flex-1':'h-56'} resize-none px-4 py-3 text-[14px] outline-none`}/>
  {err&&<p role='alert' className='mx-4 mb-2 rounded-lg bg-red-50 p-2 text-[13px] text-red-600'>{err}</p>}
  <div className='flex items-center justify-between border-t border-slate-100 px-4 py-2.5'><span className='text-[12px] text-slate-500'>{text.length}/4000</span><button type='button' disabled={busy||!to} onClick={send} className='rounded-full bg-[#1976D2] px-5 py-2 text-[14px] font-semibold text-white disabled:opacity-40'>{busy?'Sending…':'Send'}</button></div>
 </div>;
}

// Client card → "Merge N other client(s)": shown when another client shares this one's mobile or email.
const ini2=(s:string)=>String(s||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const dd=(v:any)=>{if(!v)return '';const d=new Date(String(v).length<=10?String(v)+'T00:00':String(v));return isNaN(+d)?String(v):d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});};
const MERGE_ROWS:[string,(r:Any)=>string,boolean][]=[['Email',r=>r.payload.email||'',true],['Mobile',r=>r.payload.phone||'',true],['Gender',r=>r.payload.gender||'',true],['Date of birth',r=>dd(r.payload.dateOfBirth),true],['Address',r=>r.payload.address||'',true],['Blood group',r=>r.payload.bloodGroup||'',true],['Created',r=>dd(r.created_at),false],['Last activity',r=>dd(r.updated_at),false]];
export function MergeClients({patient,onMerged}:{patient:Any;onMerged:()=>void}){
 const [others,setOthers]=useState<Any[]>([]);const [open,setOpen]=useState(false);
 useEffect(()=>{if(!patient.id)return;let on=true;api<{groups:Any[]}>('/modules/patients/duplicates').then(r=>{if(!on)return;const ids=new Set<string>();for(const g of r.groups||[])if(g.members.some((m:Any)=>m.id===patient.id))for(const m of g.members)if(m.id!==patient.id)ids.add(m.id);setOthers([...ids].map(id=>({id})));}).catch(()=>{});return()=>{on=false;};},[patient.id]);
 if(!others.length)return null;
 return <><button type='button' onClick={()=>setOpen(true)} className='mx-5 mb-3 flex w-[calc(100%-2.5rem)] items-center gap-3 rounded-xl border border-[#D6E6F7] bg-[#F3F8FD] px-3.5 py-2.5 text-left hover:bg-[#E9F2FC]'><span className='grid h-8 w-8 place-items-center rounded-lg bg-white text-[#1976D2] ring-1 ring-[#D6E6F7]'>⇥</span><span><span className='block text-[13.5px] font-semibold text-[#1565C0]'>Merge {others.length} other client{others.length>1?'s':''}</span><span className='block text-[12px] text-slate-500'>Review and merge</span></span></button>
  {open&&<MergeDialog patient={patient} otherIds={others.map(o=>o.id)} onClose={()=>setOpen(false)} onMerged={()=>{setOpen(false);setOthers([]);onMerged();}}/>}</>;
}
function MergeDialog({patient,otherIds,onClose,onMerged}:{patient:Any;otherIds:string[];onClose:()=>void;onMerged:()=>void}){
 const toast=useToast();const [rows,setRows]=useState<Any[]|null>(null);const [other,setOther]=useState(otherIds[0]);const [keep,setKeep]=useState('');const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 useEffect(()=>{Promise.all([patient.id,...otherIds].map(id=>api<Any>(`/modules/patients/${id}`).catch(()=>null))).then(l=>setRows(l.filter(Boolean) as Any[]));},[patient.id,otherIds.join()]);// eslint-disable-line react-hooks/exhaustive-deps
 const a=rows?.find(r=>r.id===patient.id),b=rows?.find(r=>r.id===other);
 const kept=keep?(rows||[]).find(r=>r.id===keep):null;const gone=kept?(kept.id===a?.id?b:a):null;
 const after=(get:(r:Any)=>string,fillable:boolean)=>{if(!kept)return null;const k=get(kept);return k||(fillable&&gone?get(gone):'')||'';};
 const merge=async()=>{if(!kept||!gone)return;setBusy(true);setErr('');try{const r:any=await api('/modules/patients/merge',{method:'POST',body:JSON.stringify({keepId:kept.id,mergeId:gone.id})});toast.push('ok',r.message||'Clients merged');onMerged();if(kept.id!==patient.id)window.location.href=`/module/patients/patient-list?q=${encodeURIComponent(kept.payload.name)}`;}catch(e:any){setErr(e.message);}finally{setBusy(false);}};
 const Card=({r}:{r:Any})=><label className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${keep===r.id?'border-[#1976D2] ring-2 ring-[#1976D2]/20':'border-slate-200 hover:border-slate-300'}`}><input type='radio' name='keep' checked={keep===r.id} onChange={()=>setKeep(r.id)} className='mt-2 h-4 w-4 accent-[#1976D2]'/><div className='min-w-0'><p className='flex flex-wrap items-center gap-2'><span className='grid h-7 w-7 place-items-center rounded-full bg-[#E3EEF9] text-[11px] font-semibold text-[#1565C0]'>{ini2(r.payload.name)}</span><span className='text-[15.5px] font-semibold text-slate-900'>{r.payload.name}</span>{r.payload.patientCode&&<span className='rounded-md border border-slate-200 px-1.5 font-mono text-[11px] text-slate-600'>{r.payload.patientCode}</span>}</p><p className='mt-0.5 truncate pl-9 text-[13.5px] text-slate-600'>{r.payload.email||r.payload.phone}</p><p className='mt-3 text-[13px] text-slate-500'>Created {dd(r.created_at)}</p></div></label>;
 return <div className='fixed inset-0 z-[85] grid place-items-center bg-slate-900/40 p-4' onClick={onClose}><div role='dialog' aria-label='Merge duplicate clients' onClick={e=>e.stopPropagation()} className='flex max-h-[calc(92vh/var(--z))] w-full max-w-[1000px] flex-col rounded-2xl bg-white shadow-2xl'>
  <div className='flex items-start justify-between px-6 pt-5'><div><h3 className='text-[20px] font-semibold'>Merge duplicate clients</h3><p className='mt-2 text-[14.5px] text-slate-600'>Choose the record to <b className='text-slate-900'>keep</b>. Everything from the other record moves into it, and the other record is deactivated.</p></div><button type='button' aria-label='Close' onClick={onClose} className='grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100'><X size={19}/></button></div>
  <div className='min-h-0 flex-1 overflow-y-auto px-6 pb-2 pt-4'>
   {!rows?<p className='py-10 text-center text-slate-500'>Loading…</p>:!a||!b?<p className='py-10 text-center text-slate-500'>The other record could not be loaded.</p>:<>
    {otherIds.length>1&&<label className='mb-3 flex items-center gap-2 text-[13.5px] text-slate-600'>Compare with <select data-native value={other} onChange={e=>{setOther(e.target.value);setKeep('');}} className='rounded-lg border border-slate-200 px-2 py-1'>{otherIds.map(id=>{const r=rows.find(x=>x.id===id);return <option key={id} value={id}>{r?.payload.name||id}</option>;})}</select></label>}
    <div className='grid gap-3 sm:grid-cols-2'><Card r={a}/><Card r={b}/></div>
    <p className='mb-2 mt-6 text-[12.5px] font-semibold uppercase tracking-wider text-slate-500'>Compare details</p>
    <div className='overflow-x-auto rounded-xl border border-slate-200'><table className='w-full min-w-[640px] text-[14px]'><thead className='bg-slate-50 text-left text-[12.5px] font-semibold uppercase tracking-wider text-slate-500'><tr><th className='px-4 py-3'>Field</th><th className='px-4 py-3 normal-case tracking-normal text-[#1976D2]'>{a.payload.name}</th><th className='px-4 py-3 normal-case tracking-normal text-[#1976D2]'>{b.payload.name}</th><th className='w-40 px-4 py-3'>After merge</th></tr></thead>
     <tbody>{MERGE_ROWS.map(([l,get,fill])=>{const va=get(a),vb=get(b);const diff=va!==vb;const v=after(get,fill);return <tr key={l} className='border-t border-slate-100 align-top'><td className='px-4 py-3 text-slate-600'><span className='inline-flex items-center gap-2'>{diff&&<span className='h-1.5 w-1.5 rounded-full bg-amber-400'/>}{l}</span></td><td className={`px-4 py-3 ${diff?'font-semibold text-slate-900':'text-slate-700'}`}>{va||<i className='font-normal text-slate-400'>Empty</i>}</td><td className={`break-all px-4 py-3 ${diff?'font-semibold text-slate-900':'text-slate-700'}`}>{vb||<i className='font-normal text-slate-400'>Empty</i>}</td><td className='px-4 py-3'>{v===null?<i className='text-slate-400'>Pick a record</i>:v||<i className='text-slate-400'>Empty</i>}</td></tr>;})}</tbody></table></div>
    <ul className='mt-4 space-y-1.5 rounded-xl border border-[#D6E6F7] bg-[#F3F8FD] px-5 py-4 text-[14px] text-slate-700'><li>• Appointments, communications, financials and history from the other record <b>move to the record you keep</b>.</li><li>• Blank contact fields on the kept record are <b>filled in</b> from the other record — its existing details are never overwritten.</li><li>• The other record is <b>deactivated</b>. Merging can’t be undone.</li></ul></>}
   {err&&<p role='alert' className='mt-3 rounded-lg bg-red-50 p-2.5 text-[13.5px] text-red-600'>{err}</p>}
  </div>
  <div className='flex justify-end gap-3 border-t border-slate-100 px-6 py-4'><button type='button' onClick={onClose} className='h-11 rounded-full px-5 text-[15px] font-semibold text-slate-800 hover:bg-slate-100'>Cancel</button><button type='button' disabled={!kept||busy} onClick={merge} className='h-11 rounded-full bg-[#1976D2] px-6 text-[15px] font-semibold text-white disabled:bg-[#9CC3EA]'>{busy?'Merging…':'Merge records'}</button></div>
 </div></div>;
}
