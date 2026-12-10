'use client';
import {useEffect,useRef,useState} from 'react';
import {Search,QrCode,Check,Phone} from 'lucide-react';
import {api} from '@/lib/api';

export type PickedPatient={id:string;status:string;payload:Record<string,any>};

// Step before "New Appointment": find the patient by name, phone or serial (patient ID).
// An existing patient unlocks Next, which opens the appointment form filled from their record.
export default function PatientPickModal({initial='',onCancel,onCreateNew,onNext}:{initial?:string;onCancel:()=>void;onCreateNew:(typed:string)=>void;onNext:(p:PickedPatient)=>void}){
 const [term,setTerm]=useState(initial);const [hits,setHits]=useState<PickedPatient[]|null>(null);
 const [picked,setPicked]=useState<PickedPatient|null>(null);const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 const input=useRef<HTMLInputElement>(null);const seq=useRef(0);

 const isExact=(p:PickedPatient,t:string)=>{const code=String(p.payload.patientCode||'').toLowerCase();const lt=t.toLowerCase();const digits=t.replace(/\D/g,'');
  return code===lt||(/^\d{1,6}$/.test(t)&&Number(code.split('-').pop())===Number(t))||(digits.length>=10&&String(p.payload.phone||'').replace(/\D/g,'').endsWith(digits));};

 const search=async(t:string)=>{
  const s=t.trim();const my=++seq.current;setErr('');
  if(!s){setHits(null);setPicked(null);return;}
  setBusy(true);
  try{const r=await api<{data:PickedPatient[]}>(`/modules/patients?q=${encodeURIComponent(s)}&limit=20&sort=created_at&dir=DESC`);
   if(my!==seq.current)return;
   const list=(r.data||[]).filter(p=>p.status!=='archived');
   const exact=list.filter(p=>isExact(p,s));
   const ordered=[...exact,...list.filter(p=>!exact.includes(p))];
   setHits(ordered);setPicked(exact.length===1?exact[0]:ordered.length===1?ordered[0]:null);
  }catch(e:any){if(my===seq.current){setErr(e.message);setHits(null);setPicked(null);}}
  finally{if(my===seq.current)setBusy(false);}
 };

 useEffect(()=>{input.current?.focus();},[]);
 useEffect(()=>{const t=setTimeout(()=>search(term),250);return()=>clearTimeout(t);},[term]);
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onCancel();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[onCancel]);

 const age=(dob:string)=>{const d=new Date(dob);if(isNaN(+d))return '';const n=new Date();let a=n.getFullYear()-d.getFullYear();if(n<new Date(n.getFullYear(),d.getMonth(),d.getDate()))a--;return a>=0?`${a} yrs`:'';};

 return <div className='fixed inset-0 z-50 bg-slate-900/40 grid place-items-start sm:place-items-center p-4 pt-24 sm:pt-4' onMouseDown={e=>{if(e.target===e.currentTarget)onCancel();}}>
  <div role='dialog' aria-modal='true' aria-label='Find patient for new appointment' className='w-full max-w-[880px] bg-white rounded-md shadow-2xl p-3 sm:p-4 space-y-3'>
   <form className='flex items-center gap-1 rounded-md bg-white shadow-[0_1px_4px_rgba(0,0,0,0.18)] pl-3 pr-1.5 py-1' onSubmit={e=>{e.preventDefault();search(term);}}>
    <input ref={input} value={term} onChange={e=>setTerm(e.target.value)} placeholder='Search by Name/Phone/Serial' aria-label='Search by name, phone or serial'
     className='flex-1 min-w-0 py-2.5 text-[15px] outline-none bg-transparent placeholder:text-slate-400'/>
    <button type='submit' title='Search' aria-label='Search' className='w-10 h-10 grid place-items-center rounded-full text-slate-600 hover:bg-slate-100'><Search size={20}/></button>
    <button type='button' title='Scan the patient card with a QR / barcode scanner' aria-label='Scan patient card'
     onClick={()=>{setTerm('');input.current?.focus();}} className='w-10 h-10 grid place-items-center rounded-full text-[#1976D2] hover:bg-blue-50'><QrCode size={20}/></button>
   </form>

   {term.trim()&&<div className='max-h-[calc(50vh/var(--z))] overflow-y-auto'>
    {err?<p className='text-[13px] text-red-600 px-1 py-2'>{err}</p>
    :hits===null||busy&&!hits.length?<p className='text-[13px] text-slate-500 px-1 py-2'>Searching…</p>
    :!hits.length?<p className='text-[13px] text-slate-500 px-1 py-2'>No patient found for “{term.trim()}”. Use <b>Create New</b> to book for a new patient.</p>
    :<ul className='divide-y divide-slate-100 rounded-md border border-slate-100'>{hits.map(p=>{const on=picked?.id===p.id;const a=age(String(p.payload.dateOfBirth||''));return <li key={p.id}>
      <button type='button' onClick={()=>setPicked(p)} onDoubleClick={()=>onNext(p)} className={`w-full text-left px-3 py-2.5 flex items-center gap-3 ${on?'bg-blue-50':'hover:bg-slate-50'}`}>
       <span className={`w-9 h-9 rounded-full grid place-items-center text-sm font-semibold shrink-0 ${on?'bg-[#1976D2] text-white':'bg-slate-100 text-slate-600'}`}>{on?<Check size={16}/>:String(p.payload.name||'?')[0]}</span>
       <span className='min-w-0 flex-1'>
        <span className='block font-medium truncate'>{p.payload.name}{p.status!=='active'&&<span className='ml-2 text-[11px] rounded-full bg-slate-100 text-slate-500 px-2 py-0.5 capitalize'>{p.status}</span>}</span>
        <span className='block text-[12.5px] text-slate-500 truncate'>{[p.payload.patientCode,p.payload.gender,a].filter(Boolean).join(' · ')}<span className='inline-flex items-center gap-1 ml-2'><Phone size={11}/>{p.payload.phone||'—'}</span></span>
       </span>
       {p.payload.assignedDoctor&&<span className='hidden sm:block text-[12px] text-slate-500 truncate max-w-[180px]'>{p.payload.assignedDoctor}</span>}
      </button></li>;})}</ul>}
   </div>}

   <div className='grid grid-cols-2 gap-2'>
    <button type='button' onClick={onCancel} className='rounded-sm bg-[#E0E0E0] hover:bg-[#d5d5d5] text-slate-800 py-2.5 text-[15px] shadow-sm'>Cancel</button>
    {/* an existing patient was found: book for them (Next) instead of creating a new one */}
    {!picked&&<button type='button' onClick={()=>onCreateNew(hits&&hits.length?'':term.trim())} className='rounded-sm bg-[#1976D2] hover:bg-[#1565C0] text-white py-2.5 text-[15px] shadow-sm'>Create New</button>}
    {picked&&<button type='button' onClick={()=>onNext(picked)} className='rounded-sm bg-[#1976D2] hover:bg-[#1565C0] text-white py-2.5 text-[15px] shadow-sm'>Next</button>}
   </div>
  </div>
 </div>;
}
