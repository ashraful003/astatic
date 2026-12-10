'use client';
// Invoice → Send by WhatsApp / Email (lib/invoiceShare): SendPreview shows the message with its PDF and what Send will
// do, or connects the clinic's email right here when the PDF cannot be attached yet; InvoiceShared shows what happened.
import React,{useEffect,useState} from 'react';
import {AlertTriangle,CheckCircle2,Download,ExternalLink,FileText,Mail,MessageCircle} from 'lucide-react';
import {useToast} from '../ui';
import {invoicePdf,invoicePreview,pdfViewUrl,saveFile,whatsappApp,whatsappWeb,gmailCompose,mailApp,openApp,isGmail,type SendPlan} from '@/lib/invoiceShare';

export type Shared={kind:'sent'|'opened';id:string;plan:SendPlan};
const linkCls='font-semibold text-[#1976D2] hover:underline';

// the message, with a PDF link in it clickable
function Message({p,className}:{p:SendPlan;className:string}){
 const parts=p.link?p.text.split(p.link):[p.text];
 return <p className={className}>{parts.map((s,i)=><React.Fragment key={i}>{s}{i<parts.length-1&&<a href={p.link} target='_blank' rel='noopener noreferrer' className='break-all text-[#1976D2] underline'>{p.link}</a>}</React.Fragment>)}</p>;
}

// the invoice PDF that goes with the message: a picture of its page (drawn from the same page the PDF is printed from),
// its name, and a way to open the PDF itself
const THUMB=92;
export function PdfCard({id,file,state}:{id:string;file:string;state:'attached'|'pending'|'sent'}){
 const [html,setHtml]=useState('');const [failed,setFailed]=useState(false);
 useEffect(()=>{let live=true;setHtml('');setFailed(false);
  invoicePreview(id).then(r=>{if(live)setHtml(r.html);},()=>{if(live)setFailed(true);});
  return ()=>{live=false;};},[id]);
 const open=()=>window.open(pdfViewUrl(id),'_blank','noopener');
 return <div className='mt-3 flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-2 pr-3'>
  <button type='button' onClick={open} title={`Open ${file}`} aria-label={`Open ${file}`} className='relative shrink-0 overflow-hidden rounded border border-slate-200 bg-white shadow-sm hover:border-slate-400' style={{width:THUMB,height:Math.round(THUMB*1123/794)}}>
   {html?<iframe title={`${file} preview`} srcDoc={html} sandbox='' tabIndex={-1} aria-hidden='true' className='pointer-events-none absolute left-0 top-0 border-0' style={{width:794,height:1123,transform:`scale(${THUMB/794})`,transformOrigin:'0 0'}}/>
    :<span className={`grid h-full place-items-center ${failed?'text-slate-300':'animate-pulse text-slate-200'}`}><FileText size={24}/></span>}
  </button>
  <div className='min-w-0 flex-1'>
   <p className='flex min-w-0 items-center gap-1.5 text-[13.5px] font-semibold text-slate-800'><span className='shrink-0 rounded bg-red-600 px-1 text-[10px] font-bold leading-4 text-white'>PDF</span><span className='truncate'>{file}</span></p>
   <p className={`mt-0.5 text-[12px] ${state==='pending'?'text-amber-700':'text-slate-500'}`}>{state==='sent'?'Sent with the message':state==='attached'?'Attached to the message':'The client opens it from the link in the message'}</p>
   <button type='button' className={`mt-1 inline-flex items-center gap-1 text-[12.5px] ${linkCls}`} onClick={open}><ExternalLink size={12}/>Open the PDF</button>
  </div>
 </div>;
}

