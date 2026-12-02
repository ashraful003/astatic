'use client';
// Cash Register: open a drawer with a float, record cash put in or taken out, count and close it,
// explain a variance and approve the closing. Every step uses the clinic's register actions.
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {ArrowDownLeft,ArrowUpRight,Banknote,CalendarDays,CheckCircle2,ChevronLeft,ChevronRight,ChevronRight as Crumb,ClipboardCheck,History,Lock,Plus,Scale,Wallet,X} from 'lucide-react';
import {api} from '@/lib/api';
import {useAuth} from '../AuthProvider';
import {useMeta} from '@/lib/meta';
import {useToast} from '../ui';

type Session={id:string;status:string;register:string;openedBy?:string;openingFloat?:number;cashIn?:number;cashOut?:number;expected?:number;counted?:number;variance?:number;openedAt?:string;closedAt?:string;branch?:string;notes?:string;activity?:{at:string;by:string;action:string;note?:string}[]};
type Data={date:string;today:string;sessions:Session[];cashTaken:number;cashRefunded:number;cashPayments:number;registers:string[];branches:string[]};
type Dlg={kind:'open'|'cash_in'|'cash_out'|'close'|'submit_variance'|'approve_closing';s?:Session};
const n=(v:any)=>Number(v)||0;
const tk=(v:number)=>`${v<0?'-':''}৳${Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const ymd=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const shift=(s:string,k:number)=>{const d=new Date(s+'T00:00');d.setDate(d.getDate()+k);return ymd(d);};
const time=(s?:string)=>{if(!s)return '—';const d=new Date(s);return isNaN(+d)?s:d.toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});};
const who=(s?:string)=>String(s||'—').split('@')[0].replace(/[._]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const STATUS:Record<string,[string,string]>={open:['Open','bg-green-50 text-green-700 ring-green-200'],closed:['Closed','bg-slate-100 text-slate-700 ring-slate-200'],pending_review:['Variance in review','bg-amber-50 text-amber-800 ring-amber-200'],approved:['Approved','bg-[#EEF5FD] text-[#1E6FB8] ring-[#BFD9F5]']};
const FIN=['accountant','clinic_admin','branch_manager','super_admin'];
const FILTERS:[string,string][]=[['all','All'],['open','Open'],['closed','Closed'],['pending_review','In review'],['approved','Approved']];

export default function CashRegister(){
 const sp=useSearchParams();const {user}=useAuth();const meta=useMeta();const toast=useToast();
 const [date,setDate]=useState(()=>{const q=sp.get('date');return q&&/^\d{4}-\d{2}-\d{2}$/.test(q)?q:ymd(new Date());});
 const [d,setD]=useState<Data|null>(null);const [err,setErr]=useState('');const [f,setF]=useState('all');
 const [dlg,setDlg]=useState<Dlg|null>(null);const [form,setForm]=useState<Record<string,string>>({});const [busy,setBusy]=useState(false);const [fErr,setFErr]=useState('');const [hist,setHist]=useState('');
 const load=useCallback(async()=>{setErr('');try{setD(await api<Data>(`/system/cash-register?date=${date}`));}catch(e:any){setErr(e.message);setD(null);}},[date]);
 useEffect(()=>{load();window.history.replaceState(null,'',`${window.location.pathname}?date=${date}`);},[load,date]);
 useEffect(()=>{if(!dlg)return;const k=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!busy)setDlg(null);};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[dlg,busy]);
 const today=d?.today||ymd(new Date());const isToday=date===today;
 const canOpen=meta.can('cashsessions','create')||meta.can('cashsessions','edit');const canMove=meta.can('cashsessions','edit');const canApprove=FIN.includes(String(user?.role));
 const list=useMemo(()=>(d?.sessions||[]).filter(s=>f==='all'||s.status===f),[d,f]);
 const open=(d?.sessions||[]).filter(s=>s.status==='open');
 const tiles:[React.ReactNode,string,string,string][]=d?[
  [<Wallet key='a' size={17}/>,String(open.length),'Registers open now','bg-green-50 text-green-700'],
  [<Banknote key='b' size={17}/>,tk(open.reduce((s,x)=>s+n(x.expected),0)),'Cash expected in open drawers','bg-[#EEF3F8] text-[#3D5A80]'],
  [<ArrowDownLeft key='c' size={17}/>,tk(d.cashTaken),`Cash payments taken (${d.cashPayments})`,'bg-[#EEF3F8] text-[#3D5A80]'],
  [<Scale key='d' size={17}/>,tk((d.sessions||[]).filter(s=>s.status!=='open').reduce((s,x)=>s+n(x.variance),0)),'Variance on closed drawers','bg-amber-50 text-amber-700']]:[];
 const start=(kind:Dlg['kind'],s?:Session)=>{setFErr('');setDlg({kind,s});setForm(kind==='open'?{register:d?.registers[0]||'Front desk 1',openingFloat:'5000',branch:d?.branches[0]||''}:kind==='close'?{counted:String(n(s?.expected)),notes:''}:{});};
 const submit=async()=>{if(!dlg)return;setBusy(true);setFErr('');
  try{const body:Record<string,any>={...form};for(const k of ['openingFloat','amount','counted'])if(k in body)body[k]=Number(body[k]);
   const url=dlg.kind==='open'?'/modules/cashsessions/actions/open':`/modules/cashsessions/${dlg.s!.id}/actions/${dlg.kind}`;
   const r:any=await api(url,{method:'POST',body:JSON.stringify(body)});setDlg(null);toast.push('ok',r?.message||'Saved');if(dlg.kind==='open'&&!isToday)setDate(today);await load();}
  catch(e:any){setFErr(e.message);}finally{setBusy(false);}};
 const field='h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-[14.5px] outline-none focus:border-[#1976D2] focus:ring-2 focus:ring-[#1976D2]/15';
 const exp=n(dlg?.s?.expected);const varPrev=dlg?.kind==='close'?Math.round((n(form.counted)-exp)*100)/100:0;

 return <div className='mx-auto max-w-[1220px]'>
  <div className='mb-5 flex flex-wrap items-end gap-3'>
   <div><nav aria-label='Breadcrumb' className='flex items-center gap-1.5 text-[14px] text-slate-600'><Link href='/analytics' className='hover:text-[#1976D2]'>Reports</Link><Crumb size={14}/><Link href={`/eod/report?date=${date}`} className='hover:text-[#1976D2]'>End of Day</Link></nav><h2 className='mt-1 text-[30px] font-semibold text-slate-900'>Cash Register</h2></div>
   <div className='ml-auto flex flex-wrap items-center gap-2'>
    <Link href={`/eod/report?date=${date}`} className='inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[14.5px] font-medium text-slate-800 hover:bg-slate-50'><ClipboardCheck size={16}/> End of Day</Link>
    {canOpen&&<button type='button' onClick={()=>start('open')} className='inline-flex h-11 items-center gap-2 rounded-xl bg-[#1976D2] px-5 text-[15px] font-semibold text-white hover:brightness-110'><Plus size={17}/> Open register</button>}</div>
  </div>
  <div className='mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4'>
   <div className='flex flex-wrap gap-1.5' role='tablist' aria-label='Status'>{FILTERS.map(([k,l])=>{const c=k==='all'?(d?.sessions.length||0):(d?.sessions||[]).filter(s=>s.status===k).length;return <button key={k} type='button' role='tab' aria-selected={f===k} onClick={()=>setF(k)} className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[14px] font-medium ${f===k?'border-[#0F1E3D] bg-[#0F1E3D] text-white':'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>{l}<span className={`rounded-full px-1.5 text-[11.5px] ${f===k?'bg-white/20':'bg-slate-100 text-slate-500'}`}>{c}</span></button>;})}</div>
   <div className='ml-auto flex items-center gap-2'>
    <div className='flex items-center rounded-xl border border-slate-200 bg-white px-1'>
     <button type='button' aria-label='Previous day' onClick={()=>setDate(x=>shift(x,-1))} className='grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100'><ChevronLeft size={17}/></button>
     <label className='relative inline-flex h-11 cursor-pointer items-center gap-2 px-3 text-[14.5px] font-medium text-slate-800'><CalendarDays size={15} className='text-slate-500'/>{isToday?'Today':new Date(date+'T00:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'})}<input type='date' data-native aria-label='Choose day' max={today} value={date} onChange={e=>{if(e.target.value)setDate(e.target.value);}} className='absolute inset-0 cursor-pointer opacity-0'/></label>
     <button type='button' aria-label='Next day' disabled={date>=today} onClick={()=>setDate(x=>shift(x,1))} className='grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30'><ChevronRight size={17}/></button></div>
    {!isToday&&<button type='button' onClick={()=>setDate(today)} className='h-11 rounded-xl border border-slate-200 bg-white px-4 text-[14.5px] font-medium text-slate-700 hover:bg-slate-50'>Today</button>}</div>
  </div>
  {err&&<p role='alert' className='mb-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-700'>{err}</p>}
  {!d?(!err&&<div className='h-96 animate-pulse rounded-2xl bg-white'/>):<>
   <div className='mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>{tiles.map(([ic,v,l,c])=><div key={l} className='rounded-2xl border border-slate-200 bg-white px-5 py-5'><div className='flex items-center gap-3'><span className={`grid h-9 w-9 place-items-center rounded-full ${c}`}>{ic}</span><p className='text-[24px] font-semibold tabular-nums text-slate-900'>{v}</p></div><p className='mt-2 text-[14.5px] text-slate-600'>{l}</p></div>)}</div>
   {!list.length?<div className='rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center'><Wallet size={28} className='mx-auto text-slate-400'/><p className='mt-3 text-[16px] font-semibold text-slate-800'>{f==='all'?'No register was opened on this day.':'No registers with this status.'}</p><p className='mt-1 text-[14px] text-slate-500'>{isToday&&canOpen?'Open a register with the float in the drawer to start taking cash.':'Choose another day to see its registers.'}</p>{isToday&&canOpen&&f==='all'&&<button type='button' onClick={()=>start('open')} className='mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-[#1976D2] px-5 text-[14.5px] font-semibold text-white'><Plus size={16}/> Open register</button>}</div>
   :<ul className='grid gap-4 lg:grid-cols-2'>{list.map(s=>{const [sl,sc]=STATUS[s.status]||[s.status,'bg-slate-100 text-slate-700 ring-slate-200'];const sales=Math.round((n(s.expected)-n(s.openingFloat)-n(s.cashIn)+n(s.cashOut))*100)/100;const v=n(s.variance);
    return <li key={s.id} className='flex flex-col rounded-2xl border border-slate-200 bg-white'>
     <div className='flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4'><div className='min-w-0'><p className='text-[17px] font-semibold text-slate-900'>{s.register}</p><p className='mt-0.5 text-[13px] text-slate-500'>Opened by {who(s.openedBy)} · {time(s.openedAt)}{s.closedAt?` · closed ${time(s.closedAt)}`:''}{s.branch?` · ${s.branch}`:''}</p></div><span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ring-1 ${sc}`}>{sl}</span></div>
     <dl className='grid grid-cols-2 gap-x-6 gap-y-2.5 px-5 py-4 text-[14.5px] sm:grid-cols-3'>{([['Opening float',n(s.openingFloat)],['Cash sales',sales],['Cash in',n(s.cashIn)],['Cash out',-n(s.cashOut)],['Expected',n(s.expected)],...(s.status==='open'?[]:[['Counted',n(s.counted)]])] as [string,number][]).map(([k,x])=><div key={k}><dt className='text-[12.5px] text-slate-500'>{k}</dt><dd className={`font-semibold tabular-nums ${k==='Expected'?'text-[#1976D2]':x<0?'text-red-600':'text-slate-900'}`}>{tk(x)}</dd></div>)}</dl>
     {s.status!=='open'&&<div className={`mx-5 mb-4 flex items-center justify-between rounded-xl px-4 py-2.5 text-[14px] ${v===0?'bg-green-50 text-green-800':'bg-amber-50 text-amber-900'}`}><span className='inline-flex items-center gap-2 font-medium'>{v===0?<CheckCircle2 size={16}/>:<Scale size={16}/>}{v===0?'Drawer balanced':v>0?'Over by':'Short by'}</span>{v!==0&&<b className='tabular-nums'>{tk(Math.abs(v))}</b>}</div>}
     {s.notes&&<p className='mx-5 mb-4 rounded-xl bg-slate-50 px-4 py-2.5 text-[13.5px] text-slate-600'>{s.notes}</p>}
     <div className='mt-auto flex flex-wrap items-center gap-2 border-t border-slate-100 px-5 py-3'>
      {s.status==='open'&&canMove&&<><button type='button' onClick={()=>start('cash_in',s)} className='inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-[14px] font-medium text-slate-800 hover:bg-slate-50'><ArrowDownLeft size={15} className='text-green-600'/> Cash in</button>
       <button type='button' onClick={()=>start('cash_out',s)} className='inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-[14px] font-medium text-slate-800 hover:bg-slate-50'><ArrowUpRight size={15} className='text-red-600'/> Cash out</button>
       <button type='button' onClick={()=>start('close',s)} className='inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1976D2] px-4 text-[14px] font-semibold text-white hover:brightness-110'><Lock size={15}/> Count &amp; close</button></>}
      {s.status==='closed'&&v!==0&&canMove&&<button type='button' onClick={()=>start('submit_variance',s)} className='inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 text-[14px] font-medium text-amber-900 hover:bg-amber-100'><Scale size={15}/> Explain variance</button>}
      {['closed','pending_review'].includes(s.status)&&canApprove&&<button type='button' onClick={()=>start('approve_closing',s)} className='inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-[14px] font-semibold text-white hover:brightness-110'><CheckCircle2 size={15}/> Approve closing</button>}
      <button type='button' aria-expanded={hist===s.id} onClick={()=>setHist(h=>h===s.id?'':s.id)} className='ml-auto inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-[14px] font-medium text-slate-600 hover:bg-slate-50'><History size={15}/> History</button></div>
     {hist===s.id&&<ol className='border-t border-slate-100 px-5 py-3'>{(s.activity||[]).length?(s.activity||[]).map((a,i)=><li key={i} className='flex gap-3 py-1.5 text-[13.5px]'><span className='w-[110px] shrink-0 text-slate-500'>{time(a.at)}</span><span className='flex-1 text-slate-800'><b className='font-semibold'>{a.action}</b>{a.note?` — ${a.note}`:''}</span><span className='text-slate-500'>{who(a.by)}</span></li>):<li className='py-2 text-[13.5px] text-slate-500'>No history yet.</li>}</ol>}
    </li>;})}</ul>}
  </>}

  {dlg&&<div className='fixed inset-0 z-[60] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setDlg(null);}}>
   <form onSubmit={e=>{e.preventDefault();submit();}} role='dialog' aria-modal='true' aria-labelledby='cr-t' className='w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl'>
    <div className='flex items-start justify-between'><div><h3 id='cr-t' className='text-[18px] font-semibold'>{({open:'Open register',cash_in:'Cash in',cash_out:'Cash out',close:'Count & close',submit_variance:'Explain variance',approve_closing:'Approve closing'} as any)[dlg.kind]}</h3>{dlg.s&&<p className='text-[13px] text-slate-500'>{dlg.s.register} · expected {tk(exp)}</p>}</div><button type='button' aria-label='Close' onClick={()=>setDlg(null)} className='grid h-8 w-8 place-items-center rounded-full hover:bg-slate-100'><X size={16}/></button></div>
    <div className='mt-4 space-y-3'>
     {dlg.kind==='open'&&<><div><label className='label' htmlFor='cr-r'>Register</label><input id='cr-r' required list='cr-names' className={field} value={form.register||''} onChange={e=>setForm({...form,register:e.target.value})}/><datalist id='cr-names'>{(d?.registers||[]).map(x=><option key={x} value={x}/>)}</datalist></div>
      <div><label className='label' htmlFor='cr-f'>Opening float (cash in the drawer now)</label><input id='cr-f' required type='number' min={0} step='0.01' className={field} value={form.openingFloat||''} onChange={e=>setForm({...form,openingFloat:e.target.value})}/></div>
      {(d?.branches||[]).length>0&&<div><label className='label' htmlFor='cr-b'>Location</label><select id='cr-b' className={field} value={form.branch||''} onChange={e=>setForm({...form,branch:e.target.value})}><option value=''>Main clinic</option>{d!.branches.map(b=><option key={b}>{b}</option>)}</select></div>}</>}
     {(dlg.kind==='cash_in'||dlg.kind==='cash_out')&&<><div><label className='label' htmlFor='cr-a'>Amount</label><input id='cr-a' required autoFocus type='number' min={0.01} step='0.01' className={field} value={form.amount||''} onChange={e=>setForm({...form,amount:e.target.value})}/></div>
      <div><label className='label' htmlFor='cr-why'>Reason</label><input id='cr-why' required className={field} placeholder={dlg.kind==='cash_in'?'e.g. Change brought from the bank':'e.g. Paid courier for delivery'} value={form.reason||''} onChange={e=>setForm({...form,reason:e.target.value})}/></div></>}
     {dlg.kind==='close'&&<><div><label className='label' htmlFor='cr-c'>Cash counted in the drawer</label><input id='cr-c' required autoFocus type='number' min={0} step='0.01' className={field} value={form.counted||''} onChange={e=>setForm({...form,counted:e.target.value})}/></div>
      <div className={`flex items-center justify-between rounded-xl px-4 py-3 text-[14px] ${varPrev===0?'bg-green-50 text-green-800':'bg-amber-50 text-amber-900'}`}><span>Expected {tk(exp)}</span><b>{varPrev===0?'Balanced':`${varPrev>0?'Over':'Short'} ${tk(Math.abs(varPrev))}`}</b></div>
      <div><label className='label' htmlFor='cr-n'>Notes (optional)</label><input id='cr-n' className={field} value={form.notes||''} onChange={e=>setForm({...form,notes:e.target.value})}/></div>
      <p className='text-[12.5px] text-slate-500'>Closing cannot be changed afterwards. Expected cash is worked out again from today’s cash payments when you close.</p></>}
     {dlg.kind==='submit_variance'&&<div><label className='label' htmlFor='cr-e'>What happened?</label><textarea id='cr-e' required autoFocus rows={3} className={`${field} h-auto py-2.5`} placeholder='e.g. ৳200 given as change twice' value={form.explanation||''} onChange={e=>setForm({...form,explanation:e.target.value})}/><p className='mt-1 text-[12.5px] text-slate-500'>Variance: {tk(n(dlg.s?.variance))}. It goes to a manager to review.</p></div>}
     {dlg.kind==='approve_closing'&&<p className='text-[14px] text-slate-700'>Approve the closing of <b>{dlg.s?.register}</b>? Counted {tk(n(dlg.s?.counted))}, expected {tk(n(dlg.s?.expected))}, variance {tk(n(dlg.s?.variance))}.</p>}
    </div>
    {fErr&&<p role='alert' className='mt-3 rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700'>{fErr}</p>}
    <div className='mt-5 flex justify-end gap-2'><button type='button' onClick={()=>setDlg(null)} className='btn-outline'>Cancel</button><button type='submit' disabled={busy} className='rounded-xl bg-[#1976D2] px-5 py-2 text-[14px] font-semibold text-white hover:brightness-110 disabled:opacity-50'>{busy?'Saving…':dlg.kind==='approve_closing'?'Yes, approve':dlg.kind==='close'?'Close register':'Save'}</button></div>
   </form></div>}
 </div>;
}
