'use client';
// Data Hub (PDF p121-141): Overview (imports), Data Sync (connected services), Data Quality (checks, formatting, duplicates) and Studio (saved datasets).
// Everything comes from MySQL through the API: imports from the audit log, connectors from integrations, checks from live records.
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import {AlertTriangle,ArrowLeft,ArrowRight,Box,Briefcase,Calendar,Check,ChevronDown,DollarSign,FileText,Link2,ListChecks,Plus,Search,Sparkles,Trash2,UserPlus,Users,Activity,Webhook,PlugZap,Info,Database,Upload,Route,AppWindow} from 'lucide-react';
import {api} from '@/lib/api';
import {fmtDate} from '@/lib/format';
import {useMeta,Row} from '@/lib/meta';
import {useToast,Modal} from '../ui';
import {useAuth} from '../AuthProvider';
import {ImportPanel} from '../resource/views';
import {Btn,Card,Empty,Loading,Avatar,initials,useRows,RecordModal,InputModal,ConfirmModal} from './kit';

const TABS=[{key:'overview',label:'Overview'},{key:'sync',label:'Data Sync'},{key:'quality',label:'Data Quality'},{key:'studio',label:'Studio'}];
const SECTIONS=[{key:'checks',label:'Quality Checks'},{key:'formatting',label:'Formatting Issues'},{key:'duplicates',label:'Duplicates'}];
const BLUE='#1976D2';
const ago=(v:any)=>{const t=new Date(v).getTime();if(!v||isNaN(t))return 'Never';const s=(Date.now()-t)/1000;if(s<60)return 'just now';const m=s/60;if(m<60)return `${Math.floor(m)} min ago`;const h=m/60;if(h<24)return `${Math.floor(h)} hours ago`;const d=h/24;if(d<30)return `${Math.floor(d)} day${Math.floor(d)===1?'':'s'} ago`;const mo=d/30;if(mo<12)return `${Math.floor(mo)} month${Math.floor(mo)===1?'':'s'} ago`;return `${Math.floor(mo/12)} year${Math.floor(mo/12)===1?'':'s'} ago`;};
const dmy=(v:any)=>{const d=new Date(v);return isNaN(d.getTime())?'—':d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});};
const H=({title,sub,children}:{title:string;sub?:string;children?:React.ReactNode})=><div className='mb-5 flex flex-wrap items-end justify-between gap-3'><div><h2 className='text-[28px] font-semibold tracking-tight text-slate-900'>{title}</h2>{sub&&<p className='mt-1.5 text-[14px] text-slate-600'>{sub}</p>}</div>{children}</div>;
const PrimaryPill=(p:React.ButtonHTMLAttributes<HTMLButtonElement>)=><button type='button' {...p} className={`inline-flex h-11 items-center gap-2 rounded-full bg-[#1565C0] px-5 text-[14px] font-semibold text-white shadow-sm hover:bg-[#0D47A1] disabled:opacity-60 ${p.className||''}`}/>;
const OutlinePill=(p:React.ButtonHTMLAttributes<HTMLButtonElement>)=><button type='button' {...p} className={`inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-[14px] font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 ${p.className||''}`}/>;
const Th=({children,className=''}:{children?:React.ReactNode;className?:string})=><th className={`px-4 py-3 text-left text-[11.5px] font-semibold uppercase tracking-wide text-slate-500 ${className}`}>{children}</th>;
const ImpactBadge=({v}:{v:string})=><span className={`rounded-md px-2 py-1 text-[12px] font-semibold ${v==='High'?'bg-red-50 text-red-700':v==='Medium'?'bg-amber-50 text-amber-700':'bg-slate-100 text-slate-600'}`}>{v}</span>;

