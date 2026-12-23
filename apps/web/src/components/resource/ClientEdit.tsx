'use client';
// Client card → Edit Client (General · Sharing & Privacy) and the Custom fields editor (gear on Details).
import React,{useEffect,useState} from 'react';
import {ArrowDown,ArrowUp,ChevronDown,ChevronLeft,ChevronUp,GripVertical,Pencil,Plus,Settings,Trash2,X} from 'lucide-react';
import {api} from '@/lib/api';
import {useToast} from '../ui';

type Any=Record<string,any>;
export type CField={id:string;category:string;label:string;type:'text'|'number'|'date'|'select'|'yesno'|'textarea';options:string[]};
const box='h-12 w-full rounded-lg border border-slate-200 bg-white px-4 text-[15px] outline-none focus:border-[#1976D2] focus:ring-2 focus:ring-[#1976D2]/15';
const lbl='mb-1.5 block text-[14px] font-semibold text-slate-800';
const ADDR=['street','city','county','postcode','country'] as const;
const splitAddr=(s:string)=>{const p=String(s||'').split(',').map(x=>x.trim());if(p.length<2)return {street:p[0]||'',city:'',county:'',postcode:'',country:''};const [street='',city='',county='',postcode='',...rest]=p;return {street,city,county,postcode,country:rest.join(', ')};};
export const useCustomFields=()=>{const [d,setD]=useState<{fields:CField[];canEdit:boolean}|null>(null);const load=()=>api<{fields:CField[];canEdit:boolean}>('/modules/patients/custom-fields').then(setD).catch(()=>setD({fields:[],canEdit:false}));useEffect(()=>{load();},[]);return [d,load] as const;};
const cats=(f:CField[])=>[...new Set(f.map(x=>x.category))];

export function FieldInput({f,value,onChange,id}:{f:CField;value:string;onChange:(v:string)=>void;id?:string}){
 if(f.type==='select'||f.type==='yesno')return <select id={id} data-native value={value||''} onChange={e=>onChange(e.target.value)} className={box}><option value=''>—</option>{(f.type==='yesno'?['Yes','No']:f.options).map(o=><option key={o}>{o}</option>)}</select>;
 if(f.type==='textarea')return <textarea id={id} value={value||''} maxLength={1000} onChange={e=>onChange(e.target.value)} className={`${box} h-24 py-3`}/>;
 return <input id={id} type={f.type==='number'?'number':f.type==='date'?'date':'text'} value={value||''} onChange={e=>onChange(e.target.value)} className={box}/>;
}

