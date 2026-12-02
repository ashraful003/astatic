'use client';
// Patient card (Pabau "client card"): profile on the left (Personal / Relationships / Medical),
// sections across the top (Summary, Appointments, Chart, Financials, Communications, More) and a
// Summary of widgets the user can arrange and switch on or off (kept in their preferences).
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {useRouter} from 'next/navigation';
import {Package,AlertTriangle,ArrowDown,ArrowUp,Bell,CalendarDays,CalendarPlus,ChevronDown,ChevronLeft,ChevronRight,ClipboardList,Copy,ExternalLink,FileText,GripVertical,HeartPulse,LayoutGrid,Leaf,Mail,MessageSquare,Minimize2,MoreHorizontal,Pencil,PhoneCall,Plus,Receipt,Send,ShieldCheck,SlidersHorizontal,Sparkles,StickyNote,Stethoscope,User,Users,X} from 'lucide-react';
import {useAuth} from '../AuthProvider';
import {useMeta} from '@/lib/meta';
import {api} from '@/lib/api';
import {money,fmtDate,pretty,tone} from '@/lib/format';
import {Check} from 'lucide-react';
import RxModal from '../RxModal';
import AppointmentTimeline from './AppointmentTimeline';
import {useOrg} from '@/lib/org';
import {useToast} from '../ui';

type Any=Record<string,any>;
type Card={patient:Any;appointments:Any[]|null;invoices:Any[]|null;encounters:Any[]|null;prescriptions:Any[]|null;treatmentplans:Any[]|null;customerpackages:Any[]|null;payments:Any[]|null;packageledger?:Any[]|null;notes?:{at:string;by:string;text:string}[];communications?:Any[]};
type Tab='summary'|'appointments'|'prescriptions'|'services'|'packages'|'financials'|'communications';
type Widget='aan'|'stats'|'upcoming'|'rx'|'services'|'invoices';
const WIDGETS:[Widget,string][]=[['aan','Alerts, Allergies & Notes'],['stats','Appointments & Financials'],['upcoming','Upcoming appointments'],['rx','Last prescription'],['services','Services'],['invoices','Recent invoices']];
const NOTE_ROLES=['doctor','clinic_admin','nurse','therapist','branch_manager','super_admin'];