// ---------------- Imports ----------------
type Imp={id:string;object:string;label:string;file:string;created:number;skipped:number;failed:number;by:string;at:string};
const IMPORTABLE=['patients','leads','customers','appointments','services','products','staff','suppliers'];
function NewImportModal({onClose,onDone}:{onClose:()=>void;onDone:()=>void}){
 const meta=useMeta();const keys=IMPORTABLE.filter(k=>meta.resources[k]&&meta.can(k,'create'));const [key,setKey]=useState(keys[0]||'');const res=meta.resources[key];
 return <Modal title='New import' eyebrow='Data Hub' wide onClose={onClose}><div className='border-b border-slate-100 px-6 pt-5'><label className='label' htmlFor='imp-obj'>What are you importing?</label>
  {keys.length?<select data-native id='imp-obj' className='field max-w-sm' value={key} onChange={e=>setKey(e.target.value)}>{keys.map(k=><option key={k} value={k}>{k==='patients'?'Clients':meta.resources[k].label}</option>)}</select>:<p className='pb-4 text-[13.5px] text-slate-500'>You are not allowed to add records of any kind that can be imported.</p>}</div>
  {res&&<ImportPanel key={key} res={res} onDone={()=>{onDone();}}/>}</Modal>;
}
function ImportsTable({rows,loading,limit}:{rows:Imp[];loading:boolean;limit?:number}){
 const list=limit?rows.slice(0,limit):rows;
 if(loading)return <Loading rows={3}/>;
 if(!list.length)return <Empty title='No imports yet' sub='Files you import appear here with how many rows were added, skipped or failed.'/>;
 return <div className='overflow-x-auto'><table className='plain w-full min-w-[820px] text-[14px]'><thead><tr className='bg-slate-50'><Th>Import</Th><Th>Object</Th><Th>Created</Th><Th>Skipped</Th><Th>Errors</Th><Th>Status</Th><Th>By</Th><Th>When</Th></tr></thead>
  <tbody>{list.map(x=>{const st=x.created===0&&x.failed>0?'Failed':x.failed>0?'Partial':'Complete';return <tr key={x.id} className='border-t border-slate-100'>
   <td className='px-4 py-3'><span className='flex items-center gap-3'><span className='grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#EEF5FD] text-[#1565C0]'><FileText size={16}/></span><b className='font-semibold text-slate-900'>{x.file||`${x.label} upload`}</b></span></td>
   <td className='px-4 py-3 text-slate-700'>{x.object==='patients'?'Clients':x.label}</td><td className='px-4 py-3'>{x.created||'—'}</td><td className='px-4 py-3 text-slate-500'>{x.skipped||'—'}</td><td className={`px-4 py-3 ${x.failed?'font-semibold text-red-600':'text-slate-500'}`}>{x.failed||'—'}</td>
   <td className='px-4 py-3'><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-semibold ${st==='Complete'?'bg-emerald-50 text-emerald-700':st==='Partial'?'bg-amber-50 text-amber-700':'bg-red-50 text-red-700'}`}><span className='h-1.5 w-1.5 rounded-full bg-current'/>{st}</span></td>
   <td className='px-4 py-3'><span className='flex items-center gap-2'><span className='text-[11px] font-semibold text-[#1565C0]'>{initials(x.by)}</span><span className='text-slate-700'>{x.by||'—'}</span></span></td><td className='px-4 py-3 text-slate-600'>{dmy(x.at)}</td></tr>;})}</tbody></table></div>;
}
function useImports(){const [rows,setRows]=useState<Imp[]>([]);const [loading,setLoading]=useState(true);const [n,setN]=useState(0);
 useEffect(()=>{let live=true;setLoading(true);api<Imp[]>('/system/datahub/imports?limit=200').then(r=>{if(live)setRows(r);}).catch(()=>{if(live)setRows([]);}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[n]);
 return {rows,loading,reload:()=>setN(x=>x+1)};}

function Overview({go}:{go:(tab:string)=>void}){
 const meta=useMeta();const toast=useToast();const {user}=useAuth();const imp=useImports();const [newImp,setNewImp]=useState(false);const [plan,setPlan]=useState(false);
 const canImport=IMPORTABLE.some(k=>meta.can(k,'create'));
 const cards=[{icon:Upload,title:'Import a file',sub:'Upload a CSV or Excel file and match its columns to Revere.',btn:'Start an import',primary:true,on:()=>setNewImp(true),show:canImport},
  {icon:Route,title:'Migrate from another system',sub:'Bring clients, history and financial records from your previous system.',btn:'Plan a migration',on:()=>setPlan(true),show:meta.can('tasks','create')},
  {icon:AppWindow,title:'Connect your apps',sub:'Keep data in sync with the other tools your clinic uses.',btn:'Browse apps',on:()=>go('sync'),show:meta.can('integrations','view')}];
 return <div className='space-y-6'><H title='Overview' sub='Bring data into Revere, keep it in sync and keep it clean.'/>
  <div className='grid gap-4 md:grid-cols-3'>{cards.map(c=><div key={c.title} className='rounded-2xl border border-slate-200 bg-slate-50/60 p-5'><span className='grid h-10 w-10 place-items-center rounded-xl bg-white text-[#1565C0] shadow-sm'><c.icon size={19}/></span><h3 className='mt-4 text-[17px] font-semibold text-slate-900'>{c.title}</h3><p className='mt-1.5 min-h-[44px] text-[14px] text-slate-600'>{c.sub}</p>
   <div className='mt-4'>{!c.show?<span className='text-[12.5px] text-slate-400'>You do not have access to this.</span>:c.primary?<PrimaryPill onClick={c.on}>{c.btn}</PrimaryPill>:<OutlinePill onClick={c.on}>{c.btn}</OutlinePill>}</div></div>)}</div>
  <Card className='p-5'><div className='mb-4 flex flex-wrap items-center justify-between gap-3'><h3 className='text-[20px] font-semibold text-slate-900'>Recent imports</h3><button type='button' onClick={()=>go('imports')} className='inline-flex items-center gap-1.5 text-[14px] font-semibold text-slate-800 hover:text-[#1565C0]'>View all imports <ArrowRight size={16}/></button></div>
   {canImport&&<div className='mb-3 flex justify-end'><PrimaryPill className='!h-10' onClick={()=>setNewImp(true)}><Plus size={16}/>New import</PrimaryPill></div>}
   <div className='overflow-hidden rounded-xl border border-slate-100'><ImportsTable rows={imp.rows} loading={imp.loading} limit={5}/></div></Card>
  {newImp&&<NewImportModal onClose={()=>{setNewImp(false);imp.reload();}} onDone={imp.reload}/>}
  {plan&&<InputModal title='Plan a migration' intro='This adds a high-priority task with the plan, so it shows in Activities until the move is done.' confirm='Create plan' onClose={()=>setPlan(false)}
   fields={[{key:'system',label:'Your previous system',required:true},{key:'what',label:'What to bring over',type:'textarea',value:'Clients, appointment history, invoices and payments'},{key:'due',label:'Finish by',type:'datetime-local',required:true}]}
   onSubmit={async v=>{await api('/modules/tasks',{method:'POST',body:JSON.stringify({title:`Data migration from ${v.system.trim()}`,type:'Other',priority:'high',dueDate:v.due,assignee:user?.name||'',nextAction:v.what})});toast.push('ok','Migration plan added to Activities');setPlan(false);}}/>}
 </div>;
}
function ImportsPage(){
 const meta=useMeta();const imp=useImports();const [obj,setObj]=useState('');const [newImp,setNewImp]=useState(false);
 const objs=[...new Set(imp.rows.map(x=>x.object))];const rows=obj?imp.rows.filter(x=>x.object===obj):imp.rows;
 return <div><H title='Imports' sub='Every file brought into Revere, newest first.'>{IMPORTABLE.some(k=>meta.can(k,'create'))&&<PrimaryPill onClick={()=>setNewImp(true)}><Plus size={16}/>New import</PrimaryPill>}</H>
  <Card><div className='flex flex-wrap items-center gap-2 border-b border-slate-100 p-4'><select data-native aria-label='Object' value={obj} onChange={e=>setObj(e.target.value)} className='h-10 rounded-full border border-slate-200 bg-white px-4 text-[14px]'><option value=''>All objects</option>{objs.map(o=><option key={o} value={o}>{o==='patients'?'Clients':meta.resources[o]?.label||o}</option>)}</select><span className='text-[13px] text-slate-500'>{rows.length} import{rows.length===1?'':'s'}</span></div>
   <ImportsTable rows={rows} loading={imp.loading}/></Card>
  {newImp&&<NewImportModal onClose={()=>{setNewImp(false);imp.reload();}} onDone={imp.reload}/>}</div>;
}

// ---------------- Data Sync ----------------
const CAT_COLOR:Record<string,string>={Messaging:'#22C55E','Lead capture':'#8B5CF6',Advertising:'#3B82F6',Analytics:'#F59E0B',Payments:'#10B981',Storage:'#64748B'};
function DataSync(){
 const meta=useMeta();const toast=useToast();const data=useRows('integrations',{limit:200});const [edit,setEdit]=useState<Row|null|undefined>(undefined);const [del,setDel]=useState<Row|null>(null);
 const rows=data.rows.filter(r=>r.status!=='archived');const canEdit=meta.can('integrations','edit');
 const run=async(p:Promise<any>,ok:string)=>{try{await p;toast.push('ok',ok);data.reload();}catch(e:any){toast.push('err',e.message);}};
 return <div><H title='Data sync' sub='Keep data in sync between Revere and the tools you already use.'>{meta.can('integrations','create')&&<PrimaryPill onClick={()=>setEdit(null)}><Plus size={16}/>Add connector</PrimaryPill>}</H>
  <Card className='p-5'>{data.loading?<Loading rows={3}/>:!rows.length?<Empty title='No connectors yet' sub='Add a connector to bring leads, messages or payments in from another service.'/>:
   <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>{rows.map(r=>{const p=r.payload;const live=r.status==='configured'&&p.enabled!==false;const col=CAT_COLOR[p.category]||'#8B5CF6';
    return <div key={r.id} className='rounded-2xl border border-slate-200 bg-white p-4' style={{borderTop:`3px solid ${col}`}}>
     <div className='flex items-start gap-3'><span className='grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200' style={{color:col}}>{/webhook/i.test(`${p.provider} ${p.name}`)?<Webhook size={19}/>:<PlugZap size={19}/>}</span>
      <div className='min-w-0 flex-1'><p className='truncate text-[15px] font-semibold text-slate-900'>{p.name}</p><p className='truncate text-[13.5px] text-slate-500'>{p.provider}</p></div>
      <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-semibold ${r.status==='error'?'bg-red-50 text-red-700':live?'bg-emerald-50 text-emerald-700':'bg-slate-100 text-slate-600'}`}><span className='h-1.5 w-1.5 rounded-full bg-current'/>{r.status==='error'?'Error':live?'Active':r.status==='configured'?'Paused':'Not connected'}</span></div>
     <div className='mt-2 flex flex-wrap gap-1.5'>{[p.category,p.environment].filter(Boolean).map((t:string)=><span key={t} className='rounded-full bg-slate-100 px-2.5 py-0.5 text-[12px] font-semibold text-slate-700'>{t}</span>)}</div>
     <dl className='mt-3 space-y-1.5 text-[14px]'>{[['Last successful sync',p.lastSync?ago(p.lastSync):'Never'],['Last error',p.lastError||'None'],['Account',p.accountId||'—'],['Sync',p.enabled===false?'Off':'On']].map(([k,v])=><div key={k} className='flex justify-between gap-3'><dt className='text-slate-600'>{k}</dt><dd className='truncate font-semibold text-slate-900'>{v}</dd></div>)}</dl>
     {canEdit&&<div className='mt-4 flex flex-wrap gap-2'><button type='button' onClick={()=>setEdit(r)} className='h-9 rounded-full bg-slate-900 px-4 text-[14px] font-semibold text-white hover:bg-slate-800'>Manage</button>
      {r.status==='configured'&&<OutlinePill className='!h-9' onClick={()=>run(api(`/modules/integrations/${r.id}`,{method:'PATCH',body:JSON.stringify({enabled:p.enabled===false})}),p.enabled===false?'Sync resumed':'Sync paused')}>{p.enabled===false?'Resume':'Pause'}</OutlinePill>}
      {meta.can('integrations','archive')&&<OutlinePill className='!h-9' onClick={()=>setDel(r)}>Delete</OutlinePill>}</div>}</div>;})}</div>}</Card>
  {edit!==undefined&&<RecordModal resource='integrations' row={edit} title={edit?`Manage ${edit.payload.name}`:'Add connector'} onClose={()=>setEdit(undefined)} onSaved={()=>{setEdit(undefined);data.reload();}}/>}
  {del&&<ConfirmModal title={`Delete ${del.payload.name}?`} message='Revere stops syncing with this service. Records it already brought in stay.' confirm='Delete' danger onClose={()=>setDel(null)} onYes={async()=>{await api(`/modules/integrations/${del.id}`,{method:'DELETE'});toast.push('ok','Connector deleted');setDel(null);data.reload();}}/>}</div>;
}

