'use client';
// Client card → More → Consent forms: every Client Treatment Consent Form submitted for this client.
import React,{useEffect,useState} from 'react';
import {ChevronDown,FileSignature,Printer} from 'lucide-react';
import {api} from '@/lib/api';
import ConsentFormSheet from './ConsentFormSheet';

type Any=Record<string,any>;
// prints just this one form: the sheet is copied, with the page's styles, into a hidden frame and printed from there
const printSheet=(id:string,title:string)=>{const el=document.getElementById(id);if(!el)return;
 const fr=document.createElement('iframe');fr.setAttribute('aria-hidden','true');fr.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';document.body.appendChild(fr);
 const doc=fr.contentDocument!;const css=[...document.querySelectorAll('link[rel="stylesheet"],style')].map(n=>n.outerHTML).join('');
 // laid out at the sheet's desktop width, then scaled to the A4 page, so nothing reflows or changes size;
 // the app's own print rules (hidden <header>, 10px tables) are switched off for the sheet
 const w=900;const z=Math.min(1,703/w);// 900px = the sheet's full width on a desktop screen (max-w-[900px]), whatever the window size now
 doc.open();doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title.replace(/</g,'')}</title>${css}<style>@page{size:A4;margin:12mm}html,body{background:#fff!important;margin:0}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}#sheet{width:${w}px;zoom:${z}}@media print{#sheet header{display:block!important}#sheet table{font-size:inherit!important}#sheet tr,#sheet img{break-inside:avoid}#sheet .overflow-x-auto{overflow:visible!important}}</style></head><body><div id="sheet">${el.innerHTML}</div></body></html>`);doc.close();
 const go=()=>{fr.contentWindow!.focus();fr.contentWindow!.print();setTimeout(()=>fr.remove(),1000);};
 const imgs=[...doc.images].filter(i=>!i.complete);const links=[...doc.querySelectorAll('link[rel="stylesheet"]')] as HTMLLinkElement[];
 const loaded=(n:HTMLElement)=>new Promise(r=>{n.onload=n.onerror=r;setTimeout(r,3000);});
 Promise.all([...imgs.map(loaded),...links.filter(l=>!l.sheet).map(loaded),(doc as any).fonts?.ready]).then(()=>setTimeout(go,150));};
const when=(v:string)=>{const d=new Date(v);return isNaN(+d)?'—':d.toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});};

export default function ConsentFormsPanel({patientId,openId}:{patientId:string;openId?:string}){
 const [forms,setForms]=useState<Any[]|null>(null);const [err,setErr]=useState('');const [open,setOpen]=useState('');
 useEffect(()=>{api<{forms:Any[]}>(`/modules/patients/${patientId}/consent-forms`).then(r=>{setForms(r.forms);setOpen(openId&&r.forms.some(f=>f.id===openId)?openId:r.forms[0]?.id||'');}).catch(e=>setErr(e.message));},[patientId,openId]);
 // the form just submitted: bring it into view once it has been drawn
 useEffect(()=>{if(openId&&forms&&open===openId)setTimeout(()=>document.getElementById(`consent-${openId}`)?.scrollIntoView({behavior:'smooth',block:'start'}),150);},[openId,forms,open]);
 if(err)return <p role='alert' className='rounded-xl bg-red-50 p-4 text-[14px] text-red-600'>{err}</p>;
 if(!forms)return <div className='h-40 animate-pulse rounded-2xl bg-white'/>;
 if(!forms.length)return <div className='rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center'><FileSignature size={34} className='mx-auto text-slate-400'/><p className='mt-3 text-[16px] font-semibold text-slate-800'>No consent forms yet</p><p className='mt-1 text-[14px] text-slate-500'>Open an appointment in the calendar and press “Consent form” to fill one in.</p></div>;
 return <div className='space-y-3'>
  <p className='text-[14px] text-slate-600'>{forms.length} consent form{forms.length>1?'s':''}</p>
  {forms.map(f=>{const d=f.data||{};const on=open===f.id;return <section key={f.id} id={`consent-${f.id}`} className='scroll-mt-4 rounded-2xl border border-slate-200 bg-white'>
   <button type='button' aria-expanded={on} onClick={()=>setOpen(on?'':f.id)} className='flex w-full flex-wrap items-center gap-3 px-5 py-4 text-left'>
    <span className='grid h-10 w-10 place-items-center rounded-lg bg-[#EEF5FD] text-[#1976D2]'><FileSignature size={18}/></span>
    <span className='min-w-0 flex-1'><span className='block text-[15px] font-semibold text-slate-900'>Client Treatment Consent Form</span><span className='block text-[13px] text-slate-500'>{when(f.createdAt)}{d.doctor?` · ${d.doctor}`:''}{(d.categories||[]).length?` · ${d.categories.join(', ')}`:''}</span></span>
    <span className='rounded-md bg-emerald-50 px-2 py-0.5 text-[12.5px] font-semibold capitalize text-emerald-700'>{f.status==='granted'?'Signed':f.status}</span>
    <ChevronDown size={17} className={`text-slate-500 transition ${on?'rotate-180':''}`}/></button>
   {on&&<div className='border-t border-slate-100 bg-slate-50 p-3 sm:p-5'><div className='mb-3 flex justify-end print:hidden'><button type='button' onClick={()=>printSheet(`consent-sheet-${f.id}`,`Consent form - ${d.name||'client'} - ${when(f.createdAt)}`)} className='inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[13.5px] hover:bg-slate-50'><Printer size={15}/>Print</button></div><div id={`consent-sheet-${f.id}`}><ConsentFormSheet value={d} readOnly/></div></div>}
  </section>;})}
 </div>;
}
