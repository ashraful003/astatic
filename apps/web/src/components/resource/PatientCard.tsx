'use client';
// Patient card (Pabau "client card"): profile on the left (Personal / Relationships / Medical),
// sections across the top (Summary, Appointments, EMR, Images, Financials, Communications, Memberships, Packages, More) and a
// Summary of widgets the user can arrange and switch on or off (kept in their preferences). A nurse, who may not open
// client records, gets ClientFolder instead: the client's name and ID, then their consent forms, images and packages.
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {useRouter} from 'next/navigation';
import {Gift,CreditCard,Activity,Clock3,FlaskConical,Pill,RefreshCw,TrendingUp,BadgeCheck,Package,AlertTriangle,ArrowDown,ArrowUp,Bell,CalendarDays,CalendarPlus,ChevronDown,ChevronLeft,ChevronRight,ClipboardList,Copy,ExternalLink,FileText,GripVertical,HeartPulse,LayoutGrid,Leaf,Mail,MessageSquare,Minimize2,MoreHorizontal,Pencil,PhoneCall,Plus,Receipt,Send,ShieldCheck,SlidersHorizontal,Sparkles,StickyNote,Stethoscope,User,Users,X} from 'lucide-react';
import {useAuth} from '../AuthProvider';
import VipBadge from '../VipBadge';
import {useMeta} from '@/lib/meta';
import {api} from '@/lib/api';
import {money,fmtDate,pretty,tone} from '@/lib/format';
import {Images,Syringe} from 'lucide-react';
import RxModal from '../RxModal';
import AppointmentTimeline from './AppointmentTimeline';
import CommsPanel from './CommsPanel';
import FinancialsPanel from './FinancialsPanel';
import PackagesPanel from './PackagesPanel';
import {MedicalHistoryHero,AllergyList} from './EmrExtras';
import {AddAllergyDialog,ClientAlertsDialog,PaymentCardDialog,NewMailDialog,MergeClients} from './ClientDialogs';
import {EditClient,CustomFieldsEditor,useCustomFields} from './ClientEdit';
import {LeadsButton,VisibilityDialog} from './ClientAccess';
import ConsentFormsPanel from './ConsentFormsPanel';
import ClientImages,{useClientImages} from './ClientImages';
import {MembershipsPanel,GiftCardsPanel,ActivitiesPanel,InsurancePanel} from './ClientExtras';
import {useOrg} from '@/lib/org';
import {useToast} from '../ui';

type Any=Record<string,any>;
type Card={patient:Any;appointments:Any[]|null;invoices:Any[]|null;encounters:Any[]|null;prescriptions:Any[]|null;treatmentplans:Any[]|null;customerpackages:Any[]|null;payments:Any[]|null;packageledger?:Any[]|null;notes?:{at:string;by:string;text:string}[];communications?:Any[]};
type Tab='summary'|'appointments'|'emr'|'images'|'prescriptions'|'services'|'packages'|'memberships'|'financials'|'communications'|'giftcards'|'activities'|'consentforms';
type Widget='aan'|'stats'|'upcoming'|'rx'|'services'|'invoices';
const WIDGETS:[Widget,string][]=[['upcoming','Appointments'],['aan','Alerts, Allergies & Notes'],['stats','Appointments & Financials bar'],['rx','Last prescription'],['services','Services'],['invoices','Recent invoices']];
const NOTE_ROLES=['doctor','clinic_admin','nurse','therapist','branch_manager','super_admin'];

