'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {Printer,Users,UserPlus,Stethoscope,Pill,Wallet,HandCoins} from 'lucide-react';
import Shell from '@/components/Shell';
import {api} from '@/lib/api';
import {useAuth} from '@/components/AuthProvider';
import {fmtDate,money,pretty} from '@/lib/format';

type Rep={doctor:string;designation:string;qualifications:string;period:string;from:string;to:string;joined:string;days:number;
 patients:{seen:number;newPatients:number;returning:number;assigned:number};
 visits:{total:number;appointmentsDone:number;cancelled:number;noShow:number;upcoming:number;prescriptions:number};
 services:{name:string;times:number;value:number}[];treatments:{total:number;completed:number;inProgress:number;planned:number;sessionsDone:number};
 sold:{invoices:number;billed:number;collected:number;outstanding:number;byType:{type:string;count:number;amount:number}[];topItems:{name:string;type:string;qty:number;amount:number}[]};
 medicines:{name:string;n:number}[];months:{month:string;visits:number}[]};
const PERIODS:[string,string][]=[['all','Since joining'],['year','This year'],['month','This month'],['30d','Last 30 days']];
const TYPE:Record<string,string>={service:'Services',package:'Packages',product:'Products',charge:'Other charges'};
const monthName=(m:string)=>new Date(m+'-01T00:00').toLocaleDateString('en-GB',{month:'short',year:'2-digit'});
const dur=(d:number)=>d>=365?`${Math.floor(d/365)} yr ${Math.floor(d%365/30)} mo`:d>=60?`${Math.floor(d/30)} months`:`${d} day${d===1?'':'s'}`;

function Bars({rows,fmt}:{rows:{label:string;v:number;note?:string}[];fmt?:(n:number)=>string}){
 const max=Math.max(1,...rows.map(r=>r.v));
 return <ul className='space-y-2.5'>{rows.map(r=><li key={r.label} className='text-sm'>
  <div className='flex justify-between gap-3 mb-1'><span className='truncate'>{r.label}</span><span className='tabular-nums text-muted shrink-0'>{fmt?fmt(r.v):r.v}{r.note?` · ${r.note}`:''}</span></div>
  <div className='h-1.5 rounded-full bg-slate-100'><div className='h-1.5 rounded-full bg-gold' style={{width:`${r.v/max*100}%`}}/></div></li>)}</ul>;
}
const Card=({title,hint,children}:{title:string;hint?:string;children:React.ReactNode})=><section className='bg-white rounded-2xl border border-slate-100 p-5 break-inside-avoid'><h3 className='font-semibold'>{title}</h3>{hint&&<p className='text-[12px] text-muted mt-0.5'>{hint}</p>}<div className='mt-3'>{children}</div></section>;
const None=({t}:{t:string})=><p className='text-sm text-muted'>{t}</p>;

