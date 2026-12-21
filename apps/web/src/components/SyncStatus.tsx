'use client';
// The status light in the top bar: whether the host server can be reached, when everything was last exchanged, what still
// waits to be sent, and Sync now. The work itself never waits for any of this.
import React,{createContext,useCallback,useContext,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {AlertTriangle,Cloud,CloudOff,HardDrive,Loader2,RefreshCw,Server} from 'lucide-react';
import {api,forgetRecent} from '@/lib/api';
import {useAuth} from './AuthProvider';
import {useToast} from './ui';

export type SyncState={role:'off'|'host'|'device';online:boolean;busy:boolean;reason:string;detail:string;lastSync:string|null;pending:number;failed:number;conflicts:number;phase:''|'upload'|'fill';progress:{text:string;percent:number}|null;hostName:string;deviceName:string;code:string;daysLeft:number|null;warnDays:number;stamp:number;lead:boolean};
const C=createContext<{s:SyncState|null;reload:()=>Promise<void>}>({s:null,reload:async()=>{}});
export const useSync=()=>useContext(C);
export const agoText=(v:any)=>{if(!v)return 'never';const s=Math.max(0,Math.floor((Date.now()-new Date(v).getTime())/1000));return s<45?'just now':s<3600?`${Math.max(1,Math.round(s/60))} min ago`:s<86400?`${Math.round(s/3600)} h ago`:`${Math.round(s/86400)} days ago`;};

export function SyncProvider({children}:{children:React.ReactNode}){
 const {user}=useAuth();const who=user?.id;const [s,setS]=useState<SyncState|null>(null);const stamp=useRef(0);
 const reload=useCallback(async()=>{try{const n=await api<SyncState>('/sync/status',{signal:AbortSignal.timeout(8000)} as RequestInit);setS(n);
  // something came in from another computer: the open lists read their rows again
  if(stamp.current&&n.stamp!==stamp.current){forgetRecent();window.dispatchEvent(new Event('revere:online'));}stamp.current=n.stamp;}catch{}},[]);
 useEffect(()=>{if(!who){setS(null);return;}reload();const run=()=>{if(document.visibilityState!=='hidden')reload();};const t=setInterval(run,5000);window.addEventListener('focus',run);window.addEventListener('revere:saved',run);
  return()=>{clearInterval(t);window.removeEventListener('focus',run);window.removeEventListener('revere:saved',run);};},[reload,who]);
 return <C.Provider value={{s,reload}}>{children}</C.Provider>;
}
/** short words and colour for the state this computer is in */
export function describe(s:SyncState){
 if(s.role==='off')return {label:'This computer',tone:'idle',Icon:HardDrive,line:'This computer works on its own. Everything is saved here.'} as const;
 if(s.role==='host')return {label:'Host',tone:'ok',Icon:Server,line:'This is the host server. The clinic’s computers sync with it.'} as const;
 if(s.phase)return {label:`${s.progress?.percent||0}%`,tone:'busy',Icon:Loader2,line:s.progress?.text||'Getting ready'} as const;
 if(!s.online)return {label:s.pending?`Offline · ${s.pending}`:'Offline',tone:'off',Icon:CloudOff,line:s.reason==='internet'?'There is no internet. You can go on working: everything is saved on this computer and is sent when the internet is back.':s.reason==='refused'||s.reason==='version'?s.detail:'The host server cannot be reached. You can go on working: everything is saved on this computer and is sent when the server is back.'} as const;
 if(s.failed)return {label:`${s.failed} not sent`,tone:'bad',Icon:AlertTriangle,line:`${s.failed} change${s.failed===1?'':'s'} could not be sent. The others go on. See the error log.`} as const;
 if(s.busy||s.pending)return {label:s.pending?`Syncing · ${s.pending}`:'Syncing',tone:'busy',Icon:Loader2,line:'Sending and receiving changes.'} as const;
 return {label:'Online',tone:'ok',Icon:Cloud,line:'Everything on this computer is also on the host server.'} as const;
}
const TONE:Record<string,string>={ok:'border-emerald-200 bg-emerald-50 text-emerald-800',busy:'border-sky-200 bg-sky-50 text-sky-800',off:'border-amber-300 bg-amber-50 text-amber-900',bad:'border-red-200 bg-red-50 text-red-700',idle:'border-slate-200 bg-slate-50 text-slate-600'};

export function SyncNowButton({className='',onDone}:{className?:string;onDone?:()=>void}){
 const {reload}=useSync();const toast=useToast();const [busy,setBusy]=useState(false);
 const go=async()=>{setBusy(true);try{const r=await api<any>('/sync/now',{method:'POST',body:'{}'});toast.push(r.ok?'ok':'info',r.message||'Everything is up to date.');}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);await reload();onDone?.();}};
 return <button type='button' onClick={go} disabled={busy} className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#1565C0] px-4 py-2 text-[13.5px] font-semibold text-white hover:bg-[#0F56A8] disabled:opacity-60 ${className}`}><RefreshCw size={15} className={busy?'animate-spin':''}/>{busy?'Syncing…':'Sync now'}</button>;
}
export function SyncBadge(){
 const {s}=useSync();const [open,setOpen]=useState(false);const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;const off=(e:MouseEvent)=>{if(ref.current&&!ref.current.contains(e.target as Node))setOpen(false);};const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};
  document.addEventListener('mousedown',off);document.addEventListener('keydown',esc);return()=>{document.removeEventListener('mousedown',off);document.removeEventListener('keydown',esc);};},[open]);
 if(!s)return null;const d=describe(s);const I=d.Icon;const short=s.daysLeft!==null&&s.daysLeft<=s.warnDays;
 return <div ref={ref} className='relative'>
  <button type='button' onClick={()=>setOpen(o=>!o)} aria-haspopup='dialog' aria-expanded={open} aria-label={`Sync: ${d.label}`} title={d.line} className={`relative h-9 items-center gap-1.5 rounded-full border px-2 text-[12.5px] sm:px-2.5 ${s.role==='off'?'hidden sm:inline-flex':'inline-flex'} font-semibold transition hover:brightness-95 ${TONE[d.tone]}`}>
   <I size={15} aria-hidden className={d.Icon===Loader2?'animate-spin':''}/><span className={s.role==='off'?'hidden 2xl:inline':'hidden lg:inline'}>{d.label}</span>{s.lead&&s.conflicts>0&&<span className='absolute -right-1.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-amber-500 px-1 text-[10.5px] text-white sm:static' title={`${s.conflicts} to check`}>{s.conflicts}</span>}</button>
  {open&&<div role='dialog' aria-label='Sync' className='fixed inset-x-3 top-[calc(var(--shell-top,56px)+6px)] z-50 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[330px]'>
   <p className='flex items-center gap-2 text-[15px] font-semibold text-slate-900'><span className={`grid h-7 w-7 place-items-center rounded-lg border ${TONE[d.tone]}`}><I size={15} aria-hidden className={d.Icon===Loader2?'animate-spin':''}/></span>{s.role==='off'?'Working on its own':s.role==='host'?'Host server':s.online?s.phase?'Getting ready':'Online':'Offline'}</p>
   <p className='mt-2 text-[13px] leading-relaxed text-slate-600'>{d.line}</p>
   {short&&<p className='mt-2 rounded-lg bg-red-50 px-3 py-2 text-[12.5px] font-medium text-red-700'>{s.daysLeft===0?'Connect to the internet today.':`Connect to the internet within ${s.daysLeft} day${s.daysLeft===1?'':'s'}.`} After that this computer locks until it has reached the host server once.</p>}
   {s.role!=='off'&&<dl className='mt-3 divide-y divide-slate-100 rounded-xl border border-slate-100 text-[13px]'>
    {([...(s.role==='device'?[['Last sync',agoText(s.lastSync)],['Waiting to be sent',s.pending],...(s.failed?[['Could not be sent',s.failed]]:[])]:[]),...(s.lead?[['Conflicts to check',s.conflicts]]:[]),...(s.role==='device'?[['This computer',`${s.deviceName} (${s.code})`]]:[])] as [string,any][]).map(([k,v])=><div key={k} className='flex items-center justify-between gap-3 px-3 py-2'><dt className='text-slate-500'>{k}</dt><dd className='truncate font-semibold tabular-nums text-slate-800'>{v}</dd></div>)}</dl>}
   <div className='mt-3 flex items-center gap-2'>{s.role==='device'&&<SyncNowButton className='flex-1'/>}{s.lead&&<Link href='/setup/sync' onClick={()=>setOpen(false)} className='inline-flex flex-1 items-center justify-center rounded-xl border border-slate-200 px-4 py-2 text-[13.5px] font-semibold text-slate-700 hover:bg-slate-50'>{s.role==='off'?'Set up sync':'Sync page'}</Link>}</div>
  </div>}</div>;
}
