'use client';
// The clinic's paper "Client Treatment Consent Form", drawn on screen. Editable on the consent page,
// read-only on the client card (Consent forms section).
import React,{useEffect,useRef} from 'react';

type Any=Record<string,any>;
export const BLANK_CONSENT:Any={name:'',age:'',gender:'',date:'',phone:'',preferredContact:'',categories:[],area:'',doctor:'',allergies:'',medications:'',conditions:'',previous:'',pregnant:'',other:'',agreeHistory:false,agreeConsent:false,clientName:'',clientSignature:'',clientDate:'',contactId:'',doctorName:'',doctorSignature:'',doctorDate:''};
const POINTS=['Treatment results vary between individuals, and no specific result or outcome can be guaranteed.','Depending on the treatment, temporary effects such as redness, swelling, bruising, tenderness, and sensitivity, discomfort, irritation, or pigmentation changes may occur.','Injectable treatments may have additional risks specific to the product and injection site. These risks and appropriate precautions have been explained to me.','Wellness treatments may have treatment-specific medical considerations, contraindications, and potential side effects, which have been discussed with me where applicable.','I must follow all pre-treatment and post-treatment instructions provided by the clinic.','Additional sessions, maintenance treatments, or a combination of treatments may be recommended based on my individual condition and response.','I have had sufficient opportunity to ask questions, and my questions have been answered to my satisfaction.','I understand that complications or adverse reactions, although not always predictable, may occur and that I should contact the clinic or seek appropriate medical attention if I experience concerning symptoms.','I understand that treatment may be postponed, modified, or declined by the treating doctor if it is considered medically inappropriate or unsafe.'];

function Signature({value,onChange,readOnly,label}:{value:string;onChange?:(v:string)=>void;readOnly?:boolean;label:string}){
 const ref=useRef<HTMLCanvasElement>(null);const down=useRef(false);
 useEffect(()=>{const c=ref.current;if(!c)return;const g=c.getContext('2d')!;g.clearRect(0,0,c.width,c.height);if(value){const im=new Image();im.onload=()=>g.drawImage(im,0,0,c.width,c.height);im.src=value;}},[value]);
 if(readOnly)return value?<img src={value} alt={label} className='h-16 max-w-full'/>:<span className='block h-16'/>;
 // keep the stroke whenever drawing stops, even if the browser cancels the pointer mid-stroke
 const end=()=>{if(!down.current)return;down.current=false;onChange?.(ref.current!.toDataURL('image/png'));};
 const pos=(e:React.PointerEvent)=>{const c=ref.current!;const b=c.getBoundingClientRect();return [(e.clientX-b.left)*c.width/b.width,(e.clientY-b.top)*c.height/b.height];};
 return <div className='relative'><canvas ref={ref} width={520} height={120} aria-label={label} className='h-20 w-full touch-none cursor-crosshair rounded border border-dashed border-slate-300 bg-white'
  onPointerDown={e=>{down.current=true;(e.target as Element).setPointerCapture(e.pointerId);const g=ref.current!.getContext('2d')!;const [x,y]=pos(e);g.lineWidth=2.2;g.lineCap='round';g.strokeStyle='#111827';g.beginPath();g.moveTo(x,y);}}
  onPointerMove={e=>{if(!down.current)return;const g=ref.current!.getContext('2d')!;const [x,y]=pos(e);g.lineTo(x,y);g.stroke();}}
  onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}/>
  {value&&<button type='button' onClick={()=>onChange?.('')} className='absolute right-1.5 top-1.5 rounded bg-white/90 px-2 text-[12px] text-slate-500 hover:text-red-600'>Clear</button>}</div>;
}

