'use client';
// Calendar → click an appointment: a side drawer like the reference video. Left: client overview
// (contact, billing, forms, consent forms, images, packages, alerts, notes, allergies). A nurse gets the client's
// consent forms, images and packages first, already open; each one opens the client card on that tab. A nurse may not open
// client records, so they get the client's name and ID and those three only (no contact, billing, forms, alerts or notes). Right: the visit itself on a dark header
// (status steps), the services booked that day, participants, payments, Actions and Checkout.
import React,{useEffect,useMemo,useState} from 'react';
import {AlertTriangle,CalendarClock,CalendarPlus,Check,CheckCircle2,ChevronDown,ChevronRight,ClipboardList,Clock,CreditCard,FileSignature,FileText,History,House,Images,Mail,Maximize2,NotebookPen,Package,Pencil,Phone,Plus,Printer,ReceiptText,ShieldAlert,ShieldCheck,ShoppingCart,Stethoscope,UserX,X,XCircle} from 'lucide-react';
import {api} from '@/lib/api';
import VipBadge from '../VipBadge';
import {money,pretty} from '@/lib/format';
import {useMeta} from '@/lib/meta';
import type {Row,Action,Resource} from '@/lib/meta';
import {useContact} from './DayGrid';
import {AddAllergyDialog,ClientAlertsDialog,AddFormPopover} from './ClientDialogs';
import {useAuth} from '../AuthProvider';
import {useToast} from '../ui';
import {useClientImages,photoUrl} from './ClientImages';
import {count as packCount,done as packDone} from './PackagesPanel';

const initials=(s:string)=>String(s||'?').replace(/^dr\.?\s+/i,'').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const t12=(iso:string)=>{const m=String(iso||'').slice(11,16);if(!m)return '';const [h,mm]=m.split(':').map(Number);return `${h%12||12}:${String(mm).padStart(2,'0')}${h<12?'am':'pm'}`;};
const T12=(iso:string)=>{const m=String(iso||'').slice(11,16);if(!m)return '';const [h,mm]=m.split(':').map(Number);return `${String(h%12||12).padStart(2,'0')}:${String(mm).padStart(2,'0')} ${h<12?'AM':'PM'}`;};
const lc=(v:any)=>String(v||'').trim().toLowerCase();
const COLORS=['#F472B6','#7DD3FC','#C4B5FD','#FDBA74','#86EFAC','#FDE68A'];

type Card={patient:any;appointments:any[]|null;invoices:any[]|null;encounters:any[]|null;prescriptions:any[]|null;notes:any[];payments:any[]|null;customerpackages?:any[]|null};
export type CardTab='consentforms'|'images'|'packages';
const dmy=(v:string)=>{const d=new Date(v);return isNaN(+d)?'':d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});};

function Section({icon,label,count,onAdd,addLabel,defaultOpen=false,children}:{icon:React.ReactNode;label:string;count?:number;onAdd?:()=>void;addLabel?:string;defaultOpen?:boolean;children?:React.ReactNode}){
 const [open,setOpen]=useState(defaultOpen);
 return <div className='rounded-xl border border-slate-200 bg-white'>
  <div className='flex items-center gap-3 px-4 py-3.5'>
   <button type='button' onClick={()=>setOpen(o=>!o)} aria-expanded={open} className='flex min-w-0 flex-1 items-center gap-3 text-left'><span className='text-slate-600'>{icon}</span><span className='text-[14.5px] font-semibold text-slate-800'>{label}</span>{count?<span className='grid h-6 min-w-6 place-items-center rounded-full bg-slate-100 px-1.5 text-[12px] font-semibold text-slate-600'>{count}</span>:null}</button>
   {onAdd&&<button type='button' onClick={onAdd} aria-label={addLabel||`Add ${label.toLowerCase()}`} title={addLabel||`Add ${label.toLowerCase()}`} className='grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50'><Plus size={15}/></button>}
   <button type='button' onClick={()=>setOpen(o=>!o)} aria-label={open?'Collapse':'Expand'} className='grid h-8 w-6 place-items-center text-slate-500'><ChevronDown size={16} className={`transition-transform ${open?'rotate-180':''}`}/></button>
  </div>
  {open&&<div className='border-t border-slate-100 px-4 py-3 text-[13px] text-slate-600'>{children}</div>}
 </div>;
}

