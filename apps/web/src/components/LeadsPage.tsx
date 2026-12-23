'use client';
// Leads (Pabau-style): List or Board of every lead, with tabs, quick filters, saved views, chosen
// columns, bulk edit, export and a New lead form. Data comes from the clinic database.
import React,{useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import Link from 'next/link';
import {ArrowDownUp,ArrowRightLeft,CalendarDays,Check,ChevronDown,ChevronLeft,ChevronRight,ChevronUp,Filter,Info,Mail,MoreHorizontal,Pencil,Phone,Plus,Search,Share2,Trash2,User,X} from 'lucide-react';
import {api} from '@/lib/api';
import {downloadCsv,pretty} from '@/lib/format';
import {useMeta,Row} from '@/lib/meta';
import {useAuth} from './AuthProvider';
import {useToast} from './ui';

const OPEN=['new','assigned','contacted','interested','follow_up','appointment_booked','visited','consultation_completed','offered'];
const LOST=['lost','not_interested','no_response','cancelled'];
const STAGES=[...OPEN,'converted',...LOST];
type Col={key:string;label:string;icon:React.ComponentType<{size?:number;className?:string}>;sort?:string;hint:string};
const COLS:Col[]=[
 {key:'name',label:'Lead Name',icon:User,sort:'name',hint:'Who the lead is. Click the name to open the lead.'},
 {key:'phone',label:'Lead Phone',icon:Phone,sort:'phone',hint:'Click to call.'},
 {key:'email',label:'Lead Email',icon:Mail,sort:'email',hint:'Click to email.'},
 {key:'owner',label:'Lead Owner',icon:User,sort:'owner',hint:'The agent looking after this lead.'},
 {key:'source',label:'Lead Source',icon:Share2,sort:'source',hint:'Where the lead came from.'},
 {key:'status',label:'Lead Stage',icon:ArrowDownUp,sort:'status',hint:'Where the lead is on the way to a sale.'},
 {key:'interestedService',label:'Interested In',icon:Info,hint:'Services the lead asked about.'},
 {key:'priority',label:'Priority',icon:Info,sort:'priority',hint:'How urgent the lead is.'},
 {key:'nextFollowUp',label:'Next Follow-up',icon:CalendarDays,sort:'nextFollowUp',hint:'When the next call is due.'},
 {key:'campaign',label:'Campaign',icon:Share2,sort:'campaign',hint:'The ad or campaign that brought the lead.'},
 {key:'leadCode',label:'Lead ID',icon:Info,sort:'leadCode',hint:'The lead number.'},
 {key:'created_at',label:'Lead Created',icon:CalendarDays,sort:'created_at',hint:'When the lead came in.'}];
const DEFAULT_COLS=['name','phone','email','owner','source','status','created_at'];
const SORTS:[string,string][]=[['created_at','Lead Created'],['name','Lead Name'],['owner','Lead Owner'],['source','Lead Source'],['status','Lead Stage'],['nextFollowUp','Next Follow-up'],['priority','Priority']];
const RANGES:[string,string][]=[['all','All time'],['today','Today'],['7d','Last 7 days'],['30d','Last 30 days'],['month','This month'],['90d','Last 90 days'],['year','This year'],['custom','Custom dates']];
type State={tab:string;q:string;group:string;stage:string;owner:string;source:string;range:string;from:string;to:string;priority:string;service:string;campaign:string;follow:string;sort:string;dir:'asc'|'desc'};
const START:State={tab:'all',q:'',group:'all',stage:'',owner:'',source:'',range:'all',from:'',to:'',priority:'',service:'',campaign:'',follow:'',sort:'created_at',dir:'desc'};
const ini=(s:string)=>String(s||'?').replace(/^dr\.?\s+/i,'').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const ymd=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const dt=(s?:string)=>{if(!s)return '';const d=new Date(s);return isNaN(+d)?String(s):d.toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});};
const STAGE_TONE=(s:string)=>s==='converted'?'bg-green-50 text-green-700':LOST.includes(s)?'bg-slate-100 text-slate-600':s==='new'?'bg-[#EEF5FD] text-[#1E6FB8]':'bg-amber-50 text-amber-800';

// Phones and tablets cannot drag a board card, so each card has a Move button that lists the stages. On a phone the list
// comes up from the bottom of the screen; on a tablet it opens by the button. A lead never goes back to New, and Converted
// needs a paid invoice, so that line opens the lead's own page.
function StageMenu({lead,btn,onPick,onClose}:{lead:Row;btn:HTMLElement;onPick:(stage:string)=>void;onClose:()=>void}){
 const ref=useRef<HTMLDivElement>(null);const [phone]=useState(()=>window.innerWidth<640);
 const cur=LOST.includes(lead.status)?'lost':lead.status;
 const items=[...(cur==='new'?['new']:[]),...OPEN.filter(s=>s!=='new'),'converted','lost'];
 const shut=()=>{onClose();btn.focus();};
 // tablet: under the button, its right edge on the button's, kept 8px inside the screen; above it when only that side has
 // room; when neither side has room for the whole list, on the side with more room, and the list scrolls
 useLayoutEffect(()=>{const el=ref.current;if(!el||phone)return;const z=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--z'))||1;
  const b=btn.getBoundingClientRect(),W=window.innerWidth,H=window.innerHeight,w=el.offsetWidth*z,h=el.offsetHeight*z;
  const below=H-8-(b.bottom+4),above=b.top-4-8;let top=b.bottom+4,most=0;
  if(h>below){if(h<=above)top=b.top-4-h;else if(above>below){most=above;top=8;}else most=below;}
  const left=Math.min(Math.max(8,b.right-w),W-w-8);if(most)el.style.maxHeight=`${most/z}px`;
  el.style.left=`${left/z}px`;el.style.top=`${top/z}px`;el.style.visibility='visible';},[btn,phone]);
 useEffect(()=>{const el=ref.current;(el?.querySelector('[aria-current=true]') as HTMLElement|null||el?.querySelector('[role=menuitem]') as HTMLElement|null)?.focus();
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();shut();return;}
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const all=[...(el?.querySelectorAll('[role=menuitem]')||[])] as HTMLElement[];const i=all.indexOf(document.activeElement as HTMLElement);all[(i+(e.key==='ArrowDown'?1:all.length-1))%all.length]?.focus();}};
  // a tablet's menu stays by its button, so it closes when the board scrolls under it
  const scroll=(e:Event)=>{if(!phone&&!el?.contains(e.target as Node))onClose();};
  window.addEventListener('keydown',key);window.addEventListener('scroll',scroll,true);window.addEventListener('resize',onClose);
  return()=>{window.removeEventListener('keydown',key);window.removeEventListener('scroll',scroll,true);window.removeEventListener('resize',onClose);};},[]);
 const line='flex w-full items-center gap-2.5 px-4 text-left text-[14.5px] outline-none focus-visible:bg-slate-100';
 return createPortal(<>
  <div className={`fixed inset-0 z-[60] ${phone?'bg-slate-900/40':''}`} onClick={shut}/>
  <div ref={ref} role='menu' aria-label={`Move ${lead.payload.name} to`} style={phone?undefined:{visibility:'hidden'}}
   className={phone?'fixed inset-x-0 bottom-0 z-[61] max-h-[calc(80dvh/var(--z))] overflow-y-auto rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl':'fixed z-[61] max-h-[calc(70vh/var(--z))] w-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl'}>
   {phone&&<><span aria-hidden className='mx-auto mt-2 block h-1 w-9 rounded-full bg-slate-300'/>
    <div className='flex items-center px-4 pb-2 pt-2.5'><div className='min-w-0'><p className='truncate text-[12.5px] text-slate-500'>Move {lead.payload.name} to</p><p className='text-[16px] font-semibold text-slate-900'>Choose a stage</p></div>
     <button type='button' aria-label='Close' onClick={shut} className='ml-auto grid h-10 w-10 place-items-center rounded-lg text-slate-500 hover:bg-slate-100'><X size={18}/></button></div></>}
   {items.map(s=>{const here=s===cur;const h=phone?'h-12 border-t border-slate-100':'h-10';
    if(s==='converted'&&!here)return <Link key={s} role='menuitem' href={`/leads/view?id=${lead.id}`} className={`${line} ${h} text-slate-500 hover:bg-slate-50`}>Converted<span className='ml-auto text-[12px]'>Open the lead to convert</span></Link>;
    return <button key={s} type='button' role='menuitem' aria-current={here?true:undefined} onClick={()=>{if(here)shut();else{onClose();onPick(s);}}}
     className={`${line} ${h} ${here?'bg-[#EEF5FD] font-semibold text-[#1976D2]':s==='lost'?'text-red-600 hover:bg-red-50':'text-slate-800 hover:bg-slate-50'}`}>
     <span className='capitalize'>{pretty(s)}</span>{here&&<><span className='ml-auto text-[12px] font-medium'>Now here</span><Check size={16}/></>}</button>;})}
  </div></>,document.body);
}

