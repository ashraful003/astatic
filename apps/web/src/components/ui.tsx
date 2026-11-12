'use client';
import React,{createContext,useCallback,useContext,useState} from 'react';
import {X,CheckCircle2,AlertTriangle,Info} from 'lucide-react';
import type {Field} from '@/lib/meta';
import {titleCase} from '@/lib/format';

// ───────── toasts
type T={id:number;kind:'ok'|'err'|'info';msg:string;action?:{label:string;onClick:()=>void}};
const TC=createContext<{push:(kind:T['kind'],msg:string,action?:T['action'])=>void}>({push:()=>{}});
export const useToast=()=>useContext(TC);
export function ToastProvider({children}:{children:React.ReactNode}){
 const [list,setList]=useState<T[]>([]);
 const push=useCallback((kind:T['kind'],msg:string,action?:T['action'])=>{const id=Date.now()+Math.random();setList(l=>[...l.slice(-3),{id,kind,msg,action}]);setTimeout(()=>setList(l=>l.filter(x=>x.id!==id)),kind==='err'?9000:action?10000:5500);},[]);
 return <TC.Provider value={{push}}>{children}<div className='fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-[420px]'>{list.map(t=><div key={t.id} role='status' className={`rounded-xl px-4 py-3 text-sm shadow-lg border flex gap-2 items-start bg-white ${t.kind==='ok'?'border-green-200 text-green-800':t.kind==='err'?'border-red-200 text-red-700':'border-amber-200 text-amber-800'}`}>{t.kind==='ok'?<CheckCircle2 size={16} className='mt-0.5 shrink-0'/>:t.kind==='err'?<AlertTriangle size={16} className='mt-0.5 shrink-0'/>:<Info size={16} className='mt-0.5 shrink-0'/>}<span className='flex-1'>{t.msg}</span>{t.action&&<button className='font-semibold underline whitespace-nowrap' onClick={()=>{t.action!.onClick();setList(l=>l.filter(x=>x.id!==t.id))}}>{t.action.label}</button>}<button aria-label='Dismiss' onClick={()=>setList(l=>l.filter(x=>x.id!==t.id))}><X size={14}/></button></div>)}</div></TC.Provider>;
}

// ───────── modal / drawer
export function Modal({title,eyebrow,onClose,children,wide,drawer}:{title:string;eyebrow?:string;onClose:()=>void;children:React.ReactNode;wide?:boolean;drawer?:boolean}){
 return <div className={`fixed inset-0 bg-slate-900/40 ${drawer?'z-40 flex justify-end':'z-50 grid place-items-center p-4'}`} onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <div role='dialog' aria-modal='true' aria-label={title} className={`bg-white shadow-2xl overflow-y-auto ${drawer?'h-full w-full max-w-[640px]':`rounded-2xl w-full ${wide?'max-w-4xl':'max-w-2xl'} max-h-[90vh]`}`}>
   <div className='p-5 border-b border-slate-100 flex justify-between items-center sticky top-0 bg-white z-10'><div>{eyebrow&&<p className='text-xs text-gold uppercase tracking-widest'>{eyebrow}</p>}<h3 className='font-semibold text-lg'>{title}</h3></div><button className='icon-btn' aria-label='Close' onClick={onClose}><X size={18}/></button></div>
   {children}
  </div></div>;
}

// ───────── form fields (create/edit forms and action input dialogs)
const readFile=(file:File):Promise<any>=>new Promise(res=>{
 if(file.size>1024*1024){res({name:file.name,type:file.type,size:file.size});return;}
 const r=new FileReader();r.onload=()=>res({name:file.name,type:file.type,size:file.size,dataUrl:r.result});r.readAsDataURL(file);
});
export function FormFields({fields,values,onChange,disabled,lookups}:{fields:Field[];values:Record<string,any>;onChange:(k:string,v:any)=>void;disabled?:boolean;lookups?:Record<string,string[]>}){
 return <div className='grid md:grid-cols-2 gap-4'>{fields.map(f=>{
  if(f.type==='text'&&lookups?.[f.key]?.length){const id=`f_${f.key}`;return <div key={f.key}><label htmlFor={id} className='label'>{f.label||titleCase(f.key)}{f.required&&<span className='text-red-500'> *</span>}</label><input id={id} list={`dl_${f.key}`} disabled={disabled} required={f.required} autoComplete='off' className='field' placeholder='Type to search…' value={values[f.key]??''} onChange={e=>onChange(f.key,e.target.value)}/><datalist id={`dl_${f.key}`}>{lookups[f.key].map(o=><option key={o} value={o}/>)}</datalist></div>;}
  const v=values[f.key];const id=`f_${f.key}`;const common={id,disabled,required:f.required,className:'field'};
  const wide=f.type==='textarea'||f.type==='list';
  return <div key={f.key} className={wide?'md:col-span-2':''}>
   {f.type==='boolean'?<label className='flex items-center gap-2 text-sm mt-6'><input type='checkbox' disabled={disabled} checked={!!v} onChange={e=>onChange(f.key,e.target.checked)}/> {f.label||titleCase(f.key)}</label>:<>
   <label htmlFor={id} className='label'>{f.label||titleCase(f.key)}{f.required&&<span className='text-red-500'> *</span>}</label>
   {f.type==='select'?<select {...common} value={v??''} onChange={e=>onChange(f.key,e.target.value)}><option value=''>{f.required?'Select…':'—'}</option>{f.options?.map(o=><option key={o} value={o}>{o.replace(/_/g,' ')}</option>)}</select>
   :f.type==='textarea'?<textarea {...common} rows={3} value={v??''} onChange={e=>onChange(f.key,e.target.value)}/>
   :f.type==='list'?<input {...common} placeholder='Comma separated' value={Array.isArray(v)?v.join(', '):v??''} onChange={e=>onChange(f.key,e.target.value)}/>
   :f.type==='file'?<div><input id={id} disabled={disabled} type='file' className='field' onChange={async e=>{const file=e.target.files?.[0];if(file)onChange(f.key,await readFile(file));}}/>{v?.name&&<p className='text-[11px] text-muted mt-1'>{v.name} {v.dataUrl?'(stored)':'(metadata only — over 1 MB)'}</p>}</div>
   :<input {...common} type={f.type==='number'||f.type==='currency'?'number':f.type==='date'?'date':f.type==='datetime'?'datetime-local':f.type==='time'?'time':f.type==='email'?'email':f.type==='secret'?'password':f.type==='phone'?'tel':'text'} step={f.type==='currency'?'0.01':f.type==='number'?'any':undefined} autoComplete='off' value={v??''} onChange={e=>onChange(f.key,e.target.value)}/>}
   </>}
  </div>;})}</div>;
}
export const initialValues=(fields:Field[],base:Record<string,any>={})=>{const o:Record<string,any>={...base};return o;};
export function missingRequired(fields:Field[],values:Record<string,any>){return fields.filter(f=>f.required&&(values[f.key]===undefined||values[f.key]===''||values[f.key]===null)).map(f=>f.label);}