// ---------------- Data Quality ----------------
type QC={key:string;obj:string;res:string;title:string;what:string;impact:'High'|'Medium'|'Low';field:string;bad:(r:Row)=>boolean;label:(r:Row)=>string;opts?:string[];input?:'text'|'date'|'number'|'datetime-local';propose?:(r:Row)=>string;href?:(r:Row)=>string};
const OBJS=[{key:'client',label:'Client',icon:Users},{key:'lead',label:'Lead',icon:UserPlus},{key:'appointments',label:'Appointments',icon:Calendar},{key:'invoices',label:'Invoices',icon:FileText},{key:'lines',label:'Line Items',icon:ListChecks},{key:'payments',label:'Payments',icon:DollarSign},{key:'team',label:'Team',icon:Users},{key:'activities',label:'Activities',icon:Activity},{key:'services',label:'Services',icon:Briefcase},{key:'products',label:'Products',icon:Box}];
const RES:Record<string,string>={client:'patients',lead:'leads',appointments:'appointments',invoices:'invoices',lines:'invoices',payments:'payments',team:'staff',activities:'tasks',services:'services',products:'products'};
const blank=(v:any)=>v===undefined||v===null||String(Array.isArray(v)?v.join(''):v).trim()==='';
const liveRow=(r:Row)=>!['archived','merged','cancelled','void','voided'].includes(r.status);
const nm=(r:Row)=>String(r.payload.name||r.payload.title||r.payload.invoiceNo||r.payload.receiptNo||r.payload.customer||r.id);
const optsOf=(meta:any,res:string,field:string)=>meta.optionsFor(res,field,meta.resources[res]?.fields.find((f:any)=>f.key===field)?.options);
const titleCase=(s:string)=>s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu,(_m,a,b)=>a+b.toUpperCase());
const phoneFix=(s:string)=>{let d=String(s).replace(/\D/g,'');if(d.startsWith('880'))d=d.slice(2);else if(d.startsWith('88')&&d.length===13)d=d.slice(2);if(d.length===10&&d.startsWith('1'))d='0'+d;return /^01\d{9}$/.test(d)?d:'';};

function useQualityData(on:boolean){
 const meta=useMeta();const k=(r:string)=>on&&meta.can(r,'view')?r:'';
 const sets={patients:useRows(k('patients'),{limit:1000}),leads:useRows(k('leads'),{limit:1000}),customers:useRows(k('customers'),{limit:1000}),appointments:useRows(k('appointments'),{limit:1000}),invoices:useRows(k('invoices'),{limit:1000}),payments:useRows(k('payments'),{limit:1000}),staff:useRows(k('staff'),{limit:500}),tasks:useRows(k('tasks'),{limit:1000}),services:useRows(k('services'),{limit:500}),products:useRows(k('products'),{limit:1000})} as Record<string,ReturnType<typeof useRows>>;
 const loading=Object.values(sets).some(s=>s.loading);
 return {sets,loading,reload:()=>Object.values(sets).forEach(s=>s.reload())};
}
function qualityChecks(meta:any,sets:Record<string,{rows:Row[]}>):QC[]{
 const staff=sets.staff.rows.filter(liveRow).map(r=>String(r.payload.name));const svc=sets.services.rows.filter(liveRow).map(r=>String(r.payload.name));const sup=[...new Set(sets.products.rows.map(r=>String(r.payload.supplier||'')).filter(Boolean))];
 const c=(x:Omit<QC,'label'>&{label?:QC['label']}):QC=>({label:nm,...x});
 return [
  c({key:'pat-phone',obj:'client',res:'patients',title:'Clients without a phone number',what:'Phone number is missing',impact:'High',field:'phone',bad:r=>blank(r.payload.phone),input:'text'}),
  c({key:'pat-source',obj:'client',res:'patients',title:'Clients without a marketing source assigned',what:'Marketing source is missing',impact:'Medium',field:'leadSource',bad:r=>blank(r.payload.leadSource),opts:optsOf(meta,'patients','leadSource')}),
  c({key:'pat-doctor',obj:'client',res:'patients',title:'Clients without a doctor assigned',what:'Doctor is missing',impact:'Medium',field:'assignedDoctor',bad:r=>blank(r.payload.assignedDoctor),opts:staff}),
  c({key:'pat-gender',obj:'client',res:'patients',title:'Clients with no gender recorded',what:'Gender is missing',impact:'Low',field:'gender',bad:r=>blank(r.payload.gender),opts:optsOf(meta,'patients','gender')}),
  c({key:'pat-dob',obj:'client',res:'patients',title:'Clients without a date of birth',what:'Date of birth is missing',impact:'Low',field:'dateOfBirth',bad:r=>blank(r.payload.dateOfBirth),input:'date'}),
  c({key:'pat-email',obj:'client',res:'patients',title:'Clients without an email address',what:'Email is missing',impact:'Low',field:'email',bad:r=>blank(r.payload.email),input:'text'}),
  c({key:'lead-created',obj:'lead',res:'leads',title:'Leads without a phone or email',what:'No way to contact them',impact:'High',field:'phone',bad:r=>blank(r.payload.phone)&&blank(r.payload.email),input:'text'}),
  c({key:'lead-source',obj:'lead',res:'leads',title:'Leads without marketing source',what:'Marketing source is missing',impact:'Medium',field:'source',bad:r=>blank(r.payload.source),opts:optsOf(meta,'leads','source')}),
  c({key:'lead-owner',obj:'lead',res:'leads',title:'Leads without an owner',what:'Owner is missing',impact:'Medium',field:'owner',bad:r=>blank(r.payload.owner)&&!['converted','lost'].includes(r.status),input:'text'}),
  c({key:'lead-priority',obj:'lead',res:'leads',title:'Leads without a priority',what:'Priority is missing',impact:'Low',field:'priority',bad:r=>blank(r.payload.priority),opts:optsOf(meta,'leads','priority'),propose:()=>'medium'}),
  c({key:'apt-doctor',obj:'appointments',res:'appointments',title:'Appointments without a doctor',what:'Doctor is missing',impact:'High',field:'doctor',bad:r=>blank(r.payload.doctor)&&!['completed','no_show'].includes(r.status),opts:staff,label:r=>`${r.payload.customer||'—'} ${String(r.payload.dateTime||'').replace('T',' ')}`}),
  c({key:'apt-service',obj:'appointments',res:'appointments',title:'Appointments without a service',what:'Service is missing',impact:'Medium',field:'service',bad:r=>blank(r.payload.service),opts:svc,label:r=>`${r.payload.customer||'—'} ${String(r.payload.dateTime||'').replace('T',' ')}`}),
  c({key:'inv-client',obj:'invoices',res:'invoices',title:'Invoices with unassigned clients',what:'Client is missing',impact:'High',field:'customer',bad:r=>blank(r.payload.customer),input:'text',label:r=>`${r.payload.invoiceNo||'Invoice'} ${dmy(r.payload.issueDate||r.created_at)}`}),
  c({key:'inv-due',obj:'invoices',res:'invoices',title:'Invoices without a due date',what:'Due date is missing',impact:'Low',field:'dueDate',bad:r=>blank(r.payload.dueDate),input:'date',propose:r=>String(r.payload.issueDate||'').slice(0,10),label:r=>`${r.payload.invoiceNo||'Invoice'} · ${r.payload.customer||'—'}`}),
  c({key:'inv-sales',obj:'invoices',res:'invoices',title:'Invoices without a salesperson',what:'Salesperson is missing',impact:'Low',field:'salesperson',bad:r=>blank(r.payload.salesperson),opts:staff,label:r=>`${r.payload.invoiceNo||'Invoice'} · ${r.payload.customer||'—'}`}),
  c({key:'lines-empty',obj:'lines',res:'invoices',title:'Invoices with no line items',what:'Nothing was billed on these invoices',impact:'Medium',field:'lines',bad:r=>!Array.isArray(r.payload.lines)||!r.payload.lines.length,label:r=>`${r.payload.invoiceNo||'Invoice'} · ${r.payload.customer||'—'}`,href:r=>`/module/invoices/invoice-list?q=${encodeURIComponent(r.payload.invoiceNo||'')}`}),
  c({key:'pay-inv',obj:'payments',res:'payments',title:'Payments not linked to an invoice',what:'Invoice number is missing',impact:'Medium',field:'invoiceNo',bad:r=>blank(r.payload.invoiceNo),input:'text',label:r=>`${r.payload.receiptNo||'Payment'} · ${r.payload.customer||'—'}`}),
  c({key:'pay-ref',obj:'payments',res:'payments',title:'Non-cash payments without a reference',what:'Reference is missing',impact:'Medium',field:'reference',bad:r=>r.payload.method&&r.payload.method!=='cash'&&blank(r.payload.reference),input:'text',label:r=>`${r.payload.receiptNo||'Payment'} · ${r.payload.method}`}),
  c({key:'pay-date',obj:'payments',res:'payments',title:'Payments without a paid date',what:'Paid date is missing',impact:'Low',field:'paidAt',bad:r=>blank(r.payload.paidAt),input:'datetime-local',propose:r=>String(r.created_at||'').slice(0,16),label:r=>`${r.payload.receiptNo||'Payment'} · ${r.payload.customer||'—'}`}),
  c({key:'staff-email',obj:'team',res:'staff',title:'Team members without an email',what:'Email is missing',impact:'Medium',field:'email',bad:r=>blank(r.payload.email),input:'text'}),
  c({key:'staff-phone',obj:'team',res:'staff',title:'Team members without a phone number',what:'Phone is missing',impact:'Low',field:'phone',bad:r=>blank(r.payload.phone),input:'text'}),
  c({key:'staff-spec',obj:'team',res:'staff',title:'Doctors without a specialty',what:'Specialty is missing',impact:'Low',field:'specialty',bad:r=>(r.payload.role||'doctor')==='doctor'&&blank(r.payload.specialty),input:'text'}),
  c({key:'task-assignee',obj:'activities',res:'tasks',title:'Open tasks without an assignee',what:'Assignee is missing',impact:'High',field:'assignee',bad:r=>blank(r.payload.assignee)&&!['done','completed','cancelled'].includes(r.status),opts:staff}),
  c({key:'task-priority',obj:'activities',res:'tasks',title:'Tasks without a priority',what:'Priority is missing',impact:'Low',field:'priority',bad:r=>blank(r.payload.priority),opts:optsOf(meta,'tasks','priority'),propose:()=>'medium'}),
  c({key:'svc-price',obj:'services',res:'services',title:'Services without a price',what:'Price is missing',impact:'High',field:'price',bad:r=>blank(r.payload.price),input:'number'}),
  c({key:'svc-cat',obj:'services',res:'services',title:'Services without a category',what:'Category is missing',impact:'Low',field:'category',bad:r=>blank(r.payload.category),input:'text'}),
  c({key:'svc-dur',obj:'services',res:'services',title:'Services without a duration',what:'Duration is missing',impact:'Medium',field:'duration',bad:r=>blank(r.payload.duration),input:'number',propose:()=>'30'}),
  c({key:'prd-sup',obj:'products',res:'products',title:'Products without a supplier',what:'Supplier is missing',impact:'Low',field:'supplier',bad:r=>blank(r.payload.supplier),opts:sup.length?sup:undefined,input:'text'}),
  c({key:'prd-reorder',obj:'products',res:'products',title:'Products without a reorder level',what:'Reorder level is missing',impact:'Medium',field:'reorderLevel',bad:r=>blank(r.payload.reorderLevel),input:'number'}),
  c({key:'prd-price',obj:'products',res:'products',title:'Products without a selling price',what:'Selling price is missing',impact:'Medium',field:'sellingPrice',bad:r=>blank(r.payload.sellingPrice),input:'number'}),
 ].filter(x=>meta.can(x.res,'view'));
}
function formattingChecks(meta:any):QC[]{
 const out:QC[]=[];
 for(const [obj,res,who] of [['client','patients','Clients'],['lead','leads','Leads'],['customers','customers','Customers']] as const){if(!meta.can(res,'view'))continue;
  out.push({key:`${res}-phonefmt`,obj,res,title:`${who} with phone numbers in the wrong format`,what:'Phone should look like 01XXXXXXXXX',impact:'Medium',field:'phone',label:nm,bad:r=>!blank(r.payload.phone)&&phoneFix(r.payload.phone)!==String(r.payload.phone),propose:r=>phoneFix(r.payload.phone)||'',input:'text'});
  out.push({key:`${res}-emailfmt`,obj,res,title:`${who} with badly formatted emails`,what:'Email has capitals, spaces or no @',impact:'Low',field:'email',label:nm,bad:r=>!blank(r.payload.email)&&String(r.payload.email)!==String(r.payload.email).trim().toLowerCase()||(!blank(r.payload.email)&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(r.payload.email).trim())),propose:r=>{const e=String(r.payload.email).trim().toLowerCase();return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)?e:'';},input:'text'});
  out.push({key:`${res}-namespace`,obj,res,title:`${who} with extra spaces in their name`,what:'Name has leading, trailing or double spaces',impact:'Low',field:'name',label:nm,bad:r=>!blank(r.payload.name)&&String(r.payload.name).replace(/\s+/g,' ').trim()!==String(r.payload.name),propose:r=>String(r.payload.name).replace(/\s+/g,' ').trim(),input:'text'});
  out.push({key:`${res}-namecase`,obj,res,title:`${who} with names in all capitals or all lower case`,what:'Name is not in title case',impact:'Low',field:'name',label:nm,bad:r=>{const n=String(r.payload.name||'').trim();return /\p{L}{2}/u.test(n)&&(n===n.toUpperCase()||n===n.toLowerCase());},propose:r=>titleCase(String(r.payload.name).replace(/\s+/g,' ').trim()),input:'text'});}
 return out;
}

