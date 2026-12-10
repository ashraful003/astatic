'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {ChevronLeft,ChevronRight,ChevronDown,CalendarDays,PlusCircle,FileCheck2,UserCheck,ShieldCheck,Pencil,X,History,BellRing,Printer,Phone,User,ClipboardCheck} from 'lucide-react';
import {api} from '@/lib/api';
import {Row,useMeta2 as useMeta} from '@/lib/meta';
import {printAppointmentSlip} from '@/lib/printDoc';
import {Modal,useToast} from '../ui';
import {useAuth} from '../AuthProvider';
import {RX_FORM_ROLES} from '../NewRxModal';

// Appointment desk (Appointments → Report): pick a status and a date range, see the matching
// appointments with Total / New / Old / Report counts. "Follow-ups" lists patients whose
// follow-up (treatment plan follow-up date or a pending follow-up task) falls on the coming days.
type Mode='all'|'confirmed'|'completed'|'cancelled'|'followups';
const MODES:[Mode,string][]=[['all','All'],['confirmed','Confirmed'],['completed','Completed'],['cancelled','Cancelled'],['followups','Follow-ups']];
const STATUS:Record<Exclude<Mode,'all'|'followups'>,string[]>={confirmed:['confirmed'],completed:['completed'],cancelled:['cancelled']};
type Counter='total'|'new'|'old'|'report';
const PAGE=20;
const pad=(n:number)=>String(n).padStart(2,'0');
const ymd=(d:Date)=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const addDays=(s:string,n:number)=>{const d=new Date(s+'T00:00');d.setDate(d.getDate()+n);return ymd(d);};
const nice=(s:string)=>s?new Date(s.slice(0,10)+'T00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'';
const lc=(s:any)=>String(s||'').trim().toLowerCase();
// age as stored, else worked out from the patient's date of birth
const ageOf=(age:any,dob:any)=>{if(age!==''&&age!=null)return age;const d=new Date(String(dob||''));if(!dob||isNaN(+d))return '';const n=new Date();const a=n.getFullYear()-d.getFullYear()-(n<new Date(n.getFullYear(),d.getMonth(),d.getDate())?1:0);return a>=0?a:'';};
const ST:Record<string,[string,string]>={pending:['Pending','bg-amber-50 text-amber-800'],confirmed:['Confirmed','bg-[#C9F5D6] text-slate-800'],rescheduled:['Rescheduled','bg-slate-100 text-slate-700'],checked_in:['Checked in','bg-violet-50 text-violet-800'],in_progress:['In progress','bg-blue-50 text-blue-800'],completed:['Completed','bg-green-50 text-green-800'],follow_up:['Follow-up','bg-sky-50 text-sky-800'],cancelled:['Cancelled','bg-red-50 text-red-700'],no_show:['No show','bg-red-50 text-red-700'],planned:['Planned','bg-slate-100 text-slate-700']};

type Item={id:string;when:string;name:string;code:string;age:any;phone:string;area:string;email:string;doctor:string;what:string;status:string;isNew:boolean;hasReport:boolean;source?:string;notes?:string;row?:Row;fu?:'plan'|'task'|'encounter';remindedAt?:string};

export default function AppointmentDesk({title,help,onCreate,reloadKey=0}:{title?:string;help?:string;onCreate?:()=>void;reloadKey?:number}){
 const router=useRouter();const meta=useMeta();const toast=useToast();const {user}=useAuth();
 const [tick,setTick]=useState(0);const [busyId,setBusyId]=useState('');
 const [cancelFor,setCancelFor]=useState<Item|null>(null);const [reason,setReason]=useState('');const [histFor,setHistFor]=useState<Item|null>(null);
 const today=ymd(new Date());
 const [mode,setMode]=useState<Mode>('all');const [open,setOpen]=useState(false);
 const [from,setFrom]=useState(today);const [to,setTo]=useState(today);
 const [counter,setCounter]=useState<Counter>('total');const [details,setDetails]=useState(false);const [page,setPage]=useState(1);
 const [data,setData]=useState<{appts:Row[];enc:Set<string>;plans:Row[];tasks:Row[];patients:Row[];encs:Row[]}|null>(null);const [err,setErr]=useState('');
 const menuRef=useRef<HTMLDivElement>(null);

 useEffect(()=>{let stop=false;
  // the server returns at most 1000 rows per page, so read every page
  // appointments must load (a failure shows an error, never an empty list); the extras may be missing
  const get=async(k:string,must=false):Promise<Row[]>=>{if(!meta.can(k,'view'))return [];const out:Row[]=[];
   try{for(let p=1;p<=20;p++){const r=await api<any>(`/modules/${k}?limit=1000&page=${p}`);const d=(r.data||[]) as Row[];out.push(...d);if(d.length<1000||out.length>=Number(r.pagination?.total||0))break;}}catch(e){if(must)throw e;}
   return out;};
  if(!meta.loaded)return;setErr('');
  Promise.all([get('appointments',true),get('encounters'),get('treatmentplans'),get('tasks'),get('patients')]).then(([appts,encs,plans,tasks,patients])=>{if(stop)return;
   setData({appts:appts.filter(r=>r.status!=='archived'),enc:new Set(encs.filter(e=>e.status!=='archived').map(e=>String(e.payload.appointment||'')).filter(Boolean)),plans,tasks,patients:patients.filter(p=>p.status!=='archived'),encs:encs.filter(e=>e.status!=='archived')});}).catch(e=>!stop&&setErr(e.message));
  return()=>{stop=true;};
  // eslint-disable-next-line react-hooks/exhaustive-deps -- meta is a new object every render; load once it is ready and on tick
 },[meta.loaded,tick,reloadKey]);
 useEffect(()=>{const c=(e:MouseEvent)=>{if(menuRef.current&&!menuRef.current.contains(e.target as Node))setOpen(false);};document.addEventListener('mousedown',c);return()=>document.removeEventListener('mousedown',c);},[]);
 useEffect(()=>{setPage(1);},[mode,from,to,counter]);

 const pick=(m:Mode)=>{setOpen(false);if(m==='followups'&&mode!=='followups'){const t=addDays(today,1);setFrom(t);setTo(addDays(t,6));}
  else if(m!=='followups'&&mode==='followups'){setFrom(today);setTo(today);}setMode(m);setCounter('total');};

 const items=useMemo<Item[]>(()=>{if(!data)return [];
  const byName=new Map(data.patients.map(p=>[lc(p.payload.name),p]));const byCode=new Map(data.patients.map(p=>[lc(p.payload.patientCode),p]));
  // first-ever appointment per patient → "New"; anyone who booked before → "Old"
  const key=(r:Row)=>lc(r.payload.patientId)||lc(r.payload.customer);
  const firstAt=new Map<string,string>();for(const r of data.appts){const k=key(r),t=String(r.payload.dateTime||'');if(!k||!t)continue;const f=firstAt.get(k);if(!f||t<f)firstAt.set(k,t);}
  const inRange=(t:string)=>{const d=t.slice(0,10);return d>=from&&d<=to;};
  if(mode!=='followups'){
   return data.appts.filter(r=>inRange(String(r.payload.dateTime||''))&&(mode==='all'||STATUS[mode].includes(r.status))).map(r=>{const p=r.payload;const pt=byCode.get(lc(p.patientId))||byName.get(lc(p.customer));
    return {id:r.id,when:String(p.dateTime||''),name:String(p.customer||''),code:String(p.patientId||pt?.payload.patientCode||''),age:ageOf(p.age,undefined)!==''?p.age:ageOf(pt?.payload.age,pt?.payload.dateOfBirth),phone:String(p.phone||pt?.payload.phone||''),area:String(p.area||''),email:String(p.email||pt?.payload.email||''),doctor:String(p.doctor||''),what:String(p.service||''),status:r.status,isNew:firstAt.get(key(r))===String(p.dateTime||''),hasReport:data.enc.has(r.id),notes:String(p.notes||''),row:r};})
    .sort((a,b)=>a.when.localeCompare(b.when));}
  // follow-ups on the coming days: treatment-plan follow-up dates + pending follow-up tasks about patients
  const out:Item[]=[];const isPatient=(n:string)=>byName.has(lc(n));
  for(const r of data.plans){const p=r.payload;const d=String(p.followUpDate||'');if(!d||!inRange(d)||['cancelled','completed','archived'].includes(r.status))continue;const pt=byName.get(lc(p.patient));
   out.push({id:r.id,when:d,name:String(p.patient||''),code:String(p.patientCode||pt?.payload.patientCode||''),age:ageOf(pt?.payload.age,pt?.payload.dateOfBirth),phone:String(pt?.payload.phone||''),area:String(pt?.payload.address||''),email:String(pt?.payload.email||''),doctor:String(p.doctor||''),what:String(p.procedure||''),status:r.status,isNew:false,hasReport:!!p.encounter,source:'Treatment plan',notes:String(p.instructions||''),fu:'plan',remindedAt:String(p.reminderSentAt||'')});}
  for(const r of data.tasks){const p=r.payload;const d=String(p.dueDate||'');if(r.status!=='pending'||!d||!inRange(d))continue;const who=String(p.relatedTo||'');if(!(['Appointment','Patient'].includes(String(p.relatedType))||isPatient(who)))continue;const pt=byName.get(lc(who));
   out.push({id:r.id,when:d,name:who,code:String(pt?.payload.patientCode||''),age:ageOf(pt?.payload.age,pt?.payload.dateOfBirth),phone:String(pt?.payload.phone||''),area:String(pt?.payload.address||''),email:String(pt?.payload.email||''),doctor:String(p.assignee||''),what:String(p.title||''),status:'pending',isNew:false,hasReport:false,source:'Follow-up task',notes:String(p.notes||''),fu:'task',remindedAt:String(p.reminderSentAt||'')});}
  // follow-up dates the doctor wrote on the prescription (no treatment plan behind them)
  const planEnc=new Set(data.plans.filter(r=>!['cancelled','archived'].includes(r.status)&&r.payload.encounter).map(r=>String(r.payload.encounter)));
  for(const r of data.encs){const p=r.payload;const d=String(p.followUpDate||'');if(!d||!inRange(d)||planEnc.has(r.id))continue;const pt=byName.get(lc(p.patient));if(!pt)continue;
   out.push({id:r.id,when:d,name:String(p.patient||''),code:String(pt.payload.patientCode||''),age:ageOf(pt.payload.age,pt.payload.dateOfBirth),phone:String(pt.payload.phone||''),area:String(pt.payload.address||''),email:String(pt.payload.email||''),doctor:String(p.doctor||''),what:String(p.followUpNote||'Follow-up visit'),status:'pending',isNew:false,hasReport:true,source:'Prescription follow-up',notes:'',fu:'encounter',remindedAt:String(p.reminderSentAt||'')});}
  // New / Old for follow-ups: has this patient booked only once (or never) before?
  const visits=new Map<string,number>();for(const r of data.appts)visits.set(lc(r.payload.customer),(visits.get(lc(r.payload.customer))||0)+1);
  return out.map(i=>({...i,isNew:(visits.get(lc(i.name))||0)<=1})).sort((a,b)=>a.when.localeCompare(b.when));
 },[data,mode,from,to]);

 const counts={total:items.length,new:items.filter(i=>i.isNew).length,old:items.filter(i=>!i.isNew).length,report:items.filter(i=>i.hasReport).length};
 const shown=items.filter(i=>counter==='total'||(counter==='new'?i.isNew:counter==='old'?!i.isNew:i.hasReport));
 const pages=Math.max(1,Math.ceil(shown.length/PAGE));const pg=Math.min(page,pages);const slice=shown.slice((pg-1)*PAGE,pg*PAGE);
 const a=shown.length?(pg-1)*PAGE+1:0,b=Math.min(pg*PAGE,shown.length);
 const label=MODES.find(m=>m[0]===mode)![1];
 const fu=mode==='followups';

 // ── row actions ──
 const ACTS=meta.resources.appointments?.actions||[];
 const act=(k:string)=>ACTS.find(x=>x.key===k&&x.scope==='row');
 // why an icon is off (empty = usable)
 const why=(k:string,i:Item):string=>{const a=act(k);if(!a||!meta.allowed('appointments',a))return 'not allowed for your role';if(a.from&&!a.from.includes(i.status))return `not possible when ${(ST[i.status]?.[0]||i.status).toLowerCase()}`;return '';};
 const run=async(i:Item,k:string,body:Record<string,any>={})=>{if(!i.row)return false;setBusyId(i.id+k);
  try{const r:any=await api(`/modules/appointments/${i.row.id}/actions/${k}`,{method:'POST',body:JSON.stringify(body)});toast.push('ok',r.message||'Done');
   // update just this appointment instead of reloading everything
   const rec:Row|undefined=r.record;if(rec?.id)setData(d=>d&&{...d,appts:d.appts.map(x=>x.id===rec.id?rec:x)});else setTick(t=>t+1);return true;}
  catch(e:any){toast.push('err',e.message);return false;}finally{setBusyId('');}};
 const canBook=meta.can('appointments','create');const canEdit=meta.can('appointments','edit');
 // follow-up rows have no appointment yet: the bell reminds the patient that a visit is due
 const remindFollowUp=async(i:Item)=>{setBusyId(i.id+'fu');
  try{const r:any=await api('/modules/appointments/followup-reminder',{method:'POST',body:JSON.stringify({kind:i.fu,id:i.id,name:i.name,code:i.code,date:i.when.slice(0,10),what:i.what,doctor:i.doctor})});toast.push('ok',r.message||'Reminder sent');setTick(t=>t+1);}
  catch(e:any){toast.push('err',e.message);}finally{setBusyId('');}};const canRx=true;const isDocUser=RX_FORM_ROLES.includes(String(user?.role));
 const Btn=({t,off,onClick,children,c}:{t:string;off?:string;onClick:()=>void;children:React.ReactNode;c:string})=><button type='button' title={off?`${t} — ${off}`:t} aria-label={t} disabled={!!off} onClick={e=>{e.stopPropagation();onClick();}} className={`w-10 h-10 grid place-items-center rounded-full transition ${c} ${off?'opacity-25 cursor-not-allowed':'hover:bg-white hover:shadow-sm'}`}>{children}</button>;
 const groups:[string,(Item&{n:number})[]][]=[];slice.forEach((i,n)=>{const d=i.when.slice(0,10);const g=groups[groups.length-1];if(g&&g[0]===d)g[1].push({...i,n:a+n});else groups.push([d,[{...i,n:a+n}]]);});
 const dayTitle=(d:string)=>{const x=new Date(d+'T00:00');return `${x.toLocaleDateString('en-GB',{weekday:'short'})}, ${x.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})}`;};
 const history=histFor&&data?data.appts.filter(r=>histFor.code?lc(r.payload.patientId)===lc(histFor.code)||(!r.payload.patientId&&lc(r.payload.customer)===lc(histFor.name)):lc(r.payload.customer)===lc(histFor.name)).sort((x,y)=>String(y.payload.dateTime).localeCompare(String(x.payload.dateTime))):[];

 return <div>
  <div className='mb-4'><div className='text-xs text-gold uppercase tracking-[.18em]'>Appointments</div><h2 className='text-2xl font-semibold mt-1'>{title||'Report'}</h2>{help&&<p className='text-sm text-muted mt-1 max-w-2xl'>{help}</p>}</div>
 <div className='bg-white rounded-2xl border border-slate-100 overflow-hidden'>
  {/* top bar: status dropdown · date range · Create Appointment */}
  <div className='flex flex-wrap items-start gap-2 p-2'>
   <div ref={menuRef} className='relative'>
    <button type='button' onClick={()=>setOpen(o=>!o)} aria-haspopup='listbox' aria-expanded={open} className='h-11 min-w-[130px] px-4 rounded-md bg-white shadow-[0_1px_4px_rgba(0,0,0,0.18)] flex items-center justify-between gap-3 text-[13.5px] font-semibold uppercase tracking-wide'>{label}<ChevronDown size={16}/></button>
    {open&&<ul role='listbox' className='absolute z-30 mt-1 w-48 rounded-md bg-white shadow-lg border border-slate-100 py-1'>{MODES.map(([m,l])=><li key={m}><button type='button' role='option' aria-selected={m===mode} onClick={()=>pick(m)} className={`w-full text-left px-4 py-2 text-[13.5px] ${m===mode?'bg-sky-50 font-semibold':'hover:bg-slate-50'}`}>{l}{m==='followups'&&<span className='block text-[11px] text-muted font-normal'>Patients due for follow-up on the coming days</span>}</button></li>)}</ul>}
   </div>
   <label className='h-11 px-3 rounded-md border border-slate-200 bg-white flex items-center gap-1.5 text-[13.5px] text-slate-700'>
    <input type='date' aria-label='From date' value={from} max={to} onChange={e=>e.target.value&&setFrom(e.target.value)} className='bg-transparent outline-none w-[128px]'/>
    <span className='text-slate-400'>-</span>
    <input type='date' aria-label='To date' value={to} min={from} onChange={e=>e.target.value&&setTo(e.target.value)} className='bg-transparent outline-none w-[128px]'/>
    <CalendarDays size={16} className='text-slate-400 ml-1'/>
   </label>
   {canBook&&<button type='button' onClick={()=>{if(onCreate)onCreate();else router.push('/module/appointments/appointment-list?pick=1');}} className='ml-auto h-9 px-3.5 rounded-sm bg-[#1E6B2E] hover:bg-[#185a26] text-white text-[14px] flex items-center gap-2 shadow-sm'><PlusCircle size={18}/> Create Appointment</button>}
  </div>

  {/* counters */}
  <div className='flex justify-center px-2 pb-2'>
   <div className='inline-flex rounded-md border border-sky-200 overflow-hidden text-[13px] font-semibold' role='tablist'>
    {(([['total','Total'],['new','New'],['old','Old'],['report','Report']]) as [Counter,string][]).map(([k,l],i)=><button key={k} role='tab' aria-selected={counter===k} onClick={()=>setCounter(k)} title={k==='new'?(fu?'Patients with at most one visit so far':'Patient’s first-ever appointment'):k==='old'?(fu?'Returning patients':'Patient has booked before'):k==='report'?(fu?'Linked to a consultation report':'Doctor wrote a consultation report'):'Everything in this view'} className={`px-3.5 py-1.5 ${i?'border-l border-sky-200':''} ${counter===k?'bg-sky-100 text-slate-900':'bg-white text-slate-800 hover:bg-sky-50'}`}>{l}: {counts[k]}</button>)}
   </div>
  </div>

  {/* bar: details toggle · showing a–b of n */}
  <div className='relative flex items-center justify-center bg-slate-100/80 px-3 py-2'>
   <label className='absolute left-3 flex items-center gap-2 cursor-pointer select-none'>
    <button type='button' role='switch' aria-checked={details} aria-label='Show details' onClick={()=>setDetails(d=>!d)} className={`relative w-9 h-5 rounded-full transition ${details?'bg-sky-500':'bg-slate-300'}`}><span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${details?'left-[18px]':'left-0.5'}`}/></button>
    <span className='text-[12px] text-slate-600 hidden sm:inline'>Details</span>
   </label>
   <button type='button' aria-label='Previous page' disabled={pg<=1} onClick={()=>setPage(pg-1)} className='p-1 text-slate-500 disabled:opacity-30'><ChevronLeft size={22}/></button>
   <span className='mx-3 text-[15px]'>Showing <span className='ml-2 text-[13.5px]'>{a}-{b} of {shown.length}</span></span>
   <button type='button' aria-label='Next page' disabled={pg>=pages} onClick={()=>setPage(pg+1)} className='p-1 text-slate-500 disabled:opacity-30'><ChevronRight size={22}/></button>
  </div>

  {/* list */}
  {err?<p className='p-6 text-sm text-red-600'>{err}</p>
  :!data?<p className='p-6 text-sm text-muted'>Loading…</p>
  :!slice.length?<p className='py-16 text-center text-sm text-muted'>{fu?`No follow-ups between ${nice(from)} and ${nice(to)}.`:`No ${mode==='all'?'':label.toLowerCase()+' '}appointments between ${nice(from)} and ${nice(to)}.`}</p>
  :<div className='max-h-[calc(70vh/var(--z))] overflow-y-auto'>{groups.map(([d,list])=><section key={d}>
    <h3 className='flex items-center gap-2 px-3 pt-4 pb-2 text-[17px] font-semibold text-slate-700'><CalendarDays size={22} className='text-sky-600'/>{dayTitle(d)}</h3>
    {list.map(i=>{const st=ST[i.status]||[i.status,'bg-slate-100 text-slate-700'];const b=(k:string)=>busyId===i.id+k;
     return <div key={i.id} className='flex flex-wrap items-center gap-3 px-3 py-2.5 bg-sky-50/60 border-b border-white hover:bg-sky-50'>
      <div className='min-w-0 flex-1'>
       <div className='flex flex-wrap items-center gap-2'><span className='text-[16px] font-medium text-slate-800'>{i.n}. {i.name}</span>
        <span title={i.isNew?'First-ever appointment':'Has booked before'} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] ${i.isNew?'bg-[#BFDDE2] text-slate-700':'bg-slate-200 text-slate-700'}`}><User size={14}/>{i.isNew?'New':'Old'}</span>
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] ${st[1]}`}><ClipboardCheck size={14}/>{st[0]}</span>
        {i.hasReport&&<span title='Doctor wrote a consultation report' className='inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] bg-teal-50 text-teal-800'><FileCheck2 size={13}/>Report</span>}
        {i.source&&<span className='text-[12px] text-muted'>{i.source}</span>}</div>
       <div className='flex flex-wrap items-center gap-x-5 gap-y-1 mt-1.5 text-[13.5px]'>
        <span className='inline-flex items-center gap-2 font-medium text-slate-800'><Phone size={15} className='text-green-700'/>{i.phone||'—'}</span>
        <span className='text-slate-700'>Age: {i.age!==''&&i.age!=null?`${i.age}Y`:'—'}</span>
        {details&&<><span className='text-slate-600'>{i.when.length>10?i.when.slice(11,16):'—'}</span><span className='text-slate-600'>{i.doctor||'—'}</span><span className='text-slate-600'>{i.what||'—'}</span>{i.code&&<span className='text-slate-500'>ID {i.code}</span>}{i.area&&<span className='text-slate-500'>{i.area}</span>}{i.email&&<span className='text-slate-500'>{i.email}</span>}{i.notes&&<span className='text-slate-500 truncate max-w-[280px]' title={i.notes}>{i.notes}</span>}</>}
       </div></div>
      <div className='flex items-center gap-1 sm:gap-3'>
       {i.row&&<>
        <Btn t='Check-in' off={b('check_in')?'working…':why('check_in',i)} c='text-sky-700' onClick={()=>run(i,'check_in')}><UserCheck size={22}/></Btn>
        <Btn t='Confirm' off={b('confirm')?'working…':why('confirm',i)} c='text-green-700' onClick={()=>run(i,'confirm')}><ShieldCheck size={23}/></Btn>
        <Btn t='Edit appointment' off={canEdit?'':'not allowed for your role'} c='text-orange-500' onClick={()=>router.push(`/module/appointments/appointment-list?edit=${i.row!.id}&from=report`)}><Pencil size={21}/></Btn>
        <Btn t='Cancel appointment' off={why('cancel',i)} c='text-red-600' onClick={()=>{setReason('');setCancelFor(i);}}><span className='w-[22px] h-[22px] rounded-full bg-red-600 grid place-items-center'><X size={15} className='text-white' strokeWidth={3}/></span></Btn>
       </>}
       <Btn t='Visit history' c='text-purple-700' onClick={()=>setHistFor(i)}><History size={22}/></Btn>
       {i.row&&<Btn t='Send reminder SMS' off={b('send_reminder')?'sending…':why('send_reminder',i)} c='text-sky-600' onClick={()=>run(i,'send_reminder')}><BellRing size={22}/></Btn>}
       {i.fu&&<Btn t={i.remindedAt?`Send reminder SMS again (last sent ${nice(i.remindedAt.slice(0,10))})`:'Send reminder SMS'} off={b('fu')?'sending…':i.phone?'':'no phone number on record'} c='text-sky-600' onClick={()=>remindFollowUp(i)}><BellRing size={22}/></Btn>}
       <Btn t={isDocUser?'Write prescription':'View prescription format'} off={canRx?'':'not available'} c='text-green-700' onClick={()=>router.push(`/module/prescription/write?patient=${encodeURIComponent(i.code||i.name)}&doctor=${encodeURIComponent(i.doctor||'')}`)}><span className='text-[17px] font-extrabold italic leading-none'>R<sub className='text-[11px]'>x</sub></span></Btn>
       {i.row&&<Btn t='Print appointment slip' c='text-sky-700' onClick={()=>printAppointmentSlip(i.row!,null,user?.email)}><Printer size={22}/></Btn>}
      </div>
     </div>;})}
   </section>)}</div>}
 </div>
 {cancelFor&&<Modal title='Cancel appointment' eyebrow={`${cancelFor.name} · ${nice(cancelFor.when)}`} onClose={()=>setCancelFor(null)}><div className='p-6'>
  <label className='text-sm font-medium' htmlFor='cx-reason'>Reason *</label><textarea id='cx-reason' autoFocus className='field mt-1 min-h-[90px]' value={reason} onChange={e=>setReason(e.target.value)} placeholder='Why is this appointment cancelled?'/>
  <div className='flex justify-end gap-2 mt-5'><button className='btn-outline' onClick={()=>setCancelFor(null)}>Keep appointment</button><button className='btn-primary !bg-red-700' disabled={!reason.trim()||!!busyId} onClick={async()=>{if(await run(cancelFor,'cancel',{reason:reason.trim()}))setCancelFor(null);}}>{busyId?'Cancelling…':'Cancel appointment'}</button></div></div></Modal>}
 {histFor&&<Modal title={`Visit history — ${histFor.name}`} eyebrow={[histFor.code,histFor.phone].filter(Boolean).join(' · ')||undefined} onClose={()=>setHistFor(null)}><div className='p-5'>
  {!history.length?<p className='text-sm text-muted'>No appointments on record.</p>:<ul className='divide-y divide-slate-100'>{history.map(h=>{const st=ST[h.status]||[h.status,'bg-slate-100 text-slate-700'];return <li key={h.id} className='py-2.5 flex items-center gap-3 text-[13.5px]'><span className='w-40 shrink-0 text-slate-600'>{nice(String(h.payload.dateTime))} · {String(h.payload.dateTime||'').slice(11,16)}</span><span className='flex-1 min-w-0'><b className='font-medium'>{h.payload.service||'—'}</b><span className='block text-[12px] text-muted'>{h.payload.doctor||'—'}{data?.enc.has(h.id)?' · report written':''}</span></span><span className={`rounded-full px-2 py-0.5 text-[12px] ${st[1]}`}>{st[0]}</span></li>;})}</ul>}
  <p className='text-[12px] text-muted mt-3'>{history.length} appointment{history.length===1?'':'s'} in total.</p></div></Modal>}
 </div>;
}
