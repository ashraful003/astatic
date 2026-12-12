'use client';
// Client card → Images: the client's photos by day, newest first. Doctors, admins and clinic staff (whoever may add
// Patient Files) take photos with the camera during a treatment, or add pictures from the computer; both are kept on the
// server (api routes/patientphotos.routes.ts), never in the browser. Photos need the client's photo consent, which can be
// recorded here. A photo opens large, with who took it and when; its taker or an admin can remove it.
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Camera,ChevronLeft,ChevronRight,Download,ExternalLink,ImagePlus,Images,Loader2,RefreshCw,ShieldAlert,ShieldCheck,SwitchCamera,Trash2,X} from 'lucide-react';
import {api,apiBase} from '@/lib/api';
import {fmtDate} from '@/lib/format';
import {useAuth} from '../AuthProvider';
import {useToast} from '../ui';
import {Btn} from '../pabau/kit';

export type Photo={id:string;created_at:string;fileName:string;category?:string;treatment?:string;note?:string;sizeKb?:number;uploadedBy?:string;uploadedById?:string;source?:string};
type Consent={id:string;signedBy:string;signedAt:string;expiresAt:string}|null;
export type ImagesData={photos:Photo[];consent:Consent;canAdd:boolean;canRemoveAny:boolean;canRecordConsent:boolean};
type Meta={category:string;treatment:string;note:string};
const CATEGORIES=['Before','After','Progress'];
const MAX_FILES=20;

export const photoUrl=(id:string,download=false)=>`${apiBase()}/patient-photos/${encodeURIComponent(id)}${download?'?download=1':''}`;

// the client's photos and photo consent, from the server; an empty id loads nothing
export function useClientImages(patientId:string){
 const [data,setData]=useState<ImagesData|null>(null);const [error,setError]=useState('');
 const cur=useRef(patientId);cur.current=patientId;
 const reload=useCallback(async()=>{
  if(!patientId){setData(null);return;}
  try{const r=await api<ImagesData>(`/patient-photos?patientId=${encodeURIComponent(patientId)}`);if(cur.current===patientId){setData(r);setError('');}}
  catch(e:any){if(cur.current===patientId)setError(e?.message||'The images could not be loaded.');}
 },[patientId]);
 useEffect(()=>{setData(null);setError('');void reload();},[reload]);
 return {data,error,reload};
}

const pad=(n:number)=>String(n).padStart(2,'0');
const dayOf=(iso:string)=>{const d=new Date(iso);return isNaN(+d)?String(iso).slice(0,10):`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;};
const timeOf=(iso:string)=>{const d=new Date(iso);return isNaN(+d)?'':d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});};
const stamp=()=>{const d=new Date();return `${dayOf(d.toISOString())} ${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;};

function sendPhoto(patientId:string,blob:Blob,meta:Meta&{source:'camera'|'upload';fileName:string}){
 return api<{photo:Photo}>(`/patient-photos?patientId=${encodeURIComponent(patientId)}`,{method:'POST',body:blob,
  headers:{'Content-Type':blob.type||'image/jpeg','X-Photo-Meta':encodeURIComponent(JSON.stringify(meta))}});
}
const canvasJpeg=(c:HTMLCanvasElement,q=0.9)=>new Promise<Blob>((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('The picture could not be prepared.')),'image/jpeg',q));
// a picture from the computer, as a JPEG of at most 2560 px: turned the right way up, and its hidden data (such as
// where it was taken) left out
async function asJpeg(file:File):Promise<Blob>{
 let bmp:ImageBitmap;
 try{bmp=await createImageBitmap(file,{imageOrientation:'from-image'} as any);}
 catch{throw new Error('This picture cannot be opened here. Use a JPG, PNG or WebP picture.');}
 const s=Math.min(1,2560/Math.max(bmp.width,bmp.height));const w=Math.max(1,Math.round(bmp.width*s)),h=Math.max(1,Math.round(bmp.height*s));
 const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
 if(!g){bmp.close();throw new Error('This browser cannot prepare pictures.');}
 g.fillStyle='#fff';g.fillRect(0,0,w,h);g.drawImage(bmp,0,0,w,h);bmp.close();
 return canvasJpeg(c);
}