export default function DoctorReport(){
 const {user}=useAuth();const isDoc=user?.role==='doctor';
 const [docName,setDocName]=useState('');const [doctors,setDoctors]=useState<string[]>([]);const [period,setPeriod]=useState('all');
 const [r,setR]=useState<Rep|null>(null);const [err,setErr]=useState('');
 const who=isDoc?'':docName?`&doctor=${encodeURIComponent(docName)}`:'';
 useEffect(()=>{if(user&&!isDoc)api<{doctors:string[]}>('/doctor/doctors').then(x=>{setDoctors(x.doctors);setDocName(d=>d||x.doctors[0]||'');}).catch(()=>{});},[user,isDoc]);
 useEffect(()=>{if(!user||(!isDoc&&!docName))return;setR(null);setErr('');api<Rep>(`/doctor/report?period=${period}${who}`).then(setR).catch(e=>setErr(e.message));},[user,isDoc,docName,period,who]);
 const home=isDoc?'/dashboard':'/doctor';
 const tile=(l:string,v:string|number,c:string,I:any)=><div key={l} className='bg-white rounded-xl border border-slate-100 px-4 py-3 flex items-center gap-3'><span className='w-9 h-9 rounded-lg grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={16}/></span><span className='min-w-0'><span className='block text-xl font-semibold leading-none tabular-nums truncate'>{v}</span><span className='block text-[11.5px] text-muted mt-1'>{l}</span></span></div>;
 const maxM=Math.max(1,...(r?.months||[]).map(m=>m.visits));
 return <Shell title={isDoc?'Dashboard':'Doctor portal'}>
  <div className='no-print flex flex-wrap items-center justify-between gap-3 mb-4'>
   <div className='inline-flex rounded-full bg-slate-100 p-1' role='tablist'><Link href={home} className='px-4 py-1.5 rounded-full text-[13px] text-muted'>Today</Link><span role='tab' aria-selected className='px-4 py-1.5 rounded-full text-[13px] bg-white shadow-sm font-semibold'>My report</span></div>
   <div className='flex flex-wrap items-center gap-2'>
    {!isDoc&&<select aria-label='Doctor' className='field !w-auto' value={docName} onChange={e=>setDocName(e.target.value)}>{doctors.map(d=><option key={d}>{d}</option>)}</select>}
    <button className='btn-outline' onClick={()=>window.print()}><Printer size={14}/> Print</button></div></div>

  <div className='no-print flex flex-wrap gap-2 mb-5' role='group' aria-label='Period'>{PERIODS.map(([k,l])=><button key={k} onClick={()=>setPeriod(k)} aria-pressed={period===k} className={`rounded-full px-4 py-1.5 text-sm transition ${period===k?'bg-teal text-white shadow-sm':'bg-slate-100 text-ink hover:bg-slate-200'}`}>{l}</button>)}</div>

  {err&&<p role='alert' className='text-sm text-red-600 bg-red-50 rounded-lg p-3 mb-4'>{err}</p>}
  {!r?<div className='grid gap-4'><div className='h-28 rounded-2xl bg-slate-100 animate-pulse'/><div className='h-64 rounded-2xl bg-slate-100 animate-pulse'/></div>:<div id='report-print' className='space-y-5'>
   <section className='rounded-2xl bg-teal text-white p-5 flex flex-wrap items-center gap-4'>
    <span className='w-14 h-14 rounded-full bg-white/15 grid place-items-center text-2xl font-semibold'>{r.doctor.replace(/^(dr\.?|md\.?)\s+/i,'')[0]}</span>
    <div className='min-w-0 flex-1'><h2 className='text-xl font-semibold truncate'>{r.doctor}</h2><p className='text-sm text-white/70 truncate'>{[r.designation,r.qualifications].filter(Boolean).join(' · ')||'Doctor'}</p></div>
    <div className='text-right'><p className='text-[11px] tracking-[.14em] font-semibold text-gold'>WITH THE CLINIC SINCE</p><p className='font-semibold'>{fmtDate(r.joined)}</p><p className='text-[12px] text-white/70'>{dur(r.days)} · report {fmtDate(r.from)} – {fmtDate(r.to)}</p></div></section>

   <div className='grid grid-cols-2 lg:grid-cols-6 gap-2.5'>{[tile('Patients seen',r.patients.seen,'#17343B',Users),tile('New patients',r.patients.newPatients,'#6B46C1',UserPlus),tile('Visits',r.visits.total,'#2F855A',Stethoscope),tile('Prescriptions',r.visits.prescriptions,'#B7791F',Pill),tile('Sold to my patients',money(r.sold.billed),'#1F6F8B',Wallet),tile('Collected',money(r.sold.collected),'#2F855A',HandCoins)]}</div>

   <div className='grid lg:grid-cols-2 gap-5'>
    <Card title='Patients' hint='People you saw in this period'>
     <dl className='grid grid-cols-2 gap-x-6 gap-y-3 text-sm'>{([['Patients under me now',r.patients.assigned],['Came back (2+ visits)',r.patients.returning],['Bookings completed',r.visits.appointmentsDone],['Upcoming bookings',r.visits.upcoming],['Cancelled',r.visits.cancelled],['No-show',r.visits.noShow]] as [string,number][]).map(([l,v])=><div key={l} className='flex justify-between gap-3 border-b border-slate-100 pb-1.5'><dt className='text-muted'>{l}</dt><dd className='font-semibold tabular-nums'>{v}</dd></div>)}</dl></Card>

    <Card title='Visits by month'>{r.months.length===0?<None t='No visit in this period.'/>:<div className='flex items-end gap-2 h-36'>{r.months.map(m=><div key={m.month} className='flex-1 min-w-0 max-w-[72px] flex flex-col items-center justify-end h-full'><span className='text-[11px] tabular-nums mb-1'>{m.visits}</span><div className='w-full rounded-t-md bg-teal/80' style={{height:`${Math.max(4,m.visits/maxM*100)}%`}}/><span className='text-[10.5px] text-muted mt-1 whitespace-nowrap'>{monthName(m.month)}</span></div>)}</div>}</Card>

    <Card title='Services done' hint='Completed bookings, with the catalogue price'>{r.services.length===0?<None t='No completed service yet.'/>
     :<Bars rows={r.services.map(s=>({label:s.name,v:s.times,note:s.value?money(s.value):''}))} fmt={n=>`${n}×`}/>}</Card>

    <Card title='Treatment plans'>
     <dl className='grid grid-cols-2 gap-x-6 gap-y-3 text-sm'>{([['Plans made',r.treatments.total],['Completed',r.treatments.completed],['In progress',r.treatments.inProgress],['Planned',r.treatments.planned],['Sessions done',r.treatments.sessionsDone]] as [string,number][]).map(([l,v])=><div key={l} className='flex justify-between gap-3 border-b border-slate-100 pb-1.5'><dt className='text-muted'>{l}</dt><dd className='font-semibold tabular-nums'>{v}</dd></div>)}</dl></Card>

    <Card title='Sold to my patients' hint={`${r.sold.invoices} invoice${r.sold.invoices===1?'':'s'} · billed ${money(r.sold.billed)} · collected ${money(r.sold.collected)} · still due ${money(r.sold.outstanding)}`}>
     {r.sold.byType.length===0?<None t='Nothing billed to your patients in this period.'/>:<Bars rows={r.sold.byType.map(t=>({label:TYPE[t.type]||pretty(t.type),v:t.amount,note:`${t.count} item${t.count===1?'':'s'}`}))} fmt={money}/>}</Card>

    <Card title='Top items sold' hint='Services, packages and products your patients bought'>
     {r.sold.topItems.length===0?<None t='No item yet.'/>:<table className='w-full text-sm'><thead><tr className='text-left text-[11px] text-muted'><th className='pb-1 font-medium'>Item</th><th className='pb-1 font-medium text-right'>Qty</th><th className='pb-1 font-medium text-right'>Amount</th></tr></thead><tbody>{r.sold.topItems.map(i=><tr key={i.type+i.name} className='border-t border-slate-100'><td className='py-1.5 pr-2'>{i.name}<span className='text-[11px] text-muted ml-1.5'>{TYPE[i.type]||i.type}</span></td><td className='py-1.5 text-right tabular-nums'>{i.qty}</td><td className='py-1.5 text-right tabular-nums'>{money(i.amount)}</td></tr>)}</tbody></table>}</Card>

    <Card title='Most prescribed medicines'>{r.medicines.length===0?<None t='No prescription in this period.'/>:<Bars rows={r.medicines.map(m=>({label:m.name,v:m.n}))} fmt={n=>`${n}×`}/>}</Card>
   </div>
   <p className='text-[12px] text-muted'>How we count: “Patients seen” are people with a visit or a completed booking. “Sold to my patients” is every invoice (not draft or cancelled) of your patients in the period, because an invoice does not record which doctor sold an item. Service values use the catalogue price after its discount.</p>
  </div>}
 </Shell>;
}