function CheckDetail({check,rows,onBack,onFixed}:{check:QC;rows:Row[];onBack:()=>void;onFixed:()=>void}){
 const meta=useMeta();const toast=useToast();const [ov,setOv]=useState<Record<string,string>>({});const [busy,setBusy]=useState(false);
 const canEdit=meta.can(check.res,'edit')&&!check.href;
 const val=(r:Row)=>ov[r.id]??(check.propose?check.propose(r):'');
 const ready=rows.filter(r=>String(val(r)).trim()!=='');
 const accept=async()=>{setBusy(true);let ok=0;const errs:string[]=[];
  for(const r of ready){let v:any=String(val(r)).trim();if(check.input==='number')v=Number(v);try{await api(`/modules/${check.res}/${r.id}`,{method:'PATCH',body:JSON.stringify({[check.field]:v})});ok++;}catch(e:any){errs.push(`${check.label(r)}: ${e.message}`);}}
  setBusy(false);toast.push(errs.length?'info':'ok',`${ok} record${ok===1?'':'s'} fixed${errs.length?`. ${errs.length} could not be saved — ${errs[0]}`:''}`);setOv({});onFixed();};
 const cur=(r:Row)=>{const v=r.payload[check.field];return blank(v)?'—':Array.isArray(v)?`${v.length} item(s)`:String(v);};
 return <div><button type='button' onClick={onBack} className='mb-3 inline-flex items-center gap-1.5 text-[14px] font-semibold text-slate-700 hover:text-[#1565C0]'><ArrowLeft size={16}/>Data Quality</button>
  <H title={check.title} sub={`${check.what} · ${rows.length} record${rows.length===1?'':'s'} affected`}>{canEdit&&rows.length>0&&<PrimaryPill disabled={busy||!ready.length} onClick={accept}>{busy?'Saving…':`Bulk Accept (${ready.length})`}</PrimaryPill>}</H>
  <Card>{!rows.length?<Empty title='All fixed' sub='No records have this problem any more.'/>:<div className='overflow-x-auto'><table className='plain w-full min-w-[760px] text-[14px]'><thead><tr><Th>ID</Th><Th>Record</Th><Th>Current</Th><Th>Proposed fix</Th><Th>{check.href?'':'Override'}</Th></tr></thead>
   <tbody>{rows.slice(0,200).map((r,i)=>{const p=check.propose?check.propose(r):'';return <tr key={r.id} className='border-t border-slate-100'><td className='px-4 py-3 text-slate-600'>{String(r.payload.patientCode||r.payload.leadCode||r.payload.invoiceNo||r.payload.receiptNo||r.payload.sku||i+1)}</td><td className='px-4 py-3 font-semibold text-slate-900'>{check.label(r)}</td><td className='px-4 py-3 text-slate-700'>{cur(r)}</td>
    <td className='px-4 py-3'>{p?<span className='font-semibold text-emerald-700'>{p}</span>:<i className='text-slate-600'>needs input</i>}</td>
    <td className='px-4 py-2'>{check.href?<Link href={check.href(r)} className='inline-flex items-center gap-1 font-semibold text-[#1565C0]'>Open <ArrowRight size={14}/></Link>:!canEdit?null:check.opts?<select data-native aria-label={`Override for ${check.label(r)}`} value={ov[r.id]??''} onChange={e=>setOv(o=>({...o,[r.id]:e.target.value}))} className='h-10 w-48 rounded-lg border border-slate-200 bg-white px-3 text-[14px]'><option value=''>Override...</option>{check.opts.map(o=><option key={o} value={o}>{o}</option>)}</select>
     :<input type={check.input||'text'} aria-label={`Override for ${check.label(r)}`} placeholder='Override...' value={ov[r.id]??''} onChange={e=>setOv(o=>({...o,[r.id]:e.target.value}))} className='h-10 w-48 rounded-lg border border-slate-200 px-3 text-[14px]'/>}</td></tr>;})}</tbody></table>
   {rows.length>200&&<p className='p-3 text-center text-[12.5px] text-slate-500'>Showing the first 200 of {rows.length}. Fix these and the rest appear.</p>}</div>}</Card></div>;
}

