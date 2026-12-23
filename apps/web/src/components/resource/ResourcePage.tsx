'use client';
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {createPortal} from 'react-dom';
import DoctorHours from './DoctorHours';
import ReceiveDelivery from './ReceiveDelivery';
import PatientPickModal from './PatientPickModal';
import DoctorProfile from './DoctorProfile';
import PatientProfile from './PatientProfile';
import PatientCard from './PatientCard';
import AppointmentPopover from './AppointmentPopover';
import CheckoutSheet from './CheckoutSheet';
import InvoicePopup from '../InvoicePopup';
import VipBadge from '../VipBadge';
import NewSale from './NewSale';
import EditInvoice from './EditInvoice';
import InvoiceShared,{SendPreview,type Shared} from './InvoiceShared';
import PayLayout from './PayLayout';
import LinkedRecord from './LinkedRecord';
import {Receipt as Receipt2,Sparkles,Tag,TrendingDown,Layers,Percent,ArrowRight,Banknote,Building2,Stethoscope,Pill,Syringe,ClipboardList,Activity,Clock as Clock2,Target,Megaphone,CreditCard,Cloud,BarChart3,Plug as Plug2,Boxes,Wallet as Wallet2,AlertTriangle,TrendingUp,PhoneCall,PhoneIncoming,PhoneMissed,CalendarCheck,Timer as Timer2,Phone as PhoneIcon,MessageCircle,Mail as MailIcon,MapPin,Clock as ClockIcon,Users,List as ListIcon,Columns3,X as XIcon,Plus,Search,Download,RefreshCw,Eye,Pencil,ChevronLeft,ChevronRight,CheckCircle2,Upload,Printer,MoreHorizontal,ArrowUpDown,Zap} from 'lucide-react';
import {serviceColour} from '@/lib/serviceColour';
import UserList from './UserList';
import {api} from '@/lib/api';
import {useMeta2,Mod,Sub,Row,Action,Resource,Field,useMeta} from '@/lib/meta';
import {fmtValue,money,pretty,printRecord,downloadCsv,fmtDate,titleCase} from '@/lib/format';
import {printInvoice,printReceipt,printAppointmentSlip} from '@/lib/printDoc';
import {sendPlan,sendByServer,noteOpened,openApp,whatsappApp,gmailCompose,type SendPlan} from '@/lib/invoiceShare';
import {Modal,FormFields,missingRequired,useToast} from '../ui';
import {useAuth} from '../AuthProvider';
import RxModal from '../RxModal';
import NewRxModal,{RX_FORM_ROLES} from '../NewRxModal';
import {PlatformsView,InboxView} from './social';
import DistributeView from './DistributeView';
import DayBookView from './DayBookView';
import {useLive} from '@/lib/live';
import {rectOf,viewport} from '@/lib/zoom';
import InsightsView from './InsightsView';
import AgentReportView from './AgentReportView';
import ReorderView from './ReorderView';
import OrgSetupView from './OrgSetupView';
import {PieChart} from '../reports/charts';
import {KanbanView,CalendarView,TodayReport,SessionCard,SessionGrid,GalleryView,AnalyticsView,AvailabilityView,DuplicatesView,MatrixView,AuditView,OverviewView,ImportPanel,ImportPage,Status} from './views';

const sub$=(s:string,r:Row,input:any={})=>s.replace(/\$(\w+)/g,(_,k)=>String(input[k]??r.payload[k]??''));
function LeadJourney({lead}:{lead:Row}){
 const JOURNEY:[string,string][]=useMeta().lists.leadJourney||[];
 const CLOSED:Record<string,string>={lost:'Lost',not_interested:'Not interested',no_response:'No response',cancelled:'Cancelled'};
 const lost=lead.status in CLOSED;const idx=Math.max(0,JOURNEY.findIndex(j=>j[0]===lead.status));const calls=Number(lead.payload.callCount)||0;
 return <div className='mb-5 rounded-2xl border border-slate-100 bg-slate-50/60 p-4'>
  <div className='flex flex-wrap items-center justify-between gap-2 mb-3'><p className='text-[12px] text-muted'>{lead.payload.leadCode?<b className='text-ink mr-1'>{lead.payload.leadCode}</b>:null}Journey · salesperson <b className='text-ink'>{lead.payload.owner||'Unassigned'}</b>{lead.payload.offeredPackage?<> · offered <b className='text-ink'>{lead.payload.offeredPackage}</b></>:null}</p><p className='text-[12px] text-muted'>{calls} call{calls===1?'':'s'}{lead.payload.lastContactedAt?` · last ${fmtDate(lead.payload.lastContactedAt)}`:''}</p></div>
  {lost?<div className='rounded-xl bg-red-50 text-red-700 text-sm px-3 py-2'>{CLOSED[lead.status]}{lead.payload.lostReason?` — ${lead.payload.lostReason}`:''}{lead.status!=='lost'?' · it can be re-opened with Change Stage':''}</div>:
  <ol className='flex items-center'>{JOURNEY.map(([k,l],i)=>{const done=i<=idx;return <li key={k} className='flex-1 flex flex-col items-center relative'>
   {i>0&&<span className={`absolute top-[11px] right-1/2 w-full h-0.5 ${i<=idx?'bg-teal':'bg-slate-200'}`}/>}
   <span className={`relative z-[1] w-6 h-6 rounded-full grid place-items-center text-[11px] font-semibold ${done?'bg-teal text-white':'bg-white border border-slate-300 text-muted'} ${i===idx?'ring-4 ring-teal/15':''}`}>{done&&i<idx?'✓':i+1}</span>
   <span className={`mt-1.5 text-[10.5px] text-center leading-tight ${i===idx?'font-semibold text-ink':'text-muted'}`}>{l}</span></li>;})}</ol>}
  {Array.isArray(lead.payload.assignmentHistory)&&lead.payload.assignmentHistory.length>0&&<details className='mt-3 text-[12px]'>
   <summary className='cursor-pointer text-muted'>Assignment history · first owner <b className='text-ink'>{lead.payload.originalOwner||lead.payload.assignmentHistory[0].to}</b> · {lead.payload.assignmentHistory.length} change{lead.payload.assignmentHistory.length===1?'':'s'}</summary>
   <ol className='mt-2 space-y-1'>{[...lead.payload.assignmentHistory].reverse().map((h:any,i:number)=><li key={i} className='flex flex-wrap gap-x-2'><span className='text-muted'>{fmtDate(h.at)}</span><span>{h.from?<>{h.from} → </>:null}<b>{h.to}</b></span><span className='text-muted'>· {String(h.how||'').replace(/_/g,' ')} by {h.by}</span></li>)}</ol></details>}
 </div>;
}

function FloatingMenu({at,onClose,children}:{at:DOMRect;onClose:()=>void;children:React.ReactNode}){
 const box=useRef<HTMLDivElement>(null);const [pos,setPos]=useState<{top:number;left:number}|null>(null);
 React.useLayoutEffect(()=>{const el=box.current;if(!el)return;const h=el.offsetHeight,w=el.offsetWidth,gap=4,pad=8;
  const vp=viewport();const below=at.bottom+gap;const top=below+h<=vp.height-pad?below:Math.max(pad,at.top-gap-h);
  setPos({top,left:Math.min(Math.max(pad,at.right-w),vp.width-w-pad)});},[at]);
 useEffect(()=>{
  const scroll=(e:Event)=>{if(box.current&&e.target instanceof Node&&box.current.contains(e.target))return;onClose();};
  const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};
  window.addEventListener('scroll',scroll,true);window.addEventListener('resize',onClose);window.addEventListener('keydown',esc);
  return()=>{window.removeEventListener('scroll',scroll,true);window.removeEventListener('resize',onClose);window.removeEventListener('keydown',esc);};},[onClose]);
 if(typeof document==='undefined')return null;
 return createPortal(<><div className='fixed inset-0 z-[900]' onClick={e=>{e.stopPropagation();onClose();}}/>
  <div ref={box} role='menu' onClick={e=>e.stopPropagation()} style={{position:'fixed',top:pos?.top??-9999,left:pos?.left??-9999,visibility:pos?'visible':'hidden'}} className='z-[901] w-56 bg-white border border-slate-200 rounded-xl shadow-xl py-1 max-h-80 overflow-y-auto'>{children}</div></>,document.body);
}