// Escape closes this popup only, never the client card behind it (whose own Escape listener is on window); while a
// photo is being saved it does nothing
function useEscape(close:()=>void,canClose=true){
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key!=='Escape')return;e.stopPropagation();e.preventDefault();if(canClose)close();};
  window.addEventListener('keydown',k,true);return()=>window.removeEventListener('keydown',k,true);},[close,canClose]);
}

const field='w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13.5px] text-slate-900 outline-none focus:border-[#1976D2]';
function Details({v,set}:{v:Meta;set:(m:Meta)=>void}){
 return <div className='space-y-3'>
  <div><p className='mb-1.5 text-[12px] font-medium text-slate-600'>Type of photo</p>
   <div className='flex flex-wrap gap-1.5'>{CATEGORIES.map(c=><button key={c} type='button' aria-pressed={v.category===c} onClick={()=>set({...v,category:v.category===c?'':c})}
    className={`rounded-full border px-3 py-1 text-[13px] font-medium ${v.category===c?'border-[#1976D2] bg-[#1976D2] text-white':'border-slate-300 text-slate-700 hover:border-slate-400'}`}>{c}</button>)}</div></div>
  <label className='block'><span className='mb-1 block text-[12px] font-medium text-slate-600'>Treatment</span>
   <input value={v.treatment} maxLength={120} onChange={e=>set({...v,treatment:e.target.value})} placeholder='e.g. PRP Hair Therapy' className={field}/></label>
  <label className='block'><span className='mb-1 block text-[12px] font-medium text-slate-600'>Note</span>
   <input value={v.note} maxLength={500} onChange={e=>set({...v,note:e.target.value})} placeholder='e.g. left cheek, close-up' className={field}/></label>
 </div>;
}

const shell='fixed inset-0 z-[80] grid place-items-center bg-slate-900/70 p-3';
const head=(over:string,title:string,onClose:()=>void,extra?:React.ReactNode)=><div className='flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5'>
 <div className='min-w-0'><p className='text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500'>{over}</p><h3 className='truncate text-[17px] font-semibold text-slate-900'>{title}</h3></div>
 <div className='flex items-center gap-3'>{extra}<button type='button' aria-label='Close' onClick={onClose} className='rounded-lg p-1.5 text-slate-500 hover:bg-slate-100'><X size={18}/></button></div></div>;