export default function AppointmentPopover({row,res,allowed,onAction,onEdit,onCard,onCheckout,onRebook,onRx,onClose,onChanged,busy}:{row:Row;res:Resource;allowed:(a:Action)=>boolean;onAction:(a:Action)=>void;onEdit:()=>void;onCard:(o?:{tab?:CardTab;form?:string;id?:string})=>void;onCheckout:()=>void;onRebook?:()=>void;onRx?:()=>void;onClose:()=>void;onChanged?:()=>void;busy?:boolean}){
 const p=row.payload;const [st,setSt]=useState(row.status);const [moving,setMoving]=useState('');useEffect(()=>{setSt(row.status);},[row.id,row.status]);const name=String(p.customer||p.patient||'');const ct=useContact(p);
 // a role that cannot see client records (a call centre agent, say) gets the visit only: no client card to load or open
 const meta=useMeta();const {user}=useAuth();const toast=useToast();const canPt=meta.can('patients','view');
 const folder=!canPt&&(meta.can('consents','view')||meta.can('patientfiles','view'));const seeClient=canPt||folder;
 const canEdit=meta.can('appointments','edit');// a nurse only looks at the booking
 const nurse=user?.role==='nurse';const canInv=meta.can('invoices','view');const canImg=seeClient&&meta.can('patientfiles','view');const canSign=meta.can('consents','create');
 const [card,setCard]=useState<Card|null>(null);const [dlg,setDlg]=useState<''|'allergy'|'alerts'|'form'>('');const [cardTick,setCardTick]=useState(0);const [late,setLate]=useState(!!p.runningLate);const [menu,setMenu]=useState(false);const [price,setPrice]=useState<number|null>(null);
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[onClose]);
 useEffect(()=>{if(!seeClient){setCard(null);return;}let live=true;api<Card>(`/modules/patients/card?name=${encodeURIComponent(String(p.patientId||name))}`).catch(()=>api<Card>(`/modules/patients/card?name=${encodeURIComponent(name)}`)).then(c=>{if(live)setCard(c);}).catch(()=>{if(live)setCard(null);});return()=>{live=false;};},[seeClient,cardTick,name,p.patientId]);
 useEffect(()=>{let live=true;if(!p.service){setPrice(null);return;}api<any>(`/modules/services?q=${encodeURIComponent(String(p.service))}&limit=20`).then(d=>{const s=(d.data||[]).find((x:any)=>lc(x.payload.name)===lc(p.service));if(live)setPrice(s?Number(s.payload.price||0):null);}).catch(()=>{});return()=>{live=false;};},[p.service]);
 const act=(k:string)=>{const a=res.actions.find(x=>x.key===k&&x.scope==='row');return a&&(!a.from||a.from.includes(st))&&allowed(a)?a:null;};
 const day=String(p.dateTime||'').slice(0,10);const d=new Date(day+'T00:00');
 const sameDay=useMemo(()=>(card?.appointments||[]).filter(a=>String(a.dateTime||'').slice(0,10)===day&&!['cancelled','no_show'].includes(a.status)).sort((a,b)=>String(a.dateTime).localeCompare(String(b.dateTime))),[card,day]);
 const services=sameDay.length?sameDay:[{id:row.id,...p,status:st}];
 const inv=(card?.invoices||[]).find(i=>String(i.appointment||'')===row.id&&!['cancelled'].includes(i.status));
 const total=inv?Number(inv.total||inv.grandTotal||0):price??0;
 const paid=inv?Number(inv.paid||inv.amountPaid||0):0;
 const pt=card?.patient||{};
 // the client's signed consent forms and photos, for the sections below
 const [forms,setForms]=useState<any[]|null>(null);
 useEffect(()=>{if(!seeClient||!pt.id){setForms(null);return;}let live=true;api<{forms:any[]}>(`/modules/patients/${encodeURIComponent(String(pt.id))}/consent-forms`).then(r=>{if(live)setForms(r.forms);}).catch(()=>{if(live)setForms(null);});return()=>{live=false;};},[seeClient,pt.id,cardTick]);
 const imgs=useClientImages(canImg&&pt.id?String(pt.id):'');
 const openCard=(tab?:CardTab,form?:string)=>onCard({tab,form,id:pt.id?String(pt.id):undefined});
 const packs=card?.customerpackages;const live=(packs||[]).filter(c=>!packDone(c));
 const signForm=canSign&&!['cancelled','no_show'].includes(st)?()=>{window.location.href=`/consent-form?appointment=${encodeURIComponent(row.id)}`;}:undefined;
 const link='flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-slate-50';
 const clinical=<>
  <Section icon={<FileSignature size={17}/>} label='Consent forms' count={forms?.length||0} defaultOpen={nurse||folder} onAdd={signForm} addLabel='Fill in a consent form'>
   {forms===null?'Loading…':!forms.length?<p>No consent forms yet.{signForm?' Press + to fill one in with the client.':''}</p>
   :<ul className='-mx-2 space-y-0.5'>{forms.slice(0,5).map(f=><li key={f.id}><button type='button' onClick={()=>openCard('consentforms',f.id)} className={link}>
     <span className='min-w-0 flex-1'><span className='block truncate font-medium text-slate-800'>{dmy(f.createdAt)}{f.data?.doctor?` · ${f.data.doctor}`:''}</span>{(f.data?.categories||[]).length?<span className='block truncate text-[12px] text-slate-500'>{f.data.categories.join(', ')}</span>:null}</span>
     <span className='shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[11.5px] font-semibold text-emerald-700'>{f.status==='granted'?'Signed':pretty(f.status)}</span><ChevronRight size={14} className='shrink-0 text-slate-400'/></button></li>)}
    {forms.length>5&&<li><button type='button' onClick={()=>openCard('consentforms')} className='px-2 py-1 text-[12.5px] font-medium text-[#1976D2] hover:underline'>All {forms.length} forms</button></li>}</ul>}
  </Section>
  {canImg&&<Section icon={<Images size={17}/>} label='Images' count={imgs.data?.photos.length||0} defaultOpen={nurse||folder} onAdd={()=>openCard('images')} addLabel={imgs.data?.canAdd?'Take or add photos':'Open images'}>
   {imgs.error?<p className='text-red-600'>{imgs.error}</p>:!imgs.data?'Loading…':<>
    {!imgs.data.consent&&<p className='mb-2 flex items-center gap-1.5 text-[12.5px] text-amber-700'><ShieldAlert size={14} className='shrink-0'/>No photo consent recorded yet.</p>}
    {!imgs.data.photos.length?<p>No photos yet.{imgs.data.canAdd?' Press + to take or add one.':''}</p>
    :<button type='button' onClick={()=>openCard('images')} aria-label={`Open all ${imgs.data.photos.length} photos`} className='grid w-full grid-cols-3 gap-1.5'>
      {imgs.data.photos.slice(0,6).map((ph,i)=><span key={ph.id} className='relative block aspect-square overflow-hidden rounded-lg bg-slate-100'><img src={photoUrl(ph.id)} alt={[ph.category,ph.treatment].filter(Boolean).join(' · ')||'Client photo'} loading='lazy' className='h-full w-full object-cover'/>
       {i===5&&imgs.data!.photos.length>6&&<span className='absolute inset-0 grid place-items-center bg-slate-900/55 text-[13px] font-semibold text-white'>+{imgs.data!.photos.length-6}</span>}</span>)}</button>}</>}
  </Section>}
  {packs!==null&&<Section icon={<Package size={17}/>} label='Packages' count={live.length} defaultOpen={nurse||folder} onAdd={()=>openCard('packages')} addLabel='Open packages'>
   {!card?'Loading…':!live.length?<p>No active packages.{(packs||[]).length?` ${(packs||[]).length} finished or expired.`:''}</p>
   :<ul className='-mx-2 space-y-0.5'>{live.slice(0,5).map(c=>{const k=packCount(c);return <li key={c.id}><button type='button' onClick={()=>openCard('packages')} className={link}>
     <span className='min-w-0 flex-1'><span className='block truncate font-medium text-slate-800'>{c.package||c.packageName||'Package'}</span><span className='block text-[12px] text-slate-500'>{k.used} of {k.tot} sessions done · {k.left} left{c.expiryDate?(k.late?' · Expired':` · until ${dmy(c.expiryDate)}`):''}</span></span>
     <ChevronRight size={14} className='shrink-0 text-slate-400'/></button></li>;})}
    {live.length>5&&<li><button type='button' onClick={()=>openCard('packages')} className='px-2 py-1 text-[12.5px] font-medium text-[#1976D2] hover:underline'>All {live.length} packages</button></li>}</ul>}
  </Section>}
 </>;
 // the same three on a phone, where the client overview column is hidden
 const quick=[{tab:'consentforms' as const,label:'Consent forms',icon:<FileSignature size={16}/>,n:forms?.length,on:true},{tab:'images' as const,label:'Images',icon:<Images size={16}/>,n:imgs.data?.photos.length,on:canImg},{tab:'packages' as const,label:'Packages',icon:<Package size={16}/>,n:live.length,on:packs!==null}].filter(q=>q.on);
 const allergies=String(pt.allergies||'').trim();const alerts=String(pt.alerts||'').trim();
 const ended=st==='cancelled';const missed=st==='no_show';
 // doctors, admins and staff move the booking to any step, back as well as forward; the server runs each step's own work
 const may=(k:string)=>{const a=res.actions.find(x=>x.key===k&&x.scope==='row');return !!a&&allowed(a);};
 const canStatus=may('set_status')&&!ended,canLate=may('running_late');
 const setStatus=async(to:string)=>{if(moving)return;setMoving(to);
  try{const x:any=await api(`/modules/appointments/${row.id}/actions/set_status`,{method:'POST',body:JSON.stringify({status:to})});setSt(x?.record?.status||to);toast.push('ok',x?.message||'Status changed.');onChanged?.();}
  catch(e:any){toast.push('err',e?.message||'Could not change the status.');}finally{setMoving('');}};
 const STEPS:{key:string;label:string;icon:React.ReactNode;on:boolean;to:string}[]=[
  {key:'waiting',label:'Waiting',icon:<Clock size={15}/>,on:['pending','confirmed','rescheduled'].includes(st),to:'confirmed'},
  {key:'arrived',label:'Arrived',icon:<House size={15}/>,on:st==='checked_in',to:'checked_in'},
  {key:'complete',label:'Complete',icon:<CheckCircle2 size={15} className='text-emerald-400'/>,on:['completed','follow_up'].includes(st),to:'completed'},
  {key:'theatre',label:'In Theatre',icon:<Stethoscope size={15}/>,on:st==='in_progress',to:'in_progress'}];
 // a new booking still shows as Waiting; pressing it confirms the booking, as before
 const pressable=(s:typeof STEPS[number])=>!s.on||(s.key==='waiting'&&st!=='confirmed');
 const label=missed?'No Show':ended?pretty(st):STEPS.find(s=>s.on)?.label||pretty(st);
 const toggleLate=async()=>{const v=!late;setLate(v);try{await api(`/modules/appointments/${row.id}/actions/running_late`,{method:'POST',body:JSON.stringify({late:v})});onChanged?.();}catch(e:any){setLate(!v);toast.push('err',e?.message||'Could not change Running Late.');}};
 const stepBtn=(s:typeof STEPS[number],icon=true)=><button key={s.key} type='button' aria-pressed={s.on} disabled={busy||!!moving||!canStatus||!pressable(s)} onClick={()=>setStatus(s.to)} className={`${pill(s.on)} disabled:cursor-default ${!canStatus&&!s.on?'opacity-60':''} ${moving===s.to?'animate-pulse':''}`}>{icon&&s.icon}{s.label}</button>;
 const cancel=act('cancel'),resched=act('reschedule'),print=act('print'),checkout=act('checkout');
 const go=(fn:()=>void)=>()=>{setMenu(false);fn();};
 const pill=(on:boolean)=>`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-[14px] font-medium transition ${on?'bg-[#E5508A] text-white':'text-white/90 hover:bg-white/10'}`;

 return <div className='fixed inset-0 z-[65] flex justify-end bg-slate-900/25' onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div role='dialog' aria-modal='true' aria-label={`Appointment — ${name}`} className='flex h-full w-full max-w-[860px] overflow-hidden bg-white shadow-[-12px_0_40px_rgba(15,23,42,.18)]'>
   <aside className='hidden w-[300px] shrink-0 flex-col border-r border-slate-200 bg-white md:flex'>
    <div className='flex items-center gap-3 px-5 pb-2 pt-4'><button type='button' onClick={onClose} aria-label='Close' className='text-slate-500 hover:text-slate-800'><X size={18}/></button><span className='text-[12px] font-semibold uppercase tracking-[.14em] text-slate-500'>Client overview</span>{seeClient&&<button type='button' onClick={()=>openCard()} aria-label='Open client card' title='Open client card' className='ml-auto text-slate-500 hover:text-slate-800'><Maximize2 size={16}/></button>}</div>
    <div className='min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-5'>
     <div className='flex items-center gap-3 px-1 pt-2'>{seeClient?<button type='button' onClick={()=>openCard()} className='grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#2F5D50] text-[17px] font-semibold text-white'>{initials(name)}</button>:<span className='grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#2F5D50] text-[17px] font-semibold text-white'>{initials(name)}</span>}<div className='min-w-0'>{seeClient?<button type='button' onClick={()=>openCard()} className='block max-w-full truncate text-left text-[20px] font-semibold text-slate-900 hover:underline'>{name}</button>:<p className='truncate text-[20px] font-semibold text-slate-900'>{name}</p>}{pt.vip&&<VipBadge reason={pt.vipReason}/>}{canPt&&<p className='mt-0.5 flex items-center gap-1.5 text-[12px] text-slate-500'><ClipboardList size={13}/>{card?.appointments?.length??'—'}</p>}</div></div>
     {pt.patientCode&&<span className='ml-1 inline-flex items-center gap-1.5 rounded-full bg-[#E8F5FC] px-3 py-1 text-[12px] font-medium text-[#1E6FB8]'><Check size={12}/>{pt.patientCode}</span>}
     {!folder&&<div className='space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3'>
      <div className='flex items-center gap-3'><span className='grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500'><Phone size={15}/></span><div className='min-w-0'><p className='text-[11px] text-slate-500'>Phone</p>{ct.phone?<a href={`tel:${ct.phone}`} className='block truncate text-[13.5px] font-semibold text-slate-800 hover:underline'>{ct.phone}</a>:<p className='text-[13px] text-slate-400'>No phone</p>}</div></div>
      <div className='flex items-center gap-3'><span className='grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500'><Mail size={15}/></span><div className='min-w-0'><p className='text-[11px] text-slate-500'>Email</p>{ct.email?<a href={`mailto:${ct.email}`} className='block truncate text-[13.5px] font-semibold text-slate-800 hover:underline'>{ct.email}</a>:<p className='text-[13px] text-slate-400'>No email</p>}</div></div>
     </div>}
     {!seeClient&&<p className='rounded-xl border border-slate-200 bg-white px-4 py-3 text-[13px] leading-relaxed text-slate-600'>Your role cannot open client records, so billing, forms, alerts, notes and allergies are not shown here. The phone and email above come from the booking.</p>}
     {folder&&clinical}
     {canPt&&<>
     {nurse&&clinical}
     {canInv&&<Section icon={<ReceiptText size={17}/>} label='Billing Info' count={card?.invoices?.length||0} onAdd={checkout?onCheckout:undefined}>{(card?.invoices||[]).length?<ul className='space-y-1.5'>{card!.invoices!.slice(0,6).map(i=><li key={i.id} className='flex justify-between gap-2'><span className='truncate'>{i.invoiceNo||'Invoice'} · {pretty(i.status)}</span><b className='text-slate-800'>{money(i.total||i.grandTotal)}</b></li>)}</ul>:'No invoices yet.'}</Section>}
     <Section icon={<ShieldCheck size={17}/>} label='Insurance'>{pt.insurance||'No insurance details on file.'}</Section>
     <Section icon={<FileText size={17}/>} label='Forms' count={card?.encounters?.length||0} onAdd={pt.id?()=>setDlg('form'):onCard}>{(card?.encounters||[]).length?<ul className='space-y-1.5'>{card!.encounters!.slice(0,6).map(e=><li key={e.id} className='truncate'>{e.title||e.diagnosis||e.chiefComplaint||'Consultation'} · {pretty(e.status)}</li>)}</ul>:'No forms completed.'}</Section>
     {!nurse&&clinical}
     <Section icon={<AlertTriangle size={17}/>} label='Alerts' count={alerts?alerts.split(/\n/).filter(Boolean).length:0} onAdd={pt.id?()=>setDlg('alerts'):onCard}>{alerts?<ul className='space-y-1'>{alerts.split(/\n/).filter(Boolean).map((a,k)=><li key={k}>{a}</li>)}</ul>:'No active alerts.'}</Section>
     <Section icon={<NotebookPen size={17}/>} label='Notes' count={card?.notes?.length||0} onAdd={onCard}>{(card?.notes||[]).length?<ul className='space-y-1.5'>{card!.notes.slice(0,5).map((n:any,i:number)=><li key={i}>{n.text}<span className='block text-[11px] text-slate-400'>{n.by}</span></li>)}</ul>:'No notes yet.'}</Section>
     <Section icon={<span className='text-[15px] font-bold'>⚕</span>} label='Allergies' count={allergies&&!/none/i.test(allergies)?allergies.split(/\n/).filter(Boolean).length:0} onAdd={pt.id?()=>setDlg('allergy'):onCard}>{allergies?<ul className='space-y-1'>{allergies.split(/\n/).filter(Boolean).map((a,k)=><li key={k}>{a}</li>)}</ul>:'None known.'}</Section>
     </>}
     {dlg==='form'&&<AddFormPopover patient={pt} className='fixed left-[330px] top-1/3' onClose={()=>setDlg('')} onSaved={()=>setCardTick(t=>t+1)}/>}
    </div>
   </aside>
   <section className='flex min-w-0 flex-1 flex-col'>
    <header className='bg-[#141B34] px-6 pb-5 pt-5 text-white'>
     <div className='flex items-start gap-4'>
      <button type='button' onClick={onClose} aria-label='Close' className='md:hidden text-white/80'><X size={18}/></button>
      <div className='border-r border-white/15 pr-4 text-center leading-none'><p className='text-[11px] font-semibold uppercase tracking-wider text-white/60'>{d.toLocaleDateString('en-GB',{month:'short'})}</p><p className='mt-1 text-[30px] font-bold'>{String(d.getDate()).padStart(2,'0')}</p></div>
      <div className='min-w-0 flex-1'><p className='text-[17px] font-semibold'>{d.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</p><p className='mt-1 text-[13px] text-white/70'>{t12(String(p.dateTime))} · Appointment{late?' · Running late':''}</p></div>
      <span className='inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white px-3 py-1 text-[12.5px] font-semibold text-slate-800'><span className={`h-2 w-2 rounded-full ${ended||missed?'bg-red-500':'bg-[#E5508A]'}`}/>{label}</span>
      {canEdit&&<button type='button' onClick={onEdit} aria-label='Edit appointment' title='Edit appointment' className='grid h-8 w-8 place-items-center rounded-full border border-white/25 text-white/85 hover:bg-white/10'><History size={15}/></button>}
     </div>
     {ended?<p className='mt-4 rounded-lg bg-white/10 px-4 py-3 text-[14px]'>{pretty(st)}{p.cancelReason?` — ${p.cancelReason}`:''}</p>:<>
      <div className='mt-4 flex flex-wrap gap-1 rounded-lg bg-white/[.06] p-1.5'>
       {STEPS.slice(0,3).map(s=>stepBtn(s))}
       <button type='button' onClick={toggleLate} aria-pressed={late} disabled={busy||!canLate} className={`${pill(late)} disabled:cursor-default ${!canLate&&!late?'opacity-60':''}`}>Running Late</button>
       {stepBtn(STEPS[3],false)}
      </div>
      <div className='mt-3 flex flex-wrap items-center gap-2'>
       <button type='button' aria-pressed={missed} disabled={busy||!!moving||!canStatus||missed} onClick={()=>setStatus('no_show')} className={`rounded-md border border-[#E5508A] px-3.5 py-2 text-[14px] font-medium disabled:cursor-default ${missed?'bg-[#E5508A] text-white':'text-[#FF7BAA] hover:bg-[#E5508A]/10 disabled:opacity-50'} ${moving==='no_show'?'animate-pulse':''}`}>No Show</button>
       <button type='button' onClick={()=>{window.location.href=`/consent-form?appointment=${encodeURIComponent(row.id)}`;}} className='rounded-md px-3.5 py-2 text-[14px] font-medium text-white underline-offset-4 hover:bg-white/10 hover:underline'>Consent form</button>
      </div></>}
    </header>
    <div className='min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5'>
     {seeClient&&!!quick.length&&<div className='grid grid-cols-3 gap-2 md:hidden'>{quick.map(q=><button key={q.tab} type='button' onClick={()=>openCard(q.tab)} className='flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-50'>{q.icon}<span className='text-center leading-tight'>{q.label}</span>{q.n!=null&&<span className='text-[11.5px] font-medium text-slate-500'>{q.n}</span>}</button>)}</div>}
     <div><div className='mb-3 flex items-center justify-between'><p className='text-[12px] font-semibold uppercase tracking-[.14em] text-slate-500'>Services</p>{canEdit&&<button type='button' onClick={onEdit} aria-label='Edit services' className='text-slate-500 hover:text-slate-800'><Pencil size={16}/></button>}</div>
      <div className='space-y-2.5'>{services.map((s:any,i:number)=><div key={s.id} className='rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm' style={{borderLeft:`3px solid ${COLORS[i%COLORS.length]}`}}>
       <p className='flex flex-wrap items-center gap-2 text-[14.5px] font-semibold text-slate-800'>{s.service||'Consultation'}{s.id===row.id&&<span className='rounded bg-slate-100 px-2 py-0.5 text-[11.5px] font-medium text-slate-600'>This appointment</span>}</p>
       <p className='mt-0.5 text-[12.5px] text-slate-500'>{T12(String(s.dateTime))} · {s.duration||30}min · {s.doctor||'—'}</p></div>)}</div></div>
     <div><div className='mb-3 flex items-center justify-between'><p className='text-[14px] font-semibold text-slate-700'>Participants</p>{canEdit&&<button type='button' onClick={onEdit} className='inline-flex items-center gap-1.5 text-[13px] text-slate-600 hover:text-slate-900'><Pencil size={14}/> Edit</button>}</div>
      <div className='flex flex-wrap gap-2'>{[...new Set(services.map((s:any)=>String(s.doctor||'')).filter(Boolean))].map(doc=><span key={doc} className='inline-flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[13.5px] font-semibold text-slate-800'><span className='grid h-7 w-7 place-items-center rounded-full bg-[#E8F1FC] text-[11px] font-bold text-[#1976D2]'>{initials(doc)}</span>{doc}</span>)}</div></div>
     {canInv&&<div><div className='mb-3 flex items-center justify-between'><p className='text-[12px] font-semibold uppercase tracking-[.14em] text-slate-500'>Payments</p>{checkout&&<button type='button' onClick={onCheckout} className='rounded-full border border-slate-200 px-3.5 py-1.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50'>Take payment</button>}</div>
      {inv?<div className='rounded-lg border border-slate-200 px-4 py-3 text-[13.5px]'><div className='flex justify-between'><span>{inv.invoiceNo||'Invoice'} · {pretty(inv.status)}</span><b>{money(total)}</b></div><div className='mt-1 flex justify-between text-slate-500'><span>Paid</span><span>{money(paid)}</span></div></div>:<p className='text-[13px] text-slate-500'>No payments taken for this appointment yet.</p>}</div>}
    </div>
    <footer className='border-t border-slate-200 bg-white px-5 py-3'>
     <div className='mb-3 flex items-center justify-between'><span className='text-[15px] font-semibold text-slate-800'>Total</span><b className='text-[15px] text-slate-900'>{money(total)}</b></div>
     <div className='grid grid-cols-2 gap-3'>
      <div className='relative'><button type='button' aria-haspopup='menu' aria-expanded={menu} onClick={()=>setMenu(m=>!m)} className='flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 py-3 text-[15px] font-semibold text-slate-800 hover:bg-slate-50'>Actions <ChevronDown size={16}/></button>
       {menu&&<div role='menu' className='absolute bottom-full left-0 z-10 mb-2 w-full overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl'>
        {canEdit&&<button type='button' role='menuitem' onClick={go(onEdit)} className='flex w-full items-center gap-2.5 px-4 py-2 text-left text-[14px] hover:bg-slate-50'><Pencil size={15}/> Edit appointment</button>}
        {resched&&<button type='button' role='menuitem' onClick={go(()=>onAction(resched))} className='flex w-full items-center gap-2.5 px-4 py-2 text-left text-[14px] hover:bg-slate-50'><CalendarClock size={15}/> Reschedule</button>}
        {onRebook&&<button type='button' role='menuitem' onClick={go(onRebook)} className='flex w-full items-center gap-2.5 px-4 py-2 text-left text-[14px] hover:bg-slate-50'><CalendarPlus size={15}/> Rebook</button>}
        {seeClient&&<button type='button' role='menuitem' onClick={go(()=>openCard())} className='flex w-full items-center gap-2.5 px-4 py-2 text-left text-[14px] hover:bg-slate-50'><ClipboardList size={15}/> Client card</button>}
        {onRx&&<button type='button' role='menuitem' onClick={go(onRx)} className='flex w-full items-center gap-2.5 px-4 py-2 text-left text-[14px] hover:bg-slate-50'><span className='w-[15px] text-[12px] font-extrabold italic'>Rx</span> Write prescription</button>}
        {print&&<button type='button' role='menuitem' onClick={go(()=>onAction(print))} className='flex w-full items-center gap-2.5 px-4 py-2 text-left text-[14px] hover:bg-slate-50'><Printer size={15}/> {print.label}</button>}
        {canStatus&&!missed&&<button type='button' role='menuitem' onClick={go(()=>setStatus('no_show'))} className='flex w-full items-center gap-2.5 px-4 py-2 text-left text-[14px] hover:bg-slate-50'><UserX size={15}/> Mark as no show</button>}
        {cancel&&<button type='button' role='menuitem' onClick={go(()=>onAction(cancel))} className='flex w-full items-center gap-2.5 border-t border-slate-100 px-4 py-2 text-left text-[14px] text-red-600 hover:bg-red-50'><XCircle size={15}/> Cancel appointment</button>}
       </div>}</div>
      <button type='button' disabled={busy||!checkout} onClick={onCheckout} className='flex items-center justify-center gap-2 rounded-lg bg-[#5BB8D9] py-3 text-[15px] font-semibold text-white hover:bg-[#3FA6CC] disabled:opacity-60'>{busy?<CreditCard size={17}/>:<ShoppingCart size={17}/>}{busy?'Working…':'Checkout'}</button>
     </div>
    </footer>
   </section>
  {dlg==='allergy'&&<AddAllergyDialog patient={pt} when={`${d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})} · ${T12(String(p.dateTime))}`} onClose={()=>setDlg('')} onSaved={()=>setCardTick(t=>t+1)}/>}
  {dlg==='alerts'&&<ClientAlertsDialog patient={pt} onClose={()=>setDlg('')} onSaved={()=>setCardTick(t=>t+1)}/>}
  </div>
 </div>;
}
