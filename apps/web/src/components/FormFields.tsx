'use client';
import React,{useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import DoctorDateTime from './DoctorDateTime';
import {Plus,Pencil,Trash2,Check,X,Search} from 'lucide-react';
import {api} from '@/lib/api';
import {useMeta,Field,Row} from '@/lib/meta';
import {titleCase} from '@/lib/format';
import {rectOf,viewport} from '@/lib/zoom';
import {Modal,useToast} from './ui';

const readFile=(file:File):Promise<any>=>new Promise(res=>{
 if(file.size>1024*1024){res({name:file.name,type:file.type,size:file.size});return;}
 const r=new FileReader();r.onload=()=>res({name:file.name,type:file.type,size:file.size,dataUrl:r.result});r.readAsDataURL(file);
});
const PRESET:Record<string,Record<string,any>>={doctor:{role:'doctor',designation:'Doctor'}};
const NO_PLUS=['branch'];

function Combo({id,value,options,onChange,disabled,required,placeholder}:{id:string;value:string;options:string[];onChange:(v:string)=>void;disabled?:boolean;required?:boolean;placeholder?:string}){
 const [open,setOpen]=useState(false);const [cur,setCur]=useState(0);const ref=React.useRef<HTMLInputElement>(null);const box=React.useRef<HTMLDivElement>(null);const [pos,setPos]=useState<{left:number;top:number;width:number;up:boolean;max:number}|null>(null);
 const n=String(value||'').trim().toLowerCase();
 const shown=options.filter(o=>!n||o.toLowerCase().includes(n)).slice(0,60);
 const place=()=>{const r=ref.current?rectOf(ref.current):null;if(!r)return;const below=viewport().height-r.bottom;const up=below<260&&r.top>below;setPos({left:r.left,width:Math.max(r.width,220),top:up?r.top-6:r.bottom+6,up,max:Math.max(140,Math.min(280,(up?r.top:below)-24))});};
 useEffect(()=>{if(!open)return;place();const h=()=>place();window.addEventListener('resize',h);window.addEventListener('scroll',h,true);const out=(e:MouseEvent)=>{if(!ref.current?.contains(e.target as Node)&&!box.current?.contains(e.target as Node))setOpen(false);};document.addEventListener('mousedown',out);return()=>{window.removeEventListener('resize',h);window.removeEventListener('scroll',h,true);document.removeEventListener('mousedown',out);};},[open]);
 useEffect(()=>{setCur(0);},[value]);
 const pick=(o:string)=>{onChange(o);setOpen(false);ref.current?.focus();};
 return <div className='relative flex-1 min-w-0'>
  <Search size={14} className='absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none z-[1]'/>
  <input ref={ref} id={id} disabled={disabled} required={required} autoComplete='off' role='combobox' aria-expanded={open} aria-autocomplete='list' className='field !pl-9 !pr-8' placeholder={placeholder||'Search or type…'} value={value??''}
   onFocus={()=>setOpen(true)} onClick={()=>setOpen(true)} onChange={e=>{onChange(e.target.value);setOpen(true);}}
   onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();setOpen(true);setCur(c=>Math.min(shown.length-1,c+1));}else if(e.key==='ArrowUp'){e.preventDefault();setCur(c=>Math.max(0,c-1));}else if(e.key==='Enter'&&open&&shown[cur]&&!shown.some(o=>o.toLowerCase()===n)){e.preventDefault();pick(shown[cur]);}else if(e.key==='Escape'&&open){e.stopPropagation();setOpen(false);}}}/>
  <button type='button' tabIndex={-1} aria-label='Show options' disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={()=>{setOpen(o=>!o);ref.current?.focus();}} className='absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-teal text-xs'>▾</button>
  {open&&pos&&typeof document!=='undefined'&&createPortal(<div ref={box} style={{position:'fixed',left:pos.left,width:pos.width,zIndex:1000,...(pos.up?{bottom:viewport().height-pos.top}:{top:pos.top})}} className='bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden'>
   <ul role='listbox' className='overflow-y-auto py-1' style={{maxHeight:pos.max}}>
    {shown.length===0?<li className='px-4 py-4 text-[13px] text-slate-400'>{value?`No match — “${value}” will be used as typed.`:'Nothing to show yet.'}</li>
    :shown.map((o,i)=><li key={o}><button type='button' role='option' onMouseEnter={()=>setCur(i)} onMouseDown={e=>e.preventDefault()} onClick={()=>pick(o)} className={`w-full text-left px-4 py-2 text-[13.5px] ${i===cur?'bg-cream/70':''} ${o===value?'font-semibold text-teal':''}`}>{o}</button></li>)}</ul></div>,document.body)}
 </div>;
}