const n=(v:any)=>Number(v)||0;
const initials=(s:string)=>String(s||'?').replace(/^dr\.?\s+/i,'').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const ageOf=(p:Any)=>{const d=String(p.dateOfBirth||'').slice(0,10);if(d){const b=new Date(d+'T00:00');if(!isNaN(+b))return Math.floor((Date.now()-+b)/31557600000);}return p.age!==''&&p.age!=null?Number(p.age):null;};
const lines=(s:any)=>String(s||'').split(/\n|;/).map(x=>x.trim()).filter(Boolean);
const Chip=({s}:{s:string})=>{const t=tone(s);return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11.5px] font-medium capitalize ${t==='good'?'bg-green-50 text-green-700':t==='bad'?'bg-red-50 text-red-700':t==='warn'?'bg-amber-50 text-amber-800':'bg-slate-100 text-slate-700'}`}>{pretty(s)}</span>;};
const Empty=({text}:{text:string})=><p className='rounded-2xl border border-dashed border-slate-200 py-10 text-center text-sm text-muted'>{text}</p>;
const Stat=({v,l,c}:{v:React.ReactNode;l:string;c?:string})=><div className='min-w-[96px]'><p className='text-[26px] font-semibold leading-none tabular-nums text-slate-900' style={{color:c}}>{v}</p><p className='mt-1.5 text-[12.5px] text-slate-600'>{l}</p></div>;

function FullCard({name,id,formId,initialTab='summary',onClose,onEdit,onSale,onRaiseInvoice,onRebookAppt}:{name?:string;id?:string;formId?:string;initialTab?:Tab;onClose:()=>void;onEdit?:()=>void;onSale?:()=>void;onRaiseInvoice?:(list:Any[])=>void;onRebookAppt?:(a:Any)=>void}){
 const org=useOrg();
 const router=useRouter();const {user,savePrefs}=useAuth();const meta=useMeta();const toast=useToast();const [menu,setMenu]=useState(false);
 const [d,setD]=useState<Card|null>(null);const [err,setErr]=useState('');const [tab,setTab]=useState<Tab>(initialTab);
 const [fin,setFin]=useState<'invoices'|'payments'>('invoices');const [invF,setInvF]=useState<'all'|'open'|'closed'>('all');const [rx,setRx]=useState('');
 const [side,setSide]=useState<'personal'|'relationships'|'medical'|'insurance'>('personal');const [panel,setPanel]=useState(true);const [detailsOpen,setDetailsOpen]=useState(true);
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
 // a visit with anything written in it (medicines, diagnosis, symptoms or findings) is listed, a draft included
 const noted=(x:any)=>{const s=String(x??'').trim();return s!==''&&s!=='Not recorded';};
 const rxVisits=visits.filter(v=>v.meds.length||noted(v.diagnosis)||noted(v.symptoms)||noted(v.observations));
 const services=[...(d?.treatmentplans||[]),...(d?.customerpackages||[])];
 const pkgs=(d?.customerpackages||[]);const pkgDone=(c:Any)=>['expired','completed','cancelled','refunded'].includes(c.status);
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
  [meta.can('treatmentplans','create'),<ClipboardList key='d' size={16}/>,'Treatment plan','Plan a course of sessions',()=>goTo(`/module/encounters/treatment-plan?new=1&prefill=${pre({patient:nm})}`)],
  [!!p.id,<Mail key='e' size={16}/>,'Communication','Email | SMS | WhatsApp',()=>{setMenu(false);setDrop('');setCdlg('mail');}],
  [meta.can('encounters','create'),<FileText key='f' size={16}/>,'Treatment note','Start a new treatment note',()=>goTo(`/module/encounters/consultation?new=1&prefill=${pre({patient:nm})}`)],
  [meta.can('labs','create'),<FlaskConical key='g' size={16}/>,'Order labs','Request bloods or diagnostics from a lab',()=>goTo(`/module/more/labs?new=1&prefill=${pre({patient:nm})}`)],
  [meta.can('vaccines','create'),<Syringe key='h' size={16}/>,'Schedule vaccine','Plan a vaccination course with dose dates',()=>goTo(`/module/more/vaccines?new=1&prefill=${pre({patient:nm})}`)],
  [meta.can('quotes','create'),<Receipt key='i' size={16}/>,'Quote','Create a quote',()=>goTo(`/module/more/quotes?new=1&prefill=${pre({customer:nm})}`)]];
 const shown=createItems.filter(x=>x[0]);
 const chartCount=(d?.prescriptions===null?0:rxVisits.length)+(d?.treatmentplans||[]).length;
 const [cdlg,setCdlg]=useState<''|'allergy'|'alerts'|'card'|'mail'|'edit'|'fields'|'access'>('');const [cfd]=useCustomFields();
 const [mem,setMem]=useState<Any[]|null>(null);const [memTick,setMemTick]=useState(0);const [sumTick,setSumTick]=useState(0);const [sumTab,setSumTab]=useState<'fact'|'timeline'|'snapshots'>('fact');const [snaps,setSnaps]=useState<Record<string,boolean>>({});const [cancelAp,setCancelAp]=useState<{id:string;reason:string}|null>(null);
 const [files,setFiles]=useState<Any[]|null>(null);const [cons,setCons]=useState<Any[]|null>(null);const [emrOpen,setEmrOpen]=useState('');const [filesTick,setFilesTick]=useState(0);
 // Images: the client's photos (kept on the server), for whoever may see Patient Files; a photo taken today is filed
 // under today's treatment unless someone changes it
 const canImages=!!p.id&&meta.can('patientfiles','view');const imgs=useClientImages(canImages?String(p.id):'');
 const onImagesChanged=useCallback(()=>setFilesTick(t=>t+1),[]);
 const todayService=useMemo(()=>{const t=new Date();const day=`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`;
  const list=ap.filter(a=>String(a.dateTime||'').slice(0,10)===day&&!['cancelled','no_show'].includes(a.status));
  return String((list.find(a=>['in_progress','checked_in'].includes(a.status))||list[0]||{}).service||'');},[ap]);
 useEffect(()=>{if(!p.name)return;let live=true;const mine=(x:Any)=>String(x.payload.patient||'').toLowerCase()===String(p.name).toLowerCase();
  api<any>(`/modules/patientfiles?q=${encodeURIComponent(String(p.name))}&limit=200`).then(r=>{if(live)setFiles((r.data||[]).filter(mine).filter((x:Any)=>x.status!=='archived').map((x:Any)=>({id:x.id,created_at:x.created_at,...x.payload})));}).catch(()=>{if(live)setFiles([]);});
  api<any>(`/modules/consents?q=${encodeURIComponent(String(p.name))}&limit=100`).then(r=>{if(live)setCons((r.data||[]).filter(mine).map((x:Any)=>({id:x.id,status:x.status,created_at:x.created_at,...x.payload})));}).catch(()=>{if(live)setCons([]);});
  return()=>{live=false;};},[p.name,filesTick]);
 useEffect(()=>{if(!p.name)return;let live=true;api<any>(`/modules/memberships?q=${encodeURIComponent(String(p.name))}&limit=50`).then(r=>{if(live)setMem((r.data||[]).filter((x:Any)=>String(x.payload.customer||'').toLowerCase()===String(p.name).toLowerCase()).map((x:Any)=>({id:x.id,status:x.status,...x.payload})));}).catch(()=>{if(live)setMem([]);});return()=>{live=false;};},[p.name,memTick]);
 const nextA=upcoming[0];const lastA=past.find(a=>a.status!=='cancelled');const real=(x:string)=>!/^(none|no|nil|n\/a|nka|-)(?![a-z])/i.test(x.trim());const allergyL=lines(p.allergies).filter(real);const alertL=lines(p.alerts).filter(real);const condL=lines(p.medicalHistory).slice(0,4);
 const lastRx=rxVisits[0];const medL:string[]=lastRx?lastRx.meds.map((m:Any)=>m.medicine).filter(Boolean):[];const livePlans=(d?.treatmentplans||[]).filter((t:Any)=>['planned','in_progress'].includes(t.status));
 const dOnly=(v:any)=>fmtDate(String(v||'').slice(0,10));
 const headline=`${nm}${age!=null?` (${age} yrs${p.gender?`, ${String(p.gender).toLowerCase()}`:''})`:''} has ${ap.length} appointment${ap.length===1?'':'s'} on record${lastA?`, the latest being ${lastA.service||'a visit'} on ${dOnly(lastA.dateTime)}${lastA.doctor?` with ${lastA.doctor}`:''}`:''}.${nextA?` Next booked: ${nextA.service||'a visit'} on ${dOnly(nextA.dateTime)}.`:' Nothing is booked yet.'}${livePlans.length?` ${livePlans.length} treatment plan${livePlans.length===1?' is':'s are'} in progress: ${livePlans.map((t:Any)=>t.procedure).slice(0,3).join(', ')}.`:''}`;
 const nextSteps=[...(nextA?[]:['Offer the client a new booking.']),...livePlans.filter((t:Any)=>t.followUpDate).slice(0,2).map((t:Any)=>`Follow up on ${t.procedure} by ${dOnly(t.followUpDate)}.`),...pkgs.filter((c:Any)=>!pkgDone(c)).slice(0,2).map((c:Any)=>`${c.package}: ${Math.max(0,n(c.purchased)+n(c.adjustments)-n(c.redeemed)-n(c.expired)-n(c.refunded))} session(s) left to use.`),...(outstanding>0?[`Collect the outstanding balance of ${money(outstanding)}.`]:[])];
 const photos=(files||[]).filter(x=>x.kind==='photo');const docs=(files||[]).filter(x=>x.kind!=='photo');const dxList=(d?.encounters||[]).filter((e:Any)=>String(e.diagnosis||'').trim());
 const emrCards:[string,number,()=>void,string][]=[['Treatment notes',rxVisits.length,()=>setTab('prescriptions'),'#1976D2'],['Plans',(d?.treatmentplans||[]).length,()=>setTab('services'),'#7B1FA2'],['Forms',(cons||[]).length,()=>setEmrOpen(x=>x==='forms'?'':'forms'),'#2E7D32'],['Photos',photos.length,()=>setEmrOpen(x=>x==='photos'?'':'photos'),'#00838F'],['Allergies',allergyL.length,()=>setEmrOpen(x=>x==='allergies'?'':'allergies'),'#C62828'],['Prescriptions',d?.prescriptions===null?0:rxVisits.length,()=>setTab('prescriptions'),'#EF6C00'],['Documents',docs.length,()=>setEmrOpen(x=>x==='documents'?'':'documents'),'#455A64'],['Diagnoses',dxList.length,()=>setEmrOpen(x=>x==='diagnoses'?'':'diagnoses'),'#AD1457']];

 const apRow=(a:Any)=><li key={a.id} className='flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-3'>
  <div className='w-[150px]'><p className='text-[14px] font-medium text-slate-900'>{fmtDate(String(a.dateTime||'').slice(0,10))}</p><p className='text-[12.5px] text-muted'>{String(a.dateTime||'').slice(11,16)}{a.duration?` · ${a.duration} min`:''}</p></div>
  <div className='min-w-[180px] flex-1'><p className='text-[14px] text-slate-900'>{a.service||'Consultation'}</p><p className='text-[12.5px] text-muted'>{a.doctor||'—'}</p></div><Chip s={a.status}/></li>;
 const tabBtn=(k:Tab|'more',label:string,I:React.ComponentType<{size?:number}>,count:React.ReactNode,on:boolean,onClick:(e:React.MouseEvent)=>void,caret=false)=><button key={k} type='button' onClick={onClick} aria-current={on?'page':undefined} aria-haspopup={caret?'menu':undefined}
  className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[14px] font-medium transition ${on?'bg-[#1976D2] text-white shadow-sm':'text-slate-700 hover:bg-slate-100'}`}><I size={16}/>{label}{count!==null&&count!==undefined&&<span className={`rounded-full px-2 py-0.5 text-[11.5px] ${on?'bg-white/20':'bg-slate-100 text-slate-600'}`}>{count}</span>}{caret&&<ChevronDown size={14}/>}</button>;
 const createMenu=(cls:string)=><div role='menu' onClick={e=>e.stopPropagation()} className={`absolute z-30 w-[280px] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl ${cls}`}>{shown.map(([,ic,l,h,fn])=><button key={l} type='button' role='menuitem' onClick={fn} className='flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-slate-50'><span className='mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#E3F2FD] text-[#1565C0]'>{ic}</span><span><span className='block text-[14px] font-medium text-slate-900'>{l}</span><span className='block text-[12px] text-muted'>{h}</span></span></button>)}</div>;

 const col=(kind:'alerts'|'allergies'|'notes',label:string,list:{text:string;sub?:string}[],I:React.ComponentType<{size?:number}>,emptyT:string,emptyS:string,can:boolean)=><div className='min-w-0 flex-1'>
  <div className='mb-2 flex items-center justify-between'><p className='text-[12px] font-semibold uppercase tracking-[.12em] text-slate-700'>{label} <span className='ml-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500'>{list.length}</span></p>{can&&<button type='button' aria-label={`Add ${label.toLowerCase()}`} onClick={()=>kind==='allergies'?setCdlg('allergy'):kind==='alerts'?setCdlg('alerts'):setAdding({kind,text:''})} className='grid h-7 w-7 place-items-center rounded-full text-slate-500 hover:bg-slate-100'><Plus size={16}/></button>}</div>
  <div className='min-h-[150px] rounded-xl border border-slate-100 bg-[#FAFBFC] p-3'>
   {adding?.kind===kind&&<form onSubmit={e=>{e.preventDefault();addItem();}} className='mb-2 space-y-2'><textarea autoFocus rows={2} aria-label={`New ${label.toLowerCase()}`} value={adding.text} onChange={e=>setAdding({kind,text:e.target.value})} className='w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[13.5px] outline-none focus:border-[#1976D2]' placeholder={kind==='notes'?'Write a note for the team…':kind==='alerts'?'e.g. Prefers female doctor':'e.g. Penicillin'}/><div className='flex justify-end gap-1.5'><button type='button' onClick={()=>setAdding(null)} className='rounded-lg px-3 py-1.5 text-[13px] text-slate-600 hover:bg-slate-100'>Cancel</button><button type='submit' disabled={busy||!adding.text.trim()} className='rounded-lg bg-[#1976D2] px-3 py-1.5 text-[13px] font-semibold text-white disabled:opacity-50'>{busy?'Saving…':'Add'}</button></div></form>}
   {list.length?<ul className='space-y-1.5'>{list.map((x,i)=><li key={i} className={`group flex items-start gap-2 rounded-lg px-2.5 py-2 text-[13.5px] ${kind==='alerts'?'bg-amber-50 text-amber-900':kind==='allergies'?'bg-red-50 text-red-800':'bg-white text-slate-800 ring-1 ring-slate-100'}`}><span className='min-w-0 flex-1 whitespace-pre-wrap'>{x.text}{x.sub&&<span className='mt-0.5 block text-[11.5px] text-slate-500'>{x.sub}</span>}</span>{kind!=='notes'&&can&&<button type='button' aria-label={`Remove ${x.text}`} onClick={()=>removeItem(kind,i)} className='opacity-0 transition group-hover:opacity-100 focus:opacity-100 touch:opacity-100'><X size={14}/></button>}</li>)}</ul>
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
  if(w==='upcoming'){const last=lastVisit?String(lastVisit.dateTime||lastVisit.visitDate||'').slice(0,10):'';const isToday=last===new Date().toISOString().slice(0,10);
   return <div key={w} className='relative rounded-2xl border border-slate-200 bg-white p-4 xl:col-span-2'>
    <div className='mb-3 flex flex-wrap items-center gap-3'><h3 className='mr-auto flex items-center gap-2.5 font-semibold text-slate-900'>{arrange&&<GripVertical size={15} className='text-slate-400'/>}<CalendarDays size={17} className='text-slate-600'/>Appointments</h3>
     <span className='flex items-center gap-1.5 text-[12.5px] text-slate-500'><Clock3 size={13}/>Last visit <b className='font-semibold text-slate-800'>{last?fmtDate(last):'—'}</b>{isToday&&<span className='rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600'>today</span>}</span>
     <span className='text-[12.5px] text-slate-500'>{upcoming.length} upcoming</span>
     <button type='button' onClick={()=>setTab('appointments')} className='inline-flex items-center gap-1.5 rounded-full border border-[#BBD6F3] px-3 py-1 text-[13px] font-semibold text-[#1976D2] hover:bg-[#EEF5FD]'><TrendingUp size={14}/> Journey</button>
     {arrange&&<><button type='button' aria-label='Move up' onClick={()=>move(w,-1)} className='grid h-7 w-7 place-items-center rounded-lg border border-slate-200 hover:bg-slate-50'><ArrowUp size={14}/></button><button type='button' aria-label='Move down' onClick={()=>move(w,1)} className='grid h-7 w-7 place-items-center rounded-lg border border-slate-200 hover:bg-slate-50'><ArrowDown size={14}/></button></>}</div>
    <p className='mb-2 text-[11.5px] font-bold uppercase tracking-[.1em] text-[#1976D2]'>Upcoming</p>
    {upcoming.length?<ul className='max-h-[260px] space-y-2 overflow-y-auto pr-1'>{upcoming.map((a,i)=>{const dt=new Date(String(a.dateTime).slice(0,10)+'T00:00');const can=meta.can('appointments','edit')&&['pending','confirmed','rescheduled','checked_in'].includes(a.status);
     return <li key={a.id} className={`flex flex-wrap items-center gap-4 rounded-xl border px-4 py-2.5 ${i===0?'border-[#BBD6F3] bg-[#F3F8FE]':'border-slate-200 bg-white'}`}>
      <div className='w-8 text-center leading-tight'><p className='text-[18px] font-semibold text-[#1976D2]'>{dt.getDate()}</p><p className='text-[11px] font-semibold uppercase text-[#1976D2]'>{dt.toLocaleDateString('en-GB',{month:'short'})}</p></div>
      <div className='min-w-[200px] flex-1'><p className='flex flex-wrap items-center gap-2 text-[14px] font-semibold text-slate-900'>{a.service||'Consultation'}{i===0&&<span className='rounded-full bg-[#1976D2] px-2 py-0.5 text-[11px] font-semibold text-white'>Next up</span>}</p><p className='text-[12.5px] text-slate-500'>{String(a.dateTime).slice(11,16)} · {a.doctor||'—'}{org.org_name?` · ${org.org_name}`:''}</p></div>
      {cancelAp&&cancelAp.id===a.id?<form className='flex items-center gap-2' onSubmit={async e=>{e.preventDefault();if(!cancelAp||!cancelAp.reason.trim())return;setBusy(true);try{await api(`/modules/appointments/${a.id}/actions/cancel`,{method:'POST',body:JSON.stringify({reason:cancelAp?.reason||''})});toast.push('ok','Appointment cancelled');setCancelAp(null);await load();}catch(x:any){toast.push('err',x.message);}finally{setBusy(false);}}}><input autoFocus aria-label='Reason for cancelling' value={cancelAp.reason} onChange={e=>setCancelAp({id:a.id,reason:e.target.value})} placeholder='Reason' className='h-8 w-40 rounded-lg border border-slate-200 px-2.5 text-[13px] outline-none focus:border-red-400'/><button type='submit' disabled={busy||!cancelAp.reason.trim()} className='h-8 rounded-lg bg-red-600 px-3 text-[13px] font-semibold text-white disabled:opacity-50'>Cancel it</button><button type='button' onClick={()=>setCancelAp(null)} className='h-8 rounded-lg px-2 text-[13px] text-slate-500 hover:bg-slate-100'>Keep</button></form>
      :can&&<div className='flex gap-2'><button type='button' onClick={()=>setTab('appointments')} className='inline-flex items-center gap-1.5 rounded-lg bg-[#E3F0FC] px-3 py-1.5 text-[13px] font-semibold text-[#1976D2] hover:bg-[#D3E7FA]'><RefreshCw size={13}/> Reschedule</button><button type='button' onClick={()=>setCancelAp({id:a.id,reason:''})} className='inline-flex items-center gap-1.5 rounded-lg bg-[#FDECEC] px-3 py-1.5 text-[13px] font-semibold text-[#D32F2F] hover:bg-[#FBDCDC]'><X size={13}/> Cancel</button></div>}
     </li>;})}</ul>:<p className='py-4 text-sm text-muted'>Nothing booked ahead.</p>}
   </div>;}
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
 const shownRows=[...detailRows,...(side==='personal'?(cfd?.fields||[]).map(f=>[f.label,(p.customFields||{})[f.id]||''] as [string,any]):[])].filter(([,v])=>v);

 return <div className='fixed inset-0 z-[70] flex bg-slate-900/30' role='dialog' aria-modal='true' aria-label={`Patient card — ${nm}`}>
  <div className='relative m-0 flex h-full w-full overflow-hidden bg-[#F4F7FA] md:m-4 md:ml-16 md:h-[calc(100%-2rem)] md:rounded-3xl md:shadow-2xl'>
   {panel&&<aside className='hidden w-[310px] shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white lg:flex' aria-label='Client profile'>
    <div className='flex items-center justify-between px-5 pt-4'><button type='button' onClick={onClose} className='inline-flex items-center gap-1 text-[14px] font-semibold text-slate-800 hover:text-[#1976D2]'><ChevronLeft size={16}/> Clients</button>
     <div className='relative'><button type='button' aria-haspopup='menu' aria-expanded={drop==='actions'} onClick={e=>{e.stopPropagation();setDrop(x=>x==='actions'?'':'actions');}} className='inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[14px] font-medium text-slate-700 hover:bg-slate-100'>Actions <ChevronDown size={14}/></button>
      {drop==='actions'&&<div role='menu' onClick={e=>e.stopPropagation()} className='absolute right-0 top-full z-30 mt-1 w-56 rounded-xl border border-slate-200 bg-white py-1 shadow-xl'>
       {onEdit&&<button type='button' role='menuitem' onClick={()=>{setDrop('');onEdit();}} className='flex w-full items-center gap-2.5 px-3 py-2 text-left text-[14px] hover:bg-slate-50'><Pencil size={15}/> Edit details</button>}
       {shown.map(([,ic,l,,fn])=><button key={l} type='button' role='menuitem' onClick={fn} className='flex w-full items-center gap-2.5 px-3 py-2 text-left text-[14px] hover:bg-slate-50'>{ic} New {l.toLowerCase()}</button>)}
       {!onEdit&&!shown.length&&<p className='px-3 py-2 text-[13px] text-muted'>Nothing you can do here.</p>}</div>}</div></div>
    <nav className='mt-3 flex border-b border-slate-200 px-2' aria-label='Profile sections'>{([['personal','Personal',User],['relationships','Relationships',Users],['medical','Medical',HeartPulse],['insurance','Insurance',ShieldCheck]] as const).map(([k,l,I])=><button key={k} type='button' aria-current={side===k?'page':undefined} onClick={()=>setSide(k)} className={`-mb-px inline-flex shrink-0 items-center gap-1 border-b-2 px-1.5 py-2.5 text-[12.5px] font-medium ${side===k?'border-[#1976D2] text-[#1976D2]':'border-transparent text-slate-600 hover:text-slate-900'}`}><I size={14}/>{l}</button>)}</nav>
    <div className='flex items-center justify-between px-5 pt-3 text-slate-500'><button type='button' aria-label='Summary' title='Summary' onClick={()=>setTab('summary')} className='inline-flex items-center gap-0.5 rounded-lg p-1.5 hover:bg-slate-100'><LayoutGrid size={16}/><ChevronDown size={12}/></button>
     <div className='flex items-center gap-1'>{p.id&&<LeadsButton patient={p}/>}{p.id&&<button type='button' aria-label='Visibility & ownership' title='Visibility & ownership' onClick={()=>setCdlg('access')} className='rounded-lg p-1.5 hover:bg-slate-100'><ShieldCheck size={16}/></button>}{p.phone&&<a href={`tel:${p.phone}`} aria-label='Call' title='Call' className='rounded-lg p-1.5 hover:bg-slate-100'><PhoneCall size={16}/></a>}{p.email&&<a href={`mailto:${p.email}`} aria-label='Email' title='Email' className='rounded-lg p-1.5 hover:bg-slate-100'><Mail size={16}/></a>}<button type='button' aria-label='Communications' title='Communications' onClick={()=>setTab('communications')} className='rounded-lg p-1.5 hover:bg-slate-100'><MessageSquare size={16}/></button><button type='button' aria-label='Alerts' title='Alerts' onClick={()=>setTab('summary')} className='relative rounded-lg p-1.5 hover:bg-slate-100'><Bell size={16}/>{lines(p.alerts).length>0&&<span className='absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-red-500'/>}</button></div></div>
    <div className='px-5 pb-4 pt-2 text-center'>
     <div className='relative mx-auto grid h-[118px] w-[118px] place-items-center rounded-full bg-[#28393F] text-[38px] font-semibold text-white'>{initials(nm)}<span className='absolute right-1 top-3 h-4 w-4 rounded-full bg-[#29B1DF] ring-[3px] ring-white'/><button type='button' aria-label='Add a payment card' title='Payment cards' onClick={()=>setCdlg('card')} className='absolute bottom-3 right-0 grid h-6 w-6 place-items-center rounded-full bg-white text-[#29B1DF] ring-1 ring-slate-200 hover:bg-sky-50'><CreditCard size={12}/></button></div>
     <p className='mt-3 text-[18px] font-semibold text-slate-900'>{nm}</p>
     {p.vip&&<p className='mt-1'><VipBadge reason={p.vipReason}/><span className='mt-1 block text-[12px] text-slate-500'>{p.vipReason}</span></p>}
     {p.id&&['super_admin','clinic_admin','branch_manager'].includes(String(user?.role))&&(!p.vip||p.vipManual)&&<button type='button' className='mt-1 text-[12px] font-semibold text-[#1976D2] hover:underline'
      onClick={async()=>{try{const r:any=await api(`/modules/patients/${p.id}/actions/toggle_vip`,{method:'POST',body:'{}'});toast.push('ok',r.message);await load();}catch(e:any){toast.push('err',e.message);}}}>{p.vipManual?'Remove manual VIP':'Add as VIP by hand'}</button>}
     <p className='mt-1 text-[12.5px] text-slate-500'>{[p.gender,p.patientCode&&`ID ${p.patientCode}`].filter(Boolean).join(' · ')}</p>
     <p className='mt-1 inline-flex items-center gap-1.5 text-[13px] font-medium capitalize text-slate-700'><span className={`h-2 w-2 rounded-full ${(p.status||'active')==='active'?'bg-green-500':'bg-slate-400'}`}/>{pretty(p.status||'active')}</p>
    </div>
    {p.id&&meta.can('patients','edit')&&<MergeClients patient={p} onMerged={load}/>}
    <div className='border-t border-slate-100 px-5 py-4'>
     <div className='mb-3 flex items-center justify-between'><button type='button' aria-expanded={detailsOpen} onClick={()=>setDetailsOpen(v=>!v)} className='inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[.14em] text-slate-700'><ChevronDown size={14} className={detailsOpen?'':'-rotate-90'}/>{side==='personal'?'Details':side==='relationships'?'Relationships':side==='insurance'?'Insurance':'Medical'}</button>
      <span className='flex items-center gap-0.5'>{p.id&&meta.can('patients','edit')?<button type='button' aria-label='Edit client' title='Edit client' onClick={()=>setCdlg('edit')} className='rounded-lg p-1.5 text-slate-500 hover:bg-slate-100'><Pencil size={16}/></button>:onEdit&&<button type='button' aria-label='Edit details' title='Edit details' onClick={onEdit} className='rounded-lg p-1.5 text-slate-500 hover:bg-slate-100'><Pencil size={16}/></button>}
      {p.id&&<button type='button' aria-label='Custom fields' title='Custom fields' onClick={()=>setCdlg('fields')} className='rounded-lg p-1.5 text-slate-500 hover:bg-slate-100'><SlidersHorizontal size={16}/></button>}</span></div>
     {detailsOpen&&side==='insurance'?<InsurancePanel patient={p} onChanged={load}/>:detailsOpen&&(shownRows.length?<dl className='space-y-3.5 text-[14px]'>{shownRows.map(([k,v])=><div key={k}><dt className='text-[12px] text-slate-500'>{k}</dt><dd className='mt-0.5 text-slate-900'>{v}</dd></div>)}</dl>:<p className='text-[13px] text-slate-500'>Nothing recorded yet.</p>)}
    </div>
   </aside>}

   <section className='relative flex min-w-0 flex-1 flex-col'>
    <header className='flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-3'>
     <button type='button' aria-label={panel?'Hide profile':'Show profile'} title={panel?'Hide profile':'Show profile'} onClick={()=>setPanel(v=>!v)} className='hidden h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 lg:grid'>{panel?<ChevronLeft size={17}/>:<ChevronRight size={17}/>}</button>
     <nav aria-label='Patient card sections' className='flex flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'>
      {tabBtn('summary','Summary',LayoutGrid,null,tab==='summary',()=>setTab('summary'))}
      {tabBtn('appointments','Appointments',CalendarDays,ap.length,tab==='appointments',()=>setTab('appointments'))}
      <div className='relative'>{tabBtn('emr','EMR',Stethoscope,chartCount,tab==='emr',()=>setTab('emr'))}</div>
      {canImages&&tabBtn('images','Images',Images,imgs.data?imgs.data.photos.length:null,tab==='images',()=>setTab('images'))}
      {tabBtn('financials','Financials',Receipt,d?.invoices===null?null:<>{money(outstanding)}<span className='ml-1 opacity-70'>· {inv.length}</span></>,tab==='financials',()=>setTab('financials'))}
      {tabBtn('communications','Communications',MessageSquare,comms.length,tab==='communications',()=>setTab('communications'))}
      {tabBtn('memberships','Memberships',BadgeCheck,mem===null?null:mem.length,tab==='memberships',()=>setTab('memberships'))}
      {tabBtn('packages','Packages',Package,pkgs.length,tab==='packages',()=>setTab('packages'))}
      <div className='relative'>{tabBtn('more','More',MoreHorizontal,null,tab==='prescriptions'||tab==='services'||tab==='activities'||tab==='giftcards'||tab==='consentforms',e=>{e.stopPropagation();setDrop(x=>x==='more'?'':'more');},true)}</div>
     </nav>
     <button type='button' onClick={onClose} aria-label='Close patient card' className='icon-btn md:hidden'><X size={18}/></button>
    </header>
    {drop==='more'&&<div role='menu' onClick={e=>e.stopPropagation()} className='absolute left-1/3 top-14 z-30 w-56 rounded-xl border border-slate-200 bg-white py-1 shadow-xl'>
     {<><button type='button' role='menuitem' onClick={()=>{setTab('prescriptions');setDrop('');}} className='flex w-full items-center justify-between px-3 py-2 text-left text-[14px] hover:bg-slate-50'><span className='inline-flex items-center gap-2'><ClipboardList size={15}/> Prescriptions</span><span className='text-[12px] text-slate-500'>{d?.prescriptions===null?'—':rxVisits.length}</span></button>
      <button type='button' role='menuitem' onClick={()=>{setTab('services');setDrop('');}} className='flex w-full items-center justify-between px-3 py-2 text-left text-[14px] hover:bg-slate-50'><span className='inline-flex items-center gap-2'><Sparkles size={15}/> Treatments</span><span className='text-[12px] text-slate-500'>{(d?.treatmentplans||[]).length}</span></button>
      <button type='button' role='menuitem' onClick={()=>{setTab('activities');setDrop('');}} className='flex w-full items-center justify-between px-3 py-2 text-left text-[14px] hover:bg-slate-50'><span className='inline-flex items-center gap-2'><ClipboardList size={15}/> Activities</span></button>
      <button type='button' role='menuitem' onClick={()=>{setTab('giftcards');setDrop('');}} className='flex w-full items-center justify-between px-3 py-2 text-left text-[14px] hover:bg-slate-50'><span className='inline-flex items-center gap-2'><Gift size={15}/> Gift cards</span></button>
      {p.id&&<button type='button' role='menuitem' onClick={()=>{setTab('consentforms');setDrop('');}} className='flex w-full items-center justify-between px-3 py-2 text-left text-[14px] hover:bg-slate-50'><span className='inline-flex items-center gap-2'><FileText size={15}/> Consent forms</span></button>}</>}</div>}
    <div className='flex-1 overflow-y-auto p-4 md:p-6'>
     <div className='mb-4 lg:hidden'><p className='text-[18px] font-semibold'>{nm}</p><p className='text-[12.5px] text-muted'>{[p.patientCode,p.phone].filter(Boolean).join(' · ')}</p></div>
     {err?<p role='alert' className='rounded-lg bg-red-50 p-3 text-sm text-red-700'>{err}</p>:!d?<div className='grid gap-4 md:grid-cols-2'>{[0,1,2,3].map(i=><div key={i} className='h-40 animate-pulse rounded-2xl bg-white'/>)}</div>
     :tab==='summary'?<div className='space-y-4'>
       <div className='flex flex-wrap items-center gap-3 border-b border-slate-200'>
        {([['fact','Fact Sheet'],['timeline','Timeline'],['snapshots','Snapshots']] as const).map(([k,l])=><button key={k} type='button' aria-current={sumTab===k?'page':undefined} onClick={()=>setSumTab(k)} className={`-mb-px border-b-2 px-3 pb-2.5 pt-1 text-[14.5px] font-medium transition ${sumTab===k?'border-[#1976D2] text-[#1976D2]':'border-transparent text-slate-600 hover:text-slate-900'}`}>{l}</button>)}
       </div>
       {sumTab==='fact'?<>
       <div className='relative ml-auto flex flex-wrap justify-end gap-2'>
        <button type='button' aria-pressed={arrange} onClick={()=>setArrange(v=>!v)} className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13.5px] font-medium ${arrange?'border-[#1976D2] bg-[#EEF5FD] text-[#1976D2]':'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}><GripVertical size={14}/>{arrange?'Done':'Arrange'}</button>
        <button type='button' aria-expanded={config} onClick={()=>setConfig(v=>!v)} className='inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-[13.5px] font-medium text-slate-700 hover:bg-slate-50'><SlidersHorizontal size={14}/> Configure widgets</button>
        {config&&<div className='absolute right-0 top-full z-20 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl' role='dialog' aria-label='Configure widgets'><p className='mb-2 text-[12px] font-semibold uppercase tracking-wider text-slate-500'>Show on Summary</p>
         {WIDGETS.map(([k,l])=><label key={k} className='flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-[14px] hover:bg-slate-50'><input type='checkbox' className='h-4 w-4 accent-[#1976D2]' checked={!hidden.has(k)} onChange={()=>{const h=new Set(hidden);h.has(k)?h.delete(k):h.add(k);saveWidgets(order,h);}}/>{l}</label>)}
         <div className='mt-2 flex justify-between'><button type='button' onClick={()=>saveWidgets(WIDGETS.map(x=>x[0]),new Set())} className='text-[13px] text-[#1976D2] hover:underline'>Reset layout</button><button type='button' onClick={()=>setConfig(false)} className='rounded-lg bg-[#1976D2] px-3 py-1 text-[13px] font-semibold text-white'>Done</button></div></div>}
       </div>
       <div className='grid gap-4 xl:grid-cols-2'>{order.filter(w=>w!=='stats'&&!hidden.has(w)).map(widget)}</div>
       {order.every(w=>hidden.has(w))&&<Empty text='All widgets are switched off. Use Configure widgets to show some.'/>}
       {!hidden.has('stats')&&<div className='sticky bottom-0 z-10 flex flex-wrap items-center gap-6 rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-[0_-6px_24px_rgba(15,23,42,.08)]'>
        <div className='min-w-[280px] flex-1'><p className='mb-2 flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[.14em] text-slate-600'><span className='h-1.5 w-1.5 rounded-full bg-[#1976D2]'/>Appointments</p><div className='flex flex-wrap gap-8'><Stat v={ap.length} l='Total bookings'/><Stat v={upcoming.length} l='Upcoming' c='#1976D2'/><Stat v={ap.filter(a=>a.status==='no_show').length} l='No-shows'/><Stat v={sinceLast??'—'} l='Days since last visit'/></div></div>
        {d.invoices!==null&&<div className='flex min-w-[280px] flex-1 items-stretch gap-6 border-slate-200 md:border-l md:pl-6'><div className='flex-1'><p className='mb-2 flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[.14em] text-slate-600'><span className='h-1.5 w-1.5 rounded-full bg-[#2F9E78]'/>Financials</p><div className='flex flex-wrap gap-8'><Stat v={money(invoiced)} l='Total invoiced'/><Stat v={money(outstanding)} l='Outstanding' c={outstanding>0?'#C53030':undefined}/><Stat v={money(paid)} l='Paid'/></div></div>
         <div className='rounded-xl bg-[#EEF5FD] px-4 py-2'><p className='text-[26px] font-semibold leading-none tabular-nums text-[#1976D2]'>{money(Math.max(0,paid-invoiced))}</p><p className='mt-1.5 text-[12.5px] text-slate-600'>Credit balance</p></div></div>}</div>}
       </>:sumTab==='timeline'?(()=>{const ev:{at:string;kind:string;title:string;sub:string;c:string}[]=[...ap.map(a=>({at:String(a.dateTime||''),kind:'Appointment',title:a.service||'Appointment',sub:`${a.doctor||'—'} · ${pretty(a.status)}`,c:'#1976D2'})),...inv.map(i=>({at:String(i.invoiceDate||i.created_at||''),kind:'Invoice',title:`${i.invoiceNo||'Invoice'} · ${money(i.total)}`,sub:pretty(i.status),c:'#2F9E78'})),...(d.encounters||[]).map((e:Any)=>({at:String(e.visitDate||e.created_at||''),kind:'Clinical',title:e.diagnosis&&e.diagnosis!=='Not recorded'?e.diagnosis:'Consultation',sub:e.doctor||'',c:'#7B1FA2'})),...notes.map(x=>({at:String(x.at||''),kind:'Note',title:x.text,sub:String(x.by||'').split('@')[0],c:'#EF6C00'})),...comms.slice(0,40).map((m:Any)=>({at:String(m.at||''),kind:m.channel||'Message',title:m.title||'Message',sub:String(m.text||'').slice(0,120),c:'#00838F'}))].filter(x=>x.at).sort((x,y)=>y.at.localeCompare(x.at));
        if(!ev.length)return <Empty text='Nothing has happened for this client yet.'/>;
        const groups=new Map<string,typeof ev>();ev.forEach(x=>{const k=new Date(x.at.slice(0,10)+'T00:00').toLocaleDateString('en-GB',{month:'long',year:'numeric'});groups.set(k,[...(groups.get(k)||[]),x]);});
        return <div className='space-y-5'>{[...groups].map(([m,list])=><section key={m} className='rounded-2xl border border-slate-200 bg-white p-4'><p className='mb-3 text-[12px] font-semibold uppercase tracking-[.12em] text-slate-500'>{m}</p><ol className='relative space-y-3 border-l border-slate-200 pl-5'>{list.map((x,i)=><li key={i} className='relative'><span className='absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white' style={{background:x.c}}/><p className='flex flex-wrap items-center gap-2 text-[14px] font-medium text-slate-900'><span className='rounded px-1.5 py-0.5 text-[11px] font-semibold' style={{color:x.c,background:x.c+'14'}}>{x.kind}</span>{x.title}</p><p className='text-[12.5px] text-slate-500'>{new Date(x.at).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',...(x.at.length>10?{hour:'2-digit',minute:'2-digit'}:{})})}{x.sub?` · ${x.sub}`:''}</p></li>)}</ol></section>)}</div>;})()
       :<div className='space-y-4'>
        <div className='flex flex-wrap items-center gap-3'><span className='grid h-10 w-10 place-items-center rounded-xl bg-[#5B2BC9] text-white'><Sparkles size={18}/></span><div className='mr-auto'><p className='text-[17px] font-semibold text-slate-900'>Snapshots</p><p className='text-[12.5px] text-slate-500'>Your clinic’s tiles, written from this client’s chart.</p></div>
         <button type='button' onClick={()=>setSnaps({})} className='inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2 text-[13.5px] font-semibold text-slate-700 hover:bg-slate-50'><SlidersHorizontal size={14}/> Reset</button>
         <button type='button' onClick={()=>setSnaps({clinical:true,safety:true,treatments:true,medications:true,results:true,visits:true})} className='inline-flex items-center gap-1.5 rounded-full bg-[#7C3AED] px-4 py-2 text-[13.5px] font-semibold text-white hover:bg-[#6D28D9]'><Sparkles size={14}/> Generate <span className='rounded-full bg-white/25 px-1.5 text-[11.5px]'>6</span></button></div>
        <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>{([['clinical','Clinical overview',Activity,'#1976D2','Who this client is clinically: medical history, diagnoses with dates and what they attend the clinic for.','Problems & diagnoses · Medical history · Treatment notes',()=>[...lines(p.medicalHistory).slice(0,3).map(x=>'History: '+x),...(d.encounters||[]).filter((e:Any)=>e.diagnosis&&e.diagnosis!=='Not recorded').slice(0,3).map((e:Any)=>`${fmtDate(String(e.visitDate||'').slice(0,10))}: ${e.diagnosis}`)]],
       ['safety','Safety & allergies',ShieldCheck,'#D32F2F','Everything safety-relevant before treating this client: allergies, active staff alerts and blood group.','Allergies · Alerts · Blood group',()=>[...lines(p.allergies).filter(x=>!/^(none|no known|nka)/i.test(x)).map(x=>'Allergy: '+x),...lines(p.alerts).map(x=>'Alert: '+x),...(p.bloodGroup?['Blood group: '+p.bloodGroup]:[])]],
       ['treatments','Recent treatments',FileText,'#455A64','The latest treatment notes, newest first: date, practitioner and what was done.','Treatment notes · Consultations',()=>(d.encounters||[]).slice().sort((x:Any,y:Any)=>String(y.visitDate).localeCompare(String(x.visitDate))).slice(0,5).map((e:Any)=>`${fmtDate(String(e.visitDate||'').slice(0,10))} · ${e.doctor||'—'} · ${e.chiefComplaint||e.diagnosis||e.title||'Consultation'}`)],
       ['medications','Medications',Pill,'#2E7D32','Current medicines prescribed by the clinic, with dose and frequency.','Medications · Prescriptions',()=>(d.prescriptions||[]).filter((m:Any)=>m.status!=='cancelled').slice(0,6).map((m:Any)=>[m.medicine,m.dose,m.frequency].filter(Boolean).join(' · '))],
       ['results','Results & measures',FlaskConical,'#7B1FA2','Recent results and measures recorded on visits, such as vitals and test reports.','Lab results · Vitals',()=>(d.encounters||[]).filter((e:Any)=>e.vitals||e.investigations||e.labResults).slice(0,5).map((e:Any)=>`${fmtDate(String(e.visitDate||'').slice(0,10))}: ${e.vitals||e.investigations||e.labResults}`)],
       ['visits','Visits & care plan',CalendarDays,'#EF6C00','The care journey: next booking, time since last visit, no-shows and sessions left on courses.','Appointments · Courses & packages · Treatment plans',()=>[upcoming[0]?`Next: ${upcoming[0].service||'Visit'} on ${fmtDate(String(upcoming[0].dateTime).slice(0,10))}`:'No upcoming booking.',sinceLast!=null?`${sinceLast} day(s) since the last visit.`:'No visit recorded yet.',`${ap.filter(a=>a.status==='no_show').length} no-show(s), ${ap.filter(a=>a.status==='cancelled').length} cancellation(s).`,...pkgs.filter((c:Any)=>!pkgDone(c)).slice(0,2).map((c:Any)=>`${c.package}: ${Math.max(0,n(c.purchased)+n(c.adjustments)-n(c.redeemed)-n(c.expired)-n(c.refunded))} session(s) left.`)]]] as [string,string,React.ComponentType<{size?:number;className?:string}>,string,string,string,()=>string[]][]).map(([k,l,I,c,desc,src,make])=>{const out=snaps[k]?make():[];return <div key={k} className='flex flex-col rounded-2xl border border-slate-200 bg-white'>
         <div className='flex-1 p-4'><p className='mb-3 flex items-center gap-2.5 text-[15px] font-semibold text-slate-900'><span className='grid h-8 w-8 place-items-center rounded-lg' style={{background:c+'14',color:c}}><I size={16}/></span>{l}</p>
          {snaps[k]?(out.length?<ul className='space-y-1.5 text-[13px] text-slate-700'>{out.map((x,i)=><li key={i} className='flex gap-2'><span className='mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full' style={{background:c}}/>{x}</li>)}</ul>:<p className='text-[13px] text-slate-500'>Nothing recorded for this client yet.</p>)
          :<><p className='text-[13px] leading-relaxed text-slate-600'>{desc}</p><button type='button' onClick={()=>setSnaps(x=>({...x,[k]:true}))} className='mt-3 rounded-full border border-slate-200 px-3 py-1 text-[12px] text-slate-600 hover:border-[#7C3AED] hover:text-[#7C3AED]'>Not generated yet</button></>}</div>
         <p className='border-t border-slate-100 px-4 py-2.5 text-[12px] text-slate-500'>{src}</p></div>;})}</div>
       </div>}
      </div>
     :tab==='emr'?<div className='space-y-5'>
       {p.id&&<MedicalHistoryHero patient={p} meds={medL.length} conditions={condL.length} onChanged={load}/>}
       <section className='overflow-hidden rounded-2xl bg-gradient-to-br from-[#2B1B6B] to-[#4B2A9B] p-5 text-white' aria-label='Patient summary'>
        <div className='flex items-start justify-between gap-3'><div><p className='text-[11px] font-semibold uppercase tracking-[.14em] text-white/60'>Patient summary</p><p className='mt-0.5 text-[12px] text-white/50'>Written from this client’s own records.</p></div><button type='button' onClick={()=>{setSumTick(t=>t+1);load();}} className='rounded-lg border border-white/25 px-3 py-1 text-[12.5px] hover:bg-white/10' data-tick={sumTick}>Regenerate</button></div>
        <p className='mt-3 text-[14.5px] leading-relaxed text-white/95'>{headline}</p>
        <div className='mt-4 grid gap-3 md:grid-cols-3'>
         <div className='rounded-xl bg-white/10 p-3'><p className='text-[11px] font-semibold uppercase tracking-wider text-amber-300'>Safety flags</p><ul className='mt-1.5 space-y-1 text-[13px] text-white/90'>{[...allergyL.map(x=>'Allergy: '+x),...alertL.map(x=>'Alert: '+x)].slice(0,4).map(x=><li key={x}>{x}</li>)}{!allergyL.length&&!alertL.length&&<li className='text-white/60'>No allergies or alerts recorded.</li>}</ul></div>
         <div className='rounded-xl bg-white/10 p-3'><p className='text-[11px] font-semibold uppercase tracking-wider text-white/60'>Medications</p><ul className='mt-1.5 space-y-1 text-[13px] text-white/90'>{medL.slice(0,5).map(x=><li key={x}>{x}</li>)}{!medL.length&&<li className='text-white/60'>No current medicines recorded.</li>}</ul></div>
         <div className='rounded-xl bg-white/10 p-3'><p className='text-[11px] font-semibold uppercase tracking-wider text-white/60'>Conditions</p><ul className='mt-1.5 space-y-1 text-[13px] text-white/90'>{condL.map(x=><li key={x}>{x}</li>)}{!condL.length&&<li className='text-white/60'>No medical history noted.</li>}</ul></div></div>
        {nextSteps.length>0&&<div className='mt-3 rounded-xl bg-white/10 p-3'><p className='text-[11px] font-semibold uppercase tracking-wider text-white/60'>Suggested next steps</p><ul className='mt-1.5 list-disc space-y-1 pl-5 text-[13px] text-white/90'>{nextSteps.map(x=><li key={x}>{x}</li>)}</ul></div>}
       </section>
       <div className='grid grid-cols-2 gap-3 md:grid-cols-4'>{emrCards.map(([l,c,go,col])=><button key={l} type='button' onClick={go} aria-expanded={['Forms','Photos','Allergies','Documents','Diagnoses'].includes(l)?emrOpen===l.toLowerCase():undefined} className={`flex items-center gap-3 rounded-xl border bg-white px-4 py-3 text-left transition hover:border-[#1976D2] ${emrOpen===l.toLowerCase()?'border-[#1976D2]':'border-slate-200'}`}><span className='h-8 w-1.5 shrink-0 rounded-full' style={{background:col}}/><span className='min-w-0 flex-1'><span className='block text-[14px] font-medium text-slate-900'>{l}</span><span className='block text-[12px] text-slate-500'>{c} record{c===1?'':'s'}</span></span><ChevronRight size={15} className='text-slate-400'/></button>)}</div>
       {emrOpen&&<div className='rounded-2xl border border-slate-200 bg-white p-4'><div className='mb-2 flex items-center justify-between'><h4 className='text-[14.5px] font-semibold capitalize text-slate-900'>{emrOpen}</h4><button type='button' onClick={()=>setEmrOpen('')} className='text-[12.5px] text-[#1976D2] hover:underline'>Close</button></div>
        {emrOpen==='allergies'?<AllergyList patient={p} onAdd={()=>setCdlg('allergy')} onChanged={load}/>
        :emrOpen==='diagnoses'?(!dxList.length?<p className='text-[13px] text-slate-500'>No diagnoses recorded.</p>:<ul className='divide-y divide-slate-100'>{dxList.map((e:Any)=><li key={e.id} className='flex items-center justify-between gap-3 py-2 text-[13.5px]'><span className='font-medium text-slate-900'>{e.diagnosis}</span><span className='text-[12.5px] text-slate-500'>{[e.doctor,e.visitDate?dOnly(e.visitDate):''].filter(Boolean).join(' · ')}</span></li>)}</ul>)
        :emrOpen==='forms'?(!(cons||[]).length?<p className='text-[13px] text-slate-500'>No consent forms on file.</p>:<ul className='divide-y divide-slate-100'>{(cons||[]).map(c=><li key={c.id} className='flex items-center justify-between gap-3 py-2 text-[13.5px]'><span><span className='font-medium capitalize text-slate-900'>{c.type||'Consent'}</span>{c.details&&<span className='block max-w-xl truncate text-[12.5px] text-slate-500'>{c.details}</span>}</span><span className='text-right text-[12.5px] text-slate-500'><Chip s={c.status}/>{c.signedAt&&<span className='mt-0.5 block'>{dOnly(c.signedAt)}</span>}</span></li>)}</ul>)
        :<>{(emrOpen==='photos'?photos:docs).length===0?<p className='text-[13px] text-slate-500'>{emrOpen==='photos'?'No photos uploaded yet.':'No documents uploaded yet.'}</p>:<ul className='divide-y divide-slate-100'>{(emrOpen==='photos'?photos:docs).map(x=><li key={x.id} className='flex items-center justify-between gap-3 py-2 text-[13.5px]'><span><span className='font-medium text-slate-900'>{x.fileName}</span><span className='block text-[12.5px] text-slate-500'>{[x.category,x.treatment].filter(Boolean).join(' · ')}</span></span><span className='text-right text-[12.5px] text-slate-500'>{x.sizeKb?`${x.sizeKb} KB`:''}{x.created_at?<span className='block'>{dOnly(x.created_at)}</span>:null}</span></li>)}</ul>}</>}
       </div>}
      </div>
     :tab==='memberships'?(mem===null?<div className='h-24 animate-pulse rounded-2xl bg-white'/>:<MembershipsPanel mem={mem} name={nm} invoices={d.invoices} onChanged={()=>{load();setMemTick(t=>t+1);}}/>)
     :tab==='images'?(canImages?<ClientImages patientId={String(p.id)} name={nm} data={imgs.data} error={imgs.error} reload={imgs.reload} todayService={todayService} onChanged={onImagesChanged}/>:<Empty text='Your role cannot see client images.'/>)
     :tab==='consentforms'&&p.id?<ConsentFormsPanel patientId={p.id} openId={formId}/>
     :tab==='giftcards'?<GiftCardsPanel name={nm} invoices={d.invoices}/>
     :tab==='activities'?<ActivitiesPanel name={nm} phone={p.phone} patient={p}/>
     :tab==='communications'?<CommsPanel comms={comms} phone={p.phone}/>
     :tab==='appointments'?<AppointmentTimeline appointments={ap} invoices={d.invoices} orgName={org.org_name||'Clinic'} canEdit={meta.can('appointments','edit')} canInvoice={meta.can('invoices','create')} onChanged={load} onRaise={onRaiseInvoice} onRebook={onRebookAppt} onBook={meta.can('appointments','create')?createItems[0][4]:undefined} onTogglePanel={()=>setPanel(v=>!v)}/>
     :tab==='prescriptions'?(d.prescriptions===null?<Empty text='Your role cannot see prescriptions.'/>:!rxVisits.length?<Empty text='No prescription has been written for this patient yet.'/>
      :<ul className='space-y-3'>{rxVisits.map(v=><li key={v.id} className='flex flex-wrap items-center gap-4 rounded-2xl border border-slate-100 bg-white p-4'>
        <div className='w-[120px]'><p className='text-[14px] font-medium'>{fmtDate(String(v.visitDate||'').slice(0,10))}</p><p className='text-[12.5px] text-muted'>{v.doctor}</p></div>
        <div className='min-w-[200px] flex-1'>{noted(v.diagnosis)?<p className='text-[14px] text-slate-900'>{v.diagnosis}</p>:noted(v.symptoms)&&<p className='text-[14px] text-slate-900'>{v.symptoms}</p>}<p className='text-[12.5px] text-muted'>{v.meds.map((m:Any)=>[m.medicine,m.frequency,m.duration].filter(Boolean).join(' · ')).join('  |  ')||'No medicines'}{v.status==='draft'?' · Draft':''}</p></div>
        <button type='button' className='btn-outline' onClick={()=>setRx(v.id)}><FileText size={14}/> View</button></li>)}</ul>)
     :tab==='services'?(!(d.treatmentplans||[]).length?<Empty text='No treatment plan yet.'/>:<div className='space-y-4'>
       {(d.treatmentplans||[]).length>0&&<div className='rounded-2xl border border-slate-100 bg-white'><h3 className='px-4 pt-4 font-semibold'>Treatment plans</h3><ul className='divide-y divide-slate-100'>{(d.treatmentplans||[]).map(t=><li key={t.id} className='flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-3'><div className='min-w-[200px] flex-1'><p className='text-[14px] font-medium'>{t.procedure}</p><p className='text-[12.5px] text-muted'>{[t.doctor,t.frequency,t.followUpDate&&`follow-up ${fmtDate(t.followUpDate)}`].filter(Boolean).join(' · ')}</p></div><p className='text-[13px] tabular-nums'>{n(t.completedSessions)}/{n(t.sessions)||1} sessions</p><Chip s={t.status}/></li>)}</ul></div>}
       </div>)
     :tab==='packages'?<PackagesPanel packages={d.customerpackages} ledger={d.packageledger} invoices={d.invoices} onChanged={load} onCreate={meta.can('customerpackages','create')?()=>goTo(`/module/packages/package-detail?new=1&prefill=${pre({customer:nm})}`):undefined}/>
     :/* financials */(d.invoices===null?<Empty text='Your role cannot see invoices.'/>:<FinancialsPanel invoices={d.invoices} payments={d.payments} patient={p} onChanged={load}/>)}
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
  {cdlg==='allergy'&&p.id&&<AddAllergyDialog patient={p} onClose={()=>setCdlg('')} onSaved={load}/>}
  {cdlg==='alerts'&&p.id&&<ClientAlertsDialog patient={p} onClose={()=>setCdlg('')} onSaved={load}/>}
  {cdlg==='card'&&<PaymentCardDialog onClose={()=>setCdlg('')}/>}
  {cdlg==='edit'&&p.id&&<EditClient patient={p} onClose={()=>setCdlg('')} onSaved={load}/>}
  {cdlg==='fields'&&p.id&&<CustomFieldsEditor patient={p} onClose={()=>setCdlg('')} onSaved={load}/>}
  {cdlg==='access'&&p.id&&<VisibilityDialog patient={p} onClose={()=>setCdlg('')} onSaved={load}/>}
  {cdlg==='mail'&&p.id&&<NewMailDialog patient={p} onClose={()=>setCdlg('')} onSent={load}/>}
 </div>;
}

type CardProps=React.ComponentProps<typeof FullCard>;
export default function PatientCard(props:CardProps){
 const meta=useMeta();
 const folder=!meta.can('patients','view')&&(meta.can('consents','view')||meta.can('patientfiles','view'));
 return folder?<ClientFolder {...props}/>:<FullCard {...props}/>;
}

type FolderTab='consentforms'|'images'|'packages';
/** a nurse's view of a client (Calendar → appointment): nothing about the client but their consent forms, images and packages */
function ClientFolder({name,id,formId,initialTab,onClose}:CardProps){
 const meta=useMeta();
 const [d,setD]=useState<Card|null>(null);const [err,setErr]=useState('');
 const [tab,setTab]=useState<FolderTab>(initialTab==='images'||initialTab==='packages'?initialTab:'consentforms');
 const load=useCallback(()=>{const q=id?`id=${encodeURIComponent(id)}`:`name=${encodeURIComponent(name||'')}`;return api<Card>(`/modules/patients/card?${q}`).then(setD).catch(e=>setErr(e.message));},[id,name]);
 useEffect(()=>{load();},[load]);
 // the photo viewer, camera and package dialogs catch their own Escape first
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[onClose]);
 const p=d?.patient||{};const nm=String(p.name||name||'');
 const canForms=meta.can('consents','view'),seePhotos=meta.can('patientfiles','view');const canImages=!!p.id&&seePhotos;const imgs=useClientImages(canImages?String(p.id):'');
 const live=(d?.customerpackages||[]).filter(c=>!['expired','completed','cancelled','refunded'].includes(c.status)).length;
 const tabs:{k:FolderTab;label:string;I:React.ComponentType<{size?:number}>;n:number|null;on:boolean}[]=[
  {k:'consentforms',label:'Consent forms',I:FileText,n:null,on:canForms},
  {k:'images',label:'Images',I:Images,n:imgs.data?imgs.data.photos.length:null,on:seePhotos},
  {k:'packages',label:'Packages',I:Package,n:d?.customerpackages?live:null,on:d?.customerpackages!==null}];
 return <div className='fixed inset-0 z-[70] flex bg-slate-900/30' role='dialog' aria-modal='true' aria-label={`Client — ${nm}`}>
  <div className='relative m-0 flex h-full w-full flex-col overflow-hidden bg-[#F4F7FA] md:m-4 md:ml-16 md:h-[calc(100%-2rem)] md:rounded-3xl md:shadow-2xl'>
   <header className='border-b border-slate-200 bg-white px-4 pb-3 pt-4 md:px-6'>
    <div className='flex items-center gap-3'>
     <span className='grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#28393F] text-[15px] font-semibold text-white'>{initials(nm)}</span>
     <div className='min-w-0 flex-1'><p className='truncate text-[17px] font-semibold text-slate-900'>{nm||'Client'}</p><p className='truncate text-[12.5px] text-slate-500'>{p.patientCode?`ID ${p.patientCode}`:'Client'}</p></div>
     <button type='button' onClick={onClose} aria-label='Close client' title='Close' className='grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#1F2A33] text-white hover:bg-black'><X size={18}/></button>
    </div>
    <nav aria-label='Client sections' className='mt-3 flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'>{tabs.filter(x=>x.on).map(x=>{const on=tab===x.k;return <button key={x.k} type='button' onClick={()=>setTab(x.k)} aria-current={on?'page':undefined}
     className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[14px] font-medium transition ${on?'bg-[#1976D2] text-white shadow-sm':'text-slate-700 hover:bg-slate-100'}`}><x.I size={16}/>{x.label}{x.n!==null&&<span className={`rounded-full px-2 py-0.5 text-[11.5px] ${on?'bg-white/20':'bg-slate-100 text-slate-600'}`}>{x.n}</span>}</button>;})}</nav>
   </header>
   <div className='flex-1 overflow-y-auto p-4 md:p-6'>
    {err?<p role='alert' className='rounded-lg bg-red-50 p-3 text-sm text-red-700'>{err}</p>:!d?<div className='h-40 animate-pulse rounded-2xl bg-white'/>
    :tab==='consentforms'?(canForms&&p.id?<ConsentFormsPanel patientId={String(p.id)} openId={formId}/>:<Empty text='Your role cannot see consent forms.'/>)
    :tab==='images'?(canImages?<ClientImages patientId={String(p.id)} name={nm} data={imgs.data} error={imgs.error} reload={imgs.reload} todayService='' onChanged={()=>{}}/>:<Empty text='Your role cannot see client images.'/>)
    :<PackagesPanel packages={d.customerpackages} ledger={d.packageledger} invoices={d.invoices} onChanged={load}/>}
   </div>
  </div>
 </div>;
}
