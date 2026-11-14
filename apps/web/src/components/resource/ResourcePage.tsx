'use client';
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import DoctorHours from './DoctorHours';
import {Stethoscope,Pill,Syringe,ClipboardList,Activity,Clock as Clock2,Target,Megaphone,CreditCard,Cloud,BarChart3,Plug as Plug2,Boxes,Wallet as Wallet2,AlertTriangle,TrendingUp,PhoneCall,PhoneIncoming,PhoneMissed,CalendarCheck,Timer as Timer2,Phone as PhoneIcon,MessageCircle,Mail as MailIcon,MapPin,Clock as ClockIcon,Users,List as ListIcon,Columns3,X as XIcon,Plus,Search,Download,RefreshCw,Eye,Pencil,ChevronLeft,ChevronRight,CheckCircle2,Upload,Printer,MoreHorizontal,ArrowUpDown,Zap} from 'lucide-react';
import {api} from '@/lib/api';
import {useMeta2,Mod,Sub,Row,Action,Resource,Field} from '@/lib/meta';
import {fmtValue,money,pretty,printRecord,downloadCsv,fmtDate,titleCase} from '@/lib/format';
import {Modal,FormFields,missingRequired,useToast} from '../ui';
import {useAuth} from '../AuthProvider';
import {PlatformsView,InboxView} from './social';
import DistributeView from './DistributeView';
import InsightsView from './InsightsView';
import AgentReportView from './AgentReportView';
import ReorderView from './ReorderView';
import OrgSetupView from './OrgSetupView';
import {PieChart} from '../reports/charts';
import {KanbanView,CalendarView,TodayReport,SessionCard,SessionGrid,GalleryView,AnalyticsView,AvailabilityView,DuplicatesView,MatrixView,AuditView,OverviewView,ImportPanel,ImportPage,Status} from './views';

const sub$=(s:string,r:Row,input:any={})=>s.replace(/\$(\w+)/g,(_,k)=>String(input[k]??r.payload[k]??''));
const JOURNEY:[string,string][]=[['new','Lead'],['contacted','Contacted'],['interested','Interested'],['consultation_requested','Consultation'],['appointment_booked','Booked'],['visited','Visited'],['converted','Sale']];
function LeadJourney({lead}:{lead:Row}){
 const lost=lead.status==='lost';const idx=Math.max(0,JOURNEY.findIndex(j=>j[0]===lead.status));const calls=Number(lead.payload.callCount)||0;
 return <div className='mb-5 rounded-2xl border border-slate-100 bg-slate-50/60 p-4'>
  <div className='flex flex-wrap items-center justify-between gap-2 mb-3'><p className='text-[12px] text-muted'>Journey · owner <b className='text-ink'>{lead.payload.owner||'Unassigned'}</b></p><p className='text-[12px] text-muted'>{calls} call{calls===1?'':'s'}{lead.payload.lastContactedAt?` · last ${fmtDate(lead.payload.lastContactedAt)}`:''}</p></div>
  {lost?<div className='rounded-xl bg-red-50 text-red-700 text-sm px-3 py-2'>Lost{lead.payload.lostReason?` — ${lead.payload.lostReason}`:''}</div>:
  <ol className='flex items-center'>{JOURNEY.map(([k,l],i)=>{const done=i<=idx;return <li key={k} className='flex-1 flex flex-col items-center relative'>
   {i>0&&<span className={`absolute top-[11px] right-1/2 w-full h-0.5 ${i<=idx?'bg-teal':'bg-slate-200'}`}/>}
   <span className={`relative z-[1] w-6 h-6 rounded-full grid place-items-center text-[11px] font-semibold ${done?'bg-teal text-white':'bg-white border border-slate-300 text-muted'} ${i===idx?'ring-4 ring-teal/15':''}`}>{done&&i<idx?'✓':i+1}</span>
   <span className={`mt-1.5 text-[10.5px] text-center leading-tight ${i===idx?'font-semibold text-ink':'text-muted'}`}>{l}</span></li>;})}</ol>}
 </div>;
}