function Checks({mode,checkKey,setCheck}:{mode:'checks'|'formatting';checkKey:string;setCheck:(k:string)=>void}){
 const meta=useMeta();const q=useQualityData(true);const [at,setAt]=useState(new Date());
 const checks=useMemo(()=>mode==='checks'?qualityChecks(meta,q.sets):formattingChecks(meta),[mode,q.sets,meta.loaded]);
 const res=(c:QC)=>(q.sets[c.res]?.rows||[]).filter(liveRow).filter(c.bad);
 const objs=mode==='checks'?OBJS.filter(o=>checks.some(c=>c.obj===o.key)):[{key:'client',label:'Clients',icon:Users},{key:'lead',label:'Leads',icon:UserPlus},{key:'customers',label:'Customers',icon:Users}].filter(o=>checks.some(c=>c.obj===o.key));
 const [obj,setObj]=useState('');const cur=objs.find(o=>o.key===obj)?.key||objs[0]?.key||'';
 const total=q.loading?null:checks.reduce((s,c)=>s+res(c).length,0);
 const open=checks.find(c=>c.key===checkKey);
 if(open)return q.loading?<Card><Loading/></Card>:<CheckDetail check={open} rows={res(open)} onBack={()=>setCheck('')} onFixed={()=>{q.reload();setAt(new Date());}}/>;
 const list=checks.filter(c=>c.obj===cur);
 return <div><H title={mode==='checks'?'Data Quality':'Formatting Issues'} sub={mode==='checks'?'Continuous integrity checks across every object in your account.':'Values that are filled in but written the wrong way, with a fix ready to accept.'}>
   <span className='inline-flex items-center gap-2 text-[13.5px] text-slate-600'><span className='h-2 w-2 rounded-full bg-emerald-500'/>Last checked on {at.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}, {at.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}</span></H>
  <div className='mb-5 flex flex-wrap items-center justify-between gap-3'><div className='flex min-w-[260px] items-center gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4'><span className='grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-amber-600'><AlertTriangle size={20}/></span><div><p className='text-[13.5px] text-slate-600'>Total issues</p><p className='font-mono text-[26px] font-semibold text-slate-900'>{total===null?'…':total.toLocaleString('en-GB')}</p></div></div>
   <PrimaryPill disabled={q.loading} onClick={()=>{q.reload();setAt(new Date());}}>{q.loading?'Checking…':'Sync now'}</PrimaryPill></div>
  <Card><div className='flex gap-1 overflow-x-auto border-b border-slate-100 p-3' role='tablist' aria-label='Object'>{objs.map(o=>{const on=o.key===cur;const n=q.loading?0:checks.filter(c=>c.obj===o.key).reduce((s,c)=>s+res(c).length,0);return <button key={o.key} role='tab' aria-selected={on} type='button' onClick={()=>setObj(o.key)} className={`relative flex min-w-[96px] flex-1 flex-col items-center gap-1.5 rounded-xl border px-3 py-3 text-[13.5px] ${on?'border-[#1976D2] font-semibold text-slate-900':'border-transparent text-slate-700 hover:bg-slate-50'}`}><o.icon size={20} className='text-[#1976D2]'/>{o.label}{n>0&&<span className='absolute right-2 top-1.5 rounded-full bg-red-50 px-1.5 text-[10.5px] font-semibold text-red-600'>{n}</span>}</button>;})}</div>
   {q.loading?<Loading rows={4}/>:!list.length?<Empty title='Nothing to check' sub='You do not have access to the records that are checked here.'/>:
   <div className='overflow-x-auto'><table className='plain w-full min-w-[720px] text-[14px]'><thead><tr><Th>Last run</Th><Th>Check</Th><Th>Impact</Th><Th>Error count</Th><Th><span className='sr-only'>Fix</span></Th></tr></thead>
    <tbody>{list.map(c=>{const n=res(c).length;return <tr key={c.key} className='border-t border-slate-100'><td className='px-4 py-3 text-slate-600'>{at.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</td><td className='px-4 py-3 font-semibold text-slate-900'>{c.title}</td><td className='px-4 py-3'><ImpactBadge v={c.impact}/></td>
     <td className={`px-4 py-3 font-mono ${n?'font-semibold text-red-700':'text-slate-500'}`}>{n}</td><td className='px-4 py-3 text-right'>{n?<button type='button' onClick={()=>setCheck(c.key)} className='inline-flex items-center gap-1 font-semibold text-[#1565C0]'>Fix <ArrowRight size={14}/></button>:<Check size={17} className='ml-auto text-emerald-600' aria-label='No issues'/>}</td></tr>;})}</tbody></table></div>}</Card></div>;
}

// ---------------- Duplicates ----------------
type Member={id:string;name:string;phone?:string;email?:string;source?:string;status:string;createdAt:string};
type Group={matchedOn:'Phone'|'Email'|'Manual';value:string;members:Member[]};
function MergeModal({kind,group,onClose,onDone}:{kind:string;group:Group;onClose:()=>void;onDone:()=>void}){
 const toast=useToast();const [keep,setKeep]=useState('');const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 const ms=group.members;const kept=ms.find(m=>m.id===keep);const others=ms.filter(m=>m.id!==keep);
 const go=async()=>{if(!keep)return;setBusy(true);setErr('');try{const d:any=await api(`/modules/${kind}/merge`,{method:'POST',body:JSON.stringify({keepId:keep,mergeIds:others.map(m=>m.id)})});toast.push('ok',d.message||'Merged');onDone();}catch(e:any){setErr(e.message);setBusy(false);}};
 const F:[string,(m:Member)=>string][]=[['Email',m=>m.email||''],['Phone',m=>m.phone||''],['Source',m=>m.source||''],['Status',m=>m.status||''],['Created',m=>dmy(m.createdAt)]];
 const after=(f:(m:Member)=>string)=>!kept?'':f(kept)||others.map(f).find(Boolean)||'';
 return <Modal title={`Merge duplicate ${kind==='customers'?'clients':'leads'}`} wide onClose={onClose}><div className='space-y-5 p-6'>
  <p className='text-[14px] text-slate-700'>Choose the record to <b>keep</b>. Everything from the other record moves into it, and the other record is deactivated.</p>
  <div className={`grid gap-3 ${ms.length>2?'md:grid-cols-3':'md:grid-cols-2'}`}>{ms.map(m=><label key={m.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${keep===m.id?'border-[#1976D2] bg-[#EEF5FD]':'border-slate-200'}`}><input type='radio' name='keep' className='mt-3' checked={keep===m.id} onChange={()=>setKeep(m.id)}/><span className='min-w-0 flex-1'><span className='flex items-center gap-2'><Avatar name={m.name}/><span className='min-w-0'><b className='block truncate text-[15px]'>{m.name}</b><span className='block truncate text-[13px] text-slate-500'>{m.email||m.phone||'No contact details'}</span></span></span><span className='mt-3 block text-[13px] text-slate-500'>Created {dmy(m.createdAt)}</span></span></label>)}</div>
  <div><p className='mb-2 text-[12px] font-semibold uppercase tracking-wide text-slate-500'>Compare details</p><div className='overflow-x-auto rounded-xl border border-slate-200'><table className='plain w-full text-[14px]'><thead><tr className='bg-slate-50'><Th>Field</Th>{ms.map(m=><Th key={m.id} className='!normal-case !text-[13px] !text-[#1565C0]'>{m.name}</Th>)}<Th>After merge</Th></tr></thead>
   <tbody>{F.map(([label,f])=>{const vals=ms.map(f);const differ=new Set(vals.filter(Boolean)).size>1;return <tr key={label} className='border-t border-slate-100'><td className='px-4 py-2.5 text-slate-600'>{differ&&<span className='mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-amber-500 align-middle'/>}{label}</td>{vals.map((v,i)=><td key={i} className={`px-4 py-2.5 ${v?'font-semibold text-slate-900':'italic text-slate-400'}`}>{v||'Empty'}</td>)}<td className='px-4 py-2.5'>{keep?(after(f)||<i className='text-slate-400'>Empty</i>):<i className='text-slate-400'>Pick a record</i>}</td></tr>;})}</tbody></table></div></div>
  <div className='flex gap-3 rounded-xl bg-[#EEF5FD] p-4 text-[13.5px] text-slate-700'><Info size={17} className='mt-0.5 shrink-0 text-[#1565C0]'/><ul className='list-disc space-y-1 pl-4'><li>Appointments, communications, financials and history from the other record <b>move to the record you keep</b>.</li><li>Blank contact fields on the kept record are <b>filled in</b> from the other record. Its existing details are never overwritten.</li><li>The other record is <b>deactivated</b>. Merging can’t be undone.</li></ul></div>
  {err&&<p role='alert' className='rounded-lg bg-red-50 p-2.5 text-[13px] text-red-600'>{err}</p>}
  <div className='flex justify-end gap-2'><OutlinePill onClick={onClose}>Cancel</OutlinePill><PrimaryPill disabled={busy||!keep} onClick={go}>{busy?'Merging…':'Merge records'}</PrimaryPill></div></div></Modal>;
}
function ManualMerge({kind,onClose,onPick}:{kind:'customers'|'leads';onClose:()=>void;onPick:(g:Group)=>void}){
 const data=useRows(kind,{limit:1000});const [a,setA]=useState('');const [b,setB]=useState('');const [q,setQ]=useState('');
 const rows=data.rows.filter(liveRow);const m=(r:Row):Member=>({id:r.id,name:String(r.payload.name),phone:r.payload.phone,email:r.payload.email,source:r.payload.source,status:r.status,createdAt:r.created_at});
 const list=rows.filter(r=>!q||`${r.payload.name} ${r.payload.phone||''} ${r.payload.email||''}`.toLowerCase().includes(q.toLowerCase())).slice(0,300);
 const pick=(label:string,v:string,set:(x:string)=>void,not:string)=><label className='block text-[13px] font-semibold text-slate-700'>{label}<select data-native value={v} onChange={e=>set(e.target.value)} className='mt-1 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[14px] font-normal'><option value=''>Choose…</option>{list.filter(r=>r.id!==not).map(r=><option key={r.id} value={r.id}>{r.payload.name} · {r.payload.phone||r.payload.email||'no contact'}</option>)}</select></label>;
 return <Modal title='Merge manually' onClose={onClose}><div className='space-y-4 p-6'><p className='text-[14px] text-slate-600'>Pick two {kind==='customers'?'clients':'leads'} you know are the same person. You choose which one to keep on the next step.</p>
  <label className='relative block'><Search size={16} className='absolute left-3 top-3 text-slate-400'/><input value={q} onChange={e=>setQ(e.target.value)} placeholder='Search by name, phone or email' className='h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-[14px]'/></label>
  {data.loading?<Loading rows={2}/>:<>{pick('Record 1',a,setA,b)}{pick('Record 2',b,setB,a)}</>}
  <div className='flex justify-end gap-2'><OutlinePill onClick={onClose}>Cancel</OutlinePill><PrimaryPill disabled={!a||!b} onClick={()=>{const x=rows.find(r=>r.id===a),y=rows.find(r=>r.id===b);if(x&&y)onPick({matchedOn:'Manual',value:'',members:[m(x),m(y)]});}}>Compare</PrimaryPill></div></div></Modal>;
}
function Duplicates(){
 const meta=useMeta();const toast=useToast();const [kind,setKind]=useState<'customers'|'leads'>('customers');
 const [data,setData]=useState<Record<string,Group[]>>({});const [loading,setLoading]=useState(true);const [err,setErr]=useState('');const [merge,setMerge]=useState<Group|null>(null);const [manual,setManual]=useState(false);const [n,setN]=useState(0);const [page,setPage]=useState(1);
 useEffect(()=>{let live=true;setLoading(true);Promise.all((['customers','leads'] as const).map(k=>meta.can(k,'view')?api<{groups:Group[]}>(`/modules/${k}/duplicates`).then(d=>[k,d.groups] as const):Promise.resolve([k,[]] as const)))
  .then(r=>{if(live){setData(Object.fromEntries(r));setErr('');}}).catch(e=>{if(live)setErr(e.message);}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[n,meta.loaded]);
 const groups=data[kind]||[];const reload=()=>setN(x=>x+1);const total=(data.customers?.length||0)+(data.leads?.length||0);
 useEffect(()=>{if(!loading&&!(data.customers?.length)&&data.leads?.length)setKind('leads');},[loading]);
 useEffect(()=>setPage(1),[kind]);
 const notDup=async(g:Group)=>{try{await api(`/modules/${kind}/not-duplicate`,{method:'POST',body:JSON.stringify({ids:g.members.map(m=>m.id)})});toast.push('ok','Marked as not a duplicate');reload();}catch(e:any){toast.push('err',e.message);}};
 const canEdit=meta.can(kind,'edit');const PER=10;const shown=groups.slice((page-1)*PER,page*PER);
 const Rec=({m,more}:{m:Member;more?:number})=><div className='flex min-w-0 items-center gap-2.5'><span className='grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#EEF5FD] text-[10.5px] font-semibold text-[#1565C0]'>{initials(m.name)}</span><div className='min-w-0'><p className='flex items-center gap-1.5 truncate font-semibold text-slate-900'>{m.name}<Link2 size={13} className='text-slate-400'/>{more?<span className='text-[12px] font-normal text-slate-500'>+{more} more</span>:null}</p><p className='truncate text-[12.5px] text-slate-500'>{m.email||m.phone||'No contact details'}</p></div></div>;
 return <div><H title='Duplicates' sub='Find records that look like the same person, and merge them without losing anything.'/>
  <div className='mb-5 flex w-fit min-w-[200px] items-center gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4'><span className='grid h-10 w-10 place-items-center rounded-xl bg-[#EEF5FD] text-[#1565C0]'><Users size={19}/></span><div><p className='text-[13.5px] font-semibold text-slate-700'>Possible duplicate pairs</p><p className='text-[22px] font-semibold text-slate-900'>{loading?'…':total}</p></div></div>
  <Card><div className='flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4'><div><h3 className='text-[19px] font-semibold text-slate-900'>Duplicate records</h3><p className='mt-0.5 text-[13.5px] text-slate-600'>{total} pair{total===1?'':'s'} need review</p></div>
   <div className='flex items-center gap-3'><span className='inline-flex items-center gap-2 text-[13.5px] text-slate-600'><span className='h-2 w-2 rounded-full bg-emerald-500'/>Checked live</span>{canEdit&&<OutlinePill onClick={()=>setManual(true)}><Link2 size={15}/>Merge manually</OutlinePill>}</div></div>
   <div className='flex gap-1 border-b border-slate-100 px-5 pt-3' role='tablist'>{(['customers','leads'] as const).filter(k=>meta.can(k,'view')).map(k=><button key={k} role='tab' aria-selected={kind===k} type='button' onClick={()=>setKind(k)} className={`-mb-px rounded-t-lg border px-4 py-2.5 text-[14px] ${kind===k?'border-slate-200 border-b-white bg-white font-semibold text-slate-900':'border-transparent text-slate-600'}`}>{k==='customers'?'Clients':'Leads'} <span className='text-slate-500'>({data[k]?.length||0})</span></button>)}</div>
   {loading?<Loading/>:err?<p role='alert' className='p-5 text-[13px] text-red-600'>{err}</p>:!groups.length?<Empty title='No duplicates found' sub='Records that share a phone number or email would appear here.'/>:
   <div className='overflow-x-auto'><table className='plain w-full min-w-[820px] text-[14px]'><thead><tr className='bg-slate-50'><Th>Record 1</Th><Th>Record 2</Th><Th>Detected</Th><Th>Actions</Th></tr></thead>
    <tbody>{shown.map(g=>{const [a,b,...rest]=g.members;return <tr key={g.members.map(m=>m.id).join()} className='border-t border-slate-100'><td className='px-4 py-3'><Rec m={a}/></td><td className='px-4 py-3'>{b&&<Rec m={b} more={rest.length}/>}</td>
     <td className='px-4 py-3 text-slate-600'>{dmy(g.members.map(m=>m.createdAt).sort().pop())}<span className='block text-[12px] text-slate-500'>Same {g.matchedOn.toLowerCase()}</span></td>
     <td className='px-4 py-3'>{canEdit&&<div className='flex gap-2'><OutlinePill className='!h-9' onClick={()=>setMerge(g)}>Review &amp; merge</OutlinePill><button type='button' onClick={()=>notDup(g)} className='h-9 rounded-full px-3 text-[14px] font-semibold text-slate-700 hover:bg-slate-100'>Not a duplicate</button></div>}</td></tr>;})}</tbody></table>
    <div className='flex items-center justify-between border-t border-slate-100 px-5 py-3 text-[13.5px] text-slate-600'><span>Showing {(page-1)*PER+1}–{Math.min(page*PER,groups.length)} of {groups.length}</span><span className='flex gap-4'><button type='button' disabled={page===1} onClick={()=>setPage(p=>p-1)} className='font-semibold disabled:text-slate-400'>Previous</button><button type='button' disabled={page*PER>=groups.length} onClick={()=>setPage(p=>p+1)} className='font-semibold disabled:text-slate-400'>Next</button></span></div></div>}</Card>
  {manual&&<ManualMerge kind={kind} onClose={()=>setManual(false)} onPick={g=>{setManual(false);setMerge(g);}}/>}
  {merge&&<MergeModal kind={kind} group={merge} onClose={()=>setMerge(null)} onDone={()=>{setMerge(null);reload();}}/>}</div>;
}

// ---------------- Studio ----------------
const DS_RES:Record<string,string>={Clients:'patients',Leads:'leads',Appointments:'appointments',Invoices:'invoices',Payments:'payments',Products:'products',Services:'services',Team:'staff'};
const OPS=['is','is not','contains','is empty','is not empty','greater than','less than'];
const fieldVal=(r:Row,f:string)=>{const v=f==='status'?r.status:r.payload[f];return Array.isArray(v)?v.join(', '):v==null?'':String(v);};
function matches(r:Row,f:string,op:string,val:string){if(!f)return true;const v=fieldVal(r,f);const a=v.toLowerCase(),b=String(val||'').toLowerCase();
 switch(op){case 'is':return a===b;case 'is not':return a!==b;case 'contains':return a.includes(b);case 'is empty':return !a.trim();case 'is not empty':return !!a.trim();
  case 'greater than':case 'less than':{const x=Number(v),y=Number(val);if(!isNaN(x)&&!isNaN(y)&&v!==''&&val!=='')return op==='greater than'?x>y:x<y;return op==='greater than'?a>b:a<b&&a!=='';}default:return true;}}
function DatasetForm({onClose,onSaved}:{onClose:()=>void;onSaved:()=>void}){
 const meta=useMeta();const {user}=useAuth();const objs=Object.keys(DS_RES).filter(o=>meta.can(DS_RES[o],'view'));
 const [v,setV]=useState({name:'',object:objs[0]||'Clients',field:'status',operator:'is',value:'',description:''});const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 const res=meta.resources[DS_RES[v.object]];const fields=[{key:'status',label:'Status'},...(res?.fields||[]).filter(f=>!f.hidden&&f.type!=='secret'&&f.type!=='file')];
 const fdef=res?.fields.find(f=>f.key===v.field);const choices=v.field==='status'?res?.statuses||[]:fdef?.options;
 const preview=useRows(DS_RES[v.object]||'',{limit:1000});const count=preview.rows.filter(r=>r.status!=='archived'&&matches(r,v.field,v.operator,v.value)).length;
 const save=async(e:React.FormEvent)=>{e.preventDefault();if(!v.name.trim()){setErr('Give the dataset a name');return;}setBusy(true);setErr('');try{await api('/modules/datasets',{method:'POST',body:JSON.stringify({...v,createdBy:user?.name||''})});onSaved();}catch(x:any){setErr(x.message);setBusy(false);}};
 const sel='mt-1 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[14px] font-normal';
 return <Modal title='Create dataset' eyebrow='Data Studio' onClose={onClose}><form onSubmit={save} className='space-y-4 p-6'>
  <label className='block text-[13px] font-semibold text-slate-700'>Name *<input autoFocus value={v.name} onChange={e=>setV({...v,name:e.target.value})} placeholder='e.g. Facebook leads not yet contacted' className={sel}/></label>
  <label className='block text-[13px] font-semibold text-slate-700'>Records<select data-native value={v.object} onChange={e=>setV({...v,object:e.target.value,field:'status',value:''})} className={sel}>{objs.map(o=><option key={o}>{o}</option>)}</select></label>
  <div className='grid gap-3 sm:grid-cols-3'><label className='block text-[13px] font-semibold text-slate-700'>Where<select data-native value={v.field} onChange={e=>setV({...v,field:e.target.value,value:''})} className={sel}>{fields.map(f=><option key={f.key} value={f.key}>{f.label}</option>)}</select></label>
   <label className='block text-[13px] font-semibold text-slate-700'>Rule<select data-native value={v.operator} onChange={e=>setV({...v,operator:e.target.value})} className={sel}>{OPS.map(o=><option key={o}>{o}</option>)}</select></label>
   {!['is empty','is not empty'].includes(v.operator)&&<label className='block text-[13px] font-semibold text-slate-700'>Value{choices?.length&&['is','is not'].includes(v.operator)?<select data-native value={v.value} onChange={e=>setV({...v,value:e.target.value})} className={sel}><option value=''>Choose…</option>{choices.map(o=><option key={o}>{o}</option>)}</select>:<input value={v.value} onChange={e=>setV({...v,value:e.target.value})} className={sel}/>}</label>}</div>
  <label className='block text-[13px] font-semibold text-slate-700'>Description<textarea rows={2} value={v.description} onChange={e=>setV({...v,description:e.target.value})} className='mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-[14px] font-normal'/></label>
  <p className='rounded-xl bg-slate-50 px-4 py-3 text-[13.5px] text-slate-700'>{preview.loading?'Counting…':<><b>{count}</b> {v.object.toLowerCase()} match right now. The list stays up to date as records change.</>}</p>
  {err&&<p role='alert' className='rounded-lg bg-red-50 p-2.5 text-[13px] text-red-600'>{err}</p>}
  <div className='flex justify-end gap-2'><OutlinePill onClick={onClose}>Cancel</OutlinePill><PrimaryPill type='submit' disabled={busy}>{busy?'Saving…':'Save dataset'}</PrimaryPill></div></form></Modal>;
}
function DatasetView({ds,onClose,onDeleted}:{ds:Row;onClose:()=>void;onDeleted:()=>void}){
 const meta=useMeta();const toast=useToast();const p=ds.payload;const key=DS_RES[p.object]||'';const res=meta.resources[key];const data=useRows(meta.can(key,'view')?key:'',{limit:1000});const [del,setDel]=useState(false);
 const rows=data.rows.filter(r=>r.status!=='archived'&&matches(r,p.field,p.operator,p.value));const cols=(res?.columns||[]).filter(c=>c!=='status').slice(0,4);
 const csv=()=>{const q=(s:any)=>{const x=String(s??'');return /[",\n]/.test(x)?`"${x.replace(/"/g,'""')}"`:x;};const head=[...cols.map(c=>res?.fields.find(f=>f.key===c)?.label||c),'Status'];
  const body=[head.map(q).join(','),...rows.map(r=>[...cols.map(c=>fieldVal(r,c)),r.status].map(q).join(','))].join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type:'text/csv'}));a.download=`${String(p.name).replace(/[^\w-]+/g,'-')}.csv`;a.click();URL.revokeObjectURL(a.href);};
 return <Modal title={p.name} eyebrow={`${p.object} · ${p.field?`${res?.fields.find(f=>f.key===p.field)?.label||p.field} ${p.operator}${['is empty','is not empty'].includes(p.operator)?'':` “${p.value}”`}`:'All records'}`} wide onClose={onClose}><div className='p-6'>
  <div className='mb-3 flex flex-wrap items-center justify-between gap-2'><p className='text-[14px] text-slate-700'>{data.loading?'Loading…':`${rows.length} record${rows.length===1?'':'s'} match`}</p><div className='flex gap-2'>{meta.can(key,'export')&&<OutlinePill className='!h-9' disabled={!rows.length} onClick={csv}>Export CSV</OutlinePill>}{meta.can('datasets','archive')&&<OutlinePill className='!h-9 !text-red-600' onClick={()=>setDel(true)}><Trash2 size={15}/>Delete</OutlinePill>}</div></div>
  {p.description&&<p className='mb-3 text-[13.5px] text-slate-500'>{p.description}</p>}
  {data.loading?<Loading/>:!rows.length?<Empty title='No records match' sub='Records appear here as soon as they meet the rule.'/>:<div className='max-h-[calc(50vh/var(--z))] overflow-auto rounded-xl border border-slate-100'><table className='plain w-full text-[14px]'><thead><tr className='bg-slate-50'>{cols.map(c=><Th key={c}>{res?.fields.find(f=>f.key===c)?.label||c}</Th>)}<Th>Status</Th></tr></thead><tbody>{rows.slice(0,200).map(r=><tr key={r.id} className='border-t border-slate-100'>{cols.map(c=><td key={c} className='px-4 py-2.5 text-slate-800'>{fieldVal(r,c)||'—'}</td>)}<td className='px-4 py-2.5 capitalize text-slate-600'>{r.status.replace(/_/g,' ')}</td></tr>)}</tbody></table>{rows.length>200&&<p className='p-3 text-center text-[12.5px] text-slate-500'>First 200 shown. Export for all {rows.length}.</p>}</div>}</div>
  {del&&<ConfirmModal title={`Delete “${p.name}”?`} message='Only the saved rule is removed. The records it matched are not touched.' confirm='Delete' danger onClose={()=>setDel(false)} onYes={async()=>{await api(`/modules/datasets/${ds.id}/actions/archive`,{method:'POST',body:'{}'});toast.push('ok','Dataset deleted');onDeleted();}}/>}</Modal>;
}
function Studio({go}:{go:(t:string)=>void}){
 const meta=useMeta();const {user}=useAuth();const data=useRows(meta.can('datasets','view')?'datasets':'',{limit:500});const [q,setQ]=useState('');const [by,setBy]=useState('');const [when,setWhen]=useState('');const [form,setForm]=useState(false);const [open,setOpen]=useState<Row|null>(null);
 const people=[...new Set(data.rows.map(r=>String(r.payload.createdBy||'')).filter(Boolean))];
 const rows=data.rows.filter(r=>r.status!=='archived').filter(r=>!q||`${r.payload.name} ${r.payload.description||''} ${r.payload.object}`.toLowerCase().includes(q.toLowerCase())).filter(r=>!by||(by==='me'?r.payload.createdBy===user?.name:r.payload.createdBy===by))
  .filter(r=>!when||Date.now()-new Date(r.updated_at).getTime()<=Number(when)*864e5);
 return <div className='space-y-6'>
  <div className='relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-white to-[#F3F0FF] p-8'>
   <div className='relative z-10 max-w-[520px]'><span className='inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wide text-[#6D28D9]'><Sparkles size={13}/>Data studio</span>
    <h2 className='mt-4 text-[30px] font-semibold leading-tight tracking-tight text-slate-900'>Create <span className='bg-gradient-to-r from-[#1976D2] to-[#7C3AED] bg-clip-text text-transparent'>tailor-made datasets</span><br/>for your unique needs.</h2>
    <p className='mt-3 text-[15px] leading-relaxed text-slate-700'>A dataset is a saved rule: the records it matches are always up to date, ready to explore, export or reuse. Pick the records, set the rule and save it.</p>
    <div className='mt-6 flex flex-wrap gap-3'>{meta.can('datasets','create')&&<PrimaryPill onClick={()=>setForm(true)}><Plus size={16}/>Create dataset</PrimaryPill>}{meta.can('integrations','view')&&<OutlinePill className='!h-11' onClick={()=>go('sync')}>Connect external data source</OutlinePill>}</div></div>
   <div aria-hidden className='pointer-events-none absolute right-10 top-8 hidden h-[230px] w-[330px] lg:block'>
    <div className='absolute left-0 top-4 h-[130px] w-[190px] rounded-2xl border border-slate-100 bg-white p-4 shadow-lg'><div className='flex items-center gap-2'><span className='h-2.5 w-2.5 rounded-full bg-[#7C3AED]'/><span className='h-2 w-20 rounded bg-slate-200'/></div><svg viewBox='0 0 160 60' className='mt-3 w-full'><path d='M0 50 C30 50 40 30 60 36 S100 20 120 18 S150 6 160 4' fill='none' stroke='#7C3AED' strokeWidth='3'/></svg></div>
    <div className='absolute bottom-0 right-0 h-[130px] w-[140px] rounded-2xl border border-slate-100 bg-white p-4 shadow-lg'><div className='flex h-full items-end gap-2'>{[50,70,90,60].map((h,i)=><span key={i} className='w-5 rounded-t' style={{height:`${h}%`,background:['#22D3EE','#3B82F6','#8B5CF6','#1E88E5'][i]}}/>)}</div></div>
    <div className='absolute bottom-6 left-8 grid h-[64px] w-[64px] place-items-center rounded-full bg-white shadow-lg'><span className='h-10 w-10 rounded-full border-[6px] border-[#7C3AED] border-r-[#F59E0B] border-t-[#22D3EE]'/></div></div></div>
  <Card><div className='flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4'><h3 className='text-[19px] font-semibold text-slate-900'>Datasets</h3>
   <div className='flex flex-wrap items-center gap-3'><label className='relative'><Search size={16} className='absolute left-3 top-3 text-slate-400'/><input value={q} onChange={e=>setQ(e.target.value)} placeholder='Search datasets...' aria-label='Search datasets' className='h-10 w-60 rounded-xl border border-slate-200 pl-9 pr-3 text-[14px]'/></label>
    <label className='flex items-center gap-2 text-[13.5px] text-slate-600'>Created by<select data-native value={by} onChange={e=>setBy(e.target.value)} className='h-10 w-36 rounded-xl border border-slate-200 bg-white px-3 text-[14px] text-slate-800'><option value=''>Anyone</option><option value='me'>Me</option>{people.filter(p=>p!==user?.name).map(p=><option key={p}>{p}</option>)}</select></label>
    <label className='flex items-center gap-2 text-[13.5px] text-slate-600'>Last updated<select data-native value={when} onChange={e=>setWhen(e.target.value)} className='h-10 w-36 rounded-xl border border-slate-200 bg-white px-3 text-[14px] text-slate-800'><option value=''>Any time</option><option value='7'>Last 7 days</option><option value='30'>Last 30 days</option><option value='90'>Last 90 days</option></select></label></div></div>
   {!meta.can('datasets','view')?<Empty title='No access' sub='Ask an admin to give you access to datasets.'/>:data.loading?<Loading rows={3}/>:!rows.length?<div className='grid place-items-center gap-2 px-6 py-14 text-center'><Database size={28} className='text-slate-300'/><p className='font-semibold text-slate-800'>{data.rows.length?'No datasets match these filters':'No datasets yet'}</p><p className='text-[13.5px] text-slate-500'>Save a rule, like “Leads from Facebook not yet contacted”, and it stays up to date here.</p></div>:
   <div className='overflow-x-auto'><table className='plain w-full min-w-[720px] text-[14px]'><thead><tr className='bg-slate-50'><Th>Name</Th><Th>Object</Th><Th>Rule</Th><Th>Created by</Th><Th>Updated</Th></tr></thead>
    <tbody>{rows.map(r=>{const p=r.payload;const res=meta.resources[DS_RES[p.object]];return <tr key={r.id} className='cursor-pointer border-t border-slate-100 hover:bg-slate-50' onClick={()=>setOpen(r)}><td className='px-4 py-3'><b className='text-slate-900'>{p.name}</b>{p.description&&<span className='block truncate text-[12.5px] text-slate-500'>{p.description}</span>}</td><td className='px-4 py-3'>{p.object}</td>
     <td className='px-4 py-3 text-slate-700'>{p.field?`${res?.fields.find(f=>f.key===p.field)?.label||(p.field==='status'?'Status':p.field)} ${p.operator}${['is empty','is not empty'].includes(p.operator)?'':` “${p.value}”`}`:'All records'}</td><td className='px-4 py-3 text-slate-700'>{p.createdBy||'—'}</td><td className='px-4 py-3 text-slate-600'>{ago(r.updated_at)}</td></tr>;})}</tbody></table></div>}</Card>
  {form&&<DatasetForm onClose={()=>setForm(false)} onSaved={()=>{setForm(false);data.reload();}}/>}
  {open&&<DatasetView ds={open} onClose={()=>setOpen(null)} onDeleted={()=>{setOpen(null);data.reload();}}/>}</div>;
}