// Last result per list URL: a revisited screen paints instantly, then refreshes from the server.
// Lives only in this tab's memory and is cleared by the full reload on logout.
const listCache=new Map<string,{data:Row[];total:number}>();
export default function ResourcePage({mod,sub,embed}:{mod:Mod;sub:Sub;embed?:{open:number;onChanged:()=>void}}){
 const meta=useMeta2();const {user}=useAuth();const toast=useToast();const router=useRouter();const sp=useSearchParams();
 const res=meta.resources[sub.resource] as Resource|undefined;
 const view=sub.view||'table';const isWS=view==='workspace';const isFU=view==='followups';const isCL=view==='calllog';const isPR=view==='productlist';const isHUB=view==='hub';const isAP=view==='applist';const isDS=view==='docschedule';const isQU=view==='queue';const isPT=view==='patientlist';const isCR=view==='clinical';const isDC=view==='doctors';const isSV=view==='servicelist';const isPK=view==='packagelist';const isBT=view==='batchlist';const isSU=view==='supplierlist';const isIV=view==='invlist';const isPY=view==='paylist';const isRF=view==='reflist';const isUS=view==='userlist';const isDB=view==='daybook';const isPO=view==='polist';const isGR=view==='goodsrecv';const isMV=view==='movelist';const isTR=view==='translist';const isLG=view==='ledger';const isMB=view==='memberlist';const isSC=view==='svccats';const isPH=view==='pricehist';const isSP=view==='svcperf';const isCust=sub.resource==='customers';
 const [rowsRaw,setRows]=useState<Row[]>([]);const [totalRaw,setTotal]=useState(0);const [loading,setLoading]=useState(true);const [error,setError]=useState('');
 const [q,setQ]=useState(sp.get('q')||'');const [status,setStatus]=useState('');const [page,setPage]=useState(1);const [sort,setSort]=useState('created_at');const [dir,setDir]=useState<'ASC'|'DESC'>('DESC');
 const [ivStat,setIvStat]=useState('');const [ivWhen,setIvWhen]=useState('');const [ivDue,setIvDue]=useState(false);const [ivShow,setIvShow]=useState(40);const [pyStat,setPyStat]=useState('');const [pyWhen,setPyWhen]=useState('');const [pyMethod,setPyMethod]=useState('');const [pyShow,setPyShow]=useState(40);const [rfStat,setRfStat]=useState('');const [rfWhen,setRfWhen]=useState('');const rfShow=24;
 const [usRole,setUsRole]=useState('');const [usStat,setUsStat]=useState('');const [usSeen,setUsSeen]=useState('');const [usShow,setUsShow]=useState(30);
 useEffect(()=>{setUsRole('');setUsStat('');setUsSeen('');},[sub.slug]);
 useEffect(()=>{setIvStat('');setIvWhen('');setIvDue(false);setPyStat('');setPyWhen('');setPyMethod('');setRfStat('');setRfWhen('');},[sub.slug]);
 const [poStat,setPoStat]=useState('');const [poSup,setPoSup]=useState('');const [poWhen,setPoWhen]=useState('');const [poLateOnly,setPoLateOnly]=useState(false);const [poShow,setPoShow]=useState(24);const [grSup,setGrSup]=useState('');const [grProd,setGrProd]=useState('');const [grWhen,setGrWhen]=useState('');const [grShow,setGrShow]=useState(40);const [suStat,setSuStat]=useState('');const [suOpen,setSuOpen]=useState(false);const [poAll,setPoAll]=useState<Row[]>([]);const [rcvFor,setRcvFor]=useState<Row|null>(null);
 useEffect(()=>{setPoStat('');setPoSup('');setPoWhen('');setPoLateOnly(false);setGrSup('');setGrProd('');setGrWhen('');setSuStat('');setSuOpen(false);},[sub.slug]);
 const loadPo=useCallback(()=>{if((isSU||isGR)&&meta.can('purchaseorders','view'))api<any>('/modules/purchaseorders?limit=1000').then(r=>setPoAll(r.data)).catch(()=>{});},[isSU,isGR,meta.loaded]);
 const [btStat,setBtStat]=useState('');const [btProd,setBtProd]=useState('');const [btSup,setBtSup]=useState('');const [btWhen,setBtWhen]=useState<'all'|'expired'|'30'|'60'|'90'>('all');const [btShow,setBtShow]=useState(40);
 const [mvType,setMvType]=useState('');const [mvProd,setMvProd]=useState('');const [mvWhen,setMvWhen]=useState<'all'|'7'|'30'|'90'>('all');const [mvShow,setMvShow]=useState(40);
 const [trStat,setTrStat]=useState('');const [trBr,setTrBr]=useState('');const [trProd,setTrProd]=useState('');const [trWhen,setTrWhen]=useState<'all'|'30'|'90'>('all');const trShow=24;
 useEffect(()=>{setBtStat('');setBtProd('');setBtSup('');setBtWhen('all');setMvType('');setMvProd('');setMvWhen('all');setTrStat('');setTrBr('');setTrProd('');setTrWhen('all');},[sub.slug]);
 const [pkStat,setPkStat]=useState('');const [pkSvc,setPkSvc]=useState('');const [pkBand,setPkBand]=useState('');const [lgType,setLgType]=useState('');const [lgWhen,setLgWhen]=useState<'all'|'7'|'30'|'90'>('all');const [lgShow,setLgShow]=useState(40);const [mbTier,setMbTier]=useState('');const [mbStat,setMbStat]=useState('');const [mbSoon,setMbSoon]=useState(false);
 useEffect(()=>{setPkStat('');setPkSvc('');setPkBand('');setLgType('');setLgWhen('all');setMbTier('');setMbStat('');setMbSoon(false);},[sub.slug]);
 const [svCat,setSvCat]=useState('');const [svStat,setSvStat]=useState('');const [svDoc,setSvDoc]=useState('');const [svBr,setSvBr]=useState('');const [svBand,setSvBand]=useState('');const [svCons,setSvCons]=useState<''|'yes'|'no'>('');const [svShow,setSvShow]=useState(24);const [scStat,setScStat]=useState('');
 const [phSvc,setPhSvc]=useState('');const [phDir,setPhDir]=useState<''|'up'|'down'>('');const [phStat,setPhStat]=useState('');const [phWhen,setPhWhen]=useState<'all'|'30'|'90'|'365'>('all');const [phShow,setPhShow]=useState(40);
 const [spDoc,setSpDoc]=useState('');const [spWhen,setSpWhen]=useState<'all'|'30'|'90'|'365'>('all');const [svcAll,setSvcAll]=useState<Row[]>([]);
 useEffect(()=>{if((isSC||isSP)&&meta.can('services','view'))api<any>('/modules/services?limit=1000').then(r=>setSvcAll(r.data)).catch(()=>{});},[isSC,isSP,meta.loaded]);
 useEffect(()=>{setSvCat('');setSvStat('');setSvDoc('');setSvBr('');setSvBand('');setSvCons('');setScStat('');setPhSvc('');setPhDir('');setPhStat('');setPhWhen('all');setSpDoc('');setSpWhen('all');setSvShow(24);},[sub.slug]);
 const [dcSpec,setDcSpec]=useState('');const [dcSvc,setDcSvc]=useState('');const [dcDay,setDcDay]=useState('');const [dcStat,setDcStat]=useState('');const [dcFlag,setDcFlag]=useState<''|'today'|'away'|'nohours'>('');const [dcHoursFor,setDcHours]=useState<Row|null>(null);const [dcSched,setDcSched]=useState<Row[]>([]);const [dcAppt,setDcAppt]=useState<Row[]>([]);
 const loadDc=useCallback(()=>{if(!isDC)return;if(meta.can('schedules','view'))api<any>('/modules/schedules?limit=1000').then(r=>setDcSched(r.data)).catch(()=>{});if(meta.can('appointments','view'))api<any>('/modules/appointments?limit=1000').then(r=>setDcAppt(r.data)).catch(()=>{});},[isDC,meta.loaded]);
 const [crPersonF,setCrPersonF]=useState('');const [crStat,setCrStat]=useState('');const [crWhen,setCrWhen]=useState<'all'|'today'|'7'|'30'>('all');const [crShow,setCrShow]=useState(30);
 useEffect(()=>{setCrStat('');setCrPersonF('');setCrWhen('all');setCrShow(30);},[sub.slug]);
 const [ptGender,setPtGender]=useState('');const [ptBloodF,setPtBloodF]=useState('');const [ptStat,setPtStat]=useState('');const [ptAgeF,setPtAgeF]=useState('');const [ptFlag,setPtFlag]=useState<''|'allergy'|'alert'|'history'>('');const [ptShow,setPtShow]=useState(24);const [ptTab,setPtTab]=useState<'all'|'active'|'inactive'|'new'|'vip'>('all');const [ptAsc,setPtAsc]=useState(false);const [ptMenu,setPtMenu]=useState(false);const [ptColsOpen,setPtColsOpen]=useState(false);const [ptHide,setPtHide]=useState<string[]>([]);const [ptPick,setPtPick]=useState<string[]>([]);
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
 const [detail,setDetail]=useState<Row|null>(null);
 // calendar: the appointment popup, the patient card, and checkout
 // Memberships also lists the VIP clients. VIP is automatic, so they come from the clients, not from membership records.
 const [mbVips,setMbVips]=useState<Row[]>([]);
 // a role that cannot see clients (a call centre agent, say) gets the membership records only
 const canMbVip=meta.can('patients','view');
 useEffect(()=>{if(isMB&&canMbVip)api<any>('/modules/patients?limit=1000').then(r=>setMbVips((r.data as Row[]).filter(x=>x.payload.vip&&x.status!=='archived'))).catch(()=>{});},[isMB,canMbVip,tick]);
 const [apPop,setApPop]=useState<Row|null>(null);const [ptCard,setPtCard]=useState<{name:string;id?:string;form?:string;tab?:'summary'|'financials'|'appointments'|'consentforms'|'images'|'packages'}|null>(null);
 // ?client=<id>&card=consentforms&form=<id>: opens that client's card on the saved consent form (after submitting one)
 useEffect(()=>{const c=sp.get('client');if(c&&sp.get('card')==='consentforms')setPtCard({name:'',id:c,tab:'consentforms',form:sp.get('form')||undefined});},[sp]);const [apBusy,setApBusy]=useState(false);const [checkout,setCheckout]=useState<{id:string;row?:Row;patient:string}|null>(null);
 const [sale,setSale]=useState<{patient?:string;preset?:{kind:'service'|'package';name:string;employee?:string}[];appointment?:string;row?:Row;invoiceId?:string}|null>(null);
 const rebookFor=(name:string)=>router.push(`/module/appointments/appointment-list?new=1&prefill=${encodeURIComponent(JSON.stringify({customer:name,patient:name}))}`);
 const rebook=(r0:Row)=>{const q=r0.payload;openForm('create',undefined,{customer:q.customer,patient:q.patient,patientId:q.patientId,phone:q.phone,age:q.age,email:q.email,area:q.area,doctor:q.doctor,service:q.service,duration:q.duration});};
 const [rxView,setRxView]=useState<{kind:'prescriptions'|'encounters';id:string}|null>(null);
 // the patient search shown before every new appointment; holds what was already chosen (slot, doctor, service, patient)
 const [pickPatient,setPickPatient]=useState<Record<string,any>|false>(false);
 const [newRx,setNewRx]=useState<{encounter:Row|null}|null>(null);const rxForm=RX_FORM_ROLES.includes(String(user?.role));const RXK=['prescriptions','encounters'];const [related,setRelated]=useState<any>(null);const [tab,setTab]=useState<'details'|'related'|'activity'>('details');
 const [act,setAct]=useState<{action:Action;row:Row|null;ids?:string[];values:Record<string,any>}|null>(null);const [result,setResult]=useState<any>(null);const [importOpen,setImportOpen]=useState(false);
 const [menu,setMenu]=useState('');const [menuAt,setMenuAt]=useState<DOMRect|null>(null);const [busy,setBusy]=useState(false);const [formErr,setFormErr]=useState('');const [note,setNote]=useState('');
 // Invoice → Send by WhatsApp / Email, with the invoice PDF attached (lib/invoiceShare)
 const [shared,setShared]=useState<Shared|null>(null);
 const pdfFor=act&&!act.ids&&act.row&&res?.key==='invoices'&&act.action.key==='send'&&['WhatsApp','Email'].includes(act.values.channel)?act.row.id:'';
 // Send's message and what it will do (the server attaches the PDF and sends it, or what has to be connected first), fetched as the channel is picked
 const planKey=pdfFor?`${pdfFor}|${act?.values.channel}`:'';
 const [plan,setPlan]=useState<{key:string;p?:SendPlan;err?:string}|null>(null);
 useEffect(()=>{if(!planKey)return;let live=true;const [id,ch]=planKey.split('|');setPlan({key:planKey});
  sendPlan(id,ch).then(p=>{if(live)setPlan({key:planKey,p});},(e:any)=>{if(live)setPlan({key:planKey,err:e.message});});
  return ()=>{live=false;};},[planKey]);
 useEffect(()=>{if(!act){setShared(null);setPlan(null);}},[act]);
 const sendPlanNow=plan?.key===planKey?plan.p:undefined;
 const [doctors,setDoctors]=useState<string[]>([]);
 // a role that books appointments but cannot open the staff list (the call center) gets the doctors' names from the booking list
 const bookingDoctors=()=>api<{doctors:string[]}>('/modules/appointments/doctors').then(r=>r.doctors);
 // the calendar's doctor filter lists the doctors who see clients now (as the doctor schedule does), not those on leave or gone
 useEffect(()=>{if(sub.resource!=='appointments'||view!=='calendar')return;if(meta.can('staff','view'))api<any>('/modules/staff?limit=100&where='+encodeURIComponent(JSON.stringify({role:'doctor'}))).then(r=>setDoctors(r.data.filter((x:Row)=>x.status==='active').map((x:Row)=>x.payload.name))).catch(()=>{});else if(meta.can('appointments','view'))bookingDoctors().then(setDoctors).catch(()=>{});},[sub.resource,view,meta.loaded]);
 useEffect(()=>{if(!isDS)return;if(meta.can('staff','view'))api<any>('/modules/staff?limit=100&where='+encodeURIComponent(JSON.stringify({role:'doctor'}))).then(r=>setDsNames(r.data.filter((x:Row)=>x.status==='active').map((x:Row)=>String(x.payload.name)))).catch(()=>{});else if(meta.can('appointments','view'))bookingDoctors().then(setDsNames).catch(()=>{});},[isDS,meta.loaded]);
 const [layout,setLayout]=useState<'cards'|'table'>('cards');
 const [lookups,setLookups]=useState<Record<string,string[]>>({});
 const lookupCache=useRef<Record<string,string[]>>({});
 const LOOKUP:Record<string,[string,Record<string,string>|null]>={customer:['customers',null],interestedService:['services',null],services:['services',null],patient:['patients',null],doctor:['staff',{role:'doctor'}],assignedDoctor:['staff',{role:'doctor'}],service:['services',null],supplier:['suppliers',null],product:['products',null],package:['packages',null],branch:['branches',null]};
 const lookupRes=useMemo(()=>Object.fromEntries(Object.entries(LOOKUP).map(([k,v])=>[k,v[0]])) as Record<string,string>,[]);
 const needLookups=useCallback(async(fields:Field[])=>{
  const out:Record<string,string[]>={};
  for(const f of fields){const L=LOOKUP[f.key];if(!L||(f.type!=='text'&&f.type!=='list'))continue;
   // the doctor picker for a role that books appointments but cannot open the staff list (the call center)
   const viaBooking=L[0]==='staff'&&!meta.can('staff','view')&&meta.can('appointments','view');
   if(!viaBooking&&!meta.can(L[0],'view'))continue;
   const ck=viaBooking?'booking-doctors':L[0]+JSON.stringify(L[1]);
   if(!lookupCache.current[ck]){try{if(viaBooking)lookupCache.current[ck]=(await api<{doctors:string[]}>('/modules/appointments/doctors')).doctors;else{const r=await api<any>(`/modules/${L[0]}?limit=500${L[1]?`&where=${encodeURIComponent(JSON.stringify(L[1]))}`:''}`);const tf=meta.resources[L[0]]?.titleField||'name';lookupCache.current[ck]=r.data.filter((x:Row)=>x.status!=='archived').map((x:Row)=>String(x.payload[tf]));}}catch{lookupCache.current[ck]=[];}}
   out[f.key]=lookupCache.current[ck];}
  setLookups(out);
 },[meta]);
 const refreshLookups=()=>{lookupCache.current={};needLookups(form&&res?res.fields:(act?.action.inputs||[]));};
 const limit=isWS||isFU||isCL||isPR||isHUB||isAP||isDS||isQU||isPT||isCR||isDC||isSV||isSC||isPH||isSP||isPK||isLG||isMB||isBT||isMV||isTR||isSU||isPO||isGR||isIV||isPY||isRF||isUS?1000:view==='table'?20:view==='gallery'?60:1000;
 const bump=()=>{setTick(t=>t+1);embed?.onChanged();};
 useLive(()=>{if(!form&&!act&&!detail&&!importOpen)bump();},30000);
 useEffect(()=>{loadDc()},[loadDc,tick]);
 useEffect(()=>{loadPo()},[loadPo,tick]);
 useEffect(()=>{if(form&&res)needLookups(res.fields.filter(f=>!f.readOnly&&!f.hidden));else if(act?.action.inputs)needLookups(act.action.inputs);},[!!form,act?.action.key]);
 // Appointment form: Service lists only what the chosen doctor offers (services.doctors), so the doctor comes first
 const apForm=!!form&&res?.key==='appointments';
 const [apSvcList,setApSvcList]=useState<Row[]|null>(null);
 useEffect(()=>{if(apForm)api<any>('/modules/services?limit=1000').then(r=>setApSvcList((r.data||[]).filter((x:Row)=>x.status==='active'))).catch(()=>setApSvcList([]));},[apForm]);
 // only a doctor picked from the list counts (not half-typed text); without the list, trust what was typed
 const fmTyped=apForm?String(form!.values.doctor||'').trim():'';const knownDocs=lookups.doctor||[];
 const fmDoc=!fmTyped?'':!knownDocs.length?fmTyped:knownDocs.find(d=>d.toLowerCase()===fmTyped.toLowerCase())||'';
 const docList=(s:Row)=>(Array.isArray(s.payload.doctors)?s.payload.doctors:String(s.payload.doctors||'').split(/[,;]/)).map((x:any)=>String(x).trim().toLowerCase()).filter(Boolean);
 const servicesFor=(doc:string)=>(apSvcList||[]).filter(s=>docList(s).includes(doc.toLowerCase())).map(s=>String(s.payload.name));
 const fmSvcs=fmDoc?servicesFor(fmDoc):[];
 const apLookups=apForm?{...lookups,service:fmSvcs}:lookups;
 // Patient Name is typed (no customer dropdown); Patient ID is set from the found patient and cannot be edited
 const apLookupRes=useMemo(()=>{if(!apForm)return lookupRes;const {customer:_c,...rest}=lookupRes;return rest;},[apForm,lookupRes]);
 const apFixed=apForm?(user?.role==='doctor'?['patientId','doctor']:['patientId']):undefined;
 const areaFrom=(addr:string)=>{const opts=meta.optionsFor('appointments','area');const a=addr.toLowerCase();return opts.find(o=>a.includes(o.toLowerCase()))||'';};
 const apLocked=apForm&&!fmDoc?{service:fmTyped?'Pick the doctor from the list':'Choose the doctor first'}:undefined;
 const apHints=apForm&&fmDoc&&apSvcList?{service:fmSvcs.length?`${fmSvcs.length} service${fmSvcs.length>1?'s':''} offered by ${fmDoc}`:`${fmDoc} has no services yet. Add this doctor to a service under Services.`}:undefined;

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
  // the customer workspace loads every row once and pages them here, so the server is always asked for its first page
  const url=`/modules/${res.key}?${query(isWS?1:page,limit)}`;const hit=listCache.get(url);
  if(hit){setRows(hit.data);setTotal(hit.total);setLoading(false);}else setLoading(true);
  setError('');
  try{const r=await api<{data:Row[];pagination:{total:number}}>(url);listCache.set(url,{data:r.data,total:r.pagination.total});setRows(r.data);setTotal(r.pagination.total);if(!hit)setSel({});}catch(e:any){setError(e.message)}finally{setLoading(false)}
 },[res,view,query,page,limit,range,isWS]);
 // only debounce while the user is typing a search; everything else loads immediately
 useEffect(()=>{const t=setTimeout(load,q?180:0);return()=>clearTimeout(t)},[load,tick]);
 useEffect(()=>{setPage(1)},[q,status,sub.slug,fSource,fOwner,fPriority,fCreated,mode]);
 useEffect(()=>{if(!isWS)return;Promise.all([api<any>(`/modules/${sub.resource}/stats?groupBy=source`),isCust?Promise.resolve({groups:[]}):api<any>(`/modules/${sub.resource}/stats?groupBy=owner`)]).then(([a,b])=>setWsOpts({sources:a.groups.map((g:any)=>g.key).filter((k:string)=>k&&k!=='—'),owners:b.groups.map((g:any)=>g.key).filter((k:string)=>k&&k!=='—')})).catch(()=>{});},[isWS,isCust,sub.resource,tick]);

 const canDo=(a:string)=>!!res&&meta.can(res.key,a);
 // a doctor changes or signs only their own notes and prescriptions; a colleague's stays readable and printable (the server enforces the same)
 const othersNote=useCallback((r:Row)=>{const lc=(v:any)=>String(v??'').trim().toLowerCase();return user?.role==='doctor'&&(res?.key==='encounters'||res?.key==='prescriptions')&&lc(r.payload.doctor)!==''&&lc(r.payload.doctor)!==lc(user.name);},[user,res]);
 const rowActions=useCallback((r:Row)=>(res?.actions||[]).filter(a=>a.scope==='row'&&meta.allowed(res!.key,a)&&(!a.from||a.from.includes(r.status))&&!(a.key==='redeem_package'&&!(Number(r.hints?.packageSessions)>0))&&a.key!=='running_late'&&!(othersNote(r)&&!['print','dispense'].includes(a.key))),[res,meta,othersNote]);
 const pageActions=useMemo(()=>(res?.actions||[]).filter(a=>a.scope==='page'&&meta.allowed(res!.key,a)),[res,meta]);
 const editable=(r:Row)=>!!res&&!res.immutable&&canDo('edit')&&!othersNote(r)&&!(res.lockedStatuses?.includes(r.status)&&!res.lockedAllow?.length&&false);

 const opened=useRef(false);
 // embedded in Appointments → Report: the "Create Appointment" button opens the patient search, then the form, right there
 useEffect(()=>{if(!embed||!embed.open||!res||!meta.loaded)return;if(!canDo('create')){toast.push('err','No permission to create appointments');return;}if(meta.can('patients','view'))setPickPatient({});else setForm({mode:'create',values:{},dirty:false});},[embed?.open]);
 useEffect(()=>{if(!res||opened.current||!meta.loaded)return;
  // ?pick=1 (from Appointments → Report "Create Appointment"): start with the patient search
  if(sp.get('pick')==='1'&&res.key==='appointments'&&canDo('create')){opened.current=true;if(meta.can('patients','view'))setPickPatient({});else setForm({mode:'create',values:{},dirty:false});return;}
  // ?open=<id> (from the client card → Financials → Edit Invoice): open that invoice's detail
  const oid=sp.get('open');if(oid){opened.current=true;api<Row>(`/modules/${res.key}/${oid}`).then(r=>setDetail((r as any).data||r)).catch(e=>toast.push('err',e.message));return;}
  // ?edit=<id> (from Appointments → Report): open that record in the edit form
  const eid=sp.get('edit');if(eid&&canDo('edit')){opened.current=true;api<Row>(`/modules/${res.key}/${eid}`).then(r=>openForm('edit',(r as any).data||r)).catch(e=>toast.push('err',e.message));return;}
  // ?import=1 (from Leads → ⋯ → Import): open the Excel/CSV import panel
  if(sp.get('import')==='1'&&canDo('create')){opened.current=true;setImportOpen(true);return;}
  if((sp.get('new')==='1'||sub.openCreate)&&canDo('create')&&!res.noCreate&&res.key!=='patients'){opened.current=true;if(res.key==='invoices'){let pr:any={};try{pr=JSON.parse(sp.get('prefill')||'{}')}catch{}setSale({patient:String(pr.customer||pr.patient||'')});return;}if(res.key==='packages'||res.key==='services'){router.replace(res.key==='packages'?'/packages/new':'/services/new');return;}let pre:any={};try{pre=JSON.parse(sp.get('prefill')||'{}')}catch{}if(res.key==='appointments'){openForm('create',undefined,pre);return;}setForm({mode:'create',values:pre,dirty:false});}
 },[res,meta.loaded]);
 useEffect(()=>{if(!detail||!res){setRelated(null);return;}setTab('details');api(`/modules/${res.key}/${detail.id}/related`).then(setRelated).catch(()=>setRelated({groups:[]}))},[detail?.id]);

 if(!meta.loaded)return <div className='panel text-muted'>Loading workspace…</div>;
 if(!res)return <div className='panel'>This sub-module is not configured.</div>;
 if(!canDo('view'))return <div className='panel text-center py-16'><h3 className='font-semibold'>Access denied</h3><p className='text-sm text-muted mt-1'>Your role ({user?.role}) does not have permission to view {res.label}.</p></div>;

 const cols=(sub.columns||res.columns).filter(k=>k!=='status').map(k=>({key:k,f:res.fields.find(f=>f.key===k)}));
 const writable=(fs:Field[])=>fs.filter(f=>!f.readOnly&&!f.hidden);
 const formList=(fs:Field[])=>writable(fs).filter(f=>!res?.formFields||res.formFields.includes(f.key));
 const titleOf=(r:Row)=>String(r.payload[res.titleField]??r.id.slice(0,8));

 const finishAction=(r:any)=>{
  toast.push('ok',r.message);
  if(r.created?.length)toast.push('info',`Created: ${r.created.map((c:any)=>meta.resources[c.resource]?.singular||c.resource).join(', ')}`);
  const pay=r.created?.find((c:any)=>c.resource==='payments'),invc=r.created?.find((c:any)=>c.resource==='invoices');
  if(pay||invc)setTimeout(async()=>{try{if(pay){const row=await api<any>(`/modules/payments/${pay.id}`);if(row.status==='verified'&&window.confirm('Payment recorded. Print the receipt now?'))printReceipt(row);}else if(invc){const row=await api<any>(`/modules/invoices/${invc.id}`);if(window.confirm(`Invoice ${row.payload.invoiceNo} is ready. Print it now?`))printInvoice(row);}}catch{}},400);
  if(r.data?.url)window.open(r.data.url,'_blank','noopener');
  if(r.data?.view)setResult(r.data.view);
  setAct(null);setDetail(d=>d&&r.record&&r.record.id===d.id?r.record:d);bump();
 };
 const [paidInv,setPaidInv]=useState<Row|null>(null);
 // Invoice → Send by WhatsApp / Email: the server attaches the invoice PDF to the "Dear …" message and sends it from
 // the clinic's email / WhatsApp Business number. A web page cannot put a file into WhatsApp or Gmail on this computer.
 // Otherwise WhatsApp opens on the client's chat, or a new Gmail email, with the message and the client's PDF link
 // (nothing is downloaded). Opened during the click, so the browser lets it through.
 const sendInvoice=async(row:Row,channel:'WhatsApp'|'Email')=>{
  const p=plan?.key===`${row.id}|${channel}`?plan.p:undefined;if(!p)return;
  setBusy(true);setFormErr('');
  try{
   if(p.auto){setShared({kind:'sent',id:row.id,plan:await sendByServer(row.id,channel)});bump();return;}
   const lp={...p,text:p.linkText||p.text};
   if(channel==='WhatsApp')openApp(whatsappApp(lp));else window.open(gmailCompose(lp),'_blank','noopener');
   setShared({kind:'opened',id:row.id,plan:lp});
   await noteOpened(row.id,channel).catch(()=>{});bump();
  }catch(e:any){setFormErr(e.message);}
  finally{setBusy(false);}
 };
 const submitAction=async()=>{
  if(!act)return;const {action,row,ids,values}=act;
  const miss=missingRequired(action.inputs||[],values);if(miss.length){setFormErr(`Required: ${miss.join(', ')}`);return;}
  if(!ids&&row&&res.key==='invoices'&&action.key==='send'&&(values.channel==='WhatsApp'||values.channel==='Email')){await sendInvoice(row,values.channel);return;}
  setBusy(true);setFormErr('');
  try{
   if(ids)finishBulk(await api(`/modules/${res.key}/bulk`,{method:'POST',body:JSON.stringify({ids,action:action.key,input:values})}));
   else finishAction(await api(row?`/modules/${res.key}/${row.id}/actions/${action.key}`:`/modules/${res.key}/actions/${action.key}`,{method:'POST',body:JSON.stringify(values)}));
   // money just taken: show the invoice so it can be printed
   if(!ids&&row&&res.key==='invoices'&&action.key==='collect_payment')await api<any>(`/modules/invoices/${row.id}`).then(r=>setPaidInv(r.data||r)).catch(()=>{});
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
 // a doctor books only into their own diary: the doctor is fixed to them
 // a new appointment always starts with the patient search (Search by Name/Phone/Serial → Next / Create New)
 const openForm=(mode:'create'|'edit',row?:Row,preset:Record<string,any>={})=>{if(mode==='create'&&res?.key==='appointments'&&meta.can('patients','view')){setForm(null);setPickPatient({...preset});return;}openFormNow(mode,row,preset);};
 const openFormNow=(mode:'create'|'edit',row?:Row,preset:Record<string,any>={})=>{if(res?.key==='packages'||res?.key==='services'){const base=res.key==='packages'?'/packages/new':'/services/new';router.push(mode==='edit'&&row?`${base}?id=${row.id}`:base);return;}setFormErr('');const own=mode==='create'&&res?.key==='appointments'&&user?.role==='doctor'&&user?.name?{doctor:String(user.name)}:{};setForm({mode,row,values:mode==='edit'&&row?{...row.payload}:{...preset,...own},dirty:false});};
 const startAction=(a:Action,row:Row|null,ids?:string[])=>{
  if(a.client==='create'&&res?.key==='invoices'&&!row){setSale({});return;}
  setMenu('');setFormErr('');
  if(a.client==='create'&&res.key==='prescriptions'&&rxForm){setNewRx({encounter:null});return;}
  if(res.key==='encounters'&&a.key==='add_prescription'&&row&&rxForm){setNewRx({encounter:row});return;}
  // New Appointment: find the existing patient first (name / phone / serial), then book from their record
  if(a.client==='create'&&res.key==='appointments'&&meta.can('patients','view')){setPickPatient({...(a.preset||{})});return;}
  if(a.client==='create'){openForm('create',undefined,a.preset||{});return;}
  if(a.client==='export'){exportAll(`revere-${res.key}${a.key==='export_stock'?'-stock':''}.csv`);return;}
  if(a.client==='print'){if(row&&RXK.includes(res.key)){setRxView({kind:res.key as any,id:row.id});return;}if(row&&res.key==='invoices')printInvoice(row);else if(row&&(res.key==='payments'))printReceipt(row);else if(row&&res.key==='appointments')printAppointmentSlip(row,null,user?.email);else if(row)printRecord(res,row,user?.email);else window.print();return;}
  if(a.client==='import'){setImportOpen(true);return;}
  if(a.client==='link'){navigateLink(a,row);return;}
  if(a.client==='detail'){if(row){if(a.key==='save_draft')openForm('edit',row);else setDetail(row);}return;}
  if(a.client==='preview'&&row){directAction(a,row);return;}
  if((a.inputs&&a.inputs.length)||a.confirm){setAct({action:a,row,ids,values:a.key==='collect_payment'&&row&&res.key==='invoices'?{method:'cash',amount:Number(row.payload.balance??0)||undefined}:{}});return;}
  directAction(a,row);
 };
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
 // opened from Appointments → Report: go back there when the form is done
 const fromReport=()=>{if(sp.get('from')==='report')router.push('/module/appointments/appointments-report');};
 // Create/edit appointment: Confirm / Confirm & Print Slip / Confirm & Send SMS
 const apNew=res.key==='appointments'&&(form?.mode==='create'||form?.mode==='edit');
 const saveForm=async(e:React.FormEvent,then?:'confirm'|'print'|'sms')=>{
  e.preventDefault();if(!form)return;if(apNew&&!then)then='confirm';
  const fs=formList(res.fields);const miss=missingRequired(fs,form.values);if(miss.length){setFormErr(`Required: ${miss.join(', ')}`);return;}
  // open the slip window during the click, otherwise the browser blocks it after the save
  const slipWin=apNew&&then==='print'?window.open('','_blank','width=520,height=760'):null;
  if(slipWin)slipWin.document.write('<p style="font-family:Arial;padding:24px;color:#66757a">Preparing appointment slip…</p>');
  if(apNew&&then){setBusy(true);setFormErr('');let r:any;
   try{const body:any=Object.fromEntries(Object.entries(form.values).filter(([k])=>fs.some(f=>f.key===k)));
    const isEdit=form.mode==='edit';
    const send=()=>api(isEdit?`/modules/${res.key}/${form.row!.id}`:`/modules/${res.key}`,{method:isEdit?'PATCH':'POST',body:JSON.stringify(body)});
    try{r=await send();}catch(err:any){
     if(err?.status===409&&['super_admin','clinic_admin','branch_manager'].includes(String(user?.role))&&confirm(`${err.message}\n\nBook anyway as an admin override?`)){body.override=true;r=await send();}else throw err;}
   }catch(e:any){setFormErr(e.message);slipWin?.close();setBusy(false);return;}
   // the appointment is saved now: close the form so it cannot be booked twice
   const edited=form.mode==='edit';setForm(null);bump();(r.warnings||[]).forEach((w:string)=>toast.push('info',w));
   let rec:Row=r;const steps:string[]=[edited?'Appointment saved':'Appointment created'];
   // only waiting bookings can be confirmed; checked-in/finished ones keep their status
   if(rec.status==='confirmed'){if(edited)steps.push('already confirmed');}
   else if(!['pending','rescheduled'].includes(rec.status))steps.push(`status stays ${pretty(rec.status)}`);
   else try{{const x:any=await api(`/modules/appointments/${rec.id}/actions/confirm`,{method:'POST',body:'{}'});rec=x.record||{...rec,status:'confirmed'};}steps.push('confirmed');}
   catch(e:any){toast.push('err',`${edited?'Saved':'Created'}, but not confirmed: ${e.message}`);}
   if(then==='print'){printAppointmentSlip(rec,slipWin,user?.email);steps.push('slip printed');}
   if(then==='sms'){try{const x:any=await api(`/modules/appointments/${rec.id}/actions/send_sms`,{method:'POST',body:'{}'});rec=x.record||rec;steps.push(`SMS queued to ${rec.payload.phone}`);}catch(e:any){toast.push('err',`SMS not sent: ${e.message}`);}}
   toast.push('ok',steps.join(', '));setDetail(d=>d&&d.id===rec.id?rec:d);bump();setBusy(false);fromReport();return;}
  if(form.mode==='edit'&&res.confirmEdit&&!confirm('This is a high-risk configuration change and will be audited. Save?'))return;
  setBusy(true);setFormErr('');
  try{const body:any=Object.fromEntries(Object.entries(form.values).filter(([k])=>fs.some(f=>f.key===k)));
   const send=()=>api(form.mode==='create'?`/modules/${res.key}`:`/modules/${res.key}/${form.row!.id}`,{method:form.mode==='create'?'POST':'PATCH',body:JSON.stringify(body)});
   let r:any;
   try{r=await send();}catch(err:any){
    if(res.key==='appointments'&&err?.status===409&&['super_admin','clinic_admin','branch_manager'].includes(String(user?.role))&&confirm(`${err.message}\n\nBook anyway as an admin override?`)){body.override=true;r=await send();}else throw err;}
   toast.push('ok',`${res.singular} ${form.mode==='create'?'created':'saved'}`);(r.warnings||[]).forEach((w:string)=>toast.push('info',w));
   setForm(null);setDetail(d=>d&&d.id===r.id?r:d);bump();
  }catch(e:any){setFormErr(e.message)}finally{setBusy(false)}
 };
 const closeForm=()=>{if(form?.dirty&&!confirm('Discard unsaved changes?'))return;setForm(null);};
 const addNote=async()=>{if(!detail||!note.trim())return;const a=res.actions.find(x=>x.key==='add_note');if(!a)return;try{const r:any=await api(`/modules/${res.key}/${detail.id}/actions/add_note`,{method:'POST',body:JSON.stringify({note})});setNote('');setDetail(r.record);toast.push('ok','Note added');}catch(e:any){toast.push('err',e.message)}};

 const selIds=Object.keys(sel).filter(k=>sel[k]);
 const sortBy=(k:string)=>{if(sort===k)setDir(d=>d==='ASC'?'DESC':'ASC');else{setSort(k);setDir('ASC');}};

 const ActionMenu=({r,compact}:{r:Row;compact?:boolean})=>{const list=rowActions(r);if(!list.length)return null;const open=menu===r.id;
  return <div className='relative inline-block'><button className={compact?'icon-btn':'btn-outline !py-1.5'} aria-label='Actions' aria-haspopup='menu' aria-expanded={open} onClick={e=>{e.stopPropagation();if(open){setMenu('');return;}setMenuAt(rectOf(e.currentTarget));setMenu(r.id);}}>{compact?<MoreHorizontal size={15}/>:<><Zap size={13}/> Actions</>}</button>
   {open&&menuAt&&<FloatingMenu at={menuAt} onClose={()=>setMenu('')}>{list.map(a=><button key={a.key} role='menuitem' onClick={()=>{setMenu('');startAction(a,r);}} className={`w-full text-left px-3 py-2 text-[13px] hover:bg-cream/50 ${a.tone==='danger'?'text-red-600':a.tone==='good'?'text-green-700':''}`}>{a.label}</button>)}</FloatingMenu>}</div>;
 };

 const bar=<div className='flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 no-print'>
  {mod.key==='appointments'&&sub.slug==='calendar'?<div/>:<div>{!isPT&&<div className='text-xs text-gold uppercase tracking-[.18em]'>{mod.label}</div>}<h2 className='text-2xl font-semibold mt-1'>{isPT?'Clients':sub.label}</h2>{!isPT&&sub.help&&<p className='text-sm text-muted mt-1 max-w-2xl'>{sub.help}</p>}</div>}
  {!(isPT&&sub.slug==='patient-report')&&<div className='flex flex-wrap gap-2'>{(view==='orgsetup'?[]:pageActions).map((a,i)=>{const create=a.client==='create'&&!res.noCreate;return <button key={a.key} onClick={()=>startAction(a,null)} className={(i===0||a.tone==='primary')&&a.client!=='export'?'btn-primary':'btn-outline'}>{a.client==='create'||a.key==='invite'||a.key==='open'?<Plus size={15}/>:a.client==='import'?<Upload size={14}/>:a.client==='export'?<Download size={14}/>:a.client==='print'?<Printer size={14}/>:null}{a.label}{create?'':''}</button>})}
   {isWS&&sub.resource==='leads'&&mod.submodules.some(x=>x.slug==='distribute'&&(!x.roles||user?.role==='super_admin'||x.roles.includes(user?.role||'')))&&<button className='btn-outline' onClick={()=>router.push(`/module/${mod.key}/distribute`)}><Users size={14}/> Distribute</button>}
   {view!=='orgsetup'&&<button className='btn-outline' onClick={bump}><RefreshCw size={14}/> Refresh</button>}</div>}</div>;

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
  :view==='inbox'?<InboxView res={res} tick={tick} rowActions={rowActions} onAction={(a,r)=>startAction(a,r)} onDetail={setDetail} onCreate={canDo('create')?()=>openForm('create'):undefined}
    onReply={async(r,text)=>{try{const x:any=await api(`/modules/${res.key}/${r.id}/actions/reply`,{method:'POST',body:JSON.stringify({message:text})});toast.push('ok',x.message);return true;}catch(e:any){toast.push('err',e.message);bump();return false;}}}/>:null;

 const calendarFilters=res.key==='appointments'?<select aria-label='Filter by doctor' className='field !w-52 !py-1.5' value={calDoctor} onChange={e=>setCalDoctor(e.target.value)}><option value=''>All doctors</option>{doctors.map(d=><option key={d} value={d}>{d}</option>)}</select>:null;
 const pl=isWS?20:limit;const shown=isWS?rows.slice((page-1)*pl,page*pl):rows;
 // a sub-page that only ever lists some statuses (Redemption: active packages; Expiring: active or expired ones) offers only those in its status filter
 const onlyStatuses=sub.filter?.status?.length?sub.filter.status:sub.filter?.special==='pkgexpiring'?['active','expired']:null;
 const statusOpts=onlyStatuses?res.statuses.filter(s=>onlyStatuses.includes(s)):res.statuses;
 const tableView=<div className='panel'>
  {!isWS&&<div className='flex flex-col lg:flex-row gap-3 justify-between mb-4 no-print'>
   <div className='relative flex-1 max-w-lg'><Search size={16} className='absolute left-3 top-3 text-muted'/><input aria-label='Search' className='field pl-9' placeholder={`Search ${res.label.toLowerCase()}…`} value={q} onChange={e=>setQ(e.target.value)}/></div>
   <div className='flex flex-wrap gap-2'><select aria-label='Status filter' className='field !w-auto min-w-36' value={status} onChange={e=>setStatus(e.target.value)}><option value=''>All statuses</option>{statusOpts.map(s=><option key={s} value={s}>{pretty(s)}</option>)}</select>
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
  <div className='flex gap-2'><select aria-label='Status filter' className='field !w-auto min-w-36' value={status} onChange={e=>setStatus(e.target.value)}><option value=''>All statuses</option>{statusOpts.map(s=><option key={s} value={s}>{pretty(s)}</option>)}</select>{layoutToggle}</div></div>
  {error&&<div className='bg-red-50 text-red-700 rounded-xl p-3 text-sm mb-4' role='alert'>{error}</div>}
  {loading?<div className='panel text-muted'>Loading packages…</div>:<SessionGrid rows={rows} res={res} isAdmin={isAdmin} canComplete={canComplete} canUndo={canUndo} onComplete={completeSession} onUndo={undoSession} onAction={cardAction} onOpen={setDetail}/>}
  <div className='flex justify-between items-center pt-4 text-xs text-muted no-print'><span>Showing {rows.length?((page-1)*limit+1):0}–{Math.min(page*limit,total)} of {total}</span><div className='flex gap-2 items-center'><button aria-label='Previous page' className='icon-btn' disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={16}/></button><span>Page {page} / {Math.max(1,Math.ceil(total/limit))}</span><button aria-label='Next page' className='icon-btn' disabled={page>=Math.ceil(total/limit)} onClick={()=>setPage(p=>p+1)}><ChevronRight size={16}/></button></div></div></div>;

 const liveRaw=rowsRaw.filter(r=>r.status!=='archived');
 const STAGES=(meta.resources.leads?.statuses||[]).filter(s=>s!=='archived');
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

 const pad2=(n:number)=>String(n).padStart(2,'0');const nowD=new Date();const todayS=`${nowD.getFullYear()}-${pad2(nowD.getMonth()+1)}-${pad2(nowD.getDate())}`;const nowS=`${todayS}T${pad2(nowD.getHours())}:${pad2(nowD.getMinutes())}`;
 const fuOnlyOverdue=isFU&&sub.filter?.special==='overdue';
 const fuDone=(r:Row)=>['completed','unreachable'].includes(r.status);
 const fuDate=(r:Row)=>String(r.payload.dueDate||'').slice(0,10);
 const fuBucket=(r:Row):'done'|'overdue'|'today'|'upcoming'=>fuDone(r)?'done':fuOnlyOverdue||(fuDate(r)&&fuDate(r)<todayS)?'overdue':fuDate(r)===todayS||!fuDate(r)?'today':'upcoming';
 const doneToday=(r:Row)=>fuDone(r)&&String(r.payload.completedAt||r.updated_at||'').slice(0,10)===todayS;
 const fuBase=isFU?rowsRaw.filter(r=>r.status!=='archived'):[];
 const fuAgents=useMemo(()=>{const m=new Map<string,{name:string;overdue:number;today:number;done:number}>();
  fuBase.forEach(r=>{const n=String(r.payload.assignee||'Unassigned');const e=m.get(n)||{name:n,overdue:0,today:0,done:0};const b=fuBucket(r);if(b==='overdue')e.overdue++;else if(b==='today')e.today++;else if(b==='done'&&doneToday(r))e.done++;m.set(n,e);});
  return [...m.values()].filter(e=>e.overdue+e.today+e.done>0).sort((a,b)=>(b.overdue+b.today)-(a.overdue+a.today)||a.name.localeCompare(b.name));},[fuBase,todayS]);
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
 const SEC:[string,string,string,'overdue'|'today'|'upcoming'|'done'][]=[['Today','Due today — start here','#D08A3C','today'],['Overdue','Missed earlier — catch up after today’s','#C25B5B','overdue'],['Upcoming','Coming up','#6B8E9B','upcoming'],['Done today','Finished earlier today','#3F8F6B','done']];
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
       <span className='text-[11.5px] text-muted bg-slate-100 rounded-full px-2 py-0.5'>{r.payload.channel==='WhatsApp'?'WhatsApp':'Phone'}</span>
       {Array.isArray(r.payload.tags)&&r.payload.tags.map((t:string)=><span key={t} className='text-[11px] bg-cream text-teal rounded-full px-2 py-0.5'>{t}</span>)}
       {r.payload.stageAfter&&<span className='text-[11.5px] text-muted bg-slate-100 rounded-full px-2 py-0.5 capitalize'>→ {pretty(String(r.payload.stageAfter))}</span>}
       <span className='ml-auto text-[12px] text-muted tabular-nums'>{t}{mins?` · ${mins} min`:''}</span></div>
      {r.payload.summary&&<p className='text-[13.5px] text-slate-700 mt-1.5 leading-relaxed'>“{r.payload.summary}”</p>}
      <p className='text-[12px] text-muted mt-2 flex items-center gap-1.5'><span className='w-5 h-5 rounded-full grid place-items-center text-white text-[10px] font-semibold' style={{background:AV[ai%AV.length]}}>{ag[0]}</span>{ag}{r.payload.phone?` · ${r.payload.phone}`:''}</p></div></li>;})}</ul></section>)}
   {clRows.length>clShow&&<div className='text-center'><button className='btn-outline !rounded-full' onClick={()=>setClShow(n=>n+30)}>Show more ({clRows.length-clShow} left)</button></div>}</div>}
 </div>;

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
  :<section className='bg-white rounded-3xl border border-slate-100 overflow-clip'>
   <header className='hidden md:grid grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_minmax(0,1.3fr)_minmax(0,1.3fr)_auto] gap-4 px-5 py-3 border-b border-slate-100 bg-slate-50 md:sticky md:top-[var(--shell-top,64px)] z-10 text-[11.5px] uppercase tracking-wide text-muted'><span>Product</span><span>Stock</span><span>Supplier</span><span>Price</span><span className='w-[88px] text-right'>Actions</span></header>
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
 // "still to come" belongs to the Today card, so it only counts today's open appointments (not every future day)
 const apUpcoming=apScope.filter(r=>apDay(r)===todayS&&['pending','confirmed','rescheduled','checked_in','in_progress'].includes(r.status)).length;
 const apLater=apScope.filter(r=>apDay(r)>todayS&&['pending','confirmed','rescheduled'].includes(r.status)).length;
 const apMissed=apCnt('cancelled')+apCnt('no_show');
 const apAny=!!(q||apDoc||apSvc||apSrc||apWhen!=='all'||apStat);
 const apClear=()=>{setQ('');setApDoc('');setApSvc('');setApSrc('');setApWhen('all');setApStat('');};
 const AP_ST:Record<string,[string,string,string]>={pending:['Pending','#B7791F','#FDF3DC'],confirmed:['Confirmed','#1F6F8B','#E3F1F7'],checked_in:['Checked in','#6B46C1','#EEE8FA'],in_progress:['In progress','#2B6CB0','#E3EEFB'],completed:['Completed','#2F855A','#E4F4EA'],follow_up:['Follow-up','#0F6FA8','#E1F1FA'],cancelled:['Cancelled','#C53030','#FCE8E8'],rescheduled:['Rescheduled','#66757A','#EEF1F2'],no_show:['No show','#9B2C2C','#F9E3E3']};
 const AP_NEXT:Record<string,[string,string]>={pending:['confirm','Confirm'],rescheduled:['confirm','Confirm'],confirmed:['check_in','Check in'],checked_in:['start_consultation','Start'],in_progress:['complete','Complete']};
 const apTitle=(d:string)=>{if(d===todayS)return 'Today';const t=new Date(nowD);t.setDate(nowD.getDate()+1);if(d===`${t.getFullYear()}-${pad2(t.getMonth()+1)}-${pad2(t.getDate())}`)return 'Tomorrow';const y=new Date(nowD);y.setDate(nowD.getDate()-1);if(d===`${y.getFullYear()}-${pad2(y.getMonth()+1)}-${pad2(y.getDate())}`)return 'Yesterday';return d?new Date(d+'T00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):'No date';};
 const apShown=apRows.slice(0,apShow);const apGroups:[string,Row[]][]=[];apShown.forEach(r=>{const d=apDay(r);const g=apGroups[apGroups.length-1];if(g&&g[0]===d)g[1].push(r);else apGroups.push([d,[r]]);});
 const apSel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';
 const apView=!isAP?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[CalendarCheck,'Appointments',apScope.length,'in this view','#17343B'],[ClockIcon,'Today',apToday,`${apUpcoming} still to come${apLater?` · ${apLater} later`:''}`,'#1F6F8B'],[CheckCircle2,'Completed',apCnt('completed'),apScope.length?`${Math.round(apCnt('completed')/apScope.length*100)}% of all`:'—','#2F855A'],[AlertTriangle,'Missed',apMissed,`${apCnt('cancelled')} cancelled · ${apCnt('no_show')} no-show`,'#C53030']] as any[]).map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>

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
     <div className='min-w-0 flex-1 basis-52'><button className='block text-left font-medium text-sm truncate hover:underline max-w-full' onClick={()=>setDetail(r)}>{cust}</button><p className='text-[12.5px] text-muted truncate'>{r.payload.service}{r.payload.doctor?` · ${r.payload.doctor}`:''}</p>
      {[r.payload.patientId,r.payload.age!==undefined&&r.payload.age!==''?`${r.payload.age} yrs`:'',r.payload.phone,r.payload.area,r.payload.email].some(Boolean)&&<p className='text-[12px] text-slate-500 truncate'>{[r.payload.patientId,r.payload.age!==undefined&&r.payload.age!==''?`${r.payload.age} yrs`:'',r.payload.phone,r.payload.area,r.payload.email].filter(Boolean).join(' · ')}</p>}</div>
     {r.payload.source&&<span className='text-[11.5px] rounded-full px-2.5 py-0.5 bg-slate-100 text-slate-600 hidden sm:inline'>{r.payload.source}</span>}
     <span className='text-[12px] font-medium rounded-full px-2.5 py-1 whitespace-nowrap' style={{background:st[2],color:st[1]}}>{st[0]}</span>
     <span className='flex items-center gap-1.5 ml-auto no-print'>{act&&nx&&<button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(act,r)}>{nx[1]}</button>}{editable(r)&&<button title='Edit' aria-label='Edit' className='icon-btn' onClick={()=>openForm('edit',r)}><Pencil size={15}/></button>}<ActionMenu r={r} compact/></span></li>;})}</ul></section>)}
   {apRows.length>apShow&&<div className='text-center'><button className='btn-outline !rounded-full' onClick={()=>setApShow(n=>n+40)}>Show more ({apRows.length-apShow} left)</button></div>}</div>}
 </div>;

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

 const ptAll=isPT?rowsRaw.filter(r=>r.status!=='archived'):[];
 const ptAge=(r:Row):number|null=>{const d=Date.parse(String(r.payload.dateOfBirth||''));if(isNaN(d)){const n=Number(r.payload.age);return r.payload.age!==''&&r.payload.age!=null&&Number.isFinite(n)&&n>=0?n:null;}const a=new Date(d);let y=nowD.getFullYear()-a.getFullYear();const m=nowD.getMonth()-a.getMonth();if(m<0||(m===0&&nowD.getDate()<a.getDate()))y--;return y>=0?y:null;};
 const ptList=(v:any)=>String(v||'').split(/[,;\n]/).map(x=>x.trim()).filter(x=>x&&!/^(none|no|nil|n\/a|nka|-)(?![a-z])/i.test(x));
 const ptBands:[string,string,(a:number)=>boolean][]=[['child','Child (0–12)',a=>a<=12],['teen','Teen (13–17)',a=>a>=13&&a<=17],['adult','Adult (18–59)',a=>a>=18&&a<=59],['senior','Senior (60+)',a=>a>=60]];
 const ptBlood=[...new Set(ptAll.map(r=>String(r.payload.bloodGroup||'').trim()).filter(Boolean))].sort();
  const ptScope=ptAll.filter(r=>{const p=r.payload;if(q&&!JSON.stringify(p).toLowerCase().includes(q.toLowerCase()))return false;if(ptGender&&String(p.gender||'').toLowerCase()!==ptGender.toLowerCase())return false;if(ptStat&&r.status!==ptStat)return false;if(ptBloodF&&String(p.bloodGroup||'').trim()!==ptBloodF)return false;if(ptAgeF){const a=ptAge(r);const b=ptBands.find(x=>x[0]===ptAgeF);if(a===null||!b||!b[2](a))return false;}if(ptFlag==='allergy'&&!ptList(p.allergies).length)return false;if(ptFlag==='alert'&&!String(p.alerts||'').trim())return false;if(ptFlag==='history'&&!ptList(p.medicalHistory).length)return false;return true;});
 // newest patient first (last added = position 1); same moment → by name
 const ptRows=[...ptScope].sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||''))||String(a.payload.name).localeCompare(String(b.payload.name)));
 const ptMonth=ptAll.filter(r=>String(r.created_at).slice(0,7)===todayS.slice(0,7)).length;
 const ptAllergy=ptAll.filter(r=>ptList(r.payload.allergies).length>0).length;const ptAlert=ptAll.filter(r=>!!String(r.payload.alerts||'').trim()).length;
 const ptAny=!!(q||ptGender||ptBloodF||ptStat||ptAgeF||ptFlag);
 const ptClear=()=>{setQ('');setPtGender('');setPtBloodF('');setPtStat('');setPtAgeF('');setPtFlag('');};
 const ptShown=ptRows.slice(0,ptShow);
 const ptSel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';
 const GCOL:Record<string,string>={Female:'#B5547A',Male:'#2B6CB0',Other:'#6B8E9B'};
 const bookAct=res?.actions.find(a=>a.key==='book');
 const ptTabbed=ptRows.filter(r=>ptTab==='all'?true:ptTab==='vip'?!!r.payload.vip:ptTab==='active'?r.status==='active':ptTab==='inactive'?r.status!=='active':String(r.created_at).slice(0,7)===todayS.slice(0,7));
 const ptSorted=ptAsc?[...ptTabbed].reverse():ptTabbed;const ptPage=ptSorted.slice(0,ptShow);
 const PT_COLS:[string,string,React.ReactNode][]=[['email','Email',<MailIcon key='e' size={14}/>],['labels','Labels',<Tag key='l' size={14}/>],['mobile','Client Mobile',<PhoneIcon key='m' size={14}/>],['created','Client Created Date',<CalendarCheck key='c' size={14}/>],['gender','Gender',<Users key='g' size={14}/>],['blood','Blood Group',<Activity key='b' size={14}/>]];
 const ptColOn=(k:string)=>!ptHide.includes(k)&&(!['gender','blood'].includes(k)||ptPick.includes(k));
 const ptLabels=(p:any)=>{const out:[string,string][]=[];if(p.vip)out.push(['VIP','#B7791F']);(Array.isArray(p.tags)?p.tags:String(p.tags||'').split(',')).map((t:string)=>t.trim()).filter(Boolean).forEach((t:string)=>out.push([t,'#C2185B']));if(String(p.alerts||'').trim())out.push(['Alert','#C53030']);if(ptList(p.allergies).length)out.push(['Allergy','#DD6B20']);return out;};
 const ptAllSel=ptPage.length>0&&ptPage.every(r=>!!sel[r.id]);
 const ptOther=pageActions.filter(a=>a.client!=='create');
 const ptView=!isPT?null:<div className='rounded-2xl border border-slate-200 bg-white shadow-sm'>
  <div className='flex flex-wrap items-center gap-3 px-6 pb-3 pt-6'>
   <h2 className='mr-auto text-[22px] font-semibold text-slate-900'>Clients</h2>
   <span className='text-[14px] font-medium text-slate-500'>{ptRows.length} Clients</span>
   <select aria-label='Client filter' value={ptGender?`g:${ptGender}`:ptFlag?`f:${ptFlag}`:''} onChange={e=>{const v=e.target.value;setPtGender(v.startsWith('g:')?v.slice(2):'');setPtFlag(v.startsWith('f:')?v.slice(2) as any:'');setPtShow(24);}} className='h-10 rounded-full border border-slate-200 bg-white px-4 text-[14px] font-medium text-slate-700 outline-none'><option value=''>All clients</option><option value='g:Female'>Female clients</option><option value='g:Male'>Male clients</option><option value='f:allergy'>With allergies ({ptAllergy})</option><option value='f:alert'>With alerts ({ptAlert})</option><option value='f:history'>With medical history</option></select>
   <div className='relative w-full max-w-[240px]'><Search size={15} className='absolute left-3.5 top-3 text-slate-400'/><input aria-label='Search by client name' className='h-10 w-full rounded-full border border-slate-200 bg-slate-50/60 pl-10 pr-4 text-[14px] outline-none focus:border-[#1976D2]' placeholder='Search by client name' value={q} onChange={e=>{setQ(e.target.value);setPtShow(24);}}/></div>
   <div className='relative'><button type='button' aria-label='More options' aria-haspopup='menu' aria-expanded={ptMenu} onClick={()=>setPtMenu(v=>!v)} className='grid h-10 w-10 place-items-center rounded-full text-slate-600 hover:bg-slate-100'><MoreHorizontal size={18}/></button>
    {ptMenu&&<><div className='fixed inset-0 z-30' onClick={()=>setPtMenu(false)}/><div role='menu' className='absolute right-0 z-40 mt-1 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl'>{ptOther.map(a=><button key={a.key} type='button' role='menuitem' onClick={()=>{setPtMenu(false);startAction(a,null);}} className='flex w-full items-center gap-2.5 px-4 py-2 text-left text-[14px] text-slate-700 hover:bg-slate-50'>{a.client==='import'?<Upload size={15}/>:a.client==='export'?<Download size={15}/>:a.client==='print'?<Printer size={15}/>:<Zap size={15}/>}{a.label}</button>)}<button type='button' role='menuitem' onClick={()=>{setPtMenu(false);bump();}} className='flex w-full items-center gap-2.5 px-4 py-2 text-left text-[14px] text-slate-700 hover:bg-slate-50'><RefreshCw size={15}/> Refresh</button></div></>}</div>
  </div>
  {/* on a phone the tabs scroll sideways instead of pushing the page wider than the screen */}
  <div className='overflow-x-auto px-4 sm:px-6'><div className='inline-flex rounded-xl bg-slate-100 p-1' role='tablist'>{([['all','All'],['active','Active'],['inactive','Inactive'],['new','New this month'],['vip','VIP']] as const).map(([k,l])=><button key={k} type='button' role='tab' aria-selected={ptTab===k} onClick={()=>{setPtTab(k);setPtShow(24);}} className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[14px] font-medium transition sm:px-4 ${ptTab===k?'bg-white text-slate-900 shadow-sm':'text-slate-600 hover:text-slate-900'}`}>{l}</button>)}</div></div>
  <div className='flex flex-wrap items-center justify-end gap-2 px-4 pb-3 pt-4 sm:px-6'>
   {ptAny&&<button type='button' className='mr-auto text-[13px] text-[#1976D2] hover:underline' onClick={()=>{ptClear();setPtShow(24);}}>Clear filters</button>}
   <button type='button' onClick={()=>setPtAsc(v=>!v)} className='inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border border-slate-200 px-4 text-[14px] font-semibold text-slate-700 hover:bg-slate-50'><ArrowUpDown size={15}/> Sort: Client created date{ptAsc?' (oldest)':''}</button>
   <div className='relative'><button type='button' aria-expanded={ptColsOpen} onClick={()=>setPtColsOpen(v=>!v)} className='h-10 whitespace-nowrap rounded-full border border-slate-200 px-4 text-[14px] font-semibold text-slate-700 hover:bg-slate-50'>Edit Columns</button>
    {ptColsOpen&&<><div className='fixed inset-0 z-30' onClick={()=>setPtColsOpen(false)}/><div className='absolute right-0 z-40 mt-1 w-60 rounded-xl border border-slate-200 bg-white p-2 shadow-xl'>{PT_COLS.map(([k,l])=><label key={k} className='flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14px] text-slate-700 hover:bg-slate-50'><input type='checkbox' checked={ptColOn(k)} onChange={e=>{const on=e.target.checked;if(['gender','blood'].includes(k))setPtPick(x=>on?[...x,k]:x.filter(y=>y!==k));setPtHide(x=>on?x.filter(y=>y!==k):[...x,k]);}}/>{l}</label>)}</div></>}</div>
  </div>
  {loading&&!rowsRaw.length?<div className='space-y-2 px-6 pb-6'>{[0,1,2,3,4].map(i=><div key={i} className='h-12 animate-pulse rounded-lg bg-slate-50'/>)}</div>
  :<div className='overflow-x-auto border-t border-slate-200'><table className='w-full min-w-[900px] text-left'>
   <thead><tr className='border-b border-slate-200 text-[13px] text-slate-600'>
    <th className='w-12 px-4 py-4'><input type='checkbox' aria-label='Select all' checked={ptAllSel} onChange={e=>{const on=e.target.checked;setSel(x=>{const n={...x};ptPage.forEach(r=>{if(on)n[r.id]=true;else delete n[r.id];});return n;});}}/></th>
    <th className='px-4 py-4 font-semibold'><span className='inline-flex items-center gap-2'><Users size={14} className='text-[#1976D2]'/>Client Name</span></th>
    {PT_COLS.filter(([k])=>ptColOn(k)).map(([k,l,ic])=><th key={k} className={`px-4 py-4 font-semibold ${k==='created'?'bg-[#EEF5FD] text-[#1976D2]':''}`}><span className='inline-flex items-center gap-2'><span className='text-[#1976D2]'>{ic}</span>{l}</span></th>)}</tr></thead>
   <tbody>{ptPage.length===0?<tr><td colSpan={8} className='py-14 text-center text-[14px] text-slate-500'>{ptAny||ptTab!=='all'?'No clients match these filters.':'No clients yet. Use Import Excel, or book an appointment to register one.'}</td></tr>
    :ptPage.map(r=>{const p=r.payload;const g=String(p.gender||'');const gc=GCOL[g]||'#17343B';const open=()=>setPtCard({name:String(p.name||''),tab:sp.get('card')==='appointments'?'appointments':undefined});
     return <tr key={r.id} className='group border-b border-slate-100 hover:bg-slate-50/70'>
      <td className='px-4 py-3.5'><input type='checkbox' aria-label={`Select ${p.name}`} checked={!!sel[r.id]} onChange={e=>{const on=e.target.checked;setSel(x=>{const n={...x};if(on)n[r.id]=true;else delete n[r.id];return n;});}}/></td>
      <td className='px-4 py-3.5'><button type='button' onClick={open} className='flex items-center gap-3 text-left'><span className='grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12px] font-semibold text-white' style={{background:gc}}>{String(p.name||'?')[0]}</span><span className='text-[15px] font-semibold text-slate-900 group-hover:underline'>{p.name}</span>{r.status!=='active'&&<span className='rounded-full bg-slate-100 px-2 py-0.5 text-[11px] capitalize text-slate-600'>{pretty(r.status)}</span>}</button></td>
      {ptColOn('email')&&<td className='px-4 py-3.5 text-[14px] text-slate-700'>{p.email||<span className='text-slate-400'>—</span>}</td>}
      {ptColOn('labels')&&<td className='px-4 py-3.5'><div className='flex flex-wrap gap-1.5'>{ptLabels(p).slice(0,3).map(([t,c])=><span key={t} title={t==='VIP'?String(p.vipReason||''):undefined} className='rounded border px-2 py-0.5 text-[13px] font-semibold' style={{color:c,borderColor:c}}>{t}</span>)}</div></td>}
      {ptColOn('mobile')&&<td className='px-4 py-3.5'>{p.phone?<span className='rounded-full bg-slate-100 px-3.5 py-1.5 text-[13.5px] font-medium text-slate-700'>{p.phone}</span>:<span className='text-slate-400'>—</span>}</td>}
      {ptColOn('created')&&<td className='px-4 py-3.5 text-[14px] text-slate-700'>{r.created_at?new Date(r.created_at).toLocaleString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true}).replace(',',''):'—'}</td>}
      {ptColOn('gender')&&<td className='px-4 py-3.5 text-[14px] text-slate-700'>{g||'—'}</td>}
      {ptColOn('blood')&&<td className='px-4 py-3.5 text-[14px] text-slate-700'>{p.bloodGroup||'—'}</td>}
     </tr>;})}</tbody></table></div>}
  <div className='flex items-center justify-between gap-3 px-6 py-4 text-[13px] text-slate-500'><span>Showing {ptPage.length} of {ptSorted.length}</span>{ptSorted.length>ptShow&&<button type='button' className='rounded-full border border-slate-200 px-4 py-1.5 font-medium text-slate-700 hover:bg-slate-50' onClick={()=>setPtShow(n=>n+24)}>Show more ({ptSorted.length-ptShow} left)</button>}</div>
 </div>;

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
 const crDone=crScope.filter(()=>crKind==='treatmentplans').reduce((s,r)=>s+(Number(r.payload.completedSessions)||0),0);const crPlanned=crScope.filter(()=>crKind==='treatmentplans').reduce((s,r)=>s+(Number(r.payload.sessions)||0),0);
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
     <span className='flex items-start gap-1.5 no-print shrink-0'>{RXK.includes(res.key)&&<button title='View / print prescription' aria-label='View prescription' className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px] inline-flex items-center gap-1' onClick={()=>setRxView({kind:res.key as any,id:r.id})}><Printer size={13}/> Rx</button>}{act&&nx&&<button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(act,r)}>{nx[1]}</button>}{crKind==='consultation'&&editable(r)&&<button className='btn-primary !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>openForm('edit',r)}>Continue</button>}{editable(r)&&crKind!=='consultation'&&<button title='Edit' aria-label='Edit' className='icon-btn' onClick={()=>openForm('edit',r)}><Pencil size={15}/></button>}<ActionMenu r={r} compact/></span></li>;})}</ul></section>)}
   {crRows.length>crShow&&<div className='text-center'><button className='btn-outline !rounded-full' onClick={()=>setCrShow(n=>n+30)}>Show more ({crRows.length-crShow} left)</button></div>}</div>}
 </div>;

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

 const svAll=isSV?rowsRaw.filter(r=>r.status!=='archived'):[];
 const svVar=sub.slug==='service-detail'?'detail':sub.slug==='branch-availability'?'branch':'list';
 const svNum=(v:any)=>Number(v)||0;
 const svFinal=(r:Row)=>svNum(r.payload.price)*(1-Math.min(100,svNum(r.payload.discountPercent))/100);
 const svArr=(v:any):string[]=>Array.isArray(v)?v.map(String):String(v||'').split(/[,;]/).map(x=>x.trim()).filter(Boolean);
 const svCats=[...new Set(svAll.map(r=>String(r.payload.category||'').trim()).filter(Boolean))].sort();
 const svDocs=[...new Set(svAll.flatMap(r=>svArr(r.payload.doctors)))].sort();
 const svBranches=[...new Set(svAll.flatMap(r=>svArr(r.payload.branches)))].sort();
 const svBands:[string,string,(n:number)=>boolean][]=[['low','Under ৳2,000',n=>n<2000],['mid','৳2,000 – 5,000',n=>n>=2000&&n<=5000],['high','Over ৳5,000',n=>n>5000]];
 const svRows=svAll.filter(r=>(!svCat||r.payload.category===svCat)&&(!svStat||r.status===svStat)&&(!svDoc||svArr(r.payload.doctors).includes(svDoc))&&(!svBr||svArr(r.payload.branches).includes(svBr))&&(!svBand||!!svBands.find(b=>b[0]===svBand&&b[2](svNum(r.payload.price))))&&(!svCons||(svCons==='yes')===!!r.payload.requiresConsultation)&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase()))).sort((a,b)=>String(a.payload.name).localeCompare(String(b.payload.name)));
 const svAvg=svRows.length?Math.round(svRows.reduce((s,r)=>s+svNum(r.payload.price),0)/svRows.length):0;
 const svAny=!!(q||svCat||svStat||svDoc||svBr||svBand||svCons);
 const svClear=()=>{setQ('');setSvCat('');setSvStat('');setSvDoc('');setSvBr('');setSvBand('');setSvCons('');};
 const svSel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';
 const SVCOL=['#17343B','#B89A63','#3F8F6B','#D08A3C','#6B8E9B','#C25B5B','#8A6F3E'];
 const svSetPrice=res?.actions.find(a=>a.key==='set_price');
 const svView=!isSV?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[Sparkles,'Services',svRows.length,`${svRows.filter(r=>r.status==='active').length} active`,'#17343B'],[Banknote,'Average price',money(svAvg),'before discounts','#3F8F6B'],[Layers,'Categories',new Set(svRows.map(r=>r.payload.category).filter(Boolean)).size,'in this view','#B89A63'],svVar==='branch'?[Building2,'Branches',new Set(svRows.flatMap(r=>svArr(r.payload.branches))).size,'offering services','#2B6CB0']:svVar==='detail'?[Stethoscope,'Need consultation',svRows.filter(r=>r.payload.requiresConsultation).length,'before treatment','#B7791F']:[Percent,'On discount',svRows.filter(r=>svNum(r.payload.discountPercent)>0).length,'cheaper right now','#C25B5B']] as any[]).map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight truncate'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3 no-print'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-sm'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search services' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search service, category, doctor…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Category' className={svSel} value={svCat} onChange={e=>setSvCat(e.target.value)}><option value=''>All categories</option>{svCats.map(x=><option key={x}>{x}</option>)}</select>
    <select aria-label='Price' className={svSel} value={svBand} onChange={e=>setSvBand(e.target.value)}><option value=''>Any price</option>{svBands.map(b=><option key={b[0]} value={b[0]}>{b[1]}</option>)}</select>
    {svVar==='branch'?<select aria-label='Branch' className={svSel} value={svBr} onChange={e=>setSvBr(e.target.value)}><option value=''>All branches</option>{svBranches.map(x=><option key={x}>{x}</option>)}</select>:null}
    {svDocs.length>0&&<select aria-label='Doctor' className={svSel} value={svDoc} onChange={e=>setSvDoc(e.target.value)}><option value=''>Any doctor</option>{svDocs.map(x=><option key={x}>{x}</option>)}</select>}
    {svVar==='detail'&&<select aria-label='Consultation' className={svSel} value={svCons} onChange={e=>setSvCons(e.target.value as any)}><option value=''>Consultation or not</option><option value='yes'>Needs consultation</option><option value='no'>No consultation</option></select>}
    {svAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={svClear}><XIcon size={13}/> Clear filters</button>}</div>
   <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Status'>{([['','All'],['active','Active'],['inactive','Inactive']] as const).map(([k,l])=><button key={k||'all'} onClick={()=>setSvStat(k)} aria-pressed={svStat===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${svStat===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div></div>
  {svCats.length>0&&<div role='tablist' aria-label='Service categories' className='flex gap-2 overflow-x-auto pb-1 -mt-1'>{[['','All',svAll.length] as [string,string,number],...svCats.map(c=>[c,c,svAll.filter(x=>x.payload.category===c).length] as [string,string,number])].map(([k,l,n])=><button key={k||'all'} role='tab' aria-selected={svCat===k} onClick={()=>setSvCat(k)} className={`shrink-0 rounded-full px-4 py-1.5 text-sm transition ${svCat===k?'bg-teal text-white shadow-sm':'bg-slate-100 text-ink hover:bg-slate-200'}`}>{l} <span className={`text-[11px] ${svCat===k?'text-white/70':'text-muted'}`}>{n}</span></button>)}</div>}
  {loading&&!rowsRaw.length?<div className='grid md:grid-cols-2 gap-4'>{[0,1,2,3].map(i=><div key={i} className='h-52 rounded-3xl bg-white border border-slate-100 animate-pulse'/>)}</div>
  :svRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{svAny?'No services match these filters.':'No services yet. Use “Add Service” to start.'}</div>
  :<div className='grid md:grid-cols-2 gap-4'>{svRows.slice(0,svShow).map(r=>{const p=r.payload;const ci=Math.max(0,svCats.indexOf(String(p.category||'')));const col=serviceColour(p);void ci;const disc=svNum(p.discountPercent);const docs=svArr(p.doctors);const brs=svArr(p.branches);
   return <article key={r.id} className='bg-white rounded-3xl border border-slate-100 p-5 flex flex-col hover:shadow-md transition'>
    <header className='flex items-start gap-3'>
     <span className='w-11 h-11 rounded-2xl grid place-items-center shrink-0 text-white' style={{background:col}}><Sparkles size={19}/></span>
     <div className='min-w-0 flex-1'><button className='block text-left font-semibold truncate hover:underline max-w-full' onClick={()=>router.push(`/services/view?id=${r.id}`)}>{p.name}</button><div className='flex flex-wrap items-center gap-1.5 mt-1'>{p.category&&<span className='text-[11.5px] rounded-full px-2.5 py-0.5' style={{background:`${col}1a`,color:col}}>{p.category}</span>}{r.status!=='active'&&<span className='text-[11.5px] rounded-full px-2.5 py-0.5 bg-slate-100 text-slate-600 capitalize'>{r.status}</span>}</div></div>
     <div className='text-right shrink-0'><p className='text-lg font-semibold leading-tight tabular-nums'>{money(svFinal(r))}</p>{disc>0&&<p className='text-[11.5px] text-muted'><s>{money(svNum(p.price))}</s> <span className='text-red-600'>−{disc}%</span></p>}</div></header>
    <div className='mt-4 flex-1 space-y-2.5'>
     <div className='flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-slate-700'><span className='inline-flex items-center gap-1.5'><ClockIcon size={13} className='text-muted'/> {svNum(p.duration)||'—'} min</span>{svNum(p.bufferMinutes)>0&&<span className='text-muted'>+{p.bufferMinutes} min gap</span>}{p.requiresConsultation&&<span className='inline-flex items-center gap-1 text-amber-700'><Stethoscope size={13}/> consultation first</span>}</div>
     {svVar==='detail'&&<>{p.description?<p className='text-[13px] text-slate-700 line-clamp-3'>{String(p.description)}</p>:<p className='text-[12.5px] text-muted'>No description yet</p>}{p.preparation&&<p className='text-[12.5px] rounded-xl bg-cream/60 text-slate-700 px-3 py-2 line-clamp-2'><span className='text-muted'>Prepare: </span>{String(p.preparation)}</p>}</>}
     {svVar==='branch'&&<div className='space-y-2'><div className='flex flex-wrap items-center gap-1.5'><Building2 size={13} className='text-muted'/>{brs.length?brs.map(b=><span key={b} className='text-[12px] rounded-full px-2.5 py-0.5 bg-blue-50 text-blue-700'>{b}</span>):<span className='text-[12.5px] text-muted'>No branch set</span>}</div></div>}
     <div className='flex flex-wrap items-center gap-1.5'><Users size={13} className='text-muted'/>{docs.length?docs.slice(0,svVar==='list'?3:5).map(d=><span key={d} className='text-[12px] rounded-full px-2.5 py-0.5 bg-slate-100 text-slate-700'>{d}</span>):<span className='text-[12.5px] text-muted'>No doctor assigned</span>}{docs.length>(svVar==='list'?3:5)&&<span className='text-[12px] text-muted'>+{docs.length-(svVar==='list'?3:5)}</span>}</div></div>
    <footer className='flex items-center gap-2 mt-4 pt-4 border-t border-slate-100'>
     {svSetPrice&&meta.allowed(res!.key,svSetPrice)&&<button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(svSetPrice,r)}><Tag size={13}/> Set price</button>}
     <button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>router.push(`/services/view?id=${r.id}`)}><Eye size={13}/> Details</button>
     <span className='ml-auto flex items-center gap-1 no-print'>{editable(r)&&<button title='Edit' aria-label='Edit' className='icon-btn' onClick={()=>openForm('edit',r)}><Pencil size={15}/></button>}<ActionMenu r={r} compact/></span></footer></article>;})}</div>}
  {svRows.length>svShow&&<div className='text-center'><button className='btn-outline !rounded-full' onClick={()=>setSvShow(n=>n+24)}>Show more ({svRows.length-svShow} left)</button></div>}
 </div>;

 const scAll=isSC?rowsRaw.filter(r=>r.status!=='archived'):[];
 const scStats=(n:string)=>{const m=svcAll.filter(s=>s.status!=='archived'&&String(s.payload.category||'').toLowerCase()===n.toLowerCase());return {count:m.length,avg:m.length?Math.round(m.reduce((a,s)=>a+svNum(s.payload.price),0)/m.length):0};};
 const scRows=scAll.filter(r=>(!scStat||r.status===scStat)&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase()))).sort((a,b)=>String(a.payload.name).localeCompare(String(b.payload.name)));
 const scNames=new Set(scAll.map(r=>String(r.payload.name).toLowerCase()));const scLoose=svcAll.filter(s=>s.status!=='archived'&&!scNames.has(String(s.payload.category||'').toLowerCase())).length;
 const scView=!isSC?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-3 gap-3'>{([[Layers,'Categories',scAll.length,`${scAll.filter(r=>r.status==='active').length} active`,'#17343B'],[Sparkles,'Services',svcAll.filter(s=>s.status!=='archived').length,'across all categories','#B89A63'],[AlertTriangle,'Without a category',scLoose,'services to tidy up','#B7791F']] as any[]).map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 flex flex-wrap items-center gap-2 no-print'>
   <div className='relative flex-1 min-w-[200px] max-w-sm'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search categories' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search categories…' value={q} onChange={e=>setQ(e.target.value)}/></div>
   <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Status'>{([['','All'],['active','Active'],['inactive','Inactive']] as const).map(([k,l])=><button key={k||'all'} onClick={()=>setScStat(k)} aria-pressed={scStat===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${scStat===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
   {(q||scStat)&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setScStat('');}}><XIcon size={13}/> Clear filters</button>}</div>
  {loading&&!rowsRaw.length?<div className='h-40 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
  :scRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{q||scStat?'No categories match.':'No categories yet. Use “Add Category”.'}</div>
  :<div className='grid sm:grid-cols-2 xl:grid-cols-3 gap-4'>{scRows.map((r,i)=>{const st=scStats(String(r.payload.name));const col=SVCOL[i%SVCOL.length];
   return <article key={r.id} className='bg-white rounded-3xl border border-slate-100 p-5 flex flex-col hover:shadow-md transition'>
    <header className='flex items-start gap-3'><span className='w-11 h-11 rounded-2xl grid place-items-center text-white shrink-0' style={{background:col}}><Layers size={19}/></span><div className='min-w-0 flex-1'><h3 className='font-semibold truncate'>{r.payload.name}</h3>{r.status!=='active'&&<span className='text-[11.5px] rounded-full px-2 py-0.5 bg-slate-100 text-slate-600 capitalize'>{r.status}</span>}</div></header>
    <p className='text-[13px] text-slate-600 mt-3 line-clamp-2 flex-1'>{r.payload.description||<span className='text-muted'>No description</span>}</p>
    <div className='grid grid-cols-2 gap-2 mt-4'><div className='rounded-xl bg-slate-50 py-2 text-center'><p className='text-lg font-semibold leading-tight'>{st.count}</p><p className='text-[11px] text-muted'>services</p></div><div className='rounded-xl bg-slate-50 py-2 text-center'><p className='text-lg font-semibold leading-tight'>{st.avg?money(st.avg):'—'}</p><p className='text-[11px] text-muted'>avg price</p></div></div>
    <footer className='flex items-center gap-2 mt-4 pt-4 border-t border-slate-100'><button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>router.push(`/module/services/service-list?q=${encodeURIComponent(String(r.payload.name))}`)}>View services</button><span className='ml-auto flex items-center gap-1 no-print'>{editable(r)&&<button title='Edit' aria-label='Edit' className='icon-btn' onClick={()=>openForm('edit',r)}><Pencil size={15}/></button>}<ActionMenu r={r} compact/></span></footer></article>;})}</div>}
 </div>;

 const phAll=isPH?rowsRaw:[];
 const phDelta=(r:Row)=>svNum(r.payload.newPrice)-svNum(r.payload.oldPrice);
 const phSvcs=[...new Set(phAll.map(r=>String(r.payload.service||'')).filter(Boolean))].sort();
 const phCut=(()=>{if(phWhen==='all')return '';const d=new Date();d.setDate(d.getDate()-Number(phWhen));return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;})();
 const phRows=phAll.filter(r=>(!phSvc||r.payload.service===phSvc)&&(!phDir||(phDir==='up'?phDelta(r)>0:phDelta(r)<0))&&(!phStat||r.status===phStat)&&(!phCut||String(r.payload.effectiveFrom||r.created_at).slice(0,10)>=phCut)&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase()))).sort((a,b)=>String(b.payload.effectiveFrom||b.created_at).localeCompare(String(a.payload.effectiveFrom||a.created_at)));
 const phUp=phRows.filter(r=>phDelta(r)>0).length,phDown=phRows.filter(r=>phDelta(r)<0).length,phSched=phRows.filter(r=>r.status==='scheduled').length;
 const phAny=!!(q||phSvc||phDir||phStat||phWhen!=='all');
 const phGroups:[string,Row[]][]=[];phRows.slice(0,phShow).forEach(r=>{const m=String(r.payload.effectiveFrom||r.created_at).slice(0,7);const g=phGroups[phGroups.length-1];if(g&&g[0]===m)g[1].push(r);else phGroups.push([m,[r]]);});
 const phView=!isPH?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[Tag,'Price changes',phRows.length,'in this view','#17343B'],[TrendingUp,'Increases',phUp,'went up','#C25B5B'],[TrendingDown,'Decreases',phDown,'went down','#2F855A'],[ClockIcon,'Planned',phSched,'not started yet','#1F6F8B']] as any[]).map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3 no-print'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-xs'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search price changes' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search service or reason…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Service' className={svSel} value={phSvc} onChange={e=>setPhSvc(e.target.value)}><option value=''>All services</option>{phSvcs.map(x=><option key={x}>{x}</option>)}</select>
    <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Direction'>{([['','All'],['up','Increases'],['down','Decreases']] as const).map(([k,l])=><button key={k||'all'} onClick={()=>setPhDir(k)} aria-pressed={phDir===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${phDir===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
    <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Period'>{([['all','All time'],['30','30 days'],['90','90 days'],['365','1 year']] as const).map(([k,l])=><button key={k} onClick={()=>setPhWhen(k)} aria-pressed={phWhen===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${phWhen===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
    <select aria-label='Status' className={svSel} value={phStat} onChange={e=>setPhStat(e.target.value)}><option value=''>Any status</option><option value='applied'>Applied</option><option value='scheduled'>Planned</option></select>
    {phAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setPhSvc('');setPhDir('');setPhStat('');setPhWhen('all');}}><XIcon size={13}/> Clear filters</button>}</div></div>
  {loading&&!rowsRaw.length?<div className='h-40 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
  :phRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{phAny?'No price changes match.':'No price changes yet. They appear here when you use “Set price” on a service.'}</div>
  :<div className='space-y-5'>{phGroups.map(([m,list])=><section key={m} className='bg-white rounded-3xl border border-slate-100 overflow-hidden'>
   <header className='px-5 py-3 border-b border-slate-100 bg-slate-50/50 flex items-center gap-2.5'><h3 className='font-semibold text-sm'>{m?new Date(m+'-01T00:00').toLocaleDateString('en-GB',{month:'long',year:'numeric'}):'No date'}</h3><span className='text-[12px] bg-white border border-slate-200 text-slate-600 rounded-full px-2 py-0.5'>{list.length}</span></header>
   <ul className='divide-y divide-slate-100'>{list.map(r=>{const d=phDelta(r);const o=svNum(r.payload.oldPrice);const pct=o?Math.round(d/o*100):0;const up=d>0;
    return <li key={r.id} className='flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3.5'>
     <span className={`w-10 h-10 rounded-full grid place-items-center shrink-0 ${d===0?'bg-slate-100 text-slate-500':up?'bg-red-50 text-red-600':'bg-green-50 text-green-700'}`}>{d<0?<TrendingDown size={17}/>:<TrendingUp size={17}/>}</span>
     <div className='min-w-0 flex-1 basis-48'><p className='font-medium text-sm truncate'>{r.payload.service}</p><p className='text-[12px] text-muted truncate'>{r.payload.reason||'No reason noted'}{r.payload.changedBy?` · ${r.payload.changedBy}`:''}</p></div>
     <div className='text-sm tabular-nums flex items-center gap-2'><span className='text-muted line-through'>{money(o)}</span><ArrowRight size={13} className='text-muted'/><b>{money(svNum(r.payload.newPrice))}</b></div>
     <span className={`text-[12px] font-medium rounded-full px-2.5 py-0.5 tabular-nums ${d===0?'bg-slate-100 text-slate-600':up?'bg-red-50 text-red-700':'bg-green-50 text-green-700'}`}>{d>0?'+':''}{pct}%</span>
     <div className='text-right text-[12px] w-28'><p className='text-slate-700'>{r.payload.effectiveFrom?fmtDate(String(r.payload.effectiveFrom)).split(',')[0]:'—'}</p><p className={r.status==='scheduled'?'text-blue-700':'text-muted'}>{r.status==='scheduled'?'planned':'applied'}</p></div></li>;})}</ul></section>)}
   {phRows.length>phShow&&<div className='text-center'><button className='btn-outline !rounded-full' onClick={()=>setPhShow(n=>n+40)}>Show more ({phRows.length-phShow} left)</button></div>}</div>}
 </div>;

 const spAll=isSP?rowsRaw.filter(r=>r.status!=='archived'):[];
 const spCut=(()=>{if(spWhen==='all')return '';const d=new Date();d.setDate(d.getDate()-Number(spWhen));return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;})();
 const spDocs=[...new Set(spAll.map(r=>String(r.payload.doctor||'')).filter(Boolean))].sort();
 const spScope=spAll.filter(r=>(!spDoc||r.payload.doctor===spDoc)&&(!spCut||String(r.payload.dateTime||'').slice(0,10)>=spCut)&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase())));
 const priceOf=(n:string)=>svNum(svcAll.find(s=>String(s.payload.name).toLowerCase()===n.toLowerCase())?.payload.price);
 const spList=Object.values(spScope.reduce((m:Record<string,any>,r)=>{const n=String(r.payload.service||'Unknown');const e=m[n]||(m[n]={name:n,total:0,done:0,upcoming:0,missed:0});e.total++;if(r.status==='completed')e.done++;else if(['cancelled','no_show'].includes(r.status))e.missed++;else e.upcoming++;return m;},{})).map((e:any)=>({...e,rate:e.total?Math.round(e.done/e.total*100):0,revenue:e.done*priceOf(e.name)})).sort((a:any,b:any)=>b.total-a.total);
 const spMax=Math.max(1,...spList.map((e:any)=>e.total));const spTotal=spScope.length;const spDone=spScope.filter(r=>r.status==='completed').length;const spMissed=spScope.filter(r=>['cancelled','no_show'].includes(r.status)).length;
 const spRev=spList.reduce((s:number,e:any)=>s+e.revenue,0);const spAny=!!(q||spDoc||spWhen!=='all');
 const spView=!isSP?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[CalendarCheck,'Bookings',spTotal,`${spList.length} services`,'#17343B'],[CheckCircle2,'Completed',spTotal?`${Math.round(spDone/spTotal*100)}%`:'—',`${spDone} finished`,'#2F855A'],[AlertTriangle,'Missed',spMissed,spTotal?`${Math.round(spMissed/spTotal*100)}% cancelled or no-show`:'—','#C53030'],[Banknote,'Estimated income',money(spRev),'completed × price','#B89A63']] as any[]).map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight truncate'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 flex flex-wrap items-center gap-2 no-print'>
   <div className='relative flex-1 min-w-[200px] max-w-xs'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search services' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search service or patient…' value={q} onChange={e=>setQ(e.target.value)}/></div>
   <select aria-label='Doctor' className={svSel} value={spDoc} onChange={e=>setSpDoc(e.target.value)}><option value=''>All doctors</option>{spDocs.map(x=><option key={x}>{x}</option>)}</select>
   <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Period'>{([['all','All time'],['30','30 days'],['90','90 days'],['365','1 year']] as const).map(([k,l])=><button key={k} onClick={()=>setSpWhen(k)} aria-pressed={spWhen===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${spWhen===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
   {spAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setSpDoc('');setSpWhen('all');}}><XIcon size={13}/> Clear filters</button>}</div>
  {loading&&!rowsRaw.length?<div className='h-48 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
  :spList.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>No bookings match these filters.</div>
  :<section className='bg-white rounded-3xl border border-slate-100 p-5'>
   <div className='flex flex-wrap items-center justify-between gap-2 mb-4'><h3 className='font-semibold'>Services by bookings</h3><div className='flex gap-4 text-[12px] text-muted'><span className='inline-flex items-center gap-1.5'><i className='w-2.5 h-2.5 rounded-full bg-green-500'/>Completed</span><span className='inline-flex items-center gap-1.5'><i className='w-2.5 h-2.5 rounded-full bg-blue-400'/>Coming up</span><span className='inline-flex items-center gap-1.5'><i className='w-2.5 h-2.5 rounded-full bg-red-400'/>Missed</span></div></div>
   <ul className='space-y-4'>{spList.map((e:any,i:number)=><li key={e.name}>
    <div className='flex items-baseline justify-between gap-3 mb-1.5'><div className='min-w-0 flex items-center gap-2'><span className='w-5 text-[12px] text-muted tabular-nums'>{i+1}</span><button className='font-medium text-sm truncate hover:underline text-left' onClick={()=>router.push(`/module/appointments/appointment-list?q=${encodeURIComponent(e.name)}`)}>{e.name}</button></div>
     <div className='flex items-center gap-4 text-[12.5px] shrink-0'><span className='text-muted'><b className='text-ink'>{e.total}</b> bookings</span><span className={e.rate>=60?'text-green-700':'text-amber-700'}><b>{e.rate}%</b> done</span>{e.revenue>0&&<span className='hidden sm:inline text-muted'>{money(e.revenue)}</span>}</div></div>
    <div className='h-3 rounded-full bg-slate-100 overflow-hidden flex' style={{width:`${Math.max(8,e.total/spMax*100)}%`}}><i style={{width:`${e.done/e.total*100}%`}} className='bg-green-500'/><i style={{width:`${e.upcoming/e.total*100}%`}} className='bg-blue-400'/><i style={{width:`${e.missed/e.total*100}%`}} className='bg-red-400'/></div></li>)}</ul></section>}
 </div>;

 const pkAll=isPK?rowsRaw.filter(r=>r.status!=='archived'):[];
 const pkNum=(v:any)=>Number(v)||0;const pkArr=(v:any):string[]=>Array.isArray(v)?v.map(String):String(v||'').split(/[,;]/).map(x=>x.trim()).filter(Boolean);
 const pkSvcs=[...new Set(pkAll.flatMap(r=>pkArr(r.payload.services)))].sort();
 const pkBands:[string,string,(n:number)=>boolean][]=[['low','Under ৳10,000',n=>n<10000],['mid','৳10,000 – 30,000',n=>n>=10000&&n<=30000],['high','Over ৳30,000',n=>n>30000]];
 const pkRows=pkAll.filter(r=>(!pkStat||r.status===pkStat)&&(!pkSvc||pkArr(r.payload.services).includes(pkSvc))&&(!pkBand||!!pkBands.find(b=>b[0]===pkBand&&b[2](pkNum(r.payload.price))))&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase()))).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))||String(b.id).localeCompare(String(a.id)));
 const pkCnt=(s:string)=>pkAll.filter(r=>r.status===s).length;
 const pkSave=(r:Row)=>Math.max(0,pkNum(r.payload.listPrice)-pkNum(r.payload.price));
 const pkAvgDisc=(()=>{const x=pkRows.filter(r=>pkNum(r.payload.listPrice)>0);return x.length?Math.round(x.reduce((s,r)=>s+pkSave(r)/pkNum(r.payload.listPrice)*100,0)/x.length):0;})();
 const pkAny=!!(q||pkStat||pkSvc||pkBand);
 const pkSel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';
 const PKST:Record<string,[string,string,string]>={published:['Published','#2F855A','#E4F4EA'],draft:['Draft','#B7791F','#FDF3DC']};
 const pkAct=(r:Row,k:string)=>rowActions(r).find(a=>a.key===k);
 const pkView=!isPK?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[Layers,'Packages',pkRows.length,'in this view','#17343B'],[CheckCircle2,'Published',pkCnt('published'),'on sale now','#2F855A'],[ClockIcon,'Drafts',pkCnt('draft'),'not on sale yet','#B7791F'],[Percent,'Average saving',`${pkAvgDisc}%`,'versus buying one by one','#B89A63']] as any[]).map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3 no-print'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-sm'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search packages' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search package or service…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Service' className={pkSel} value={pkSvc} onChange={e=>setPkSvc(e.target.value)}><option value=''>Any service</option>{pkSvcs.map(x=><option key={x}>{x}</option>)}</select>
    <select aria-label='Price' className={pkSel} value={pkBand} onChange={e=>setPkBand(e.target.value)}><option value=''>Any price</option>{pkBands.map(b=><option key={b[0]} value={b[0]}>{b[1]}</option>)}</select>
    {pkAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setPkStat('');setPkSvc('');setPkBand('');}}><XIcon size={13}/> Clear filters</button>}</div>
   <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Status'>{([['','All'],['published','Published'],['draft','Drafts']] as const).map(([k,l])=><button key={k||'all'} onClick={()=>setPkStat(k)} aria-pressed={pkStat===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${pkStat===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div></div>
  {loading&&!rowsRaw.length?<div className='grid md:grid-cols-2 gap-4'>{[0,1].map(i=><div key={i} className='h-64 rounded-3xl bg-white border border-slate-100 animate-pulse'/>)}</div>
  :pkRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{pkAny?'No packages match these filters.':'No packages yet. Use “Create Package” to build the first one.'}</div>
  :<div className='grid md:grid-cols-2 gap-4'>{pkRows.map((r,i)=>{const p=r.payload;const st=PKST[r.status]||[r.status,'#66757A','#EEF1F2'];const svcs=pkArr(p.services);const save=pkSave(r);const lp=pkNum(p.listPrice);const days=pkNum(p.validityDays)||pkNum(p.validityMonths)*30;const col=['#17343B','#B89A63','#3F8F6B','#D08A3C','#6B8E9B'][i%5];
   const pub=pkAct(r,'publish'),sell=pkAct(r,'sell'),prev=pkAct(r,'preview');
   return <article key={r.id} className='bg-white rounded-3xl border border-slate-100 p-5 flex flex-col hover:shadow-md transition'>
    <header className='flex items-start gap-3'>
     <span className='w-11 h-11 rounded-2xl grid place-items-center text-white shrink-0' style={{background:col}}><Layers size={19}/></span>
     <div className='min-w-0 flex-1'><button className='block text-left font-semibold truncate hover:underline max-w-full' onClick={()=>setDetail(r)}>{p.name}</button><span className='inline-block text-[11.5px] font-medium rounded-full px-2.5 py-0.5 mt-1' style={{background:st[2],color:st[1]}}>{st[0]}</span></div>
     <div className='text-right shrink-0'><p className='text-xl font-semibold leading-tight tabular-nums'>{money(pkNum(p.price))}</p>{save>0&&<p className='text-[11.5px] text-muted'><s>{money(lp)}</s> <span className='text-green-700'>save {money(save)}</span></p>}</div></header>
    <div className='mt-4 grid grid-cols-2 gap-2'><div className='rounded-xl bg-slate-50 py-2.5 text-center'><p className='text-lg font-semibold leading-tight'>{pkNum(p.sessions)}</p><p className='text-[11px] text-muted'>sessions</p></div><div className='rounded-xl bg-slate-50 py-2.5 text-center'><p className='text-lg font-semibold leading-tight'>{days?(days%30===0?`${days/30} mo`:`${days} d`):'—'}</p><p className='text-[11px] text-muted'>valid for</p></div></div>
    <div className='mt-3 flex-1'>{svcs.length>0?<div className='flex flex-wrap gap-1.5'>{svcs.slice(0,4).map(x=><span key={x} className='text-[12px] rounded-full px-2.5 py-0.5 bg-cream text-teal'>{x}</span>)}{svcs.length>4&&<span className='text-[12px] text-muted self-center'>+{svcs.length-4}</span>}</div>:<p className='text-[12.5px] text-muted'>No services chosen yet</p>}{p.terms&&<p className='text-[12px] text-muted mt-2 line-clamp-2'>{String(p.terms)}</p>}</div>
    <footer className='flex flex-wrap items-center gap-2 mt-4 pt-4 border-t border-slate-100'>
     {pub&&<button className='btn-primary !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(pub,r)}><CheckCircle2 size={13}/> Activate</button>}
     {sell&&<button className='btn-primary !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(sell,r)}><Users size={13}/> Sell to customer</button>}
     {prev&&<button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(prev,r)}><Eye size={13}/> Preview</button>}
     <span className='ml-auto flex items-center gap-1 no-print'>{editable(r)&&<button title='Edit' aria-label='Edit' className='icon-btn' onClick={()=>openForm('edit',r)}><Pencil size={15}/></button>}<ActionMenu r={r} compact/></span></footer></article>;})}</div>}
 </div>;

 const lgAll=isLG?rowsRaw:[];
 const lgDay=(r:Row)=>String(r.payload.entryDate||r.created_at||'').slice(0,10);
 const lgCut=(()=>{if(lgWhen==='all')return '';const d=new Date();d.setDate(d.getDate()-Number(lgWhen));return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;})();
 const LGT:Record<string,[string,string,string,any]>={purchase:['Bought','#2F855A','#E4F4EA',Plus],redeem:['Used','#2B6CB0','#E3EEFB',CheckCircle2],adjust:['Adjusted','#B7791F','#FDF3DC',Pencil],expire:['Expired','#C53030','#FCE8E8',ClockIcon],refund:['Refunded','#6B46C1','#EEE8FA',RefreshCw]};
 const lgScope=lgAll.filter(r=>(!lgCut||lgDay(r)>=lgCut)&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase())));
 const lgRows=lgScope.filter(r=>!lgType||r.payload.entryType===lgType).sort((a,b)=>String(b.payload.entryDate||b.created_at).localeCompare(String(a.payload.entryDate||a.created_at)));
 const lgSum=(t:string)=>lgScope.filter(r=>r.payload.entryType===t).reduce((s,r)=>s+Math.abs(Number(r.payload.sessions)||0),0);
 const lgCnt=(t:string)=>lgScope.filter(r=>r.payload.entryType===t).length;
 const lgGroups:[string,Row[]][]=[];lgRows.slice(0,lgShow).forEach(r=>{const d=lgDay(r);const g=lgGroups[lgGroups.length-1];if(g&&g[0]===d)g[1].push(r);else lgGroups.push([d,[r]]);});
 const lgTitle=(d:string)=>{if(d===todayS)return 'Today';const y=new Date(nowD);y.setDate(nowD.getDate()-1);if(d===`${y.getFullYear()}-${pad2(y.getMonth()+1)}-${pad2(y.getDate())}`)return 'Yesterday';return d?new Date(d+'T00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):'No date';};
 const lgAny=!!(q||lgType||lgWhen!=='all');
 const lgView=!isLG?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[Layers,'Entries',lgScope.length,'in this view','#17343B'],[Plus,'Sessions sold',lgSum('purchase'),`${lgCnt('purchase')} purchases`,'#2F855A'],[CheckCircle2,'Sessions used',lgSum('redeem'),`${lgCnt('redeem')} visits`,'#2B6CB0'],[ClockIcon,'Expired or refunded',lgSum('expire')+lgSum('refund'),'sessions lost','#C53030']] as any[]).map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3 no-print'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-sm'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search history' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search customer or reference…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Period'>{([['all','All time'],['7','7 days'],['30','30 days'],['90','90 days']] as const).map(([k,l])=><button key={k} onClick={()=>setLgWhen(k)} aria-pressed={lgWhen===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${lgWhen===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
    {lgAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setLgType('');setLgWhen('all');}}><XIcon size={13}/> Clear filters</button>}</div>
   <div className='flex flex-wrap gap-1.5'>{[['','All',lgScope.length] as [string,string,number],...Object.keys(LGT).map(k=>[k,LGT[k][0],lgCnt(k)] as [string,string,number])].map(([k,l,n])=><button key={k||'all'} onClick={()=>setLgType(lgType===k?'':k)} aria-pressed={lgType===k} className={`px-3 py-1 rounded-full text-[12.5px] border transition ${lgType===k?'bg-teal text-white border-teal':'bg-white border-slate-200 text-muted hover:text-ink hover:border-slate-300'}`}>{l} <b className={lgType===k?'text-white':'text-ink'}>{n}</b></button>)}</div></div>
  {loading&&!rowsRaw.length?<div className='h-48 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
  :lgRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{lgAny?'Nothing matches these filters.':'No session activity yet.'}</div>
  :<div className='space-y-5'>{lgGroups.map(([day,list])=><section key={day} className='bg-white rounded-3xl border border-slate-100 overflow-hidden'>
   <header className='flex items-center gap-2.5 px-5 py-3 border-b border-slate-100 bg-slate-50/50'><h3 className={`font-semibold text-sm ${day===todayS?'text-teal':''}`}>{lgTitle(day)}</h3><span className='text-[12px] bg-white border border-slate-200 text-slate-600 rounded-full px-2 py-0.5'>{list.length}</span></header>
   <ul className='divide-y divide-slate-100'>{list.map(r=>{const t=LGT[String(r.payload.entryType)]||['Entry','#66757A','#EEF1F2',Layers];const Ic=t[3];const n=Number(r.payload.sessions)||0;
    return <li key={r.id} className='flex items-center gap-4 px-5 py-3.5'>
     <span className='w-10 h-10 rounded-full grid place-items-center shrink-0' style={{background:t[2],color:t[1]}}><Ic size={16}/></span>
     <div className='min-w-0 flex-1'><p className='font-medium text-sm truncate'>{r.payload.customer||'Customer'}</p><p className='text-[12.5px] text-muted truncate'>{t[0]}{r.payload.reference?` · ${r.payload.reference}`:''}{r.payload.actor?` · ${r.payload.actor}`:''}</p></div>
     <span className='text-[12px] font-medium rounded-full px-2.5 py-0.5 tabular-nums' style={{background:t[2],color:t[1]}}>{n>0?'+':''}{n} session{Math.abs(n)===1?'':'s'}</span>
     <div className='w-24 text-right'><p className='text-sm font-semibold tabular-nums'>{Number(r.payload.balanceAfter)||0}</p><p className='text-[11px] text-muted'>left</p></div></li>;})}</ul></section>)}
   {lgRows.length>lgShow&&<div className='text-center'><button className='btn-outline !rounded-full' onClick={()=>setLgShow(n=>n+40)}>Show more ({lgRows.length-lgShow} left)</button></div>}</div>}
 </div>;

 const mbAll=isMB?rowsRaw.filter(r=>r.status!=='archived'):[];
 const mbDays=(r:Row)=>{const e=String(r.payload.endDate||'').slice(0,10);return e?Math.round((Date.parse(e)-Date.parse(todayS))/864e5):null;};
 const TIER:Record<string,[string,string]>={Silver:['#66757A','#EEF1F2'],Gold:['#B7791F','#FDF3DC'],Platinum:['#6B46C1','#EEE8FA']};
 const mbRows=mbAll.filter(r=>(!mbTier||r.payload.tier===mbTier)&&(!mbStat||r.status===mbStat)&&(!mbSoon||(mbDays(r)!==null&&mbDays(r)!<=30&&mbDays(r)!>=0))&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase()))).sort((a,b)=>(Number(b.payload.points)||0)-(Number(a.payload.points)||0));
 const mbPoints=mbRows.reduce((s,r)=>s+(Number(r.payload.points)||0),0);const mbSoonN=mbAll.filter(r=>r.status==='active'&&mbDays(r)!==null&&mbDays(r)!<=30&&mbDays(r)!>=0).length;
 const mbAny=!!(q||mbTier||mbStat||mbSoon);
 const mbVipRows=mbVips.filter(r=>(!mbTier||mbTier==='VIP')&&(!mbStat||mbStat==='active')&&!mbSoon&&(!q||`${r.payload.name} ${r.payload.phone} ${r.payload.patientCode}`.toLowerCase().includes(q.toLowerCase())));
 const mbView=!isMB?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[Users,'Members',mbRows.length+mbVipRows.length,`${mbAll.filter(r=>r.status==='active').length+mbVips.length} active, ${mbVips.length} VIP`,'#17343B'],[Sparkles,'Points held',mbPoints.toLocaleString(),'across members','#B89A63'],[AlertTriangle,'Expiring soon',mbSoonN,'within 30 days','#B7791F'],[Layers,'Gold & Platinum',mbAll.filter(r=>['Gold','Platinum'].includes(String(r.payload.tier))).length,'top tiers','#6B46C1']] as any[]).map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 flex flex-wrap items-center gap-2 no-print'>
   <div className='relative flex-1 min-w-[200px] max-w-xs'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search members' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search member…' value={q} onChange={e=>setQ(e.target.value)}/></div>
   <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Tier'>{([['','All tiers'],['Silver','Silver'],['Gold','Gold'],['Platinum','Platinum'],['VIP','VIP']] as const).filter(([k])=>k!=='VIP'||canMbVip).map(([k,l])=><button key={k||'all'} onClick={()=>setMbTier(k)} aria-pressed={mbTier===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${mbTier===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
   <select aria-label='Status' className='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal' value={mbStat} onChange={e=>setMbStat(e.target.value)}><option value=''>Any status</option><option value='active'>Active</option><option value='expired'>Expired</option><option value='suspended'>Suspended</option></select>
   <label className='inline-flex items-center gap-2 text-[13px] cursor-pointer'><input type='checkbox' checked={mbSoon} onChange={e=>setMbSoon(e.target.checked)}/> Expiring soon</label>
   {mbAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setMbTier('');setMbStat('');setMbSoon(false);}}><XIcon size={13}/> Clear filters</button>}</div>
  {loading&&!rowsRaw.length?<div className='grid md:grid-cols-2 gap-4'>{[0,1].map(i=><div key={i} className='h-48 rounded-3xl bg-white border border-slate-100 animate-pulse'/>)}</div>
  :mbRows.length+mbVipRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{mbTier==='VIP'&&!q?'No VIP clients yet. The limits are under Setup → VIP clients.':mbAny?'No members match these filters.':'No members yet. Use “Add Membership”.'}</div>
  :<div className='grid md:grid-cols-2 gap-4'>{mbVipRows.map((r,i)=>{const p=r.payload;const name=String(p.name||'?');
   return <article key={r.id} className='bg-white rounded-3xl border border-slate-100 p-5 flex flex-col hover:shadow-md transition'>
    <header className='flex items-start gap-3'><span className='w-12 h-12 rounded-full grid place-items-center text-white font-semibold text-lg shrink-0' style={{background:['#17343B','#B89A63','#3F8F6B','#D08A3C','#6B8E9B'][i%5]}}>{name[0]}</span>
     <div className='min-w-0 flex-1'><button className='block text-left font-semibold truncate hover:underline max-w-full' onClick={()=>setPtCard({name,id:r.id})}>{name}</button><div className='mt-1'><VipBadge reason={p.vipReason}/></div></div></header>
    <div className='mt-4 flex-1 space-y-2'><p className='text-[12.5px] text-slate-700'>{p.vipReason}</p><p className='text-[12.5px] text-muted'>{[p.patientCode&&`ID ${p.patientCode}`,p.phone].filter(Boolean).join(' · ')}</p></div>
    <footer className='flex items-center gap-2 mt-4 pt-4 border-t border-slate-100'><button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>setPtCard({name,id:r.id})}>View client</button><span className='ml-auto text-[11.5px] text-muted'>{p.vipManual?'Added by an admin':'Automatic'}</span></footer></article>;})}{mbRows.map((r,i)=>{const p=r.payload;const tier=String(p.tier||'Silver');const tc=TIER[tier]||TIER.Silver;const d=mbDays(r);const cust=String(p.customer||'?');const add=pkAct(r,'add_points'),red=pkAct(r,'redeem_points'),ren=pkAct(r,'renew');
   return <article key={r.id} className='bg-white rounded-3xl border border-slate-100 p-5 flex flex-col hover:shadow-md transition'>
    <header className='flex items-start gap-3'><span className='w-12 h-12 rounded-full grid place-items-center text-white font-semibold text-lg shrink-0' style={{background:['#17343B','#B89A63','#3F8F6B','#D08A3C','#6B8E9B'][i%5]}}>{cust[0]}</span>
     <div className='min-w-0 flex-1'><button className='block text-left font-semibold truncate hover:underline max-w-full' onClick={()=>setDetail(r)}>{cust}</button><div className='flex items-center gap-1.5 mt-1'><span className='text-[11.5px] font-semibold rounded-full px-2.5 py-0.5' style={{background:tc[1],color:tc[0]}}>{tier}</span>{r.status!=='active'&&<span className='text-[11.5px] rounded-full px-2 py-0.5 bg-slate-100 text-slate-600 capitalize'>{r.status}</span>}</div></div>
     <div className='text-right shrink-0'><p className='text-2xl font-semibold leading-tight tabular-nums'>{(Number(p.points)||0).toLocaleString()}</p><p className='text-[11.5px] text-muted'>points</p></div></header>
    <div className='mt-4 flex-1 space-y-2'>
     <p className='text-[12.5px] text-slate-700'>{p.startDate?`From ${fmtDate(String(p.startDate)).split(',')[0]}`:''}{p.endDate?` · until ${fmtDate(String(p.endDate)).split(',')[0]}`:''}{d!==null&&r.status==='active'?<span className={`ml-2 text-[12px] ${d<0?'text-red-600':d<=30?'text-amber-700':'text-muted'}`}>{d<0?`expired ${-d} d ago`:`${d} days left`}</span>:null}</p>
     {p.benefits&&<p className='text-[12.5px] text-muted line-clamp-2'>{String(p.benefits)}</p>}</div>
    <footer className='flex flex-wrap items-center gap-2 mt-4 pt-4 border-t border-slate-100'>
     {add&&<button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(add,r)}><Plus size={13}/> Add points</button>}
     {red&&<button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(red,r)}>Redeem</button>}
     {ren&&(r.status!=='active'||(d!==null&&d<=30))&&<button className='btn-primary !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(ren,r)}><RefreshCw size={13}/> Renew</button>}
     <span className='ml-auto flex items-center gap-1 no-print'>{editable(r)&&<button title='Edit' aria-label='Edit' className='icon-btn' onClick={()=>openForm('edit',r)}><Pencil size={15}/></button>}<ActionMenu r={r} compact/></span></footer></article>;})}</div>}
 </div>;

 const btAll=isBT?rowsRaw.filter(r=>r.status!=='archived'):[];
 const btLeft=(r:Row):number|null=>{const e=String(r.payload.expiryDate||'').slice(0,10);return e?Math.round((Date.parse(e)-Date.parse(todayS))/864e5):null;};
 const btQty=(r:Row)=>Number(r.payload.quantity)||0;
 const btProducts=[...new Set(btAll.map(r=>String(r.payload.product||'')).filter(Boolean))].sort();
 const btSups=[...new Set(btAll.map(r=>String(r.payload.supplier||'')).filter(Boolean))].sort();
 const btWin=(r:Row)=>{const d=btLeft(r);if(btWhen==='all')return true;if(d===null)return false;if(btWhen==='expired')return d<0;return d>=0&&d<=Number(btWhen);};
 const btRows=btAll.filter(r=>(!btStat||r.status===btStat)&&(!btProd||r.payload.product===btProd)&&(!btSup||r.payload.supplier===btSup)&&btWin(r)&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase()))).sort((a,b)=>(btLeft(a)??99999)-(btLeft(b)??99999));
 const btLive=btAll.filter(r=>['available','blocked'].includes(r.status)&&btQty(r)>0);
 const btExp=btLive.filter(r=>(btLeft(r)??1)<0);const btSoon=btLive.filter(r=>{const d=btLeft(r);return d!==null&&d>=0&&d<=30;});
 const btAny=!!(q||btStat||btProd||btSup||btWhen!=='all');
 const btTone=(r:Row):[string,string,string]=>{const d=btLeft(r);if(['depleted'].includes(r.status))return ['#66757A','#EEF1F2','used up'];if(d===null)return ['#66757A','#EEF1F2','no date'];if(d<0)return ['#C53030','#FCE8E8',`expired ${-d} d ago`];if(d<=30)return ['#C25B5B','#FCE8E8',`${d} d left`];if(d<=60)return ['#B7791F','#FDF3DC',`${d} d left`];if(d<=90)return ['#8A6F3E','#F6EFE0',`${d} d left`];return ['#2F855A','#E4F4EA',`${d} d left`];};
 const btSel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';
 const btView=!isBT?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[Boxes,'Batches',btRows.length,`${btLive.length} with stock`,'#17343B'],[AlertTriangle,'Expired',btExp.length,`${btExp.reduce((s,r)=>s+btQty(r),0)} units to write off`,'#C53030'],[ClockIcon,'Expiring in 30 days',btSoon.length,`${btSoon.reduce((s,r)=>s+btQty(r),0)} units`,'#B7791F'],[CheckCircle2,'Healthy',btLive.filter(r=>(btLeft(r)??999)>90).length,'more than 90 days left','#2F855A']] as any[]).map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3 no-print'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-xs'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search batches' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search product or batch no…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Product' className={btSel} value={btProd} onChange={e=>setBtProd(e.target.value)}><option value=''>All products</option>{btProducts.map(x=><option key={x}>{x}</option>)}</select>
    {btSups.length>0&&<select aria-label='Supplier' className={btSel} value={btSup} onChange={e=>setBtSup(e.target.value)}><option value=''>All suppliers</option>{btSups.map(x=><option key={x}>{x}</option>)}</select>}
    {btAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setBtStat('');setBtProd('');setBtSup('');setBtWhen('all');}}><XIcon size={13}/> Clear filters</button>}</div>
   <div className='flex flex-wrap items-center gap-3'>
    <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Expiry'>{([['all','Any expiry'],['expired','Expired'],['30','Within 30 days'],['60','Within 60'],['90','Within 90']] as const).map(([k,l])=><button key={k} onClick={()=>setBtWhen(k)} aria-pressed={btWhen===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${btWhen===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
    <div className='flex flex-wrap gap-1.5'>{[['','All',btAll.length] as [string,string,number],...['available','blocked','expired','depleted'].map(s=>[s,s[0].toUpperCase()+s.slice(1),btAll.filter(r=>r.status===s).length] as [string,string,number])].map(([k,l,n])=><button key={k||'all'} onClick={()=>setBtStat(btStat===k?'':k)} aria-pressed={btStat===k} className={`px-3 py-1 rounded-full text-[12.5px] border transition ${btStat===k?'bg-teal text-white border-teal':'bg-white border-slate-200 text-muted hover:text-ink hover:border-slate-300'}`}>{l} <b className={btStat===k?'text-white':'text-ink'}>{n}</b></button>)}</div></div></div>
  {loading&&!rowsRaw.length?<div className='h-48 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
  :btRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{btAny?'No batches match these filters.':'Nothing to show.'}</div>
  :<section className='bg-white rounded-3xl border border-slate-100 overflow-hidden'><ul className='divide-y divide-slate-100'>{btRows.slice(0,btShow).map(r=>{const t=btTone(r);const d=btLeft(r);const pct=d===null?0:Math.max(0,Math.min(100,d/180*100));const blk=rowActions(r).find(a=>a.key==='block'),unb=rowActions(r).find(a=>a.key==='unblock'),exp=rowActions(r).find(a=>a.key==='mark_expired');
   return <li key={r.id} className='flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 hover:bg-slate-50/70'>
    <span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:t[1],color:t[0]}}><Boxes size={17}/></span>
    <div className='min-w-0 flex-1 basis-52'><p className='font-medium text-sm truncate'>{r.payload.product}</p><p className='text-[12.5px] text-muted truncate'>Batch {r.payload.batchNo}{r.payload.supplier?` · ${r.payload.supplier}`:''}</p></div>
    <div className='w-24 text-right'><p className='text-sm font-semibold tabular-nums'>{btQty(r)}</p><p className='text-[11px] text-muted'>units</p></div>
    <div className='w-44'><div className='flex items-center justify-between text-[12px] mb-1'><span className='text-slate-700'>{r.payload.expiryDate?fmtDate(String(r.payload.expiryDate)).split(',')[0]:'—'}</span><span className='font-medium' style={{color:t[0]}}>{t[2]}</span></div><div className='h-1.5 rounded-full bg-slate-100'><div className='h-1.5 rounded-full' style={{width:`${d!==null&&d<0?100:pct}%`,background:t[0]}}/></div></div>
    <span className='text-[11.5px] rounded-full px-2.5 py-0.5 capitalize' style={{background:r.status==='available'?'#E4F4EA':r.status==='blocked'?'#FDF3DC':'#EEF1F2',color:r.status==='available'?'#2F855A':r.status==='blocked'?'#B7791F':'#66757A'}}>{r.status}</span>
    <span className='flex items-center gap-1.5 no-print'>{exp&&(btLeft(r)??1)<0&&<button className='btn-outline !rounded-full !py-1 !px-3 text-[12.5px] !text-red-600' onClick={()=>startAction(exp,r)}>Write off</button>}{blk&&(btLeft(r)??1)>=0&&(btLeft(r)??999)<=30&&<button className='btn-outline !rounded-full !py-1 !px-3 text-[12.5px]' onClick={()=>startAction(blk,r)}>Block</button>}{unb&&<button className='btn-outline !rounded-full !py-1 !px-3 text-[12.5px]' onClick={()=>startAction(unb,r)}>Unblock</button>}<ActionMenu r={r} compact/></span></li>;})}</ul>
   {btRows.length>btShow&&<div className='text-center py-4 border-t border-slate-100'><button className='btn-outline !rounded-full' onClick={()=>setBtShow(n=>n+40)}>Show more ({btRows.length-btShow} left)</button></div>}</section>}
 </div>;

 const mvAll=isMV?rowsRaw:[];
 const MVT:Record<string,[string,string,string,any,number]>={receipt:['Received','#2F855A','#E4F4EA',Plus,1],return:['Returned','#2F855A','#E4F4EA',RefreshCw,1],transfer_in:['Transfer in','#2B6CB0','#E3EEFB',ArrowRight,1],adjustment:['Adjusted','#B7791F','#FDF3DC',Pencil,0],dispense:['Dispensed','#6B46C1','#EEE8FA',Pill,-1],sale:['Sold','#6B46C1','#EEE8FA',Banknote,-1],transfer_out:['Transfer out','#2B6CB0','#E3EEFB',ArrowRight,-1],damage:['Damaged','#C53030','#FCE8E8',AlertTriangle,-1],expiry:['Expired','#C53030','#FCE8E8',ClockIcon,-1]};
 const mvDay=(r:Row)=>String(r.payload.movedAt||r.created_at||'').slice(0,10);
 const mvSigned=(r:Row)=>{const t=MVT[String(r.payload.movementType)];const q0=Number(r.payload.quantity)||0;return !t||t[4]===0?q0:t[4]*Math.abs(q0);};
 const mvCut=(()=>{if(mvWhen==='all')return '';const d=new Date();d.setDate(d.getDate()-Number(mvWhen));return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;})();
 const mvProducts=[...new Set(mvAll.map(r=>String(r.payload.product||'')).filter(Boolean))].sort();
 const mvScope=mvAll.filter(r=>(!mvCut||mvDay(r)>=mvCut)&&(!mvProd||r.payload.product===mvProd)&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase())));
 const mvRows=mvScope.filter(r=>!mvType||r.payload.movementType===mvType).sort((a,b)=>String(b.payload.movedAt||b.created_at).localeCompare(String(a.payload.movedAt||a.created_at)));
 const mvIn=mvScope.filter(r=>mvSigned(r)>0).reduce((s,r)=>s+mvSigned(r),0);const mvOut=mvScope.filter(r=>mvSigned(r)<0).reduce((s,r)=>s+Math.abs(mvSigned(r)),0);
 const mvLoss=mvScope.filter(r=>['damage','expiry'].includes(String(r.payload.movementType))).reduce((s,r)=>s+Math.abs(Number(r.payload.quantity)||0),0);
 const mvGroups:[string,Row[]][]=[];mvRows.slice(0,mvShow).forEach(r=>{const d=mvDay(r);const g=mvGroups[mvGroups.length-1];if(g&&g[0]===d)g[1].push(r);else mvGroups.push([d,[r]]);});
 const mvTitle=(d:string)=>{if(d===todayS)return 'Today';const y=new Date(nowD);y.setDate(nowD.getDate()-1);if(d===`${y.getFullYear()}-${pad2(y.getMonth()+1)}-${pad2(y.getDate())}`)return 'Yesterday';return d?new Date(d+'T00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):'No date';};
 const mvAny=!!(q||mvType||mvProd||mvWhen!=='all');
 const mvView=!isMV?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[Boxes,'Movements',mvScope.length,'in this view','#17343B'],[Plus,'Stock in',mvIn,'units added','#2F855A'],[ArrowRight,'Stock out',mvOut,'units used or sold','#6B46C1'],[AlertTriangle,'Lost',mvLoss,'damaged or expired','#C53030']] as any[]).map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3 no-print'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-xs'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search movements' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search product, reason or reference…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Product' className='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal' value={mvProd} onChange={e=>setMvProd(e.target.value)}><option value=''>All products</option>{mvProducts.map(x=><option key={x}>{x}</option>)}</select>
    <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Period'>{([['all','All time'],['7','7 days'],['30','30 days'],['90','90 days']] as const).map(([k,l])=><button key={k} onClick={()=>setMvWhen(k)} aria-pressed={mvWhen===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${mvWhen===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
    {mvAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setMvType('');setMvProd('');setMvWhen('all');}}><XIcon size={13}/> Clear filters</button>}</div>
   <div className='flex flex-wrap gap-1.5'>{[['','All',mvScope.length] as [string,string,number],...Object.keys(MVT).map(k=>[k,MVT[k][0],mvScope.filter(r=>r.payload.movementType===k).length] as [string,string,number])].filter(([k,,n])=>!k||n>0||mvType===k).map(([k,l,n])=><button key={k||'all'} onClick={()=>setMvType(mvType===k?'':k)} aria-pressed={mvType===k} className={`px-3 py-1 rounded-full text-[12.5px] border transition ${mvType===k?'bg-teal text-white border-teal':'bg-white border-slate-200 text-muted hover:text-ink hover:border-slate-300'}`}>{l} <b className={mvType===k?'text-white':'text-ink'}>{n}</b></button>)}</div></div>
  {loading&&!rowsRaw.length?<div className='h-48 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
  :mvRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{mvAny?'No movements match these filters.':'No stock movements yet.'}</div>
  :<div className='space-y-5'>{mvGroups.map(([day,list])=><section key={day} className='bg-white rounded-3xl border border-slate-100 overflow-hidden'>
   <header className='flex items-center gap-2.5 px-5 py-3 border-b border-slate-100 bg-slate-50/50'><h3 className={`font-semibold text-sm ${day===todayS?'text-teal':''}`}>{mvTitle(day)}</h3><span className='text-[12px] bg-white border border-slate-200 text-slate-600 rounded-full px-2 py-0.5'>{list.length}</span></header>
   <ul className='divide-y divide-slate-100'>{list.map(r=>{const t=MVT[String(r.payload.movementType)]||['Movement','#66757A','#EEF1F2',Boxes,0];const Ic=t[3];const n=mvSigned(r);
    return <li key={r.id} className='flex items-center gap-4 px-5 py-3.5'>
     <span className='w-10 h-10 rounded-full grid place-items-center shrink-0' style={{background:t[2],color:t[1]}}><Ic size={16}/></span>
     <div className='min-w-0 flex-1'><p className='font-medium text-sm truncate'>{r.payload.product}</p><p className='text-[12.5px] text-muted truncate'>{t[0]}{r.payload.reason?` · ${r.payload.reason}`:''}{r.payload.reference?` · ${r.payload.reference}`:''}{r.payload.actor?` · ${r.payload.actor}`:''}</p></div>
     <span className='text-[13px] font-semibold rounded-full px-3 py-0.5 tabular-nums' style={{background:t[2],color:t[1]}}>{n>0?'+':''}{n}</span>
     <div className='w-24 text-right'><p className='text-sm font-semibold tabular-nums'>{Number(r.payload.balanceAfter)||0}</p><p className='text-[11px] text-muted'>in stock</p></div></li>;})}</ul></section>)}
   {mvRows.length>mvShow&&<div className='text-center'><button className='btn-outline !rounded-full' onClick={()=>setMvShow(n=>n+40)}>Show more ({mvRows.length-mvShow} left)</button></div>}</div>}
 </div>;

 const trAll=isTR?rowsRaw.filter(r=>r.status!=='archived'):[];
 const TRS:Record<string,[string,string,string]>={requested:['Requested','#B7791F','#FDF3DC'],approved:['Approved','#1F6F8B','#E3F1F7'],dispatched:['On the way','#6B46C1','#EEE8FA'],received:['Received','#2F855A','#E4F4EA'],variance:['Mismatch','#C53030','#FCE8E8'],cancelled:['Cancelled','#66757A','#EEF1F2']};
 const TRSTEPS=['requested','approved','dispatched','received'];
 const trBranches=[...new Set(trAll.flatMap(r=>[String(r.payload.fromBranch||''),String(r.payload.toBranch||'')]).filter(Boolean))].sort();
 const trProducts=[...new Set(trAll.map(r=>String(r.payload.product||'')).filter(Boolean))].sort();
 const trCut=(()=>{if(trWhen==='all')return '';const d=new Date();d.setDate(d.getDate()-Number(trWhen));return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;})();
 const trScope=trAll.filter(r=>(!trBr||r.payload.fromBranch===trBr||r.payload.toBranch===trBr)&&(!trProd||r.payload.product===trProd)&&(!trCut||String(r.created_at).slice(0,10)>=trCut)&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase())));
 const trRows=trScope.filter(r=>!trStat||r.status===trStat).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
 const trCnt=(s:string)=>trScope.filter(r=>r.status===s).length;const trOpen=['requested','approved','dispatched'].reduce((n,s)=>n+trCnt(s),0);
 const TRNEXT:Record<string,[string,string]>={requested:['approve','Approve'],approved:['dispatch','Dispatch'],dispatched:['receive','Receive'],variance:['resolve_variance','Resolve']};
 const trAny=!!(q||trStat||trBr||trProd||trWhen!=='all');
 const trView=!isTR?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[Boxes,'Transfers',trScope.length,'in this view','#17343B'],[ClockIcon,'In progress',trOpen,`${trCnt('requested')} waiting for approval`,'#1F6F8B'],[CheckCircle2,'Received',trCnt('received'),'arrived safely','#2F855A'],[AlertTriangle,'Mismatches',trCnt('variance'),'quantity did not match','#C53030']] as any[]).map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3 no-print'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-xs'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search transfers' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search product, branch or number…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Branch' className='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal' value={trBr} onChange={e=>setTrBr(e.target.value)}><option value=''>Any branch</option>{trBranches.map(x=><option key={x}>{x}</option>)}</select>
    <select aria-label='Product' className='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal' value={trProd} onChange={e=>setTrProd(e.target.value)}><option value=''>All products</option>{trProducts.map(x=><option key={x}>{x}</option>)}</select>
    <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Period'>{([['all','All time'],['30','30 days'],['90','90 days']] as const).map(([k,l])=><button key={k} onClick={()=>setTrWhen(k)} aria-pressed={trWhen===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${trWhen===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
    {trAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setTrStat('');setTrBr('');setTrProd('');setTrWhen('all');}}><XIcon size={13}/> Clear filters</button>}</div>
   <div className='flex flex-wrap gap-1.5'>{[['','All',trScope.length] as [string,string,number],...Object.keys(TRS).map(k=>[k,TRS[k][0],trCnt(k)] as [string,string,number])].map(([k,l,n])=><button key={k||'all'} onClick={()=>setTrStat(trStat===k?'':k)} aria-pressed={trStat===k} className={`px-3 py-1 rounded-full text-[12.5px] border transition ${trStat===k?'bg-teal text-white border-teal':'bg-white border-slate-200 text-muted hover:text-ink hover:border-slate-300'}`}>{l} <b className={trStat===k?'text-white':'text-ink'}>{n}</b></button>)}</div></div>
  {loading&&!rowsRaw.length?<div className='h-48 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
  :trRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{trAny?'No transfers match these filters.':'No transfers yet. Use “Transfer Stock”.'}</div>
  :<div className='grid lg:grid-cols-2 gap-4'>{trRows.slice(0,trShow).map(r=>{const p=r.payload;const st=TRS[r.status]||[r.status,'#66757A','#EEF1F2'];const idx=TRSTEPS.indexOf(r.status==='variance'?'received':r.status);const nx=TRNEXT[r.status];const act=nx?rowActions(r).find(a=>a.key===nx[0]):undefined;
   return <article key={r.id} className='bg-white rounded-3xl border border-slate-100 p-5 flex flex-col hover:shadow-md transition'>
    <header className='flex items-start gap-3'><span className='w-11 h-11 rounded-2xl grid place-items-center shrink-0' style={{background:st[2],color:st[1]}}><Boxes size={19}/></span>
     <div className='min-w-0 flex-1'><button className='block text-left font-semibold truncate hover:underline max-w-full' onClick={()=>setDetail(r)}>{p.product}</button><p className='text-[12px] text-muted'>{p.transferNo}{p.requestedBy?` · ${p.requestedBy}`:''}</p></div>
     <div className='text-right shrink-0'><p className='text-xl font-semibold leading-tight tabular-nums'>×{Number(p.quantity)||0}</p><span className='text-[11.5px] font-medium rounded-full px-2.5 py-0.5' style={{background:st[2],color:st[1]}}>{st[0]}</span></div></header>
    <div className='mt-4 flex items-center gap-2 text-sm'><span className='rounded-xl bg-slate-50 px-3 py-1.5 truncate'>{p.fromBranch}</span><ArrowRight size={15} className='text-muted shrink-0'/><span className='rounded-xl bg-slate-50 px-3 py-1.5 truncate'>{p.toBranch}</span></div>
    {r.status!=='cancelled'&&<ol className='mt-4 flex items-center'>{TRSTEPS.map((s,i)=>{const done=i<=idx;return <li key={s} className='flex-1 flex flex-col items-center relative'>{i>0&&<span className={`absolute top-[9px] right-1/2 w-full h-0.5 ${i<=idx?'bg-teal':'bg-slate-200'}`}/>}<span className={`relative z-[1] w-5 h-5 rounded-full grid place-items-center text-[10px] font-semibold ${done?'bg-teal text-white':'bg-white border border-slate-300 text-muted'}`}>{done?'✓':i+1}</span><span className={`mt-1 text-[10.5px] ${i===idx?'font-semibold text-ink':'text-muted'}`}>{TRS[s][0]}</span></li>;})}</ol>}
    {r.status==='variance'&&<p className='mt-3 text-[12.5px] rounded-xl bg-red-50 text-red-700 px-3 py-2'>Sent {Number(p.quantity)||0}, received {Number(p.received)||0}. Check and resolve.</p>}
    <footer className='flex items-center gap-2 mt-4 pt-4 border-t border-slate-100'>{act&&nx&&<button className='btn-primary !rounded-full !py-1.5 !px-3.5 text-[13px]' onClick={()=>startAction(act,r)}>{nx[1]}</button>}<span className='ml-auto flex items-center gap-1 no-print'><ActionMenu r={r} compact/></span></footer></article>;})}</div>}
 </div>;

 const poN=(v:any)=>Number(v)||0;
 const poLines=(r:Row):any[]=>Array.isArray(r.payload.lines)?r.payload.lines:[];
 const poPct=(r:Row)=>{const L=poLines(r);const o=L.reduce((s,l)=>s+poN(l.quantity),0);const g=L.reduce((s,l)=>s+poN(l.received),0);return o?Math.round(Math.min(g,o)/o*100):0;};
 const poLate=(r:Row)=>!!r.payload.expectedDate&&String(r.payload.expectedDate).slice(0,10)<todayS&&['approved','ordered','partially_received'].includes(r.status);
 const POS:Record<string,[string,string,string]>={draft:['Draft','#66757A','#EEF1F2'],submitted:['Waiting approval','#B7791F','#FDF3DC'],approved:['Approved','#1F6F8B','#E3F1F7'],ordered:['Ordered','#6B46C1','#EEE8FA'],partially_received:['Part received','#B7791F','#FDF3DC'],received:['Received','#2F855A','#E4F4EA'],cancelled:['Cancelled','#C53030','#FCE8E8']};
 const POSTEPS=['draft','submitted','approved','ordered','received'];
 const poWaiting=(r:Row)=>['approved','ordered','partially_received'].includes(r.status);
 const poCut=(w:string)=>{if(w==='all')return '';const d=new Date();d.setDate(d.getDate()-Number(w));return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;};
 const poNext=(r:Row):['add'|'act'|'recv',string,string?]|null=>{if(r.status==='draft')return poLines(r).length?['act','Submit','submit']:['act','Add items','add_item'];if(r.status==='submitted')return ['act','Approve','approve'];if(r.status==='approved')return ['act','Send to supplier','email_supplier'];if(['ordered','partially_received'].includes(r.status))return ['recv','Receive delivery'];return null;};
 const poSel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';
 const rcvModal=rcvFor?<ReceiveDelivery po={rcvFor} money={money} onClose={()=>setRcvFor(null)} onDone={()=>{bump();loadPo();}}/>:null;

 const isHist=sub.slug==='purchase-history';
 const poRowsAll=isPO?rowsRaw.filter(r=>r.status!=='archived'):[];
 const poSups=[...new Set(poRowsAll.map(r=>String(r.payload.supplier||'')).filter(Boolean))].sort();
 const poScope=poRowsAll.filter(r=>(!poSup||r.payload.supplier===poSup)&&(!poWhen||String(r.payload.orderDate||r.created_at).slice(0,10)>=poCut(poWhen))&&(!poLateOnly||poLate(r))&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase())));
 const poRows=poScope.filter(r=>!poStat||r.status===poStat).sort((a,b)=>String(b.payload.orderDate||b.created_at).localeCompare(String(a.payload.orderDate||a.created_at)));
 const poCnt=(s:string)=>poScope.filter(r=>r.status===s).length;
 const poOpenVal=poScope.filter(r=>!['received','cancelled'].includes(r.status)).reduce((s,r)=>s+poN(r.payload.total),0);
 const poSpend=poScope.filter(r=>r.status!=='cancelled').reduce((s,r)=>s+poN(r.payload.total),0);
 const poAny=!!(q||poStat||poSup||poWhen||poLateOnly);
 const poView=!isPO?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{(isHist?[[Boxes,'Orders',poScope.length,'that have arrived','#17343B'],[Banknote,'Total value',money(poSpend),'ordered','#B89A63'],[Building2,'Suppliers',new Set(poScope.map(r=>r.payload.supplier)).size,'delivered','#2B6CB0'],[CheckCircle2,'Fully received',poCnt('received'),`${poCnt('partially_received')} part received`,'#2F855A']]:[[Boxes,'Orders',poScope.length,'in this view','#17343B'],[ClockIcon,'Waiting for delivery',poScope.filter(poWaiting).length,`${poScope.filter(poLate).length} running late`,'#6B46C1'],[Banknote,'Open value',money(poOpenVal),'not received yet','#B89A63'],[CheckCircle2,'Received',poCnt('received'),'completed orders','#2F855A']] as any[]).map(([I,l,v,h,c]:any)=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight truncate'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3 no-print'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-xs'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search orders' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search PO number, supplier or product…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Supplier' className={poSel} value={poSup} onChange={e=>setPoSup(e.target.value)}><option value=''>All suppliers</option>{poSups.map(x=><option key={x}>{x}</option>)}</select>
    <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Period'>{([['','All time'],['30','30 days'],['90','90 days'],['365','1 year']] as const).map(([k,l])=><button key={k||'all'} onClick={()=>setPoWhen(k)} aria-pressed={poWhen===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${poWhen===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
    {!isHist&&<label className='inline-flex items-center gap-2 text-[13px] cursor-pointer'><input type='checkbox' checked={poLateOnly} onChange={e=>setPoLateOnly(e.target.checked)}/> Running late</label>}
    {poAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setPoStat('');setPoSup('');setPoWhen('');setPoLateOnly(false);}}><XIcon size={13}/> Clear filters</button>}</div>
   {!isHist&&<div className='flex flex-wrap gap-1.5'>{[['','All',poScope.length] as [string,string,number],...Object.keys(POS).map(k=>[k,POS[k][0],poCnt(k)] as [string,string,number])].filter(([k,,n])=>!k||n>0||poStat===k).map(([k,l,n])=><button key={k||'all'} onClick={()=>setPoStat(poStat===k?'':k)} aria-pressed={poStat===k} className={`px-3 py-1 rounded-full text-[12.5px] border transition ${poStat===k?'bg-teal text-white border-teal':'bg-white border-slate-200 text-muted hover:text-ink hover:border-slate-300'}`}>{l} <b className={poStat===k?'text-white':'text-ink'}>{n}</b></button>)}</div>}</div>
  {loading&&!rowsRaw.length?<div className='grid lg:grid-cols-2 gap-4'>{[0,1].map(i=><div key={i} className='h-60 rounded-3xl bg-white border border-slate-100 animate-pulse'/>)}</div>
  :poRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{poAny?'No orders match these filters.':isHist?'Nothing has arrived yet.':'No purchase orders yet. Use “Create PO”.'}</div>
  :<div className='grid lg:grid-cols-2 gap-4'>{poRows.slice(0,poShow).map(r=>{const p=r.payload;const st=POS[r.status]||[r.status,'#66757A','#EEF1F2'];const L=poLines(r);const pct=poPct(r);const late=poLate(r);const nx=poNext(r);const act=nx&&nx[0]==='act'?rowActions(r).find(a=>a.key===nx[2]):undefined;const idx=r.status==='partially_received'?3:POSTEPS.indexOf(r.status);
   return <article key={r.id} className='bg-white rounded-3xl border border-slate-100 p-5 flex flex-col hover:shadow-md transition'>
    <header className='flex items-start gap-3'><span className='w-11 h-11 rounded-2xl grid place-items-center shrink-0' style={{background:st[2],color:st[1]}}><Boxes size={19}/></span>
     <div className='min-w-0 flex-1'><button className='block text-left font-semibold truncate hover:underline max-w-full' onClick={()=>setDetail(r)}>{p.supplier}</button><p className='text-[12px] text-muted'>{p.poNumber}{p.orderDate?` · ordered ${fmtDate(String(p.orderDate)).split(',')[0]}`:''}</p></div>
     <div className='text-right shrink-0'><p className='text-lg font-semibold leading-tight tabular-nums'>{money(poN(p.total))}</p><span className='text-[11.5px] font-medium rounded-full px-2.5 py-0.5' style={{background:st[2],color:st[1]}}>{st[0]}</span></div></header>
    {r.status!=='cancelled'&&<ol className='mt-4 flex items-center'>{POSTEPS.map((s,i)=>{const done=i<=idx;return <li key={s} className='flex-1 flex flex-col items-center relative'>{i>0&&<span className={`absolute top-[9px] right-1/2 w-full h-0.5 ${i<=idx?'bg-teal':'bg-slate-200'}`}/>}<span className={`relative z-[1] w-5 h-5 rounded-full grid place-items-center text-[10px] font-semibold ${done?'bg-teal text-white':'bg-white border border-slate-300 text-muted'}`}>{done?'✓':i+1}</span><span className={`mt-1 text-[10px] text-center leading-tight ${i===idx?'font-semibold text-ink':'text-muted'}`}>{POS[s][0]}</span></li>;})}</ol>}
    <ul className='mt-4 space-y-1.5 flex-1'>{L.length===0?<li className='text-[12.5px] text-muted'>No items yet. Add what you want to order.</li>:L.slice(0,4).map((l:any,i:number)=>{const g=poN(l.received),o=poN(l.quantity);return <li key={i} className='flex items-center gap-2 text-[13px]'><span className='flex-1 truncate'>{l.product}</span><span className='text-muted tabular-nums text-[12px]'>{g>0?`${g} of ${o}`:`× ${o}`}</span>{g>=o&&o>0&&<CheckCircle2 size={13} className='text-green-600'/>}</li>;})}{L.length>4&&<li className='text-[12px] text-muted'>+{L.length-4} more</li>}</ul>
    {(['approved','ordered','partially_received','received'].includes(r.status))&&<div className='mt-3'><div className='flex justify-between text-[12px] text-muted mb-1'><span>Delivered</span><span className={late?'text-red-600 font-medium':''}>{pct}%{p.expectedDate?` · expected ${fmtDate(String(p.expectedDate)).split(',')[0]}${late?' (late)':''}`:''}</span></div><div className='h-1.5 rounded-full bg-slate-100'><div className='h-1.5 rounded-full bg-green-500 transition-all' style={{width:`${pct}%`}}/></div></div>}
    <footer className='flex items-center gap-2 mt-4 pt-4 border-t border-slate-100 flex-wrap'>
     {nx&&nx[0]==='recv'&&<button className='btn-primary !rounded-full !py-1.5 !px-3.5 text-[13px]' onClick={()=>setRcvFor(r)}><CheckCircle2 size={13}/> {nx[1]}</button>}
     {act&&nx&&<button className='btn-primary !rounded-full !py-1.5 !px-3.5 text-[13px]' onClick={()=>startAction(act,r)}>{nx[1]}</button>}
     {r.status==='approved'&&<button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>setRcvFor(r)}>Receive delivery</button>}
     {r.status==='draft'&&poLines(r).length>0&&rowActions(r).find(a=>a.key==='add_item')&&<button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(rowActions(r).find(a=>a.key==='add_item')!,r)}>Add items</button>}
     <span className='ml-auto flex items-center gap-1 no-print'><ActionMenu r={r} compact/></span></footer></article>;})}</div>}
  {poRows.length>poShow&&<div className='text-center'><button className='btn-outline !rounded-full' onClick={()=>setPoShow(n=>n+24)}>Show more ({poRows.length-poShow} left)</button></div>}
  {rcvModal}
 </div>;

 const grWaiting=poAll.filter(r=>poWaiting(r)).sort((a,b)=>String(a.payload.expectedDate||'9999').localeCompare(String(b.payload.expectedDate||'9999')));
 const grAll=isGR?rowsRaw:[];
 const grSups=[...new Set(grAll.map(r=>String(r.payload.supplier||'')).filter(Boolean))].sort();
 const grProds=[...new Set(grAll.map(r=>String(r.payload.product||'')).filter(Boolean))].sort();
 const grDay=(r:Row)=>String(r.payload.receivedAt||r.created_at||'').slice(0,10);
 const grRows=grAll.filter(r=>(!grSup||r.payload.supplier===grSup)&&(!grProd||r.payload.product===grProd)&&(!grWhen||grDay(r)>=poCut(grWhen))&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase()))).sort((a,b)=>String(b.payload.receivedAt||b.created_at).localeCompare(String(a.payload.receivedAt||a.created_at)));
 const grUnits=grRows.reduce((s,r)=>s+poN(r.payload.quantity),0);
 const grGroups:[string,Row[]][]=[];grRows.slice(0,grShow).forEach(r=>{const d=grDay(r);const g=grGroups[grGroups.length-1];if(g&&g[0]===d)g[1].push(r);else grGroups.push([d,[r]]);});
 const grTitle=(d:string)=>{if(d===todayS)return 'Today';return d?new Date(d+'T00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):'No date';};
 const grAny=!!(q||grSup||grProd||grWhen);
 const grView=!isGR?null:<div className='space-y-6'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[ClockIcon,'Waiting for delivery',grWaiting.length,`${grWaiting.filter(poLate).length} running late`,'#6B46C1'],[Boxes,'Received entries',grRows.length,'in this view','#17343B'],[CheckCircle2,'Units received',grUnits,'added to stock','#2F855A'],[Building2,'Suppliers',new Set(grRows.map(r=>r.payload.supplier)).size,'delivered to you','#2B6CB0']] as any[]).map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>

  <section>
   <div className='flex items-end justify-between mb-3'><div><h3 className='font-semibold'>Waiting for delivery</h3><p className='text-[12.5px] text-muted'>When a delivery arrives, press Receive. Partly delivered orders stay here until everything is in.</p></div></div>
   {grWaiting.length===0?<div className='bg-white rounded-3xl border border-dashed border-slate-200 py-8 text-center text-sm text-muted'>Nothing is on its way. Approved orders will show up here.</div>
   :<div className='grid md:grid-cols-2 gap-3'>{grWaiting.map(r=>{const p=r.payload;const late=poLate(r);const L=poLines(r);const pct=poPct(r);
    return <article key={r.id} className={`bg-white rounded-3xl border p-4 ${late?'border-red-200':'border-slate-100'}`}>
     <div className='flex items-start gap-3'><div className='min-w-0 flex-1'><p className='font-semibold truncate'>{p.supplier}</p><p className='text-[12px] text-muted'>{p.poNumber} · {L.length} item{L.length===1?'':'s'} · {money(poN(p.total))}</p></div>
      <span className={`text-[11.5px] font-medium rounded-full px-2.5 py-0.5 whitespace-nowrap ${late?'bg-red-50 text-red-700':'bg-slate-100 text-slate-600'}`}>{p.expectedDate?(late?`late · was ${fmtDate(String(p.expectedDate)).split(',')[0]}`:`due ${fmtDate(String(p.expectedDate)).split(',')[0]}`):'no date'}</span></div>
     <p className='text-[12.5px] text-slate-600 mt-2 truncate'>{L.map((l:any)=>`${l.quantity} × ${l.product}`).join(' · ')}</p>
     {pct>0&&<div className='h-1.5 rounded-full bg-slate-100 mt-3'><div className='h-1.5 rounded-full bg-green-500' style={{width:`${pct}%`}}/></div>}
     <button className='btn-primary !rounded-full !py-1.5 !px-3.5 text-[13px] mt-3' onClick={()=>setRcvFor(r)}><CheckCircle2 size={13}/> Receive delivery</button></article>;})}</div>}</section>

  <section className='space-y-4'>
   <h3 className='font-semibold'>Received</h3>
   <div className='bg-white rounded-2xl border border-slate-100 p-4 flex flex-wrap items-center gap-2 no-print'>
    <div className='relative flex-1 min-w-[200px] max-w-xs'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search received goods' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search product, batch or PO…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Supplier' className={poSel} value={grSup} onChange={e=>setGrSup(e.target.value)}><option value=''>All suppliers</option>{grSups.map(x=><option key={x}>{x}</option>)}</select>
    <select aria-label='Product' className={poSel} value={grProd} onChange={e=>setGrProd(e.target.value)}><option value=''>All products</option>{grProds.map(x=><option key={x}>{x}</option>)}</select>
    <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Period'>{([['','All time'],['7','7 days'],['30','30 days'],['90','90 days']] as const).map(([k,l])=><button key={k||'all'} onClick={()=>setGrWhen(k)} aria-pressed={grWhen===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${grWhen===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
    {grAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setGrSup('');setGrProd('');setGrWhen('');}}><XIcon size={13}/> Clear filters</button>}</div>
   {loading&&!rowsRaw.length?<div className='h-40 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
   :grRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-12 text-center text-sm text-muted'>{grAny?'Nothing matches these filters.':'Nothing received yet.'}</div>
   :<div className='space-y-4'>{grGroups.map(([day,list])=><section key={day} className='bg-white rounded-3xl border border-slate-100 overflow-hidden'>
    <header className='flex items-center gap-2.5 px-5 py-3 border-b border-slate-100 bg-slate-50/50'><h3 className={`font-semibold text-sm ${day===todayS?'text-teal':''}`}>{grTitle(day)}</h3><span className='text-[12px] bg-white border border-slate-200 text-slate-600 rounded-full px-2 py-0.5'>{list.length}</span></header>
    <ul className='divide-y divide-slate-100'>{list.map(r=>{const p=r.payload;return <li key={r.id} className='flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5'>
     <span className='w-10 h-10 rounded-full grid place-items-center shrink-0 bg-green-50 text-green-700'><CheckCircle2 size={16}/></span>
     <div className='min-w-0 flex-1 basis-52'><p className='font-medium text-sm truncate'>{p.product}</p><p className='text-[12.5px] text-muted truncate'>{p.supplier} · {p.poNumber}{p.receivedBy?` · by ${p.receivedBy}`:''}</p></div>
     <div className='text-[12.5px] text-muted'>Batch {p.batchNo||'—'}{p.expiryDate?` · exp ${fmtDate(String(p.expiryDate)).split(',')[0]}`:''}</div>
     <span className='text-[13px] font-semibold rounded-full px-3 py-0.5 bg-green-50 text-green-700 tabular-nums'>+{poN(p.quantity)}</span></li>;})}</ul></section>)}
    {grRows.length>grShow&&<div className='text-center'><button className='btn-outline !rounded-full' onClick={()=>setGrShow(n=>n+40)}>Show more ({grRows.length-grShow} left)</button></div>}</div>}</section>
  {rcvModal}
 </div>;

 const suAll=isSU?rowsRaw.filter(r=>r.status!=='archived'):[];
 const suPos=(n:string)=>poAll.filter(x=>String(x.payload.supplier||'').toLowerCase()===n.toLowerCase()&&x.status!=='cancelled');
 const suRows=suAll.filter(r=>(!suStat||r.status===suStat)&&(!suOpen||suPos(String(r.payload.name)).some(x=>!['received'].includes(x.status)&&!['draft'].includes(x.status)))&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase()))).sort((a,b)=>String(a.payload.name).localeCompare(String(b.payload.name)));
 const suSpend=suAll.reduce((s,r)=>s+suPos(String(r.payload.name)).reduce((a,x)=>a+poN(x.payload.total),0),0);
 const suWaiting=poAll.filter(poWaiting).length;const suNoEmail=suAll.filter(r=>!r.payload.email).length;
 const suAny=!!(q||suStat||suOpen);
 const suView=!isSU?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[Building2,'Suppliers',suAll.length,`${suAll.filter(r=>r.status==='active').length} active`,'#17343B'],[Banknote,'Total ordered',money(suSpend),'across all suppliers','#B89A63'],[ClockIcon,'Waiting for delivery',suWaiting,'open orders','#6B46C1'],[AlertTriangle,'No email on file',suNoEmail,'cannot be emailed','#B7791F']] as any[]).map(([I,l,v,h,c])=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight truncate'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 flex flex-wrap items-center gap-2 no-print'>
   <div className='relative flex-1 min-w-[200px] max-w-xs'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search suppliers' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search name, contact or phone…' value={q} onChange={e=>setQ(e.target.value)}/></div>
   <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Status'>{([['','All'],['active','Active'],['inactive','Inactive']] as const).map(([k,l])=><button key={k||'all'} onClick={()=>setSuStat(k)} aria-pressed={suStat===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${suStat===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
   <label className='inline-flex items-center gap-2 text-[13px] cursor-pointer'><input type='checkbox' checked={suOpen} onChange={e=>setSuOpen(e.target.checked)}/> Has open orders</label>
   {suAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setSuStat('');setSuOpen(false);}}><XIcon size={13}/> Clear filters</button>}</div>
  {loading&&!rowsRaw.length?<div className='grid md:grid-cols-2 gap-4'>{[0,1].map(i=><div key={i} className='h-52 rounded-3xl bg-white border border-slate-100 animate-pulse'/>)}</div>
  :suRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{suAny?'No suppliers match.':'No suppliers yet. Use “Add Supplier”.'}</div>
  :<div className='grid md:grid-cols-2 gap-4'>{suRows.map((r,i)=>{const p=r.payload;const n=String(p.name);const pos=suPos(n);const open=pos.filter(x=>!['received','draft'].includes(x.status)).length;const spend=pos.reduce((s,x)=>s+poN(x.payload.total),0);const last=pos.map(x=>String(x.payload.orderDate||x.created_at).slice(0,10)).sort().pop();const mk=rowActions(r).find(a=>a.key==='create_po');
   return <article key={r.id} className='bg-white rounded-3xl border border-slate-100 p-5 flex flex-col hover:shadow-md transition'>
    <header className='flex items-start gap-3'><span className='w-12 h-12 rounded-2xl grid place-items-center text-white font-semibold text-lg shrink-0' style={{background:['#17343B','#B89A63','#3F8F6B','#D08A3C','#6B8E9B'][i%5]}}>{n[0]}</span>
     <div className='min-w-0 flex-1'><button className='block text-left font-semibold truncate hover:underline max-w-full' onClick={()=>setDetail(r)}>{n}</button><p className='text-[12.5px] text-muted truncate'>{p.contactPerson||'No contact person'}{p.paymentTerms?` · ${p.paymentTerms}`:''}</p></div>
     {r.status!=='active'&&<span className='text-[11.5px] rounded-full px-2.5 py-0.5 bg-slate-100 text-slate-600 capitalize'>{r.status}</span>}</header>
    <div className='mt-3 text-[12.5px] text-slate-700 space-y-0.5'>{p.phone&&<p className='truncate'>{p.phone}</p>}{p.email?<p className='truncate'>{p.email}</p>:<p className='text-amber-700'>No email, so low-stock requests cannot be sent</p>}</div>
    <div className='mt-4 grid grid-cols-3 gap-2 text-center'>{[['Orders',pos.length],['Waiting',open],['Total',money(spend)]].map(([l,v])=><div key={String(l)} className='rounded-xl bg-slate-50 py-2'><p className='text-sm font-semibold leading-tight truncate px-1'>{v}</p><p className='text-[11px] text-muted'>{l}</p></div>)}</div>
    {last&&<p className='text-[12px] text-muted mt-2'>Last order {fmtDate(last).split(',')[0]}</p>}
    <footer className='flex items-center gap-2 mt-4 pt-4 border-t border-slate-100'>{mk&&<button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(mk,r)}><Plus size={13}/> New order</button>}<button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>router.push(`/module/suppliers/purchase-orders?supplier=${encodeURIComponent(n)}`)}>Orders</button><span className='ml-auto flex items-center gap-1 no-print'>{editable(r)&&<button title='Edit' aria-label='Edit' className='icon-btn' onClick={()=>openForm('edit',r)}><Pencil size={15}/></button>}<ActionMenu r={r} compact/></span></footer></article>;})}</div>}
 </div>;

 const fnN=(v:any)=>Number(v)||0;
 const fnCut=(w:string)=>{if(!w)return '';const d=new Date();if(w==='today')return todayS;if(w==='month')return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-01`;d.setDate(d.getDate()-Number(w));return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;};
 const fnSel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';
 const fnWhenBtns=(val:string,set:(v:string)=>void,items:[string,string][])=><div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Period'>{items.map(([k,l])=><button key={k||'all'} onClick={()=>set(k)} aria-pressed={val===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${val===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>;
 const fnCard=([I,l,v,h,c]:any)=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight truncate'>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>;
 const fnGroup=(rows:Row[],day:(r:Row)=>string)=>{const g:[string,Row[]][]=[];rows.forEach(r=>{const d=day(r);const l=g[g.length-1];if(l&&l[0]===d)l[1].push(r);else g.push([d,[r]]);});return g;};
 const fnTitle=(d:string)=>{if(d===todayS)return 'Today';const y=new Date(nowD);y.setDate(nowD.getDate()-1);if(d===`${y.getFullYear()}-${pad2(y.getMonth()+1)}-${pad2(y.getDate())}`)return 'Yesterday';return d?new Date(d+'T00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):'No date';};

 const ivAll=isIV?rowsRaw.filter(r=>r.status!=='archived'):[];
 const ivBal=(r:Row)=>fnN(r.payload.balance);
 const ivOverdue=(r:Row)=>r.status==='overdue'||(['finalized','partially_paid'].includes(r.status)&&ivBal(r)>0&&!!r.payload.dueDate&&String(r.payload.dueDate).slice(0,10)<todayS);
 const IVS:Record<string,[string,string,string]>={draft:['Draft','#66757A','#EEF1F2'],finalized:['Unpaid','#B7791F','#FDF3DC'],partially_paid:['Part paid','#1F6F8B','#E3F1F7'],paid:['Paid','#2F855A','#E4F4EA'],overdue:['Overdue','#C53030','#FCE8E8'],refunded:['Refunded','#6B46C1','#EEE8FA'],cancelled:['Cancelled','#66757A','#EEF1F2']};
 const ivScope=ivAll.filter(r=>(!ivWhen||String(r.payload.issueDate||r.created_at).slice(0,10)>=fnCut(ivWhen))&&(!ivDue||ivOverdue(r))&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase())));
 const ivEff=(r:Row)=>ivOverdue(r)&&r.status!=='overdue'?'overdue':r.status;
 const ivRows=ivScope.filter(r=>!ivStat||ivEff(r)===ivStat).sort((a,b)=>String(b.payload.issueDate||b.created_at).localeCompare(String(a.payload.issueDate||a.created_at)));
 const ivCnt=(s:string)=>ivScope.filter(r=>ivEff(r)===s).length;
 const ivLive=ivScope.filter(r=>!['draft','cancelled'].includes(r.status));
 const ivBilled=ivLive.reduce((s,r)=>s+fnN(r.payload.total),0);const ivPaid=ivLive.reduce((s,r)=>s+fnN(r.payload.paid),0);const ivOwed=ivLive.reduce((s,r)=>s+ivBal(r),0);
 const ivOverdueAmt=ivScope.filter(ivOverdue).reduce((s,r)=>s+ivBal(r),0);
 const ivAny=!!(q||ivStat||ivWhen||ivDue);
 const ivView=!isIV?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[Receipt2,'Billed',money(ivBilled),`${ivLive.length} invoices`,'#17343B'],[CheckCircle2,'Collected',money(ivPaid),ivBilled?`${Math.round(ivPaid/ivBilled*100)}% of billed`:'—','#2F855A'],[ClockIcon,'Outstanding',money(ivOwed),`${ivScope.filter(r=>ivBal(r)>0&&!['draft','cancelled'].includes(r.status)).length} unpaid invoices`,'#B7791F'],[AlertTriangle,'Overdue',money(ivOverdueAmt),`${ivScope.filter(ivOverdue).length} past due date`,'#C53030']] as any[]).map(fnCard)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3 no-print'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-sm'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search invoices' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search invoice number or customer…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    {fnWhenBtns(ivWhen,setIvWhen,[['','All time'],['today','Today'],['30','30 days'],['month','This month'],['90','90 days']])}
    <label className='inline-flex items-center gap-2 text-[13px] cursor-pointer'><input type='checkbox' checked={ivDue} onChange={e=>setIvDue(e.target.checked)}/> Overdue only</label>
    {ivAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setIvStat('');setIvWhen('');setIvDue(false);}}><XIcon size={13}/> Clear filters</button>}</div>
   <div className='flex flex-wrap gap-1.5'>{[['','All',ivScope.length] as [string,string,number],...Object.keys(IVS).map(k=>[k,IVS[k][0],ivCnt(k)] as [string,string,number])].filter(([k,,n])=>!k||n>0||ivStat===k).map(([k,l,n])=><button key={k||'all'} onClick={()=>setIvStat(ivStat===k?'':k)} aria-pressed={ivStat===k} className={`px-3 py-1 rounded-full text-[12.5px] border transition ${ivStat===k?'bg-teal text-white border-teal':'bg-white border-slate-200 text-muted hover:text-ink hover:border-slate-300'}`}>{l} <b className={ivStat===k?'text-white':'text-ink'}>{n}</b></button>)}</div></div>
  {loading&&!rowsRaw.length?<div className='h-48 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
  :ivRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{ivAny?'No invoices match these filters.':'No invoices yet. Use “Create Invoice”.'}</div>
  :<section className='bg-white rounded-3xl border border-slate-100 overflow-hidden'><ul className='divide-y divide-slate-100'>{ivRows.slice(0,ivShow).map(r=>{const p=r.payload;const eff=ivEff(r);const st=IVS[eff]||[eff,'#66757A','#EEF1F2'];const total=fnN(p.total),paid=fnN(p.paid);const pct=total?Math.min(100,paid/total*100):0;
   const fin=rowActions(r).find(a=>a.key==='finalize'),coll=rowActions(r).find(a=>a.key==='collect_payment'),add=rowActions(r).find(a=>a.key==='add_item'),snd=rowActions(r).find(a=>a.key==='send');
   return <li key={r.id} className='flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 hover:bg-slate-50/70'>
    <span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:st[2],color:st[1]}}><Receipt2 size={17}/></span>
    <div className='min-w-0 flex-1 basis-48'><button className='block text-left font-medium text-sm truncate hover:underline max-w-full' onClick={()=>setDetail(r)}>{p.customer||'Customer'}</button><p className='text-[12.5px] text-muted truncate'>{p.invoiceNo}{p.issueDate?` · ${fmtDate(String(p.issueDate)).split(',')[0]}`:''}{p.dueDate&&ivBal(r)>0&&!['draft','cancelled'].includes(r.status)?` · due ${fmtDate(String(p.dueDate)).split(',')[0]}`:''}</p></div>
    <div className='w-44'><div className='flex justify-between text-[12px] mb-1'><span className='text-muted'>Paid {money(paid)}</span><b className='tabular-nums'>{money(total)}</b></div><div className='h-1.5 rounded-full bg-slate-100'><div className='h-1.5 rounded-full' style={{width:`${pct}%`,background:eff==='overdue'?'#C53030':'#3F8F6B'}}/></div>{ivBal(r)>0&&!['draft','cancelled'].includes(r.status)&&<p className='text-[11.5px] mt-1' style={{color:eff==='overdue'?'#C53030':'#B7791F'}}>{money(ivBal(r))} to collect</p>}</div>
    <span className='text-[12px] font-medium rounded-full px-2.5 py-0.5 whitespace-nowrap' style={{background:st[2],color:st[1]}}>{st[0]}</span>
    <span className='flex items-center gap-1.5 no-print'>{coll&&<button className='btn-primary !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(coll,r)}>Collect</button>}{fin&&<button className='btn-primary !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(fin,r)}>Finalize</button>}{add&&<button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(add,r)}>Add item</button>}{snd&&!coll&&<button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px]' onClick={()=>startAction(snd,r)}>Send</button>}<button title='Open invoice' aria-label='Open invoice' className='icon-btn' onClick={()=>setDetail(r)}><Eye size={15}/></button><ActionMenu r={r} compact/></span></li>;})}</ul>
   {ivRows.length>ivShow&&<div className='text-center py-4 border-t border-slate-100'><button className='btn-outline !rounded-full' onClick={()=>setIvShow(n=>n+40)}>Show more ({ivRows.length-ivShow} left)</button></div>}</section>}
 </div>;

 const pyAll=isPY?rowsRaw.filter(r=>r.status!=='archived'):[];
 const PYM:Record<string,[string,string,string]>={cash:['Cash','#2F855A','#E4F4EA'],bkash:['bKash','#C0397F','#FBE8F2'],nagad:['Nagad','#D9731F','#FDEBDD'],card:['Card','#2B6CB0','#E3EEFB'],bank_transfer:['Bank','#4A5A63','#EAEEF0'],online_gateway:['Online','#6B46C1','#EEE8FA']};
 const PYS:Record<string,[string,string,string]>={verified:['Verified','#2F855A','#E4F4EA'],pending:['Needs check','#B7791F','#FDF3DC'],failed:['Failed','#C53030','#FCE8E8'],refunded:['Refunded','#6B46C1','#EEE8FA']};
 const pyDay=(r:Row)=>String(r.payload.paidAt||r.created_at||'').slice(0,10);
 const pyScope=pyAll.filter(r=>(!pyWhen||pyDay(r)>=fnCut(pyWhen))&&(!pyMethod||r.payload.method===pyMethod)&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase())));
 const pyRows=pyScope.filter(r=>!pyStat||r.status===pyStat).sort((a,b)=>String(b.payload.paidAt||b.created_at).localeCompare(String(a.payload.paidAt||a.created_at)));
 const pySum=(f:(r:Row)=>boolean)=>pyScope.filter(f).reduce((s,r)=>s+fnN(r.payload.amount),0);
 const pyCnt=(s:string)=>pyScope.filter(r=>r.status===s).length;
 const pyByMethod=Object.entries(pyScope.filter(r=>r.status==='verified').reduce((m:Record<string,number>,r)=>{const k=String(r.payload.method||'other');m[k]=(m[k]||0)+fnN(r.payload.amount);return m;},{})).sort((a,b)=>b[1]-a[1]);
 const pyTotal=pyByMethod.reduce((s,[,v])=>s+v,0);
 const pyAny=!!(q||pyStat||pyWhen||pyMethod);
 const pyView=!isPY?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[Banknote,'Collected',money(pySum(r=>r.status==='verified')),`${pyCnt('verified')} payments`,'#2F855A'],[CalendarCheck,'Today',money(pyAll.filter(r=>r.status==='verified'&&pyDay(r)===todayS).reduce((s,r)=>s+fnN(r.payload.amount),0)),'collected today','#17343B'],[ClockIcon,'Needs checking',money(pySum(r=>r.status==='pending')),`${pyCnt('pending')} to verify`,'#B7791F'],[AlertTriangle,'Failed or refunded',pyCnt('failed')+pyCnt('refunded'),money(pySum(r=>['failed','refunded'].includes(r.status))),'#C53030']] as any[]).map(fnCard)}</div>
  {pyByMethod.length>0&&<section className='bg-white rounded-3xl border border-slate-100 p-5'><div className='flex items-center justify-between mb-3'><h3 className='font-semibold'>How people paid</h3><span className='text-[12px] text-muted'>verified payments</span></div>
   <div className='flex h-3 rounded-full overflow-hidden bg-slate-100'>{pyByMethod.map(([k,v])=><button key={k} title={`${(PYM[k]||[k])[0]}: ${money(v)}`} onClick={()=>setPyMethod(pyMethod===k?'':k)} className='h-full hover:brightness-110 transition-all' style={{width:`${pyTotal?v/pyTotal*100:0}%`,background:(PYM[k]||['','#66757A'])[1]}}/>)}</div>
   <ul className='mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2'>{pyByMethod.map(([k,v])=><li key={k}><button onClick={()=>setPyMethod(pyMethod===k?'':k)} className={`w-full flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm text-left hover:bg-slate-50 ${pyMethod===k?'bg-slate-50 ring-1 ring-slate-200':''}`}><i className='w-2.5 h-2.5 rounded-full shrink-0' style={{background:(PYM[k]||['','#66757A'])[1]}}/><span className='flex-1'>{(PYM[k]||[k])[0]}</span><b className='tabular-nums'>{money(v)}</b><span className='w-9 text-right text-[12px] text-muted'>{pyTotal?Math.round(v/pyTotal*100):0}%</span></button></li>)}</ul></section>}
  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3 no-print'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-sm'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search payments' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search receipt, invoice, customer…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Method' className={fnSel} value={pyMethod} onChange={e=>setPyMethod(e.target.value)}><option value=''>Any method</option>{Object.keys(PYM).map(k=><option key={k} value={k}>{PYM[k][0]}</option>)}</select>
    {fnWhenBtns(pyWhen,setPyWhen,[['','All time'],['today','Today'],['7','7 days'],['30','30 days'],['month','This month']])}
    {pyAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setPyStat('');setPyWhen('');setPyMethod('');}}><XIcon size={13}/> Clear filters</button>}</div>
   <div className='flex flex-wrap gap-1.5'>{[['','All',pyScope.length] as [string,string,number],...Object.keys(PYS).map(k=>[k,PYS[k][0],pyCnt(k)] as [string,string,number])].map(([k,l,n])=><button key={k||'all'} onClick={()=>setPyStat(pyStat===k?'':k)} aria-pressed={pyStat===k} className={`px-3 py-1 rounded-full text-[12.5px] border transition ${pyStat===k?'bg-teal text-white border-teal':'bg-white border-slate-200 text-muted hover:text-ink hover:border-slate-300'}`}>{l} <b className={pyStat===k?'text-white':'text-ink'}>{n}</b></button>)}</div></div>
  {loading&&!rowsRaw.length?<div className='h-48 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
  :pyRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{pyAny?'No payments match these filters.':'No payments yet. Collect one from an invoice.'}</div>
  :<div className='space-y-4'>{fnGroup(pyRows.slice(0,pyShow),pyDay).map(([day,list])=><section key={day} className='bg-white rounded-3xl border border-slate-100 overflow-hidden'>
   <header className='flex items-center gap-2.5 px-5 py-3 border-b border-slate-100 bg-slate-50/50'><h3 className={`font-semibold text-sm ${day===todayS?'text-teal':''}`}>{fnTitle(day)}</h3><span className='text-[12px] bg-white border border-slate-200 text-slate-600 rounded-full px-2 py-0.5'>{list.length}</span><span className='ml-auto text-[12.5px] text-muted tabular-nums'>{money(list.filter(r=>r.status==='verified').reduce((s,r)=>s+fnN(r.payload.amount),0))}</span></header>
   <ul className='divide-y divide-slate-100'>{list.map(r=>{const p=r.payload;const m=PYM[String(p.method)]||[String(p.method||'—'),'#66757A','#EEF1F2'];const st=PYS[r.status]||[r.status,'#66757A','#EEF1F2'];const ver=rowActions(r).find(a=>a.key==='verify'),fail=rowActions(r).find(a=>a.key==='mark_failed');
    return <li key={r.id} className='flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3.5'>
     <span className='w-10 h-10 rounded-full grid place-items-center shrink-0 text-[11px] font-semibold' style={{background:m[2],color:m[1]}}>{m[0].slice(0,4)}</span>
     <div className='min-w-0 flex-1 basis-48'><p className='font-medium text-sm truncate'>{p.customer||'Customer'}</p><p className='text-[12.5px] text-muted truncate'>{p.receiptNo}{p.invoiceNo?` · invoice ${p.invoiceNo}`:''}{p.reference?` · ref ${p.reference}`:''}</p></div>
     <span className='text-[12px] font-medium rounded-full px-2.5 py-0.5' style={{background:st[2],color:st[1]}}>{st[0]}</span>
     <p className='w-28 text-right text-[15px] font-semibold tabular-nums'>{money(fnN(p.amount))}</p>
     <span className='flex items-center gap-1.5 no-print'>{ver&&<button className='btn-primary !rounded-full !py-1 !px-3 text-[12.5px]' onClick={()=>startAction(ver,r)}>Verify</button>}{fail&&<button className='btn-outline !rounded-full !py-1 !px-3 text-[12.5px] !text-red-600' onClick={()=>startAction(fail,r)}>Failed</button>}<ActionMenu r={r} compact/></span></li>;})}</ul></section>)}
   {pyRows.length>pyShow&&<div className='text-center'><button className='btn-outline !rounded-full' onClick={()=>setPyShow(n=>n+40)}>Show more ({pyRows.length-pyShow} left)</button></div>}</div>}
 </div>;

 const rfAll=isRF?rowsRaw.filter(r=>r.status!=='archived'):[];
 const RFS:Record<string,[string,string,string]>={requested:['Waiting','#B7791F','#FDF3DC'],approved:['Approved','#1F6F8B','#E3F1F7'],processed:['Paid out','#2F855A','#E4F4EA'],rejected:['Rejected','#C53030','#FCE8E8']};
 const RFSTEPS=['requested','approved','processed'];
 const rfScope=rfAll.filter(r=>(!rfWhen||String(r.created_at).slice(0,10)>=fnCut(rfWhen))&&(!q||JSON.stringify(r.payload).toLowerCase().includes(q.toLowerCase())));
 const rfRows=rfScope.filter(r=>!rfStat||r.status===rfStat).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
 const rfCnt=(s:string)=>rfScope.filter(r=>r.status===s).length;const rfSum=(s:string)=>rfScope.filter(r=>r.status===s).reduce((a,r)=>a+fnN(r.payload.amount),0);
 const RFNEXT:Record<string,[string,string]>={requested:['approve','Approve'],approved:['process','Pay out']};
 const rfAny=!!(q||rfStat||rfWhen);
 const rfView=!isRF?null:<div className='space-y-5'>
  <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{([[Receipt2,'Requests',rfScope.length,'in this view','#17343B'],[ClockIcon,'Waiting for approval',rfCnt('requested'),money(rfSum('requested')),'#B7791F'],[Banknote,'To pay out',rfCnt('approved'),money(rfSum('approved')),'#1F6F8B'],[CheckCircle2,'Paid out',rfCnt('processed'),money(rfSum('processed')),'#2F855A']] as any[]).map(fnCard)}</div>
  <div className='bg-white rounded-2xl border border-slate-100 p-4 space-y-3 no-print'>
   <div className='flex flex-wrap items-center gap-2'>
    <div className='relative flex-1 min-w-[200px] max-w-sm'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search refunds' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search refund, invoice or customer…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    {fnWhenBtns(rfWhen,setRfWhen,[['','All time'],['30','30 days'],['90','90 days'],['365','1 year']])}
    {rfAny&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setRfStat('');setRfWhen('');}}><XIcon size={13}/> Clear filters</button>}</div>
   <div className='flex flex-wrap gap-1.5'>{[['','All',rfScope.length] as [string,string,number],...Object.keys(RFS).map(k=>[k,RFS[k][0],rfCnt(k)] as [string,string,number])].map(([k,l,n])=><button key={k||'all'} onClick={()=>setRfStat(rfStat===k?'':k)} aria-pressed={rfStat===k} className={`px-3 py-1 rounded-full text-[12.5px] border transition ${rfStat===k?'bg-teal text-white border-teal':'bg-white border-slate-200 text-muted hover:text-ink hover:border-slate-300'}`}>{l} <b className={rfStat===k?'text-white':'text-ink'}>{n}</b></button>)}</div></div>
  {loading&&!rowsRaw.length?<div className='h-48 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
  :rfRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>{rfAny?'No refunds match these filters.':'No refund requests. Request one from a paid invoice.'}</div>
  :<div className='grid lg:grid-cols-2 gap-4'>{rfRows.slice(0,rfShow).map(r=>{const p=r.payload;const st=RFS[r.status]||[r.status,'#66757A','#EEF1F2'];const idx=RFSTEPS.indexOf(r.status);const nx=RFNEXT[r.status];const act=nx?rowActions(r).find(a=>a.key===nx[0]):undefined;const rej=r.status==='requested'?rowActions(r).find(a=>a.key==='reject'):undefined;
   return <article key={r.id} className='bg-white rounded-3xl border border-slate-100 p-5 flex flex-col hover:shadow-md transition'>
    <header className='flex items-start gap-3'><span className='w-11 h-11 rounded-2xl grid place-items-center shrink-0' style={{background:st[2],color:st[1]}}><Receipt2 size={19}/></span>
     <div className='min-w-0 flex-1'><button className='block text-left font-semibold truncate hover:underline max-w-full' onClick={()=>setDetail(r)}>{p.customer||'Customer'}</button><p className='text-[12px] text-muted'>{p.refundNo} · invoice {p.invoiceNo}</p></div>
     <div className='text-right shrink-0'><p className='text-lg font-semibold leading-tight tabular-nums'>{money(fnN(p.amount))}</p><span className='text-[11.5px] font-medium rounded-full px-2.5 py-0.5' style={{background:st[2],color:st[1]}}>{st[0]}</span></div></header>
    {p.reason&&<p className='mt-3 text-[13px] text-slate-700 rounded-xl bg-slate-50 px-3 py-2 line-clamp-2'><span className='text-muted'>Reason: </span>{String(p.reason)}</p>}
    {r.status!=='rejected'&&<ol className='mt-4 flex items-center'>{RFSTEPS.map((s,i)=>{const done=i<=idx;return <li key={s} className='flex-1 flex flex-col items-center relative'>{i>0&&<span className={`absolute top-[9px] right-1/2 w-full h-0.5 ${i<=idx?'bg-teal':'bg-slate-200'}`}/>}<span className={`relative z-[1] w-5 h-5 rounded-full grid place-items-center text-[10px] font-semibold ${done?'bg-teal text-white':'bg-white border border-slate-300 text-muted'}`}>{done?'✓':i+1}</span><span className={`mt-1 text-[10.5px] ${i===idx?'font-semibold text-ink':'text-muted'}`}>{RFS[s][0]}</span></li>;})}</ol>}
    <footer className='flex items-center gap-2 mt-4 pt-4 border-t border-slate-100'>{act&&nx&&<button className='btn-primary !rounded-full !py-1.5 !px-3.5 text-[13px]' onClick={()=>startAction(act,r)}>{nx[1]}</button>}{rej&&<button className='btn-outline !rounded-full !py-1.5 !px-3 text-[13px] !text-red-600' onClick={()=>startAction(rej,r)}>Reject</button>}<span className='ml-auto flex items-center gap-1 no-print'><ActionMenu r={r} compact/></span></footer></article>;})}</div>}
 </div>;
 const usAll=isUS?rowsRaw.filter(r=>r.status!=='archived'):[];
 const USR:Record<string,[string,string]>={super_admin:['Owner','#7B341E'],clinic_admin:['Admin','#17343B'],branch_manager:['Manager','#1F6F8B'],receptionist:['Reception','#B7791F'],call_center_agent:['Call center','#6B46C1'],doctor:['Doctor','#2F855A'],nurse:['Nurse','#2C7A7B'],therapist:['Therapist','#2C7A7B'],accountant:['Accounts','#975A16'],inventory_manager:['Stock','#744210'],marketing_manager:['Marketing lead','#B83280'],marketing_executive:['Marketing exec','#B83280'],management_viewer:['Viewer','#66757A']};
 const usRoleName=(k:string)=>USR[k]?.[0]||titleCase(String(k||'').replace(/_/g,' '));
 const USS:Record<string,[string,string,string]>={active:['Active','#2F855A','#E4F4EA'],invited:['Invited','#B7791F','#FDF3DC'],disabled:['Disabled','#C53030','#FCE8E8']};
 const usAgo=(v:any)=>{if(!v)return 'Never logged in';const d=Math.floor((Date.now()-new Date(v).getTime())/864e5);return d<=0?'Today':d===1?'Yesterday':d<30?`${d} days ago`:fmtDate(v);};
 const usScope=usAll.filter(r=>(!usRole||r.payload.role===usRole)&&(!usSeen||(usSeen==='never'?!r.payload.lastLogin:!!r.payload.lastLogin&&String(r.payload.lastLogin).slice(0,10)>=fnCut(usSeen)))&&(!q||JSON.stringify([r.payload.name,r.payload.email,r.payload.phone]).toLowerCase().includes(q.toLowerCase())));
 const usRows=usScope.filter(r=>!usStat||r.status===usStat).sort((a,b)=>String(a.payload.name||'').localeCompare(String(b.payload.name||'')));
 const usCnt=(s:string)=>usScope.filter(r=>r.status===s).length;
 const usRoles=[...new Set(usAll.map(r=>String(r.payload.role||'')).filter(Boolean))].sort();
 const usAny=!!(q||usRole||usStat||usSeen);
 const usView=!isUS?null:<UserList rows={usAll} loading={loading} pageActions={pageActions} bulkActions={res!.actions.filter(a=>['disable','enable'].includes(a.key)&&meta.allowed(res!.key,a))} onPage={a=>startAction(a as any,null)} onBulk={(a,ids)=>startAction(a as any,null,ids)} onOpen={r=>router.push(`/users/view?id=${r.id}`)} menu={r=><ActionMenu r={r} compact/>}/>;
 const main=isDB?<DayBookView refreshKey={tick}/>:isUS?usView:isIV?ivView:isPY?pyView:isRF?rfView:isSU?suView:isPO?poView:isGR?grView:isBT?btView:isMV?mvView:isTR?trView:isPK?pkView:isLG?lgView:isMB?mbView:isSV?svView:isSC?scView:isPH?phView:isSP?spView:isDC?dcView:isCR?crView:isPT?ptView:isQU?quView:isDS?dsView:isAP?apView:isHUB?hubView:isPR?prView:isCL?clView:isFU?fuView:isCust&&isWS?<>{custHeader}{loading&&!rowsRaw.length?<div className='panel text-muted'>Loading customers…</div>:tableView}</>:isWS?<>{wsHeader}{loading&&!rowsRaw.length?<div className='panel text-muted'>Loading leads…</div>:mode==='board'?<KanbanView res={res} rows={rows} onOpen={setDetail} onMove={moveCard} renderMenu={r=><ActionMenu r={r} compact/>}/>:tableView}</>:extra||(res.key==='customerpackages'&&view==='table'&&layout==='cards'?pkgView:view==='kanban'?<><div className='mb-3 flex gap-2 no-print'><div className='relative max-w-sm flex-1'><Search size={16} className='absolute left-3 top-3 text-muted'/><input className='field pl-9' placeholder='Search pipeline…' value={q} onChange={e=>setQ(e.target.value)}/></div></div><KanbanView res={res} rows={rows} onOpen={setDetail} onMove={moveCard} renderMenu={r=><ActionMenu r={r} compact/>}/></>
  :view==='calendar'?<><CalendarView summary={res.key==='appointments'?<div className='mb-3'><TodayReport doctor={calDoctor} refreshKey={tick}/></div>:undefined} extra={res.key==='appointments'?<>{pageActions.filter(a=>a.client==='export').map(a=><button key={a.key} type='button' title={a.label} aria-label={a.label} onClick={()=>startAction(a,null)} className='grid h-9 w-9 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50'><Download size={15}/></button>)}<button type='button' title='Refresh' aria-label='Refresh' onClick={bump} className='grid h-9 w-9 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50'><RefreshCw size={15}/></button>{pageActions.filter(a=>a.client==='create'&&!res.noCreate).map(a=><button key={a.key} type='button' onClick={()=>startAction(a,null)} className='inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-[13.5px] font-semibold text-[#1E6FB8] hover:bg-[#F3F9FD]'><span className='grid h-5 w-5 place-items-center rounded-full bg-[#1E6FB8] text-white'><Plus size={13}/></span> Create</button>)}</>:undefined} res={res} rows={rows} dateField={sub.dateField||res.dateField||''} onRange={(f,t)=>setRange(r=>r[0]===f&&r[1]===t?r:[f,t])} onOpen={res.key==='appointments'?setApPop:setDetail} filters={calendarFilters} columns={calDoctor?[calDoctor]:doctors} onSlot={(dt,doc)=>{if(canDo('create')&&!res.noCreate)openForm('create',undefined,{[sub.dateField||res.dateField||'']:dt,...((doc||calDoctor)?{doctor:doc||calDoctor}:{})})}}/></>
  :view==='gallery'?<GalleryView res={res} rows={rows} onOpen={setDetail}/>:tableView);

 return <div>{!embed&&<>{!(res.key==='appointments'&&view==='calendar')&&!isUS&&!isPT&&view!=='inbox'&&bar}{res.key==='customerpackages'&&view==='table'&&layout==='table'&&<div className='mb-3 no-print'>{layoutToggle}</div>}{main}</>}

 {form&&<Modal title={`${form.mode==='create'?'Create':'Edit'} ${res.singular.toLowerCase()}`} eyebrow={res.label} onClose={closeForm}>
  <form onSubmit={saveForm} className='p-6'><FormFields lookups={apLookups} locked={apLocked} hints={apHints} fixed={apFixed} resourceKey={res.key} lookupRes={apLookupRes} onLookupChanged={refreshLookups} schedule={res.key==='appointments'&&String(form.values.doctor||'').trim()?{doctor:String(form.values.doctor),duration:Number(form.values.duration)||30,exclude:form.row?.id}:undefined} fields={formList(res.fields)} values={form.values} onChange={(k,v)=>setForm(f=>{if(!f)return f;const values={...f.values,[k]:v};
   // new doctor: drop a service that this doctor does not offer
   if(apForm&&k==='doctor'&&values.service&&!servicesFor(String(v||'').trim()).some(s=>s.toLowerCase()===String(values.service).toLowerCase()))values.service='';
   return {...f,values,dirty:true};})}/>
   {res.lockedStatuses?.includes(form.row?.status||'')&&<p className='text-xs text-amber-700 mt-3'>This record is locked ({pretty(form.row!.status)}). Use the adjustment/amendment actions for changes.</p>}
   {formErr&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-2 mt-4'>{formErr}</p>}
   {apNew?<div className='grid grid-cols-2 md:grid-cols-4 mt-7 rounded-lg overflow-hidden shadow-sm divide-x divide-white/30 text-white text-[14px] font-medium'>
     <button type='button' disabled={busy} className='py-2.5 px-3 bg-[#1976D2] hover:bg-[#1565C0] disabled:opacity-60' onClick={()=>{if(form?.dirty&&!confirm('Discard unsaved changes?'))return;const wasNew=form?.mode==='create';setForm(null);if(wasNew&&sp.get('from')!=='report')setPickPatient({});else fromReport();}}>Back</button>
     <button type='submit' disabled={busy} className='py-2.5 px-3 bg-[#1976D2] hover:bg-[#1565C0] disabled:opacity-60' onClick={e=>saveForm(e,'confirm')}>{busy?'Saving…':'Confirm'}</button>
     <button type='button' disabled={busy} className='py-2.5 px-3 bg-[#1976D2] hover:bg-[#1565C0] disabled:opacity-60' onClick={e=>saveForm(e,'print')}>Confirm &amp; Print Slip</button>
     <button type='button' disabled={busy} className='py-2.5 px-3 bg-[#1565C0] hover:bg-[#0D47A1] disabled:opacity-60' onClick={e=>saveForm(e,'sms')}>Confirm &amp; Send SMS</button></div>
   :<div className='flex justify-end gap-2 mt-7'><button type='button' className='btn-outline' onClick={closeForm}>Cancel</button><button className='btn-primary' disabled={busy}><CheckCircle2 size={15}/> {busy?'Saving…':'Save'}</button></div>}</form></Modal>}

 {act&&<Modal wide={act.action.key==='collect_payment'&&!!act.row} title={act.action.label} eyebrow={act.ids?`${act.ids.length} records`:act.row?titleOf(act.row):res.label} onClose={()=>setAct(null)}>
  {shared?<InvoiceShared s={shared} onDone={()=>setAct(null)}/>:<div className='p-6'>{act.action.confirm&&<p className='text-sm bg-amber-50 text-amber-800 rounded-xl p-3 mb-4'>{act.action.confirm}</p>}
   {act.action.key==='collect_payment'&&act.row&&res.key==='invoices'?<PayLayout row={act.row} method={act.values.method} setMethod={m=>setAct(a=>a&&({...a,values:{...a.values,method:m}}))}><FormFields lookups={lookups} resourceKey={res.key} lookupRes={lookupRes} onLookupChanged={refreshLookups} fields={(act.action.inputs||[]).filter(f=>f.key!=='method')} values={act.values} onChange={(k,v)=>setAct(a=>a&&({...a,values:{...a.values,[k]:v}}))}/></PayLayout>:act.action.inputs&&act.action.inputs.length>0&&<FormFields lookups={lookups} resourceKey={res.key} lookupRes={lookupRes} onLookupChanged={refreshLookups} schedule={res.key==='appointments'&&act.row&&String(act.row.payload.doctor||'').trim()?{doctor:String(act.row.payload.doctor),duration:Number(act.row.payload.duration)||30,exclude:act.row.id}:undefined} fields={act.action.inputs} values={act.values} onChange={(k,v)=>setAct(a=>a&&({...a,values:{...a.values,[k]:v}}))}/>}
   {pdfFor&&<SendPreview id={pdfFor} plan={sendPlanNow} err={plan?.key===planKey?plan.err:undefined} channel={act.values.channel}/>}
   {formErr&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-2 mt-4'>{formErr}</p>}
   <div className='flex justify-end gap-2 mt-6'><button className='btn-outline' onClick={()=>setAct(null)}>Cancel</button><button className={act.action.tone==='danger'?'btn-primary !bg-red-700':'btn-primary'}
    disabled={busy||(!!pdfFor&&!sendPlanNow)} onClick={submitAction}>{busy?(pdfFor?(sendPlanNow?.auto?'Sending…':'Opening…'):'Working…'):act.action.label}</button></div></div>}</Modal>}

 {result&&<Modal title={result.title} onClose={()=>setResult(null)}><div className='p-6'><dl className='grid gap-3'>{result.rows.map((r:any)=><div key={r.label} className='grid md:grid-cols-[200px_1fr] gap-2 border-b border-slate-100 pb-2'><dt className='text-xs text-muted'>{r.label}</dt><dd className='text-sm font-medium break-words select-all whitespace-pre-wrap'>{r.value}</dd></div>)}</dl><div className='flex justify-end mt-5'><button className='btn-primary' onClick={()=>setResult(null)}>Done</button></div></div></Modal>}

 {rxView&&<RxModal kind={rxView.kind} id={rxView.id} onClose={()=>setRxView(null)}/>}
 {apPop&&res&&<AppointmentPopover row={apPop} res={res} busy={apBusy} allowed={a=>meta.allowed(res.key,a)} onClose={()=>setApPop(null)} onChanged={bump}
   onAction={a=>{const r0=apPop;setApPop(null);startAction(a,r0);}} onEdit={()=>{const r0=apPop;setApPop(null);openForm('edit',r0);}}
   onCard={o=>{setPtCard({name:String(apPop.payload.customer||apPop.payload.patient||''),id:o?.id,tab:o?.tab,form:o?.form});setApPop(null);}}
   onRx={user?.role==='doctor'?()=>{const r0=apPop;setApPop(null);router.push(`/module/prescription/write?patient=${encodeURIComponent(String(r0.payload.patientId||r0.payload.customer||''))}&doctor=${encodeURIComponent(String(r0.payload.doctor||''))}`);}:undefined}
   onRebook={()=>{const r0=apPop;setApPop(null);rebook(r0);}}
   onCheckout={async()=>{const r0=apPop;const nm=String(r0.payload.customer||r0.payload.patient||'');setApBusy(true);try{const l:any=await api(`/modules/invoices?q=${encodeURIComponent(nm)}&limit=200`);const open=(l.data||[]).find((i:Row)=>String(i.payload.appointment||'')===r0.id&&!['cancelled','refunded','paid'].includes(i.status));setApPop(null);
     if(open)setCheckout({id:open.id,row:r0,patient:nm});else setSale({patient:nm,preset:r0.payload.service?[{kind:'service',name:String(r0.payload.service),employee:String(r0.payload.doctor||'')}]:[],appointment:r0.id,row:r0});}catch(e:any){toast.push('err',e.message);}finally{setApBusy(false);}}}/>}
 {sale&&<NewSale patient={sale.patient} preset={sale.preset} appointment={sale.appointment} invoiceId={sale.invoiceId} onClose={()=>setSale(null)} onDone={id=>{const s0=sale;setSale(null);setCheckout({id,row:s0.row,patient:s0.patient||''});bump();}}/>}
 {checkout&&<CheckoutSheet key={checkout.id+(sale?'e':'')} invoiceId={checkout.id} patient={checkout.patient} onClose={()=>{setCheckout(null);bump();}} onRebook={()=>{const c0=checkout;setCheckout(null);if(c0.row)rebook(c0.row);else rebookFor(c0.patient);}} onOpenInvoice={no=>router.push(`/module/invoices/invoice-list?q=${encodeURIComponent(no)}`)} onEditItems={()=>{const c0=checkout;setCheckout(null);setSale({patient:c0.patient,invoiceId:c0.id,row:c0.row});}}/>}
 {ptCard&&<PatientCard key={(ptCard.id||ptCard.name)+(ptCard.form||'')} name={ptCard.name} id={ptCard.id} formId={ptCard.form} initialTab={ptCard.tab} onClose={()=>{setPtCard(null);if(sp.get('client'))router.replace(window.location.pathname);}}
   onRaiseInvoice={async list=>{const a0=list[0];const nm=String(a0.customer||a0.patient||ptCard.name);try{const l:any=await api(`/modules/invoices?q=${encodeURIComponent(nm)}&limit=200`);const mine=(l.data||[]).filter((i:Row)=>list.some(a=>String(i.payload.appointment||'')===a.id)&&i.status!=='cancelled');const open=mine.find((i:Row)=>!['paid','refunded'].includes(i.status));
     setPtCard(null);if(open)setCheckout({id:open.id,patient:nm});else if(mine[0])router.push(`/module/invoices/invoice-list?q=${encodeURIComponent(String(mine[0].payload.invoiceNo||''))}`);else setSale({patient:nm,preset:list.filter(a=>a.service).map(a=>({kind:'service' as const,name:String(a.service),employee:String(a.doctor||'')})),appointment:a0.id});}catch(e:any){toast.push('err',e.message);}}}
   onRebookAppt={a=>{setPtCard(null);router.push(`/module/appointments/appointment-list?new=1&prefill=${encodeURIComponent(JSON.stringify({customer:a.customer,patient:a.patient||a.customer,patientId:a.patientId||'',phone:a.phone||'',email:a.email||'',age:a.age??'',doctor:a.doctor||'',service:a.service||'',duration:a.duration||''}))}`);}} onSale={meta.can('invoices','create')?()=>{const nm=ptCard.name;setPtCard(null);setSale({patient:nm});}:undefined} onEdit={canDo('edit')&&res?.key==='patients'?()=>{const r0=rowsRaw.find(x=>String(x.payload.name)===ptCard.name);if(r0){setPtCard(null);openForm('edit',r0);}}:undefined}/>}
 {pickPatient&&<PatientPickModal initial={String(pickPatient.patientId||pickPatient.customer||pickPatient.patient||pickPatient.phone||'')} onCancel={()=>setPickPatient(false)}
   onCreateNew={typed=>{const pre=pickPatient||{};setPickPatient(false);openFormNow('create',undefined,{...pre,...(!typed?{}:/[a-z]/i.test(typed)?{customer:typed}:/^[+\d][\d\s\-()]{5,19}$/.test(typed)?{phone:typed}:{})});}}
   onNext={p=>{const pre=pickPatient||{};setPickPatient(false);const x=p.payload;const n=String(x.name||'');const doc=String(x.assignedDoctor||'');
    const dob=new Date(String(x.dateOfBirth||''));const now=new Date();
    const age=isNaN(+dob)?(x.age===''||x.age==null?'':Number(x.age)):now.getFullYear()-dob.getFullYear()-(now<new Date(now.getFullYear(),dob.getMonth(),dob.getDate())?1:0);
    openFormNow('create',undefined,{...pre,patient:n,customer:n,patientId:String(x.patientCode||''),age:age===''||age<0?'':age,phone:String(x.phone||''),area:areaFrom(String(x.address||'')),email:String(x.email||''),...(doc&&!pre.doctor?{doctor:doc}:{}),notes:[x.allergies&&`Allergies: ${p.payload.allergies}`,p.payload.alerts&&`Alerts: ${p.payload.alerts}`].filter(Boolean).join('\n')});}}/>}
 {newRx&&<NewRxModal encounter={newRx.encounter} onClose={()=>setNewRx(null)} onSaved={()=>bump()}/>}
 {importOpen&&<Modal title={`Import ${res.label}`} eyebrow='Excel / CSV upload' wide onClose={()=>setImportOpen(false)}><ImportPanel res={res} onDone={()=>{setImportOpen(false);bump()}}/></Modal>}

 {detail&&isDC&&detail.payload.role==='doctor'&&<DoctorProfile doc={detail} schedules={dcSched} appts={dcAppt} canEdit={canDo('edit')} money={money} onClose={()=>setDetail(null)} onEdit={editable(detail)?()=>openForm('edit',detail):undefined} onHours={()=>setDcHours(detail)} onBlock={res?.actions.some(a=>a.key==='block_time')?()=>{const b=res!.actions.find(a=>a.key==='block_time');if(b)startAction(b,detail);}:undefined} menu={<ActionMenu r={detail}/>} onOpenAppt={c=>router.push(`/module/appointments/appointment-list?q=${encodeURIComponent(c)}`)}/>}
 {detail&&res.key==='patients'&&<PatientProfile res={res} row={detail} related={related} onOpenCustomer={()=>{const t=related?.link?.title;setDetail(null);if(t)router.push(`/module/customers/customer-list?q=${encodeURIComponent(t)}`)}} onClose={()=>setDetail(null)} onOpenRelated={(rk,t)=>{const m=meta.moduleOf(rk);if(m)router.push(`/module/${m.mod.key}/${m.sub.slug}?q=${encodeURIComponent(t)}`)}}
  actions={<>{editable(detail)&&<button className='btn-outline' onClick={()=>openForm('edit',detail)}><Pencil size={13}/> Edit</button>}<button className='btn-outline' onClick={()=>RXK.includes(res.key)?setRxView({kind:res.key as any,id:detail.id}):printRecord(res,detail,user?.email)}><Printer size={13}/> {RXK.includes(res.key)?'Prescription':'Print'}</button>{rowActions(detail).filter(a=>a.client!=='print'&&a.client!=='detail').slice(0,6).map(a=><button key={a.key} className={`btn-outline ${a.tone==='danger'?'!text-red-600':''}`} onClick={()=>startAction(a,detail)}>{a.label}</button>)}</>}
  addNote={res.actions.some(a=>a.key==='add_note')?<div className='flex gap-2 mt-5'><input className='field' placeholder='Add a note…' value={note} onChange={e=>setNote(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')addNote()}}/><button className='btn-primary' onClick={addNote}>Add</button></div>:undefined}/>}
 {paidInv&&<InvoicePopup inv={paidInv} title='Payment received' onClose={()=>setPaidInv(null)}/>}
 {detail&&res.key==='invoices'&&<EditInvoice id={detail.id} refreshKey={tick} actions={res.actions} onAction={(a,row)=>startAction(a,{...detail,status:row.status,payload:{...detail.payload,...row.payload}})} onEditItems={(id,c)=>{setDetail(null);setSale({patient:c,invoiceId:id});}} onClose={()=>{setDetail(null);bump();}} onChanged={bump}/>}
 {detail&&res.key!=='patients'&&res.key!=='invoices'&&!(isDC&&detail.payload.role==='doctor')&&<Modal drawer title={titleOf(detail)} eyebrow={`${res.singular} · ${pretty(detail.status)}`} onClose={()=>setDetail(null)}>
  <div className='p-6'>
   {res.key==='appointments'&&(()=>{const p=detail.payload;const dt=String(p.dateTime||'');const d=dt?new Date(dt.length<=10?dt+'T00:00':dt):null;const ok=!!d&&!isNaN(+d);return <div className='mb-5 flex items-center gap-4 rounded-2xl border border-slate-100 bg-gradient-to-br from-slate-50 to-white p-4'><div className='grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-[#17343B] text-white leading-none'><span className='text-[11px] uppercase tracking-wider opacity-80'>{ok?d!.toLocaleDateString('en-GB',{month:'short'}):'—'}</span><span className='text-2xl font-semibold'>{ok?d!.getDate():'—'}</span></div><div className='min-w-0 flex-1'><p className='truncate text-[15px] font-semibold text-slate-900'>{String(p.service||'Consultation')}</p><p className='text-[13px] text-slate-600'>{ok?d!.toLocaleString('en-GB',{weekday:'short',hour:'2-digit',minute:'2-digit',hour12:true}):''}{p.duration?` · ${p.duration} min`:''}</p><p className='truncate text-[12.5px] text-slate-500'>{p.doctor?`with ${p.doctor}`:'No doctor assigned'}</p></div><Status s={detail.status}/></div>;})()}
   <div className='flex flex-wrap gap-2 mb-5'>{editable(detail)&&<button className='btn-outline !rounded-full !py-1.5 !px-3.5 text-[13px]' onClick={()=>openForm('edit',detail)}><Pencil size={13}/> Edit</button>}<button className='btn-outline !rounded-full !py-1.5 !px-3.5 text-[13px]' onClick={()=>RXK.includes(res.key)?setRxView({kind:res.key as any,id:detail.id}):printRecord(res,detail,user?.email)}><Printer size={13}/> {RXK.includes(res.key)?'Prescription':'Print'}</button>{rowActions(detail).filter(a=>a.client!=='print'&&a.client!=='detail'&&!(a.key==='make_patient'&&(!related||related.link))).slice(0,8).map(a=><button key={a.key} className={`btn-outline !rounded-full !py-1.5 !px-3.5 text-[13px] ${a.tone==='danger'?'!border-red-200 !text-red-600 hover:!bg-red-50':''}`} onClick={()=>startAction(a,detail)}>{a.label}</button>)}</div>
   {res.key==='customers'&&related&&<LinkedRecord kind='patient' link={related.link} linkable={related.linkable} onOpen={()=>{setDetail(null);router.push(`/module/patients/patient-list?q=${encodeURIComponent(related.link.title)}`)}} onCreate={()=>{const a=res.actions.find(x=>x.key==='make_patient');if(a)startAction(a,detail)}}/>}
   {res.key==='leads'&&<LeadJourney lead={detail}/>}
   {res.key==='staff'&&detail.payload.role==='doctor'&&(()=>{const n=String(detail.payload.name||'');const hrs=dcSched.filter(x=>x.payload.doctor===n&&x.payload.type==='available'&&x.payload.day&&x.status!=='archived');const offs=dcSched.filter(x=>x.payload.doctor===n&&x.payload.type!=='available'&&x.status!=='archived'&&String(x.payload.dateTo||x.payload.dateFrom||'')>=todayS).sort((a,b)=>String(a.payload.dateFrom).localeCompare(String(b.payload.dateFrom)));
    const mins=(t:any)=>{const m=/^(\d{1,2}):(\d{2})/.exec(String(t||''));return m?Number(m[1])*60+Number(m[2]):0;};const week=hrs.reduce((sum,x)=>sum+Math.max(0,mins(x.payload.endTime)-mins(x.payload.startTime))/60,0);
    const D=['Sat','Sun','Mon','Tue','Wed','Thu','Fri'];const fd=(d:any)=>d?new Date(String(d).slice(0,10)+'T00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'}):'';
    return <div className='mb-5 rounded-2xl border border-slate-100 bg-slate-50/60 p-4'>
     <div className='flex flex-wrap items-center justify-between gap-2 mb-3'><div><p className='font-semibold text-sm'>Working days and time</p><p className='text-[12px] text-muted'>{hrs.length?`${Math.round(week*10)/10} hours per week${hrs[0]?.payload.slotMinutes?` · ${hrs[0].payload.slotMinutes} min visits`:''}`:'Not set yet. Patients cannot book this doctor until you set it.'}</p></div>
      {canDo('edit')&&<button className='btn-primary !rounded-full !py-1.5 !px-3.5 text-[13px]' onClick={()=>setDcHours(detail)}><ClockIcon size={13}/> {hrs.length?'Change hours':'Set hours'}</button>}</div>
     <div className='grid grid-cols-7 gap-1.5'>{D.map(d=>{const x=hrs.find(h=>h.payload.day===d);return <div key={d} className={`rounded-xl px-1 py-2 text-center ${x?'bg-green-50':'bg-white border border-dashed border-slate-200'}`}><p className={`text-[10.5px] font-semibold uppercase ${x?'text-green-800':'text-slate-400'}`}>{d}</p><p className={`text-[10.5px] leading-tight mt-1 tabular-nums ${x?'text-green-700':'text-slate-400'}`}>{x?<>{String(x.payload.startTime).slice(0,5)}<br/>{String(x.payload.endTime).slice(0,5)}</>:'off'}</p></div>;})}</div>
     <div className='mt-3 flex flex-wrap items-center gap-2'>{offs.length===0?<span className='text-[12.5px] text-muted'>No leave or blocked time coming up</span>:offs.slice(0,4).map(x=><span key={x.id} className='inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] bg-amber-50 text-amber-800'><b className='capitalize'>{x.payload.type}</b>{fd(x.payload.dateFrom)}{x.payload.dateTo&&x.payload.dateTo!==x.payload.dateFrom?` – ${fd(x.payload.dateTo)}`:''}{x.payload.reason?` · ${x.payload.reason}`:''}</span>)}
      <button className='text-[12.5px] text-teal hover:underline ml-auto' onClick={()=>router.push('/module/appointments/doctor-schedule')}>Add leave or block time</button></div></div>;})()}
   {res.key==='customerpackages'&&<div className='mb-4'><SessionCard big row={detail} isAdmin={isAdmin} canComplete={canComplete} canUndo={canUndo} onComplete={o=>completeSession(detail,o)} onUndo={()=>undoSession(detail)} onAction={a=>cardAction(detail,a)}/></div>}
   <div className='flex gap-2 border-b border-slate-200 mb-5'>{(['details','related','activity'] as const).map(t=><button key={t} onClick={()=>setTab(t)} className={`-mb-px px-4 py-2.5 text-[13.5px] capitalize transition ${tab===t?'border-b-2 border-[#17343B] font-semibold text-slate-900':'text-slate-500 hover:text-slate-800'}`}>{t}</button>)}</div>
   {tab==='details'&&<dl className='grid gap-3 sm:grid-cols-2'>{res.fields.filter(f=>!f.hidden||detail.payload[f.key]!==undefined&&f.key!=='customerId').map(f=>{const v=detail.payload[f.key];if(v===undefined||v==='')return null;
    return <div key={f.key} className={`min-w-0 rounded-xl bg-slate-50/70 px-3.5 py-2.5 ${f.type==='textarea'||String(v).length>34?'sm:col-span-2':''}`}><dt className='text-[11px] font-medium uppercase tracking-wider text-slate-500'>{f.label}</dt><dd className='mt-0.5 break-words whitespace-pre-wrap text-[14px] font-medium text-slate-900'>{f.type==='file'&&v?.dataUrl?<a className='text-teal underline' href={v.dataUrl} download={v.name}>{v.name}</a>:f.type==='file'&&v?.name?`${v.name} (metadata)`:fmtValue(f,v)}</dd></div>;})}
    <div className='rounded-xl bg-slate-50/70 px-3.5 py-2.5'><dt className='text-[11px] font-medium uppercase tracking-wider text-slate-500'>Status</dt><dd className='mt-1'><Status s={detail.status}/></dd></div><div className='rounded-xl bg-slate-50/70 px-3.5 py-2.5'><dt className='text-[11px] font-medium uppercase tracking-wider text-slate-500'>Created</dt><dd className='mt-0.5 text-[14px] font-medium text-slate-900'>{fmtDate(detail.created_at)}</dd></div>
    {Array.isArray(detail.payload.lines)&&detail.payload.lines.length>0&&<div className='mt-3 sm:col-span-2'><p className='text-xs text-muted mb-1'>Line items</p><table className='w-full'><thead><tr><th className='text-left'>Item</th><th>Qty</th><th className='text-right'>Price</th></tr></thead><tbody>{detail.payload.lines.map((l:any,i:number)=><tr key={i}><td>{l.description||l.product}</td><td className='text-center'>{l.quantity}{l.received!==undefined?` (recv ${l.received})`:''}</td><td className='text-right'>{money(l.unitPrice??l.unitCost)}</td></tr>)}</tbody></table></div>}
    {Array.isArray(detail.payload.amendments)&&detail.payload.amendments.length>0&&<div className='mt-3 sm:col-span-2'><p className='text-xs text-muted mb-1'>Amendments</p>{detail.payload.amendments.map((a:any,i:number)=><div key={i} className='text-sm border-l-2 border-gold pl-3 mb-2'><b>{fmtDate(a.at)}</b> · {a.by}<br/>{a.reason}: {a.text}</div>)}</div>}
    {Array.isArray(detail.payload.messages)&&detail.payload.messages.length>0&&<div className='mt-3 sm:col-span-2'><p className='text-xs text-muted mb-1'>Thread</p><div className='space-y-2'>{detail.payload.messages.map((m:any,i:number)=><div key={i} className={`text-sm rounded-xl p-2.5 max-w-[85%] ${m.dir==='out'?'ml-auto bg-cream':'bg-slate-50'}`}>{m.text}<div className='text-[10px] text-muted mt-1'>{fmtDate(m.at)} · {m.status}</div></div>)}</div></div>}</dl>}
   {tab==='related'&&(!related?<p className='text-muted text-sm'>Loading…</p>:related.groups.length===0?<p className='text-muted text-sm'>No related records for this type.</p>:<div className='space-y-4'>{related.groups.map((g:any)=><div key={g.label}><p className='text-xs uppercase tracking-wide text-gold mb-1'>{g.label} ({g.rows.length})</p>{g.rows.length===0?<p className='text-xs text-muted'>None</p>:g.rows.map((x:any)=>{const m=meta.moduleOf(g.resource);return <button key={x.id} onClick={()=>m&&router.push(`/module/${m.mod.key}/${m.sub.slug}?q=${encodeURIComponent(x.title)}`)} className='w-full text-left flex justify-between gap-2 py-2 border-b border-slate-100 text-sm hover:bg-cream/30'><span className='truncate'><b>{x.title}</b> <span className='text-muted text-xs'>{x.summary}</span></span><Status s={x.status}/></button>;})}</div>)}</div>)}
   {tab==='activity'&&<div>{res.actions.some(a=>a.key==='add_note')&&<div className='flex gap-2 mb-4'><input className='field' placeholder='Add a note…' value={note} onChange={e=>setNote(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')addNote()}}/><button className='btn-primary' onClick={addNote}>Add</button></div>}
    {(detail.payload.activity||[]).length===0?<p className='text-sm text-muted'>No activity yet.</p>:<ol className='border-l border-slate-200 ml-2 space-y-4'>{detail.payload.activity.map((a:any,i:number)=><li key={i} className='pl-4 relative'><span className='absolute -left-[5px] top-1.5 w-2 h-2 rounded-full bg-gold'/><p className='text-sm font-medium'>{a.action}</p>{a.note&&<p className='text-sm text-muted'>{a.note}</p>}<p className='text-[11px] text-muted'>{fmtDate(a.at)} · {a.by}</p></li>)}</ol>}</div>}
  </div></Modal>}
 </div>;
}