export default function ResourcePage({mod,sub}:{mod:Mod;sub:Sub}){
 const meta=useMeta2();const {user}=useAuth();const toast=useToast();const router=useRouter();const sp=useSearchParams();
 const res=meta.resources[sub.resource] as Resource|undefined;
 const view=sub.view||'table';const isWS=view==='workspace';const isFU=view==='followups';const isCL=view==='calllog';const isPR=view==='productlist';const isHUB=view==='hub';const isAP=view==='applist';const isDS=view==='docschedule';const isQU=view==='queue';const isPT=view==='patientlist';const isCR=view==='clinical';const isDC=view==='doctors';const isCust=sub.resource==='customers';
 const [rowsRaw,setRows]=useState<Row[]>([]);const [totalRaw,setTotal]=useState(0);const [loading,setLoading]=useState(true);const [error,setError]=useState('');
 const [q,setQ]=useState(sp.get('q')||'');const [status,setStatus]=useState('');const [page,setPage]=useState(1);const [sort,setSort]=useState('created_at');const [dir,setDir]=useState<'ASC'|'DESC'>('DESC');
 const [dcSpec,setDcSpec]=useState('');const [dcSvc,setDcSvc]=useState('');const [dcDay,setDcDay]=useState('');const [dcStat,setDcStat]=useState('');const [dcFlag,setDcFlag]=useState<''|'today'|'away'|'nohours'>('');const [dcHoursFor,setDcHours]=useState<Row|null>(null);const [dcSched,setDcSched]=useState<Row[]>([]);const [dcAppt,setDcAppt]=useState<Row[]>([]);
 const loadDc=useCallback(()=>{if(!isDC)return;if(meta.can('schedules','view'))api<any>('/modules/schedules?limit=1000').then(r=>setDcSched(r.data)).catch(()=>{});if(meta.can('appointments','view'))api<any>('/modules/appointments?limit=1000').then(r=>setDcAppt(r.data)).catch(()=>{});},[isDC,meta.loaded]); // eslint-disable-line
 const [crPersonF,setCrPersonF]=useState('');const [crStat,setCrStat]=useState('');const [crWhen,setCrWhen]=useState<'all'|'today'|'7'|'30'>('all');const [crShow,setCrShow]=useState(30);
 useEffect(()=>{setCrStat('');setCrPersonF('');setCrWhen('all');setCrShow(30);},[sub.slug]);
 const [ptGender,setPtGender]=useState('');const [ptBloodF,setPtBloodF]=useState('');const [ptStat,setPtStat]=useState('');const [ptAgeF,setPtAgeF]=useState('');const [ptFlag,setPtFlag]=useState<''|'allergy'|'alert'|'history'>('');const [ptShow,setPtShow]=useState(24);
 const [quDoc,setQuDoc]=useState('');const [quSvc,setQuSvc]=useState('');const [quWhen,setQuWhen]=useState<'today'|'all'>('today');
 const [dsDoc,setDsDoc]=useState('');const [dsKind,setDsKind]=useState('');const [dsDay,setDsDay]=useState('');const [dsNames,setDsNames]=useState<string[]>([]);
 const [apDoc,setApDoc]=useState('');const [apSvc,setApSvc]=useState('');const [apSrc,setApSrc]=useState('');const [apStat,setApStat]=useState('');const [apWhen,setApWhen]=useState<'all'|'today'|'tomorrow'|'week'|'month'>('all');const [apShow,setApShow]=useState(40);
 const [hubCat,setHubCat]=useState('');const [hubStat,setHubStat]=useState('');
 const [prCat,setPrCat]=useState('');const [prSup,setPrSup]=useState('');const [prStat,setPrStat]=useState('');const [prLv,setPrLv]=useState<''|'ok'|'low'|'out'>('');const [prShow,setPrShow]=useState(25);
 const [clAgent,setClAgent]=useState('');const [clOutcome,setClOutcome]=useState('');const [clResult,setClResult]=useState('');const [clRange,setClRange]=useState<'all'|'today'|'7'|'30'>('all');const [clShow,setClShow]=useState(30);
 const [fuTab,setFuTab]=useState<'all'|'overdue'|'today'|'upcoming'|'done'>('all');const [fuAgent,setFuAgent]=useState('');const [fuType,setFuType]=useState('');const [fuPrio,setFuPrio]=useState('');
 const [mode,setMode]=useState<'list'|'board'>(sp.get('mode')==='board'?'board':'list');const [fSource,setFSource]=useState('');const [fOwner,setFOwner]=useState(sp.get('owner')||'');const [fPriority,setFPriority]=useState('');const [fCreated,setFCreated]=useState('');const [fUnassigned,setFUnassigned]=useState(false);const [fVip,setFVip]=useState('');const [fConsent,setFConsent]=useState('');const [wsOpts,setWsOpts]=useState<{sources:string[];owners:string[]}>({sources:[],owners:[]});
 const rows=useMemo(()=>{if(!isWS)return rowsRaw;let r=rowsRaw;if(fUnassigned)r=r.filter(x=>!String(x.payload.owner||'').trim()&&!['converted','lost','archived'].includes(x.status));if(status)r=r.filter(x=>x.status===status);else if(isCust)r=r.filter(x=>!['archived','merged'].includes(x.status));else r=r.filter(x=>x.status!=='archived');
  if(isCust){if(fVip)r=r.filter(x=>(fVip==='yes')===!!x.payload.vip);if(fConsent)r=r.filter(x=>(fConsent==='yes')===!!x.payload.marketingConsent);}return r;},[rowsRaw,isWS,status,isCust,fVip,fConsent,fUnassigned]);const total=isWS?rows.length:totalRaw;
 const [sel,setSel]=useState<Record<string,boolean>>({});const [tick,setTick]=useState(0);const [range,setRange]=useState<[string,string]>(['','']);const [calDoctor,setCalDoctor]=useState('');
 const [form,setForm]=useState<{mode:'create'|'edit';row?:Row;values:Record<string,any>;dirty:boolean}|null>(null);
 const [detail,setDetail]=useState<Row|null>(null);const [related,setRelated]=useState<any>(null);const [tab,setTab]=useState<'details'|'related'|'activity'>('details');
 const [act,setAct]=useState<{action:Action;row:Row|null;ids?:string[];values:Record<string,any>}|null>(null);const [result,setResult]=useState<any>(null);const [importOpen,setImportOpen]=useState(false);
 const [menu,setMenu]=useState('');const [busy,setBusy]=useState(false);const [formErr,setFormErr]=useState('');const [note,setNote]=useState('');
 const [doctors,setDoctors]=useState<string[]>([]);
 useEffect(()=>{if(sub.resource==='appointments'&&view==='calendar'&&meta.can('staff','view'))api<any>('/modules/staff?limit=100&where='+encodeURIComponent(JSON.stringify({role:'doctor'}))).then(r=>setDoctors(r.data.map((x:Row)=>x.payload.name))).catch(()=>{});},[sub.resource,view,meta.loaded]); // eslint-disable-line
 useEffect(()=>{if(isDS&&meta.can('staff','view'))api<any>('/modules/staff?limit=100&where='+encodeURIComponent(JSON.stringify({role:'doctor'}))).then(r=>setDsNames(r.data.filter((x:Row)=>x.status==='active').map((x:Row)=>String(x.payload.name)))).catch(()=>{});},[isDS,meta.loaded]); // eslint-disable-line
 const [layout,setLayout]=useState<'cards'|'table'>('cards');
 const [lookups,setLookups]=useState<Record<string,string[]>>({});
 const lookupCache=useRef<Record<string,string[]>>({});
 const LOOKUP:Record<string,[string,Record<string,string>|null]>={customer:['customers',null],interestedService:['services',null],services:['services',null],patient:['patients',null],doctor:['staff',{role:'doctor'}],service:['services',null],supplier:['suppliers',null],product:['products',null],package:['packages',null]};
 const lookupRes=useMemo(()=>Object.fromEntries(Object.entries(LOOKUP).map(([k,v])=>[k,v[0]])) as Record<string,string>,[]); // eslint-disable-line
 const needLookups=useCallback(async(fields:Field[])=>{
  const out:Record<string,string[]>={};
  for(const f of fields){const L=LOOKUP[f.key];if(!L||(f.type!=='text'&&f.type!=='list')||!meta.can(L[0],'view'))continue;
   const ck=L[0]+JSON.stringify(L[1]);
   if(!lookupCache.current[ck]){try{const r=await api<any>(`/modules/${L[0]}?limit=500${L[1]?`&where=${encodeURIComponent(JSON.stringify(L[1]))}`:''}`);const tf=meta.resources[L[0]]?.titleField||'name';lookupCache.current[ck]=r.data.filter((x:Row)=>x.status!=='archived').map((x:Row)=>String(x.payload[tf]));}catch{lookupCache.current[ck]=[];}}
   out[f.key]=lookupCache.current[ck];}
  setLookups(out);
 },[meta]); // eslint-disable-line
 const refreshLookups=()=>{lookupCache.current={};needLookups(form&&res?res.fields:(act?.action.inputs||[]));};
 const limit=isWS||isFU||isCL||isPR||isHUB||isAP||isDS||isQU||isPT||isCR||isDC?1000:view==='table'?20:view==='gallery'?60:1000;
 const bump=()=>setTick(t=>t+1);
 useEffect(()=>{loadDc()},[loadDc,tick]);
 const formFields=form&&res?res.fields.filter(f=>!f.readOnly&&!f.hidden&&(!res.formFields||res.formFields.includes(f.key))):[];
 useEffect(()=>{if(form&&res)needLookups(res.fields.filter(f=>!f.readOnly&&!f.hidden));else if(act?.action.inputs)needLookups(act.action.inputs);},[!!form,act?.action.key]); // eslint-disable-line

 const query=useCallback((p:number,lim:number,extra:Record<string,string>={})=>{
  const u=new URLSearchParams({q,status:isWS?'':status,page:String(p),limit:String(lim),sort,dir});
  const f=sub.filter;if(f?.status?.length)u.set('statuses',f.status.join(','));if(f?.where)u.set('where',JSON.stringify(f.where));if(f?.whereNot)u.set('whereNot',JSON.stringify(f.whereNot));if(f?.special)u.set('special',f.special);
  if(isWS){const fm:Record<string,string>={};if(fSource)fm.source=fSource;if(fOwner)fm.owner=fOwner;if(fPriority)fm.priority=fPriority;if(Object.keys(fm).length)u.set('f',JSON.stringify(fm));
   if(fCreated){const d=new Date();const iso=(x:Date)=>`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`;const from=new Date(d);if(fCreated==='7')from.setDate(d.getDate()-6);else if(fCreated==='30')from.setDate(d.getDate()-29);else if(fCreated==='month')from.setDate(1);u.set('dateField','created_at');u.set('from',iso(from));u.set('to',iso(d));}}
  if(view==='calendar'&&range[0]){u.set('dateField',sub.dateField||'');u.set('from',range[0]);u.set('to',range[1]);if(calDoctor)u.set('f',JSON.stringify({doctor:calDoctor}));}
  for(const [k,v] of Object.entries(extra))u.set(k,v);return u.toString();
 },[q,status,sort,dir,sub,view,range,calDoctor,isWS,fSource,fOwner,fPriority,fCreated]);
 const load=useCallback(async()=>{
  if(!res||['analytics','availability','duplicates','matrix','audit','overview','import','inbox','distribute','insights','agentreport','reorder','orgsetup'].includes(view)){setLoading(false);return;}
  if(view==='calendar'&&!range[0])return;
  setLoading(true);setError('');
  try{const r=await api<{data:Row[];pagination:{total:number}}>(`/modules/${res.key}?${query(page,limit)}`);setRows(r.data);setTotal(r.pagination.total);setSel({});}catch(e:any){setError(e.message)}finally{setLoading(false)}
 },[res,view,query,page,limit,range]);
 useEffect(()=>{const t=setTimeout(load,180);return()=>clearTimeout(t)},[load,tick]);
 useEffect(()=>{setPage(1)},[q,status,sub.slug,fSource,fOwner,fPriority,fCreated,mode]);
 useEffect(()=>{if(!isWS)return;Promise.all([api<any>(`/modules/${sub.resource}/stats?groupBy=source`),isCust?Promise.resolve({groups:[]}):api<any>(`/modules/${sub.resource}/stats?groupBy=owner`)]).then(([a,b])=>setWsOpts({sources:a.groups.map((g:any)=>g.key).filter((k:string)=>k&&k!=='—'),owners:b.groups.map((g:any)=>g.key).filter((k:string)=>k&&k!=='—')})).catch(()=>{});},[isWS,isCust,sub.resource,tick]);

 const canDo=(a:string)=>!!res&&meta.can(res.key,a);
 const rowActions=useCallback((r:Row)=>(res?.actions||[]).filter(a=>a.scope==='row'&&meta.allowed(res!.key,a)&&(!a.from||a.from.includes(r.status))),[res,meta]);
 const pageActions=useMemo(()=>(res?.actions||[]).filter(a=>a.scope==='page'&&meta.allowed(res!.key,a)),[res,meta]);
 const editable=(r:Row)=>!!res&&!res.immutable&&canDo('edit')&&!(res.lockedStatuses?.includes(r.status)&&!res.lockedAllow?.length&&false);

 // open create from query/openCreate once
 const opened=useRef(false);
 useEffect(()=>{if(!res||opened.current||!meta.loaded)return;
  if((sp.get('new')==='1'||sub.openCreate)&&canDo('create')&&!res.noCreate){opened.current=true;let pre:any={};try{pre=JSON.parse(sp.get('prefill')||'{}')}catch{}setForm({mode:'create',values:pre,dirty:false});}
 },[res,meta.loaded]); // eslint-disable-line
 useEffect(()=>{if(!detail||!res){setRelated(null);return;}setTab('details');api(`/modules/${res.key}/${detail.id}/related`).then(setRelated).catch(()=>setRelated({groups:[]}))},[detail?.id]); // eslint-disable-line

 if(!meta.loaded)return <div className='panel text-muted'>Loading workspace…</div>;
 if(!res)return <div className='panel'>This sub-module is not configured.</div>;
 if(!canDo('view'))return <div className='panel text-center py-16'><h3 className='font-semibold'>Access denied</h3><p className='text-sm text-muted mt-1'>Your role ({user?.role}) does not have permission to view {res.label}.</p></div>;

 const cols=(sub.columns||res.columns).filter(k=>k!=='status').map(k=>({key:k,f:res.fields.find(f=>f.key===k)}));
 const writable=(fs:Field[])=>fs.filter(f=>!f.readOnly&&!f.hidden);
 const formList=(fs:Field[])=>writable(fs).filter(f=>!res?.formFields||res.formFields.includes(f.key));
 const titleOf=(r:Row)=>String(r.payload[res.titleField]??r.id.slice(0,8));

 // ─── core calls
 const finishAction=(r:any)=>{
  toast.push('ok',r.message);
  if(r.created?.length)toast.push('info',`Created: ${r.created.map((c:any)=>meta.resources[c.resource]?.singular||c.resource).join(', ')}`);
  if(r.data?.url)window.open(r.data.url,'_blank','noopener');
  if(r.data?.view)setResult(r.data.view);
  setAct(null);setDetail(d=>d&&r.record&&r.record.id===d.id?r.record:d);bump();
 };
 const submitAction=async()=>{
  if(!act)return;const {action,row,ids,values}=act;
  const miss=missingRequired(action.inputs||[],values);if(miss.length){setFormErr(`Required: ${miss.join(', ')}`);return;}
  setBusy(true);setFormErr('');
  try{
   if(ids)finishBulk(await api(`/modules/${res.key}/bulk`,{method:'POST',body:JSON.stringify({ids,action:action.key,input:values})}));
   else finishAction(await api(row?`/modules/${res.key}/${row.id}/actions/${action.key}`:`/modules/${res.key}/actions/${action.key}`,{method:'POST',body:JSON.stringify(values)}));
  }catch(e:any){setFormErr(e.message)}finally{setBusy(false)}
 };
 const finishBulk=(r:any)=>{toast.push(r.failed?'info':'ok',`${r.ok} done, ${r.failed} failed${r.failed?`: ${r.results.find((x:any)=>!x.ok)?.message}`:''}`);setAct(null);bump();};
 const directAction=async(action:Action,row:Row|null)=>{
  try{finishAction(await api(row?`/modules/${res.key}/${row.id}/actions/${action.key}`:`/modules/${res.key}/actions/${action.key}`,{method:'POST',body:'{}'}));}catch(e:any){toast.push('err',e.message)}
 };
 const exportAll=async(name:string)=>{
  try{let all:Row[]=[];for(let p=1;p<=10;p++){const r=await api<{data:Row[];pagination:{totalPages:number}}>(`/modules/${res.key}?${query(p,500)}`);all=all.concat(r.data);if(p>=r.pagination.totalPages)break;}
   const fs=res.fields.filter(f=>f.type!=='secret'&&f.type!=='file'&&!f.hidden||f.key===res.titleField);
   downloadCsv(name,[...fs.map(f=>({key:f.key,label:f.label})),{key:'status',label:'Status'}],all.map(r=>({...r.payload,status:r.status})));
   api(`/modules/${res.key}/export-log`,{method:'POST',body:JSON.stringify({rows:all.length,filter:q||status})}).catch(()=>{});toast.push('ok',`Exported ${all.length} record(s) matching current filters`);
  }catch(e:any){toast.push('err',e.message)}
 };
 const navigateLink=(a:Action,row:Row|null)=>{
  let target=a.link||'';let modKey=mod.key;
  if(target.startsWith('@')){const [m,s]=target.slice(1).split(':');modKey=m;target=s;}
  const params=new URLSearchParams();
  if(a.preset){const pre:any={};for(const [k,v] of Object.entries(a.preset))pre[k]=typeof v==='string'&&row?sub$(v,row):v;params.set('new','1');params.set('prefill',JSON.stringify(pre));}
  else if(row)params.set('q',titleOf(row));
  router.push(`/module/${modKey}/${target}${params.toString()?`?${params}`:''}`);
 };
 const openForm=(mode:'create'|'edit',row?:Row,preset:Record<string,any>={})=>{setFormErr('');setForm({mode,row,values:mode==='edit'&&row?{...row.payload}:{...preset},dirty:false});};
 const startAction=(a:Action,row:Row|null,ids?:string[])=>{
  setMenu('');setFormErr('');
  if(a.client==='create'){openForm('create',undefined,a.preset||{});return;}
  if(a.client==='export'){exportAll(`revere-${res.key}${a.key==='export_stock'?'-stock':''}.csv`);return;}
  if(a.client==='print'){row?printRecord(res,row,user?.email):window.print();return;}
  if(a.client==='import'){setImportOpen(true);return;}
  if(a.client==='link'){navigateLink(a,row);return;}
  if(a.client==='detail'){if(row){if(a.key==='save_draft')openForm('edit',row);else setDetail(row);}return;}
  if(a.client==='preview'&&row){directAction(a,row);return;}
  if((a.inputs&&a.inputs.length)||a.confirm){setAct({action:a,row,ids,values:{}});return;}
  directAction(a,row);
 };
 // ── treatment-package session tracker: one-tap complete with an Undo toast
 const isAdmin=['super_admin','clinic_admin','branch_manager'].includes(user?.role||'');
 const redeemDef=res.actions.find(a=>a.key==='redeem'),undoDef=res.actions.find(a=>a.key==='undo_session');
 const canComplete=!!redeemDef&&meta.allowed(res.key,redeemDef),canUndo=!!undoDef&&meta.allowed(res.key,undoDef);
 const undoSession=async(r:Row)=>{try{const x:any=await api(`/modules/${res.key}/${r.id}/actions/undo_session`,{method:'POST',body:JSON.stringify({reason:'Undone from session card'})});toast.push('ok',x.message);setDetail(d=>d&&x.record&&d.id===x.record.id?x.record:d);bump();}catch(e:any){toast.push('err',e.message)}};
 const completeSession=async(r:Row,override:boolean)=>{
  if(override){if(redeemDef)setAct({action:redeemDef,row:r,values:{adminOverride:true}});return;}
  try{const x:any=await api(`/modules/${res.key}/${r.id}/actions/redeem`,{method:'POST',body:'{}'});
   toast.push('ok',x.message,canUndo?{label:'Undo',onClick:()=>undoSession(r)}:undefined);
   setDetail(d=>d&&x.record&&d.id===x.record.id?x.record:d);bump();
  }catch(e:any){toast.push('err',e.message)}
 };
 // card buttons: Resume / Renew / Extend validity / Collect payment
 const cardAction=async(r:Row,a:'resume'|'renew'|'extend'|'invoice')=>{
  if(a==='invoice'){router.push(`/module/invoices/invoice-list?q=${encodeURIComponent(String(r.payload.invoiceNo||r.payload.customer))}`);return;}
  const def=res.actions.find(x=>x.key===(a==='extend'?'extend':a==='renew'?'renew':'resume'));
  if(!def||!meta.allowed(res.key,def)){toast.push('err',`You do not have permission to ${a} this package`);return;}
  if(a==='extend'){setFormErr('');setAct({action:def,row:r,values:{}});return;}
  if(a==='renew'&&!window.confirm('Create a renewal purchase and invoice for this package?'))return;
  try{finishAction(await api(`/modules/${res.key}/${r.id}/actions/${def.key}`,{method:'POST',body:'{}'}));}catch(e:any){toast.push('err',e.message)}
 };
 const moveCard=(r:Row,to:string)=>{
  const a=(res.actions||[]).find(x=>x.scope==='row'&&meta.allowed(res.key,x)&&(x.to===to||(x.key==='change_stage'&&to!=='converted'&&to!=='lost'))&&(!x.from||x.from.includes(r.status)));
  if(!a){toast.push('err',`No permitted action moves this ${res.singular.toLowerCase()} to ${pretty(to)}`);return;}
  if(a.key==='change_stage'){api(`/modules/${res.key}/${r.id}/actions/change_stage`,{method:'POST',body:JSON.stringify({stage:to})}).then(finishAction).catch(e=>toast.push('err',e.message));return;}
  startAction(a,r);
 };
 const saveForm=async(e:React.FormEvent)=>{
  e.preventDefault();if(!form)return;const fs=formList(res.fields);const miss=missingRequired(fs,form.values);if(miss.length){setFormErr(`Required: ${miss.join(', ')}`);return;}
  if(form.mode==='edit'&&res.confirmEdit&&!confirm('This is a high-risk configuration change and will be audited. Save?'))return;
  setBusy(true);setFormErr('');
  try{const body=Object.fromEntries(Object.entries(form.values).filter(([k])=>fs.some(f=>f.key===k)));
   const r:any=await api(form.mode==='create'?`/modules/${res.key}`:`/modules/${res.key}/${form.row!.id}`,{method:form.mode==='create'?'POST':'PATCH',body:JSON.stringify(body)});
   toast.push('ok',`${res.singular} ${form.mode==='create'?'created':'saved'}`);(r.warnings||[]).forEach((w:string)=>toast.push('info',w));
   setForm(null);setDetail(d=>d&&d.id===r.id?r:d);bump();
  }catch(e:any){setFormErr(e.message)}finally{setBusy(false)}
 };
 const closeForm=()=>{if(form?.dirty&&!confirm('Discard unsaved changes?'))return;setForm(null);};
 const archive=(r:Row)=>{const a=res.actions.find(x=>x.key==='archive');if(a)startAction(a,r);else if(confirm('Delete this record? This is audited.'))api(`/modules/${res.key}/${r.id}`,{method:'DELETE'}).then(()=>{toast.push('ok','Deleted');bump()}).catch(e=>toast.push('err',e.message));};
 const addNote=async()=>{if(!detail||!note.trim())return;const a=res.actions.find(x=>x.key==='add_note');if(!a)return;try{const r:any=await api(`/modules/${res.key}/${detail.id}/actions/add_note`,{method:'POST',body:JSON.stringify({note})});setNote('');setDetail(r.record);toast.push('ok','Note added');}catch(e:any){toast.push('err',e.message)}};

 const selIds=Object.keys(sel).filter(k=>sel[k]);
 const sortBy=(k:string)=>{if(sort===k)setDir(d=>d==='ASC'?'DESC':'ASC');else{setSort(k);setDir('ASC');}};

 const ActionMenu=({r,compact}:{r:Row;compact?:boolean})=>{const list=rowActions(r);if(!list.length)return null;const open=menu===r.id;
  return <div className='relative inline-block'><button className={compact?'icon-btn':'btn-outline !py-1.5'} aria-label='Actions' aria-expanded={open} onClick={e=>{e.stopPropagation();setMenu(open?'':r.id)}}>{compact?<MoreHorizontal size={15}/>:<><Zap size={13}/> Actions</>}</button>
   {open&&<><div className='fixed inset-0 z-30' onClick={()=>setMenu('')}/><div className='absolute right-0 mt-1 z-40 w-56 bg-white border border-slate-200 rounded-xl shadow-xl py-1 max-h-80 overflow-y-auto'>{list.map(a=><button key={a.key} onClick={()=>startAction(a,r)} className={`w-full text-left px-3 py-2 text-[13px] hover:bg-cream/50 ${a.tone==='danger'?'text-red-600':a.tone==='good'?'text-green-700':''}`}>{a.label}</button>)}</div></>}</div>;
 };

 const bar=<div className='flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 no-print'>
  <div><div className='text-xs text-gold uppercase tracking-[.18em]'>{mod.label}</div><h2 className='text-2xl font-semibold mt-1'>{sub.label}</h2>{sub.help&&<p className='text-sm text-muted mt-1 max-w-2xl'>{sub.help}</p>}</div>
  <div className='flex flex-wrap gap-2'>{(view==='orgsetup'?[]:pageActions).map((a,i)=>{const create=a.client==='create'&&!res.noCreate;return <button key={a.key} onClick={()=>startAction(a,null)} className={(i===0||a.tone==='primary')&&a.client!=='export'?'btn-primary':'btn-outline'}>{a.client==='create'||a.key==='invite'||a.key==='open'?<Plus size={15}/>:a.client==='import'?<Upload size={14}/>:a.client==='export'?<Download size={14}/>:a.client==='print'?<Printer size={14}/>:null}{a.label}{create?'':''}</button>})}
   {isWS&&sub.resource==='leads'&&mod.submodules.some(x=>x.slug==='distribute'&&(!x.roles||user?.role==='super_admin'||x.roles.includes(user?.role||'')))&&<button className='btn-outline' onClick={()=>router.push(`/module/${mod.key}/distribute`)}><Users size={14}/> Distribute</button>}
   {view!=='orgsetup'&&<button className='btn-outline' onClick={bump}><RefreshCw size={14}/> Refresh</button>}</div></div>;

 // ─── non-table views
 const extra=view==='analytics'?<AnalyticsView res={res} sub={sub} refreshKey={tick}/>
  :view==='availability'?<AvailabilityView onPick={p=>{const a=meta.resources.appointments;if(!meta.can('appointments','create')){toast.push('err','No permission to create appointments');return;}void a;openForm('create',undefined,{doctor:p.doctor,dateTime:p.dateTime,service:p.service});}}/>
  :view==='duplicates'?<DuplicatesView res={res} refreshKey={tick} onChanged={bump}/>
  :view==='matrix'?<MatrixView/>:view==='audit'?<AuditView/>:view==='overview'?<OverviewView/>
  :view==='import'?<ImportPage res={res} onDone={bump}/>
  :view==='distribute'?<DistributeView refreshKey={tick} onDone={bump}/>
  :view==='insights'?<InsightsView refreshKey={tick}/>
  :view==='agentreport'?<AgentReportView refreshKey={tick}/>
  :view==='reorder'?<ReorderView refreshKey={tick} onDone={bump}/>
  :view==='orgsetup'?<OrgSetupView refreshKey={tick}/>
  :view==='platforms'?<PlatformsView refreshKey={tick} accountRows={rows} canAct={k=>!!res.actions.find(a=>a.key===k&&meta.allowed(res.key,a))} onAction={(k,r)=>{const a=res.actions.find(x=>x.key===k);if(a)startAction(a,r);}} onCreate={preset=>openForm('create',undefined,preset)}/>
  :view==='inbox'?<InboxView res={res} tick={tick} rowActions={rowActions} onAction={(a,r)=>startAction(a,r)} onDetail={setDetail}
    onReply={async(r,text)=>{try{const x:any=await api(`/modules/${res.key}/${r.id}/actions/reply`,{method:'POST',body:JSON.stringify({message:text})});toast.push('ok',x.message);return true;}catch(e:any){toast.push('err',e.message);bump();return false;}}}/>:null;

 const calendarFilters=res.key==='appointments'?<select aria-label='Filter by doctor' className='field !w-52 !py-1.5' value={calDoctor} onChange={e=>setCalDoctor(e.target.value)}><option value=''>All doctors</option>{doctors.map(d=><option key={d} value={d}>{d}</option>)}</select>:null;
 const pl=isWS?20:limit;const shown=isWS?rows.slice((page-1)*pl,page*pl):rows;
 const tableView=<div className='panel'>
  {!isWS&&<div className='flex flex-col lg:flex-row gap-3 justify-between mb-4 no-print'>
   <div className='relative flex-1 max-w-lg'><Search size={16} className='absolute left-3 top-3 text-muted'/><input aria-label='Search' className='field pl-9' placeholder={`Search ${res.label.toLowerCase()}…`} value={q} onChange={e=>setQ(e.target.value)}/></div>
   <div className='flex flex-wrap gap-2'><select aria-label='Status filter' className='field !w-auto min-w-36' value={status} onChange={e=>setStatus(e.target.value)}><option value=''>All statuses</option>{res.statuses.map(s=><option key={s} value={s}>{pretty(s)}</option>)}</select>
   {(q||status)&&<button className='btn-outline' onClick={()=>{setQ('');setStatus('')}}>Clear</button>}</div></div>}
  {selIds.length>0&&<div className='flex flex-wrap items-center gap-2 bg-cream/60 border border-gold/30 rounded-xl px-3 py-2 mb-3 text-sm no-print'><b>{selIds.length} selected</b>{res.actions.filter(a=>a.scope==='row'&&!a.client&&meta.allowed(res.key,a)).slice(0,6).map(a=><button key={a.key} className='btn-outline !py-1' onClick={()=>startAction(a,null,selIds)}>{a.label}</button>)}
   <button className='btn-outline !py-1' onClick={()=>{const chosen=rows.filter(r=>sel[r.id]);const fs=res.fields.filter(f=>f.type!=='secret'&&f.type!=='file'&&!f.hidden);downloadCsv(`revere-${res.key}-selected.csv`,fs.map(f=>({key:f.key,label:f.label})),chosen.map(r=>r.payload));}}>Export selected</button><button className='ml-auto text-xs underline' onClick={()=>setSel({})}>Clear</button></div>}
  {error&&<div className='bg-red-50 text-red-700 rounded-xl p-3 text-sm mb-4' role='alert'>{error}</div>}
  <div className='overflow-x-auto'><table className='w-full text-left min-w-[760px]'><thead><tr><th className='w-8 no-print'><input type='checkbox' aria-label='Select all' checked={rows.length>0&&rows.every(r=>sel[r.id])} onChange={e=>setSel(Object.fromEntries(rows.map(r=>[r.id,e.target.checked])))}/></th>
   {cols.map(c=><th key={c.key}><button className='inline-flex items-center gap-1' onClick={()=>sortBy(c.key)}>{c.f?.label||titleCase(c.key)}<ArrowUpDown size={10} className={sort===c.key?'text-gold':'opacity-30'}/></button></th>)}<th><button className='inline-flex items-center gap-1' onClick={()=>sortBy('status')}>Status<ArrowUpDown size={10} className={sort==='status'?'text-gold':'opacity-30'}/></button></th><th className='text-right no-print'>Actions</th></tr></thead>
   <tbody>{loading?<tr><td colSpan={cols.length+3} className='py-12 text-center text-muted'>Loading records…</td></tr>:rows.length===0?<tr><td colSpan={cols.length+3} className='py-14 text-center text-muted'>{q||status?'No records match your filters.':`No ${res.label.toLowerCase()} yet.${canDo('create')&&!res.noCreate?' Use the button above to add the first one.':''}`}</td></tr>
   :shown.map(r=><tr key={r.id} className='hover:bg-slate-50/60'><td className='no-print'><input type='checkbox' aria-label='Select row' checked={!!sel[r.id]} onChange={e=>setSel(s=>({...s,[r.id]:e.target.checked}))}/></td>
    {cols.map((c,i)=><td key={c.key} className='max-w-[220px] truncate'>{c.key==='usage'?(()=>{const tot=Number(r.payload.purchased||0)+Number(r.payload.adjustments||0),used=Number(r.payload.redeemed||0);return <div className='min-w-[110px]'><b>{used}/{tot}</b> <span className='text-muted'>used</span><div className='h-1.5 rounded-full bg-slate-100 mt-1'><div className='h-1.5 rounded-full bg-gold' style={{width:`${tot?used/tot*100:0}%`}}/></div></div>;})():i===0?<button className='font-medium text-teal hover:underline text-left' onClick={()=>setDetail(r)}>{fmtValue(c.f,r.payload[c.key])}</button>:c.f?.type==='list'&&Array.isArray(r.payload[c.key])?<span className='flex gap-1 flex-wrap'>{r.payload[c.key].slice(0,3).map((t:string)=><span key={t} className='status neutral'>{t}</span>)}</span>:fmtValue(c.f,r.payload[c.key])}</td>)}
    <td><Status s={r.status}/></td>
    <td className='no-print'><div className='flex justify-end gap-1 items-center'><button title='View' aria-label='View' className='icon-btn' onClick={()=>setDetail(r)}><Eye size={15}/></button>{editable(r)&&<button title='Edit' aria-label='Edit' className='icon-btn' onClick={()=>openForm('edit',r)}><Pencil size={15}/></button>}<ActionMenu r={r} compact/></div></td></tr>)}</tbody></table></div>
  <div className='flex justify-between items-center pt-4 mt-3 border-t border-slate-100 text-xs text-muted no-print'><span>Showing {rows.length?((page-1)*pl+1):0}–{Math.min(page*pl,total)} of {total}</span><div className='flex gap-2 items-center'><button aria-label='Previous page' className='icon-btn' disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={16}/></button><span>Page {page} / {Math.max(1,Math.ceil(total/pl))}</span><button aria-label='Next page' className='icon-btn' disabled={page>=Math.ceil(total/pl)} onClick={()=>setPage(p=>p+1)}><ChevronRight size={16}/></button></div></div></div>;

 const layoutToggle=res.key==='customerpackages'?<div className='inline-flex rounded-xl border border-slate-200 overflow-hidden' role='group' aria-label='Layout'>{(['cards','table'] as const).map(l=><button key={l} onClick={()=>setLayout(l)} className={`px-3 py-2 text-xs capitalize ${layout===l?'bg-teal text-white':'bg-white text-muted'}`}>{l}</button>)}</div>:null;
 const pkgView=<div><div className='flex flex-col md:flex-row gap-3 justify-between mb-4 no-print'><div className='relative flex-1 max-w-lg'><Search size={16} className='absolute left-3 top-3 text-muted'/><input aria-label='Search' className='field pl-9' placeholder='Search customer or package…' value={q} onChange={e=>setQ(e.target.value)}/></div>
  <div className='flex gap-2'><select aria-label='Status filter' className='field !w-auto min-w-36' value={status} onChange={e=>setStatus(e.target.value)}><option value=''>All statuses</option>{res.statuses.map(s=><option key={s} value={s}>{pretty(s)}</option>)}</select>{layoutToggle}</div></div>
  {error&&<div className='bg-red-50 text-red-700 rounded-xl p-3 text-sm mb-4' role='alert'>{error}</div>}
  {loading?<div className='panel text-muted'>Loading packages…</div>:<SessionGrid rows={rows} res={res} isAdmin={isAdmin} canComplete={canComplete} canUndo={canUndo} onComplete={completeSession} onUndo={undoSession} onAction={cardAction} onOpen={setDetail}/>}
  <div className='flex justify-between items-center pt-4 text-xs text-muted no-print'><span>Showing {rows.length?((page-1)*limit+1):0}–{Math.min(page*limit,total)} of {total}</span><div className='flex gap-2 items-center'><button aria-label='Previous page' className='icon-btn' disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={16}/></button><span>Page {page} / {Math.max(1,Math.ceil(total/limit))}</span><button aria-label='Next page' className='icon-btn' disabled={page>=Math.ceil(total/limit)} onClick={()=>setPage(p=>p+1)}><ChevronRight size={16}/></button></div></div></div>;

 const liveRaw=rowsRaw.filter(r=>r.status!=='archived');
 const STAGES=['new','contacted','interested','consultation_requested','appointment_booked','visited','converted','lost'];
 const nowIsoStr=new Date().toISOString().slice(0,16);
 const open_=liveRaw.filter(r=>!['converted','lost','archived'].includes(r.status));
 const cnt=(st:string)=>liveRaw.filter(r=>r.status===st).length;
 const conv=cnt('converted');const rate=liveRaw.length?Math.round(conv/liveRaw.length*100):0;
 const overdue=open_.filter(r=>r.payload.nextFollowUp&&String(r.payload.nextFollowUp)<nowIsoStr).length;
 const unassigned=open_.filter(r=>!String(r.payload.owner||'').trim()).length;
 const anyFilter=!!(q||status||fSource||fOwner||fPriority||fCreated||fUnassigned);
 const clearAll=()=>{setQ('');setStatus('');setFSource('');setFOwner('');setFPriority('');setFCreated('');setFUnassigned(false);};
 const wsSel='field !w-auto !py-1.5 text-[13px]';
 const wsHeader=!isWS||isCust?null:<div className='space-y-4 mb-5 no-print'>
  <div className='grid grid-cols-2 lg:grid-cols-5 gap-3'>{[['Total leads',liveRaw.length,'in this view',''],['Open',open_.length,`${cnt('new')} new`,''],['Converted',conv,`${rate}% conversion`,'text-green-700'],['Need attention',overdue+unassigned,`${overdue} overdue · ${unassigned} unassigned`,overdue+unassigned?'text-red-600':''],['Lost',cnt('lost'),liveRaw.length?`${Math.round(cnt('lost')/liveRaw.length*100)}% of leads`:'—','']].map(([l,v,h,c])=><div key={String(l)} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5'><p className='text-[12px] text-muted'>{l}</p><p className={`text-2xl font-semibold mt-1 leading-tight ${c}`}>{v}</p><p className='text-[11.5px] text-muted mt-0.5 truncate'>{h}</p></div>)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-sm'><Search size={15} className='absolute left-3 top-2.5 text-muted'/><input aria-label='Search leads' className='field pl-9 !py-1.5 text-[13px]' placeholder='Search name, phone, email…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Source' className={wsSel} value={fSource} onChange={e=>setFSource(e.target.value)}><option value=''>All sources</option>{wsOpts.sources.map(x=><option key={x}>{x}</option>)}</select>
    <select aria-label='Owner' className={wsSel} value={fOwner} onChange={e=>setFOwner(e.target.value)}><option value=''>All owners</option>{wsOpts.owners.map(x=><option key={x}>{x}</option>)}</select>
    <select aria-label='Priority' className={wsSel} value={fPriority} onChange={e=>setFPriority(e.target.value)}><option value=''>Any priority</option><option value='high'>High</option><option value='medium'>Medium</option><option value='low'>Low</option></select>
    <select aria-label='Created' className={wsSel} value={fCreated} onChange={e=>setFCreated(e.target.value)}><option value=''>Any date</option><option value='today'>Today</option><option value='7'>Last 7 days</option><option value='30'>Last 30 days</option><option value='month'>This month</option></select>
    {anyFilter&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={clearAll}><XIcon size={13}/> Clear filters</button>}
    <div className='ml-auto inline-flex rounded-xl border border-slate-200 overflow-hidden' role='group' aria-label='View'>{([['list','List',ListIcon],['board','Board',Columns3]] as const).map(([k,l,I])=><button key={k} onClick={()=>setMode(k)} aria-pressed={mode===k} className={`px-3 py-1.5 text-[13px] inline-flex items-center gap-1.5 ${mode===k?'bg-teal text-white':'bg-white text-muted hover:text-ink'}`}><I size={14}/>{l}</button>)}</div></div>
   <div className='flex flex-wrap gap-1.5'>{[['','All',liveRaw.length] as [string,string,number],...STAGES.map(st=>[st,pretty(st),cnt(st)] as [string,string,number])].map(([k,l,n])=><button key={k||'all'} onClick={()=>{setStatus(k);setFUnassigned(false);}} className={`px-3 py-1 rounded-full text-[12.5px] border transition capitalize ${status===k?'bg-teal text-white border-teal':'bg-white border-slate-200 text-muted hover:text-ink hover:border-slate-300'}`}>{l} <b className={status===k?'text-white':'text-ink'}>{n}</b></button>)}<button onClick={()=>{setFUnassigned(u=>!u);setStatus('');}} className={`px-3 py-1 rounded-full text-[12.5px] border transition ${fUnassigned?'bg-amber-500 text-white border-amber-500':'bg-white border-amber-300 text-amber-700 hover:bg-amber-50'}`}>Unassigned <b>{unassigned}</b></button></div>
  </div></div>;
 const monthKey=new Date().toISOString().slice(0,7);
 const cScoped=rowsRaw.filter(r=>(!fVip||(fVip==='yes')===!!r.payload.vip)&&(!fConsent||(fConsent==='yes')===!!r.payload.marketingConsent));
 const cBase=cScoped.filter(r=>!['archived','merged'].includes(r.status));
 const cVipN=cBase.filter(r=>r.payload.vip).length;const cConsentN=cBase.filter(r=>r.payload.marketingConsent).length;
 const cNew=cBase.filter(r=>String(r.created_at).slice(0,7)===monthKey).length;const cLtv=cBase.reduce((s,r)=>s+(Number(r.payload.lifetimeValue)||0),0);
 const pctOf=(n:number)=>cBase.length?Math.round(n/cBase.length*100):0;
 const cAny=!!(q||status||fSource||fVip||fConsent||fCreated);
 const cClear=()=>{setQ('');setStatus('');setFSource('');setFVip('');setFConsent('');setFCreated('');};
 const custHeader=!isCust?null:<div className='space-y-4 mb-5 no-print'>
  <div className='grid grid-cols-2 lg:grid-cols-5 gap-3'>{[['Total customers',cBase.length,`${cBase.filter(r=>r.status==='active').length} active · ${cBase.filter(r=>r.status==='inactive').length} inactive`,''],['New this month',cNew,'added this month',''],['VIP',cVipN,`${pctOf(cVipN)}% of customers`,''],['Marketing opt-in',cConsentN,`${pctOf(cConsentN)}% can be messaged`,''],['Lifetime value',money(cLtv),cBase.length?`avg ${money(cLtv/cBase.length)}`:'—','']].map(([l,v,h])=><div key={String(l)} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5'><p className='text-[12px] text-muted'>{l}</p><p className='text-2xl font-semibold mt-1 leading-tight truncate'>{v}</p><p className='text-[11.5px] text-muted mt-0.5 truncate'>{h}</p></div>)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-sm'><Search size={15} className='absolute left-3 top-2.5 text-muted'/><input aria-label='Search customers' className='field pl-9 !py-1.5 text-[13px]' placeholder='Search name, phone, email…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Source' className={wsSel} value={fSource} onChange={e=>setFSource(e.target.value)}><option value=''>All sources</option>{wsOpts.sources.map(x=><option key={x}>{x}</option>)}</select>
    <select aria-label='VIP' className={wsSel} value={fVip} onChange={e=>setFVip(e.target.value)}><option value=''>All customers</option><option value='yes'>VIP only</option><option value='no'>Not VIP</option></select>
    <select aria-label='Marketing' className={wsSel} value={fConsent} onChange={e=>setFConsent(e.target.value)}><option value=''>Any marketing status</option><option value='yes'>Opted in</option><option value='no'>Opted out</option></select>
    <select aria-label='Created' className={wsSel} value={fCreated} onChange={e=>setFCreated(e.target.value)}><option value=''>Any join date</option><option value='today'>Today</option><option value='7'>Last 7 days</option><option value='30'>Last 30 days</option><option value='month'>This month</option></select>
    {cAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={cClear}><XIcon size={13}/> Clear filters</button>}</div>
   <div className='flex flex-wrap gap-1.5'>{[['','All',cBase.length] as [string,string,number],...['active','inactive','merged','archived'].map(st=>[st,pretty(st),cScoped.filter(r=>r.status===st).length] as [string,string,number])].map(([k,l,n])=><button key={k||'all'} onClick={()=>setStatus(k)} className={`px-3 py-1 rounded-full text-[12.5px] border transition capitalize ${status===k?'bg-teal text-white border-teal':'bg-white border-slate-200 text-muted hover:text-ink hover:border-slate-300'}`}>{l} <b className={status===k?'text-white':'text-ink'}>{n}</b></button>)}</div>
  </div></div>;

 // ─── Follow-ups board: today's work per person, grouped by urgency
 const pad2=(n:number)=>String(n).padStart(2,'0');const nowD=new Date();const todayS=`${nowD.getFullYear()}-${pad2(nowD.getMonth()+1)}-${pad2(nowD.getDate())}`;const nowS=`${todayS}T${pad2(nowD.getHours())}:${pad2(nowD.getMinutes())}`;
 const fuOnlyOverdue=isFU&&sub.filter?.special==='overdue';
 const fuDone=(r:Row)=>['completed','unreachable'].includes(r.status);
 const fuDate=(r:Row)=>String(r.payload.dueDate||'').slice(0,10);
 const fuBucket=(r:Row):'done'|'overdue'|'today'|'upcoming'=>fuDone(r)?'done':fuOnlyOverdue||(fuDate(r)&&fuDate(r)<todayS)?'overdue':fuDate(r)===todayS||!fuDate(r)?'today':'upcoming';
 const doneToday=(r:Row)=>fuDone(r)&&String(r.payload.completedAt||r.updated_at||'').slice(0,10)===todayS;
 const fuBase=isFU?rowsRaw.filter(r=>r.status!=='archived'):[];
 const fuAgents=useMemo(()=>{const m=new Map<string,{name:string;overdue:number;today:number;done:number}>();
  fuBase.forEach(r=>{const n=String(r.payload.assignee||'Unassigned');const e=m.get(n)||{name:n,overdue:0,today:0,done:0};const b=fuBucket(r);if(b==='overdue')e.overdue++;else if(b==='today')e.today++;else if(b==='done'&&doneToday(r))e.done++;m.set(n,e);});
  return [...m.values()].filter(e=>e.overdue+e.today+e.done>0).sort((a,b)=>(b.overdue+b.today)-(a.overdue+a.today)||a.name.localeCompare(b.name));},[fuBase,todayS]); // eslint-disable-line
 const fuScope=fuBase.filter(r=>!fuAgent||String(r.payload.assignee||'Unassigned')===fuAgent).filter(r=>!fuType||r.payload.type===fuType).filter(r=>!fuPrio||r.payload.priority===fuPrio).filter(r=>!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase()));
 const fuCounts={overdue:fuScope.filter(r=>fuBucket(r)==='overdue').length,today:fuScope.filter(r=>fuBucket(r)==='today').length,upcoming:fuScope.filter(r=>fuBucket(r)==='upcoming').length,done:fuScope.filter(doneToday).length};
 const fuTotals={due:fuAgents.reduce((s,a)=>s+a.overdue+a.today,0),overdue:fuAgents.reduce((s,a)=>s+a.overdue,0),done:fuAgents.reduce((s,a)=>s+a.done,0)};
 const fuPct=fuTotals.due+fuTotals.done?Math.round(fuTotals.done/(fuTotals.due+fuTotals.done)*100):100;
 const TYPE_ICON:Record<string,any>={Call:PhoneIcon,WhatsApp:MessageCircle,Email:MailIcon,Visit:MapPin,Other:ClockIcon};
 const AV=['#17343B','#B89A63','#3F8F6B','#D08A3C','#6B8E9B','#C25B5B'];
 const dueText=(r:Row)=>{const d=String(r.payload.dueDate||'');const day=d.slice(0,10);const t=d.slice(11,16);const b=fuBucket(r);
  if(b==='overdue'){const n=Math.max(1,Math.round((Date.parse(todayS)-Date.parse(day))/864e5));return `${n} day${n===1?'':'s'} overdue`;}
  if(b==='today')return t?`Today ${t}`:'Today';if(b==='done')return `Done ${fmtDate(String(r.payload.completedAt||r.updated_at))}`;
  const tm=new Date(nowD);tm.setDate(nowD.getDate()+1);const tmS=`${tm.getFullYear()}-${pad2(tm.getMonth()+1)}-${pad2(tm.getDate())}`;return day===tmS?`Tomorrow ${t}`:fmtDate(d);};
 const SEC:[string,string,string,'overdue'|'today'|'upcoming'|'done'][]=[['Overdue','Past their date — call these first','#C25B5B','overdue'],['Today','Due today','#D08A3C','today'],['Upcoming','Coming up','#6B8E9B','upcoming'],['Done today','Finished earlier today','#3F8F6B','done']];
 const fuRows=(b:string)=>fuScope.filter(r=>b==='done'?doneToday(r):fuBucket(r)===b).sort((x,y)=>String(x.payload.dueDate||'').localeCompare(String(y.payload.dueDate||'')));
 const completeAct=res?.actions.find(a=>a.key==='complete');
 const fuView=!isFU?null:<div className='space-y-6'>
  <section className='rounded-3xl bg-gradient-to-br from-teal to-teal/80 text-white p-6 md:p-7 relative overflow-hidden'>
   <div className='absolute -right-10 -top-10 w-48 h-48 rounded-full bg-white/5'/><div className='absolute right-24 -bottom-16 w-40 h-40 rounded-full bg-gold/10'/>
   <div className='relative flex flex-wrap items-end justify-between gap-6'>
    <div><p className='text-[12px] uppercase tracking-[.18em] text-white/60'>Follow-ups · {nowD.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</p>
     <p className='text-4xl md:text-5xl font-semibold mt-2 leading-none'>{fuOnlyOverdue?fuTotals.overdue:fuTotals.due} <span className='text-lg font-normal text-white/70'>{fuOnlyOverdue?'overdue':'to do now'}</span></p>
     <p className='text-sm text-white/70 mt-3'>{fuOnlyOverdue?(fuTotals.overdue?'Oldest first — these are waiting for a call':'Nothing is late. Great work!'):`${fuTotals.done} done today${fuTotals.overdue?` · ${fuTotals.overdue} overdue`:''}`}</p></div>
    {!fuOnlyOverdue&&<div className='min-w-[230px] flex-1 max-w-xs'><div className='flex justify-between text-[12px] text-white/70 mb-1.5'><span>Today's progress</span><b className='text-white'>{fuPct}%</b></div>
     <div className='h-2.5 rounded-full bg-white/20'><div className='h-2.5 rounded-full bg-gold transition-all duration-500' style={{width:`${fuPct}%`}}/></div></div>}
   </div></section>

  {fuAgents.length>0&&<section>
   <div className='flex items-end justify-between mb-3'><h3 className='font-semibold'>{fuOnlyOverdue?'Who is behind':'Who has what today'}</h3>{fuAgent&&<button className='text-[13px] text-teal hover:underline' onClick={()=>setFuAgent('')}>Show everyone</button>}</div>
   <div className='grid sm:grid-cols-2 xl:grid-cols-3 gap-3'>{fuAgents.map((a,i)=>{const tot=a.overdue+a.today+a.done;const on=fuAgent===a.name;
    return <button key={a.name} onClick={()=>setFuAgent(on?'':a.name)} aria-pressed={on} className={`text-left bg-white rounded-2xl border p-4 transition hover:shadow-md ${on?'border-teal ring-2 ring-teal/15':'border-slate-100'}`}>
     <div className='flex items-center gap-3'><span className='w-10 h-10 rounded-full grid place-items-center text-white font-semibold shrink-0' style={{background:AV[i%AV.length]}}>{a.name[0]}</span>
      <div className='min-w-0 flex-1'><p className='font-medium truncate leading-tight'>{a.name}</p><p className='text-[12px] text-muted'>{fuOnlyOverdue?`${a.overdue} waiting for a call`:`${a.done} of ${tot} done today`}</p></div>
      {a.overdue>0&&<span className='text-[11.5px] bg-red-50 text-red-700 rounded-full px-2 py-0.5 whitespace-nowrap'>{a.overdue} overdue</span>}</div>
     {!fuOnlyOverdue&&<><div className='h-2 rounded-full bg-slate-100 mt-3'><div className='h-2 rounded-full bg-green-500 transition-all duration-500' style={{width:`${tot?a.done/tot*100:0}%`}}/></div>
     <div className='flex gap-4 mt-2.5 text-[12.5px]'><span className='text-amber-700'><b>{a.today}</b> today</span><span className='text-red-600'><b>{a.overdue}</b> overdue</span><span className='text-green-700'><b>{a.done}</b> done</span></div></>}</button>;})}</div></section>}

  <div className='flex flex-wrap items-center gap-2 no-print'>
   {!fuOnlyOverdue&&<div className='inline-flex rounded-full bg-white border border-slate-200 p-1' role='group' aria-label='Show'>{([['all','All'],['overdue',`Overdue ${fuCounts.overdue}`],['today',`Today ${fuCounts.today}`],['upcoming',`Upcoming ${fuCounts.upcoming}`],['done',`Done today ${fuCounts.done}`]] as const).map(([k,l])=><button key={k} onClick={()=>setFuTab(k)} aria-pressed={fuTab===k} className={`px-3.5 py-1.5 rounded-full text-[13px] transition ${fuTab===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>}
   <div className='relative flex-1 min-w-[180px] max-w-xs'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search follow-ups' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search…' value={q} onChange={e=>setQ(e.target.value)}/></div>
   <select aria-label='Type' className='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal' value={fuType} onChange={e=>setFuType(e.target.value)}><option value=''>Any type</option>{['Call','WhatsApp','Email','Visit','Other'].map(t=><option key={t}>{t}</option>)}</select>
   <select aria-label='Priority' className='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal' value={fuPrio} onChange={e=>setFuPrio(e.target.value)}><option value=''>Any priority</option><option value='high'>High</option><option value='medium'>Medium</option><option value='low'>Low</option></select>
   {(fuType||fuPrio||q||fuAgent)&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setFuType('');setFuPrio('');setQ('');setFuAgent('');}}><XIcon size={13}/> Clear filters</button>}
   {fuAgent&&<span className='inline-flex items-center gap-1.5 text-[12.5px] bg-cream text-teal rounded-full pl-3 pr-1.5 py-1.5'>{fuAgent}<button aria-label='Clear agent' onClick={()=>setFuAgent('')} className='w-5 h-5 grid place-items-center rounded-full hover:bg-white/70'><XIcon size={12}/></button></span>}</div>

  {loading&&!rowsRaw.length?<div className='h-48 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
  :SEC.filter(([,,,b])=>fuOnlyOverdue?b==='overdue':fuTab==='all'||fuTab===b).map(([title,sub_,color,b])=>{const list=fuRows(b);if(!list.length&&fuTab==='all')return null;
   return <section key={b} className='bg-white rounded-3xl border border-slate-100 overflow-hidden'>
    <header className='flex items-center gap-2.5 px-5 py-3.5 border-b border-slate-100'><i className='w-2.5 h-2.5 rounded-full' style={{background:color}}/><h3 className='font-semibold'>{title}</h3><span className='text-[12px] bg-slate-100 text-slate-600 rounded-full px-2 py-0.5'>{list.length}</span><span className='text-[12px] text-muted hidden sm:inline'>{sub_}</span></header>
    {list.length===0?<p className='text-sm text-muted text-center py-8'>Nothing here.</p>
    :<ul className='divide-y divide-slate-100'>{list.slice(0,60).map(r=>{const TI=TYPE_ICON[String(r.payload.type)]||ClockIcon;const who=String(r.payload.assignee||'Unassigned');const ai=Math.max(0,fuAgents.findIndex(a=>a.name===who));const pr=String(r.payload.priority||'');
     return <li key={r.id} className='flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 hover:bg-slate-50/70'>
      <span className='w-9 h-9 rounded-full grid place-items-center shrink-0' style={{background:`${color}1f`,color}}><TI size={16}/></span>
      <div className='min-w-0 flex-1 basis-56'><button className='block text-left font-medium text-sm truncate hover:underline max-w-full' onClick={()=>setDetail(r)}>{r.payload.title}</button><p className='text-[12.5px] text-muted truncate'>{r.payload.relatedTo||'—'}{r.payload.type?` · ${r.payload.type}`:''}</p></div>
      <span className='inline-flex items-center gap-2 text-[12.5px] w-36 shrink-0'><span className='w-6 h-6 rounded-full grid place-items-center text-white text-[11px] font-semibold' style={{background:AV[ai%AV.length]}}>{who[0]}</span><span className='truncate'>{who}</span></span>
      <span className={`text-[12.5px] w-32 shrink-0 ${b==='overdue'?'text-red-600 font-medium':b==='done'?'text-green-700':'text-muted'}`}>{dueText(r)}</span>
      {pr&&<span className={`text-[11.5px] rounded-full px-2 py-0.5 shrink-0 ${pr==='high'?'bg-red-50 text-red-700':pr==='medium'?'bg-amber-50 text-amber-700':'bg-slate-100 text-slate-600'}`}>{pr}</span>}
      <span className='flex items-center gap-1.5 ml-auto no-print'>{b!=='done'&&completeAct&&meta.allowed(res!.key,completeAct)&&<button className='btn-primary !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(completeAct,r)}><CheckCircle2 size={13}/> Done</button>}<ActionMenu r={r} compact/></span></li>;})}</ul>}
   </section>;})}
  {!loading&&fuTab==='all'&&SEC.every(([,,,b])=>fuRows(b).length===0)&&<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-muted text-sm'>No follow-ups match. 🎉</div>}
 </div>;

 // ─── Call log: day-by-day feed with filters
 const clAll=isCL?rowsRaw.filter(r=>r.status!=='archived'):[];
 const clDay=(r:Row)=>String(r.payload.calledAt||r.created_at||'').slice(0,10);
 const clMs=(k:string)=>{const d=new Date();const iso2=(x:Date)=>`${x.getFullYear()}-${pad2(x.getMonth()+1)}-${pad2(x.getDate())}`;if(k==='today')return [iso2(d),iso2(d)];const f=new Date(d);if(k==='7')f.setDate(d.getDate()-6);else if(k==='30')f.setDate(d.getDate()-29);else return ['',''];return [iso2(f),iso2(d)];};
 const clAgents=[...new Set(clAll.map(r=>String(r.payload.agent||'')).filter(Boolean))].sort();
 const clOutcomes=[...new Set(clAll.map(r=>String(r.payload.outcome||'')).filter(Boolean))].sort();
 const [clFrom,clTo]=clMs(clRange);
 const clRows=clAll.filter(r=>(!clAgent||r.payload.agent===clAgent)&&(!clOutcome||r.payload.outcome===clOutcome)&&(!clResult||r.status===clResult)&&(!clFrom||(clDay(r)>=clFrom&&clDay(r)<=clTo))&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase())))
  .sort((a,b)=>String(b.payload.calledAt||b.created_at).localeCompare(String(a.payload.calledAt||a.created_at)));
 const clConn=clRows.filter(r=>r.status==='connected');const clMin=clConn.reduce((s,r)=>s+(Number(r.payload.durationMin)||0),0);
 const clAppt=clRows.filter(r=>r.payload.outcome==='Appointment booked').length;
 const clAny=!!(q||clAgent||clOutcome||clResult||clRange!=='all');
 const clClear=()=>{setQ('');setClAgent('');setClOutcome('');setClResult('');setClRange('all');};
 const clShown=clRows.slice(0,clShow);
 const clGroups:[string,Row[]][]=[];clShown.forEach(r=>{const d=clDay(r);const g=clGroups[clGroups.length-1];if(g&&g[0]===d)g[1].push(r);else clGroups.push([d,[r]]);});
 const clTitle=(d:string)=>{if(d===todayS)return 'Today';const y=new Date(nowD);y.setDate(nowD.getDate()-1);if(d===`${y.getFullYear()}-${pad2(y.getMonth()+1)}-${pad2(y.getDate())}`)return 'Yesterday';return d?new Date(d+'T00:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'}):'Unknown date';};
 const clStyle=(r:Row):[any,string,string]=>{const o=String(r.payload.outcome||'');
  if(o==='Appointment booked')return [CalendarCheck,'#3F8F6B','#E8F4EE'];
  if(/Interested/.test(o))return [PhoneIncoming,'#3F8F6B','#E8F4EE'];
  if(/Needs time/.test(o))return [PhoneIncoming,'#D08A3C','#FBF1E3'];
  if(/Not interested/.test(o))return [PhoneIncoming,'#C25B5B','#FBECEC'];
  return [PhoneMissed,'#66757A','#EEF1F2'];};
 const clSel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';
 const clView=!isCL?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{[[PhoneCall,'Calls',clRows.length,'in this view','#17343B'],[PhoneIncoming,'Connected',clConn.length,clRows.length?`${Math.round(clConn.length/clRows.length*100)}% answered`:'—','#3F8F6B'],[Timer2,'Avg call',clConn.length?`${Math.round(clMin/clConn.length*10)/10} min`:'—',`${clMin} min talked`,'#D08A3C'],[CalendarCheck,'Appointments',clAppt,'booked on a call','#B89A63']].map(([I,l,v,h,c]:any)=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>

  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3 no-print'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-sm'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search calls' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search lead, agent or what was said…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Agent' className={clSel} value={clAgent} onChange={e=>setClAgent(e.target.value)}><option value=''>All agents</option>{clAgents.map(a=><option key={a}>{a}</option>)}</select>
    <select aria-label='Outcome' className={clSel} value={clOutcome} onChange={e=>setClOutcome(e.target.value)}><option value=''>Any outcome</option>{clOutcomes.map(a=><option key={a}>{a}</option>)}</select>
    {clAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={clClear}><XIcon size={13}/> Clear filters</button>}</div>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Period'>{([['all','All time'],['today','Today'],['7','Last 7 days'],['30','Last 30 days']] as const).map(([k,l])=><button key={k} onClick={()=>setClRange(k)} aria-pressed={clRange===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${clRange===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
    <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Result'>{([['','Any result'],['connected','Connected'],['not_connected','Not connected']] as const).map(([k,l])=><button key={k||'any'} onClick={()=>setClResult(k)} aria-pressed={clResult===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${clResult===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div></div>
  </div>

  {loading&&!rowsRaw.length?<div className='h-48 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
  :clRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-muted text-sm'>{clAny?'No calls match these filters.':'No calls logged yet.'}</div>
  :<div className='space-y-5'>{clGroups.map(([day,list])=><section key={day} className='bg-white rounded-3xl border border-slate-100 overflow-hidden'>
   <header className='flex items-center gap-2.5 px-5 py-3 border-b border-slate-100 bg-slate-50/50'><h3 className='font-semibold text-sm'>{clTitle(day)}</h3><span className='text-[12px] bg-white border border-slate-200 text-slate-600 rounded-full px-2 py-0.5'>{list.length} call{list.length===1?'':'s'}</span><span className='text-[12px] text-muted'>{list.filter(r=>r.status==='connected').length} connected</span></header>
   <ul className='divide-y divide-slate-100'>{list.map(r=>{const [I,c,bg]=clStyle(r);const ag=String(r.payload.agent||'—');const ai=Math.max(0,clAgents.indexOf(ag));const t=String(r.payload.calledAt||'').slice(11,16);const mins=Number(r.payload.durationMin)||0;
    return <li key={r.id} className='flex gap-4 px-5 py-4 hover:bg-slate-50/60'>
     <span className='w-10 h-10 rounded-full grid place-items-center shrink-0 mt-0.5' style={{background:bg,color:c}}><I size={17}/></span>
     <div className='min-w-0 flex-1'>
      <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
       <button className='font-semibold text-sm hover:underline' onClick={()=>router.push(`/module/leads/lead-list?q=${encodeURIComponent(String(r.payload.lead||''))}`)}>{r.payload.lead}</button>
       <span className='text-[12px] font-medium rounded-full px-2.5 py-0.5' style={{background:bg,color:c}}>{r.payload.outcome}</span>
       {r.payload.stageAfter&&<span className='text-[11.5px] text-muted bg-slate-100 rounded-full px-2 py-0.5 capitalize'>→ {pretty(String(r.payload.stageAfter))}</span>}
       <span className='ml-auto text-[12px] text-muted tabular-nums'>{t}{mins?` · ${mins} min`:''}</span></div>
      {r.payload.summary&&<p className='text-[13.5px] text-slate-700 mt-1.5 leading-relaxed'>“{r.payload.summary}”</p>}
      <p className='text-[12px] text-muted mt-2 flex items-center gap-1.5'><span className='w-5 h-5 rounded-full grid place-items-center text-white text-[10px] font-semibold' style={{background:AV[ai%AV.length]}}>{ag[0]}</span>{ag}{r.payload.phone?` · ${r.payload.phone}`:''}</p></div></li>;})}</ul></section>)}
   {clRows.length>clShow&&<div className='text-center'><button className='btn-outline !rounded-full' onClick={()=>setClShow(n=>n+30)}>Show more ({clRows.length-clShow} left)</button></div>}</div>}
 </div>;

 // ─── Product list: summary, charts, filters and a friendlier list
 const prAll=isPR?rowsRaw.filter(r=>r.status!=='archived'):[];
 const qty=(r:Row)=>Number(r.payload.quantity)||0;const lvl=(r:Row)=>Number(r.payload.reorderLevel)||0;
 const prLevel=(r:Row):'out'|'low'|'ok'=>qty(r)<=0?'out':lvl(r)>0&&qty(r)<=lvl(r)?'low':'ok';
 const cost=(r:Row)=>Number(r.payload.unitCost)||0;const sell=(r:Row)=>Number(r.payload.sellingPrice)||0;
 const prCats=[...new Set(prAll.map(r=>String(r.payload.category||'')).filter(Boolean))].sort();
 const prSups=[...new Set(prAll.map(r=>String(r.payload.supplier||'')).filter(Boolean))].sort();
 const prRows=prAll.filter(r=>(!prCat||r.payload.category===prCat)&&(!prSup||r.payload.supplier===prSup)&&(!prStat||r.status===prStat)&&(!prLv||prLevel(r)===prLv)&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase())));
 const prValue=prRows.reduce((s,r)=>s+qty(r)*cost(r),0);
 const prLow=prAll.filter(r=>prLevel(r)==='low').length;const prOut=prAll.filter(r=>prLevel(r)==='out').length;const prOk=prAll.length-prLow-prOut;
 const prMargins=prRows.filter(r=>sell(r)>0&&cost(r)>0).map(r=>(sell(r)-cost(r))/sell(r)*100);const prAvgMargin=prMargins.length?Math.round(prMargins.reduce((a,b)=>a+b,0)/prMargins.length):0;
 const prByCat=Object.entries(prRows.reduce((m:Record<string,number>,r)=>{const k=String(r.payload.category||'Other');m[k]=(m[k]||0)+qty(r)*cost(r);return m;},{})).map(([label,value])=>({label,value:Math.round(value)})).sort((a,b)=>b.value-a.value);
 const prAny=!!(q||prCat||prSup||prStat||prLv);
 const prClear=()=>{setQ('');setPrCat('');setPrSup('');setPrStat('');setPrLv('');};
 const prShown=prRows.sort((a,b)=>String(a.payload.name).localeCompare(String(b.payload.name))).slice(0,prShow);
 const prSel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';
 const CATCOL=['#17343B','#B89A63','#3F8F6B','#D08A3C','#6B8E9B','#C25B5B','#8A6F3E'];
 const prView=!isPR?null:<div className='space-y-6'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([
   [Boxes,'Products',prRows.length,`${prCats.length} categories`,'#17343B',''],
   [Wallet2,'Stock value',money(prValue),'at cost price','#3F8F6B',''],
   [AlertTriangle,'Low stock',prLow,prOut?`${prOut} out of stock`:'need reordering','#D08A3C','low'],
   [TrendingUp,'Avg margin',`${prAvgMargin}%`,'selling vs cost','#B89A63','']] as any[]).map(([I,l,v,h,c,go])=>{const Tag:any=go?'button':'div';return <Tag key={l} onClick={go?()=>setPrLv(prLv===go?'':go):undefined} className={`text-left bg-white rounded-2xl border px-4 py-3.5 flex items-center gap-3 ${go?'hover:shadow-md transition cursor-pointer':''} ${go&&prLv===go?'border-teal ring-2 ring-teal/15':'border-slate-100'}`}><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight truncate'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></Tag>;})}</div>

  <div className='grid lg:grid-cols-5 gap-5'>
   <section className='lg:col-span-3 bg-white rounded-3xl border border-slate-100 p-5'>
    <h3 className='font-semibold mb-1'>Stock value by category</h3><p className='text-[12px] text-muted mb-4'>How much money is tied up in each group of products</p>
    {prByCat.length===0?<p className='text-sm text-muted py-8 text-center'>No products.</p>:<PieChart data={prByCat} money_/>}</section>
   <section className='lg:col-span-2 bg-white rounded-3xl border border-slate-100 p-5'>
    <h3 className='font-semibold mb-1'>Stock health</h3><p className='text-[12px] text-muted mb-5'>Click a part to filter the list</p>
    <div className='flex h-4 rounded-full overflow-hidden bg-slate-100' role='img' aria-label='Stock health'>{[['ok',prOk,'#3F8F6B'],['low',prLow,'#D08A3C'],['out',prOut,'#C25B5B']].map(([k,n,c]:any)=>n>0&&<button key={k} title={`${k}: ${n}`} onClick={()=>setPrLv(prLv===k?'':k)} className='h-full transition-all hover:brightness-110' style={{width:`${n/Math.max(prAll.length,1)*100}%`,background:c}}/>)}</div>
    <ul className='mt-5 space-y-3'>{[['ok','Well stocked',prOk,'#3F8F6B'],['low','Running low',prLow,'#D08A3C'],['out','Out of stock',prOut,'#C25B5B']].map(([k,l,n,c]:any)=><li key={k}><button onClick={()=>setPrLv(prLv===k?'':k)} className={`w-full flex items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-slate-50 ${prLv===k?'bg-slate-50 ring-1 ring-slate-200':''}`}><i className='w-3 h-3 rounded-full shrink-0' style={{background:c}}/><span className='flex-1 text-sm'>{l}</span><b className='tabular-nums'>{n}</b><span className='w-10 text-right text-[12px] text-muted'>{prAll.length?Math.round(n/prAll.length*100):0}%</span></button></li>)}</ul></section>
  </div>

  <div className='bg-white rounded-2xl border border-slate-100 p-4 flex flex-wrap items-center gap-2 no-print'>
   <div className='relative flex-1 min-w-[200px] max-w-xs'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search products' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search name, SKU or supplier…' value={q} onChange={e=>setQ(e.target.value)}/></div>
   <select aria-label='Category' className={prSel} value={prCat} onChange={e=>setPrCat(e.target.value)}><option value=''>All categories</option>{prCats.map(c=><option key={c}>{c}</option>)}</select>
   <select aria-label='Supplier' className={prSel} value={prSup} onChange={e=>setPrSup(e.target.value)}><option value=''>All suppliers</option>{prSups.map(c=><option key={c}>{c}</option>)}</select>
   <select aria-label='Stock level' className={prSel} value={prLv} onChange={e=>setPrLv(e.target.value as any)}><option value=''>Any stock level</option><option value='ok'>Well stocked</option><option value='low'>Running low</option><option value='out'>Out of stock</option></select>
   <select aria-label='Status' className={prSel} value={prStat} onChange={e=>setPrStat(e.target.value)}><option value=''>Any status</option><option value='active'>Active</option><option value='blocked'>Blocked</option></select>
   {prAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={prClear}><XIcon size={13}/> Clear filters</button>}</div>

  {loading&&!rowsRaw.length?<div className='h-48 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
  :prRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{prAny?'No products match these filters.':'No products yet.'}</div>
  :<section className='bg-white rounded-3xl border border-slate-100 overflow-hidden'>
   <header className='hidden md:grid grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_minmax(0,1.3fr)_minmax(0,1.3fr)_auto] gap-4 px-5 py-3 border-b border-slate-100 bg-slate-50/60 text-[11.5px] uppercase tracking-wide text-muted'><span>Product</span><span>Stock</span><span>Supplier</span><span>Price</span><span className='w-[88px] text-right'>Actions</span></header>
   <ul className='divide-y divide-slate-100'>{prShown.map(r=>{const lv=prLevel(r);const c=lv==='out'?'#C25B5B':lv==='low'?'#D08A3C':'#3F8F6B';const pct=lvl(r)?Math.min(100,qty(r)/(lvl(r)*2)*100):100;const cat=String(r.payload.category||'—');const ci=Math.max(0,prCats.indexOf(cat));const mg=sell(r)>0&&cost(r)>0?Math.round((sell(r)-cost(r))/sell(r)*100):null;
    return <li key={r.id} className='grid md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_minmax(0,1.3fr)_minmax(0,1.3fr)_auto] gap-x-4 gap-y-2 items-center px-5 py-3.5 hover:bg-slate-50/70'>
     <div className='flex items-center gap-3 min-w-0'><span className='w-10 h-10 rounded-xl grid place-items-center text-white font-semibold shrink-0' style={{background:CATCOL[ci%CATCOL.length]}}>{String(r.payload.name||'?')[0]}</span>
      <div className='min-w-0'><button className='block text-left font-medium text-sm truncate hover:underline max-w-full' onClick={()=>setDetail(r)}>{r.payload.name}</button><p className='text-[12px] text-muted truncate'>{r.payload.sku} · {cat}{r.status!=='active'?` · ${r.status}`:''}</p></div></div>
     <div><div className='flex items-baseline justify-between gap-2'><span className='text-sm'><b style={{color:c}}>{qty(r)}</b><span className='text-muted text-[12px]'> {r.payload.unit||'in stock'}</span></span><span className='text-[11.5px] rounded-full px-2 py-0.5' style={{background:`${c}1a`,color:c}}>{lv==='out'?'Out of stock':lv==='low'?'Low':'In stock'}</span></div>
      <div className='h-1.5 rounded-full bg-slate-100 mt-1.5'><div className='h-1.5 rounded-full transition-all' style={{width:`${Math.max(pct,qty(r)>0?4:0)}%`,background:c}}/></div><p className='text-[11px] text-muted mt-1'>reorder at {lvl(r)||'—'}</p></div>
     <p className='text-[13px] text-slate-700 truncate'>{r.payload.supplier||<span className='text-muted'>—</span>}</p>
     <div><p className='text-sm font-medium'>{money(sell(r))}</p><p className='text-[11.5px] text-muted'>cost {money(cost(r))}{mg!==null?` · ${mg}% margin`:''}</p></div>
     <div className='flex items-center justify-end gap-1 no-print w-[88px]'><button title='View' aria-label='View' className='icon-btn' onClick={()=>setDetail(r)}><Eye size={15}/></button>{editable(r)&&<button title='Edit' aria-label='Edit' className='icon-btn' onClick={()=>openForm('edit',r)}><Pencil size={15}/></button>}<ActionMenu r={r} compact/></div></li>;})}</ul>
   {prRows.length>prShow&&<div className='text-center py-4 border-t border-slate-100'><button className='btn-outline !rounded-full' onClick={()=>setPrShow(n=>n+25)}>Show more ({prRows.length-prShow} left)</button></div>}
  </section>}
 </div>;

 // ─── Integration hub: simple cards for outside services
 const hubAll=isHUB?rowsRaw.filter(r=>r.status!=='archived'):[];
 const HUB_ICON:Record<string,any>={'Messaging':MessageCircle,'Lead capture':Target,'Advertising':Megaphone,'Analytics':BarChart3,'Payments':CreditCard,'Storage':Cloud};
 const HUB_COL:Record<string,string>={'Messaging':'#25A06B','Lead capture':'#17343B','Advertising':'#D08A3C','Analytics':'#6B8E9B','Payments':'#B89A63','Storage':'#8A6F3E'};
 const hubCats=[...new Set(hubAll.map(r=>String(r.payload.category||'Other')))];
 const hubRows=hubAll.filter(r=>(!hubCat||r.payload.category===hubCat)&&(!hubStat||(hubStat==='on'?r.status==='configured':hubStat==='error'?r.status==='error':r.status==='disconnected'))&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase())));
 const hubOn=hubAll.filter(r=>r.status==='configured').length;
 const hubAgo=(iso:any)=>{const t=Date.parse(String(iso||''));if(isNaN(t))return 'never';const m=Math.round((Date.now()-t)/60000);return m<60?`${Math.max(m,1)} min ago`:m<1440?`${Math.floor(m/60)} h ago`:`${Math.floor(m/1440)} d ago`;};
 const connectAct=res?.actions.find(a=>a.key==='connect');const disconnectAct=res?.actions.find(a=>a.key==='disconnect');const testAct=res?.actions.find(a=>a.key==='test_connection');
 const hubSel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';
 const hubView=!isHUB?null:<div className='space-y-6'>
  <section className='bg-white rounded-3xl border border-slate-100 p-6 flex flex-wrap items-center justify-between gap-5'>
   <div><p className='text-[12px] uppercase tracking-[.16em] text-muted'>Connected services</p><p className='text-4xl font-semibold mt-1.5 leading-none'>{hubOn}<span className='text-lg font-normal text-muted'> of {hubAll.length}</span></p></div>
   <div className='flex-1 min-w-[220px] max-w-md'><div className='h-2.5 rounded-full bg-slate-100'><div className='h-2.5 rounded-full bg-teal transition-all duration-500' style={{width:`${hubAll.length?hubOn/hubAll.length*100:0}%`}}/></div><p className='text-[12.5px] text-muted mt-2'>{hubOn===0?'Nothing is connected yet. Pick a service below to get started.':`${hubAll.length-hubOn} more can be connected whenever you need them.`}</p></div></section>

  <div className='flex flex-wrap items-center gap-2 no-print'>
   <div className='relative flex-1 min-w-[200px] max-w-xs'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search services' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search services…' value={q} onChange={e=>setQ(e.target.value)}/></div>
   <div className='inline-flex flex-wrap gap-1.5' role='group' aria-label='Category'>{[['','All',hubAll.length] as [string,string,number],...hubCats.map(c=>[c,c,hubAll.filter(r=>r.payload.category===c).length] as [string,string,number])].map(([k,l,n])=><button key={k||'all'} onClick={()=>setHubCat(k)} aria-pressed={hubCat===k} className={`px-3.5 py-1.5 rounded-full text-[12.5px] border transition ${hubCat===k?'bg-teal text-white border-teal':'bg-white border-slate-200 text-muted hover:text-ink hover:border-slate-300'}`}>{l} <b className={hubCat===k?'text-white':'text-ink'}>{n}</b></button>)}</div>
   <select aria-label='Status' className={hubSel} value={hubStat} onChange={e=>setHubStat(e.target.value)}><option value=''>Any status</option><option value='on'>Connected</option><option value='off'>Not connected</option><option value='error'>Needs attention</option></select>
   {(q||hubCat||hubStat)&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setHubCat('');setHubStat('');}}><XIcon size={13}/> Clear filters</button>}</div>

  {loading&&!rowsRaw.length?<div className='grid sm:grid-cols-2 xl:grid-cols-3 gap-4'>{[0,1,2].map(i=><div key={i} className='h-44 rounded-3xl bg-white border border-slate-100 animate-pulse'/>)}</div>
  :hubRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>No services match these filters.</div>
  :<div className='grid sm:grid-cols-2 xl:grid-cols-3 gap-4'>{hubRows.map(r=>{const cat=String(r.payload.category||'Other');const I=HUB_ICON[cat]||Plug2;const c=HUB_COL[cat]||'#66757A';const on=r.status==='configured';const bad=r.status==='error';
   return <article key={r.id} className='bg-white rounded-3xl border border-slate-100 p-5 flex flex-col hover:shadow-md transition'>
    <header className='flex items-start gap-3'><span className='w-11 h-11 rounded-2xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={20}/></span>
     <div className='min-w-0 flex-1'><h3 className='font-semibold leading-tight truncate'>{r.payload.name}</h3><p className='text-[12.5px] text-muted truncate'>{r.payload.provider} · {cat}</p></div>
     <span className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium px-2.5 py-1 rounded-full whitespace-nowrap ${on?'bg-green-50 text-green-700':bad?'bg-red-50 text-red-700':'bg-slate-100 text-slate-600'}`}><i className={`w-1.5 h-1.5 rounded-full ${on?'bg-green-500':bad?'bg-red-500':'bg-slate-400'}`}/>{on?'Connected':bad?'Needs attention':'Not connected'}</span></header>
    <p className='text-[12.5px] text-muted mt-4 flex-1'>{on?`Last synced ${hubAgo(r.payload.lastSync)} · ${r.payload.environment==='production'?'Live':'Test mode'}`:bad?(r.payload.lastError||'Something went wrong. Reconnect to fix it.'):'Not set up yet.'}</p>
    <footer className='flex items-center gap-2 mt-4 pt-4 border-t border-slate-100'>
     {!on&&connectAct&&meta.allowed(res!.key,connectAct)&&<button className='btn-primary !rounded-full !py-1.5 !text-[13px]' onClick={()=>startAction(connectAct,r)}><Plus size={13}/> {bad?'Reconnect':'Connect'}</button>}
     {on&&testAct&&<button className='btn-outline !rounded-full !py-1.5 !text-[13px]' onClick={()=>startAction(testAct,r)}><CheckCircle2 size={13}/> Test</button>}
     {on&&disconnectAct&&meta.allowed(res!.key,disconnectAct)&&<button className='text-[13px] text-red-600 hover:underline ml-1' onClick={()=>startAction(disconnectAct,r)}>Disconnect</button>}
     <span className='ml-auto no-print'><ActionMenu r={r} compact/></span></footer></article>;})}</div>}
 </div>;

 // ─── Appointment list: day-by-day schedule with quick actions and filters
 const apAll=isAP?rowsRaw.filter(r=>r.status!=='archived'):[];
 const apDay=(r:Row)=>String(r.payload.dateTime||'').slice(0,10);
 const apTime=(r:Row)=>String(r.payload.dateTime||'').slice(11,16);
 const apRange=(k:string):[string,string]=>{const d=new Date();const iso3=(x:Date)=>`${x.getFullYear()}-${pad2(x.getMonth()+1)}-${pad2(x.getDate())}`;const a=new Date(d),b=new Date(d);
  if(k==='today')return [iso3(d),iso3(d)];if(k==='tomorrow'){a.setDate(d.getDate()+1);return [iso3(a),iso3(a)];}
  if(k==='week'){a.setDate(d.getDate()-((d.getDay()+1)%7));b.setDate(a.getDate()+6);return [iso3(a),iso3(b)];}
  if(k==='month')return [iso3(new Date(d.getFullYear(),d.getMonth(),1)),iso3(new Date(d.getFullYear(),d.getMonth()+1,0))];return ['',''];};
 const apDocs=[...new Set(apAll.map(r=>String(r.payload.doctor||'')).filter(Boolean))].sort();
 const apSvcs=[...new Set(apAll.map(r=>String(r.payload.service||'')).filter(Boolean))].sort();
 const apSrcs=[...new Set(apAll.map(r=>String(r.payload.source||'')).filter(Boolean))].sort();
 const [apFrom,apTo]=apRange(apWhen);
 const apScope=apAll.filter(r=>(!apDoc||r.payload.doctor===apDoc)&&(!apSvc||r.payload.service===apSvc)&&(!apSrc||r.payload.source===apSrc)&&(!apFrom||(apDay(r)>=apFrom&&apDay(r)<=apTo))&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase())));
 const apRows=apScope.filter(r=>!apStat||r.status===apStat).sort((a,b)=>{const fa=apDay(a)>=todayS,fb=apDay(b)>=todayS;if(fa!==fb)return fa?-1:1;const c=String(a.payload.dateTime).localeCompare(String(b.payload.dateTime));return fa?c:-c;});
 const apCnt=(s:string)=>apScope.filter(r=>r.status===s).length;
 const apToday=apScope.filter(r=>apDay(r)===todayS).length;
 const apUpcoming=apScope.filter(r=>apDay(r)>=todayS&&['pending','confirmed','rescheduled','checked_in','in_progress'].includes(r.status)).length;
 const apMissed=apCnt('cancelled')+apCnt('no_show');
 const apAny=!!(q||apDoc||apSvc||apSrc||apWhen!=='all'||apStat);
 const apClear=()=>{setQ('');setApDoc('');setApSvc('');setApSrc('');setApWhen('all');setApStat('');};
 const AP_ST:Record<string,[string,string,string]>={pending:['Pending','#B7791F','#FDF3DC'],confirmed:['Confirmed','#1F6F8B','#E3F1F7'],checked_in:['Checked in','#6B46C1','#EEE8FA'],in_progress:['In progress','#2B6CB0','#E3EEFB'],completed:['Completed','#2F855A','#E4F4EA'],cancelled:['Cancelled','#C53030','#FCE8E8'],rescheduled:['Rescheduled','#66757A','#EEF1F2'],no_show:['No show','#9B2C2C','#F9E3E3']};
 const AP_NEXT:Record<string,[string,string]>={pending:['confirm','Confirm'],rescheduled:['confirm','Confirm'],confirmed:['check_in','Check in'],checked_in:['start_consultation','Start'],in_progress:['complete','Complete']};
 const apTitle=(d:string)=>{if(d===todayS)return 'Today';const t=new Date(nowD);t.setDate(nowD.getDate()+1);if(d===`${t.getFullYear()}-${pad2(t.getMonth()+1)}-${pad2(t.getDate())}`)return 'Tomorrow';const y=new Date(nowD);y.setDate(nowD.getDate()-1);if(d===`${y.getFullYear()}-${pad2(y.getMonth()+1)}-${pad2(y.getDate())}`)return 'Yesterday';return d?new Date(d+'T00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):'No date';};
 const apShown=apRows.slice(0,apShow);const apGroups:[string,Row[]][]=[];apShown.forEach(r=>{const d=apDay(r);const g=apGroups[apGroups.length-1];if(g&&g[0]===d)g[1].push(r);else apGroups.push([d,[r]]);});
 const apSel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';
 const apView=!isAP?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[CalendarCheck,'Appointments',apScope.length,'in this view','#17343B'],[ClockIcon,'Today',apToday,`${apUpcoming} still to come`,'#1F6F8B'],[CheckCircle2,'Completed',apCnt('completed'),apScope.length?`${Math.round(apCnt('completed')/apScope.length*100)}% of all`:'—','#2F855A'],[AlertTriangle,'Missed',apMissed,`${apCnt('cancelled')} cancelled · ${apCnt('no_show')} no-show`,'#C53030']] as any[]).map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>

  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3 no-print'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-xs'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search appointments' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search customer, service or doctor…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Doctor' className={apSel} value={apDoc} onChange={e=>setApDoc(e.target.value)}><option value=''>All doctors</option>{apDocs.map(x=><option key={x}>{x}</option>)}</select>
    <select aria-label='Service' className={apSel} value={apSvc} onChange={e=>setApSvc(e.target.value)}><option value=''>All services</option>{apSvcs.map(x=><option key={x}>{x}</option>)}</select>
    <select aria-label='Source' className={apSel} value={apSrc} onChange={e=>setApSrc(e.target.value)}><option value=''>Any source</option>{apSrcs.map(x=><option key={x}>{x}</option>)}</select>
    {apAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={apClear}><XIcon size={13}/> Clear filters</button>}</div>
   <div className='flex flex-wrap items-center gap-3'>
    <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='When'>{([['all','All time'],['today','Today'],['tomorrow','Tomorrow'],['week','This week'],['month','This month']] as const).map(([k,l])=><button key={k} onClick={()=>setApWhen(k)} aria-pressed={apWhen===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${apWhen===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
    <div className='flex flex-wrap gap-1.5'>{[['','All',apScope.length] as [string,string,number],...Object.keys(AP_ST).map(k=>[k,AP_ST[k][0],apCnt(k)] as [string,string,number])].filter(([k,,n])=>!k||n>0||apStat===k).map(([k,l,n])=><button key={k||'all'} onClick={()=>setApStat(apStat===k?'':k)} aria-pressed={apStat===k} className={`px-3 py-1 rounded-full text-[12.5px] border transition ${apStat===k?'bg-teal text-white border-teal':'bg-white border-slate-200 text-muted hover:text-ink hover:border-slate-300'}`}>{l} <b className={apStat===k?'text-white':'text-ink'}>{n}</b></button>)}</div></div>
  </div>

  {loading&&!rowsRaw.length?<div className='h-48 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
  :apRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{apAny?'No appointments match these filters.':'No appointments yet.'}</div>
  :<div className='space-y-5'>{apGroups.map(([day,list])=><section key={day} className='bg-white rounded-3xl border border-slate-100 overflow-hidden'>
   <header className='flex items-center gap-2.5 px-5 py-3 border-b border-slate-100 bg-slate-50/50'><h3 className={`font-semibold text-sm ${day===todayS?'text-teal':''}`}>{apTitle(day)}</h3><span className='text-[12px] bg-white border border-slate-200 text-slate-600 rounded-full px-2 py-0.5'>{list.length} appointment{list.length===1?'':'s'}</span></header>
   <ul className='divide-y divide-slate-100'>{list.slice().sort((a,b)=>String(a.payload.dateTime).localeCompare(String(b.payload.dateTime))).map(r=>{const st=AP_ST[r.status]||[r.status,'#66757A','#EEF1F2'];const nx=AP_NEXT[r.status];const act=nx?rowActions(r).find(a=>a.key===nx[0]):undefined;const cust=String(r.payload.customer||'?');const ci=Math.max(0,apDocs.indexOf(String(r.payload.doctor||'')));
    return <li key={r.id} className='flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 hover:bg-slate-50/70'>
     <div className='w-16 shrink-0'><p className='text-base font-semibold tabular-nums leading-tight'>{apTime(r)||'—'}</p><p className='text-[11.5px] text-muted'>{r.payload.duration?`${r.payload.duration} min`:''}</p></div>
     <span className='w-10 h-10 rounded-full grid place-items-center text-white font-semibold shrink-0' style={{background:AV[ci%AV.length]}}>{cust[0]}</span>
     <div className='min-w-0 flex-1 basis-52'><button className='block text-left font-medium text-sm truncate hover:underline max-w-full' onClick={()=>setDetail(r)}>{cust}</button><p className='text-[12.5px] text-muted truncate'>{r.payload.service}{r.payload.doctor?` · ${r.payload.doctor}`:''}</p></div>
     {r.payload.source&&<span className='text-[11.5px] rounded-full px-2.5 py-0.5 bg-slate-100 text-slate-600 hidden sm:inline'>{r.payload.source}</span>}
     <span className='text-[12px] font-medium rounded-full px-2.5 py-1 whitespace-nowrap' style={{background:st[2],color:st[1]}}>{st[0]}</span>
     <span className='flex items-center gap-1.5 ml-auto no-print'>{act&&nx&&<button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(act,r)}>{nx[1]}</button>}{editable(r)&&<button title='Edit' aria-label='Edit' className='icon-btn' onClick={()=>openForm('edit',r)}><Pencil size={15}/></button>}<ActionMenu r={r} compact/></span></li>;})}</ul></section>)}
   {apRows.length>apShow&&<div className='text-center'><button className='btn-outline !rounded-full' onClick={()=>setApShow(n=>n+40)}>Show more ({apRows.length-apShow} left)</button></div>}</div>}
 </div>;

 // ─── Doctor schedule: one card per doctor with a weekly grid and time off
 const dsAll=isDS?rowsRaw.filter(r=>r.status!=='archived'):[];
 const DAYS=['Sat','Sun','Mon','Tue','Wed','Thu','Fri'];
 const dsMin=(t:any)=>{const m=/^(\d{1,2}):(\d{2})/.exec(String(t||''));return m?Number(m[1])*60+Number(m[2]):0;};
 const dsHrs=(r:Row)=>Math.max(0,dsMin(r.payload.endTime)-dsMin(r.payload.startTime))/60;
 const dsType=(r:Row)=>String(r.payload.type||'available');
 const dsTypeCol:Record<string,[string,string,string]>={available:['Working','#2F855A','#E4F4EA'],blocked:['Blocked','#B7791F','#FDF3DC'],leave:['On leave','#C53030','#FCE8E8'],holiday:['Holiday','#6B46C1','#EEE8FA']};
 const dsSearch=(r:Row)=>!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase());
 const dsScope=dsAll.filter(r=>(!dsDoc||r.payload.doctor===dsDoc)&&(!dsKind||dsType(r)===dsKind)&&(!dsDay||r.payload.day===dsDay)&&dsSearch(r));
 const dsDoctors=[...new Set([...dsAll.map(r=>String(r.payload.doctor||'')),...dsNames].filter(Boolean))].sort();
 const dsShownDocs=dsDoctors.filter(d=>(!dsDoc||d===dsDoc)&&(dsScope.some(r=>r.payload.doctor===d)||(!dsKind&&!dsDay&&!q)));
 const dsWeekHours=dsAll.filter(r=>dsType(r)==='available'&&r.payload.day&&(!dsDoc||r.payload.doctor===dsDoc)).reduce((s,r)=>s+dsHrs(r),0);
 const dsOffNow=dsAll.filter(r=>dsType(r)!=='available'&&(!r.payload.dateTo||String(r.payload.dateTo)>=todayS)&&(!dsDoc||r.payload.doctor===dsDoc));
 const dsAway=dsOffNow.filter(r=>r.payload.dateFrom&&String(r.payload.dateFrom)<=todayS&&String(r.payload.dateTo||r.payload.dateFrom)>=todayS).length;
 const dsAny=!!(q||dsDoc||dsKind||dsDay);
 const dsClear=()=>{setQ('');setDsDoc('');setDsKind('');setDsDay('');};
 const dsFmtD=(d:any)=>d?new Date(String(d).slice(0,10)+'T00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'}):'';
 const dsSel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';
 const dsOpen=(r:Row)=>editable(r)?openForm('edit',r):setDetail(r);
 const dsView=!isDS?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[Users,'Doctors',dsDoctors.length,'with a schedule or listed','#17343B'],[ClockIcon,'Hours per week',`${Math.round(dsWeekHours*10)/10} h`,'total working time','#2F855A'],[CalendarCheck,'Away now',dsAway,'on leave or blocked today','#C53030'],[AlertTriangle,'Time off ahead',dsOffNow.length,'leave, blocks and holidays','#B7791F']] as any[]).map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>

  <div className='bg-white rounded-2xl border border-slate-100 p-4 flex flex-wrap items-center gap-2 no-print'>
   <div className='relative flex-1 min-w-[200px] max-w-xs'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search schedule' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search doctor or reason…' value={q} onChange={e=>setQ(e.target.value)}/></div>
   <select aria-label='Doctor' className={dsSel} value={dsDoc} onChange={e=>setDsDoc(e.target.value)}><option value=''>All doctors</option>{dsDoctors.map(x=><option key={x}>{x}</option>)}</select>
   <select aria-label='Day' className={dsSel} value={dsDay} onChange={e=>setDsDay(e.target.value)}><option value=''>Any day</option>{DAYS.map(x=><option key={x}>{x}</option>)}</select>
   <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Type'>{([['','All'],['available','Working'],['blocked','Blocked'],['leave','Leave'],['holiday','Holiday']] as const).map(([k,l])=><button key={k||'all'} onClick={()=>setDsKind(k)} aria-pressed={dsKind===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${dsKind===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
   {dsAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={dsClear}><XIcon size={13}/> Clear filters</button>}</div>

  {loading&&!rowsRaw.length?<div className='h-56 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
  :dsShownDocs.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{dsAny?'No schedules match these filters.':'No schedules yet. Use “Add Availability” to start.'}</div>
  :<div className='space-y-5'>{dsShownDocs.map((doc,di)=>{const mine=dsScope.filter(r=>r.payload.doctor===doc);const weekly=mine.filter(r=>r.payload.day);const off=mine.filter(r=>!r.payload.day).sort((a,b)=>String(a.payload.dateFrom||'').localeCompare(String(b.payload.dateFrom||'')));
   const hrs=weekly.filter(r=>dsType(r)==='available').reduce((s,r)=>s+dsHrs(r),0);const slot=weekly.find(r=>dsType(r)==='available')?.payload.slotMinutes;const none=mine.length===0;
   return <article key={doc} className='bg-white rounded-3xl border border-slate-100 p-5'>
    <header className='flex flex-wrap items-center gap-3'>
     <span className='w-11 h-11 rounded-full grid place-items-center text-white font-semibold shrink-0' style={{background:AV[di%AV.length]}}>{doc.replace(/^Dr\.?\s*/i,'')[0]}</span>
     <div className='min-w-0 flex-1'><h3 className='font-semibold leading-tight truncate'>{doc}</h3><p className='text-[12.5px] text-muted'>{none?'No schedule yet':`${Math.round(hrs*10)/10} h per week${slot?` · ${slot} min slots`:''}`}</p></div>
     {canDo('create')&&<button className='btn-outline !rounded-full !py-1.5 !text-[13px] no-print' onClick={()=>openForm('create',undefined,{doctor:doc,type:'available'})}><Plus size={13}/> Add time</button>}</header>
    {none?<p className='text-sm text-muted mt-4'>This doctor has no working hours set, so no one can book them. Add the days they work.</p>:<>
    <div className='mt-4 grid grid-cols-7 gap-2 min-w-[640px] overflow-x-auto'>{DAYS.map(d=>{const items=weekly.filter(r=>r.payload.day===d).sort((a,b)=>dsMin(a.payload.startTime)-dsMin(b.payload.startTime));
     return <div key={d} className={`rounded-2xl border p-2.5 min-h-[84px] ${items.length?'border-slate-200 bg-white':'border-dashed border-slate-200 bg-slate-50/60'}`}>
      <p className={`text-[11.5px] font-semibold uppercase tracking-wide mb-1.5 ${items.length?'text-ink':'text-muted'}`}>{d}</p>
      {items.length===0?<p className='text-[12px] text-muted'>Off</p>:<ul className='space-y-1.5'>{items.map(r=>{const c=dsTypeCol[dsType(r)]||dsTypeCol.available;return <li key={r.id}><button onClick={()=>dsOpen(r)} title={`${c[0]} · click to ${editable(r)?'edit':'view'}`} className='w-full text-left rounded-lg px-2 py-1 text-[12px] font-medium tabular-nums hover:brightness-95 transition' style={{background:c[2],color:c[1]}}>{String(r.payload.startTime||'').slice(0,5)}–{String(r.payload.endTime||'').slice(0,5)}</button></li>;})}</ul>}</div>;})}</div></>}
    {off.length>0&&<div className='mt-4 pt-4 border-t border-slate-100'><p className='text-[12px] text-muted mb-2'>Time off and blocks</p>
     <div className='flex flex-wrap gap-2'>{off.map(r=>{const c=dsTypeCol[dsType(r)]||dsTypeCol.blocked;const past=r.payload.dateTo&&String(r.payload.dateTo)<todayS;const a=dsFmtD(r.payload.dateFrom),b=dsFmtD(r.payload.dateTo);
      return <button key={r.id} onClick={()=>dsOpen(r)} className={`inline-flex items-center gap-2 rounded-full pl-3 pr-3.5 py-1.5 text-[12.5px] transition hover:brightness-95 ${past?'opacity-50':''}`} style={{background:c[2],color:c[1]}}><b>{c[0]}</b><span>{a}{b&&b!==a?` – ${b}`:''}</span>{r.payload.reason&&<span className='opacity-75 hidden sm:inline'>· {r.payload.reason}</span>}</button>;})}</div></div>}
   </article>;})}</div>}
 </div>;

 // ─── Check-in queue: three lanes (expected → waiting → with doctor)
 const quAll=isQU?rowsRaw.filter(r=>['confirmed','checked_in','in_progress'].includes(r.status)):[];
 const quDay=(r:Row)=>String(r.payload.dateTime||'').slice(0,10);
 const quTimeOf=(r:Row)=>String(r.payload.dateTime||'').slice(11,16);
 const quSince=(r:Row,label:string)=>{const a=(Array.isArray(r.payload.activity)?r.payload.activity:[]).find((x:any)=>x.action===label);return a?String(a.at):'';};
 const quMins=(iso:string)=>iso?Math.max(0,Math.round((Date.now()-Date.parse(iso))/60000)):0;
 const quDocs=[...new Set(quAll.map(r=>String(r.payload.doctor||'')).filter(Boolean))].sort();
 const quSvcs=[...new Set(quAll.map(r=>String(r.payload.service||'')).filter(Boolean))].sort();
 const quScope=quAll.filter(r=>(quWhen==='all'||quDay(r)===todayS)&&(!quDoc||r.payload.doctor===quDoc)&&(!quSvc||r.payload.service===quSvc)&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase())));
 const quLane=(s:string)=>quScope.filter(r=>r.status===s).sort((a,b)=>s==='checked_in'?quSince(a,'Check-in').localeCompare(quSince(b,'Check-in')):String(a.payload.dateTime).localeCompare(String(b.payload.dateTime)));
 const quExp=quLane('confirmed'),quWait=quLane('checked_in'),quDoctor=quLane('in_progress');
 const quAvg=quWait.length?Math.round(quWait.reduce((s,r)=>s+quMins(quSince(r,'Check-in')),0)/quWait.length):0;
 const quLate=quExp.filter(r=>quDay(r)===todayS&&quTimeOf(r)&&`${todayS}T${quTimeOf(r)}`<nowS).length;
 const quAny=!!(q||quDoc||quSvc||quWhen!=='today');
 const quSel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';
 const quLanes:[string,string,Row[],string,string,string,[string,string]|null][]=[
  ['confirmed','Expected','Confirmed, not arrived yet' as any,'#1F6F8B','#E3F1F7',quExp as any,['check_in','Check in']] as any,
  ['checked_in','Waiting','Arrived, waiting for the doctor' as any,'#6B46C1','#EEE8FA',quWait as any,['start_consultation','Start']] as any,
  ['in_progress','With the doctor','Consultation in progress' as any,'#2B6CB0','#E3EEFB',quDoctor as any,['complete','Complete']] as any];
 const quView=!isQU?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[CalendarCheck,'Expected',quExp.length,quLate?`${quLate} running late`:'on schedule','#1F6F8B'],[Users,'Waiting now',quWait.length,quWait.length?`avg wait ${quAvg} min`:'nobody waiting','#6B46C1'],[Boxes,'With doctor',quDoctor.length,'consultations running','#2B6CB0'],[CheckCircle2,'In the queue',quScope.length,quWhen==='today'?'today':'all days','#2F855A']] as any[]).map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>

  <div className='bg-white rounded-2xl border border-slate-100 p-4 flex flex-wrap items-center gap-2 no-print'>
   <div className='relative flex-1 min-w-[200px] max-w-xs'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search queue' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search customer or service…' value={q} onChange={e=>setQ(e.target.value)}/></div>
   <select aria-label='Doctor' className={quSel} value={quDoc} onChange={e=>setQuDoc(e.target.value)}><option value=''>All doctors</option>{quDocs.map(x=><option key={x}>{x}</option>)}</select>
   <select aria-label='Service' className={quSel} value={quSvc} onChange={e=>setQuSvc(e.target.value)}><option value=''>All services</option>{quSvcs.map(x=><option key={x}>{x}</option>)}</select>
   <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Days'>{([['today','Today'],['all','All days']] as const).map(([k,l])=><button key={k} onClick={()=>setQuWhen(k)} aria-pressed={quWhen===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${quWhen===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
   {quAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setQuDoc('');setQuSvc('');setQuWhen('today');}}><XIcon size={13}/> Clear filters</button>}</div>

  {loading&&!rowsRaw.length?<div className='grid lg:grid-cols-3 gap-4'>{[0,1,2].map(i=><div key={i} className='h-64 rounded-3xl bg-white border border-slate-100 animate-pulse'/>)}</div>
  :<div className='grid lg:grid-cols-3 gap-4 items-start'>{quLanes.map(([st,title,sub_,c,bg,list_,nx]:any)=>{const list=list_ as Row[];
   return <section key={st} className='rounded-3xl border border-slate-100 bg-slate-50/60 p-3'>
    <header className='flex items-center gap-2.5 px-2 py-2'><i className='w-2.5 h-2.5 rounded-full' style={{background:c}}/><h3 className='font-semibold'>{title}</h3><span className='text-[12px] rounded-full px-2 py-0.5 font-medium' style={{background:bg,color:c}}>{list.length}</span><span className='text-[11.5px] text-muted ml-auto hidden xl:inline'>{sub_}</span></header>
    {list.length===0?<p className='text-sm text-muted text-center py-10'>{st==='checked_in'?'Nobody waiting':st==='in_progress'?'No one with a doctor':'No one expected'}</p>
    :<ul className='space-y-2.5'>{list.map(r=>{const act=nx?rowActions(r).find(a=>a.key===nx[0]):undefined;const cust=String(r.payload.customer||'?');const di=Math.max(0,quDocs.indexOf(String(r.payload.doctor||'')));
     const wait=st==='checked_in'?quMins(quSince(r,'Check-in')):0;const inSvc=st==='in_progress'?quMins(quSince(r,'Start Consultation')):0;
     const late=st==='confirmed'&&quDay(r)===todayS&&quTimeOf(r)&&`${todayS}T${quTimeOf(r)}`<nowS?Math.round((Date.now()-Date.parse(`${todayS}T${quTimeOf(r)}`))/60000):0;
     const pastDay=st==='confirmed'&&quDay(r)<todayS;
     return <li key={r.id} className='bg-white rounded-2xl border border-slate-100 p-3.5 shadow-sm'>
      <div className='flex items-start gap-3'><span className='w-10 h-10 rounded-full grid place-items-center text-white font-semibold shrink-0' style={{background:AV[di%AV.length]}}>{cust[0]}</span>
       <div className='min-w-0 flex-1'><button className='block text-left font-medium text-sm truncate hover:underline max-w-full' onClick={()=>setDetail(r)}>{cust}</button><p className='text-[12.5px] text-muted truncate'>{r.payload.service}</p><p className='text-[12px] text-muted truncate'>{r.payload.doctor}</p></div>
       <div className='text-right shrink-0'><p className='text-base font-semibold tabular-nums leading-tight'>{quTimeOf(r)}</p>{quWhen==='all'&&<p className='text-[11px] text-muted'>{fmtDate(String(r.payload.dateTime)).split(',')[0]}</p>}</div></div>
      <div className='flex items-center justify-between gap-2 mt-3'>
       <span className='text-[12px]'>{st==='checked_in'?<span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${wait>30?'bg-red-50 text-red-700':wait>15?'bg-amber-50 text-amber-800':'bg-green-50 text-green-700'}`}><ClockIcon size={12}/> waiting {wait} min</span>
        :st==='in_progress'?<span className='inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium bg-blue-50 text-blue-700'><ClockIcon size={12}/> {inSvc?`${inSvc} min in`:'in progress'}</span>
        :pastDay?<span className='inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium bg-red-50 text-red-700'>missed day</span>:late>0?<span className='inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium bg-red-50 text-red-700'><AlertTriangle size={12}/> {late} min late</span>:<span className='text-muted'>on time</span>}</span>
       <span className='flex items-center gap-1.5 no-print'>{act&&nx&&<button className='btn-primary !rounded-full !py-1.5 !px-3.5 text-[13px]' onClick={()=>startAction(act,r)}>{nx[1]}</button>}<ActionMenu r={r} compact/></span></div></li>;})}</ul>}
   </section>;})}</div>}
 </div>;

 // ─── Patients: cards with medical info up front, plus registration and history in one place
 const ptAll=isPT?rowsRaw.filter(r=>r.status!=='archived'):[];
 const ptAge=(r:Row):number|null=>{const d=Date.parse(String(r.payload.dateOfBirth||''));if(isNaN(d))return null;const a=new Date(d);let y=nowD.getFullYear()-a.getFullYear();const m=nowD.getMonth()-a.getMonth();if(m<0||(m===0&&nowD.getDate()<a.getDate()))y--;return y>=0?y:null;};
 const ptList=(v:any)=>String(v||'').split(/[,;\n]/).map(x=>x.trim()).filter(x=>x&&!/^(none|no|nil|n\/a|nka|-)(?![a-z])/i.test(x));
 const ptBands:[string,string,(a:number)=>boolean][]=[['child','Child (0–12)',a=>a<=12],['teen','Teen (13–17)',a=>a>=13&&a<=17],['adult','Adult (18–59)',a=>a>=18&&a<=59],['senior','Senior (60+)',a=>a>=60]];
 const ptBlood=[...new Set(ptAll.map(r=>String(r.payload.bloodGroup||'').trim()).filter(Boolean))].sort();
 const ptScope=ptAll.filter(r=>(!ptGender||r.payload.gender===ptGender)&&(!ptBloodF||String(r.payload.bloodGroup||'').trim()===ptBloodF)&&(!ptStat||r.status===ptStat)
  &&(!ptAgeF||(()=>{const a=ptAge(r);const b=ptBands.find(x=>x[0]===ptAgeF);return a!==null&&!!b&&b[2](a);})())
  &&(!ptFlag||(ptFlag==='allergy'?ptList(r.payload.allergies).length>0:ptFlag==='alert'?!!String(r.payload.alerts||'').trim():!!String(r.payload.medicalHistory||'').trim()&&!/^(none|no|nil|n\/a|-)(?![a-z])/i.test(String(r.payload.medicalHistory||'').trim())))
  &&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase())));
 const ptRows=[...ptScope].sort((a,b)=>String(a.payload.name).localeCompare(String(b.payload.name)));
 const ptMonth=ptAll.filter(r=>String(r.created_at).slice(0,7)===todayS.slice(0,7)).length;
 const ptAllergy=ptAll.filter(r=>ptList(r.payload.allergies).length>0).length;const ptAlert=ptAll.filter(r=>!!String(r.payload.alerts||'').trim()).length;
 const ptAny=!!(q||ptGender||ptBloodF||ptStat||ptAgeF||ptFlag);
 const ptClear=()=>{setQ('');setPtGender('');setPtBloodF('');setPtStat('');setPtAgeF('');setPtFlag('');};
 const ptShown=ptRows.slice(0,ptShow);
 const ptSel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';
 const GCOL:Record<string,string>={Female:'#B5547A',Male:'#2B6CB0',Other:'#6B8E9B'};
 const bookAct=res?.actions.find(a=>a.key==='book');
 const ptView=!isPT?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[Users,'Patients',ptAll.length,`${ptMonth} new this month`,'#17343B',''],[AlertTriangle,'With allergies',ptAllergy,'check before treatment','#C53030','allergy'],[AlertTriangle,'With alerts',ptAlert,'special care notes','#B7791F','alert'],[CheckCircle2,'Showing',ptRows.length,ptAny?'matching your filters':'everyone','#2F855A','']] as any[]).map(([I,l,v,h,c,go])=>{const Tag:any=go?'button':'div';return <Tag key={l} onClick={go?()=>setPtFlag(ptFlag===go?'':go):undefined} className={`text-left bg-white rounded-2xl border px-4 py-3.5 flex items-center gap-3 ${go?'hover:shadow-md transition cursor-pointer':''} ${go&&ptFlag===go?'border-teal ring-2 ring-teal/15':'border-slate-100'}`}><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></Tag>;})}</div>

  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3 no-print'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-sm'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search patients' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search name, phone, code, allergy…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Gender' className={ptSel} value={ptGender} onChange={e=>setPtGender(e.target.value)}><option value=''>Any gender</option><option>Female</option><option>Male</option><option>Other</option></select>
    <select aria-label='Age' className={ptSel} value={ptAgeF} onChange={e=>setPtAgeF(e.target.value)}><option value=''>Any age</option>{ptBands.map(b=><option key={b[0]} value={b[0]}>{b[1]}</option>)}</select>
    <select aria-label='Blood group' className={ptSel} value={ptBloodF} onChange={e=>setPtBloodF(e.target.value)}><option value=''>Any blood group</option>{ptBlood.map(b=><option key={b}>{b}</option>)}</select>
    <select aria-label='Status' className={ptSel} value={ptStat} onChange={e=>setPtStat(e.target.value)}><option value=''>Any status</option><option value='active'>Active</option><option value='inactive'>Inactive</option></select>
    {ptAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={ptClear}><XIcon size={13}/> Clear filters</button>}</div>
   <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Medical notes'>{([['','All patients'],['allergy','Has allergies'],['alert','Has alerts'],['history','Has medical history']] as const).map(([k,l])=><button key={k||'all'} onClick={()=>setPtFlag(k)} aria-pressed={ptFlag===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${ptFlag===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
  </div>

  {loading&&!rowsRaw.length?<div className='grid md:grid-cols-2 gap-4'>{[0,1,2,3].map(i=><div key={i} className='h-56 rounded-3xl bg-white border border-slate-100 animate-pulse'/>)}</div>
  :ptRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{ptAny?'No patients match these filters.':'No patients yet. Use “Register Patient” to add the first one.'}</div>
  :<div className='grid md:grid-cols-2 gap-4'>{ptShown.map(r=>{const p=r.payload;const age=ptAge(r);const g=String(p.gender||'');const gc=GCOL[g]||'#17343B';const al=ptList(p.allergies);const alert_=String(p.alerts||'').trim();const hist0=String(p.medicalHistory||'').trim();const hist=/^(none|no|nil|n\/a|-)(?![a-z])/i.test(hist0)?'':hist0;
   return <article key={r.id} className='bg-white rounded-3xl border border-slate-100 p-5 flex flex-col hover:shadow-md transition'>
    <header className='flex items-start gap-3'>
     <span className='w-12 h-12 rounded-full grid place-items-center text-white font-semibold text-lg shrink-0' style={{background:gc}}>{String(p.name||'?')[0]}</span>
     <div className='min-w-0 flex-1'><button className='block text-left font-semibold truncate hover:underline max-w-full' onClick={()=>setDetail(r)}>{p.name}</button>
      <p className='text-[12.5px] text-muted truncate'>{p.patientCode}{age!==null?` · ${age} yrs`:''}{g?` · ${g}`:''}</p>
      <p className='text-[12.5px] text-slate-600 truncate mt-0.5'>{p.phone}{p.email?` · ${p.email}`:''}</p></div>
     <div className='flex flex-col items-end gap-1.5 shrink-0'>{p.bloodGroup&&<span className='text-[11.5px] font-semibold rounded-full px-2.5 py-0.5 bg-red-50 text-red-700'>{p.bloodGroup}</span>}{r.status!=='active'&&<span className='text-[11px] rounded-full px-2 py-0.5 bg-slate-100 text-slate-600 capitalize'>{r.status}</span>}</div></header>
    <div className='mt-4 space-y-2.5 flex-1'>
     {alert_&&<p className='text-[12.5px] rounded-xl bg-amber-50 text-amber-900 px-3 py-2 flex items-start gap-2'><AlertTriangle size={14} className='mt-0.5 shrink-0'/><span className='line-clamp-2'>{alert_}</span></p>}
     {al.length>0?<div className='flex flex-wrap items-center gap-1.5'><span className='text-[11.5px] text-muted mr-0.5'>Allergies</span>{al.slice(0,4).map(a=><span key={a} className='text-[12px] rounded-full px-2.5 py-0.5 bg-red-50 text-red-700'>{a}</span>)}{al.length>4&&<span className='text-[12px] text-muted'>+{al.length-4}</span>}</div>:<p className='text-[12px] text-muted'>No known allergies</p>}
     {hist?<p className='text-[12.5px] text-slate-600 line-clamp-2'><span className='text-muted'>History: </span>{hist}</p>:<p className='text-[12px] text-muted'>No medical history noted yet</p>}</div>
    <footer className='flex items-center gap-2 mt-4 pt-4 border-t border-slate-100'>
     <button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>setDetail(r)}><Eye size={13}/> Profile & history</button>
     {bookAct&&meta.allowed(res!.key,bookAct)&&<button className='btn-primary !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(bookAct,r)}><CalendarCheck size={13}/> Book</button>}
     <span className='ml-auto flex items-center gap-1 no-print'>{editable(r)&&<button title='Edit' aria-label='Edit' className='icon-btn' onClick={()=>openForm('edit',r)}><Pencil size={15}/></button>}<ActionMenu r={r} compact/></span></footer></article>;})}</div>}
  {ptRows.length>ptShow&&<div className='text-center'><button className='btn-outline !rounded-full' onClick={()=>setPtShow(n=>n+24)}>Show more ({ptRows.length-ptShow} left)</button></div>}
 </div>;

 // ─── Clinical records (encounters, diagnoses, plans, prescriptions, sessions): one feed, shaped per page
 const crKind=sub.slug==='diagnosis'?'diagnosis':sub.slug==='consultation'?'consultation':sub.resource;
 const crAll=isCR?rowsRaw.filter(r=>r.status!=='archived'&&(crKind!=='diagnosis'||String(r.payload.diagnosis||'').trim())):[];
 const crDateKey:Record<string,string>={encounters:'visitDate',consultation:'visitDate',diagnosis:'visitDate',treatmentsessions:'sessionDate'};
 const crDay=(r:Row)=>String(r.payload[crDateKey[crKind]||'']||r.created_at||'').slice(0,10);
 const crTime=(r:Row)=>{const v=String(r.payload[crDateKey[crKind]||'']||'');return v.length>10?v.slice(11,16):'';};
 const crPerson=(r:Row)=>String(crKind==='treatmentsessions'?r.payload.therapist||'':r.payload.doctor||'');
 const ST:Record<string,[string,string,string]>={draft:['Draft','#B7791F','#FDF3DC'],finalized:['Finalized','#2F855A','#E4F4EA'],amended:['Amended','#6B46C1','#EEE8FA'],planned:['Planned','#1F6F8B','#E3F1F7'],in_progress:['In progress','#2B6CB0','#E3EEFB'],completed:['Completed','#2F855A','#E4F4EA'],cancelled:['Cancelled','#C53030','#FCE8E8'],active:['Active','#2B6CB0','#E3EEFB'],dispensed:['Dispensed','#2F855A','#E4F4EA'],scheduled:['Scheduled','#1F6F8B','#E3F1F7']};
 const CRI:Record<string,[any,string]>={encounters:[Stethoscope,'#17343B'],consultation:[Stethoscope,'#B7791F'],diagnosis:[ClipboardList,'#6B46C1'],treatmentplans:[Activity,'#2B6CB0'],prescriptions:[Pill,'#2F855A'],treatmentsessions:[Syringe,'#B5547A']};
 const crPeople=[...new Set(crAll.map(crPerson).filter(Boolean))].sort();
 const crRangeOk=(r:Row)=>{if(crWhen==='all')return true;const d=crDay(r);if(!d)return false;const t=new Date(todayS+'T00:00');if(crWhen==='today')return d===todayS;const from=new Date(t);from.setDate(t.getDate()-(crWhen==='7'?6:29));const f=`${from.getFullYear()}-${pad2(from.getMonth()+1)}-${pad2(from.getDate())}`;return d>=f&&d<=todayS;};
 const crScope=crAll.filter(r=>(!crPersonF||crPerson(r)===crPersonF)&&crRangeOk(r)&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase())));
 const crRows=crScope.filter(r=>!crStat||r.status===crStat).sort((a,b)=>(crDay(b)+crTime(b)).localeCompare(crDay(a)+crTime(a)));
 const crCnt=(s:string)=>crScope.filter(r=>r.status===s).length;
 const crToday=crScope.filter(r=>crDay(r)===todayS).length;
 const crStatuses=crKind==='treatmentplans'?['planned','in_progress','completed','cancelled']:crKind==='prescriptions'?['active','dispensed','cancelled']:crKind==='treatmentsessions'?['scheduled','completed','cancelled']:crKind==='consultation'?['draft']:['draft','finalized','amended'];
 const crTop=(()=>{const m=new Map<string,number>();crScope.forEach(r=>{const k=String(r.payload.diagnosis||'').split(/\n|;/)[0].trim();if(k)m.set(k,(m.get(k)||0)+1);});return [...m.entries()].sort((a,b)=>b[1]-a[1])[0];})();
 const crDone=crScope.filter(r=>crKind==='treatmentplans').reduce((s,r)=>s+(Number(r.payload.completedSessions)||0),0);const crPlanned=crScope.filter(r=>crKind==='treatmentplans').reduce((s,r)=>s+(Number(r.payload.sessions)||0),0);
 const crCards:[any,string,any,string,string][]=(()=>{const [Ic,col]=CRI[crKind]||CRI.encounters;
  if(crKind==='treatmentplans')return [[Ic,'Plans',crScope.length,`${crToday} added today`,col],[Activity,'In progress',crCnt('in_progress'),'treatments running','#2B6CB0'],[CheckCircle2,'Completed',crCnt('completed'),'finished plans','#2F855A'],[Syringe,'Sessions done',`${crDone}/${crPlanned||0}`,crPlanned?`${Math.round(crDone/crPlanned*100)}% of planned`:'—','#B5547A']];
  if(crKind==='prescriptions')return [[Ic,'Prescriptions',crScope.length,`${crToday} today`,col],[Clock2,'To hand over',crCnt('active'),'still active','#2B6CB0'],[CheckCircle2,'Dispensed',crCnt('dispensed'),'given to patients','#2F855A'],[Users,'Patients',new Set(crScope.map(r=>r.payload.patient)).size,'with a prescription','#B7791F']];
  if(crKind==='treatmentsessions')return [[Ic,'Sessions',crScope.length,`${crToday} today`,col],[Clock2,'Scheduled',crCnt('scheduled'),'coming up','#1F6F8B'],[CheckCircle2,'Completed',crCnt('completed'),'done','#2F855A'],[AlertTriangle,'Cancelled',crCnt('cancelled'),'did not happen','#C53030']];
  if(crKind==='diagnosis')return [[Ic,'Diagnoses',crScope.length,'recorded','#6B46C1'],[Activity,'Most common',crTop?crTop[0].slice(0,18):'—',crTop?`${crTop[1]} patient visit${crTop[1]===1?'':'s'}`:'no data','#B7791F'],[Users,'Patients',new Set(crScope.map(r=>r.payload.patient)).size,'diagnosed','#2B6CB0'],[Stethoscope,'Doctors',new Set(crScope.map(crPerson).filter(Boolean)).size,'recording them','#17343B']];
  if(crKind==='consultation')return [[Ic,'Open drafts',crScope.length,'still being written','#B7791F'],[Clock2,'Today',crToday,'started today','#2B6CB0'],[Users,'Patients',new Set(crScope.map(r=>r.payload.patient)).size,'waiting for notes','#17343B'],[Stethoscope,'Doctors',crPeople.length,'with drafts','#6B46C1']];
  return [[Ic,'Encounters',crScope.length,`${crToday} today`,col],[Clock2,'Drafts',crCnt('draft'),'to finish','#B7791F'],[CheckCircle2,'Finalized',crCnt('finalized'),'signed off','#2F855A'],[Users,'Patients',new Set(crScope.map(r=>r.payload.patient)).size,'seen','#17343B']];})();
 const crTitle=(d:string)=>{if(d===todayS)return 'Today';const y=new Date(nowD);y.setDate(nowD.getDate()-1);if(d===`${y.getFullYear()}-${pad2(y.getMonth()+1)}-${pad2(y.getDate())}`)return 'Yesterday';return d?new Date(d+'T00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):'No date';};
 const crShown=crRows.slice(0,crShow);const crGroups:[string,Row[]][]=[];crShown.forEach(r=>{const d=crDay(r);const g=crGroups[crGroups.length-1];if(g&&g[0]===d)g[1].push(r);else crGroups.push([d,[r]]);});
 const crAny=!!(q||crPersonF||crStat||crWhen!=='all');
 const crSel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';
 const crNext=(r:Row):[string,string]|null=>{if(crKind==='treatmentplans')return r.status==='planned'?['start','Start']:r.status==='in_progress'?['record_session','Record session']:null;if(crKind==='prescriptions')return r.status==='active'?['dispense','Dispensed']:null;if(crKind==='treatmentsessions')return r.status==='scheduled'?['complete','Complete']:null;return null;};
 const crBody=(r:Row):React.ReactNode=>{const p=r.payload;const L=(t:string,v:any)=>v?<p className='text-[13px] text-slate-700 line-clamp-2'><span className='text-muted'>{t} </span>{String(v)}</p>:null;
  if(crKind==='diagnosis')return <>{<p className='text-[14px] font-medium text-slate-800 line-clamp-2'>{String(p.diagnosis)}</p>}{L('Assessment:',p.assessment)}</>;
  if(crKind==='treatmentplans'){const done=Number(p.completedSessions)||0,tot=Number(p.sessions)||0;return <><p className='text-[14px] font-medium text-slate-800'>{p.procedure}</p>{tot>0&&<div className='flex items-center gap-2 mt-1.5'><div className='flex-1 h-1.5 rounded-full bg-slate-100 max-w-[260px]'><div className='h-1.5 rounded-full bg-blue-500' style={{width:`${Math.min(100,done/tot*100)}%`}}/></div><span className='text-[12px] text-muted tabular-nums'>{done}/{tot} sessions</span></div>}{p.followUpDate&&<p className='text-[12px] text-muted mt-1'>Follow-up {fmtDate(String(p.followUpDate)).split(',')[0]}</p>}{L('',p.instructions)}</>;}
  if(crKind==='prescriptions')return <><p className='text-[14px] font-medium text-slate-800'>{p.medicine}</p><p className='text-[13px] text-slate-700'>{[p.dose,p.frequency,p.duration].filter(Boolean).join(' · ')}</p>{L('',p.instructions)}</>;
  if(crKind==='treatmentsessions')return <><p className='text-[14px] font-medium text-slate-800'>{p.procedure}</p>{p.packageRef&&<p className='text-[12px] text-muted'>Package {p.packageRef}</p>}{L('',p.notes)}</>;
  return <>{L('Symptoms:',p.symptoms)}{L('Findings:',p.observations)}{p.diagnosis&&<p className='text-[13px] text-slate-800 line-clamp-2'><span className='text-muted'>Diagnosis </span><b>{String(p.diagnosis)}</b></p>}{!p.symptoms&&!p.observations&&!p.diagnosis&&<p className='text-[13px] text-muted'>No notes yet</p>}</>;};
 const crView=!isCR?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{crCards.map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight truncate'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>

  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3 no-print'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-sm'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search records' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search patient, medicine, diagnosis…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    {crPeople.length>0&&<select aria-label={crKind==='treatmentsessions'?'Therapist':'Doctor'} className={crSel} value={crPersonF} onChange={e=>setCrPersonF(e.target.value)}><option value=''>{crKind==='treatmentsessions'?'All therapists':'All doctors'}</option>{crPeople.map(x=><option key={x}>{x}</option>)}</select>}
    <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Period'>{([['all','All time'],['today','Today'],['7','7 days'],['30','30 days']] as const).map(([k,l])=><button key={k} onClick={()=>setCrWhen(k)} aria-pressed={crWhen===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${crWhen===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
    {crAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setCrPersonF('');setCrStat('');setCrWhen('all');}}><XIcon size={13}/> Clear filters</button>}</div>
   {crStatuses.length>1&&<div className='flex flex-wrap gap-1.5'>{[['','All',crScope.length] as [string,string,number],...crStatuses.map(s=>[s,ST[s][0],crCnt(s)] as [string,string,number])].map(([k,l,n])=><button key={k||'all'} onClick={()=>setCrStat(crStat===k?'':k)} aria-pressed={crStat===k} className={`px-3 py-1 rounded-full text-[12.5px] border transition ${crStat===k?'bg-teal text-white border-teal':'bg-white border-slate-200 text-muted hover:text-ink hover:border-slate-300'}`}>{l} <b className={crStat===k?'text-white':'text-ink'}>{n}</b></button>)}</div>}
  </div>

  {loading&&!rowsRaw.length?<div className='h-48 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
  :crRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{crAny?'Nothing matches these filters.':'Nothing recorded yet.'}</div>
  :<div className='space-y-5'>{crGroups.map(([day,list])=><section key={day} className='bg-white rounded-3xl border border-slate-100 overflow-hidden'>
   <header className='flex items-center gap-2.5 px-5 py-3 border-b border-slate-100 bg-slate-50/50'><h3 className={`font-semibold text-sm ${day===todayS?'text-teal':''}`}>{crTitle(day)}</h3><span className='text-[12px] bg-white border border-slate-200 text-slate-600 rounded-full px-2 py-0.5'>{list.length}</span></header>
   <ul className='divide-y divide-slate-100'>{list.map(r=>{const [Ic,col]=CRI[crKind]||CRI.encounters;const st=ST[r.status]||[r.status,'#66757A','#EEF1F2'];const nx=crNext(r);const act=nx?rowActions(r).find(a=>a.key===nx[0]):undefined;const who=crPerson(r);const t=crTime(r);
    return <li key={r.id} className='flex gap-4 px-5 py-4 hover:bg-slate-50/60'>
     <span className='w-10 h-10 rounded-full grid place-items-center shrink-0 mt-0.5' style={{background:`${col}1a`,color:col}}><Ic size={17}/></span>
     <div className='min-w-0 flex-1'>
      <div className='flex flex-wrap items-center gap-x-3 gap-y-1'><button className='font-semibold text-sm hover:underline text-left' onClick={()=>setDetail(r)}>{r.payload.patient||'Unknown patient'}</button><span className='text-[12px] font-medium rounded-full px-2.5 py-0.5' style={{background:st[2],color:st[1]}}>{st[0]}</span><span className='ml-auto text-[12px] text-muted tabular-nums'>{t}</span></div>
      <div className='mt-1.5 space-y-0.5'>{crBody(r)}</div>
      <p className='text-[12px] text-muted mt-2'>{who||'—'}</p></div>
     <span className='flex items-start gap-1.5 no-print shrink-0'>{act&&nx&&<button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(act,r)}>{nx[1]}</button>}{crKind==='consultation'&&editable(r)&&<button className='btn-primary !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>openForm('edit',r)}>Continue</button>}{editable(r)&&crKind!=='consultation'&&<button title='Edit' aria-label='Edit' className='icon-btn' onClick={()=>openForm('edit',r)}><Pencil size={15}/></button>}<ActionMenu r={r} compact/></span></li>;})}</ul></section>)}
   {crRows.length>crShow&&<div className='text-center'><button className='btn-outline !rounded-full' onClick={()=>setCrShow(n=>n+30)}>Show more ({crRows.length-crShow} left)</button></div>}</div>}
 </div>;

 // ─── Doctors: profile cards with working hours, workload and credentials
 const dcAll=isDC?rowsRaw.filter(r=>r.status!=='archived'):[];
 const DCD=['Sat','Sun','Mon','Tue','Wed','Thu','Fri'];
 const dcMin=(t:any)=>{const m=/^(\d{1,2}):(\d{2})/.exec(String(t||''));return m?Number(m[1])*60+Number(m[2]):0;};
 const dcName=(r:Row)=>String(r.payload.name||'');
 const dcHours=(n:string)=>dcSched.filter(s=>s.payload.doctor===n&&s.payload.type==='available'&&s.payload.day&&s.status!=='archived');
 const dcOff=(n:string)=>dcSched.filter(s=>s.payload.doctor===n&&s.payload.type!=='available'&&s.status!=='archived'&&s.payload.dateFrom&&String(s.payload.dateFrom)<=todayS&&String(s.payload.dateTo||s.payload.dateFrom)>=todayS);
 const dcToday=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][nowD.getDay()];
 const dcWorkingToday=(r:Row)=>r.status==='active'&&dcHours(dcName(r)).some(s=>s.payload.day===dcToday)&&dcOff(dcName(r)).length===0;
 const dcAppts=(n:string)=>dcAppt.filter(a=>a.payload.doctor===n&&!['cancelled','no_show'].includes(a.status));
 const dcApptToday=(n:string)=>dcAppts(n).filter(a=>String(a.payload.dateTime||'').slice(0,10)===todayS).length;
 const dcUpcoming=(n:string)=>dcAppts(n).filter(a=>String(a.payload.dateTime||'').slice(0,10)>todayS&&['pending','confirmed','rescheduled'].includes(a.status)).length;
 const dcPatients=(n:string)=>new Set(dcAppts(n).map(a=>a.payload.customer||a.payload.patient)).size;
 const dcSpecs=[...new Set(dcAll.map(r=>String(r.payload.specialty||'').trim()).filter(Boolean))].sort();
 const dcSvcs=[...new Set(dcAll.flatMap(r=>Array.isArray(r.payload.services)?r.payload.services.map(String):[]))].sort();
 const dcRows=dcAll.filter(r=>(!dcSpec||r.payload.specialty===dcSpec)&&(!dcSvc||(Array.isArray(r.payload.services)&&r.payload.services.includes(dcSvc)))&&(!dcDay||dcHours(dcName(r)).some(s=>s.payload.day===dcDay))&&(!dcStat||r.status===dcStat)&&(!dcFlag||(dcFlag==='today'?dcWorkingToday(r):dcFlag==='away'?dcOff(dcName(r)).length>0||r.status==='on_leave':dcFlag==='nohours'?dcHours(dcName(r)).length===0:true))&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase()))).sort((a,b)=>dcName(a).localeCompare(dcName(b)));
 const dcWorkNow=dcAll.filter(dcWorkingToday).length;const dcAwayN=dcAll.filter(r=>dcOff(dcName(r)).length>0||r.status==='on_leave').length;const dcNoHours=dcAll.filter(r=>dcHours(dcName(r)).length===0).length;
 const dcApptsTodayAll=dcAll.reduce((s,r)=>s+dcApptToday(dcName(r)),0);
 const dcAny=!!(q||dcSpec||dcSvc||dcDay||dcStat||dcFlag);
 const dcClear=()=>{setQ('');setDcSpec('');setDcSvc('');setDcDay('');setDcStat('');setDcFlag('');};
 const dcSel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';
 const DCST:Record<string,[string,string,string]>={active:['Active','#2F855A','#E4F4EA'],on_leave:['On leave','#B7791F','#FDF3DC'],inactive:['Inactive','#66757A','#EEF1F2']};
 const dcView=!isDC?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[Users,'Doctors',dcAll.length,`${dcAll.filter(r=>r.status==='active').length} active`,'#17343B',''],[CheckCircle2,'Working today',dcWorkNow,'by their schedule','#2F855A','today'],[CalendarCheck,'Appointments today',dcApptsTodayAll,'across all doctors','#1F6F8B',''],[AlertTriangle,'Need attention',dcNoHours+dcAwayN,`${dcNoHours} without hours · ${dcAwayN} away`,'#B7791F','nohours']] as any[]).map(([I,l,v,h,c,go])=>{const Tag:any=go?'button':'div';return <Tag key={l} onClick={go?()=>setDcFlag(dcFlag===go?'':go):undefined} className={`text-left bg-white rounded-2xl border px-4 py-3.5 flex items-center gap-3 ${go?'hover:shadow-md transition cursor-pointer':''} ${go&&dcFlag===go?'border-teal ring-2 ring-teal/15':'border-slate-100'}`}><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></Tag>;})}</div>

  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3 no-print'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-sm'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search doctors' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search name, specialty, license…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Specialty' className={dcSel} value={dcSpec} onChange={e=>setDcSpec(e.target.value)}><option value=''>All specialties</option>{dcSpecs.map(x=><option key={x}>{x}</option>)}</select>
    <select aria-label='Service' className={dcSel} value={dcSvc} onChange={e=>setDcSvc(e.target.value)}><option value=''>Any service</option>{dcSvcs.map(x=><option key={x}>{x}</option>)}</select>
    <select aria-label='Works on' className={dcSel} value={dcDay} onChange={e=>setDcDay(e.target.value)}><option value=''>Works any day</option>{DCD.map(x=><option key={x}>{x}</option>)}</select>
    <select aria-label='Status' className={dcSel} value={dcStat} onChange={e=>setDcStat(e.target.value)}><option value=''>Any status</option><option value='active'>Active</option><option value='on_leave'>On leave</option><option value='inactive'>Inactive</option></select>
    {dcAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={dcClear}><XIcon size={13}/> Clear filters</button>}</div>
   <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Show'>{([['','All doctors'],['today','Working today'],['away','Away'],['nohours','No hours set']] as const).map(([k,l])=><button key={k||'all'} onClick={()=>setDcFlag(k)} aria-pressed={dcFlag===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${dcFlag===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
  </div>

  {loading&&!rowsRaw.length?<div className='grid lg:grid-cols-2 gap-4'>{[0,1].map(i=><div key={i} className='h-80 rounded-3xl bg-white border border-slate-100 animate-pulse'/>)}</div>
  :dcRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{dcAny?'No doctors match these filters.':'No doctors yet. Use “Register Doctor” to add the first one.'}</div>
  :<div className='grid lg:grid-cols-2 gap-5'>{dcRows.map((r,i)=>{const p=r.payload;const n=dcName(r);const hrs=dcHours(n);const off=dcOff(n);const st=DCST[r.status]||DCST.active;const svcs:string[]=Array.isArray(p.services)?p.services.map(String):[];const perWeek=hrs.reduce((s,x)=>s+Math.max(0,dcMin(x.payload.endTime)-dcMin(x.payload.startTime))/60,0);const slot=hrs[0]?.payload.slotMinutes||p.consultationMinutes;
   return <article key={r.id} className='bg-white rounded-3xl border border-slate-100 p-5 flex flex-col hover:shadow-md transition'>
    <header className='flex items-start gap-3'>
     <span className='w-14 h-14 rounded-2xl grid place-items-center text-white font-semibold text-xl shrink-0' style={{background:AV[i%AV.length]}}>{n.replace(/^Dr\.?\s*/i,'')[0]||'D'}</span>
     <div className='min-w-0 flex-1'><button className='block text-left font-semibold text-[15px] truncate hover:underline max-w-full' onClick={()=>setDetail(r)}>{n}</button>
      <p className='text-[12.5px] text-muted truncate'>{[p.designation,p.specialty].filter(Boolean).join(' · ')||'Doctor'}</p>
      <p className='text-[12.5px] text-slate-600 truncate mt-0.5'>{[p.phone,p.email].filter(Boolean).join(' · ')}</p></div>
     <div className='flex flex-col items-end gap-1.5 shrink-0'><span className='text-[11.5px] font-medium rounded-full px-2.5 py-0.5' style={{background:st[2],color:st[1]}}>{st[0]}</span>{dcWorkingToday(r)&&<span className='text-[11px] rounded-full px-2 py-0.5 bg-green-50 text-green-700'>working today</span>}{off.length>0&&<span className='text-[11px] rounded-full px-2 py-0.5 bg-amber-50 text-amber-800'>away today</span>}</div></header>

    {(p.qualifications||p.licenseNo||p.experienceYears||p.consultationFee)?<dl className='mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px]'>
     {p.qualifications&&<div className='col-span-2'><dt className='text-muted'>Qualifications</dt><dd className='text-slate-800'>{p.qualifications}</dd></div>}
     {p.licenseNo&&<div><dt className='text-muted'>License no.</dt><dd className='text-slate-800'>{p.licenseNo}</dd></div>}
     {Number(p.experienceYears)>0&&<div><dt className='text-muted'>Experience</dt><dd className='text-slate-800'>{p.experienceYears} years</dd></div>}
     {Number(p.consultationFee)>0&&<div><dt className='text-muted'>Consultation fee</dt><dd className='text-slate-800'>{money(Number(p.consultationFee))}</dd></div>}
     {p.languages&&<div><dt className='text-muted'>Languages</dt><dd className='text-slate-800'>{p.languages}</dd></div>}</dl>:null}

    {svcs.length>0&&<div className='mt-3 flex flex-wrap gap-1.5'>{svcs.slice(0,5).map(x=><span key={x} className='text-[12px] rounded-full px-2.5 py-0.5 bg-cream text-teal'>{x}</span>)}{svcs.length>5&&<span className='text-[12px] text-muted self-center'>+{svcs.length-5} more</span>}</div>}

    <div className='mt-4'>
     <div className='flex items-center justify-between mb-2'><p className='text-[12px] text-muted'>Working hours</p><p className='text-[12px] text-muted'>{hrs.length?`${Math.round(perWeek*10)/10} h/week${slot?` · ${slot} min visits`:''}`:''}</p></div>
     {hrs.length===0?<div className='rounded-2xl border border-dashed border-amber-300 bg-amber-50/60 px-4 py-3 text-[13px] text-amber-900 flex items-center justify-between gap-3'><span>No working hours yet, so patients cannot book this doctor.</span>{canDo('edit')&&<button className='btn-primary !rounded-full !py-1.5 !px-3 text-[13px] shrink-0' onClick={()=>setDcHours(r)}>Set hours</button>}</div>
     :<div className='grid grid-cols-7 gap-1.5'>{DCD.map(d=>{const x=hrs.find(s=>s.payload.day===d);return <div key={d} className={`rounded-xl px-1 py-2 text-center ${x?'bg-green-50':'bg-slate-50'} ${d===dcToday?'ring-1 ring-teal/40':''}`} title={x?`${d}: ${String(x.payload.startTime).slice(0,5)}–${String(x.payload.endTime).slice(0,5)}`:`${d}: off`}><p className={`text-[10.5px] font-semibold uppercase ${x?'text-green-800':'text-slate-400'}`}>{d}</p><p className={`text-[10.5px] leading-tight mt-1 tabular-nums ${x?'text-green-700':'text-slate-400'}`}>{x?<>{String(x.payload.startTime).slice(0,5)}<br/>{String(x.payload.endTime).slice(0,5)}</>:'off'}</p></div>;})}</div>}</div>

    <div className='mt-4 grid grid-cols-3 gap-2 text-center'>{[['Today',dcApptToday(n)],['Upcoming',dcUpcoming(n)],['Patients',dcPatients(n)]].map(([l,v])=><div key={String(l)} className='rounded-xl bg-slate-50 py-2'><p className='text-lg font-semibold leading-tight'>{v}</p><p className='text-[11px] text-muted'>{l}</p></div>)}</div>

    <footer className='flex items-center gap-2 mt-4 pt-4 border-t border-slate-100 flex-wrap'>
     {canDo('edit')&&hrs.length>0&&<button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>setDcHours(r)}><ClockIcon size={13}/> Working hours</button>}
     <button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>router.push('/module/appointments/availability')}><CalendarCheck size={13}/> Availability</button>
     <button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>setDetail(r)}><Eye size={13}/> Profile</button>
     <span className='ml-auto flex items-center gap-1 no-print'>{editable(r)&&<button title='Edit' aria-label='Edit' className='icon-btn' onClick={()=>openForm('edit',r)}><Pencil size={15}/></button>}<ActionMenu r={r} compact/></span></footer></article>;})}</div>}
  {dcHoursFor&&<DoctorHours doctor={dcName(dcHoursFor)} branch={String(dcHoursFor.payload.branch||'')} defaultSlot={Number(dcHoursFor.payload.consultationMinutes)||30} schedules={dcSched} onClose={()=>setDcHours(null)} onSaved={()=>{loadDc();bump();}}/>}
 </div>;
 const main=isDC?dcView:isCR?crView:isPT?ptView:isQU?quView:isDS?dsView:isAP?apView:isHUB?hubView:isPR?prView:isCL?clView:isFU?fuView:isCust&&isWS?<>{custHeader}{loading&&!rowsRaw.length?<div className='panel text-muted'>Loading customers…</div>:tableView}</>:isWS?<>{wsHeader}{loading&&!rowsRaw.length?<div className='panel text-muted'>Loading leads…</div>:mode==='board'?<KanbanView res={res} rows={rows} onOpen={setDetail} onMove={moveCard} renderMenu={r=><ActionMenu r={r} compact/>}/>:tableView}</>:extra||(res.key==='customerpackages'&&view==='table'&&layout==='cards'?pkgView:view==='kanban'?<><div className='mb-3 flex gap-2 no-print'><div className='relative max-w-sm flex-1'><Search size={16} className='absolute left-3 top-3 text-muted'/><input className='field pl-9' placeholder='Search pipeline…' value={q} onChange={e=>setQ(e.target.value)}/></div></div><KanbanView res={res} rows={rows} onOpen={setDetail} onMove={moveCard} renderMenu={r=><ActionMenu r={r} compact/>}/></>
  :view==='calendar'?<>{res.key==='appointments'&&<TodayReport doctor={calDoctor} refreshKey={tick}/>}<CalendarView res={res} rows={rows} dateField={sub.dateField||res.dateField||''} onRange={(f,t)=>setRange(r=>r[0]===f&&r[1]===t?r:[f,t])} onOpen={setDetail} filters={calendarFilters} onSlot={dt=>{if(canDo('create')&&!res.noCreate)openForm('create',undefined,{[sub.dateField||res.dateField||'']:dt,...(calDoctor?{doctor:calDoctor}:{})})}}/></>
  :view==='gallery'?<GalleryView res={res} rows={rows} onOpen={setDetail}/>:tableView);

 return <div>{bar}{res.key==='customerpackages'&&view==='table'&&layout==='table'&&<div className='mb-3 no-print'>{layoutToggle}</div>}{main}

 {form&&<Modal title={`${form.mode==='create'?'Create':'Edit'} ${res.singular.toLowerCase()}`} eyebrow={res.label} onClose={closeForm}>
  <form onSubmit={saveForm} className='p-6'><FormFields lookups={lookups} resourceKey={res.key} lookupRes={lookupRes} onLookupChanged={refreshLookups} fields={formList(res.fields)} values={form.values} onChange={(k,v)=>setForm(f=>f&&({...f,values:{...f.values,[k]:v},dirty:true}))}/>
   {res.lockedStatuses?.includes(form.row?.status||'')&&<p className='text-xs text-amber-700 mt-3'>This record is locked ({pretty(form.row!.status)}). Use the adjustment/amendment actions for changes.</p>}
   {formErr&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-2 mt-4'>{formErr}</p>}
   <div className='flex justify-end gap-2 mt-7'><button type='button' className='btn-outline' onClick={closeForm}>Cancel</button><button className='btn-primary' disabled={busy}><CheckCircle2 size={15}/> {busy?'Saving…':'Save'}</button></div></form></Modal>}

 {act&&<Modal title={act.action.label} eyebrow={act.ids?`${act.ids.length} records`:act.row?titleOf(act.row):res.label} onClose={()=>setAct(null)}>
  <div className='p-6'>{act.action.confirm&&<p className='text-sm bg-amber-50 text-amber-800 rounded-xl p-3 mb-4'>{act.action.confirm}</p>}
   {act.action.inputs&&act.action.inputs.length>0&&<FormFields lookups={lookups} resourceKey={res.key} lookupRes={lookupRes} onLookupChanged={refreshLookups} fields={act.action.inputs} values={act.values} onChange={(k,v)=>setAct(a=>a&&({...a,values:{...a.values,[k]:v}}))}/>}
   {formErr&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-2 mt-4'>{formErr}</p>}
   <div className='flex justify-end gap-2 mt-6'><button className='btn-outline' onClick={()=>setAct(null)}>Cancel</button><button className={act.action.tone==='danger'?'btn-primary !bg-red-700':'btn-primary'} disabled={busy} onClick={submitAction}>{busy?'Working…':act.action.label}</button></div></div></Modal>}

 {result&&<Modal title={result.title} onClose={()=>setResult(null)}><div className='p-6'><dl className='grid gap-3'>{result.rows.map((r:any)=><div key={r.label} className='grid md:grid-cols-[200px_1fr] gap-2 border-b border-slate-100 pb-2'><dt className='text-xs text-muted'>{r.label}</dt><dd className='text-sm font-medium break-words select-all whitespace-pre-wrap'>{r.value}</dd></div>)}</dl><div className='flex justify-end mt-5'><button className='btn-primary' onClick={()=>setResult(null)}>Done</button></div></div></Modal>}

 {importOpen&&<Modal title={`Import ${res.label}`} eyebrow='Excel / CSV upload' wide onClose={()=>setImportOpen(false)}><ImportPanel res={res} onDone={()=>{setImportOpen(false);bump()}}/></Modal>}

 {detail&&<Modal drawer title={titleOf(detail)} eyebrow={`${res.singular} · ${pretty(detail.status)}`} onClose={()=>setDetail(null)}>
  <div className='p-5'>
   <div className='flex flex-wrap gap-2 mb-4'>{editable(detail)&&<button className='btn-outline' onClick={()=>openForm('edit',detail)}><Pencil size={13}/> Edit</button>}<button className='btn-outline' onClick={()=>printRecord(res,detail,user?.email)}><Printer size={13}/> Print</button>{rowActions(detail).filter(a=>a.client!=='print'&&a.client!=='detail').slice(0,8).map(a=><button key={a.key} className={`btn-outline ${a.tone==='danger'?'!text-red-600':''}`} onClick={()=>startAction(a,detail)}>{a.label}</button>)}</div>
   {res.key==='leads'&&<LeadJourney lead={detail}/>}
   {res.key==='customerpackages'&&<div className='mb-4'><SessionCard big row={detail} isAdmin={isAdmin} canComplete={canComplete} canUndo={canUndo} onComplete={o=>completeSession(detail,o)} onUndo={()=>undoSession(detail)} onAction={a=>cardAction(detail,a)}/></div>}
   <div className='flex gap-1 border-b border-slate-100 mb-4'>{(['details','related','activity'] as const).map(t=><button key={t} onClick={()=>setTab(t)} className={`px-3 py-2 text-sm capitalize ${tab===t?'border-b-2 border-gold font-semibold':'text-muted'}`}>{t}</button>)}</div>
   {tab==='details'&&<dl className='grid gap-3'>{res.fields.filter(f=>!f.hidden||detail.payload[f.key]!==undefined&&f.key!=='customerId').map(f=>{const v=detail.payload[f.key];if(v===undefined||v==='')return null;
    return <div key={f.key} className='grid grid-cols-[150px_1fr] gap-2'><dt className='text-xs text-muted pt-0.5'>{f.label}</dt><dd className='text-sm break-words whitespace-pre-wrap'>{f.type==='file'&&v?.dataUrl?<a className='text-teal underline' href={v.dataUrl} download={v.name}>{v.name}</a>:f.type==='file'&&v?.name?`${v.name} (metadata)`:fmtValue(f,v)}</dd></div>;})}
    <div className='grid grid-cols-[150px_1fr] gap-2'><dt className='text-xs text-muted'>Status</dt><dd><Status s={detail.status}/></dd></div><div className='grid grid-cols-[150px_1fr] gap-2'><dt className='text-xs text-muted'>Created</dt><dd className='text-sm'>{fmtDate(detail.created_at)}</dd></div>
    {Array.isArray(detail.payload.lines)&&detail.payload.lines.length>0&&<div className='mt-3'><p className='text-xs text-muted mb-1'>Line items</p><table className='w-full'><thead><tr><th className='text-left'>Item</th><th>Qty</th><th className='text-right'>Price</th></tr></thead><tbody>{detail.payload.lines.map((l:any,i:number)=><tr key={i}><td>{l.description||l.product}</td><td className='text-center'>{l.quantity}{l.received!==undefined?` (recv ${l.received})`:''}</td><td className='text-right'>{money(l.unitPrice??l.unitCost)}</td></tr>)}</tbody></table></div>}
    {Array.isArray(detail.payload.amendments)&&detail.payload.amendments.length>0&&<div className='mt-3'><p className='text-xs text-muted mb-1'>Amendments</p>{detail.payload.amendments.map((a:any,i:number)=><div key={i} className='text-sm border-l-2 border-gold pl-3 mb-2'><b>{fmtDate(a.at)}</b> · {a.by}<br/>{a.reason}: {a.text}</div>)}</div>}
    {Array.isArray(detail.payload.messages)&&detail.payload.messages.length>0&&<div className='mt-3'><p className='text-xs text-muted mb-1'>Thread</p><div className='space-y-2'>{detail.payload.messages.map((m:any,i:number)=><div key={i} className={`text-sm rounded-xl p-2.5 max-w-[85%] ${m.dir==='out'?'ml-auto bg-cream':'bg-slate-50'}`}>{m.text}<div className='text-[10px] text-muted mt-1'>{fmtDate(m.at)} · {m.status}</div></div>)}</div></div>}</dl>}
   {tab==='related'&&(!related?<p className='text-muted text-sm'>Loading…</p>:related.groups.length===0?<p className='text-muted text-sm'>No related records for this type.</p>:<div className='space-y-4'>{related.groups.map((g:any)=><div key={g.label}><p className='text-xs uppercase tracking-wide text-gold mb-1'>{g.label} ({g.rows.length})</p>{g.rows.length===0?<p className='text-xs text-muted'>None</p>:g.rows.map((x:any)=>{const m=meta.moduleOf(g.resource);return <button key={x.id} onClick={()=>m&&router.push(`/module/${m.mod.key}/${m.sub.slug}?q=${encodeURIComponent(x.title)}`)} className='w-full text-left flex justify-between gap-2 py-2 border-b border-slate-100 text-sm hover:bg-cream/30'><span className='truncate'><b>{x.title}</b> <span className='text-muted text-xs'>{x.summary}</span></span><Status s={x.status}/></button>;})}</div>)}</div>)}
   {tab==='activity'&&<div>{res.actions.some(a=>a.key==='add_note')&&<div className='flex gap-2 mb-4'><input className='field' placeholder='Add a note…' value={note} onChange={e=>setNote(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')addNote()}}/><button className='btn-primary' onClick={addNote}>Add</button></div>}
    {(detail.payload.activity||[]).length===0?<p className='text-sm text-muted'>No activity yet.</p>:<ol className='border-l border-slate-200 ml-2 space-y-4'>{detail.payload.activity.map((a:any,i:number)=><li key={i} className='pl-4 relative'><span className='absolute -left-[5px] top-1.5 w-2 h-2 rounded-full bg-gold'/><p className='text-sm font-medium'>{a.action}</p>{a.note&&<p className='text-sm text-muted'>{a.note}</p>}<p className='text-[11px] text-muted'>{fmtDate(a.at)} · {a.by}</p></li>)}</ol>}</div>}
  </div></Modal>}
 </div>;
}