const n=(v:any)=>Number(v)||0;
const initials=(s:string)=>String(s||'?').replace(/^dr\.?\s+/i,'').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const ageOf=(p:Any)=>{const d=String(p.dateOfBirth||'').slice(0,10);if(d){const b=new Date(d+'T00:00');if(!isNaN(+b))return Math.floor((Date.now()-+b)/31557600000);}return p.age!==''&&p.age!=null?Number(p.age):null;};
const lines=(s:any)=>String(s||'').split(/\n|;/).map(x=>x.trim()).filter(Boolean);
const Chip=({s}:{s:string})=>{const t=tone(s);return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11.5px] font-medium capitalize ${t==='good'?'bg-green-50 text-green-700':t==='bad'?'bg-red-50 text-red-700':t==='warn'?'bg-amber-50 text-amber-800':'bg-slate-100 text-slate-700'}`}>{pretty(s)}</span>;};
const Empty=({text}:{text:string})=><p className='rounded-2xl border border-dashed border-slate-200 py-10 text-center text-sm text-muted'>{text}</p>;
const Stat=({v,l,c}:{v:React.ReactNode;l:string;c?:string})=><div className='min-w-[96px]'><p className='text-[26px] font-semibold leading-none tabular-nums text-slate-900' style={{color:c}}>{v}</p><p className='mt-1.5 text-[12.5px] text-slate-600'>{l}</p></div>;

export default function PatientCard({name,id,initialTab='summary',onClose,onEdit,onSale,onRaiseInvoice,onRebookAppt}:{name?:string;id?:string;initialTab?:Tab;onClose:()=>void;onEdit?:()=>void;onSale?:()=>void;onRaiseInvoice?:(list:Any[])=>void;onRebookAppt?:(a:Any)=>void}){
 const org=useOrg();
 const router=useRouter();const {user,savePrefs}=useAuth();const meta=useMeta();const toast=useToast();const [menu,setMenu]=useState(false);
 const [d,setD]=useState<Card|null>(null);const [err,setErr]=useState('');const [tab,setTab]=useState<Tab>(initialTab);
 const [fin,setFin]=useState<'invoices'|'payments'>('invoices');const [invF,setInvF]=useState<'all'|'open'|'closed'>('all');const [rx,setRx]=useState('');
 const [side,setSide]=useState<'personal'|'relationships'|'medical'>('personal');const [panel,setPanel]=useState(true);const [detailsOpen,setDetailsOpen]=useState(true);
 const [drop,setDrop]=useState<''|'chart'|'more'|'actions'>('');const [arrange,setArrange]=useState(false);const [config,setConfig]=useState(false);
 const [adding,setAdding]=useState<{kind:'alerts'|'allergies'|'notes';text:string}|null>(null);const [busy,setBusy]=useState(false);
 const load=useCallback(()=>{const q=id?`id=${encodeURIComponent(id)}`:`name=${encodeURIComponent(name||'')}`;return api<Card>(`/modules/patients/card?${q}`).then(setD).catch(e=>setErr(e.message));},[id,name]);
 useEffect(()=>{load();},[load]);
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!rx&&!adding&&!config&&!drop)onClose();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[onClose,rx,adding,config,drop]);
 useEffect(()=>{if(!drop&&!menu)return;const c=()=>{setDrop('');setMenu(false);};window.addEventListener('click',c);return()=>window.removeEventListener('click',c);},[drop,menu]);

 const now=new Date().toISOString().slice(0,16);
 const ap=useMemo(()=>[...(d?.appointments||[])].sort((a,b)=>String(b.dateTime).localeCompare(String(a.dateTime))),[d]);
 const upcoming=ap.filter(a=>String(a.dateTime)>=now&&!['cancelled','no_show','completed'].includes(a.status)).reverse();
 const past=ap.filter(a=>!upcoming.includes(a));
 const lastVisit=past.find(a=>['completed','follow_up','checked_in','in_progress'].includes(a.status))||(d?.encounters||[]).slice().sort((a,b)=>String(b.visitDate).localeCompare(String(a.visitDate)))[0];
 const sinceLast=lastVisit?Math.max(0,Math.floor((Date.now()-Date.parse(String(lastVisit.dateTime||lastVisit.visitDate)))/864e5)):null;
 const inv=(d?.invoices||[]).filter(i=>!['cancelled'].includes(i.status));
 const invoiced=inv.filter(i=>i.status!=='draft').reduce((s,i)=>s+n(i.total),0);
 const outstanding=inv.filter(i=>!['draft','refunded'].includes(i.status)).reduce((s,i)=>s+n(i.balance),0);
 const paid=inv.reduce((s,i)=>s+n(i.paid),0);
 const visits=useMemo(()=>{const by=new Map<string,Any[]>();for(const m of d?.prescriptions||[])if(m.status!=='cancelled'&&m.encounter)by.set(m.encounter,[...(by.get(m.encounter)||[]),m]);
  return (d?.encounters||[]).map((e):Any=>({...e,meds:(by.get(e.id)||[]).sort((x,y)=>n(x.lineNo)-n(y.lineNo))})).sort((a,b)=>String(b.visitDate||b.created_at).localeCompare(String(a.visitDate||a.created_at)));},[d]);
 const rxVisits=visits.filter(v=>v.meds.length||(v.diagnosis&&v.diagnosis!=='Not recorded'));
 const services=[...(d?.treatmentplans||[]),...(d?.customerpackages||[])];
 const pkgs=(d?.customerpackages||[]);const [pkgF,setPkgF]=useState<'active'|'expired'>('active');const [usage,setUsage]=useState<Any|null>(null);
 const pkgDone=(c:Any)=>['expired','completed','cancelled','refunded'].includes(c.status);
 const p=d?.patient||{};const age=ageOf(p);const nm=String(p.name||name||'');
 const comms=d?.communications||[];const notes=d?.notes||[];
 const openInv=(i:Any)=>router.push(`/module/invoices/invoice-list?q=${encodeURIComponent(String(i.invoiceNo||''))}`);
 const canEditPt=meta.can('patients','edit')&&user?.role!=='doctor'&&!!p.id;const canNote=!!p.id&&NOTE_ROLES.includes(String(user?.role));

 // widgets: order and which are shown live in the user's preferences
 const prefs=(user?.preferences?.cardWidgets||{}) as {order?:Widget[];hidden?:Widget[]};
 const order:Widget[]=[...(prefs.order||[]).filter(w=>WIDGETS.some(x=>x[0]===w)),...WIDGETS.map(x=>x[0]).filter(w=>!(prefs.order||[]).includes(w))];
 const hidden=new Set(prefs.hidden||[]);
 const saveWidgets=(o:Widget[],h:Set<Widget>)=>savePrefs({cardWidgets:{order:o,hidden:[...h]}});
 const move=(w:Widget,dir:-1|1)=>{const o=[...order];const i=o.indexOf(w);const j=i+dir;if(j<0||j>=o.length)return;[o[i],o[j]]=[o[j],o[i]];saveWidgets(o,hidden);};

 const addItem=async()=>{if(!adding||!p.id)return;const text=adding.text.trim();if(!text)return;setBusy(true);
  try{if(adding.kind==='notes')await api(`/modules/patients/${p.id}/actions/add_note`,{method:'POST',body:JSON.stringify({note:text})});
   else await api(`/modules/patients/${p.id}`,{method:'PATCH',body:JSON.stringify({[adding.kind]:[...lines(p[adding.kind]),text].join('\n')})});
   setAdding(null);await load();toast.push('ok',adding.kind==='notes'?'Note added':adding.kind==='alerts'?'Alert added':'Allergy added');}
  catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const removeItem=async(kind:'alerts'|'allergies',i:number)=>{if(!p.id)return;setBusy(true);
  try{await api(`/modules/patients/${p.id}`,{method:'PATCH',body:JSON.stringify({[kind]:lines(p[kind]).filter((_,k)=>k!==i).join('\n')})});await load();toast.push('ok','Removed');}
  catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};

 const goTo=(u:string)=>{setMenu(false);setDrop('');onClose();router.push(u);};const pre=(o:Record<string,any>)=>encodeURIComponent(JSON.stringify(o));
 const createItems:[boolean,React.ReactNode,string,string,()=>void][]=[
  [meta.can('appointments','create'),<CalendarPlus key='a' size={16}/>,'Appointment','Book a visit for this patient',()=>goTo(`/module/appointments/appointment-list?new=1&prefill=${pre({customer:nm,patient:nm,patientId:p.patientCode||'',phone:p.phone||'',email:p.email||'',age:ageOf(p)??''})}`)],
  [meta.can('invoices','create'),<Receipt key='b' size={16}/>,'Sale','Raise an invoice and take a payment',onSale?()=>{setMenu(false);setDrop('');onSale();}:()=>goTo(`/module/invoices/invoice-list`)],
  [user?.role==='doctor',<Stethoscope key='c' size={16}/>,'Prescription','Write a prescription',()=>goTo(`/module/prescription/write?patient=${encodeURIComponent(p.patientCode||nm)}`)],
  [meta.can('treatmentplans','create'),<ClipboardList key='d' size={16}/>,'Treatment plan','Plan a course of sessions',()=>goTo(`/module/encounters/treatment-plan?new=1&prefill=${pre({patient:nm})}`)]];
 const shown=createItems.filter(x=>x[0]);
 const chartCount=(d?.prescriptions===null?0:rxVisits.length)+(d?.treatmentplans||[]).length;

 const apRow=(a:Any)=><li key={a.id} className='flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-3'>
  <div className='w-[150px]'><p className='text-[14px] font-medium text-slate-900'>{fmtDate(String(a.dateTime||'').slice(0,10))}</p><p className='text-[12.5px] text-muted'>{String(a.dateTime||'').slice(11,16)}{a.duration?` · ${a.duration} min`:''}</p></div>
  <div className='min-w-[180px] flex-1'><p className='text-[14px] text-slate-900'>{a.service||'Consultation'}</p><p className='text-[12.5px] text-muted'>{a.doctor||'—'}</p></div><Chip s={a.status}/></li>;
 const tabBtn=(k:Tab|'chart'|'more',label:string,I:React.ComponentType<{size?:number}>,count:React.ReactNode,on:boolean,onClick:(e:React.MouseEvent)=>void,caret=false)=><button key={k} type='button' onClick={onClick} aria-current={on?'page':undefined} aria-haspopup={caret?'menu':undefined}
  className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[14px] font-medium transition ${on?'bg-[#1976D2] text-white shadow-sm':'text-slate-700 hover:bg-slate-100'}`}><I size={16}/>{label}{count!==null&&count!==undefined&&<span className={`rounded-full px-2 py-0.5 text-[11.5px] ${on?'bg-white/20':'bg-slate-100 text-slate-600'}`}>{count}</span>}{caret&&<ChevronDown size={14}/>}</button>;
 const createMenu=(cls:string)=><div role='menu' onClick={e=>e.stopPropagation()} className={`absolute z-30 w-[280px] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl ${cls}`}>{shown.map(([,ic,l,h,fn])=><button key={l} type='button' role='menuitem' onClick={fn} className='flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-slate-50'><span className='mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#E3F2FD] text-[#1565C0]'>{ic}</span><span><span className='block text-[14px] font-medium text-slate-900'>{l}</span><span className='block text-[12px] text-muted'>{h}</span></span></button>)}</div>;

 const col=(kind:'alerts'|'allergies'|'notes',label:string,list:{text:string;sub?:string}[],I:React.ComponentType<{size?:number}>,emptyT:string,emptyS:string,can:boolean)=><div className='min-w-0 flex-1'>
  <div className='mb-2 flex items-center justify-between'><p className='text-[12px] font-semibold uppercase tracking-[.12em] text-slate-700'>{label} <span className='ml-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500'>{list.length}</span></p>{can&&<button type='button' aria-label={`Add ${label.toLowerCase()}`} onClick={()=>setAdding({kind,text:''})} className='grid h-7 w-7 place-items-center rounded-full text-slate-500 hover:bg-slate-100'><Plus size={16}/></button>}</div>
  <div className='min-h-[150px] rounded-xl border border-slate-100 bg-[#FAFBFC] p-3'>
   {adding?.kind===kind&&<form onSubmit={e=>{e.preventDefault();addItem();}} className='mb-2 space-y-2'><textarea autoFocus rows={2} aria-label={`New ${label.toLowerCase()}`} value={adding.text} onChange={e=>setAdding({kind,text:e.target.value})} className='w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[13.5px] outline-none focus:border-[#1976D2]' placeholder={kind==='notes'?'Write a note for the team…':kind==='alerts'?'e.g. Prefers female doctor':'e.g. Penicillin'}/><div className='flex justify-end gap-1.5'><button type='button' onClick={()=>setAdding(null)} className='rounded-lg px-3 py-1.5 text-[13px] text-slate-600 hover:bg-slate-100'>Cancel</button><button type='submit' disabled={busy||!adding.text.trim()} className='rounded-lg bg-[#1976D2] px-3 py-1.5 text-[13px] font-semibold text-white disabled:opacity-50'>{busy?'Saving…':'Add'}</button></div></form>}
   {list.length?<ul className='space-y-1.5'>{list.map((x,i)=><li key={i} className={`group flex items-start gap-2 rounded-lg px-2.5 py-2 text-[13.5px] ${kind==='alerts'?'bg-amber-50 text-amber-900':kind==='allergies'?'bg-red-50 text-red-800':'bg-white text-slate-800 ring-1 ring-slate-100'}`}><span className='min-w-0 flex-1 whitespace-pre-wrap'>{x.text}{x.sub&&<span className='mt-0.5 block text-[11.5px] text-slate-500'>{x.sub}</span>}</span>{kind!=='notes'&&can&&<button type='button' aria-label={`Remove ${x.text}`} onClick={()=>removeItem(kind,i)} className='opacity-0 transition group-hover:opacity-100 focus:opacity-100'><X size={14}/></button>}</li>)}</ul>
   :adding?.kind!==kind&&<div className='grid place-items-center py-5 text-center'><span className='grid h-11 w-11 place-items-center rounded-full bg-white text-slate-500 ring-1 ring-slate-200'><I size={19}/></span><p className='mt-2 text-[14px] font-semibold text-slate-800'>{emptyT}</p><p className='mt-1 max-w-[220px] text-[12.5px] text-slate-500'>{emptyS}</p></div>}
  </div></div>;

 const widget=(w:Widget)=>{const box=(title:React.ReactNode,body:React.ReactNode,extra?:React.ReactNode,full?:boolean)=><div key={w} className={`relative rounded-2xl border border-slate-200 bg-white p-4 ${full?'xl:col-span-2':''}`}>
   <div className='mb-3 flex items-center justify-between gap-2'><h3 className='flex items-center gap-2 font-semibold text-slate-900'>{arrange&&<GripVertical size={15} className='text-slate-400'/>}{title}</h3><div className='flex items-center gap-1'>{extra}{arrange&&<><button type='button' aria-label='Move up' onClick={()=>move(w,-1)} className='grid h-7 w-7 place-items-center rounded-lg border border-slate-200 hover:bg-slate-50'><ArrowUp size={14}/></button><button type='button' aria-label='Move down' onClick={()=>move(w,1)} className='grid h-7 w-7 place-items-center rounded-lg border border-slate-200 hover:bg-slate-50'><ArrowDown size={14}/></button></>}</div></div>{body}</div>;
  if(!d)return null;
  if(w==='aan')return box(<><AlertTriangle size={17} className='text-slate-600'/>Alerts, Allergies &amp; Notes</>,<div className='flex flex-col gap-4 md:flex-row'>
    {col('alerts','Alerts',lines(p.alerts).map(t=>({text:t})),ShieldCheck,'No alerts','You’re all caught up — nothing flagged for this client.',canEditPt)}
    {col('allergies','Allergies',lines(p.allergies).map(t=>({text:t})),Leaf,'No allergies on file','No known allergies recorded for this client yet.',canEditPt)}
    {col('notes','Notes',notes.map(x=>({text:x.text,sub:`${String(x.by||'').split('@')[0]} · ${new Date(x.at).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}`})),StickyNote,'No notes on file','Add a note to keep the team in the loop.',canNote)}</div>,undefined,true);
  if(w==='stats')return box(<>Overview</>,<div className='flex flex-wrap gap-6'>
    <div className='flex-1'><p className='mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[.14em] text-slate-600'><span className='h-2 w-2 rounded-full bg-[#1976D2]'/>Appointments</p><div className='flex flex-wrap gap-6'><Stat v={ap.length} l='Total bookings'/><Stat v={upcoming.length} l='Upcoming' c='#1976D2'/><Stat v={ap.filter(a=>a.status==='no_show').length} l='No-shows'/><Stat v={sinceLast??'—'} l='Days since last visit'/></div></div>
    {d.invoices!==null&&<div className='flex-1 border-slate-100 md:border-l md:pl-6'><p className='mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[.14em] text-slate-600'><span className='h-2 w-2 rounded-full bg-[#2F9E78]'/>Financials</p><div className='flex flex-wrap gap-6'><Stat v={money(outstanding)} l='Outstanding' c={outstanding>0?'#C53030':undefined}/><Stat v={money(invoiced)} l='Total invoiced'/><Stat v={money(paid)} l='Paid'/></div></div>}</div>,<button type='button' aria-label='Open appointments' onClick={()=>setTab('appointments')} className='grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100'><CalendarDays size={16}/></button>,true);
  if(w==='upcoming')return box(<>Upcoming appointments</>,upcoming.length?<ul className='-mx-4 divide-y divide-slate-100'>{upcoming.slice(0,3).map(apRow)}</ul>:<p className='py-4 text-sm text-muted'>Nothing booked ahead.</p>,<button className='text-[13px] text-[#1976D2] hover:underline' onClick={()=>setTab('appointments')}>All</button>);
  if(w==='rx')return box(<>Last prescription</>,d.prescriptions===null?<p className='text-sm text-muted'>Your role cannot see prescriptions.</p>:rxVisits[0]?<button type='button' onClick={()=>setRx(rxVisits[0].id)} className='w-full rounded-xl p-2 text-left hover:bg-slate-50'><p className='text-[14px] font-medium'>{fmtDate(String(rxVisits[0].visitDate||'').slice(0,10))} · {rxVisits[0].doctor}</p><p className='text-[13px] text-slate-700'>{rxVisits[0].diagnosis&&rxVisits[0].diagnosis!=='Not recorded'?rxVisits[0].diagnosis:''}</p><p className='truncate text-[12.5px] text-muted'>{rxVisits[0].meds.map((m:Any)=>m.medicine).join(', ')||'No medicines'}</p></button>:<p className='text-sm text-muted'>No prescription yet.</p>,rxVisits.length>0?<button className='text-[13px] text-[#1976D2] hover:underline' onClick={()=>setTab('prescriptions')}>All</button>:undefined);
  if(w==='services')return box(<>Services</>,services.length?<ul className='space-y-1.5 text-[13.5px]'>{services.slice(0,4).map(s=><li key={s.id} className='flex justify-between gap-3'><span>{s.procedure||s.package}</span><Chip s={s.status}/></li>)}</ul>:<p className='text-sm text-muted'>No treatment plan or package yet.</p>,<button className='text-[13px] text-[#1976D2] hover:underline' onClick={()=>setTab('services')}>All</button>);
  return box(<>Recent invoices</>,d.invoices===null?<p className='text-sm text-muted'>Your role cannot see invoices.</p>:inv.length?<ul className='space-y-1.5 text-[13.5px]'>{inv.slice(0,4).map(i=><li key={i.id} className='flex justify-between gap-3'><button className='text-[#1976D2] hover:underline' onClick={()=>openInv(i)}>{i.invoiceNo}</button><span className='tabular-nums'>{money(i.total)}</span><Chip s={i.status}/></li>)}</ul>:<p className='text-sm text-muted'>No invoice yet.</p>,inv.length>0?<button className='text-[13px] text-[#1976D2] hover:underline' onClick={()=>setTab('financials')}>All</button>:undefined);};

 const detailRows:[string,React.ReactNode][]=side==='personal'?[
   ['Client ID',p.patientCode&&<span className='flex items-center gap-2'><span>{p.patientCode}</span><button type='button' onClick={()=>{void navigator.clipboard?.writeText(String(p.patientCode));toast.push('ok','Client ID copied');}} className='inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[12px] font-medium text-slate-700 hover:bg-slate-200'><Copy size={12}/> Copy</button></span>],
   ['Referred by',p.leadSource],['Gender',p.gender],['Date of birth',p.dateOfBirth&&`${fmtDate(p.dateOfBirth)}${age!=null?` (${age} years)`:''}`],['Age',!p.dateOfBirth&&age!=null?`${age} years`:''],
   ['Mobile',p.phone&&<a className='text-[#1976D2] hover:underline' href={`tel:${p.phone}`}>{p.phone}</a>],['Email',p.email&&<a className='break-all text-[#1976D2] hover:underline' href={`mailto:${p.email}`}>{p.email}</a>],
   ['Address',p.address],['Registered',p.registeredAt&&fmtDate(String(p.registeredAt).slice(0,10))]]
  :side==='relationships'?[['Emergency contact',p.emergencyContact],['Assigned doctor',p.assignedDoctor],['Referred by',p.leadSource],['Lead',p.leadCode],['Interested in',Array.isArray(p.interestedService)?p.interestedService.join(', '):p.interestedService]]
  :[['Blood group',p.bloodGroup],['Allergies',lines(p.allergies).join(', ')],['Alerts',lines(p.alerts).join(', ')],['Medical history',p.medicalHistory&&<span className='whitespace-pre-wrap'>{p.medicalHistory}</span>]];
 const shownRows=detailRows.filter(([,v])=>v);

 return <div className='fixed inset-0 z-[70] flex bg-slate-900/30' role='dialog' aria-modal='true' aria-label={`Patient card — ${nm}`}>
  <div className='relative m-0 flex h-full w-full overflow-hidden bg-[#F4F7FA] md:m-4 md:ml-16 md:h-[calc(100%-2rem)] md:rounded-3xl md:shadow-2xl'>
   {panel&&<aside className='hidden w-[310px] shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white lg:flex' aria-label='Client profile'>
    <div className='flex items-center justify-between px-5 pt-4'><button type='button' onClick={onClose} className='inline-flex items-center gap-1 text-[14px] font-semibold text-slate-800 hover:text-[#1976D2]'><ChevronLeft size={16}/> Clients</button>
     <div className='relative'><button type='button' aria-haspopup='menu' aria-expanded={drop==='actions'} onClick={e=>{e.stopPropagation();setDrop(x=>x==='actions'?'':'actions');}} className='inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[14px] font-medium text-slate-700 hover:bg-slate-100'>Actions <ChevronDown size={14}/></button>
      {drop==='actions'&&<div role='menu' onClick={e=>e.stopPropagation()} className='absolute right-0 top-full z-30 mt-1 w-56 rounded-xl border border-slate-200 bg-white py-1 shadow-xl'>
       {onEdit&&<button type='button' role='menuitem' onClick={()=>{setDrop('');onEdit();}} className='flex w-full items-center gap-2.5 px-3 py-2 text-left text-[14px] hover:bg-slate-50'><Pencil size={15}/> Edit details</button>}
       {shown.map(([,ic,l,,fn])=><button key={l} type='button' role='menuitem' onClick={fn} className='flex w-full items-center gap-2.5 px-3 py-2 text-left text-[14px] hover:bg-slate-50'>{ic} New {l.toLowerCase()}</button>)}
       {!onEdit&&!shown.length&&<p className='px-3 py-2 text-[13px] text-muted'>Nothing you can do here.</p>}</div>}</div></div>
    <nav className='mt-3 flex gap-1 border-b border-slate-200 px-4' aria-label='Profile sections'>{([['personal','Personal',User],['relationships','Relationships',Users],['medical','Medical',HeartPulse]] as const).map(([k,l,I])=><button key={k} type='button' aria-current={side===k?'page':undefined} onClick={()=>setSide(k)} className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-2.5 py-2.5 text-[13.5px] font-medium ${side===k?'border-[#1976D2] text-[#1976D2]':'border-transparent text-slate-600 hover:text-slate-900'}`}><I size={14}/>{l}</button>)}</nav>
    <div className='flex items-center justify-between px-5 pt-3 text-slate-500'><button type='button' aria-label='Summary' title='Summary' onClick={()=>setTab('summary')} className='inline-flex items-center gap-0.5 rounded-lg p-1.5 hover:bg-slate-100'><LayoutGrid size={16}/><ChevronDown size={12}/></button>
     <div className='flex items-center gap-1'>{p.phone&&<a href={`tel:${p.phone}`} aria-label='Call' title='Call' className='rounded-lg p-1.5 hover:bg-slate-100'><PhoneCall size={16}/></a>}{p.email&&<a href={`mailto:${p.email}`} aria-label='Email' title='Email' className='rounded-lg p-1.5 hover:bg-slate-100'><Mail size={16}/></a>}<button type='button' aria-label='Communications' title='Communications' onClick={()=>setTab('communications')} className='rounded-lg p-1.5 hover:bg-slate-100'><MessageSquare size={16}/></button><button type='button' aria-label='Alerts' title='Alerts' onClick={()=>setTab('summary')} className='relative rounded-lg p-1.5 hover:bg-slate-100'><Bell size={16}/>{lines(p.alerts).length>0&&<span className='absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-red-500'/>}</button></div></div>
    <div className='px-5 pb-4 pt-2 text-center'>
     <div className='relative mx-auto grid h-[118px] w-[118px] place-items-center rounded-full bg-[#28393F] text-[38px] font-semibold text-white'>{initials(nm)}<span className='absolute right-1 top-3 h-4 w-4 rounded-full bg-[#29B1DF] ring-[3px] ring-white'/><span className='absolute bottom-3 right-0 grid h-6 w-6 place-items-center rounded-full bg-white text-[#29B1DF] ring-1 ring-slate-200'><FileText size={12}/></span></div>
     <p className='mt-3 text-[18px] font-semibold text-slate-900'>{nm}</p>
     <p className='mt-1 text-[12.5px] text-slate-500'>{[p.gender,p.patientCode&&`ID ${p.patientCode}`].filter(Boolean).join(' · ')}</p>
     <p className='mt-1 inline-flex items-center gap-1.5 text-[13px] font-medium capitalize text-slate-700'><span className={`h-2 w-2 rounded-full ${(p.status||'active')==='active'?'bg-green-500':'bg-slate-400'}`}/>{pretty(p.status||'active')}</p>
    </div>
    <div className='border-t border-slate-100 px-5 py-4'>
     <div className='mb-3 flex items-center justify-between'><button type='button' aria-expanded={detailsOpen} onClick={()=>setDetailsOpen(v=>!v)} className='inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[.14em] text-slate-700'><ChevronDown size={14} className={detailsOpen?'':'-rotate-90'}/>{side==='personal'?'Details':side==='relationships'?'Relationships':'Medical'}</button>
      {onEdit&&<button type='button' aria-label='Edit details' title='Edit details' onClick={onEdit} className='rounded-lg p-1.5 text-slate-500 hover:bg-slate-100'><Pencil size={16}/></button>}</div>
     {detailsOpen&&(shownRows.length?<dl className='space-y-3.5 text-[14px]'>{shownRows.map(([k,v])=><div key={k}><dt className='text-[12px] text-slate-500'>{k}</dt><dd className='mt-0.5 text-slate-900'>{v}</dd></div>)}</dl>:<p className='text-[13px] text-slate-500'>Nothing recorded yet.</p>)}
    </div>
   </aside>}

   <section className='relative flex min-w-0 flex-1 flex-col'>
    <header className='flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-3'>
     <button type='button' aria-label={panel?'Hide profile':'Show profile'} title={panel?'Hide profile':'Show profile'} onClick={()=>setPanel(v=>!v)} className='hidden h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 lg:grid'>{panel?<ChevronLeft size={17}/>:<ChevronRight size={17}/>}</button>
     <nav aria-label='Patient card sections' className='flex flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'>
      {tabBtn('summary','Summary',LayoutGrid,null,tab==='summary',()=>setTab('summary'))}
      {tabBtn('appointments','Appointments',CalendarDays,ap.length,tab==='appointments',()=>setTab('appointments'))}
      <div className='relative'>{tabBtn('chart','Chart',Stethoscope,chartCount,tab==='prescriptions'||tab==='services',e=>{e.stopPropagation();setDrop(x=>x==='chart'?'':'chart');},true)}</div>
      {tabBtn('financials','Financials',Receipt,d?.invoices===null?null:<>{money(outstanding)}<span className='ml-1 opacity-70'>· {inv.length}</span></>,tab==='financials',()=>setTab('financials'))}
      {tabBtn('communications','Communications',MessageSquare,comms.length,tab==='communications',()=>setTab('communications'))}
      <div className='relative'>{tabBtn('more','More',MoreHorizontal,pkgs.length,tab==='packages',e=>{e.stopPropagation();setDrop(x=>x==='more'?'':'more');},true)}</div>
     </nav>
     <button type='button' onClick={onClose} aria-label='Close patient card' className='icon-btn md:hidden'><X size={18}/></button>
    </header>
    {(drop==='chart'||drop==='more')&&<div role='menu' onClick={e=>e.stopPropagation()} className='absolute left-1/3 top-14 z-30 w-56 rounded-xl border border-slate-200 bg-white py-1 shadow-xl'>
     {drop==='chart'?<><button type='button' role='menuitem' onClick={()=>{setTab('prescriptions');setDrop('');}} className='flex w-full items-center justify-between px-3 py-2 text-left text-[14px] hover:bg-slate-50'><span className='inline-flex items-center gap-2'><ClipboardList size={15}/> Prescriptions</span><span className='text-[12px] text-slate-500'>{d?.prescriptions===null?'—':rxVisits.length}</span></button>
      <button type='button' role='menuitem' onClick={()=>{setTab('services');setDrop('');}} className='flex w-full items-center justify-between px-3 py-2 text-left text-[14px] hover:bg-slate-50'><span className='inline-flex items-center gap-2'><Sparkles size={15}/> Treatments</span><span className='text-[12px] text-slate-500'>{(d?.treatmentplans||[]).length}</span></button></>
     :<button type='button' role='menuitem' onClick={()=>{setTab('packages');setDrop('');}} className='flex w-full items-center justify-between px-3 py-2 text-left text-[14px] hover:bg-slate-50'><span className='inline-flex items-center gap-2'><Package size={15}/> Packages</span><span className='text-[12px] text-slate-500'>{pkgs.length}</span></button>}</div>}
    <div className='flex-1 overflow-y-auto p-4 md:p-6'>
     <div className='mb-4 lg:hidden'><p className='text-[18px] font-semibold'>{nm}</p><p className='text-[12.5px] text-muted'>{[p.patientCode,p.phone].filter(Boolean).join(' · ')}</p></div>
     {err?<p role='alert' className='rounded-lg bg-red-50 p-3 text-sm text-red-700'>{err}</p>:!d?<div className='grid gap-4 md:grid-cols-2'>{[0,1,2,3].map(i=><div key={i} className='h-40 animate-pulse rounded-2xl bg-white'/>)}</div>
     :tab==='summary'?<div className='space-y-4'>
       <div className='relative flex flex-wrap justify-end gap-2'>
        <button type='button' aria-pressed={arrange} onClick={()=>setArrange(v=>!v)} className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13.5px] font-medium ${arrange?'border-[#1976D2] bg-[#EEF5FD] text-[#1976D2]':'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}><GripVertical size={14}/>{arrange?'Done':'Arrange'}</button>
        <button type='button' aria-expanded={config} onClick={()=>setConfig(v=>!v)} className='inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-[13.5px] font-medium text-slate-700 hover:bg-slate-50'><SlidersHorizontal size={14}/> Configure widgets</button>
        {config&&<div className='absolute right-0 top-full z-20 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl' role='dialog' aria-label='Configure widgets'><p className='mb-2 text-[12px] font-semibold uppercase tracking-wider text-slate-500'>Show on Summary</p>
         {WIDGETS.map(([k,l])=><label key={k} className='flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-[14px] hover:bg-slate-50'><input type='checkbox' className='h-4 w-4 accent-[#1976D2]' checked={!hidden.has(k)} onChange={()=>{const h=new Set(hidden);h.has(k)?h.delete(k):h.add(k);saveWidgets(order,h);}}/>{l}</label>)}
         <div className='mt-2 flex justify-between'><button type='button' onClick={()=>saveWidgets(WIDGETS.map(x=>x[0]),new Set())} className='text-[13px] text-[#1976D2] hover:underline'>Reset layout</button><button type='button' onClick={()=>setConfig(false)} className='rounded-lg bg-[#1976D2] px-3 py-1 text-[13px] font-semibold text-white'>Done</button></div></div>}
       </div>
       <div className='grid gap-4 xl:grid-cols-2'>{order.filter(w=>!hidden.has(w)).map(widget)}</div>
       {order.every(w=>hidden.has(w))&&<Empty text='All widgets are switched off. Use Configure widgets to show some.'/>}
      </div>
     :tab==='communications'?(!comms.length?<Empty text='No messages, calls or reminders recorded for this patient yet.'/>
      :<ul className='divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white'>{comms.map(c=>{const I=c.kind==='call'?PhoneCall:c.kind==='sent'?Send:MessageSquare;return <li key={c.kind+c.id} className='flex items-start gap-3 px-4 py-3.5'>
        <span className='mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#EEF5FD] text-[#1E6FB8]'><I size={16}/></span>
        <div className='min-w-0 flex-1'><p className='flex flex-wrap items-center gap-2 text-[14px] font-medium text-slate-900'>{c.title}<span className='rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600'>{c.channel}</span></p>{c.text&&<p className='mt-0.5 line-clamp-2 text-[13px] text-slate-600'>{c.text}</p>}<p className='mt-0.5 text-[12px] text-slate-500'>{c.at?new Date(c.at).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):''}{c.by?` · ${c.by}`:''}</p></div><Chip s={c.status}/></li>;})}</ul>)
     :tab==='appointments'?<AppointmentTimeline appointments={ap} invoices={d.invoices} orgName={org.org_name||'Clinic'} canEdit={meta.can('appointments','edit')} canInvoice={meta.can('invoices','create')} onChanged={load} onRaise={onRaiseInvoice} onRebook={onRebookAppt} onBook={meta.can('appointments','create')?createItems[0][4]:undefined} onTogglePanel={()=>setPanel(v=>!v)}/>
     :tab==='prescriptions'?(d.prescriptions===null?<Empty text='Your role cannot see prescriptions.'/>:!rxVisits.length?<Empty text='No prescription has been written for this patient yet.'/>
      :<ul className='space-y-3'>{rxVisits.map(v=><li key={v.id} className='flex flex-wrap items-center gap-4 rounded-2xl border border-slate-100 bg-white p-4'>
        <div className='w-[120px]'><p className='text-[14px] font-medium'>{fmtDate(String(v.visitDate||'').slice(0,10))}</p><p className='text-[12.5px] text-muted'>{v.doctor}</p></div>
        <div className='min-w-[200px] flex-1'>{v.diagnosis&&v.diagnosis!=='Not recorded'&&<p className='text-[14px] text-slate-900'>{v.diagnosis}</p>}<p className='text-[12.5px] text-muted'>{v.meds.map((m:Any)=>[m.medicine,m.frequency,m.duration].filter(Boolean).join(' · ')).join('  |  ')||'No medicines'}</p></div>
        <button type='button' className='btn-outline' onClick={()=>setRx(v.id)}><FileText size={14}/> View</button></li>)}</ul>)
     :tab==='services'?(!(d.treatmentplans||[]).length?<Empty text='No treatment plan yet.'/>:<div className='space-y-4'>
       {(d.treatmentplans||[]).length>0&&<div className='rounded-2xl border border-slate-100 bg-white'><h3 className='px-4 pt-4 font-semibold'>Treatment plans</h3><ul className='divide-y divide-slate-100'>{(d.treatmentplans||[]).map(t=><li key={t.id} className='flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-3'><div className='min-w-[200px] flex-1'><p className='text-[14px] font-medium'>{t.procedure}</p><p className='text-[12.5px] text-muted'>{[t.doctor,t.frequency,t.followUpDate&&`follow-up ${fmtDate(t.followUpDate)}`].filter(Boolean).join(' · ')}</p></div><p className='text-[13px] tabular-nums'>{n(t.completedSessions)}/{n(t.sessions)||1} sessions</p><Chip s={t.status}/></li>)}</ul></div>}
       </div>)
     :tab==='packages'?(d.customerpackages===null?<Empty text='Your role cannot see packages.'/>:<div className='space-y-4'>
       <div className='flex gap-2'>{(['active','expired'] as const).map(k=>{const c=pkgs.filter(x=>k==='active'?!pkgDone(x):pkgDone(x)).length;return <button key={k} type='button' onClick={()=>setPkgF(k)} className={`rounded-full px-4 py-1.5 text-[14px] font-medium capitalize ${pkgF===k?'bg-[#1976D2] text-white':'bg-white text-slate-700 hover:bg-slate-100'}`}>{k==='active'?'Active':'Finished / expired'} <span className='opacity-70'>({c})</span></button>;})}</div>
       {(()=>{const list=pkgs.filter(x=>pkgF==='active'?!pkgDone(x):pkgDone(x));if(!list.length)return <Empty text={pkgF==='active'?'No active package.':'No finished or expired package.'}/>;
        return <div className='grid gap-4 lg:grid-cols-2'>{list.map(c=>{const tot=n(c.purchased)+n(c.adjustments);const used=n(c.redeemed);const left=Math.max(0,tot-used-n(c.expired)-n(c.refunded));const inv=(d.invoices||[]).find(i=>i.invoiceNo===c.invoiceNo);const each=inv&&tot?n((inv.lines||[]).find((l:Any)=>l.itemType==='package'&&String(l.description).startsWith(String(c.package)))?.unitPrice??inv.total)/tot:null;
         return <button key={c.id} type='button' onClick={()=>setUsage(c)} className='overflow-hidden rounded-2xl border border-slate-100 bg-white text-left shadow-sm transition hover:shadow-md'>
          <div className='flex items-start justify-between gap-3 bg-[#0F2A44] px-4 py-3 text-white'><div className='flex items-center gap-3'><span className='grid h-10 w-10 place-items-center rounded-full border-2 border-white/30 text-[11px] font-semibold'>{used}/{tot}</span><div><p className='text-[11px] opacity-70'>#{String(c.invoiceNo||'')}</p><p className='text-[15px] font-semibold'>{c.package}</p></div></div><span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${c.status==='active'?'bg-[#2F9E78]':c.awaitingPayment?'bg-amber-500':'bg-slate-500'}`}>{c.awaitingPayment?'Awaiting payment':pretty(c.status)}</span></div>
          <div className='p-4'><div className='flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted'><span>Sessions</span><span className='normal-case tracking-normal'>{left} remaining</span></div>
           <div className='mt-2 flex flex-wrap gap-1.5'>{Array.from({length:Math.min(tot,12)}).map((_,i)=><span key={i} className={`grid h-6 w-6 place-items-center rounded-full border ${i<used?'border-[#2F9E78] bg-[#2F9E78] text-white':i===used&&left>0?'border-[#1E9BD7] bg-[#1E9BD7] text-white':'border-slate-300'}`}>{i<used?<Check size={12}/>:null}</span>)}{tot>12&&<span className='text-[12px] text-muted'>+{tot-12}</span>}</div>
           <div className='mt-3 grid grid-cols-3 gap-2 text-[12.5px]'><div><p className='text-muted'>Value each</p><p className='font-medium tabular-nums'>{each!==null?money(each):'—'}</p></div><div><p className='text-muted'>Bought</p><p className='font-medium'>{fmtDate(c.purchaseDate)}</p></div><div><p className='text-muted'>Expires</p><p className='font-medium'>{fmtDate(c.expiryDate)}</p></div></div></div></button>;})}</div>;})()}
      </div>)
     :/* financials */(d.invoices===null?<Empty text='Your role cannot see invoices.'/>:<div className='space-y-4'>
       <div className='flex flex-wrap items-center gap-2'>{(['invoices','payments'] as const).map(k=><button key={k} type='button' onClick={()=>setFin(k)} className={`rounded-full px-4 py-1.5 text-[14px] font-medium capitalize ${fin===k?'bg-[#1976D2] text-white':'bg-white text-slate-700 hover:bg-slate-100'}`}>{k} <span className='opacity-70'>{k==='invoices'?inv.length:(d.payments||[]).length}</span></button>)}
        {fin==='invoices'&&<div className='ml-auto flex gap-1.5'>{(['all','open','closed'] as const).map(k=><button key={k} type='button' onClick={()=>setInvF(k)} className={`rounded-full px-3 py-1 text-[13px] capitalize ${invF===k?'bg-slate-800 text-white':'bg-white text-slate-600 hover:bg-slate-100'}`}>{k}</button>)}</div>}</div>
       {fin==='invoices'?(()=>{const list=inv.filter(i=>invF==='all'||(invF==='open'?n(i.balance)>0||i.status==='draft':n(i.balance)<=0&&i.status!=='draft'));
        return !list.length?<Empty text='No invoices here.'/>:<div className='overflow-x-auto rounded-2xl border border-slate-100 bg-white'><table className='w-full min-w-[640px] text-left text-[13.5px]'><thead><tr className='text-[11.5px] uppercase tracking-wider text-muted'><th className='px-4 py-3'>Invoice</th><th>Items</th><th>Status</th><th className='text-right'>Amount</th><th className='px-4 text-right'>Outstanding</th></tr></thead>
         <tbody>{list.map(i=><tr key={i.id} className='border-t border-slate-100 hover:bg-slate-50'><td className='px-4 py-3'><button className='font-medium text-[#1976D2] hover:underline' onClick={()=>openInv(i)}>{i.invoiceNo}</button><p className='text-[12px] text-muted'>{fmtDate(i.issueDate||String(i.created_at).slice(0,10))}</p></td>
          <td className='max-w-[260px] truncate'>{(i.lines||[]).map((l:Any)=>l.description).join(', ')||'—'}</td><td><Chip s={i.status}/></td><td className='text-right tabular-nums'>{money(i.total)}</td><td className={`px-4 text-right tabular-nums ${n(i.balance)>0?'font-semibold text-red-600':''}`}>{money(i.balance)}</td></tr>)}</tbody></table></div>;})()
       :!(d.payments||[]).length?<Empty text='No payments yet.'/>:<ul className='divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-white'>{(d.payments||[]).map(y=><li key={y.id} className='flex flex-wrap items-center gap-x-5 px-4 py-3 text-[13.5px]'><span className='w-[120px]'>{fmtDate(String(y.paidAt||y.created_at).slice(0,10))}</span><span className='flex-1'>{y.invoiceNo} · {pretty(String(y.method||''))}</span><span className='tabular-nums font-medium'>{money(y.amount)}</span></li>)}</ul>}
       <div className='flex flex-wrap justify-end gap-2'><span className='rounded-lg bg-slate-900 px-4 py-2 text-[14px] font-semibold text-white'>Outstanding {money(outstanding)}</span><span className='rounded-lg bg-[#0F2A44] px-4 py-2 text-[14px] font-semibold text-white'>Total invoiced {money(invoiced)}</span></div>
      </div>)}
    </div>
   </section>
  </div>
  <div className='absolute left-2 top-24 z-10 hidden flex-col gap-2.5 md:flex'>
   <button type='button' aria-label='Close patient card' title='Close' onClick={onClose} className='grid h-11 w-11 place-items-center rounded-full bg-[#1F2A33] text-white shadow-lg hover:bg-black'><X size={19}/></button>
   <button type='button' aria-label={panel?'Hide profile':'Show profile'} title={panel?'Hide profile':'Show profile'} onClick={()=>setPanel(v=>!v)} className='grid h-11 w-11 place-items-center rounded-full bg-[#1F2A33] text-white shadow-lg hover:bg-black'><Minimize2 size={17}/></button>
   {p.patientCode&&<button type='button' aria-label='Open in patient list' title='Open in patient list' onClick={()=>goTo(`/module/patients/patient-list?q=${encodeURIComponent(String(p.patientCode))}`)} className='grid h-11 w-11 place-items-center rounded-full bg-[#1F2A33] text-white shadow-lg hover:bg-black'><ExternalLink size={17}/></button>}
  </div>
  {shown.length>0&&<div className='absolute bottom-8 right-8 z-20'><button type='button' aria-label='Create' aria-haspopup='menu' aria-expanded={menu} onClick={e=>{e.stopPropagation();setMenu(m=>!m);}} className='grid h-14 w-14 place-items-center rounded-full bg-[#1E88E5] text-white shadow-xl hover:brightness-110'><Plus size={26}/></button>{menu&&createMenu('bottom-full right-0 mb-3')}</div>}
  {rx&&<RxModal kind='encounters' id={rx} onClose={()=>setRx('')}/>}
  {usage&&(()=>{const rows=(d?.packageledger||[]).filter((l:Any)=>l.customerPackage===usage.id).sort((a:Any,b:Any)=>String(a.entryDate||a.created_at).localeCompare(String(b.entryDate||b.created_at)));const tot=n(usage.purchased)+n(usage.adjustments);
   return <div className='fixed inset-0 z-[75] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)setUsage(null);}}><div role='dialog' aria-modal='true' aria-label={`Usage history — ${usage.package}`} className='w-full max-w-[760px] overflow-hidden rounded-3xl bg-white shadow-2xl'>
    <div className='flex items-start justify-between bg-[#0F2A44] px-5 py-4 text-white'><div><p className='text-[17px] font-semibold'>{usage.package}</p><p className='text-[12.5px] opacity-75'>#{usage.invoiceNo} · bought {fmtDate(usage.purchaseDate)} · expires {fmtDate(usage.expiryDate)}</p></div><button type='button' aria-label='Close' onClick={()=>setUsage(null)} className='grid h-8 w-8 place-items-center rounded-full bg-white/15 hover:bg-white/25'><X size={16}/></button></div>
    <div className='p-5'><div className='mb-3 flex justify-between'><p className='font-semibold'>Usage history</p><p className='text-[13px] text-muted'>{n(usage.redeemed)} of {tot} sessions used</p></div>
     {!rows.length?<p className='py-6 text-center text-sm text-muted'>No session movements recorded yet.</p>:<div className='overflow-x-auto'><table className='w-full min-w-[560px] text-left text-[13.5px]'><thead><tr className='text-[11px] uppercase tracking-wider text-muted'><th className='py-2'>#</th><th>Date</th><th>What happened</th><th>Sessions</th><th>Left</th><th>Reference</th><th>By</th></tr></thead>
      <tbody>{rows.map((l:Any,i:number)=><tr key={l.id} className='border-t border-slate-100'><td className='py-2.5 text-muted'>{i+1}</td><td>{fmtDate(String(l.entryDate||l.created_at).slice(0,10))}</td><td><span className={`rounded-full px-2 py-0.5 text-[11.5px] font-medium capitalize ${l.entryType==='redeem'?'bg-green-50 text-green-700':l.entryType==='purchase'?'bg-blue-50 text-blue-700':'bg-slate-100 text-slate-700'}`}>{l.entryType==='redeem'?'Session used':pretty(String(l.entryType))}</span></td><td className='tabular-nums'>{n(l.sessions)>0?'+':''}{n(l.sessions)}</td><td className='tabular-nums'>{l.balanceAfter}</td><td className='text-[12.5px] text-muted'>{String(l.reference||'').replace(/^APT:.*/,'Appointment')}</td><td className='text-[12.5px] text-muted'>{String(l.actor||'').split('@')[0]}</td></tr>)}</tbody></table></div>}
    </div></div></div>;})()}
 </div>;
}