function OptionsManager({resource,field,label,onClose,onAdded,onRenamed}:{resource:string;field:string;label:string;onClose:()=>void;onAdded:(v:string)=>void;onRenamed:(from:string,to:string)=>void}){
 const meta=useMeta();const toast=useToast();
 const base=meta.resources[resource]?.fields.find(f=>f.key===field)?.options||meta.resources[resource]?.actions.flatMap(a=>a.inputs||[]).find(f=>f.key===field)?.options||[];
 const [list,setList]=useState<string[]>(()=>meta.optionsFor(resource,field,base));
 const [val,setVal]=useState('');const [edit,setEdit]=useState<{from:string;to:string}|null>(null);const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 const url=`/modules/_options/${resource}/${field}`;
 const canEdit=meta.can(resource,'edit'),canDelete=meta.can(resource,'archive'),canAdd=meta.can(resource,'create');
 const run=async(fn:()=>Promise<void>)=>{setBusy(true);setErr('');try{await fn();}catch(e:any){setErr(e.message);}finally{setBusy(false);}};
 const add=()=>run(async()=>{const r:any=await api(url,{method:'POST',body:JSON.stringify({value:val})});setList(r.list);setVal('');onAdded(r.value);meta.reload();toast.push('ok',`“${r.value}” added`);});
 const rename=()=>edit&&run(async()=>{const r:any=await api(url,{method:'PATCH',body:JSON.stringify(edit)});setList(r.list);onRenamed(edit.from,edit.to);setEdit(null);meta.reload();toast.push('ok',`Renamed${r.recordsUpdated?` — ${r.recordsUpdated} existing record(s) updated`:''}`);});
 const del=(v:string)=>{if(!confirm(`Delete “${v}” from this dropdown?\nExisting records that already use it keep their value.`))return;run(async()=>{const r:any=await api(`${url}?value=${encodeURIComponent(v)}`,{method:'DELETE'});setList(r.list);meta.reload();toast.push('ok',`“${v}” removed${r.recordsUsing?` (${r.recordsUsing} record(s) still use it)`:''}`);});};
 return <Modal title={`${label} options`} eyebrow='Dropdown' onClose={onClose}>
  <div className='p-6'>
   {canAdd&&<form onSubmit={e=>{e.preventDefault();e.stopPropagation();if(val.trim())add();}} className='flex gap-2 mb-4'><input autoFocus aria-label='New option' className='field' placeholder={`Add a new ${label.toLowerCase()}…`} value={val} onChange={e=>setVal(e.target.value)} maxLength={60}/><button className='btn-primary shrink-0' disabled={busy||!val.trim()}><Plus size={15}/> Add</button></form>}
   {err&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-2 mb-3'>{err}</p>}
   <ul className='border border-slate-100 rounded-xl divide-y divide-slate-100 max-h-[320px] overflow-y-auto'>
    {list.length===0&&<li className='p-4 text-sm text-muted'>No options yet.</li>}
    {list.map(o=><li key={o} className='flex items-center gap-2 px-3 py-2'>
     {edit?.from===o?<><input autoFocus aria-label={`Rename ${o}`} className='field !py-1.5' value={edit.to} onChange={e=>setEdit({from:o,to:e.target.value})} onKeyDown={e=>{if(e.key==='Enter')rename();if(e.key==='Escape')setEdit(null);}}/><button className='icon-btn text-green-700' aria-label='Save' disabled={busy} onClick={rename}><Check size={15}/></button><button className='icon-btn' aria-label='Cancel' onClick={()=>setEdit(null)}><X size={15}/></button></>
      :<><span className='flex-1 text-sm'>{o.replace(/_/g,' ')}</span>{canEdit&&<button className='icon-btn' title='Rename' aria-label={`Rename ${o}`} onClick={()=>setEdit({from:o,to:o})}><Pencil size={14}/></button>}{canDelete&&<button className='icon-btn danger' title='Delete' aria-label={`Delete ${o}`} disabled={busy} onClick={()=>del(o)}><Trash2 size={14}/></button>}</>}
    </li>)}</ul>
   <p className='text-[11px] text-muted mt-3'>Renaming updates existing records. Deleting only removes the value from the list; records that already use it are not changed.</p>
   <div className='flex justify-end mt-4'><button className='btn-outline' onClick={onClose}>Done</button></div>
  </div></Modal>;
}

function MultiPick({id,options,value,onChange,disabled,placeholder}:{id:string;options:string[];value:string[];onChange:(v:string[])=>void;disabled?:boolean;placeholder?:string}){
 const [open,setOpen]=useState(false);const [q,setQ]=useState('');
 const all=[...options,...value.filter(v=>!options.includes(v))];
 const shown=all.filter(o=>o.toLowerCase().includes(q.toLowerCase()));
 const toggle=(o:string)=>onChange(value.includes(o)?value.filter(x=>x!==o):[...value,o]);
 return <div className='relative flex-1 min-w-0'>
  <button id={id} type='button' disabled={disabled} aria-haspopup='listbox' aria-expanded={open} onClick={()=>setOpen(o=>!o)} className='field w-full min-h-[40px] flex items-center gap-1.5 flex-wrap text-left !py-1.5'>
   {value.length===0?<span className='text-muted'>{placeholder||'Select…'}</span>:value.map(v=><span key={v} className='inline-flex items-center gap-1 bg-cream text-teal rounded-md pl-2 pr-1 py-0.5 text-[12.5px]'>{v}<span role='button' aria-label={`Remove ${v}`} className='w-4 h-4 grid place-items-center rounded hover:bg-white/70' onClick={e=>{e.stopPropagation();toggle(v);}}>×</span></span>)}
   <span className='ml-auto text-muted text-xs'>▾</span></button>
  {open&&<><div className='fixed inset-0 z-30' onClick={()=>setOpen(false)}/>
   <div className='absolute z-40 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl'>
    <div className='p-2 border-b border-slate-100'><input autoFocus className='field !py-1.5 text-[13px]' placeholder='Search…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <ul role='listbox' aria-multiselectable='true' className='max-h-56 overflow-y-auto py-1'>{shown.length===0?<li className='px-3 py-3 text-sm text-muted'>Nothing found. Use + to add one.</li>:shown.map(o=><li key={o}><label className='flex items-center gap-2.5 px-3 py-2 text-sm hover:bg-slate-50 cursor-pointer'><input type='checkbox' checked={value.includes(o)} onChange={()=>toggle(o)}/>{o}</label></li>)}</ul>
    <div className='flex justify-between items-center px-3 py-2 border-t border-slate-100 text-[12px] text-muted'><span>{value.length} selected</span><button type='button' className='text-teal font-medium' onClick={()=>setOpen(false)}>Done</button></div></div></>}
 </div>;
}

function LookupManager({resource,presetKey,onClose,onAdded,onRenamed,onChanged}:{resource:string;presetKey:string;onClose:()=>void;onAdded:(name:string)=>void;onRenamed:(from:string,to:string)=>void;onChanged:()=>void}){
 const meta=useMeta();const toast=useToast();const res=meta.resources[resource];
 const [rows,setRows]=useState<Row[]|null>(null);const [vals,setVals]=useState<Record<string,any>>({});const [edit,setEdit]=useState<{id:string;from:string;to:string}|null>(null);const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 const preset=PRESET[presetKey]||{};const need=res?.fields.filter(f=>f.required&&!f.readOnly&&!f.hidden)||[];
 const load=()=>api<any>(`/modules/${resource}?limit=300&sort=${res?.titleField}&dir=ASC${preset.role?`&where=${encodeURIComponent(JSON.stringify({role:preset.role}))}`:''}`).then(r=>setRows(r.data.filter((x:Row)=>x.status!=='archived'))).catch(e=>setErr(e.message));
 useEffect(()=>{load()},[]);
 if(!res)return null;
 const tf=res.titleField;const canAdd=meta.can(resource,'create'),canEdit=meta.can(resource,'edit'),canDelete=meta.can(resource,'archive');
 const run=async(fn:()=>Promise<void>)=>{setBusy(true);setErr('');try{await fn();}catch(e:any){setErr(e.message);}finally{setBusy(false);}};
 const add=()=>run(async()=>{const missing=need.filter(f=>!vals[f.key]);if(missing.length)throw new Error(`Required: ${missing.map(f=>f.label).join(', ')}`);
  const r:any=await api(`/modules/${resource}`,{method:'POST',body:JSON.stringify({...preset,...vals})});toast.push('ok',`${res.singular} added`);(r.warnings||[]).forEach((w:string)=>toast.push('info',w));onAdded(String(r.payload[tf]));setVals({});onChanged();await load();});
 const rename=()=>edit&&run(async()=>{if(!edit.to.trim())throw new Error('Enter a name');await api(`/modules/${resource}/${edit.id}`,{method:'PATCH',body:JSON.stringify({[tf]:edit.to.trim()})});onRenamed(edit.from,edit.to.trim());setEdit(null);toast.push('ok','Renamed');onChanged();await load();});
 const del=(r:Row)=>{if(!confirm(`Delete “${r.payload[tf]}”? It is archived and its history is kept.`))return;run(async()=>{await api(`/modules/${resource}/${r.id}`,{method:'DELETE'});toast.push('ok','Deleted (archived)');onChanged();await load();});};
 return <Modal title={`Manage ${res.label.toLowerCase()}`} eyebrow='Dropdown data' onClose={onClose}>
  <div className='p-6'>
   {canAdd&&<form onSubmit={e=>{e.preventDefault();e.stopPropagation();add();}} className='mb-4'><p className='text-xs font-semibold text-muted mb-2'>Add new {res.singular.toLowerCase()}</p>
    <div className='grid sm:grid-cols-2 gap-2'>{need.map(f=><input key={f.key} aria-label={f.label} className='field' placeholder={`${f.label}${f.required?' *':''}`} type={f.type==='number'||f.type==='currency'?'number':'text'} value={vals[f.key]??''} onChange={e=>setVals(v=>({...v,[f.key]:e.target.value}))}/>)}</div>
    <div className='flex justify-end mt-2'><button className='btn-primary' disabled={busy}><Plus size={15}/> Add</button></div></form>}
   {err&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-2 mb-3'>{err}</p>}
   <ul className='border border-slate-100 rounded-xl divide-y divide-slate-100 max-h-[300px] overflow-y-auto'>
    {!rows&&<li className='p-4 text-sm text-muted'>Loading…</li>}{rows&&rows.length===0&&<li className='p-4 text-sm text-muted'>Nothing here yet.</li>}
    {(rows||[]).map(r=><li key={r.id} className='flex items-center gap-2 px-3 py-2'>
     {edit?.id===r.id?<><input autoFocus aria-label='Rename' className='field !py-1.5' value={edit.to} onChange={e=>setEdit({...edit,to:e.target.value})} onKeyDown={e=>{if(e.key==='Enter')rename();if(e.key==='Escape')setEdit(null);}}/><button className='icon-btn text-green-700' aria-label='Save' disabled={busy} onClick={rename}><Check size={15}/></button><button className='icon-btn' aria-label='Cancel' onClick={()=>setEdit(null)}><X size={15}/></button></>
      :<><span className='flex-1 text-sm truncate'>{String(r.payload[tf]??'')}</span>{canEdit&&!res.immutable&&<button className='icon-btn' title='Rename' aria-label={`Rename ${r.payload[tf]}`} onClick={()=>setEdit({id:r.id,from:String(r.payload[tf]),to:String(r.payload[tf])})}><Pencil size={14}/></button>}{canDelete&&<button className='icon-btn danger' title='Delete' aria-label={`Delete ${r.payload[tf]}`} disabled={busy} onClick={()=>del(r)}><Trash2 size={14}/></button>}</>}
    </li>)}</ul>
   <p className='text-[11px] text-muted mt-3'>These are the actual {res.label.toLowerCase()} records. Deleting archives them (history is kept). Full details can be edited on the {res.label} page.</p>
   <div className='flex justify-end mt-4'><button className='btn-outline' onClick={onClose}>Done</button></div>
  </div></Modal>;
}

export function FormFields({fields,values,onChange,disabled,lookups,resourceKey,lookupRes,onLookupChanged,schedule,locked,hints,fixed}:{fields:Field[];values:Record<string,any>;onChange:(k:string,v:any)=>void;disabled?:boolean;lookups?:Record<string,string[]>;resourceKey?:string;lookupRes?:Record<string,string>;onLookupChanged?:()=>void;schedule?:{doctor:string;duration?:number;exclude?:string};
 /** field key → placeholder shown while the field is locked (e.g. waiting for another field) */locked?:Record<string,string>;
 /** field key → small helper line under the field */hints?:Record<string,string>;
 /** fields shown but not editable (value is set by the system) */fixed?:string[]}){
 const meta=useMeta();const [mgr,setMgr]=useState<{kind:'opt'|'rec';f:Field}|null>(null);const QUICK_NUM:Record<string,number[]>=meta.lists.quickNumbers||{};
 const plusBtn=(f:Field,kind:'opt'|'rec')=><button type='button' disabled={disabled} className='shrink-0 w-10 h-10 rounded-[10px] border border-slate-200 bg-white text-teal grid place-items-center hover:border-gold hover:bg-cream/50' title={kind==='opt'?'Add, rename or delete options':'Add, rename or delete records'} aria-label={`Add or manage ${f.label||titleCase(f.key)}`} onClick={()=>setMgr({kind,f})}><Plus size={16}/></button>;
 const label=(f:Field,id:string)=><label htmlFor={id} className='label'>{f.label||titleCase(f.key)}{f.required&&<span className='text-red-500'> *</span>}</label>;
 return <><div className='grid md:grid-cols-2 gap-4'>{fields.map(f=>{
  const v=values[f.key];const id=`f_${f.key}`;const common={id,disabled,required:f.required,className:'field'};
  if(fixed?.includes(f.key))return <div key={f.key}>{label(f,id)}<input id={id} readOnly tabIndex={-1} aria-readonly='true' value={v??''} placeholder='Set automatically' title='Set automatically — cannot be edited' className='field !bg-slate-50 !text-slate-600 cursor-not-allowed'/></div>;
  const lres=f.type==='text'||f.type==='list'?lookupRes?.[f.key]:undefined;
  if(lres&&f.type==='list'){const can=meta.can(lres,'create');const sel:string[]=Array.isArray(v)?v.map(String):v?String(v).split(/[,;]/).map(x=>x.trim()).filter(Boolean):[];
   return <div key={f.key}>{label(f,id)}<div className='flex gap-2'><MultiPick id={id} disabled={disabled} options={lookups?.[f.key]||[]} value={sel} onChange={n=>onChange(f.key,n)} placeholder='Select one or more…'/>{can&&plusBtn(f,'rec')}</div></div>;}
  if(lres){const can=meta.can(lres,'create');const lock=locked?.[f.key];return <div key={f.key}>{label(f,id)}<div className='flex gap-2'><Combo id={id} disabled={disabled||!!lock} required={f.required} options={lock?[]:lookups?.[f.key]||[]} value={lock?'':v??''} onChange={x=>onChange(f.key,x)} placeholder={lock||'Search or type…'}/>{can&&!lock&&!NO_PLUS.includes(f.key)&&plusBtn(f,'rec')}</div>{hints?.[f.key]&&<p className='text-[11.5px] text-muted mt-1'>{hints[f.key]}</p>}</div>;}
  if(f.type==='number'&&QUICK_NUM[f.key]){const nums=QUICK_NUM[f.key];const cur=v===undefined||v===null||v===''?'':String(v);
   return <div key={f.key}>{label(f,id)}<div className='flex gap-2'><select {...common} value={cur} onChange={e=>onChange(f.key,e.target.value===''?'':Number(e.target.value))}><option value=''>Select…</option>{cur&&!nums.includes(Number(cur))&&<option value={cur}>{cur} min</option>}{nums.map(n=><option key={n} value={String(n)}>{n} min</option>)}</select></div></div>;}
  const wide=f.type==='textarea'||f.type==='list';
  const opts=f.type==='select'?(resourceKey?meta.optionsFor(resourceKey,f.key,f.options):f.options||[]):[];
  const editable=f.type==='select'&&!!resourceKey&&meta.editableOptions.includes(`${resourceKey}.${f.key}`)&&meta.can(resourceKey,'create');
  return <div key={f.key} className={wide?'md:col-span-2':''}>
   {f.type==='boolean'?<label className='flex items-center gap-2 text-sm mt-6'><input type='checkbox' disabled={disabled} checked={!!v} onChange={e=>onChange(f.key,e.target.checked)}/> {f.label||titleCase(f.key)}</label>:<>
   {label(f,id)}
   {f.type==='select'?<div className='flex gap-2'><select {...common} value={v??''} onChange={e=>onChange(f.key,e.target.value)}><option value=''>{f.required?'Select…':'—'}</option>{v&&!opts.includes(v)&&<option value={v}>{String(v).replace(/_/g,' ')}</option>}{opts.map(o=><option key={o} value={o}>{o.replace(/_/g,' ')}</option>)}</select>{editable&&plusBtn(f,'opt')}</div>
   :f.type==='textarea'?<textarea {...common} rows={3} value={v??''} onChange={e=>onChange(f.key,e.target.value)}/>
   :f.type==='list'?<input {...common} placeholder='Comma separated' value={Array.isArray(v)?v.join(', '):v??''} onChange={e=>onChange(f.key,e.target.value)}/>
   :f.type==='datetime'&&f.key==='dateTime'&&schedule?.doctor?<DoctorDateTime id={id} doctor={schedule.doctor} duration={schedule.duration} exclude={schedule.exclude} value={v??''} disabled={disabled} required={f.required} onChange={x=>onChange(f.key,x)}/>
   :f.type==='file'?<div><input id={id} disabled={disabled} type='file' className='field' onChange={async e=>{const file=e.target.files?.[0];if(file)onChange(f.key,await readFile(file));}}/>{v?.name&&<p className='text-[11px] text-muted mt-1'>{v.name} {v.dataUrl?'(stored)':'(metadata only — over 1 MB)'}</p>}</div>
   :<input {...common} type={f.type==='number'||f.type==='currency'?'number':f.type==='date'?'date':f.type==='datetime'?'datetime-local':f.type==='time'?'time':f.type==='email'?'email':f.type==='secret'?'password':f.type==='phone'?'tel':'text'} step={f.type==='currency'?'0.01':f.type==='number'?'any':undefined} autoComplete='off' value={v??''} onChange={e=>onChange(f.key,e.target.value)}/>}
   </>}
  </div>;})}</div>
  {typeof document!=='undefined'&&mgr?.kind==='opt'&&resourceKey&&createPortal(<OptionsManager resource={resourceKey} field={mgr.f.key} label={mgr.f.label||titleCase(mgr.f.key)} onClose={()=>setMgr(null)} onAdded={val=>onChange(mgr.f.key,val)} onRenamed={(from,to)=>{if(values[mgr.f.key]===from)onChange(mgr.f.key,to);}}/>,document.body)}
  {typeof document!=='undefined'&&mgr?.kind==='rec'&&lookupRes?.[mgr.f.key]&&createPortal(<LookupManager resource={lookupRes[mgr.f.key]} presetKey={mgr.f.key} onClose={()=>setMgr(null)} onAdded={name=>onChange(mgr.f.key,mgr.f.type==='list'?[...(Array.isArray(values[mgr.f.key])?values[mgr.f.key]:values[mgr.f.key]?String(values[mgr.f.key]).split(/[,;]/).map((x:string)=>x.trim()):[]),name]:name)} onRenamed={(from,to)=>{if(Array.isArray(values[mgr.f.key]))onChange(mgr.f.key,values[mgr.f.key].map((x:string)=>x===from?to:x));else if(values[mgr.f.key]===from)onChange(mgr.f.key,to);}} onChanged={()=>onLookupChanged?.()}/>,document.body)}
 </>;
}
