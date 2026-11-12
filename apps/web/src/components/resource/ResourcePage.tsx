'use client';
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {List as ListIcon,Columns3,X as XIcon,Plus,Search,Download,RefreshCw,Eye,Pencil,ChevronLeft,ChevronRight,CheckCircle2,Upload,Printer,MoreHorizontal,ArrowUpDown,Zap} from 'lucide-react';
import {api} from '@/lib/api';
import {useMeta2,Mod,Sub,Row,Action,Resource,Field} from '@/lib/meta';
import {fmtValue,money,pretty,printRecord,downloadCsv,fmtDate,titleCase} from '@/lib/format';
import {Modal,FormFields,missingRequired,useToast} from '../ui';
import {useAuth} from '../AuthProvider';
import {PlatformsView,InboxView} from './social';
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
 const view=sub.view||'table';const isWS=view==='workspace';const isCust=sub.resource==='customers';
 const [rowsRaw,setRows]=useState<Row[]>([]);const [totalRaw,setTotal]=useState(0);const [loading,setLoading]=useState(true);const [error,setError]=useState('');
 const [q,setQ]=useState(sp.get('q')||'');const [status,setStatus]=useState('');const [page,setPage]=useState(1);const [sort,setSort]=useState('created_at');const [dir,setDir]=useState<'ASC'|'DESC'>('DESC');
 const [mode,setMode]=useState<'list'|'board'>(sp.get('mode')==='board'?'board':'list');const [fSource,setFSource]=useState('');const [fOwner,setFOwner]=useState('');const [fPriority,setFPriority]=useState('');const [fCreated,setFCreated]=useState('');const [fVip,setFVip]=useState('');const [fConsent,setFConsent]=useState('');const [wsOpts,setWsOpts]=useState<{sources:string[];owners:string[]}>({sources:[],owners:[]});
 const rows=useMemo(()=>{if(!isWS)return rowsRaw;let r=rowsRaw;if(status)r=r.filter(x=>x.status===status);else if(isCust)r=r.filter(x=>!['archived','merged'].includes(x.status));
  if(isCust){if(fVip)r=r.filter(x=>(fVip==='yes')===!!x.payload.vip);if(fConsent)r=r.filter(x=>(fConsent==='yes')===!!x.payload.marketingConsent);}return r;},[rowsRaw,isWS,status,isCust,fVip,fConsent]);const total=isWS?rows.length:totalRaw;
 const [sel,setSel]=useState<Record<string,boolean>>({});const [tick,setTick]=useState(0);const [range,setRange]=useState<[string,string]>(['','']);const [calDoctor,setCalDoctor]=useState('');
 const [form,setForm]=useState<{mode:'create'|'edit';row?:Row;values:Record<string,any>;dirty:boolean}|null>(null);
 const [detail,setDetail]=useState<Row|null>(null);const [related,setRelated]=useState<any>(null);const [tab,setTab]=useState<'details'|'related'|'activity'>('details');
 const [act,setAct]=useState<{action:Action;row:Row|null;ids?:string[];values:Record<string,any>}|null>(null);const [result,setResult]=useState<any>(null);const [importOpen,setImportOpen]=useState(false);
 const [menu,setMenu]=useState('');const [busy,setBusy]=useState(false);const [formErr,setFormErr]=useState('');const [note,setNote]=useState('');
 const [doctors,setDoctors]=useState<string[]>([]);
 useEffect(()=>{if(sub.resource==='appointments'&&view==='calendar'&&meta.can('staff','view'))api<any>('/modules/staff?limit=100&where='+encodeURIComponent(JSON.stringify({role:'doctor'}))).then(r=>setDoctors(r.data.map((x:Row)=>x.payload.name))).catch(()=>{});},[sub.resource,view,meta.loaded]); // eslint-disable-line
 const [layout,setLayout]=useState<'cards'|'table'>('cards');
 const [lookups,setLookups]=useState<Record<string,string[]>>({});
 const lookupCache=useRef<Record<string,string[]>>({});
 const LOOKUP:Record<string,[string,Record<string,string>|null]>={customer:['customers',null],interestedService:['services',null],patient:['patients',null],doctor:['staff',{role:'doctor'}],service:['services',null],supplier:['suppliers',null],product:['products',null],package:['packages',null]};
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
 const limit=isWS?1000:view==='table'?20:view==='gallery'?60:1000;
 const bump=()=>setTick(t=>t+1);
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
  if(!res||['analytics','availability','duplicates','matrix','audit','overview','import','inbox'].includes(view)){setLoading(false);return;}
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
  <div className='flex flex-wrap gap-2'>{pageActions.map((a,i)=>{const create=a.client==='create'&&!res.noCreate;return <button key={a.key} onClick={()=>startAction(a,null)} className={(i===0||a.tone==='primary')&&a.client!=='export'?'btn-primary':'btn-outline'}>{a.client==='create'||a.key==='invite'||a.key==='open'?<Plus size={15}/>:a.client==='import'?<Upload size={14}/>:a.client==='export'?<Download size={14}/>:a.client==='print'?<Printer size={14}/>:null}{a.label}{create?'':''}</button>})}
   <button className='btn-outline' onClick={bump}><RefreshCw size={14}/> Refresh</button></div></div>;

 // ─── non-table views
 const extra=view==='analytics'?<AnalyticsView res={res} sub={sub} refreshKey={tick}/>
  :view==='availability'?<AvailabilityView onPick={p=>{const a=meta.resources.appointments;if(!meta.can('appointments','create')){toast.push('err','No permission to create appointments');return;}void a;openForm('create',undefined,{doctor:p.doctor,dateTime:p.dateTime,service:p.service});}}/>
  :view==='duplicates'?<DuplicatesView res={res} refreshKey={tick} onChanged={bump}/>
  :view==='matrix'?<MatrixView/>:view==='audit'?<AuditView/>:view==='overview'?<OverviewView/>
  :view==='import'?<ImportPage res={res} onDone={bump}/>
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

 const STAGES=['new','contacted','interested','consultation_requested','appointment_booked','visited','converted','lost'];
 const nowIsoStr=new Date().toISOString().slice(0,16);
 const open_=rowsRaw.filter(r=>!['converted','lost','archived'].includes(r.status));
 const cnt=(st:string)=>rowsRaw.filter(r=>r.status===st).length;
 const conv=cnt('converted');const rate=rowsRaw.length?Math.round(conv/rowsRaw.length*100):0;
 const overdue=open_.filter(r=>r.payload.nextFollowUp&&String(r.payload.nextFollowUp)<nowIsoStr).length;
 const unassigned=open_.filter(r=>!String(r.payload.owner||'').trim()).length;
 const anyFilter=!!(q||status||fSource||fOwner||fPriority||fCreated);
 const clearAll=()=>{setQ('');setStatus('');setFSource('');setFOwner('');setFPriority('');setFCreated('');};
 const wsSel='field !w-auto !py-1.5 text-[13px]';
 const wsHeader=!isWS||isCust?null:<div className='space-y-4 mb-5 no-print'>
  <div className='grid grid-cols-2 lg:grid-cols-5 gap-3'>{[['Total leads',rowsRaw.length,'in this view',''],['Open',open_.length,`${cnt('new')} new`,''],['Converted',conv,`${rate}% conversion`,'text-green-700'],['Need attention',overdue+unassigned,`${overdue} overdue · ${unassigned} unassigned`,overdue+unassigned?'text-red-600':''],['Lost',cnt('lost'),rowsRaw.length?`${Math.round(cnt('lost')/rowsRaw.length*100)}% of leads`:'—','']].map(([l,v,h,c])=><div key={String(l)} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5'><p className='text-[12px] text-muted'>{l}</p><p className={`text-2xl font-semibold mt-1 leading-tight ${c}`}>{v}</p><p className='text-[11.5px] text-muted mt-0.5 truncate'>{h}</p></div>)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-sm'><Search size={15} className='absolute left-3 top-2.5 text-muted'/><input aria-label='Search leads' className='field pl-9 !py-1.5 text-[13px]' placeholder='Search name, phone, email…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Source' className={wsSel} value={fSource} onChange={e=>setFSource(e.target.value)}><option value=''>All sources</option>{wsOpts.sources.map(x=><option key={x}>{x}</option>)}</select>
    <select aria-label='Owner' className={wsSel} value={fOwner} onChange={e=>setFOwner(e.target.value)}><option value=''>All owners</option>{wsOpts.owners.map(x=><option key={x}>{x}</option>)}</select>
    <select aria-label='Priority' className={wsSel} value={fPriority} onChange={e=>setFPriority(e.target.value)}><option value=''>Any priority</option><option value='high'>High</option><option value='medium'>Medium</option><option value='low'>Low</option></select>
    <select aria-label='Created' className={wsSel} value={fCreated} onChange={e=>setFCreated(e.target.value)}><option value=''>Any date</option><option value='today'>Today</option><option value='7'>Last 7 days</option><option value='30'>Last 30 days</option><option value='month'>This month</option></select>
    {anyFilter&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={clearAll}><XIcon size={13}/> Clear filters</button>}
    <div className='ml-auto inline-flex rounded-xl border border-slate-200 overflow-hidden' role='group' aria-label='View'>{([['list','List',ListIcon],['board','Board',Columns3]] as const).map(([k,l,I])=><button key={k} onClick={()=>setMode(k)} aria-pressed={mode===k} className={`px-3 py-1.5 text-[13px] inline-flex items-center gap-1.5 ${mode===k?'bg-teal text-white':'bg-white text-muted hover:text-ink'}`}><I size={14}/>{l}</button>)}</div></div>
   <div className='flex flex-wrap gap-1.5'>{[['','All',rowsRaw.length] as [string,string,number],...STAGES.map(st=>[st,pretty(st),cnt(st)] as [string,string,number])].map(([k,l,n])=><button key={k||'all'} onClick={()=>setStatus(k)} className={`px-3 py-1 rounded-full text-[12.5px] border transition capitalize ${status===k?'bg-teal text-white border-teal':'bg-white border-slate-200 text-muted hover:text-ink hover:border-slate-300'}`}>{l} <b className={status===k?'text-white':'text-ink'}>{n}</b></button>)}</div>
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
 const main=isCust&&isWS?<>{custHeader}{loading&&!rowsRaw.length?<div className='panel text-muted'>Loading customers…</div>:tableView}</>:isWS?<>{wsHeader}{loading&&!rowsRaw.length?<div className='panel text-muted'>Loading leads…</div>:mode==='board'?<KanbanView res={res} rows={rows} onOpen={setDetail} onMove={moveCard} renderMenu={r=><ActionMenu r={r} compact/>}/>:tableView}</>:extra||(res.key==='customerpackages'&&view==='table'&&layout==='cards'?pkgView:view==='kanban'?<><div className='mb-3 flex gap-2 no-print'><div className='relative max-w-sm flex-1'><Search size={16} className='absolute left-3 top-3 text-muted'/><input className='field pl-9' placeholder='Search pipeline…' value={q} onChange={e=>setQ(e.target.value)}/></div></div><KanbanView res={res} rows={rows} onOpen={setDetail} onMove={moveCard} renderMenu={r=><ActionMenu r={r} compact/>}/></>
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