export default function LeadsPage(){
 const meta=useMeta();const {user,savePrefs}=useAuth();const toast=useToast();
 const [rows,setRows]=useState<Row[]|null>(null);const [err,setErr]=useState('');const [lm,setLm]=useState<{owners:string[];services:string[];campaigns:string[];canAssign:boolean;canCreate:boolean;canExport:boolean}|null>(null);
 const [st,setSt]=useState<State>(START);const set=(p:Partial<State>)=>{setSt(s=>({...s,...p}));setPage(1);};
 const [view,setView]=useState<'list'|'board'>('list');const [page,setPage]=useState(1);const [per,setPer]=useState(50);const [sel,setSel]=useState<Set<string>>(new Set());
 const [drop,setDrop]=useState('');const [modal,setModal]=useState<''|'new'|'cols'|'bulk'|'filters'|'save'|'quick'>('');const [qf,setQf]=useState<string[]>([]);
 useEffect(()=>{if(new URLSearchParams(window.location.search).get('new')==='1'){setForm({source:'Manual',priority:'medium',owner:''});setModal('new');window.history.replaceState(null,'','/leads');}},[]);
const [busy,setBusy]=useState(false);const [form,setForm]=useState<Record<string,string>>({});const [dragId,setDragId]=useState('');const [mv,setMv]=useState<{id:string;btn:HTMLElement}|null>(null);
 const load=useCallback(async()=>{try{const r=await api<any>('/modules/leads?limit=1000');setRows((r.data||[]).filter((x:Row)=>x.status!=='archived'));setErr('');}catch(e:any){setErr(e.message);}},[]);
 useEffect(()=>{load();api<any>('/system/leads/meta').then(setLm).catch(()=>{});},[load]);
 useEffect(()=>{if(!drop)return;const c=()=>setDrop('');window.addEventListener('click',c);return()=>window.removeEventListener('click',c);},[drop]);
 useEffect(()=>{if(!modal)return;const k=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!busy)setModal('');};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[modal,busy]);
 const prefs=(user?.preferences||{}) as any;const cols:string[]=(Array.isArray(prefs.leadColumns)&&prefs.leadColumns.length?prefs.leadColumns:DEFAULT_COLS).filter((k:string)=>COLS.some(c=>c.key===k));
 const QF:[string,string][]=[['stage','Lead stage'],['owner','Lead owner'],['source','Lead source'],['priority','Priority'],['service','Interested service'],['campaign','Campaign'],['follow','Follow-up']];
 const quick:string[]=Array.isArray(prefs.leadQuickFilters)?prefs.leadQuickFilters.filter((k:string)=>QF.some(q=>q[0]===k)):['stage','owner','source'];
 const views:{name:string;state:State}[]=Array.isArray(prefs.leadViews)?prefs.leadViews:[];
 const sources:string[]=meta.optionsFor('leads','source',meta.resources.leads?.fields.find(f=>f.key==='source')?.options||[]);
 const me=String(user?.name||'').trim().toLowerCase();const now=new Date().toISOString();
 const attention=(r:Row)=>OPEN.includes(r.status)&&((!!r.payload.nextFollowUp&&String(r.payload.nextFollowUp)<now.slice(0,16))||(['new','assigned'].includes(r.status)&&!r.payload.lastContactedAt&&Date.now()-Date.parse(r.created_at)>864e5));
 const inRange=(r:Row)=>{if(st.range==='all')return true;const d=r.created_at.slice(0,10);const t=new Date();const back=(n:number)=>ymd(new Date(Date.now()-n*864e5));
  const [f,to]=st.range==='today'?[ymd(t),ymd(t)]:st.range==='7d'?[back(7),ymd(t)]:st.range==='30d'?[back(30),ymd(t)]:st.range==='90d'?[back(90),ymd(t)]:st.range==='month'?[ymd(t).slice(0,8)+'01',ymd(t)]:st.range==='year'?[ymd(t).slice(0,5)+'01-01',ymd(t)]:[st.from||'0000',st.to||'9999'];return d>=f&&d<=to;};
 const tabbed=useCallback((r:Row,tab:string)=>tab==='mine'?String(r.payload.owner||'').trim().toLowerCase()===me:tab==='unassigned'?!String(r.payload.owner||'').trim():tab==='attention'?attention(r):true,[me]);// eslint-disable-line react-hooks/exhaustive-deps
 const filtered=useMemo(()=>{if(!rows)return [];const q=st.q.trim().toLowerCase();
  const out=rows.filter(r=>{const p=r.payload;if(!tabbed(r,st.tab))return false;
   if(q&&!`${p.name} ${p.phone} ${p.email} ${p.leadCode} ${p.campaign}`.toLowerCase().includes(q))return false;
   if(st.group==='open'&&!OPEN.includes(r.status))return false;if(st.group==='won'&&r.status!=='converted')return false;if(st.group==='lost'&&!LOST.includes(r.status))return false;
   if(st.stage&&r.status!==st.stage)return false;if(st.owner==='__none'?!!String(p.owner||'').trim():st.owner&&p.owner!==st.owner)return false;if(st.source&&p.source!==st.source)return false;
   if(st.priority&&p.priority!==st.priority)return false;if(st.campaign&&p.campaign!==st.campaign)return false;if(st.service&&!(Array.isArray(p.interestedService)?p.interestedService:[p.interestedService]).includes(st.service))return false;
   if(st.follow){const f=String(p.nextFollowUp||'');if(st.follow==='none'&&f)return false;if(st.follow==='overdue'&&!(f&&f<now.slice(0,16)))return false;if(st.follow==='today'&&f.slice(0,10)!==ymd(new Date()))return false;}
   return inRange(r);});
  const v=(r:Row)=>st.sort==='created_at'?r.created_at:st.sort==='status'?String(STAGES.indexOf(r.status)).padStart(2,'0'):st.sort==='priority'?String(['high','medium','low',''].indexOf(String(r.payload.priority||''))):String(r.payload[st.sort]??'');
  return out.sort((a,b)=>{const c=v(a).localeCompare(v(b),undefined,{numeric:true});return st.dir==='asc'?c:-c;});},[rows,st,tabbed]);// eslint-disable-line react-hooks/exhaustive-deps
 const pages=Math.max(1,Math.ceil(filtered.length/per));const cur=Math.min(page,pages);const shown=filtered.slice((cur-1)*per,cur*per);
 const counts={all:rows?.length||0,mine:(rows||[]).filter(r=>tabbed(r,'mine')).length,unassigned:(rows||[]).filter(r=>tabbed(r,'unassigned')).length,attention:(rows||[]).filter(r=>tabbed(r,'attention')).length};
 const active=[st.group!=='all',!!st.stage,!!st.owner,!!st.source,st.range!=='all',!!st.priority,!!st.service,!!st.campaign,!!st.follow,!!st.q].filter(Boolean).length;
 const advCount=[st.priority,st.service,st.campaign,st.follow].filter(Boolean).length;
 const toggleSort=(k:string)=>set({sort:k,dir:st.sort===k?(st.dir==='desc'?'asc':'desc'):(['created_at','nextFollowUp','priority'].includes(k)?'desc':'asc')});
 const allOnPage=shown.length>0&&shown.every(r=>sel.has(r.id));
 const pick=(id:string)=>setSel(s=>{const n=new Set(s);n.has(id)?n.delete(id):n.add(id);return n;});
 const exportCsv=()=>{setDrop('');const list=sel.size?filtered.filter(r=>sel.has(r.id)):filtered;downloadCsv(`leads-${ymd(new Date())}.csv`,COLS.filter(c=>cols.includes(c.key)).map(c=>({key:c.key,label:c.label})),list.map(r=>Object.fromEntries(cols.map(k=>[k,k==='created_at'?dt(r.created_at):k==='status'?pretty(r.status):Array.isArray(r.payload[k])?r.payload[k].join('; '):r.payload[k]??'']))));toast.push('ok',`${list.length} lead${list.length===1?'':'s'} exported`);};
 const run=async(fn:()=>Promise<any>,ok:string)=>{setBusy(true);try{await fn();toast.push('ok',ok);setModal('');setSel(new Set());await load();}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const moveTo=async(id:string,stage:string)=>{const r=rows?.find(x=>x.id===id);if(!r||r.status===stage)return;
  if(stage==='converted'){toast.push('err','Converting needs a paid invoice. Open the lead and use Convert.');return;}if(stage==='new'){toast.push('err','A lead cannot go back to New.');return;}
  await run(()=>api(`/modules/leads/${id}/actions/change_stage`,{method:'POST',body:JSON.stringify({stage})}),`${r.payload.name} moved to ${pretty(stage)}`);};
 const cell=(r:Row,k:string)=>{const p=r.payload;switch(k){
  case 'name':return <span className='flex items-center gap-3'><span className='grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#EEF3F8] text-[11.5px] font-semibold text-slate-600'>{ini(p.name)}</span><Link href={`/leads/view?id=${r.id}`} className='truncate text-[15px] font-medium text-slate-900 underline decoration-slate-300 decoration-dashed underline-offset-4 hover:text-[#1976D2]'>{p.name}</Link></span>;
  case 'phone':return p.phone?<a href={`tel:${p.phone}`} className='inline-flex rounded-full bg-[#EEF3F8] px-4 py-1.5 text-[14px] text-slate-800 hover:bg-[#E3ECF5]'>{p.phone}</a>:<span className='text-slate-400'>—</span>;
  case 'email':return p.email?<a href={`mailto:${p.email}`} className='truncate text-[14.5px] text-slate-700 hover:text-[#1976D2]'>{p.email}</a>:<span className='text-slate-400'>—</span>;
  case 'owner':return p.owner?<span className='flex items-center gap-2.5'><span className='grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#EEF3F8] text-[11px] font-semibold text-slate-600'>{ini(p.owner)}</span><span className='truncate text-[14.5px]'>{p.owner}</span></span>:<span className='text-[14px] text-slate-400'>Unassigned</span>;
  case 'source':return <span className='text-[14.5px] text-slate-700'>{p.source||'None'}</span>;
  case 'status':return <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold capitalize ${STAGE_TONE(r.status)}`}>{pretty(r.status)}</span>;
  case 'interestedService':return <span className='truncate text-[14px] text-slate-700'>{(Array.isArray(p.interestedService)?p.interestedService:[p.interestedService]).filter(Boolean).join(', ')||'—'}</span>;
  case 'priority':return p.priority?<span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold capitalize ${p.priority==='high'?'bg-red-50 text-red-700':p.priority==='medium'?'bg-amber-50 text-amber-800':'bg-slate-100 text-slate-600'}`}>{p.priority}</span>:<span className='text-slate-400'>—</span>;
  case 'nextFollowUp':return <span className={`text-[14px] ${p.nextFollowUp&&String(p.nextFollowUp)<now.slice(0,16)&&OPEN.includes(r.status)?'font-medium text-red-600':'text-slate-700'}`}>{dt(p.nextFollowUp)||'—'}</span>;
  case 'created_at':return <span className='text-[14px] text-slate-600'>{dt(r.created_at)}</span>;
  default:return <span className='truncate text-[14px] text-slate-700'>{String(p[k]??'')||'—'}</span>;}};
 const Pill=({id,label,value,children,w=240}:{id:string;label:React.ReactNode;value?:boolean;children:React.ReactNode;w?:number})=><div className='relative'><button type='button' aria-haspopup='menu' aria-expanded={drop===id} onClick={e=>{e.stopPropagation();setDrop(d=>d===id?'':id);}} className={`inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-[14.5px] ${value?'border-[#1976D2] bg-[#EEF5FD] font-medium text-[#1565C0]':'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'}`}>{label}<ChevronDown size={15} className='text-slate-500'/></button>
  {drop===id&&<div role='menu' onClick={e=>e.stopPropagation()} className='absolute left-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl' style={{width:w}}>{children}</div>}</div>;
 const Opt=({on,onClick,children}:{on:boolean;onClick:()=>void;children:React.ReactNode})=><button type='button' role='menuitemradio' aria-checked={on} onClick={()=>{onClick();setDrop('');}} className={`flex w-full items-center justify-between px-4 py-2 text-left text-[14px] hover:bg-slate-50 ${on?'font-semibold text-[#1565C0]':'text-slate-700'}`}>{children}{on&&<span className='h-2 w-2 rounded-full bg-[#1976D2]'/>}</button>;
 const field='h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-[14.5px] outline-none focus:border-[#1976D2] focus:ring-2 focus:ring-[#1976D2]/15';
 const tabs:[string,string,number][]=[['all','All leads',counts.all],['mine','My leads',counts.mine],['unassigned','Unassigned',counts.unassigned],['attention','Needs attention',counts.attention]];

 return <div className='-mx-1'>
  <div className='mb-3 flex flex-wrap items-center gap-3'>
   <h2 className='flex items-baseline gap-2 text-[26px] font-semibold text-slate-900'>Leads <span className='text-[14px] font-normal text-slate-500'>{filtered.length} lead{filtered.length===1?'':'s'}{filtered.length!==counts.all?` of ${counts.all}`:''}</span></h2>
   <div className='ml-auto flex flex-wrap items-center gap-2'>
    <div className='inline-flex rounded-xl bg-[#EEF3F8] p-1' role='tablist' aria-label='View'>{(['board','list'] as const).map(v=><button key={v} type='button' role='tab' aria-selected={view===v} onClick={()=>setView(v)} className={`rounded-lg px-5 py-2 text-[14.5px] font-medium capitalize ${view===v?'bg-white text-slate-900 shadow-sm':'text-slate-600'}`}>{v}</button>)}</div>
    {view==='list'&&<button type='button' onClick={()=>setModal('cols')} className='h-11 rounded-full border border-slate-200 bg-white px-5 text-[14.5px] font-medium text-slate-800 hover:bg-slate-50'>Edit Columns</button>}
    <div className='relative'><button type='button' aria-label='More' aria-haspopup='menu' aria-expanded={drop==='more'} onClick={e=>{e.stopPropagation();setDrop(d=>d==='more'?'':'more');}} className='grid h-11 w-11 place-items-center rounded-full text-slate-600 hover:bg-white'><MoreHorizontal size={19}/></button>
     {drop==='more'&&<div role='menu' onClick={e=>e.stopPropagation()} className='absolute right-0 top-full z-30 mt-1 w-64 rounded-xl border border-slate-200 bg-white py-1 shadow-xl'>
      {lm?.canExport!==false&&<button type='button' role='menuitem' onClick={exportCsv} className='block w-full px-4 py-2.5 text-left text-[14px] hover:bg-slate-50'>Export {sel.size?`${sel.size} selected`:`${filtered.length} lead${filtered.length===1?"":"s"}`} (CSV)</button>}
      {meta.can('leads','create')&&<Link role='menuitem' href='/module/leads/lead-list?import=1' className='block px-4 py-2.5 text-[14px] hover:bg-slate-50'>Import leads from Excel</Link>}
      {['clinic_admin','branch_manager','marketing_manager','super_admin'].includes(String(user?.role))&&<button type='button' role='menuitem' onClick={()=>{setDrop('');run(()=>api('/modules/leads/actions/distribute',{method:'POST',body:'{}'}),'Unassigned leads distributed to agents');}} className='block w-full px-4 py-2.5 text-left text-[14px] hover:bg-slate-50'>Distribute unassigned leads</button>}
      <Link role='menuitem' href='/module/leads/follow-ups' className='block px-4 py-2.5 text-[14px] hover:bg-slate-50'>Follow-ups</Link>
      <button type='button' role='menuitem' onClick={()=>{setDrop('');load();}} className='block w-full border-t border-slate-100 px-4 py-2.5 text-left text-[14px] hover:bg-slate-50'>Refresh</button></div>}</div>
    {(lm?.canCreate??meta.can('leads','create'))&&<button type='button' onClick={()=>{setForm({source:'Manual',priority:'medium',owner:''});setModal('new');}} className='inline-flex h-11 items-center gap-2 rounded-xl bg-[#1976D2] px-5 text-[15px] font-semibold text-white hover:brightness-110'><Plus size={17}/> New lead</button>}
   </div>
  </div>
  <div className='mb-3 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-slate-200'>
   {tabs.map(([k,l,n])=><button key={k} type='button' aria-current={st.tab===k?'page':undefined} onClick={()=>set({tab:k})} className={`-mb-px inline-flex items-center gap-2 border-b-2 pb-2.5 pt-1 text-[14.5px] ${st.tab===k?'border-[#0F1E3D] font-semibold text-slate-900':'border-transparent text-slate-600 hover:text-slate-900'}`}>{k==='attention'&&<span className={`h-2 w-2 rounded-full ${n?'bg-amber-500':'bg-slate-300'}`}/>}{l}<span className='text-[12px] text-slate-400'>{n}</span></button>)}
   <div className='relative ml-auto flex items-center gap-1 pb-1.5'>
    <button type='button' aria-haspopup='menu' aria-expanded={drop==='views'} onClick={e=>{e.stopPropagation();setDrop(d=>d==='views'?'':'views');}} className='rounded-lg px-3 py-1.5 text-[14.5px] text-slate-700 hover:bg-white'>All views{views.length?` (${views.length})`:''}</button>
    <button type='button' aria-label='Save this view' title='Save the current filters as a view' onClick={()=>{setForm({viewName:''});setModal('save');}} className='grid h-8 w-8 place-items-center rounded-lg text-slate-600 hover:bg-white'><Plus size={17}/></button>
    {drop==='views'&&<div role='menu' onClick={e=>e.stopPropagation()} className='absolute right-0 top-full z-30 mt-1 w-72 rounded-xl border border-slate-200 bg-white py-1 shadow-xl'>
     <Opt on={active===0&&st.tab==='all'} onClick={()=>{setSt(START);setPage(1);}}>All leads (default)</Opt>
     {views.map((v,i)=><div key={v.name} className='flex items-center'><button type='button' role='menuitem' onClick={()=>{setSt({...START,...v.state});setPage(1);setDrop('');}} className='flex-1 truncate px-4 py-2 text-left text-[14px] text-slate-700 hover:bg-slate-50'>{v.name}</button><button type='button' aria-label={`Delete view ${v.name}`} onClick={()=>{savePrefs({leadViews:views.filter((_,j)=>j!==i)});toast.push('ok',`View “${v.name}” deleted`);}} className='mr-2 grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600'><Trash2 size={14}/></button></div>)}
     {!views.length&&<p className='px-4 py-2 text-[13px] text-slate-500'>No saved views yet. Set filters and press + to save one.</p>}</div>}
   </div>
  </div>
  <div className='mb-4 flex flex-wrap items-center gap-2'>
   <label className='relative block w-[220px]'><Search size={15} className='pointer-events-none absolute left-3.5 top-3.5 text-slate-400'/><input aria-label='Search leads' placeholder='Search leads...' value={st.q} onChange={e=>set({q:e.target.value})} className='h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-[14.5px] outline-none focus:border-[#1976D2]'/></label>
   <Pill id='group' label={st.group==='all'?'All statuses':st.group==='open'?'Open':st.group==='won'?'Won':'Lost'} value={st.group!=='all'} w={200}>{([['all','All statuses'],['open','Open'],['won','Won (converted)'],['lost','Lost / closed']] as const).map(([k,l])=><Opt key={k} on={st.group===k} onClick={()=>set({group:k})}>{l}</Opt>)}</Pill>
   {quick.includes('stage')&&<Pill id='stage' label={st.stage?pretty(st.stage):'Lead stage'} value={!!st.stage} w={230}><Opt on={!st.stage} onClick={()=>set({stage:''})}>Any stage</Opt>{STAGES.map(s=><Opt key={s} on={st.stage===s} onClick={()=>set({stage:s})}><span className='capitalize'>{pretty(s)}</span></Opt>)}</Pill>}
   {quick.includes('owner')&&<Pill id='owner' label={<><User size={15}/>{st.owner==='__none'?'Unassigned':st.owner||'Lead owner'}</>} value={!!st.owner} w={250}><Opt on={!st.owner} onClick={()=>set({owner:''})}>Anyone</Opt><Opt on={st.owner==='__none'} onClick={()=>set({owner:'__none'})}>Unassigned</Opt>{(lm?.owners||[]).map(o=><Opt key={o} on={st.owner===o} onClick={()=>set({owner:o})}>{o}</Opt>)}</Pill>}
   {quick.includes('source')&&<Pill id='source' label={st.source||'Lead source'} value={!!st.source} w={220}><Opt on={!st.source} onClick={()=>set({source:''})}>Any source</Opt>{sources.map(s=><Opt key={s} on={st.source===s} onClick={()=>set({source:s})}>{s}</Opt>)}</Pill>}
   {quick.includes('priority')&&<Pill id='priority' label={st.priority?`Priority: ${st.priority}`:'Priority'} value={!!st.priority} w={200}><Opt on={!st.priority} onClick={()=>set({priority:''})}>Any priority</Opt>{['high','medium','low'].map(p=><Opt key={p} on={st.priority===p} onClick={()=>set({priority:p})}><span className='capitalize'>{p}</span></Opt>)}</Pill>}
   {quick.includes('service')&&<Pill id='service' label={st.service||'Interested service'} value={!!st.service} w={260}><Opt on={!st.service} onClick={()=>set({service:''})}>Any service</Opt>{(lm?.services||[]).map(o=><Opt key={o} on={st.service===o} onClick={()=>set({service:o})}>{o}</Opt>)}</Pill>}
   {quick.includes('campaign')&&<Pill id='campaign' label={st.campaign||'Campaign'} value={!!st.campaign} w={260}><Opt on={!st.campaign} onClick={()=>set({campaign:''})}>Any campaign</Opt>{(lm?.campaigns||[]).map(o=><Opt key={o} on={st.campaign===o} onClick={()=>set({campaign:o})}>{o}</Opt>)}</Pill>}
   {quick.includes('follow')&&<Pill id='follow' label={st.follow?`Follow-up: ${st.follow}`:'Follow-up'} value={!!st.follow} w={200}><Opt on={!st.follow} onClick={()=>set({follow:''})}>Any</Opt>{([['overdue','Overdue'],['today','Due today'],['none','Not set']] as const).map(([k,l])=><Opt key={k} on={st.follow===k} onClick={()=>set({follow:k})}>{l}</Opt>)}</Pill>}
   <button type='button' title='Choose which quick filters show here' onClick={()=>{setQf(quick);setModal('quick');}} className='inline-flex h-11 items-center gap-2 rounded-xl px-3 text-[14.5px] text-slate-800 hover:bg-white'><Pencil size={15}/> Edit</button>
   <Pill id='range' label={<><CalendarDays size={15}/>{st.range==='custom'?`${st.from||'…'} – ${st.to||'…'}`:RANGES.find(r=>r[0]===st.range)?.[1]}</>} value={st.range!=='all'} w={250}>{RANGES.filter(r=>r[0]!=='custom').map(([k,l])=><Opt key={k} on={st.range===k} onClick={()=>set({range:k})}>{l}</Opt>)}
    <div className='border-t border-slate-100 px-4 py-2'><p className='mb-1.5 text-[12px] font-semibold uppercase tracking-wider text-slate-500'>Custom dates</p><div className='grid grid-cols-2 gap-2'><input aria-label='From date' type='date' className='h-9 rounded-lg border border-slate-200 px-2 text-[13px]' value={st.from} onChange={e=>set({range:'custom',from:e.target.value})}/><input aria-label='To date' type='date' className='h-9 rounded-lg border border-slate-200 px-2 text-[13px]' value={st.to} onChange={e=>set({range:'custom',to:e.target.value})}/></div></div></Pill>
   <button type='button' onClick={()=>{setForm({priority:st.priority,service:st.service,campaign:st.campaign,follow:st.follow});setModal('filters');}} className={`inline-flex h-11 items-center gap-2 rounded-xl px-4 text-[14.5px] ${advCount?'bg-[#EEF5FD] font-medium text-[#1565C0]':'text-slate-800 hover:bg-white'}`}><Filter size={16}/> Filters{advCount?` (${advCount})`:''}</button>
   {active>0&&<button type='button' onClick={()=>{setSt(s=>({...START,tab:s.tab,sort:s.sort,dir:s.dir}));setPage(1);}} className='text-[13.5px] text-slate-500 hover:text-red-600 hover:underline'>Clear all</button>}
   <div className='relative ml-auto'><button type='button' aria-haspopup='menu' aria-expanded={drop==='sort'} onClick={e=>{e.stopPropagation();setDrop(d=>d==='sort'?'':'sort');}} className='inline-flex h-11 items-center gap-2 rounded-xl px-4 text-[14.5px] font-semibold text-slate-800 hover:bg-white'><ArrowDownUp size={16}/> Sort: {SORTS.find(s=>s[0]===st.sort)?.[1]||'Lead Created'}</button>
    {drop==='sort'&&<div role='menu' onClick={e=>e.stopPropagation()} className='absolute right-0 top-full z-30 mt-1 w-60 rounded-xl border border-slate-200 bg-white py-1 shadow-xl'>{SORTS.map(([k,l])=><Opt key={k} on={st.sort===k} onClick={()=>set({sort:k})}>{l}</Opt>)}
     <div className='flex gap-1 border-t border-slate-100 p-2'>{(['desc','asc'] as const).map(d=><button key={d} type='button' onClick={()=>{set({dir:d});setDrop('');}} className={`flex-1 rounded-lg py-1.5 text-[13px] ${st.dir===d?'bg-[#EEF5FD] font-semibold text-[#1565C0]':'text-slate-600 hover:bg-slate-50'}`}>{d==='desc'?(st.sort==='created_at'?'Newest first':'Z → A'):(st.sort==='created_at'?'Oldest first':'A → Z')}</button>)}</div></div>}</div>
  </div>
  {err&&<p role='alert' className='mb-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-700'>{err}</p>}
  {!rows?(!err&&<div className='h-96 animate-pulse rounded-2xl bg-white'/>)
  :view==='list'?<div className='overflow-hidden rounded-2xl border border-slate-200 bg-white'>
    {sel.size>0&&<><div className='flex items-center gap-1 border-b border-slate-100 px-5 py-2.5'><button type='button' onClick={()=>setSel(new Set())} title='Clear selection' className='mr-3 text-[14.5px] font-medium text-[#1976D2] hover:underline'>{sel.size} Selected</button>
     {meta.can('leads','archive')&&<button type='button' aria-label='Delete selected leads' title='Delete selected' disabled={busy} onClick={()=>{if(!confirm(`Delete ${sel.size} lead${sel.size===1?'':'s'}? They are archived and their history is kept.`))return;const ids=[...sel];run(async()=>{for(const id of ids)await api(`/modules/leads/${id}/actions/archive`,{method:'POST',body:'{}'});},`${ids.length} lead${ids.length===1?'':'s'} deleted`);}} className='grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-600'><Trash2 size={16}/></button>}
     {lm?.canAssign&&<button type='button' aria-label='Assign selected leads' title='Assign owner' onClick={()=>{setForm({mode:'owner',owner:lm?.owners[0]||'',priority:'',stage:'contacted',note:''});setModal('bulk');}} className='grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100'><User size={16}/></button>}
     {lm?.canAssign&&<button type='button' aria-label='Edit selected leads' title='Edit selected' onClick={()=>{setForm({mode:'stage',owner:lm?.owners[0]||'',priority:'',stage:'contacted',note:''});setModal('bulk');}} className='grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100'><Pencil size={16}/></button>}</div>
    <p className='border-b border-slate-100 bg-[#EEF5FD] px-5 py-3 text-[14px] font-semibold text-slate-800'>{sel.size} row{sel.size===1?' has':'s have'} been selected.</p></>}
    <div className='overflow-x-auto'><table className='plain w-full min-w-[980px] text-left'>
     {/* header padding matches the cells below (the global table.plain th rule would zero it), so each title sits exactly over its values */}
     <thead><tr className='border-b border-slate-200'><th className='w-12 py-4 !pl-5 !pr-2.5'><input type='checkbox' aria-label='Select all leads on this page' checked={allOnPage} onChange={()=>setSel(s=>{const n=new Set(s);if(allOnPage)shown.forEach(r=>n.delete(r.id));else shown.forEach(r=>n.add(r.id));return n;})} className='h-5 w-5 accent-[#1976D2]'/></th>
      {cols.map(k=>{const c=COLS.find(x=>x.key===k)!;const on=st.sort===c.sort;return <th key={k} className='py-4 !pl-2.5 !pr-4'><div className='flex items-center gap-2 text-[14.5px] font-medium text-slate-800'><c.icon size={17} className='text-slate-500'/>{c.label}<span title={c.hint} className='text-slate-400'><Info size={14}/></span>{c.sort&&<button type='button' aria-label={`Sort by ${c.label}`} onClick={()=>toggleSort(c.sort!)} className={`ml-auto grid h-7 w-5 touch:w-8 place-items-center ${on?'text-[#1976D2]':'text-slate-400'}`}><span className='flex flex-col leading-none'><ChevronUp size={13} className={on&&st.dir==='asc'?'':'opacity-50'}/><ChevronDown size={13} className={`-mt-1 ${on&&st.dir==='desc'?'':'opacity-50'}`}/></span></button>}</div></th>;})}</tr></thead>
     <tbody>{shown.map(r=><tr key={r.id} className={`border-t border-slate-100 ${sel.has(r.id)?'bg-[#F3F9FD]':'hover:bg-slate-50/70'}`}><td className='py-3.5 pl-5 pr-2.5'><input type='checkbox' aria-label={`Select ${r.payload.name}`} checked={sel.has(r.id)} onChange={()=>pick(r.id)} className='h-5 w-5 accent-[#1976D2]'/></td>{cols.map(k=><td key={k} className='max-w-[260px] py-3.5 pl-2.5 pr-4'>{cell(r,k)}</td>)}</tr>)}
      {!shown.length&&<tr><td colSpan={cols.length+1} className='py-14 text-center text-[14.5px] text-slate-500'>{counts.all?'No leads match these filters.':'No leads yet. Use New lead to add one.'}</td></tr>}</tbody></table></div>
    <div className='flex flex-wrap items-center gap-3 border-t border-slate-100 px-5 py-3 text-[14px]'>
     <span className='text-slate-600'>Rows per page</span><select data-native aria-label='Rows per page' value={per} onChange={e=>{setPer(Number(e.target.value));setPage(1);}} className='h-9 rounded-lg border border-slate-200 bg-white px-2 text-[14px]'>{[25,50,100].map(n=><option key={n} value={n}>{n}</option>)}</select>
     <span className='text-slate-600'>• <b className='text-slate-900'>{filtered.length?`${(cur-1)*per+1}—${Math.min(cur*per,filtered.length)}`:'0'}</b> of <b className='text-slate-900'>{filtered.length}</b></span>
     <div className='ml-auto flex items-center gap-1'>{([['«',1,'First page'],['‹',cur-1,'Previous page'],['›',cur+1,'Next page'],['»',pages,'Last page']] as [string,number,string][]).map(([l,p,al],i)=><React.Fragment key={l}>{i===2&&<span className='grid h-8 min-w-8 place-items-center rounded-lg bg-[#EEF5FD] px-2 font-semibold text-[#1976D2]'>{cur}</span>}<button type='button' aria-label={al} disabled={p<1||p>pages||p===cur} onClick={()=>setPage(p)} className='grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-30'>{l}</button></React.Fragment>)}</div></div>
   </div>
  :<div className='flex gap-3 overflow-x-auto pb-3'>{[...OPEN,'converted','lost'].map(s=>{const list=filtered.filter(r=>s==='lost'?LOST.includes(r.status):r.status===s);return <section key={s} aria-label={pretty(s)} onDragOver={e=>{if(dragId)e.preventDefault();}} onDrop={e=>{e.preventDefault();const id=dragId;setDragId('');if(id)moveTo(id,s);}} className='flex w-[270px] shrink-0 flex-col rounded-2xl bg-[#EEF3F8] p-2.5'>
     <p className='mb-2 flex items-center justify-between px-1.5 text-[13.5px] font-semibold capitalize text-slate-800'>{pretty(s)}<span className='rounded-full bg-white px-2 text-[12px] text-slate-500'>{list.length}</span></p>
     <ul className='max-h-[calc(62vh/var(--z))] space-y-2 overflow-y-auto'>{list.map(r=><li key={r.id} draggable={!!lm?.canAssign&&OPEN.concat(LOST).includes(r.status)} onDragStart={()=>setDragId(r.id)} onDragEnd={()=>setDragId('')} className='cursor-grab rounded-xl border border-slate-200 bg-white p-3 shadow-sm active:cursor-grabbing'>
      <div className='flex items-center gap-2.5'><span className='grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#EEF3F8] text-[11.5px] font-semibold text-slate-600'>{ini(r.payload.name)}</span><Link href={`/leads/view?id=${r.id}`} className='truncate text-[14.5px] font-medium text-slate-900 hover:text-[#1976D2]'>{r.payload.name}</Link>
       {/* touch screens: Move lists the stages (a card cannot be dragged with a finger); a mouse drags it, as before */}
       {!!lm?.canAssign&&OPEN.concat(LOST).includes(r.status)&&<button type='button' aria-haspopup='menu' aria-expanded={mv?.id===r.id} aria-label={`Move ${r.payload.name} to another stage`} disabled={busy} onClick={e=>setMv({id:r.id,btn:e.currentTarget})} className='ml-auto hidden h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 touch:inline-flex'><ArrowRightLeft size={14}/>Move</button>}</div>
      <p className='mt-1.5 truncate text-[13px] text-slate-600'>{r.payload.phone||r.payload.email||'No contact'} · {r.payload.source||'None'}</p>
      <p className='mt-1 flex items-center justify-between text-[12.5px] text-slate-500'><span>{r.payload.owner||'Unassigned'}</span>{attention(r)&&<span className='rounded-full bg-amber-50 px-2 text-amber-700'>Needs attention</span>}</p></li>)}
      {!list.length&&<li className='rounded-xl border border-dashed border-slate-300 py-6 text-center text-[13px] text-slate-500'>No leads</li>}</ul></section>;})}</div>}
  {mv&&(()=>{const lead=rows?.find(x=>x.id===mv.id);const id=mv.id;return lead?<StageMenu lead={lead} btn={mv.btn} onClose={()=>setMv(null)} onPick={s=>moveTo(id,s)}/>:null;})()}

  {modal==='quick'&&<div className='fixed inset-0 z-[61] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)setModal('');}}><div role='dialog' aria-modal='true' aria-label='Edit quick filters' className='w-full max-w-[370px] rounded-2xl bg-white p-5 shadow-2xl'>
   <div className='flex items-start justify-between'><h3 className='text-[19px] font-semibold text-slate-900'>Edit quick filters</h3><button type='button' aria-label='Close' onClick={()=>setModal('')} className='rounded-lg p-1 text-slate-500 hover:bg-slate-100'><X size={18}/></button></div>
   <p className='mt-1 text-[13.5px] text-slate-500'>Quick filters used: {qf.length}/{QF.length}</p>
   <div className='mt-4 space-y-2.5'>{qf.map((k,i)=><div key={i} className='flex items-center gap-2'><select data-native aria-label={`Quick filter ${i+1}`} value={k} onChange={e=>setQf(l=>l.map((x,j)=>j===i?e.target.value:x))} className='h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-[14.5px]'>{QF.filter(([q])=>q===k||!qf.includes(q)).map(([q,l])=><option key={q} value={q}>{l}</option>)}</select><button type='button' aria-label='Remove quick filter' onClick={()=>setQf(l=>l.filter((_,j)=>j!==i))} className='grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600'><Trash2 size={15}/></button></div>)}</div>
   <div className='mt-3 flex flex-wrap gap-2'><button type='button' disabled={qf.length>=QF.length} onClick={()=>{const n=QF.find(([q])=>!qf.includes(q));if(n)setQf(l=>[...l,n[0]]);}} className='inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-2 text-[13.5px] font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40'><Plus size={14}/>Add quick filter</button><button type='button' disabled={!qf.length} onClick={()=>setQf([])} className='rounded-full border border-slate-200 px-3.5 py-2 text-[13.5px] font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40'>Delete all quick filters</button></div>
   <div className='mt-5 flex justify-end gap-2'><button type='button' onClick={()=>setModal('')} className='rounded-full border border-slate-200 px-4 py-2 text-[14px] font-semibold text-slate-800 hover:bg-slate-50'>Cancel</button><button type='button' onClick={()=>{savePrefs({leadQuickFilters:[...new Set(qf)]});setModal('');toast.push('ok','Quick filters saved');}} className='rounded-full bg-[#1976D2] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#1565C0]'>Done</button></div></div></div>}
  {modal&&modal!=='quick'&&<div className='fixed inset-0 z-[60] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setModal('');}}>
   <form onSubmit={e=>{e.preventDefault();
     if(modal==='new')run(()=>api('/modules/leads',{method:'POST',body:JSON.stringify({name:form.name,phone:form.phone||'',email:form.email||'',source:form.source||'Manual',interestedService:form.service?[form.service]:[],owner:form.owner||'',priority:form.priority||'medium',campaign:form.campaign||'',notes:form.notes||''})}),`Lead ${form.name} added`);
     else if(modal==='bulk')run(()=>form.mode==='owner'?api('/modules/leads/bulk',{method:'POST',body:JSON.stringify({ids:[...sel],action:'assign',input:{owner:form.owner,...(form.priority?{priority:form.priority}:{})}})}):api('/modules/leads/bulk',{method:'POST',body:JSON.stringify({ids:[...sel],action:'change_stage',input:{stage:form.stage,note:form.note||''}})}),`${sel.size} lead${sel.size===1?'':'s'} updated`);
     else if(modal==='filters'){set({priority:form.priority||'',service:form.service||'',campaign:form.campaign||'',follow:form.follow||''});setModal('');}
     else if(modal==='save'){const name=String(form.viewName||'').trim();if(!name)return;const next=[...views.filter(v=>v.name!==name),{name,state:{...st}}].slice(-20);savePrefs({leadViews:next});toast.push('ok',`View “${name}” saved`);setModal('');}
     else if(modal==='cols'){const k=(form.cols||'').split(',').filter(Boolean);if(!k.length){toast.push('err','Keep at least one column.');return;}savePrefs({leadColumns:k});toast.push('ok','Columns saved');setModal('');}}}
    role='dialog' aria-modal='true' aria-labelledby='ld-t' className='w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl'>
    <div className='mb-4 flex items-start justify-between'><h3 id='ld-t' className='text-[18px] font-semibold'>{modal==='new'?'New lead':modal==='bulk'?`Edit ${sel.size} lead${sel.size===1?'':'s'}`:modal==='filters'?'More filters':modal==='save'?'Save this view':'Edit columns'}</h3><button type='button' aria-label='Close' onClick={()=>setModal('')} className='grid h-8 w-8 place-items-center rounded-full hover:bg-slate-100'><X size={16}/></button></div>
    {modal==='new'&&<div className='grid grid-cols-2 gap-3'>
     <div className='col-span-2'><label className='label' htmlFor='nl-n'>Name</label><input id='nl-n' required autoFocus className={field} value={form.name||''} onChange={e=>setForm({...form,name:e.target.value})}/></div>
     <div><label className='label' htmlFor='nl-p'>Phone</label><input id='nl-p' type='tel' className={field} placeholder='+880…' value={form.phone||''} onChange={e=>setForm({...form,phone:e.target.value})}/></div>
     <div><label className='label' htmlFor='nl-e'>Email</label><input id='nl-e' type='email' className={field} value={form.email||''} onChange={e=>setForm({...form,email:e.target.value})}/></div>
     <div><label className='label' htmlFor='nl-s'>Source</label><select id='nl-s' data-native className={field} value={form.source||''} onChange={e=>setForm({...form,source:e.target.value})}>{sources.map(s=><option key={s}>{s}</option>)}</select></div>
     <div><label className='label' htmlFor='nl-pr'>Priority</label><select id='nl-pr' data-native className={field} value={form.priority||'medium'} onChange={e=>setForm({...form,priority:e.target.value})}>{['low','medium','high'].map(s=><option key={s} value={s}>{pretty(s)}</option>)}</select></div>
     <div><label className='label' htmlFor='nl-sv'>Interested in</label><select id='nl-sv' data-native className={field} value={form.service||''} onChange={e=>setForm({...form,service:e.target.value})}><option value=''>Not sure yet</option>{(lm?.services||[]).map(s=><option key={s}>{s}</option>)}</select></div>
     <div><label className='label' htmlFor='nl-o'>Lead owner</label><select id='nl-o' data-native className={field} value={form.owner||''} onChange={e=>setForm({...form,owner:e.target.value})}><option value=''>Unassigned (distribute later)</option>{(lm?.owners||[]).map(s=><option key={s}>{s}</option>)}</select></div>
     <div className='col-span-2'><label className='label' htmlFor='nl-c'>Campaign (optional)</label><input id='nl-c' list='nl-camps' className={field} value={form.campaign||''} onChange={e=>setForm({...form,campaign:e.target.value})}/><datalist id='nl-camps'>{(lm?.campaigns||[]).map(c=><option key={c} value={c}/>)}</datalist></div>
     <div className='col-span-2'><label className='label' htmlFor='nl-no'>Notes (optional)</label><textarea id='nl-no' rows={2} className={`${field} h-auto py-2`} value={form.notes||''} onChange={e=>setForm({...form,notes:e.target.value})}/></div></div>}
    {modal==='bulk'&&<div className='space-y-3'>
     <div className='grid grid-cols-2 gap-2'>{([['owner','Assign owner'],['stage','Change stage']] as const).map(([k,l])=><label key={k} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-[14px] ${form.mode===k?'border-[#1976D2] bg-[#EEF5FD]':'border-slate-200'}`}><input type='radio' name='bm' checked={form.mode===k} onChange={()=>setForm({...form,mode:k})} className='accent-[#1976D2]'/>{l}</label>)}</div>
     {form.mode==='owner'?<><div><label className='label' htmlFor='bk-o'>New owner</label><select id='bk-o' data-native required className={field} value={form.owner||''} onChange={e=>setForm({...form,owner:e.target.value})}>{(lm?.owners||[]).map(s=><option key={s}>{s}</option>)}</select></div>
      <div><label className='label' htmlFor='bk-p'>Priority (optional)</label><select id='bk-p' data-native className={field} value={form.priority||''} onChange={e=>setForm({...form,priority:e.target.value})}><option value=''>Keep as it is</option>{['low','medium','high'].map(s=><option key={s} value={s}>{pretty(s)}</option>)}</select></div></>
     :<><div><label className='label' htmlFor='bk-s'>New stage</label><select id='bk-s' data-native className={field} value={form.stage||''} onChange={e=>setForm({...form,stage:e.target.value})}>{STAGES.filter(s=>!['new','converted'].includes(s)).map(s=><option key={s} value={s}>{pretty(s)}</option>)}</select></div>
      <div><label className='label' htmlFor='bk-n'>Note (optional)</label><input id='bk-n' className={field} value={form.note||''} onChange={e=>setForm({...form,note:e.target.value})}/></div>
      <p className='text-[12.5px] text-slate-500'>Converted leads and leads already won or lost may be skipped — each lead is checked on its own.</p></>}</div>}
    {modal==='filters'&&<div className='grid grid-cols-2 gap-3'>
     <div><label className='label' htmlFor='fl-p'>Priority</label><select id='fl-p' data-native className={field} value={form.priority||''} onChange={e=>setForm({...form,priority:e.target.value})}><option value=''>Any</option>{['high','medium','low'].map(s=><option key={s} value={s}>{pretty(s)}</option>)}</select></div>
     <div><label className='label' htmlFor='fl-f'>Follow-up</label><select id='fl-f' data-native className={field} value={form.follow||''} onChange={e=>setForm({...form,follow:e.target.value})}><option value=''>Any</option><option value='overdue'>Overdue</option><option value='today'>Due today</option><option value='none'>None booked</option></select></div>
     <div><label className='label' htmlFor='fl-s'>Interested in</label><select id='fl-s' data-native className={field} value={form.service||''} onChange={e=>setForm({...form,service:e.target.value})}><option value=''>Any service</option>{(lm?.services||[]).map(s=><option key={s}>{s}</option>)}</select></div>
     <div><label className='label' htmlFor='fl-c'>Campaign</label><select id='fl-c' data-native className={field} value={form.campaign||''} onChange={e=>setForm({...form,campaign:e.target.value})}><option value=''>Any campaign</option>{(lm?.campaigns||[]).map(s=><option key={s}>{s}</option>)}</select></div></div>}
    {modal==='save'&&<div><label className='label' htmlFor='sv-n'>View name</label><input id='sv-n' required autoFocus maxLength={60} className={field} placeholder='e.g. Facebook leads this month' value={form.viewName||''} onChange={e=>setForm({...form,viewName:e.target.value})}/><p className='mt-2 text-[12.5px] text-slate-500'>Saves the tab, search, filters and sort. Only you see your views.</p></div>}
    {modal==='cols'&&(()=>{const chosen=(form.cols!==undefined?form.cols:cols.join(',')).split(',').filter(Boolean);const setC=(l:string[])=>setForm({...form,cols:l.join(',')});
     return <ul className='max-h-[calc(55vh/var(--z))] space-y-1 overflow-y-auto'>{[...chosen.map(k=>COLS.find(c=>c.key===k)!).filter(Boolean),...COLS.filter(c=>!chosen.includes(c.key))].map(c=>{const on=chosen.includes(c.key);const i=chosen.indexOf(c.key);return <li key={c.key} className='flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50'>
      <label className='flex flex-1 cursor-pointer items-center gap-2.5 text-[14.5px]'><input type='checkbox' checked={on} disabled={c.key==='name'} onChange={()=>setC(on?chosen.filter(x=>x!==c.key):[...chosen,c.key])} className='h-4 w-4 accent-[#1976D2]'/><c.icon size={15} className='text-slate-500'/>{c.label}</label>
      {on&&<><button type='button' aria-label={`Move ${c.label} up`} disabled={i<=0} onClick={()=>{const l=[...chosen];[l[i-1],l[i]]=[l[i],l[i-1]];setC(l);}} className='grid h-7 w-7 place-items-center rounded-md text-slate-500 hover:bg-white disabled:opacity-30'><ChevronUp size={15}/></button><button type='button' aria-label={`Move ${c.label} down`} disabled={i>=chosen.length-1} onClick={()=>{const l=[...chosen];[l[i+1],l[i]]=[l[i],l[i+1]];setC(l);}} className='grid h-7 w-7 place-items-center rounded-md text-slate-500 hover:bg-white disabled:opacity-30'><ChevronDown size={15}/></button></>}</li>;})}
      <li className='pt-2'><button type='button' onClick={()=>setC(DEFAULT_COLS)} className='text-[13px] text-[#1976D2] hover:underline'>Reset to default columns</button></li></ul>;})()}
    <div className='mt-5 flex justify-end gap-2'>{modal==='filters'&&<button type='button' onClick={()=>setForm({})} className='mr-auto text-[13.5px] text-slate-500 hover:underline'>Clear</button>}<button type='button' onClick={()=>setModal('')} className='btn-outline'>Cancel</button><button type='submit' disabled={busy} className='rounded-xl bg-[#1976D2] px-5 py-2 text-[14px] font-semibold text-white hover:brightness-110 disabled:opacity-50'>{busy?'Saving…':modal==='new'?'Add lead':modal==='filters'?'Apply':'Save'}</button></div>
   </form></div>}
 </div>;
}
