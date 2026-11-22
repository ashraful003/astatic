'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {Plus,Trash2,Printer,Copy,CheckCircle2} from 'lucide-react';
import {useMeta} from '@/lib/meta';
import {api} from '@/lib/api';
import {printRx,RxData} from '@/lib/rxPrint';
import {useRxPaper} from './RxPreview';
import {useToast} from './ui';

type Med={medicine:string;dose:string;frequency:string;duration:string;instructions:string};
const emptyMed=():Med=>({medicine:'',dose:'',frequency:'',duration:'',instructions:''});
const lab='block text-[11px] tracking-[.12em] uppercase font-semibold text-gold mb-1';
const shown=(v:any)=>{const s=String(v??'').trim();return s&&s!=='Not recorded'?s:'';};
export type RxVisit={id:string;status:string;symptoms?:string;diagnosis?:string;visitDate?:string};

export default function RxForm({patientId,patientName,doctor,who,org,encounter,onSaved,doneActions,bare}:{patientId:string;patientName:string;doctor:string;who:string;org:Record<string,string>;
 encounter?:RxVisit|null;onSaved?:()=>void;doneActions?:(reset:()=>void)=>React.ReactNode;bare?:boolean}){
 const L_=useMeta().lists;const FREQ:string[]=L_.rxFrequency||[];const DUR:string[]=L_.rxDuration||[];const HOW:string[]=L_.rxHow||[];
 const toast=useToast();const [paper]=useRxPaper();
 const [lk,setLk]=useState<{medicines:string[];services:string[]}>({medicines:[],services:[]});
 const [d,setD]=useState<any>(null);
 const locked=!!encounter&&encounter.status!=='draft';
 const [symptoms,setSymptoms]=useState(shown(encounter?.symptoms));const [diagnosis,setDiagnosis]=useState(shown(encounter?.diagnosis));const [advice,setAdvice]=useState('');
 const [procedure,setProcedure]=useState('');const [sessions,setSessions]=useState('1');const [follow,setFollow]=useState('');
 const [meds,setMeds]=useState<Med[]>([emptyMed()]);const [busy,setBusy]=useState(false);const [done,setDone]=useState<RxData|null>(null);const [err,setErr]=useState('');
 const idTag=patientId.slice(0,6);
 useEffect(()=>{api<any>(`/doctor/lookups${who}`).then(setLk).catch(()=>{});},[who]);
 const reload=useCallback(()=>api<any>(`/doctor/patients/${patientId}${who}`).then(setD).catch(()=>{}),[patientId,who]);
 useEffect(()=>{reload();},[reload]);
 const rxByEnc=useMemo(()=>{const m:Record<string,any[]>={};for(const r of d?.prescriptions||[])if(r.encounter)(m[r.encounter]=m[r.encounter]||[]).push(r);return m;},[d]);
 const last=(d?.encounters||[]).find((e:any)=>(rxByEnc[e.id]||[]).length);
 const setMed=(i:number,k:keyof Med,v:string)=>setMeds(m=>m.map((x,j)=>j===i?{...x,[k]:v}:x));
 const repeat=()=>{if(!last)return;setMeds((rxByEnc[last.id]||[]).map((r:any)=>({medicine:r.medicine||'',dose:r.dose||'',frequency:r.frequency||'',duration:r.duration||'',instructions:r.instructions||''})));if(!diagnosis&&!locked)setDiagnosis(shown(last.diagnosis));};
 const filled=meds.filter(m=>m.medicine.trim());
 const canSave=!!(diagnosis.trim()||symptoms.trim()||filled.length||procedure.trim()||(encounter&&advice.trim()));
 const blocked=()=>toast.push('err','Pop-up blocked. Allow pop-ups for this site, then press Print again.');
 const save=async(print:boolean)=>{
  setBusy(true);setErr('');
  try{const r:any=await api(`/doctor/visit${who}`,{method:'POST',body:JSON.stringify({patientId,doctor,encounterId:encounter?.id,symptoms:locked?'':symptoms,diagnosis:locked?'':diagnosis,advice,procedure,sessions:Number(sessions)||1,followUpDate:follow,medicines:filled})});
   const rx:RxData={doctor:r.doctor,doctorInfo:r.doctorInfo,doctorProfile:r.doctorProfile,visitDate:r.visitDate,patient:r.patient,symptoms:r.symptoms,diagnosis:r.diagnosis,advice:r.advice,followUpDate:r.followUpDate,treatment:r.treatment,medicines:r.medicines,rxNo:String(r.encounterId||'').slice(0,8).toUpperCase()};
   setDone(rx);toast.push('ok',encounter?'Prescription added to the visit':'Visit saved');onSaved?.();reload();
   if(print&&!printRx(rx,org,paper))blocked();
  }catch(e:any){setErr(e.message)}finally{setBusy(false)}
 };
 const reset=()=>{setDone(null);setSymptoms(shown(encounter?.symptoms));setDiagnosis(shown(encounter?.diagnosis));setAdvice('');setProcedure('');setSessions('1');setFollow('');setMeds([emptyMed()]);};
 const box=bare?'space-y-6':'panel space-y-6';

 if(done)return <div className={`${bare?'':'panel '}text-center py-10`}><CheckCircle2 className='mx-auto text-green-600 mb-2' size={38}/><p className='font-semibold text-lg'>{encounter?'Prescription added':'Visit saved'}</p><p className='text-sm text-muted mt-1'>{done.medicines.length} medicine{done.medicines.length===1?'':'s'}{done.treatment?` · treatment: ${done.treatment.procedure}`:''} added to {patientName}'s record.</p>
  <div className='flex flex-wrap justify-center gap-2 mt-5'><button className='btn-primary' onClick={()=>{if(!printRx(done,org,paper))blocked();}}><Printer size={15}/> Print Rx</button>{doneActions?doneActions(reset):<button className='btn-outline' onClick={reset}>New prescription</button>}</div></div>;

 return <div className={box}>
  {encounter&&<p className='text-[13px] rounded-xl bg-cream/70 border border-gold/20 px-3.5 py-2.5'>Adding to the visit of <b>{patientName}</b>{encounter.visitDate?` on ${String(encounter.visitDate).replace('T',' ').slice(0,16)}`:''}{locked?' — this visit is signed, so its complaint and diagnosis stay as written.':'.'}</p>}
  <div className='grid md:grid-cols-2 gap-4'>
   <div><label className={lab} htmlFor={`sym-${idTag}`}>Complaint</label>{locked?<p className='field min-h-[76px] bg-slate-50 text-slate-700 whitespace-pre-wrap'>{symptoms||'—'}</p>:<textarea id={`sym-${idTag}`} className='field min-h-[76px]' placeholder='What the patient says' value={symptoms} onChange={e=>setSymptoms(e.target.value)}/>}</div>
   <div><label className={lab} htmlFor={`dg-${idTag}`}>Diagnosis</label>{locked?<p className='field min-h-[76px] bg-slate-50 text-slate-700 whitespace-pre-wrap'>{diagnosis||'—'}</p>:<textarea id={`dg-${idTag}`} className='field min-h-[76px]' placeholder='Your finding' value={diagnosis} onChange={e=>setDiagnosis(e.target.value)}/>}</div></div>

  <div>
   <div className='flex items-center justify-between mb-2'><p className={lab+' !mb-0'}>Medicines</p>{last&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={repeat}><Copy size={13}/> Repeat last prescription</button>}</div>
   <div className='space-y-3'>{meds.map((m,i)=><div key={i} className='rounded-xl border border-slate-200 p-3 grid md:grid-cols-[1.4fr_.7fr_1fr_.8fr_auto] gap-2 items-end'>
    <div><label className='text-[11px] text-muted'>Medicine</label><input className='field' list={`rx-meds-${idTag}`} placeholder='Type or pick' value={m.medicine} onChange={e=>setMed(i,'medicine',e.target.value)}/></div>
    <div><label className='text-[11px] text-muted'>Dose</label><input className='field' placeholder='500 mg' value={m.dose} onChange={e=>setMed(i,'dose',e.target.value)}/></div>
    <div><label className='text-[11px] text-muted'>How often</label><input className='field' list={`rx-freq-${idTag}`} placeholder='Twice daily' value={m.frequency} onChange={e=>setMed(i,'frequency',e.target.value)}/></div>
    <div><label className='text-[11px] text-muted'>For</label><input className='field' list={`rx-dur-${idTag}`} placeholder='7 days' value={m.duration} onChange={e=>setMed(i,'duration',e.target.value)}/></div>
    <button className='icon-btn !text-red-500' aria-label='Remove medicine' onClick={()=>setMeds(x=>x.length>1?x.filter((_,j)=>j!==i):[emptyMed()])}><Trash2 size={16}/></button>
    <div className='md:col-span-5'><input className='field' list={`rx-how-${idTag}`} placeholder='Instruction (optional): after meal…' value={m.instructions} onChange={e=>setMed(i,'instructions',e.target.value)}/></div>
    {m.medicine.trim()&&<div className='md:col-span-5 flex flex-wrap gap-1.5' aria-label='Quick pick'>{([...FREQ.slice(0,4).map(v=>['frequency',v]),...DUR.slice(0,5).map(v=>['duration',v]),...HOW.slice(0,4).map(v=>['instructions',v])] as [keyof Med,string][]).map(([k,v])=><button type='button' key={k+v} onClick={()=>setMed(i,k,m[k]===v?'':v)} className={`text-[12px] rounded-full border px-2.5 py-1 transition ${m[k]===v?'border-teal bg-teal text-white':'border-slate-200 text-slate-600 hover:border-gold'}`}>{v}</button>)}</div>}</div>)}</div>
   <button className='btn-outline mt-3' onClick={()=>setMeds(m=>[...m,emptyMed()])}><Plus size={14}/> Add medicine</button>
   <datalist id={`rx-meds-${idTag}`}>{lk.medicines.map(x=><option key={x} value={x}/>)}</datalist><datalist id={`rx-freq-${idTag}`}>{FREQ.map(x=><option key={x} value={x}/>)}</datalist><datalist id={`rx-dur-${idTag}`}>{DUR.map(x=><option key={x} value={x}/>)}</datalist><datalist id={`rx-how-${idTag}`}>{HOW.map(x=><option key={x} value={x}/>)}</datalist><datalist id={`rx-svc-${idTag}`}>{lk.services.map(x=><option key={x} value={x}/>)}</datalist></div>

  <div className='grid md:grid-cols-[1.5fr_.5fr_.8fr] gap-4'>
   <div><label className={lab} htmlFor={`pr-${idTag}`}>Treatment (optional)</label><input id={`pr-${idTag}`} className='field' list={`rx-svc-${idTag}`} placeholder='Procedure or service' value={procedure} onChange={e=>setProcedure(e.target.value)}/></div>
   <div><label className={lab} htmlFor={`se-${idTag}`}>Sessions</label><input id={`se-${idTag}`} className='field' type='number' min={1} value={sessions} onChange={e=>setSessions(e.target.value)}/></div>
   <div><label className={lab} htmlFor={`fu-${idTag}`}>Follow-up date</label><input id={`fu-${idTag}`} className='field' type='date' value={follow} onChange={e=>setFollow(e.target.value)}/></div></div>
  <div><label className={lab} htmlFor={`ad-${idTag}`}>Advice for the patient</label><textarea id={`ad-${idTag}`} className='field min-h-[64px]' placeholder='Diet, care, warning signs…' value={advice} onChange={e=>setAdvice(e.target.value)}/></div>

  {err&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-3'>{err}</p>}
  <div className='flex flex-wrap items-center justify-end gap-2 sticky bottom-0 bg-white/95 backdrop-blur py-3 -mx-1 px-1 border-t border-slate-100'>
   <button className='btn-outline' disabled={busy||!canSave} onClick={()=>save(false)}>Save only</button>
   <button className='btn-primary' disabled={busy||!canSave} onClick={()=>save(true)}><Printer size={15}/> {busy?'Saving…':'Save & print Rx'}</button></div>
 </div>;
}
