'use client';
// Shared building blocks for the Money, Activities, Marketing and Data Hub screens.
// Every list reads from the clinic database through /modules/:resource and every change writes back to it.
import React,{useEffect,useRef,useState} from 'react';
import {Search,X,Inbox,MoreHorizontal} from 'lucide-react';
import {api} from '@/lib/api';
import {useMeta,Row} from '@/lib/meta';
import {Modal,FormFields,missingRequired,useToast} from '../ui';

export const BLUE='#1976D2';

export type ListQ={q?:string;status?:string;statuses?:string[];where?:Record<string,any>;whereNot?:Record<string,any>;special?:string;sort?:string;dir?:'ASC'|'DESC';limit?:number;page?:number;dateField?:string;from?:string;to?:string};
export function listQuery(q:ListQ){
 const p=new URLSearchParams();
 if(q.q)p.set('q',q.q);if(q.status)p.set('status',q.status);if(q.statuses?.length)p.set('statuses',q.statuses.join(','));
 if(q.where)p.set('where',JSON.stringify(q.where));if(q.whereNot)p.set('whereNot',JSON.stringify(q.whereNot));if(q.special)p.set('special',q.special);
 if(q.sort)p.set('sort',q.sort);if(q.dir)p.set('dir',q.dir);if(q.dateField)p.set('dateField',q.dateField);if(q.from)p.set('from',q.from);if(q.to)p.set('to',q.to);
 p.set('limit',String(q.limit||500));p.set('page',String(q.page||1));
 return p.toString();
}
export function useRows(key:string,q:ListQ={}){
 const [rows,setRows]=useState<Row[]>([]);const [total,setTotal]=useState(0);const [loading,setLoading]=useState(true);const [err,setErr]=useState('');const [n,setN]=useState(0);
 const s=listQuery(q);
 useEffect(()=>{if(!key){setRows([]);setTotal(0);setLoading(false);return;}let live=true;setLoading(true);
  api<any>(`/modules/${key}?${s}`).then(d=>{if(live){setRows(d.data);setTotal(d.pagination.total);setErr('');}}).catch(e=>{if(live)setErr(e.message);}).finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;};},[key,s,n]);
 return {rows,total,loading,err,reload:()=>setN(x=>x+1)};
}
export const act=(key:string,id:string,action:string,input:Record<string,any>={})=>api(`/modules/${key}/${id}/actions/${action}`,{method:'POST',body:JSON.stringify(input)});

export const initials=(s:string)=>String(s||'?').replace(/^(dr|mr|mrs|ms)\.?\s+/i,'').split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'?';
const HUES=['#E8F1FC','#FDEBEF','#E7F6EE','#FFF4DC','#EFEAFB','#E5F5F8'];const INK=['#1565C0','#B3263F','#1E7B4D','#8A5A00','#5B3FB0','#0E6E80'];
export function Avatar({name,size=32}:{name:string;size?:number}){
 const h=[...String(name||'?')].reduce((a,c)=>a+c.charCodeAt(0),0)%HUES.length;
 return <span aria-hidden className='inline-grid place-items-center rounded-full font-semibold shrink-0' style={{width:size,height:size,background:HUES[h],color:INK[h],fontSize:Math.max(10,Math.round(size*.36))}}>{initials(name)}</span>;
}