// the camera: take a photo, look at it, then save it (or take it again); several can be taken one after another
function CameraDialog({patientId,name,start,onSaved,onClose,onFallback}:{patientId:string;name:string;start:Meta;onSaved:()=>void;onClose:()=>void;onFallback:()=>void}){
 const toast=useToast();const video=useRef<HTMLVideoElement>(null);const stream=useRef<MediaStream|null>(null);
 const [cams,setCams]=useState<MediaDeviceInfo[]>([]);const [cam,setCam]=useState('');
 const [state,setState]=useState<'starting'|'live'|'shot'|'error'>('starting');const [err,setErr]=useState('');
 const [shot,setShot]=useState<{blob:Blob;url:string}|null>(null);const [meta,setMeta]=useState<Meta>(start);const [busy,setBusy]=useState(false);const [saved,setSaved]=useState(0);
 // each start of the camera gets a number: one that finishes after the popup closed, or after another start, is switched off
 const gen=useRef(0);
 const stop=useCallback(()=>{stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;},[]);
 const open=useCallback(async(deviceId?:string)=>{
  const my=++gen.current;stop();setState('starting');setErr('');
  if(!navigator.mediaDevices?.getUserMedia){setState('error');setErr(window.isSecureContext?'This browser cannot use a camera.':'The camera works only when the CRM is opened at an https:// address, or on this computer at localhost.');return;}
  try{
   const size={width:{ideal:1920},height:{ideal:1080}};
   const s=await navigator.mediaDevices.getUserMedia({audio:false,video:deviceId?{deviceId:{exact:deviceId},...size}:{facingMode:{ideal:'environment'},...size}});
   if(my!==gen.current){s.getTracks().forEach(t=>t.stop());return;}
   stream.current=s;setCam(s.getVideoTracks()[0]?.getSettings().deviceId||'');
   if(video.current){video.current.srcObject=s;await video.current.play().catch(()=>{});}
   const list=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
   if(my!==gen.current)return;
   setCams(list);setState('live');
  }catch(e:any){
   if(my!==gen.current)return;
   setState('error');const n=String(e?.name||'');
   setErr(n==='NotAllowedError'||n==='SecurityError'?'The camera is blocked for this site. Allow it with the camera icon in the browser’s address bar, then press Try again.'
    :n==='NotFoundError'||n==='OverconstrainedError'?'No camera was found on this computer.'
    :n==='NotReadableError'?'The camera is being used by another app. Close that app, then press Try again.':`The camera could not start (${e?.message||n||'unknown error'}).`);
  }
 },[stop]);
 useEffect(()=>{void open();return()=>{gen.current++;stop();};},[open,stop]);
 useEffect(()=>()=>{if(shot)URL.revokeObjectURL(shot.url);},[shot]);
 useEscape(onClose,!busy);
 const capture=async()=>{const v=video.current;if(!v||!v.videoWidth)return;
  const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;c.getContext('2d')?.drawImage(v,0,0);
  try{const blob=await canvasJpeg(c,0.92);setShot({blob,url:URL.createObjectURL(blob)});setState('shot');}catch(e:any){toast.push('err',e.message);}};
 const save=async()=>{if(!shot)return;setBusy(true);
  try{await sendPhoto(patientId,shot.blob,{...meta,source:'camera',fileName:`${meta.category||'Photo'} ${stamp()}`});
   setSaved(x=>x+1);setMeta(m=>({...m,note:''}));setShot(null);setState('live');onSaved();toast.push('ok','Photo saved to the client’s images.');}
  catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const switchCam=()=>{const i=cams.findIndex(d=>d.deviceId===cam);const d=cams[(i+1)%cams.length];if(d)void open(d.deviceId);};
 return <div className={shell} role='dialog' aria-modal='true' aria-label={`Take a photo of ${name}`}>
  <div className='flex max-h-[calc(96dvh/var(--z))] w-full max-w-[1000px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl'>
   {head('Take a photo',name,onClose,saved>0?<span className='text-[13px] font-medium text-green-700'>{saved} saved</span>:null)}
   <div className='grid min-h-0 flex-1 md:grid-cols-[1fr_300px]'>
    <div className='relative grid min-h-[300px] place-items-center bg-slate-950'>
     <video ref={video} playsInline muted aria-label='Camera view' className={state==='live'?'max-h-[calc(72dvh/var(--z))] w-full object-contain':'hidden'}/>
     {state==='shot'&&shot&&<img src={shot.url} alt='The photo just taken' className='max-h-[calc(72dvh/var(--z))] w-full object-contain'/>}
     {state==='starting'&&<p className='inline-flex items-center gap-2 text-[14px] text-white/80'><Loader2 size={18} className='animate-spin'/>Starting the camera…</p>}
     {state==='error'&&<div role='alert' className='max-w-sm p-6 text-center text-[14px] leading-relaxed text-white/90'><Camera size={28} className='mx-auto mb-3 text-white/60'/><p>{err}</p>
      <div className='mt-4 flex justify-center gap-2'><Btn onClick={()=>void open(cam||undefined)}><RefreshCw size={15}/>Try again</Btn><Btn kind='primary' onClick={onFallback}><ImagePlus size={15}/>Choose a picture</Btn></div></div>}
     {state==='live'&&<div className='absolute inset-x-0 bottom-0 flex items-center justify-center gap-6 bg-gradient-to-t from-black/60 to-transparent p-4'>
      {cams.length>1&&<button type='button' aria-label='Switch camera' title='Switch camera' onClick={switchCam} className='grid h-11 w-11 place-items-center rounded-full bg-white/20 text-white hover:bg-white/30'><SwitchCamera size={20}/></button>}
      <button type='button' aria-label='Take the photo' title='Take the photo' onClick={()=>void capture()} className='grid h-16 w-16 place-items-center rounded-full border-4 border-white bg-white/25 hover:bg-white/40'><span className='h-11 w-11 rounded-full bg-white'/></button>
      {cams.length>1&&<span className='w-11'/>}</div>}
    </div>
    <div className='flex min-h-0 flex-col gap-4 overflow-y-auto border-t border-slate-100 p-5 md:border-l md:border-t-0'>
     <Details v={meta} set={setMeta}/>
     <div className='mt-auto'>{state==='shot'?<div className='flex justify-end gap-2'><Btn onClick={()=>{setShot(null);setState('live');}} disabled={busy}>Retake</Btn><Btn kind='primary' onClick={()=>void save()} disabled={busy}>{busy?'Saving…':'Save photo'}</Btn></div>
      :<p className='text-[12.5px] leading-relaxed text-slate-500'>Press the round button to take the photo. You can check it before it is saved.</p>}</div>
    </div>
   </div>
  </div></div>;
}

// pictures chosen from the computer (or a phone's camera app): the same details for all of them, then added one by one
function UploadDialog({patientId,name,files,start,onSaved,onClose}:{patientId:string;name:string;files:File[];start:Meta;onSaved:()=>void;onClose:()=>void}){
 const toast=useToast();const [meta,setMeta]=useState<Meta>(start);const [busy,setBusy]=useState(false);const [done,setDone]=useState(0);const [err,setErr]=useState('');
 const previews=useMemo(()=>files.map(f=>({f,url:URL.createObjectURL(f)})),[files]);
 useEffect(()=>()=>previews.forEach(p=>URL.revokeObjectURL(p.url)),[previews]);
 useEscape(onClose,!busy);
 const go=async()=>{setBusy(true);setErr('');let ok=done;
  for(const f of files.slice(done)){
   try{await sendPhoto(patientId,await asJpeg(f),{...meta,source:'upload',fileName:f.name});ok++;setDone(ok);}
   catch(e:any){setErr(`${f.name}: ${e.message}`);break;}}
  setBusy(false);if(ok>done)onSaved();
  if(ok===files.length){toast.push('ok',`${ok} photo${ok===1?'':'s'} added to the client’s images.`);onClose();}};
 return <div className={shell} role='dialog' aria-modal='true' aria-label={`Add photos of ${name}`}>
  <div className='flex max-h-[calc(94dvh/var(--z))] w-full max-w-[720px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl'>
   {head('Add photos',name,onClose)}
   <div className='min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4'>
    <ul className='grid grid-cols-3 gap-2 sm:grid-cols-4'>{previews.map(({f,url},i)=><li key={url} className='relative aspect-square overflow-hidden rounded-lg bg-slate-100'>
     <img src={url} alt={f.name} className='h-full w-full object-cover'/>
     {i<done&&<span className='absolute inset-0 grid place-items-center bg-green-600/50 text-[12px] font-semibold text-white'>Added</span>}
     <span className='absolute inset-x-0 bottom-0 truncate bg-black/50 px-1.5 py-0.5 text-[11px] text-white'>{f.name}</span></li>)}</ul>
    <Details v={meta} set={setMeta}/>
    {err&&<p role='alert' className='rounded-lg bg-red-50 p-3 text-[13px] text-red-700'>{err}{done>0?` ${done} of ${files.length} added.`:''}</p>}
   </div>
   <div className='flex justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5'><Btn onClick={onClose} disabled={busy}>{done>0?'Close':'Cancel'}</Btn>
    <Btn kind='primary' onClick={()=>void go()} disabled={busy||done===files.length}>{busy?<><Loader2 size={15} className='animate-spin'/>Adding {done+1} of {files.length}…</>:<><ImagePlus size={15}/>{done>0?'Add the rest':`Add ${files.length} photo${files.length===1?'':'s'}`}</>}</Btn></div>
  </div></div>;
}

// the client agrees to photos: who agreed (the client, or a parent or guardian), recorded as their photo consent
function ConsentDialog({patientId,name,onDone,onClose}:{patientId:string;name:string;onDone:()=>void;onClose:()=>void}){
 const toast=useToast();const [by,setBy]=useState(name);const [agreed,setAgreed]=useState(false);const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 useEscape(onClose,!busy);
 const go=async()=>{setBusy(true);setErr('');
  try{await api(`/patient-photos/consent?patientId=${encodeURIComponent(patientId)}`,{method:'POST',body:JSON.stringify({signedBy:by.trim(),agreed})});toast.push('ok','Photo consent recorded.');onDone();}
  catch(e:any){setErr(e.message);}finally{setBusy(false);}};
 return <div className={shell} role='dialog' aria-modal='true' aria-label='Photo consent'>
  <div className='w-full max-w-[480px] overflow-hidden rounded-2xl bg-white shadow-2xl'>
   {head('Photo consent',name,onClose)}
   <div className='space-y-4 px-5 py-4 text-[13.5px] text-slate-700'>
    <p className='rounded-xl bg-slate-50 p-3 leading-relaxed'>{name||'The client'} agrees that photos may be taken during treatment and kept in their client record, seen only by the clinic’s staff.</p>
    <label className='block'><span className='mb-1 block text-[12px] font-medium text-slate-600'>Agreed by</span><input value={by} maxLength={120} onChange={e=>setBy(e.target.value)} className={field}/>
     <span className='mt-1 block text-[12px] text-slate-500'>The client, or their parent or guardian.</span></label>
    <label className='flex items-start gap-2.5'><input type='checkbox' checked={agreed} onChange={e=>setAgreed(e.target.checked)} className='mt-0.5 h-4 w-4 accent-[#1976D2]'/><span>{by.trim()||'The client'} has agreed to clinical photos.</span></label>
    {err&&<p role='alert' className='rounded-lg bg-red-50 p-3 text-[13px] text-red-700'>{err}</p>}
   </div>
   <div className='flex justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5'><Btn onClick={onClose} disabled={busy}>Cancel</Btn>
    <Btn kind='primary' onClick={()=>void go()} disabled={busy||!agreed||!by.trim()}><ShieldCheck size={15}/>{busy?'Recording…':'Record consent'}</Btn></div>
  </div></div>;
}

const Fact=({k,v}:{k:string;v:React.ReactNode})=><div><dt className='text-[12px] text-white/50'>{k}</dt><dd className='mt-0.5 break-words text-white/90'>{v}</dd></div>;
// one photo, large: ← and → go through them
function Viewer({photos,index,setIndex,canRemove,onRemoved,onClose}:{photos:Photo[];index:number;setIndex:(i:number)=>void;canRemove:(p:Photo)=>boolean;onRemoved:()=>void;onClose:()=>void}){
 const toast=useToast();const [confirm,setConfirm]=useState(false);const [busy,setBusy]=useState(false);const p=photos[index];
 useEffect(()=>{setConfirm(false);},[index]);
 useEffect(()=>{const k=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){e.stopPropagation();e.preventDefault();if(confirm)setConfirm(false);else onClose();}
   else if(e.key==='ArrowLeft'&&index>0)setIndex(index-1);
   else if(e.key==='ArrowRight'&&index<photos.length-1)setIndex(index+1);};
  window.addEventListener('keydown',k,true);return()=>window.removeEventListener('keydown',k,true);},[confirm,index,photos.length,onClose,setIndex]);
 if(!p)return null;
 const remove=async()=>{setBusy(true);
  try{await api(`/patient-photos/${encodeURIComponent(p.id)}/remove`,{method:'POST'});toast.push('ok','Photo removed from the client’s images.');onRemoved();}
  catch(e:any){toast.push('err',e.message);}finally{setBusy(false);setConfirm(false);}};
 const link='inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/20 px-3 py-2 text-[13px] font-medium text-white hover:bg-white/10';
 return <div className='fixed inset-0 z-[80] flex flex-col bg-slate-950/95 text-white md:flex-row' role='dialog' aria-modal='true' aria-label={`Photo ${index+1} of ${photos.length}`}>
  <div className='relative flex min-h-0 min-w-0 flex-1 items-center justify-center p-4'>
   <img key={p.id} src={photoUrl(p.id)} alt={[p.category,p.treatment,p.fileName].filter(Boolean).join(' · ')} className='max-h-full max-w-full object-contain'/>
   {index>0&&<button type='button' aria-label='Previous photo' onClick={()=>setIndex(index-1)} className='absolute left-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 hover:bg-white/20'><ChevronLeft size={22}/></button>}
   {index<photos.length-1&&<button type='button' aria-label='Next photo' onClick={()=>setIndex(index+1)} className='absolute right-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 hover:bg-white/20'><ChevronRight size={22}/></button>}
  </div>
  <aside className='flex max-h-[45dvh] w-full shrink-0 flex-col gap-4 overflow-y-auto border-t border-white/10 bg-slate-900 p-5 text-[13.5px] md:max-h-none md:w-[300px] md:border-l md:border-t-0'>
   <div className='flex items-center justify-between'><p className='text-[12.5px] text-white/60'>{index+1} of {photos.length}</p><button type='button' aria-label='Close' onClick={onClose} className='rounded-lg p-1.5 text-white/70 hover:bg-white/10'><X size={18}/></button></div>
   <div><p className='break-words text-[15.5px] font-semibold'>{p.fileName}</p>{p.category&&<span className='mt-1.5 inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-[12px] font-medium'>{p.category}</span>}</div>
   <dl className='space-y-2.5'>
    <Fact k={p.source==='camera'?'Taken':'Added'} v={`${fmtDate(dayOf(p.created_at))}, ${timeOf(p.created_at)}`}/>
    {p.uploadedBy&&<Fact k='By' v={p.uploadedBy}/>}
    <Fact k='From' v={p.source==='camera'?'Camera':'Uploaded picture'}/>
    {p.treatment&&<Fact k='Treatment' v={p.treatment}/>}
    {p.note&&<Fact k='Note' v={p.note}/>}
    {!!p.sizeKb&&<Fact k='Size' v={`${p.sizeKb} KB`}/>}
   </dl>
   <div className='mt-auto space-y-2'>
    <div className='flex gap-2'><a href={photoUrl(p.id,true)} className={link}><Download size={15}/>Download</a><a href={photoUrl(p.id)} target='_blank' rel='noopener noreferrer' className={link}><ExternalLink size={15}/>Full size</a></div>
    {canRemove(p)&&(confirm?<div className='rounded-lg bg-red-500/15 p-3'><p className='text-[13px]'>Remove this photo from the client’s images?</p>
      <div className='mt-2.5 flex gap-2'><button type='button' onClick={()=>setConfirm(false)} disabled={busy} className={link}>Cancel</button>
       <button type='button' onClick={()=>void remove()} disabled={busy} className='inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-[13px] font-semibold text-white hover:bg-red-700 disabled:opacity-60'>{busy?'Removing…':'Remove'}</button></div></div>
     :<button type='button' onClick={()=>setConfirm(true)} className='inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-medium text-red-300 hover:bg-red-500/10'><Trash2 size={15}/>Remove photo</button>)}
   </div>
  </aside>
 </div>;
}