// what Send does: the server attaches the PDF and sends it (when the clinic's email / WhatsApp Business is connected),
// or WhatsApp / a new Gmail email opens on the client with the message and the PDF link, and the PDF file downloads
// so it can be dragged in to attach it. A web page cannot put the file into WhatsApp or Gmail by itself.
export function SendPreview({id,plan,err,channel}:{id:string;plan?:SendPlan;err?:string;channel:string}){
 const wa=channel==='WhatsApp';
 if(err)return <p role='alert' className='mt-4 rounded-xl bg-amber-50 p-3 text-[13px] leading-relaxed text-amber-800'>{err}</p>;
 if(!plan)return <p className='mt-4 rounded-xl bg-slate-50 p-3 text-[13px] text-slate-500'>Preparing the message…</p>;
 const b=(v:string)=><b className='font-semibold'>{v}</b>;
 const shown=plan.auto?plan:{...plan,text:plan.linkText||plan.text};
 return <div className='mt-4'>
  <div className='rounded-xl border border-slate-200'>
   <p className='truncate border-b border-slate-100 px-3 py-2 text-[12.5px] text-slate-600'><span className='text-slate-400'>To</span> <b className='font-semibold text-slate-800'>{plan.name}</b> · {plan.to}</p>
   {!wa&&<p className='border-b border-slate-100 px-3 py-2 text-[12.5px] text-slate-700'><span className='text-slate-400'>Subject</span> {plan.subject}</p>}
   <div className='px-3 py-2.5'>
    <Message p={shown} className='whitespace-pre-wrap break-words text-[13px] leading-relaxed text-slate-700'/>
    <PdfCard id={id} file={plan.file} state={plan.auto?'attached':'pending'}/>
   </div>
  </div>
  <div className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-[13px] leading-relaxed ${plan.auto?'bg-emerald-50 text-emerald-800':'bg-slate-50 text-slate-600'}`}>{plan.auto?<CheckCircle2 size={15} className='mt-0.5 shrink-0'/>:wa?<MessageCircle size={15} className='mt-0.5 shrink-0 text-emerald-600'/>:<Mail size={15} className='mt-0.5 shrink-0 text-[#1976D2]'/>}
   <p>{plan.auto?<>Send {wa?<>sends {b(plan.file)} with this message to {plan.name} on WhatsApp, from the clinic’s WhatsApp Business number.</>:<>emails {b(plan.file)} with this message to {plan.name}, from {b(plan.via||'the clinic’s email')}.</>}</>
    :wa?<>Send opens WhatsApp on {b(plan.name)}’s chat with this message and the link to {b(plan.file)} typed in. Press Send in WhatsApp.</>
    :<>Send opens a new Gmail email to {b(plan.to)} with this message and the link to {b(plan.file)}. Press Send in Gmail.</>}</p></div>
  {!plan.auto&&plan.local&&<p className='mt-2 flex items-start gap-2 text-[12px] leading-relaxed text-amber-700'><AlertTriangle size={13} className='mt-0.5 shrink-0'/>The PDF link in the message opens only on this computer until the CRM is online (PUBLIC_API_URL on the server).</p>}
 </div>;
}

export default function InvoiceShared({s,onDone}:{s:Shared;onDone:()=>void}){
 const toast=useToast();const p=s.plan;const wa=p.channel==='WhatsApp';const sent=s.kind==='sent';const [getting,setGetting]=useState(false);
 const download=async()=>{setGetting(true);try{saveFile(await invoicePdf(s.id),p.file);}catch(e:any){toast.push('err',e.message);}finally{setGetting(false);}};
 const b=(v:string)=><b className='text-slate-800'>{v}</b>;
 return <div className='p-6'>
  <div className='flex items-start gap-3'>
   <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${sent||wa?'bg-emerald-50 text-emerald-600':'bg-blue-50 text-[#1976D2]'}`}>{sent?<CheckCircle2 size={21}/>:wa?<MessageCircle size={20}/>:<Mail size={20}/>}</span>
   <div className='min-w-0'>
    <p className='text-[15px] font-semibold text-slate-800'>{sent?(wa?`Invoice sent to ${p.name} on WhatsApp`:`Invoice emailed to ${p.name}`):wa?`WhatsApp opened for ${p.name}`:`Gmail opened for ${p.name}`}</p>
    <p className='mt-1 text-[13.5px] leading-relaxed text-slate-600'>
     {sent?(wa?<>{b(p.file)} and the message below were sent on WhatsApp to {b(p.to)}.</>
       :<>{b(p.file)} and the message below were emailed to {b(p.to)}{p.via?<> from {b(p.via)}</>:''}.{p.via&&isGmail(p.via)?' A copy is in that Gmail’s Sent folder.':''}</>)
      :wa?<>The chat with {b(p.to)} has the message and the link to {b(p.file)} typed in. Press <b className='text-slate-800'>Send</b> in WhatsApp.</>
      :<>The new email to {b(p.to)} has the message and the link to {b(p.file)}. Press <b className='text-slate-800'>Send</b> in Gmail.</>}
    </p>
   </div>
  </div>
  <div className='mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3'>
   <p className='mb-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500'>Message</p>
   <Message p={p} className='max-h-36 overflow-y-auto whitespace-pre-wrap text-[13px] leading-relaxed text-slate-700'/>
   {sent&&<PdfCard id={s.id} file={p.file} state='sent'/>}
  </div>
  {!sent&&<p className='mt-3 text-[12.5px] leading-relaxed text-slate-500'>
   {wa?<>WhatsApp did not open? <a className={linkCls} href={whatsappWeb(p)} target='_blank' rel='noopener noreferrer'>Open it in WhatsApp Web</a> or <button type='button' className={linkCls} onClick={()=>openApp(whatsappApp(p))}>try the app again</button>.</>
    :<>Not using Gmail? <button type='button' className={linkCls} onClick={()=>openApp(mailApp(p))}>Open this computer’s email app</button> · <a className={linkCls} href={gmailCompose(p)} target='_blank' rel='noopener noreferrer'>Open Gmail again</a></>}
  </p>}
  <div className='mt-6 flex flex-wrap justify-end gap-2'>
   <button type='button' className='btn-outline' disabled={getting} onClick={download}><Download size={15}/>{getting?'Preparing…':'Download PDF'}</button>
   <button type='button' className='btn-primary' onClick={onDone}>Done</button>
  </div>
 </div>;
}