export function PageHead({title,sub,children,crumbs}:{title:string;sub?:string;children?:React.ReactNode;crumbs?:string}){
 return <div className='flex flex-wrap items-start justify-between gap-4 mb-5'><div className='min-w-0'>{crumbs&&<p className='text-[11px] uppercase tracking-[.14em] text-slate-400 mb-1'>{crumbs}</p>}<h2 className='text-[26px] leading-tight font-semibold text-slate-900'>{title}</h2>{sub&&<p className='text-[13.5px] text-slate-500 mt-1 max-w-2xl'>{sub}</p>}</div>{children&&<div className='flex flex-wrap items-center gap-2'>{children}</div>}</div>;
}
export function Tabs({items,value,onChange,pill}:{items:{key:string;label:string;count?:number|string}[];value:string;onChange:(k:string)=>void;pill?:boolean}){
 return <div role='tablist' className={pill?'inline-flex flex-wrap gap-1 rounded-full bg-slate-100 p-1':'flex flex-wrap gap-x-6 gap-y-1 border-b border-slate-200'}>
  {items.map(t=>{const on=t.key===value;return <button key={t.key} role='tab' aria-selected={on} onClick={()=>onChange(t.key)}
   className={pill?`rounded-full px-3.5 py-1.5 text-[13px] transition ${on?'bg-white text-[#1976D2] font-semibold shadow-sm':'text-slate-600 hover:text-slate-900'}`:`-mb-px border-b-2 px-0.5 pb-2.5 pt-1 text-[14px] transition ${on?'border-[#1976D2] text-[#1976D2] font-semibold':'border-transparent text-slate-600 hover:text-slate-900'}`}>
   {t.label}{t.count!==undefined&&<span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] ${on?'bg-[#E8F1FC] text-[#1976D2]':'bg-slate-100 text-slate-500'}`}>{t.count}</span>}</button>;})}</div>;
}
export function Chips({items,value,onChange}:{items:{key:string;label:string;count?:number}[];value:string;onChange:(k:string)=>void}){
 return <div className='flex flex-wrap gap-2'>{items.map(c=>{const on=c.key===value;return <button key={c.key} aria-pressed={on} onClick={()=>onChange(c.key)} className={`rounded-full border px-3.5 py-1.5 text-[13px] transition ${on?'border-[#1976D2] bg-[#E8F1FC] text-[#1976D2] font-semibold':'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>{c.label}{c.count!==undefined&&<span className='ml-1.5 text-[11px] text-slate-400'>{c.count}</span>}</button>;})}</div>;
}
export function Btn({kind='outline',children,...p}:React.ButtonHTMLAttributes<HTMLButtonElement>&{kind?:'primary'|'outline'|'ghost'|'danger'}){
 const c=kind==='primary'?'bg-[#1976D2] text-white hover:bg-[#1565C0]':kind==='danger'?'bg-red-600 text-white hover:bg-red-700':kind==='ghost'?'text-slate-600 hover:bg-slate-100':'border border-slate-200 bg-white text-slate-700 hover:border-slate-300';
 return <button {...p} className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-[13.5px] font-medium transition disabled:opacity-50 disabled:cursor-not-allowed ${c} ${p.className||''}`}>{children}</button>;
}
export function Card({children,className=''}:{children:React.ReactNode;className?:string}){return <section className={`rounded-2xl border border-slate-200 bg-white ${className}`}>{children}</section>;}
export function Stat({label,value,hint,tone}:{label:string;value:React.ReactNode;hint?:string;tone?:'good'|'bad'}){
 return <div className='rounded-xl border border-slate-200 bg-white px-4 py-3.5'><p className='text-[12px] text-slate-500'>{label}</p><p className={`mt-1 text-[22px] font-semibold ${tone==='bad'?'text-red-600':tone==='good'?'text-emerald-600':'text-slate-900'}`}>{value}</p>{hint&&<p className='mt-0.5 text-[11.5px] text-slate-400'>{hint}</p>}</div>;
}
export function Empty({title,sub,children}:{title:string;sub?:string;children?:React.ReactNode}){
 return <div className='grid place-items-center px-6 py-14 text-center'><span className='mb-3 grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400'><Inbox size={22}/></span><p className='text-[15px] font-semibold text-slate-800'>{title}</p>{sub&&<p className='mt-1 max-w-sm text-[13px] text-slate-500'>{sub}</p>}{children&&<div className='mt-4'>{children}</div>}</div>;
}
export function Loading({rows=5}:{rows?:number}){return <div className='space-y-3 p-5' aria-busy='true'>{Array.from({length:rows},(_,i)=><div key={i} className='h-9 animate-pulse rounded-lg bg-slate-100'/>)}</div>;}
export function SearchBox({value,onChange,placeholder='Search…',className=''}:{value:string;onChange:(v:string)=>void;placeholder?:string;className?:string}){
 const [v,setV]=useState(value);useEffect(()=>setV(value),[value]);const t=useRef<any>(null);
 return <div className={`relative ${className}`}><Search size={15} className='absolute left-3 top-1/2 -translate-y-1/2 text-slate-400'/><input aria-label={placeholder} className='w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-8 text-[13.5px] outline-none focus:border-[#1976D2] focus:ring-2 focus:ring-[#1976D2]/15' placeholder={placeholder} value={v} onChange={e=>{setV(e.target.value);clearTimeout(t.current);t.current=setTimeout(()=>onChange(e.target.value),250);}}/>
  {v&&<button aria-label='Clear search' className='absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700' onClick={()=>{setV('');onChange('');}}><X size={13}/></button>}</div>;
}
export function Pick({label,value,onChange,options}:{label:string;value:string;onChange:(v:string)=>void;options:{key:string;label:string}[]}){
 return <label className='inline-flex items-center gap-2 text-[12.5px] text-slate-500'><span className='sr-only sm:not-sr-only'>{label}</span><select data-native aria-label={label} value={value} onChange={e=>onChange(e.target.value)} className='rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 outline-none focus:border-[#1976D2]'>{options.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select></label>;
}
export function Badge({children,tone='neutral'}:{children:React.ReactNode;tone?:'good'|'warn'|'bad'|'info'|'neutral'}){
 const c={good:'bg-emerald-50 text-emerald-700',warn:'bg-amber-50 text-amber-700',bad:'bg-red-50 text-red-600',info:'bg-[#E8F1FC] text-[#1565C0]',neutral:'bg-slate-100 text-slate-600'}[tone];
 return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-medium capitalize ${c}`}>{children}</span>;
}
export function RowMenu({items}:{items:{label:string;onClick:()=>void;danger?:boolean}[]}){
 const [open,setOpen]=useState(false);const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;const f=(e:MouseEvent)=>{if(ref.current&&!ref.current.contains(e.target as Node))setOpen(false);};document.addEventListener('mousedown',f);return()=>document.removeEventListener('mousedown',f);},[open]);
 if(!items.length)return null;
 return <div ref={ref} className='relative inline-block'><button aria-label='More actions' aria-haspopup='menu' aria-expanded={open} onClick={e=>{e.stopPropagation();setOpen(o=>!o);}} className='grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100'><MoreHorizontal size={17}/></button>
  {open&&<div role='menu' className='absolute right-0 z-30 mt-1 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl'>{items.map(i=><button key={i.label} role='menuitem' onClick={e=>{e.stopPropagation();setOpen(false);i.onClick();}} className={`block w-full px-4 py-2 text-left text-[13px] hover:bg-slate-50 ${i.danger?'text-red-600':'text-slate-700'}`}>{i.label}</button>)}</div>}</div>;
}

export function RecordModal({resource,row,preset,title,onClose,onSaved}:{resource:string;row?:Row|null;preset?:Record<string,any>;title?:string;onClose:()=>void;onSaved:(r:any)=>void}){
 const meta=useMeta();const toast=useToast();const def=meta.resources[resource];
 const [values,setValues]=useState<Record<string,any>>({...(row?.payload||{}),...(row?undefined:preset)});const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 if(!def)return null;
 const fields=def.fields.filter(f=>!f.readOnly&&!f.hidden&&(!def.formFields||def.formFields.includes(f.key)));
 const save=async(e:React.FormEvent)=>{e.preventDefault();const miss=missingRequired(fields,values);if(miss.length){setErr(`Please fill in: ${miss.join(', ')}`);return;}
  setErr('');setBusy(true);
  try{const out=row?await api(`/modules/${resource}/${row.id}`,{method:'PATCH',body:JSON.stringify(values)}):await api(`/modules/${resource}`,{method:'POST',body:JSON.stringify(values)});
   toast.push('ok',row?`${def.singular} saved`:`${def.singular} created`);onSaved(out);}
  catch(x:any){setErr(x.message);}finally{setBusy(false);}};
 return <Modal title={title||(row?`Edit ${def.singular.toLowerCase()}`:`New ${def.singular.toLowerCase()}`)} onClose={onClose}>
  <form onSubmit={save} className='space-y-4 p-6'>
   <FormFields fields={fields} values={values} onChange={(k,v)=>setValues(s=>({...s,[k]:v}))} resourceKey={resource}/>
   {err&&<p role='alert' className='rounded-lg bg-red-50 p-2.5 text-[13px] text-red-600'>{err}</p>}
   <div className='flex justify-end gap-2 pt-1'><Btn type='button' onClick={onClose}>Cancel</Btn><Btn kind='primary' disabled={busy}>{busy?'Saving…':'Save'}</Btn></div>
  </form></Modal>;
}

export function InputModal({title,intro,fields,confirm='Save',onClose,onSubmit}:{title:string;intro?:string;fields:{key:string;label:string;type?:'text'|'textarea'|'datetime-local'|'date'|'number';required?:boolean;value?:string;list?:string}[];confirm?:string;onClose:()=>void;onSubmit:(v:Record<string,string>)=>Promise<void>}){
 const [v,setV]=useState<Record<string,string>>(Object.fromEntries(fields.map(f=>[f.key,f.value||''])));const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 const go=async(e:React.FormEvent)=>{e.preventDefault();const miss=fields.filter(f=>f.required&&!String(v[f.key]||'').trim());if(miss.length){setErr(`Please fill in: ${miss.map(m=>m.label).join(', ')}`);return;}
  setErr('');setBusy(true);try{await onSubmit(v);}catch(x:any){setErr(x.message);setBusy(false);}};
 return <Modal title={title} onClose={onClose}><form onSubmit={go} className='space-y-4 p-6'>{intro&&<p className='text-[13.5px] text-slate-600'>{intro}</p>}
  {fields.map(f=><div key={f.key}><label className='label' htmlFor={`im-${f.key}`}>{f.label}{f.required&&' *'}</label>{f.type==='textarea'?<textarea id={`im-${f.key}`} rows={4} className='field' value={v[f.key]} onChange={e=>setV(s=>({...s,[f.key]:e.target.value}))}/>:<input id={`im-${f.key}`} type={f.type||'text'} list={f.list} className='field' value={v[f.key]} onChange={e=>setV(s=>({...s,[f.key]:e.target.value}))}/>}</div>)}
  {err&&<p role='alert' className='rounded-lg bg-red-50 p-2.5 text-[13px] text-red-600'>{err}</p>}
  <div className='flex justify-end gap-2'><Btn type='button' onClick={onClose}>Cancel</Btn><Btn kind='primary' disabled={busy}>{busy?'Please wait…':confirm}</Btn></div></form></Modal>;
}
export function ConfirmModal({title,message,confirm='Confirm',danger,onClose,onYes}:{title:string;message:string;confirm?:string;danger?:boolean;onClose:()=>void;onYes:()=>Promise<void>}){
 const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 return <Modal title={title} onClose={onClose}><div className='space-y-4 p-6'><p className='text-[14px] text-slate-600'>{message}</p>{err&&<p role='alert' className='rounded-lg bg-red-50 p-2.5 text-[13px] text-red-600'>{err}</p>}
  <div className='flex justify-end gap-2'><Btn onClick={onClose}>Keep</Btn><Btn kind={danger?'danger':'primary'} disabled={busy} onClick={async()=>{setBusy(true);setErr('');try{await onYes();}catch(x:any){setErr(x.message);setBusy(false);}}}>{busy?'Please wait…':confirm}</Btn></div></div></Modal>;
}

export const todayStr=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
export const addDays=(s:string,n:number)=>{const d=new Date(`${s}T00:00:00`);d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
export const monthStart=(s:string)=>`${s.slice(0,7)}-01`;
export const PERIODS=[{key:'7',label:'Last 7 days'},{key:'30',label:'Last 30 days'},{key:'month',label:'This month'},{key:'90',label:'Last 90 days'},{key:'year',label:'This year'},{key:'all',label:'All time'}];
export function periodRange(p:string):{from?:string;to?:string}{
 const t=todayStr();if(p==='all')return {};if(p==='month')return {from:monthStart(t),to:t};if(p==='year')return {from:`${t.slice(0,4)}-01-01`,to:t};return {from:addDays(t,-Number(p)),to:t};
}
export const dateOnly=(v:any)=>String(v||'').slice(0,10);
export const inPeriod=(v:any,p:string)=>{const r=periodRange(p);const d=dateOnly(v);if(!d)return p==='all';return (!r.from||d>=r.from)&&(!r.to||d<=r.to);};