export default function ClientImages({patientId,name,data,error,reload,todayService,onChanged}:{patientId:string;name:string;data:ImagesData|null;error:string;reload:()=>Promise<void>;todayService:string;onChanged:()=>void}){
 const {user}=useAuth();
 const [cam,setCam]=useState(false);const [files,setFiles]=useState<File[]|null>(null);const [view,setView]=useState<number|null>(null);const [consentDlg,setConsentDlg]=useState(false);
 const pickRef=useRef<HTMLInputElement>(null);const shootRef=useRef<HTMLInputElement>(null);
 const photos=useMemo(()=>data?.photos||[],[data]);
 const groups=useMemo(()=>{const m=new Map<string,Photo[]>();for(const p of photos){const d=dayOf(p.created_at);m.set(d,[...(m.get(d)||[]),p]);}return [...m.entries()];},[photos]);
 useEffect(()=>{if(view!==null&&view>=photos.length)setView(photos.length?photos.length-1:null);},[photos.length,view]);
 const start:Meta={category:'',treatment:todayService,note:''};
 const changed=useCallback(()=>{void reload();onChanged();},[reload,onChanged]);
 const closeView=useCallback(()=>setView(null),[]);const closeCam=useCallback(()=>setCam(false),[]);const closeFiles=useCallback(()=>setFiles(null),[]);const closeConsent=useCallback(()=>setConsentDlg(false),[]);
 const pick=(list:FileList|null)=>{const chosen=[...(list||[])].slice(0,MAX_FILES);if(pickRef.current)pickRef.current.value='';if(shootRef.current)shootRef.current.value='';if(chosen.length){setCam(false);setFiles(chosen);}};
 if(!data)return error?<p role='alert' className='rounded-2xl bg-red-50 p-4 text-[13.5px] text-red-700'>{error} <button type='button' onClick={()=>void reload()} className='ml-2 font-semibold underline'>Try again</button></p>
  :<div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>{[0,1,2,3].map(i=><div key={i} className='aspect-square animate-pulse rounded-xl bg-white'/>)}</div>;
 const consent=data.consent;const ready=data.canAdd&&!!consent;
 const canRemove=(p:Photo)=>data.canRemoveAny||(data.canAdd&&!!user?.id&&p.uploadedById===user.id);
 const noConsent='The client has not given photo consent yet.';
 return <div className='space-y-4'>
  <div className='flex flex-wrap items-center justify-between gap-3'>
   <div><h2 className='flex items-center gap-2 text-[17px] font-semibold text-slate-900'><Images size={18} className='text-[#1976D2]'/>Images</h2>
    <p className='text-[13px] text-slate-500'>{photos.length?`${photos.length} photo${photos.length===1?'':'s'} of ${name}, newest first`:`Photos of ${name} taken during treatments`}</p></div>
   {data.canAdd&&<div className='flex gap-2'>
    <Btn onClick={()=>pickRef.current?.click()} disabled={!ready} title={ready?'Add pictures from this computer':noConsent}><ImagePlus size={15}/>Upload</Btn>
    <Btn kind='primary' onClick={()=>setCam(true)} disabled={!ready} title={ready?'Take a photo with the camera':noConsent}><Camera size={15}/>Take photo</Btn></div>}
  </div>
  {consent?<p className='flex flex-wrap items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-2.5 text-[13px] text-green-800'><ShieldCheck size={16}/>
    Photo consent given on {fmtDate(dayOf(consent.signedAt))}{consent.signedBy?` by ${consent.signedBy}`:''}{consent.expiresAt?` · valid until ${fmtDate(consent.expiresAt.slice(0,10))}`:''}</p>
   :<div className='rounded-xl border border-amber-200 bg-amber-50 p-4 text-[13.5px] text-amber-900'>
    <p className='flex items-center gap-2 font-semibold'><ShieldAlert size={17}/>{name||'This client'} has not given photo consent yet</p>
    <p className='mt-1 text-amber-800'>Photos can be taken or added once the client agrees to them. {data.canRecordConsent?'Record the consent when the client agrees.':'Ask the front desk or an admin to record the client’s photo consent.'}</p>
    <div className='mt-3 flex flex-wrap gap-2'>{data.canRecordConsent&&<Btn kind='primary' onClick={()=>setConsentDlg(true)}><ShieldCheck size={15}/>Record photo consent</Btn>}<Btn onClick={()=>void reload()}><RefreshCw size={15}/>Check again</Btn></div></div>}
  {error&&<p role='alert' className='rounded-lg bg-red-50 p-3 text-[13px] text-red-700'>{error}</p>}
  {groups.length?groups.map(([day,list])=><section key={day} aria-label={fmtDate(day)}>
    <h3 className='mb-2 text-[12px] font-semibold uppercase tracking-[.12em] text-slate-500'>{fmtDate(day)} <span className='font-normal normal-case tracking-normal text-slate-400'>· {list.length} photo{list.length===1?'':'s'}</span></h3>
    <ul className='grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5'>{list.map(p=><li key={p.id}>
     <button type='button' onClick={()=>setView(photos.indexOf(p))} aria-label={`Open ${p.fileName}`} className='group relative block aspect-square w-full overflow-hidden rounded-xl bg-slate-200 outline-none ring-[#1976D2] focus-visible:ring-2'>
      <img src={photoUrl(p.id)} alt={[p.category,p.treatment,p.fileName].filter(Boolean).join(' · ')} loading='lazy' className='h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]'/>
      {p.category&&<span className='absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-slate-800'>{p.category}</span>}
      <span className='absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2.5 pb-2 pt-6 text-left text-[11.5px] leading-tight text-white'>
       <span className='block font-medium'>{timeOf(p.created_at)}{p.treatment?` · ${p.treatment}`:''}</span>{p.uploadedBy&&<span className='block truncate opacity-80'>{p.uploadedBy}</span>}</span>
     </button></li>)}</ul></section>)
   :<div className='rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center'>
    <Images size={30} className='mx-auto text-slate-300'/><p className='mt-3 text-[14px] font-medium text-slate-700'>No images yet</p>
    <p className='mt-1 text-[13px] text-slate-500'>{ready?'Take a photo during the treatment, or upload one from this computer.':data.canAdd?'Once the client’s photo consent is recorded, photos can be taken here.':'Photos taken during treatments show here.'}</p>
    {ready&&<div className='mt-4 flex justify-center gap-2'><Btn onClick={()=>pickRef.current?.click()}><ImagePlus size={15}/>Upload</Btn><Btn kind='primary' onClick={()=>setCam(true)}><Camera size={15}/>Take photo</Btn></div>}</div>}
  <input ref={pickRef} type='file' accept='image/jpeg,image/png,image/webp' multiple hidden onChange={e=>pick(e.target.files)}/>
  <input ref={shootRef} type='file' accept='image/*' capture='environment' hidden onChange={e=>pick(e.target.files)}/>
  {cam&&<CameraDialog patientId={patientId} name={name} start={start} onSaved={changed} onClose={closeCam} onFallback={()=>shootRef.current?.click()}/>}
  {files&&<UploadDialog patientId={patientId} name={name} files={files} start={start} onSaved={changed} onClose={closeFiles}/>}
  {consentDlg&&<ConsentDialog patientId={patientId} name={name} onDone={()=>{setConsentDlg(false);changed();}} onClose={closeConsent}/>}
  {view!==null&&<Viewer photos={photos} index={view} setIndex={setView} canRemove={canRemove} onRemoved={changed} onClose={closeView}/>}
 </div>;
}