export default function DataHubPage(){
 const router=useRouter();const sp=useSearchParams();
 const raw=String(sp.get('tab')||'');const legacy=raw==='duplicates';
 const tab=legacy?'quality':[...TABS.map(t=>t.key),'imports'].includes(raw)?raw:'overview';
 const section=legacy?'duplicates':SECTIONS.some(s=>s.key===sp.get('section'))?String(sp.get('section')):'checks';const check=String(sp.get('check')||'');
 const nav=useCallback((t:string,s?:string,c?:string)=>router.replace(`/data-hub?tab=${t}${s?`&section=${s}`:''}${c?`&check=${encodeURIComponent(c)}`:''}`),[router]);
 return <div className='-mt-1'>
  <div className='border-b border-slate-200'><h1 className='text-[20px] font-semibold text-slate-900'>Data Hub</h1>
   <div className='mt-3 flex items-end justify-between gap-4'><nav className='flex gap-7' role='tablist' aria-label='Data Hub'>{TABS.map(t=><button key={t.key} role='tab' aria-selected={tab===t.key} type='button' onClick={()=>nav(t.key)} className={`-mb-px border-b-2 pb-3 text-[15px] ${tab===t.key?'border-slate-900 font-semibold text-slate-900':'border-transparent text-slate-600 hover:text-slate-900'}`}>{t.label}</button>)}</nav>
    <button type='button' onClick={()=>nav('imports')} className={`-mb-px border-b-2 pb-3 text-[15px] ${tab==='imports'?'border-slate-900 font-semibold text-slate-900':'border-transparent text-slate-600 hover:text-slate-900'}`}>Imports</button></div></div>
  <div className='mt-6'>
   {tab==='quality'&&<div className='mb-6 inline-flex max-w-full overflow-x-auto rounded-xl bg-slate-100 p-1'>{SECTIONS.map(s=><button key={s.key} type='button' onClick={()=>nav('quality',s.key)} className={`whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[14px] ${section===s.key?'bg-white font-semibold text-slate-900 shadow-sm':'text-slate-600 hover:text-slate-900'}`}>{s.label}</button>)}</div>}
   {tab==='overview'?<Overview go={t=>nav(t)}/>:tab==='sync'?<DataSync/>:tab==='studio'?<Studio go={t=>nav(t)}/>:tab==='imports'?<ImportsPage/>:
    section==='duplicates'?<Duplicates/>:<Checks key={section} mode={section as 'checks'|'formatting'} checkKey={check} setCheck={k=>nav('quality',section,k)}/>}</div></div>;
}