export function EditClient({patient,onClose,onSaved}:{patient:Any;onClose:()=>void;onSaved:()=>void}){
 const toast=useToast();const [tab,setTab]=useState<'general'|'privacy'>('general');const [more,setMore]=useState(false);const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 const parts=String(patient.name||'').trim().split(/\s+/);
 const [g,setG]=useState<Any>({first:parts[0]||'',last:parts.slice(1).join(' '),phone:patient.phone||'',email:patient.email||'',gender:patient.gender||'',dateOfBirth:patient.dateOfBirth||'',bloodGroup:patient.bloodGroup||'',emergencyContact:patient.emergencyContact||'',leadSource:patient.leadSource||'',...splitAddr(patient.address)});
 const [cv,setCv]=useState<Any>({...(patient.customFields||{})});const [pv,setPv]=useState<Any>({...(patient.privacy||{})});const [cf]=useCustomFields();
 const set=(k:string,v:any)=>setG((x:Any)=>({...x,[k]:v}));
 const save=async()=>{const name=`${g.first} ${g.last}`.trim();if(!g.first.trim()){setErr('First name is required.');setTab('general');return;}if(!g.phone.trim()){setErr('Mobile is required.');setTab('general');return;}
  setBusy(true);setErr('');try{
   const address=ADDR.map(k=>String(g[k]||'').trim()).filter(Boolean).join(', ');
   await api(`/modules/patients/${patient.id}`,{method:'PATCH',body:JSON.stringify({name,phone:g.phone.trim(),email:g.email.trim(),gender:g.gender||undefined,dateOfBirth:g.dateOfBirth||undefined,address,bloodGroup:g.bloodGroup,emergencyContact:g.emergencyContact,leadSource:g.leadSource||undefined})});
   await api(`/modules/patients/${patient.id}/extras`,{method:'PUT',body:JSON.stringify({...(cf?.fields.length?{customFields:cv}:{}),privacy:pv})});
   toast.push('ok','Client saved');onSaved();onClose();}catch(e:any){setErr(e.message);}finally{setBusy(false);}};
 const T=(k:'general'|'privacy',l:string)=><button type='button' role='tab' aria-selected={tab===k} onClick={()=>setTab(k)} className={`-mb-px border-b-2 px-5 py-4 text-[16px] font-semibold ${tab===k?'border-[#1976D2] text-[#1976D2]':'border-transparent text-slate-700 hover:text-slate-900'}`}>{l}</button>;
 const Toggle=({k,l,d}:{k:string;l:string;d:string})=><label className='flex cursor-pointer items-start justify-between gap-4 border-t border-slate-100 py-4 first:border-t-0'><span><span className='block text-[15px] font-semibold text-slate-900'>{l}</span><span className='block text-[13.5px] text-slate-500'>{d}</span></span><input type='checkbox' role='switch' checked={!!pv[k]} onChange={e=>setPv((x:Any)=>({...x,[k]:e.target.checked}))} className='peer sr-only'/><span aria-hidden className={`relative mt-1 h-6 w-11 shrink-0 rounded-full transition ${pv[k]?'bg-[#1976D2]':'bg-slate-300'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${pv[k]?'left-[22px]':'left-0.5'}`}/></span></label>;
 return <div className='fixed inset-0 z-[88] flex flex-col bg-[#F7F8FA]' role='dialog' aria-label='Edit Client'>
  <header className='flex items-center gap-3 border-b border-slate-200 bg-white px-5 py-4'><button type='button' aria-label='Back' onClick={onClose} className='grid h-9 w-9 place-items-center rounded-lg hover:bg-slate-100'><ChevronLeft size={19}/></button><h2 className='flex-1 text-[20px] font-semibold'>Edit Client</h2><button type='button' disabled={busy} onClick={save} className='h-10 rounded-lg bg-[#1976D2] px-5 text-[15px] font-semibold text-white disabled:opacity-50'>{busy?'Saving…':'Save'}</button></header>
  <nav role='tablist' className='flex border-b border-slate-200 bg-white px-3'>{T('general','General')}{T('privacy','Sharing & Privacy')}</nav>
  <div className='flex-1 overflow-y-auto px-4 py-8'><div className='mx-auto max-w-[800px] space-y-6'>
   {err&&<p role='alert' className='rounded-lg bg-red-50 p-3 text-[14px] text-red-600'>{err}</p>}
   {tab==='general'?<>
    <section className='rounded-2xl border border-slate-200 bg-white p-7'><div className='mb-5 flex items-center justify-between'><h3 className='text-[19px] font-semibold'>General</h3>{patient.patientCode&&<span className='rounded-lg border border-slate-200 px-3 py-1.5 text-[13.5px] text-slate-600'>ID {patient.patientCode}</span>}</div>
     <label className={lbl} htmlFor='ec-f'>First Name</label><input id='ec-f' value={g.first} onChange={e=>set('first',e.target.value)} className={`${box} mb-5 bg-slate-50`}/>
     <label className={lbl} htmlFor='ec-l'>Last Name</label><input id='ec-l' value={g.last} onChange={e=>set('last',e.target.value)} className={`${box} bg-slate-50`}/></section>
    <section><h3 className='mb-2 text-[15px] font-semibold text-slate-800'>Contact Info</h3><div className='grid gap-4 rounded-2xl border border-slate-200 bg-white p-7 sm:grid-cols-2'><div><label className={lbl} htmlFor='ec-m'>Mobile</label><input id='ec-m' type='tel' value={g.phone} onChange={e=>set('phone',e.target.value)} className={box}/></div><div><label className={lbl} htmlFor='ec-e'>Email</label><input id='ec-e' type='email' value={g.email} onChange={e=>set('email',e.target.value)} className={box}/></div></div></section>
    <button type='button' aria-expanded={more} onClick={()=>setMore(v=>!v)} className='inline-flex items-center gap-2 px-2 text-[16px] font-medium text-slate-800'>{more?<ChevronUp size={18}/>:<ChevronDown size={18}/>} More</button>
    {more&&<section className='grid gap-4 rounded-2xl border border-slate-200 bg-white p-7 sm:grid-cols-2'>
     <div><label className={lbl} htmlFor='ec-g'>Gender</label><select id='ec-g' data-native value={g.gender} onChange={e=>set('gender',e.target.value)} className={box}><option value=''>—</option>{['Female','Male','Other'].map(o=><option key={o}>{o}</option>)}</select></div>
     <div><label className={lbl} htmlFor='ec-d'>Date of birth</label><input id='ec-d' type='date' value={g.dateOfBirth} onChange={e=>set('dateOfBirth',e.target.value)} className={box}/></div>
     <div><label className={lbl} htmlFor='ec-b'>Blood group</label><select id='ec-b' data-native value={g.bloodGroup} onChange={e=>set('bloodGroup',e.target.value)} className={box}><option value=''>—</option>{['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(o=><option key={o}>{o}</option>)}</select></div>
     <div><label className={lbl} htmlFor='ec-ec'>Emergency contact</label><input id='ec-ec' value={g.emergencyContact} onChange={e=>set('emergencyContact',e.target.value)} className={box}/></div>
     <div className='sm:col-span-2'><label className={lbl} htmlFor='ec-src'>Referred by</label><select id='ec-src' data-native value={g.leadSource} onChange={e=>set('leadSource',e.target.value)} className={box}><option value=''>—</option>{['Facebook','Messenger','Instagram','Website','WhatsApp','Phone Call','Walk-in','Google Maps','Google Ads','Referral','Other'].map(o=><option key={o}>{o}</option>)}</select></div></section>}
    <section className='rounded-2xl border border-slate-200 bg-white p-7'><h3 className='mb-5 text-[19px] font-semibold'>Address</h3>
     <label className={lbl} htmlFor='ec-st'>Street</label><input id='ec-st' value={g.street} onChange={e=>set('street',e.target.value)} className={`${box} mb-5`}/>
     <div className='grid gap-4 sm:grid-cols-2'>{([['city','City'],['county','County'],['postcode','Postcode'],['country','Country']] as const).map(([k,l])=><div key={k}><label className={lbl} htmlFor={`ec-${k}`}>{l}</label><input id={`ec-${k}`} value={g[k]} onChange={e=>set(k,e.target.value)} className={box}/></div>)}</div></section>
    {!!cf?.fields.length&&<section className='rounded-2xl border border-slate-200 bg-white p-7'><h3 className='mb-5 text-[19px] font-semibold'>Custom fields</h3>{cats(cf.fields).map(c=><div key={c} className='mb-5 last:mb-0'><p className='mb-3 text-[12.5px] font-semibold uppercase tracking-wider text-slate-500'>{c}</p><div className='grid gap-4 sm:grid-cols-2'>{cf.fields.filter(f=>f.category===c).map(f=><div key={f.id}><label className={lbl} htmlFor={`cf-${f.id}`}>{f.label}</label><FieldInput id={`cf-${f.id}`} f={f} value={cv[f.id]} onChange={v=>setCv((x:Any)=>({...x,[f.id]:v}))}/></div>)}</div></div>)}</section>}
   </>:<>
    <section className='rounded-2xl border border-slate-200 bg-white px-7 py-3'><h3 className='pb-1 pt-3 text-[19px] font-semibold'>Marketing</h3><p className='mb-2 text-[13.5px] text-slate-500'>What {patient.name} has agreed to hear from you about.</p>
     <Toggle k='marketingEmail' l='Email' d='Offers and news by email'/><Toggle k='marketingSms' l='SMS' d='Offers and news by text message'/><Toggle k='marketingWhatsapp' l='WhatsApp' d='Offers and news on WhatsApp'/><Toggle k='marketingPhone' l='Phone calls' d='Calls about offers and new treatments'/><Toggle k='newsletter' l='Newsletter' d='The clinic newsletter'/></section>
    <section className='rounded-2xl border border-slate-200 bg-white px-7 py-3'><h3 className='pb-1 pt-3 text-[19px] font-semibold'>Sharing</h3>
     <Toggle k='shareWithGp' l='Share with GP' d='Send treatment summaries to the client’s GP'/><Toggle k='recordSharing' l='Share records with other branches' d='Staff at other branches can see this client’s records'/><Toggle k='photoConsent' l='Photos for marketing' d='Before & after photos may be used, without the client’s name'/><Toggle k='portalAccess' l='Client portal' d='The client can see appointments, forms and invoices online'/>
     <div className='border-t border-slate-100 py-4'><label className={lbl} htmlFor='ec-sw'>Also shared with</label><input id='ec-sw' value={pv.sharedWith||''} maxLength={300} placeholder='e.g. Dr A. Patel, The Health Centre' onChange={e=>setPv((x:Any)=>({...x,sharedWith:e.target.value}))} className={box}/></div></section>
    {pv.updatedAt&&<p className='px-2 text-[13px] text-slate-500'>Last changed {new Date(pv.updatedAt).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}{pv.updatedBy?` by ${pv.updatedBy}`:''}</p>}
   </>}
  </div></div>
 </div>;
}

// Gear on Details: the clinic's custom fields, grouped by category, with add / edit / remove and drag to reorder.
export function CustomFieldsEditor({patient,onClose,onSaved}:{patient:Any;onClose:()=>void;onSaved:()=>void}){
 const toast=useToast();const [cf,reload]=useCustomFields();const [list,setList]=useState<CField[]|null>(null);const [edit,setEdit]=useState<CField|null>(null);const [open,setOpen]=useState<Record<string,boolean>>({});const [busy,setBusy]=useState(false);const [err,setErr]=useState('');const [drag,setDrag]=useState('');
 useEffect(()=>{if(cf)setList(cf.fields);},[cf]);
 const dirty=JSON.stringify(list)!==JSON.stringify(cf?.fields);
 const move=(from:string,to:string)=>{if(!list||from===to)return;const a=[...list];const i=a.findIndex(x=>x.id===from),j=a.findIndex(x=>x.id===to);if(i<0||j<0)return;const [x]=a.splice(i,1);a.splice(j,0,{...x,category:a[j>i?j-1:j]?.category??x.category});setList(a);};
 // touch screens: ↑ ↓ move a field one place within its group (with a mouse it is dragged, as before); Save keeps the order
 const step=(id:string,d:-1|1)=>{if(!list)return;const f=list.find(x=>x.id===id);if(!f)return;const same=list.filter(x=>x.category===f.category);const o=same[same.findIndex(x=>x.id===id)+d];if(!o)return;
  const a=[...list];const i=a.findIndex(x=>x.id===id),j=a.findIndex(x=>x.id===o.id);[a[i],a[j]]=[a[j],a[i]];setList(a);};
 const save=async()=>{if(!list)return;setBusy(true);setErr('');try{await api('/modules/patients/custom-fields',{method:'PUT',body:JSON.stringify({fields:list})});toast.push('ok','Custom fields saved');await reload();onSaved();onClose();}catch(e:any){setErr(e.message);}finally{setBusy(false);}};
 const put=(f:CField)=>{setList(l=>{const a=[...(l||[])];const i=a.findIndex(x=>x.id===f.id);if(i>=0)a[i]=f;else a.push(f);return a;});setEdit(null);};
 const vals=patient.customFields||{};
 return <div className='fixed inset-0 z-[86] flex justify-start bg-slate-900/30' onClick={onClose}><aside role='dialog' aria-label='Custom fields' onClick={e=>e.stopPropagation()} className='flex h-full w-full max-w-[420px] flex-col bg-white shadow-2xl'>
  <div className='flex items-center gap-2 border-b border-slate-100 px-5 py-4'><span className='grid h-9 w-9 place-items-center rounded-full bg-[#28393F] text-[12px] font-semibold text-white'>{String(patient.name||'?').split(' ').map((x:string)=>x[0]).slice(0,2).join('')}</span><p className='flex-1 text-[16px] font-semibold'>{patient.name}</p><button type='button' aria-label='Close' onClick={onClose} className='grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100'><X size={17}/></button></div>
  <div className='flex items-center gap-2 px-5 pt-4 text-[12.5px] font-semibold uppercase tracking-[.14em] text-slate-700'><ChevronDown size={14}/> Custom fields<Settings size={17} className='ml-auto text-[#1976D2]'/></div>
  <div className='min-h-0 flex-1 overflow-y-auto px-4 py-3'>
   {!list?<p className='p-6 text-center text-slate-500'>Loading…</p>:!list.length&&<p className='rounded-xl border border-dashed border-slate-300 p-6 text-center text-[14px] text-slate-500'>No custom fields yet. Add one to capture anything your clinic tracks — client type, programme, preferred language…</p>}
   {list&&cats(list).map(c=><div key={c} className='mb-2'><p className='flex items-center justify-between px-3 py-2.5 text-[12.5px] font-semibold uppercase tracking-wider text-slate-600'>{c}<GripVertical size={14} className='text-slate-300'/></p>
    {list.filter(f=>f.category===c).map((f,ix,grp)=><div key={f.id} draggable={!!cf?.canEdit} onDragStart={()=>setDrag(f.id)} onDragOver={e=>e.preventDefault()} onDrop={()=>{move(drag,f.id);setDrag('');}} className={`mb-2 rounded-xl border bg-white ${drag===f.id?'border-[#1976D2]':'border-slate-200'}`}>
     <div className='flex items-center gap-2 px-3 py-3'><button type='button' aria-expanded={!!open[f.id]} aria-label={`Show ${f.label}`} onClick={()=>setOpen(o=>({...o,[f.id]:!o[f.id]}))} className='text-slate-500'><ChevronDown size={15} className={open[f.id]?'':'-rotate-90'}/></button><span className='min-w-0 flex-1 truncate text-[14.5px] text-slate-800'>{f.label}</span>{vals[f.id]&&<span className='max-w-[110px] truncate rounded bg-slate-100 px-1.5 text-[12px] text-slate-600'>{vals[f.id]}</span>}
      {cf?.canEdit&&<><button type='button' aria-label={`Edit ${f.label}`} onClick={()=>setEdit(f)} className='rounded p-1 text-[#1976D2] hover:bg-slate-100'><Pencil size={14}/></button><button type='button' aria-label={`Remove ${f.label}`} onClick={()=>setList(l=>(l||[]).filter(x=>x.id!==f.id))} className='rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600'><Trash2 size={14}/></button><GripVertical size={14} className='cursor-grab text-slate-300 touch:hidden' aria-label='Drag to reorder'/>
       <span className='hidden shrink-0 items-center gap-1 touch:flex'><button type='button' aria-label={`Move ${f.label} up`} disabled={ix===0} onClick={()=>step(f.id,-1)} className='grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-35'><ArrowUp size={15}/></button><button type='button' aria-label={`Move ${f.label} down`} disabled={ix===grp.length-1} onClick={()=>step(f.id,1)} className='grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-35'><ArrowDown size={15}/></button></span></>}</div>
     {open[f.id]&&<p className='border-t border-slate-100 px-10 py-2 text-[12.5px] text-slate-500'>{({text:'Text',number:'Number',date:'Date',select:'Drop-down',yesno:'Yes / No',textarea:'Long text'} as Any)[f.type]}{f.options.length?` · ${f.options.join(', ')}`:''}</p>}</div>)}</div>)}
   {cf?.canEdit&&<button type='button' onClick={()=>setEdit({id:'',category:list?.[list.length-1]?.category||'General',label:'',type:'text',options:[]})} className='mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#9CC3EA] py-3 text-[14.5px] font-semibold text-[#1976D2] hover:bg-[#F3F8FD]'><Plus size={15}/> Add new field</button>}
   {!cf?.canEdit&&cf&&<p className='mt-3 text-[12.5px] text-slate-500'>Only people who can change settings can edit custom fields.</p>}
   {err&&<p role='alert' className='mt-3 rounded-lg bg-red-50 p-2.5 text-[13.5px] text-red-600'>{err}</p>}
  </div>
  <div className='flex justify-end gap-3 border-t border-slate-100 px-5 py-4'><button type='button' onClick={onClose} className='h-10 rounded-lg border border-slate-200 px-4 text-[14.5px] font-semibold'>Cancel</button><button type='button' disabled={!dirty||busy} onClick={save} className='h-10 rounded-lg bg-[#1976D2] px-5 text-[14.5px] font-semibold text-white disabled:opacity-40'>{busy?'Saving…':'Save'}</button></div>
  {edit&&<FieldDialog f={edit} categories={list?cats(list):[]} onClose={()=>setEdit(null)} onSave={put}/>}
 </aside></div>;
}
function FieldDialog({f,categories,onClose,onSave}:{f:CField;categories:string[];onClose:()=>void;onSave:(f:CField)=>void}){
 const [v,setV]=useState({...f,opts:f.options.join(', ')});const [err,setErr]=useState('');
 const ok=()=>{if(!v.label.trim()){setErr('Give the field a name.');return;}const options=v.type==='select'?v.opts.split(',').map(x=>x.trim()).filter(Boolean):[];if(v.type==='select'&&!options.length){setErr('Add the drop-down options, separated by commas.');return;}onSave({id:v.id||`cf_${Date.now().toString(36)}`,category:v.category.trim()||'General',label:v.label.trim(),type:v.type,options});};
 return <div className='fixed inset-0 z-[90] grid place-items-center bg-slate-900/40 p-4' onClick={onClose}><div role='dialog' aria-label={f.id?'Edit field':'Add new field'} onClick={e=>e.stopPropagation()} className='w-full max-w-[440px] rounded-2xl bg-white p-6 shadow-2xl'>
  <h3 className='mb-4 text-[18px] font-semibold'>{f.id?'Edit field':'Add new field'}</h3>
  <label className={lbl} htmlFor='fd-l'>Field name</label><input id='fd-l' autoFocus value={v.label} maxLength={80} onChange={e=>setV({...v,label:e.target.value})} className={`${box} mb-4`}/>
  <label className={lbl} htmlFor='fd-c'>Category</label><input id='fd-c' list='fd-cats' value={v.category} maxLength={80} onChange={e=>setV({...v,category:e.target.value})} className={`${box} mb-4`}/><datalist id='fd-cats'>{categories.map(c=><option key={c} value={c}/>)}</datalist>
  <label className={lbl} htmlFor='fd-t'>Type</label><select id='fd-t' data-native value={v.type} onChange={e=>setV({...v,type:e.target.value as CField['type']})} className={`${box} mb-4`}>{([['text','Text'],['textarea','Long text'],['number','Number'],['date','Date'],['select','Drop-down'],['yesno','Yes / No']] as const).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
  {v.type==='select'&&<><label className={lbl} htmlFor='fd-o'>Options (comma separated)</label><input id='fd-o' value={v.opts} onChange={e=>setV({...v,opts:e.target.value})} placeholder='Private, Insured, Corporate' className={`${box} mb-4`}/></>}
  {err&&<p role='alert' className='mb-3 rounded-lg bg-red-50 p-2.5 text-[13.5px] text-red-600'>{err}</p>}
  <div className='flex justify-end gap-3'><button type='button' onClick={onClose} className='h-10 rounded-lg border border-slate-200 px-4 font-semibold'>Cancel</button><button type='button' onClick={ok} className='h-10 rounded-lg bg-[#1976D2] px-5 font-semibold text-white'>{f.id?'Update':'Add field'}</button></div>
 </div></div>;
}