export default function ConsentFormSheet({value:v,onChange,readOnly,doctors=[],categories=['Device-Based Treatment','Injectable Treatment','Wellness Treatment']}:{value:Any;onChange?:(v:Any)=>void;readOnly?:boolean;doctors?:string[];categories?:string[]}){
 const set=(k:string,x:any)=>onChange?.({...v,[k]:x});
 const line=(k:string,label:string,type='text',max=300)=><label className='block'><span className='text-[14px] text-slate-700'>{label}</span>{readOnly?<span className='mt-1 block min-h-[24px] border-b border-slate-400 pb-0.5 text-[15px] text-slate-900'>{String(v[k]||' ').replace('T',' ')}</span>:<input type={type} value={v[k]||''} maxLength={max} onChange={e=>set(k,e.target.value)} className='mt-1 block w-full border-0 border-b border-slate-400 bg-transparent px-0 pb-0.5 text-[15px] outline-none focus:border-[#1976D2]'/>}</label>;
 const area=(k:string,label:string)=><label className='block'><span className='text-[14px] text-slate-700'>{label}</span>{readOnly?<span className='mt-1 block min-h-[24px] whitespace-pre-wrap border-b border-slate-400 pb-0.5 text-[15px]'>{v[k]||' '}</span>:<textarea rows={1} value={v[k]||''} maxLength={500} onChange={e=>set(k,e.target.value)} className='mt-1 block w-full resize-y border-0 border-b border-slate-400 bg-transparent px-0 pb-0.5 text-[15px] outline-none focus:border-[#1976D2]'/>}</label>;
 const box=(on:boolean,label:string,onClick:()=>void)=><button type='button' disabled={readOnly} onClick={onClick} aria-pressed={on} className='inline-flex items-center gap-1.5 text-left text-[14.5px] text-slate-800 disabled:cursor-default'><span className={`grid h-[15px] w-[15px] shrink-0 place-items-center border border-slate-700 text-[11px] leading-none ${on?'bg-slate-800 text-white':'bg-white'}`}>{on?'✓':''}</span>{label}</button>;
 const H=({n,t}:{n:number;t:string})=><h2 className='mb-2 mt-6 text-[17px] font-semibold uppercase tracking-wide text-slate-900'>{n}. {t}</h2>;
 const cell='border border-slate-200 px-3 py-2.5 align-top';
 const docs=[...new Set([...doctors,v.doctor].filter(Boolean))];
 return <div className='mx-auto w-full max-w-[900px] bg-white px-6 py-8 font-[system-ui] text-slate-900 shadow-sm ring-1 ring-slate-200 sm:px-12 print:shadow-none print:ring-0'>
  <header className='text-center'><h1 className='text-[24px] font-bold tracking-wide sm:text-[30px]'>REVERE AESTHETIC &amp; WELLNESS CLINIC</h1><p className='mt-1 text-[16px] tracking-wide text-slate-700 sm:text-[18px]'>CLIENT TREATMENT CONSENT FORM</p></header>

  <H n={1} t='Client Information'/>
  <div className='overflow-x-auto'><table className='w-full min-w-[640px] border-collapse'><tbody>
   <tr><td className={cell}>{line('name','Name:','text',120)}</td><td className={cell}>{line('age','Age:','text',3)}</td><td className={cell}><span className='flex flex-wrap items-center gap-3 text-[14px] text-slate-700'>Gender: {box(v.gender==='Male','Male',()=>set('gender',v.gender==='Male'?'':'Male'))}{box(v.gender==='Female','Female',()=>set('gender',v.gender==='Female'?'':'Female'))}</span></td><td className={cell}>{line('date','Date & time:','datetime-local')}</td></tr>
   <tr><td className={cell} colSpan={2}>{line('phone','Phone:','tel',30)}</td><td className={cell} colSpan={2}>{line('preferredContact','Preferred Contact:','text',60)}</td></tr>
  </tbody></table></div>

  <H n={2} t='Treatment Information'/>
  <div className='overflow-x-auto'><table className='w-full min-w-[640px] border-collapse'><tbody>
   <tr className='bg-slate-50'><td className={`${cell} w-[200px] font-semibold`}>Treatment Category</td>{categories.map(c=><td key={c} className={cell}>{box((v.categories||[]).includes(c),c,()=>set('categories',(v.categories||[]).includes(c)?v.categories.filter((x:string)=>x!==c):[...(v.categories||[]),c]))}</td>)}</tr>
   <tr><td className={`${cell} font-semibold`}>Treatment Area / Purpose</td><td className={cell} colSpan={categories.length}>{area('area','')}</td></tr>
   <tr><td className={`${cell} font-semibold`}>Treating Doctor</td><td className={cell} colSpan={categories.length}><div className='flex flex-wrap gap-x-8 gap-y-2'>{docs.length?docs.map(d=><span key={d}>{box(v.doctor===d,d,()=>set('doctor',v.doctor===d?'':d))}</span>):<span className='text-[13.5px] text-slate-500'>No doctors in Staff yet.</span>}</div></td></tr>
  </tbody></table></div>

  <H n={3} t='Medical Information'/>
  <div className='overflow-x-auto'><table className='w-full min-w-[640px] border-collapse'><tbody>
   <tr><td className={`${cell} w-1/2`}>{area('allergies','Known Allergies')}</td><td className={cell}>{area('medications','Current Medications / Supplements')}</td></tr>
   <tr><td className={cell}>{area('conditions','Relevant Medical Conditions')}</td><td className={cell}>{area('previous','Previous Aesthetic / Injectable Treatments')}</td></tr>
   <tr><td className={cell}><span className='text-[14px] text-slate-700'>Pregnant / Breastfeeding (if applicable)</span><span className='mt-1 flex gap-4'>{box(v.pregnant==='Yes','Yes',()=>set('pregnant',v.pregnant==='Yes'?'':'Yes'))}{box(v.pregnant==='No','No',()=>set('pregnant',v.pregnant==='No'?'':'No'))}</span></td><td className={cell}>{area('other','Other Relevant Information')}</td></tr>
  </tbody></table></div>
  <p className='mt-2 flex gap-2 text-[14.5px] leading-relaxed text-slate-700'>{box(!!v.agreeHistory,'',()=>set('agreeHistory',!v.agreeHistory))}<span><b className='font-medium'>Medical History Declaration:</b> I confirm that I have provided complete and accurate information regarding my medical history, allergies, medications, previous procedures, and other relevant health information.</span></p>

  <H n={4} t='Consent & Acknowledgement'/>
  <p className='text-[14.5px] leading-relaxed text-slate-700'>I confirm that the treating doctor/practitioner has explained the proposed treatment to me, including its purpose, procedure, expected benefits, limitations, possible side effects, risks, and aftercare requirements.</p>
  <ol className='mt-1.5 space-y-1 text-[14.5px] leading-relaxed text-slate-700'>{POINTS.map((x,i)=><li key={i}>{i+1}. {x}</li>)}</ol>

  <H n={5} t='Client Declaration'/>
  <p className='flex gap-2 text-[14.5px] leading-relaxed text-slate-700'>{box(!!v.agreeConsent,'',()=>set('agreeConsent',!v.agreeConsent))}<span>I confirm that I have read and understood this consent form and the information provided by the treating doctor/practitioner. I voluntarily consent to the treatment specified above and acknowledge that I have been informed about its potential benefits, limitations, risks, and aftercare.</span></p>
  <div className='mt-3 overflow-x-auto'><table className='w-full min-w-[640px] border-collapse'><tbody>
   <tr><td className={`${cell} w-1/2`}>{line('clientName','Client Name:','text',120)}</td><td className={cell}><span className='text-[14px] text-slate-700'>Client Signature:</span><div className='mt-1'><Signature label='Client signature' value={v.clientSignature} readOnly={readOnly} onChange={x=>set('clientSignature',x)}/></div></td></tr>
   <tr><td className={cell}>{line('clientDate','Date & time:','datetime-local')}</td><td className={cell}>{line('contactId','Contact / ID (if applicable):','text',60)}</td></tr>
  </tbody></table></div>

  <H n={6} t='Doctor / Practitioner Declaration'/>
  <p className='text-[14.5px] leading-relaxed text-slate-700'>I confirm that I have assessed the client as appropriate for the proposed treatment and have explained the relevant procedure, expected outcome, potential risks, precautions, and aftercare instructions.</p>
  <div className='mt-3 overflow-x-auto'><table className='w-full min-w-[640px] border-collapse'><tbody>
   <tr><td className={`${cell} w-1/2`}>{line('doctorName','Doctor / Practitioner Name:','text',120)}</td><td className={cell}><span className='text-[14px] text-slate-700'>Signature:</span><div className='mt-1'><Signature label='Doctor signature' value={v.doctorSignature} readOnly={readOnly} onChange={x=>set('doctorSignature',x)}/></div></td></tr>
   <tr><td className={cell} colSpan={2}>{line('doctorDate','Date & time:','datetime-local')}</td></tr>
  </tbody></table></div>

  <footer className='mt-8 border-t border-slate-200 pt-2 text-[12px] tracking-wide text-slate-600'>REVERE AESTHETIC &amp; WELLNESS CLINIC</footer>
 </div>;
}
