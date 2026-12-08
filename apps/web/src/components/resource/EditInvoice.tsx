'use client';
// Pabau-style "Edit Invoice": Details, Items and Payments tabs. Payments can be added, corrected
// (who took it, method, reference, date) and removed; every change is kept in the activity log.
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {Banknote,CalendarDays,ChevronDown,ChevronLeft,ChevronRight,Copy,CreditCard,Eye,FileText,Link2,Lock,MapPin,Pencil,Plus,Printer,Receipt,Send,Share2,Trash2,UserRound,X,StickyNote,AlertTriangle} from 'lucide-react';
import {InvoicePreview} from './FinancialsPanel';
import {api} from '@/lib/api';
import {money,pretty} from '@/lib/format';
import {useMeta2 as useMeta,Row,Action} from '@/lib/meta';
import {printInvoice,printReceipt} from '@/lib/printDoc';
import InvoicePopup from '../InvoicePopup';
import {useToast} from '../ui';
import {useOrg} from '@/lib/org';
import InvoiceItems,{ItemRow,toRows,toBody} from './InvoiceItems';

type Pay={id:string;status:string;receiptNo?:string;amount:number;method:string;reference?:string;note?:string;paidAt?:string;takenBy?:string;verifiedBy?:string;created_at?:string};
type Comm={employee:string;basis:'percent'|'fixed';rate:number;amount:number};
type Data={invoice:any;activity:{at:string;by?:string;action:string;note?:string}[];hasPayLink:boolean;payments:Pay[];staff:string[];branches:string[];services:{name:string;price:number;category:string}[];products:{name:string;price:number;stock:number}[];taxRates:number[]};
type Tab='details'|'items'|'payments';
const n=(v:any)=>Number(v)||0;
const DKEYS=['issueDate','dueDate','salesperson','branch','notes','appointmentId','appointmentLabel','payorType','payorName','commissions'];
const dval=(inv:any,k:string)=>k==='commissions'?JSON.stringify(Array.isArray(inv[k])?inv[k]:[]):k==='payorType'?String(inv[k]||'patient'):String(inv[k]||'');
const local=(s?:string)=>{if(!s)return '';const d=new Date(s);if(isNaN(+d))return String(s).slice(0,16);const p=(x:number)=>String(x).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;};
const toIso=(v?:string)=>{if(!v)return v;const d=new Date(v);return isNaN(+d)?v:d.toISOString();};
const nowLocal=()=>local(new Date().toISOString());
const showDate=(s?:string)=>{const v=local(s);if(!v)return '—';const [d,t]=v.split('T');const [y,m,dd]=d.split('-');const h=Number(t.slice(0,2));return `${dd}/${m}/${y} ${String(h%12||12).padStart(2,'0')}:${t.slice(3,5)} ${h<12?'AM':'PM'}`;};
const STATE:Record<string,[string,string]>={draft:['Draft','bg-slate-100 text-slate-700'],finalized:['Awaiting Payment','bg-[#FCE7EF] text-[#9D174D]'],partially_paid:['Awaiting Payment','bg-[#FCE7EF] text-[#9D174D]'],overdue:['Overdue','bg-red-50 text-red-700'],paid:['Paid','bg-green-50 text-green-700'],refunded:['Refunded','bg-slate-100 text-slate-700'],cancelled:['Cancelled','bg-slate-100 text-slate-500']};

export default function EditInvoice({id,actions,onAction,onEditItems,onClose,onChanged,refreshKey=0}:{id:string;refreshKey?:number;actions:Action[];onAction:(a:Action,row:Row)=>void;onEditItems?:(id:string,customer:string)=>void;onClose:()=>void;onChanged?:()=>void}){
 const meta=useMeta();const org=useOrg();const toast=useToast();const lists=meta.lists as any;
 const METHODS:[string,string][]=((lists.paymentMethods||[]) as [string,string,string][]).map(([k,l])=>[k,l]);
 const canEdit=meta.can('invoices','edit');const canPay=canEdit&&meta.can('payments','create');
 const [d,setD]=useState<Data|null>(null);const [err,setErr]=useState('');const [tab,setTab]=useState<Tab>('items');
 const [det,setDet]=useState<Record<string,string>>({});const [edits,setEdits]=useState<Record<string,Partial<Pay>>>({});
 const [busy,setBusy]=useState(false);const [menu,setMenu]=useState(false);const [open,setOpen]=useState<string>('');
 const [add,setAdd]=useState<{takenBy:string;method:string;amount:string;paidAt:string;reference:string}|null>(null);
 const [rm,setRm]=useState<Pay|null>(null);const [why,setWhy]=useState('');
 const [rows,setRows]=useState<ItemRow[]>([]);const [preview,setPreview]=useState(false);const [leave,setLeave]=useState(false);const [noteDlg,setNoteDlg]=useState<{p:Pay;text:string}|null>(null);
 const [appts,setAppts]=useState<{id:string;label:string}[]|null>(null);const [aq,setAq]=useState('');const [aOpen,setAOpen]=useState(false);
 const [secs,setSecs]=useState<Record<string,boolean>>({ids:true,billing:true,more:false});
 const [comm,setComm]=useState<Comm[]|null>(null);const [sendDlg,setSendDlg]=useState(false);const [chan,setChan]=useState('WhatsApp');
 const load=useCallback(async()=>{try{const r=await api<Data>(`/modules/invoices/${id}/payments`);setD(r);setDet(Object.fromEntries(DKEYS.map(k=>[k,dval(r.invoice,k)])));setEdits({});setRows(toRows(Array.isArray(r.invoice.lines)?r.invoice.lines:[],r.invoice.status==='draft'));setErr('');}catch(e:any){setErr(e.message);}},[id]);
 useEffect(()=>{load();},[load,refreshKey]);
 useEffect(()=>{const c=d?.invoice?.customer;if(!c||!meta.can('appointments','view')){setAppts([]);return;}
  api<any>(`/modules/appointments?limit=200&where=${encodeURIComponent(JSON.stringify({customer:c}))}`).then(r=>setAppts((r.data||[]).sort((a:any,b:any)=>String(b.payload.dateTime).localeCompare(String(a.payload.dateTime))).map((a:any)=>({id:a.id,label:`${a.payload.dateTime?new Date(a.payload.dateTime).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'No date'} · ${a.payload.service||'Appointment'}${a.payload.doctor?` · ${a.payload.doctor}`:''} · ${pretty(a.status).replace(/^\w/,(c:string)=>c.toUpperCase())}`})))).catch(()=>setAppts([]));},[d?.invoice?.customer]);// eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!rm&&!add&&!preview&&!noteDlg&&!leave)back();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[onClose,rm,add,preview,noteDlg,leave]);// eslint-disable-line react-hooks/exhaustive-deps
 const inv=d?.invoice||{};const status=String(inv.status||'');const lines:any[]=Array.isArray(inv.lines)?inv.lines:[];
 const paid=n(inv.paid),total=n(inv.total),out=n(inv.balance??total-paid);
 const detDirty=!!d&&DKEYS.some(k=>String(det[k]??'')!==dval(inv,k));
 const payDirty=Object.keys(edits).length>0;
 const itemsEditable=canEdit&&['draft','finalized','partially_paid','overdue'].includes(status);
 const itemsDirty=!!d&&itemsEditable&&JSON.stringify(toBody(rows))!==JSON.stringify(toBody(toRows(lines,status==='draft')));
 const dirty=detDirty||payDirty||itemsDirty;
 const row:Row=useMemo(()=>({id,status,payload:inv} as any),[id,status,inv]);
 const rowActs=actions.filter(a=>a.scope==='row'&&a.key!=='edit'&&(!a.from||a.from.includes(status)));
 const setPay=(p:Pay,k:keyof Pay,v:string)=>setEdits(e=>{const cur={...(e[p.id]||{}),[k]:v};const same=(Object.keys(cur) as (keyof Pay)[]).every(x=>String(cur[x]??'')===String(x==='paidAt'?local(p.paidAt):(p[x]??'')));const nx={...e};if(same)delete nx[p.id];else nx[p.id]=cur;return nx;});
 const val=(p:Pay,k:keyof Pay)=>String(edits[p.id]?.[k]??(k==='paidAt'?local(p.paidAt):(p[k]??'')));
 const back=()=>{if(dirty)setLeave(true);else onClose();};
 const saveNote=async()=>{if(!noteDlg)return;setBusy(true);try{await api(`/modules/invoices/${id}/payments/${noteDlg.p.id}`,{method:'PUT',body:JSON.stringify({note:noteDlg.text})});setNoteDlg(null);toast.push('ok','Note saved');await load();}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const save=async():Promise<boolean>=>{if(!dirty)return true;setBusy(true);setErr('');
  try{if(itemsDirty){const bad=rows.find(x=>x.ref===undefined&&!x.name.trim()&&x.kind!=='tip');if(bad)throw new Error(bad.kind==='charge'?'Give the new charge a description.':`Choose the ${bad.kind} for the new line.`);if(rows.some(x=>x.kind==='tip'&&!x.employee))throw new Error('Choose who the tip is for.');
    await api(`/modules/invoices/${id}/items`,{method:'PUT',body:JSON.stringify({lines:toBody(rows)})});}
   if(detDirty){const body:Record<string,any>={};for(const k of DKEYS)if(String(det[k]??'')!==dval(inv,k))body[k]=k==='commissions'?JSON.parse(det[k]||'[]'):det[k];await api(`/modules/invoices/${id}`,{method:'PATCH',body:JSON.stringify(body)});}
   for(const [pid,ch] of Object.entries(edits))await api(`/modules/invoices/${id}/payments/${pid}`,{method:'PUT',body:JSON.stringify(ch.paidAt?{...ch,paidAt:toIso(ch.paidAt)}:ch)});
   toast.push('ok','Invoice saved');await load();onChanged?.();return true;}
  catch(e:any){setErr(e.message);return false;}finally{setBusy(false);}};
 const [paidInv,setPaidInv]=useState<any>(null);
 const addPay=async()=>{if(!add)return;setBusy(true);setErr('');
  try{await api(`/modules/invoices/${id}/payments`,{method:'POST',body:JSON.stringify({...add,paidAt:toIso(add.paidAt),amount:n(add.amount)})});setAdd(null);toast.push('ok','Payment added');await load();onChanged?.();
   await api<any>(`/modules/invoices/${id}`).then(r=>setPaidInv(r.data||r)).catch(()=>{});}
  catch(e:any){setErr(e.message);}finally{setBusy(false);}};
 const remove=async()=>{if(!rm)return;setBusy(true);setErr('');
  try{await api(`/modules/invoices/${id}/payments/${rm.id}?reason=${encodeURIComponent(why)}`,{method:'DELETE'});setRm(null);setWhy('');toast.push('ok','Payment removed');await load();onChanged?.();}
  catch(e:any){setErr(e.message);}finally{setBusy(false);}};
 const startAdd=()=>{setErr('');setAdd({takenBy:'',method:'cash',amount:String(out>0?out:''),paidAt:nowLocal(),reference:''});};
 const [chip,chipCls]=STATE[status]||[pretty(status),'bg-slate-100 text-slate-700'];
 const commList:Comm[]=(()=>{try{return JSON.parse(det.commissions||'[]');}catch{return [];}})();
 const copyLink=async()=>{setBusy(true);try{const r:any=await api(`/modules/invoices/${id}/pay-link`,{method:'POST',body:'{}'});try{await navigator.clipboard.writeText(r.url);toast.push('ok','Payment link copied');}catch{window.prompt('Copy this payment link',r.url);}await load();}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const sendLink=async()=>{setBusy(true);try{const r:any=await api(`/modules/invoices/${id}/pay-link`,{method:'POST',body:JSON.stringify({channel:chan})});toast.push('ok',r.message);setSendDlg(false);await load();onChanged?.();}catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};
 const commAmt=(c:Comm)=>c.basis==='percent'?Math.round(total*n(c.rate))/100:n(c.rate);
 const applyComm=()=>{if(!comm)return;const list=comm.filter(c=>c.employee);if(list.some(c=>n(c.rate)<=0)){toast.push('err','Each commission needs an amount above 0.');return;}if(list.some(c=>c.basis==='percent'&&n(c.rate)>100)){toast.push('err','A percentage cannot be above 100.');return;}
  const out=list.map(c=>({...c,rate:n(c.rate),amount:commAmt(c)}));if(out.reduce((t,c)=>t+c.amount,0)>total){toast.push('err','Commission adds up to more than the invoice total.');return;}
  setDet(x=>({...x,commissions:JSON.stringify(out)}));setComm(null);toast.push('ok','Commission set — press Save Changes to keep it');};
 const payRow=(p:Pay)=>({id:p.id,status:p.status,payload:p} as any as Row);
 const field='h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-[14px] text-slate-800 outline-none focus:border-[#1976D2] focus:ring-2 focus:ring-[#1976D2]/15 disabled:bg-slate-50 disabled:text-slate-500';
 const iconBtn='grid h-9 w-9 place-items-center rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-40';

 return <div className='fixed inset-0 z-[46] flex flex-col overflow-hidden bg-[#F4F7FA]' role='dialog' aria-modal='true' aria-label={`Edit invoice ${inv.invoiceNo||''}`}>
  {paidInv&&<InvoicePopup inv={paidInv} title='Payment received' onClose={()=>setPaidInv(null)}/>}
  <header className='flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6'>
   <div className='flex items-center gap-3'>
    <button type='button' aria-label='Back' onClick={()=>back()} className='grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100'><ChevronLeft size={20}/></button>
    <div><p className='text-[17px] font-semibold text-slate-900'>Edit Invoice{inv.invoiceNo?<span className='ml-2 text-[14px] font-normal text-slate-500'>{inv.invoiceNo} · {inv.customer}</span>:null}</p>
     <div className='mt-1 flex flex-wrap items-center gap-2 text-[12.5px]'><span className='inline-flex items-center gap-1.5 text-slate-600'><span className={`h-2 w-2 rounded-full ${inv.lastSentAt?'bg-[#1976D2]':'bg-[#2F9E78]'}`}/>{inv.lastSentAt?'Sent':'Not sent'}</span>{status&&<span className={`rounded-md px-2 py-0.5 font-medium ${chipCls}`}>{chip}</span>}</div></div></div>
   <div className='flex flex-wrap items-center gap-2'>
    <button type='button' disabled={!d} onClick={()=>setPreview(true)} className='inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-[14px] font-medium text-slate-700 hover:bg-slate-50'><Eye size={16}/> Preview</button>
    {(()=>{const send=rowActs.find(a=>a.key==='send');return <button type='button' aria-label='Share invoice' title={send?'Send to the patient':'Send is available once the invoice is finalized'} disabled={!send} onClick={()=>send&&onAction(send,row)} className='grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40'><Share2 size={16}/></button>;})()}
    <div className='relative'><button type='button' aria-haspopup='menu' aria-expanded={menu} onClick={()=>setMenu(v=>!v)} className='inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-[14px] font-medium text-slate-700 hover:bg-slate-50'>Options <ChevronDown size={15}/></button>
     {menu&&<div role='menu' className='absolute right-0 top-full z-10 mt-1 w-56 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg'>
      {(()=>{const send=rowActs.find(a=>a.key==='send');return send&&meta.allowed('invoices',send)?<button type='button' role='menuitem' onClick={()=>{setMenu(false);onAction(send,row);}} className='flex w-full items-center px-3 py-2 text-left text-[13.5px] text-slate-700 hover:bg-slate-50'>Attach to email (PDF)</button>:null;})()}
      {rowActs.filter(a=>!['send','collect_payment','payment_link'].includes(a.key)&&meta.allowed('invoices',a)).map(a=><button key={a.key} type='button' role='menuitem' onClick={()=>{setMenu(false);onAction(a,row);}} className={`flex w-full items-center px-3 py-2 text-left text-[13.5px] hover:bg-slate-50 ${a.tone==='danger'||a.key==='cancel'?'text-red-600':'text-slate-700'}`}>{a.key==='cancel'?'Void':a.key==='request_refund'?'Refund':a.label}</button>)}
      {!rowActs.some(a=>!['send','collect_payment','payment_link'].includes(a.key))&&<p className='px-3 py-2 text-[13px] text-muted'>No other actions for this invoice.</p>}
     </div>}</div>
    {canEdit&&<button type='button' disabled={!dirty||busy} onClick={save} className='h-10 rounded-full bg-[#1976D2] px-5 text-[14px] font-semibold text-white hover:brightness-110 disabled:opacity-50'>{busy&&dirty?'Saving…':'Save Changes'}</button>}
   </div>
  </header>
  <nav className='flex flex-wrap items-center gap-2 px-4 pt-4 sm:px-6' role='tablist' aria-label='Invoice sections'>
   {([['details','Details'],['items','Items']] as const).map(([k,l])=><button key={k} type='button' role='tab' aria-selected={tab===k} onClick={()=>setTab(k)} className={`rounded-full px-4 py-2 text-[14px] font-medium ${tab===k?'bg-[#1976D2] text-white':'text-slate-600 hover:bg-white'}`}>{l}{k==='items'&&<span className={`ml-2 rounded-full px-1.5 text-[11.5px] ${tab===k?'bg-white/25':'bg-slate-200 text-slate-600'}`}>{rows.length}</span>}</button>)}
   <button type='button' role='tab' aria-selected={tab==='payments'} onClick={()=>setTab('payments')} className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-medium ${tab==='payments'?'bg-[#1976D2] text-white':'text-slate-600 hover:bg-white'}`}>Payments
    <span title='Paid' className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${tab==='payments'?'bg-white/20':'bg-green-50 text-green-700'}`}>BDT {paid.toLocaleString('en-US',{minimumFractionDigits:2})}</span>
    <span title='Outstanding' className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${tab==='payments'?'bg-white/20':'bg-red-50 text-red-700'}`}>BDT {out.toLocaleString('en-US',{minimumFractionDigits:2})}</span></button>
  </nav>
  <main className='flex-1 overflow-y-auto px-4 pb-10 pt-6 sm:px-6'>
   {err&&<p role='alert' className='mx-auto mb-4 max-w-[1060px] rounded-lg bg-red-50 px-4 py-3 text-[14px] text-red-700'>{err}</p>}
   {!d?(!err&&<div className='mx-auto h-72 max-w-[1060px] animate-pulse rounded-2xl bg-white'/>)
   :tab==='details'?<div className='mx-auto grid max-w-[1240px] gap-6 lg:grid-cols-[320px_minmax(0,1fr)]'>
    <aside className='space-y-5'>
     <section className='rounded-2xl border border-slate-200 bg-white p-5' aria-labelledby='ei-cs'>
      <h2 id='ei-cs' className='text-[16px] font-semibold text-slate-900'>Commission Summary</h2>
      {!commList.length?<div className='flex flex-col items-center px-2 py-5 text-center'>
        <span className='relative grid h-20 w-24 place-items-center'><span className='absolute bottom-1 h-2 w-16 rounded-full bg-slate-200'/><span className='absolute bottom-2 left-1/2 h-12 w-1 -translate-x-1/2 rounded bg-slate-500'/><span className='absolute top-2 rounded-md bg-[#5BA4E6] px-2 py-1 text-[8px] font-bold tracking-wider text-white shadow'>COMMISSION</span><span className='absolute bottom-3 right-5 grid h-6 w-6 place-items-center rounded-full bg-[#F2C94C] text-[10px] font-bold text-[#7A5D00]'>৳</span></span>
        <p className='mt-3 text-[15px] font-semibold text-slate-900'>No Commission Applied</p><p className='mt-1 text-[13.5px] text-slate-600'>This invoice contains items for which no commission has been awarded to team members.</p>
        {canEdit&&<button type='button' onClick={()=>setComm(commList.length?commList:[{employee:det.salesperson||'',basis:'percent',rate:10,amount:Math.round(total*10)/100}])} className='mt-4 rounded-lg bg-[#1AA3E0] px-5 py-2.5 text-[14.5px] font-semibold text-white hover:brightness-105'>Add Commission</button>}</div>
      :<div className='mt-3'><ul className='divide-y divide-slate-100'>{commList.map((c,i)=><li key={i} className='flex items-center gap-3 py-2.5'><span className='grid h-8 w-8 place-items-center rounded-full bg-[#EEF3F8] text-[11.5px] font-semibold text-slate-600'>{c.employee.replace(/^dr\.?\s+/i,'').split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()}</span><span className='min-w-0 flex-1'><span className='block truncate text-[14px] font-medium'>{c.employee}</span><span className='block text-[12.5px] text-slate-500'>{c.basis==='percent'?`${c.rate}% of invoice`:'Fixed amount'}</span></span><b className='text-[14px] tabular-nums'>{money(c.amount)}</b></li>)}</ul>
       <div className='mt-2 flex items-center justify-between border-t border-slate-100 pt-3 text-[14px]'><span className='text-slate-600'>Total commission</span><b className='tabular-nums'>{money(commList.reduce((t,c)=>t+n(c.amount),0))}</b></div>
       {canEdit&&<button type='button' onClick={()=>setComm(commList)} className='mt-3 w-full rounded-lg border border-slate-200 py-2 text-[14px] font-medium text-[#1976D2] hover:bg-slate-50'>Edit commission</button>}</div>}
     </section>
     <section className='rounded-2xl border border-slate-200 bg-white p-5' aria-labelledby='ei-act'>
      <div className='flex items-center justify-between'><h2 id='ei-act' className='text-[16px] font-semibold text-slate-900'>Activity</h2><span className='rounded-full bg-slate-100 px-2 text-[12px] font-semibold text-slate-600'>{(d.activity||[]).length}</span></div>
      {!(d.activity||[]).length?<p className='mt-3 text-[13.5px] text-slate-500'>Nothing has happened on this invoice yet.</p>:<ol className='relative mt-4 space-y-4 border-l border-slate-200 pl-6'>{d.activity.slice(0,12).map((x,i)=>{const pay=/payment|paid|refund/i.test(x.action);const sent=/sent|link/i.test(x.action);const I=pay?Banknote:sent?Send:/creat|draft/i.test(x.action)?FileText:Receipt;return <li key={i} className='relative'><span className={`absolute -left-[37px] grid h-6 w-6 place-items-center rounded-full border-2 border-white ${pay?'bg-green-50 text-green-700':sent?'bg-blue-50 text-[#1976D2]':'bg-slate-100 text-slate-600'}`}><I size={12}/></span>
       <p className='text-[14px] font-semibold text-slate-800'>{x.action}{x.note?<span className='font-normal text-slate-600'> {x.note}</span>:''}</p><p className='text-[12.5px] text-slate-500'>{x.by?`${String(x.by).replace(/@.*/,'')} · `:''}{showDate(x.at)}</p></li>;})}</ol>}
     </section>
    </aside>
    <div className='min-w-0 space-y-5'>
     <section className='rounded-2xl border border-slate-200 bg-white p-6' aria-labelledby='ei-pl'>
      <div className='flex items-start gap-3'><span className='grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#1976D2] text-white'><Link2 size={17}/></span><div><h2 id='ei-pl' className='text-[16px] font-semibold text-slate-900'>Payment link</h2><p className='mt-0.5 text-[14px] text-[#2F6FB5]'>Send link emails or texts a link that pays this invoice to the contact details on file. Copy link gives you one to paste yourself. Both work until the invoice is paid.</p></div></div>
      {['finalized','partially_paid','overdue'].includes(status)?<div className='mt-4 flex flex-wrap items-center gap-3'>{canEdit&&<button type='button' disabled={busy} onClick={()=>setSendDlg(true)} className='h-11 rounded-xl bg-[#1976D2] px-5 text-[15px] font-semibold text-white hover:brightness-110 disabled:opacity-50'>Send link</button>}
        {canEdit&&<button type='button' disabled={busy} onClick={copyLink} className='inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[15px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50'><Copy size={16}/> Copy link</button>}
        {d.hasPayLink&&<span className='text-[13px] text-slate-500'>A link has already been made for this invoice.</span>}</div>
      :<p className='mt-4 rounded-lg bg-slate-50 px-4 py-3 text-[13.5px] text-slate-600'>{status==='draft'?'Finalize the invoice to share a payment link.':status==='paid'?'This invoice is paid in full — no link needed.':'A payment link is not available for this invoice.'}</p>}
     </section>
     <section className='rounded-2xl border border-slate-200 bg-white' aria-labelledby='ei-id'>
      <button type='button' aria-expanded={secs.ids} onClick={()=>setSecs(x=>({...x,ids:!x.ids}))} className='flex w-full items-start gap-3 p-6 text-left'><FileText size={18} className='mt-0.5 text-[#1976D2]'/><span className='flex-1'><span id='ei-id' className='block text-[16px] font-semibold text-slate-900'>Invoice identifiers</span><span className='block text-[14px] text-slate-600'>Reference number, date and any linked appointment</span></span><ChevronRight size={18} className={`mt-1 text-slate-500 transition ${secs.ids?'rotate-90':''}`}/></button>
      {secs.ids&&<div className='grid gap-5 border-t border-slate-100 px-6 pb-6 pt-5 sm:grid-cols-2'>
       <div><label className='mb-1.5 block text-[12.5px] font-semibold uppercase tracking-wider text-slate-600' htmlFor='ei-no'>Invoice #</label><input id='ei-no' className={`${field} h-12`} value={inv.invoiceNo||''} disabled/></div>
       <div><label className='mb-1.5 block text-[12.5px] font-semibold uppercase tracking-wider text-slate-600' htmlFor='ei-issue'>Invoice date</label><input id='ei-issue' type='date' className={`${field} h-12`} disabled={!canEdit||status!=='draft'} title={status!=='draft'?'The invoice date is locked once the invoice is finalized':undefined} value={det.issueDate||''} onChange={e=>setDet(x=>({...x,issueDate:e.target.value}))}/></div>
       <div className='relative sm:col-span-2'><label className='mb-1.5 block text-[12.5px] font-semibold uppercase tracking-wider text-slate-600' htmlFor='ei-appt'>Related appointment</label>
        <div className='relative'><input id='ei-appt' role='combobox' aria-expanded={aOpen} aria-controls='ei-appt-list' autoComplete='off' disabled={!canEdit} className={`${field} h-12 pr-20`} placeholder='Search appointments…' value={aOpen?aq:(det.appointmentLabel||'')} onFocus={()=>{setAq('');setAOpen(true);}} onBlur={()=>setTimeout(()=>setAOpen(false),150)} onChange={e=>{setAq(e.target.value);setAOpen(true);}}/>
         {det.appointmentId&&canEdit&&<button type='button' aria-label='Unlink appointment' onMouseDown={e=>e.preventDefault()} onClick={()=>setDet(x=>({...x,appointmentId:'',appointmentLabel:''}))} className='absolute right-9 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-slate-500 hover:bg-slate-100'><X size={14}/></button>}
         <ChevronDown size={16} className='pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500'/></div>
        {aOpen&&<ul id='ei-appt-list' role='listbox' className='absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl'>{appts===null?<li className='px-4 py-3 text-[13.5px] text-slate-500'>Loading…</li>:(()=>{const l=appts.filter(a=>a.label.toLowerCase().includes(aq.toLowerCase()));return l.length?l.map(a=><li key={a.id}><button type='button' role='option' aria-selected={det.appointmentId===a.id} onMouseDown={e=>e.preventDefault()} onClick={()=>{setDet(x=>({...x,appointmentId:a.id,appointmentLabel:a.label}));setAOpen(false);}} className={`flex w-full items-center gap-2 px-4 py-2.5 text-left text-[14px] hover:bg-[#F3F8FD] ${det.appointmentId===a.id?'font-semibold text-[#1565C0]':'text-slate-700'}`}><CalendarDays size={14} className='shrink-0 text-slate-400'/>{a.label}</button></li>):<li className='px-4 py-3 text-[13.5px] text-slate-500'>{appts.length?'No appointment matches.':`${inv.customer} has no appointments.`}</li>;})()}</ul>}</div>
      </div>}
     </section>
     <section className='rounded-2xl border border-slate-200 bg-white' aria-labelledby='ei-bill'>
      <button type='button' aria-expanded={secs.billing} onClick={()=>setSecs(x=>({...x,billing:!x.billing}))} className='flex w-full items-start gap-3 p-6 text-left'><MapPin size={18} className='mt-0.5 text-[#1976D2]'/><span className='flex-1'><span id='ei-bill' className='block text-[16px] font-semibold text-slate-900'>Billing details</span><span className='block text-[14px] text-slate-600'>Location, issuing entity and payor</span></span><ChevronRight size={18} className={`mt-1 text-slate-500 transition ${secs.billing?'rotate-90':''}`}/></button>
      {secs.billing&&<div className='grid gap-5 border-t border-slate-100 px-6 pb-6 pt-5 sm:grid-cols-2'>
       <div><label className='mb-1.5 block text-[12.5px] font-semibold uppercase tracking-wider text-slate-600' htmlFor='ei-br'>Location</label><select id='ei-br' data-native className={`${field} h-12`} disabled={!canEdit} value={det.branch||''} onChange={e=>setDet(x=>({...x,branch:e.target.value}))}><option value=''>Main clinic</option>{[...new Set([...(d.branches||[]),...(det.branch?[det.branch]:[])])].map(s=><option key={s}>{s}</option>)}</select></div>
       <div><p className='mb-1.5 block text-[12.5px] font-semibold uppercase tracking-wider text-slate-600'>Issuing entity</p><div className='flex h-12 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-[14px] text-slate-700'>{(org as any)?.org_name||(org as any)?.name||'The clinic'}</div></div>
       <div><p className='mb-1.5 block text-[12.5px] font-semibold uppercase tracking-wider text-slate-600'>Payor</p><div className='flex gap-2'>{([['patient','Patient'],['other','Someone else']] as const).map(([k,l])=><button key={k} type='button' disabled={!canEdit} aria-pressed={(det.payorType||'patient')===k} onClick={()=>setDet(x=>({...x,payorType:k,payorName:k==='patient'?'':x.payorName}))} className={`h-12 flex-1 rounded-md border text-[14px] ${(det.payorType||'patient')===k?'border-[#1976D2] bg-[#F3F8FD] font-semibold text-[#1565C0]':'border-slate-200 text-slate-700'}`}>{l}</button>)}</div></div>
       <div><label className='mb-1.5 block text-[12.5px] font-semibold uppercase tracking-wider text-slate-600' htmlFor='ei-payor'>{(det.payorType||'patient')==='patient'?'Bill to':'Person or company paying'}</label>{(det.payorType||'patient')==='patient'?<div className='flex h-12 items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 text-[14px] text-slate-700'><UserRound size={15}/>{inv.customer}</div>:<input id='ei-payor' className={`${field} h-12`} disabled={!canEdit} placeholder='e.g. ABC Insurance Ltd.' value={det.payorName||''} onChange={e=>setDet(x=>({...x,payorName:e.target.value}))}/>}</div>
      </div>}
     </section>
     <section className='rounded-2xl border border-slate-200 bg-white' aria-labelledby='ei-more'>
      <button type='button' aria-expanded={secs.more} onClick={()=>setSecs(x=>({...x,more:!x.more}))} className='flex w-full items-start gap-3 p-6 text-left'><CreditCard size={18} className='mt-0.5 text-[#1976D2]'/><span className='flex-1'><span id='ei-more' className='block text-[16px] font-semibold text-slate-900'>Payment terms & notes</span><span className='block text-[14px] text-slate-600'>Due date, salesperson and notes</span></span><ChevronRight size={18} className={`mt-1 text-slate-500 transition ${secs.more?'rotate-90':''}`}/></button>
      {secs.more&&<div className='grid gap-5 border-t border-slate-100 px-6 pb-6 pt-5 sm:grid-cols-2'>
       <div><label className='mb-1.5 block text-[12.5px] font-semibold uppercase tracking-wider text-slate-600' htmlFor='ei-due'>Due date</label><input id='ei-due' type='date' className={`${field} h-12`} disabled={!canEdit} value={det.dueDate||''} onChange={e=>setDet(x=>({...x,dueDate:e.target.value}))}/></div>
       <div><label className='mb-1.5 block text-[12.5px] font-semibold uppercase tracking-wider text-slate-600' htmlFor='ei-sp'>Salesperson</label><select id='ei-sp' data-native className={`${field} h-12`} disabled={!canEdit} value={det.salesperson||''} onChange={e=>setDet(x=>({...x,salesperson:e.target.value}))}><option value=''>Not set</option>{[...new Set([...(d.staff||[]),...(det.salesperson?[det.salesperson]:[])])].map(s=><option key={s}>{s}</option>)}</select></div>
       <div className='sm:col-span-2'><label className='mb-1.5 block text-[12.5px] font-semibold uppercase tracking-wider text-slate-600' htmlFor='ei-notes'>Notes</label><textarea id='ei-notes' rows={3} className={`${field} h-auto py-2`} disabled={!canEdit} value={det.notes||''} onChange={e=>setDet(x=>({...x,notes:e.target.value}))}/></div>
      </div>}
     </section>
     {detDirty&&<p className='text-right text-[13px] text-amber-700'>You have unsaved changes. Press Save Changes to keep them.</p>}
    </div>
   </div>
   :tab==='items'?<><InvoiceItems rows={rows} setRows={setRows} draft={status==='draft'} editable={itemsEditable} invoice={inv} cat={{services:d.services||[],products:d.products||[],taxRates:d.taxRates||[0],staff:d.staff||[]}} lockNote={!canEdit?'You can view items but not change them':status==='paid'?'Paid invoices are locked — use a refund or credit note':`This invoice is ${pretty(status)} and its items are locked`}/>
    {itemsDirty&&<p className='mx-auto mt-3 max-w-[1180px] text-right text-[13px] text-amber-700'>Item changes are not saved yet. Press Save Changes.</p>}</>
   :<section className='mx-auto max-w-[1060px] rounded-2xl border border-slate-200 bg-white p-6'>
     <div className='mb-5 flex flex-wrap items-center justify-between gap-3'><h2 className='text-[18px] font-semibold'>Edit Payments</h2>
      <div className='relative'><select aria-label='Wallet' disabled={!canEdit} value={det.branch||''} onChange={e=>setDet(x=>({...x,branch:e.target.value}))} className='h-10 appearance-none rounded-md border border-slate-200 bg-white pl-3 pr-9 text-[14px] font-medium text-slate-800'><option value=''>{org.org_name||'Clinic'} Wallet</option>{(d.branches||[]).map(b=><option key={b} value={b}>{b} Wallet</option>)}</select><ChevronDown size={15} className='pointer-events-none absolute right-3 top-3 text-slate-500'/></div></div>
     <div className='overflow-x-auto'><table className='plain w-full min-w-[860px] text-left text-[14px]'>
      <thead><tr className='text-[12.5px] font-semibold text-[#3D6FA8]'><th className='w-[22%] pb-2'>Paid by</th><th className='w-[20%] pb-2'>Method</th><th className='pb-2'>Amount</th><th className='pb-2'>Date</th><th className='pb-2'><span className='sr-only'>Actions</span></th></tr></thead>
      <tbody>{d.payments.length?d.payments.map(p=><React.Fragment key={p.id}><tr className={`border-t border-slate-100 ${edits[p.id]?'bg-[#F3F9FD]':''}`}>
        <td className='py-3 pr-3'><select aria-label={`Paid by for ${p.receiptNo}`} className={field} disabled={!canEdit} value={val(p,'takenBy')} onChange={e=>setPay(p,'takenBy',e.target.value)}><option value=''>Not recorded</option>{[...new Set([...(d.staff||[]),...(p.takenBy?[p.takenBy]:[])])].map(s=><option key={s}>{s}</option>)}</select></td>
        <td className='py-3 pr-3'><select aria-label={`Method for ${p.receiptNo}`} className={field} disabled={!canEdit} value={val(p,'method')} onChange={e=>setPay(p,'method',e.target.value)}>{METHODS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></td>
        <td className='py-3 pr-3 font-semibold tabular-nums text-slate-900'>{money(p.amount)}{p.status==='pending'&&<span className='ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700'>Pending</span>}</td>
        <td className='py-3 pr-3'>{canEdit?<label className='relative flex items-center'><input type='datetime-local' aria-label={`Date for ${p.receiptNo}`} max={nowLocal()} className={`${field} pr-9`} value={val(p,'paidAt')} onChange={e=>setPay(p,'paidAt',e.target.value)}/><CalendarDays size={16} className='pointer-events-none absolute right-3 text-slate-400'/></label>:<span className='tabular-nums text-slate-700'>{showDate(p.paidAt)}</span>}</td>
        <td className='py-3'><div className='flex items-center justify-end gap-1'>
         <button type='button' aria-label={`Details of ${p.receiptNo}`} title='Payment details' aria-expanded={open===p.id} onClick={()=>setOpen(o=>o===p.id?'':p.id)} className={iconBtn}><FileText size={17}/></button>
         {canEdit&&<button type='button' aria-label={`Note on ${p.receiptNo}`} title={p.note?`Note: ${p.note}`:'Add note'} onClick={()=>setNoteDlg({p,text:String(p.note||'')})} className={`${iconBtn} ${p.note?'text-[#1976D2]':''}`}><StickyNote size={17}/></button>}
         <button type='button' aria-label={`Print receipt ${p.receiptNo}`} title='Print receipt' onClick={()=>void printReceipt(payRow(p))} className={iconBtn}><Printer size={17}/></button>
         {canEdit&&<button type='button' aria-label={`Remove payment ${p.receiptNo}`} title='Remove payment' onClick={()=>{setErr('');setWhy('');setRm(p);}} className={`${iconBtn} hover:text-red-600`}><X size={17}/></button>}</div></td></tr>
       {(open===p.id||edits[p.id]?.method&&['bkash','nagad','card','bank_transfer'].includes(String(edits[p.id]?.method)))&&<tr><td colSpan={5} className='pb-3'><div className='grid gap-3 rounded-lg bg-[#F7F9FB] px-4 py-3 text-[13px] sm:grid-cols-4'>
        <div><p className='text-muted'>Receipt</p><p className='font-medium'>{p.receiptNo}</p></div>
        <div><p className='text-muted'>Status</p><p className='font-medium capitalize'>{pretty(p.status)}</p></div>
        <div><p className='text-muted'>Recorded by</p><p className='truncate font-medium'>{String(p.verifiedBy||'—').split('@')[0]}</p></div>
        <div><label className='text-muted' htmlFor={`ref-${p.id}`}>Reference</label><input id={`ref-${p.id}`} className={`${field} mt-1 h-9`} disabled={!canEdit} placeholder='Transaction ID, card last 4…' value={val(p,'reference')} onChange={e=>setPay(p,'reference',e.target.value)}/></div></div></td></tr>}
       </React.Fragment>)
       :<tr><td colSpan={5} className='border-t border-slate-100 py-8 text-center text-muted'>No payments yet.</td></tr>}
       {add&&<tr className='border-t border-slate-100 bg-[#F3F9FD]'>
        <td className='py-3 pr-3'><select aria-label='New payment paid by' className={field} value={add.takenBy} onChange={e=>setAdd({...add,takenBy:e.target.value})}><option value=''>Who took it?</option>{(d.staff||[]).map(s=><option key={s}>{s}</option>)}</select></td>
        <td className='py-3 pr-3'><select aria-label='New payment method' className={field} value={add.method} onChange={e=>setAdd({...add,method:e.target.value})}>{METHODS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></td>
        <td className='py-3 pr-3'><input aria-label='New payment amount' type='number' min={0} max={out} className={field} value={add.amount} onChange={e=>setAdd({...add,amount:e.target.value})}/></td>
        <td className='py-3 pr-3'><input aria-label='New payment date' type='datetime-local' max={nowLocal()} className={field} value={add.paidAt} onChange={e=>setAdd({...add,paidAt:e.target.value})}/></td>
        <td className='py-3'><div className='flex items-center justify-end gap-1'><button type='button' disabled={busy} onClick={addPay} className='h-9 rounded-md bg-[#1976D2] px-3 text-[13px] font-semibold text-white hover:brightness-110 disabled:opacity-50'>{busy?'Adding…':'Add'}</button><button type='button' aria-label='Discard new payment' onClick={()=>setAdd(null)} className={iconBtn}><X size={17}/></button></div></td></tr>}
       {add&&['bkash','nagad','card','bank_transfer'].includes(add.method)&&<tr className='bg-[#F3F9FD]'><td colSpan={5} className='pb-3'><input aria-label='New payment reference' className={field} placeholder={`${METHODS.find(m=>m[0]===add.method)?.[1]||''} transaction ID or reference (required)`} value={add.reference} onChange={e=>setAdd({...add,reference:e.target.value})}/></td></tr>}
      </tbody></table></div>
     <div className='mt-4 grid gap-4 border-t border-slate-100 pt-5 text-center sm:grid-cols-3'>
      <div><p className='text-[13px] font-medium text-[#3D6FA8]'>Outstanding</p><p className='mt-1 text-[20px] font-semibold tabular-nums text-[#9D174D]'>{money(out)}</p></div>
      <div><p className='text-[13px] font-medium text-[#3D6FA8]'>Payments Allocated</p><p className='mt-1 text-[20px] font-semibold tabular-nums text-[#2F855A]'>{money(paid)}</p></div>
      <div><p className='text-[13px] font-medium text-[#3D6FA8]'>Invoice Total</p><p className='mt-1 text-[20px] font-semibold tabular-nums text-slate-900'>{money(total)}</p></div></div>
     <div className='mt-6 flex flex-wrap items-center justify-end gap-3'>
      {payDirty&&<p className='mr-auto text-[13px] text-amber-700'>Payment changes are not saved yet. Press Save Changes.</p>}
      {canPay&&!add&&<button type='button' disabled={out<=0.005||['cancelled','refunded'].includes(status)} title={out<=0.005?'This invoice is fully paid':undefined} onClick={startAdd} className='inline-flex h-11 items-center gap-2 rounded-lg bg-[#1976D2] px-5 text-[14.5px] font-semibold text-white hover:brightness-110 disabled:opacity-50'><Plus size={17}/> Add payment</button>}</div>
    </section>}
  </main>
  {rm&&<div className='fixed inset-0 z-[47] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)setRm(null);}}><div role='alertdialog' aria-modal='true' aria-labelledby='rm-t' className='w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl'>
   <h3 id='rm-t' className='text-[17px] font-semibold'>Remove payment {rm.receiptNo}?</h3>
   <p className='mt-2 text-[14px] text-slate-600'>{money(rm.amount)} by {METHODS.find(m=>m[0]===rm.method)?.[1]||rm.method} will be taken off this invoice and the outstanding goes back up. The receipt is kept as voided in the history.</p>
   <label className='label mt-4' htmlFor='rm-why'>Reason</label><input id='rm-why' autoFocus className={field} placeholder='e.g. Entered twice by mistake' value={why} onChange={e=>setWhy(e.target.value)}/>
   {err&&<p className='mt-3 rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700'>{err}</p>}
   <div className='mt-5 flex justify-end gap-2'><button type='button' onClick={()=>setRm(null)} className='btn-outline'>No, keep it</button><button type='button' disabled={busy||!why.trim()} onClick={remove} className='rounded-xl bg-red-600 px-4 py-2 text-[14px] font-semibold text-white hover:brightness-110 disabled:opacity-50'>{busy?'Removing…':'Yes, remove'}</button></div></div></div>}
  {comm&&<div className='fixed inset-0 z-[60] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)setComm(null);}}><div role='dialog' aria-modal='true' aria-labelledby='cm-t' className='w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl'>
   <div className='flex items-start justify-between'><div><h3 id='cm-t' className='text-[18px] font-semibold'>Commission</h3><p className='mt-0.5 text-[13.5px] text-slate-500'>Who earns commission on this invoice ({money(total)}).</p></div><button type='button' aria-label='Close' onClick={()=>setComm(null)} className='grid h-8 w-8 place-items-center rounded-full hover:bg-slate-100'><X size={16}/></button></div>
   <ul className='mt-4 space-y-2'>{comm.map((c,i)=><li key={i} className='flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-3'>
    <select aria-label='Team member' data-native className='h-10 min-w-[180px] flex-1 rounded-lg border border-slate-200 bg-white px-2 text-[14px]' value={c.employee} onChange={e=>setComm(l=>l!.map((x,j)=>j===i?{...x,employee:e.target.value}:x))}><option value=''>Choose team member…</option>{d!.staff.map(s=><option key={s} disabled={comm.some((o,j)=>j!==i&&o.employee===s)}>{s}</option>)}</select>
    <select aria-label='Commission type' data-native className='h-10 rounded-lg border border-slate-200 bg-white px-2 text-[14px]' value={c.basis} onChange={e=>setComm(l=>l!.map((x,j)=>j===i?{...x,basis:e.target.value as any}:x))}><option value='percent'>% of total</option><option value='fixed'>Fixed ৳</option></select>
    <input aria-label='Rate or amount' type='number' min={0} step='0.5' className='h-10 w-24 rounded-lg border border-slate-200 px-2 text-[14px]' value={c.rate} onChange={e=>setComm(l=>l!.map((x,j)=>j===i?{...x,rate:Number(e.target.value)}:x))}/>
    <span className='w-24 text-right text-[14px] font-semibold tabular-nums'>{money(commAmt(c))}</span>
    <button type='button' aria-label='Remove' onClick={()=>setComm(l=>l!.filter((_,j)=>j!==i))} className='grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600'><Trash2 size={15}/></button></li>)}</ul>
   <button type='button' onClick={()=>setComm(l=>[...l!,{employee:'',basis:'percent',rate:10,amount:0}])} className='mt-3 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[14px] font-medium text-[#1976D2] hover:bg-[#EEF5FD]'><Plus size={15}/> Add team member</button>
   <div className='mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-4'><span className='text-[14px] text-slate-600'>Total <b className='text-slate-900'>{money(comm.filter(c=>c.employee).reduce((t,c)=>t+commAmt(c),0))}</b></span><div className='flex gap-2'><button type='button' onClick={()=>setComm(null)} className='btn-outline'>Cancel</button><button type='button' onClick={applyComm} className='rounded-xl bg-[#1976D2] px-4 py-2 text-[14px] font-semibold text-white'>Apply</button></div></div></div></div>}
  {sendDlg&&<div className='fixed inset-0 z-[60] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setSendDlg(false);}}><div role='dialog' aria-modal='true' aria-labelledby='sl-t' className='w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl'>
   <h3 id='sl-t' className='text-[18px] font-semibold'>Send payment link</h3><p className='mt-1 text-[13.5px] text-slate-500'>To {inv.customer}, using the contact details on file.</p>
   <div className='mt-4 grid grid-cols-3 gap-2'>{['WhatsApp','SMS','Email'].map(c=><button key={c} type='button' aria-pressed={chan===c} onClick={()=>setChan(c)} className={`h-11 rounded-xl border text-[14px] ${chan===c?'border-[#1976D2] bg-[#F3F8FD] font-semibold text-[#1565C0]':'border-slate-200 text-slate-700'}`}>{c}</button>)}</div>
   <div className='mt-5 flex justify-end gap-2'><button type='button' onClick={()=>setSendDlg(false)} className='btn-outline'>Cancel</button><button type='button' disabled={busy} onClick={sendLink} className='rounded-xl bg-[#1976D2] px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-50'>{busy?'Sending…':'Send link'}</button></div></div></div>}
 {preview&&<InvoicePreview inv={{id,...inv}} payments={(d?.payments||[]).filter(y=>!['voided','failed'].includes(y.status))} onClose={()=>setPreview(false)}/>}
  {noteDlg&&<div className='fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)setNoteDlg(null);}}><div role='dialog' aria-modal='true' aria-label='Add Note' className='w-full max-w-[460px] rounded-2xl bg-white p-6 shadow-2xl'>
   <div className='flex items-center justify-between'><h3 className='text-[17px] font-semibold'>Add Note</h3><button type='button' aria-label='Close' onClick={()=>setNoteDlg(null)} className='grid h-8 w-8 place-items-center rounded-full text-slate-500 hover:bg-slate-100'><X size={18}/></button></div>
   <label className='mt-4 block text-[12px] font-semibold uppercase tracking-wider text-slate-500' htmlFor='pay-note'>Add note</label>
   <textarea id='pay-note' autoFocus rows={4} maxLength={500} value={noteDlg.text} onChange={e=>setNoteDlg({...noteDlg,text:e.target.value})} className='mt-1.5 w-full rounded-lg border border-slate-200 p-3 text-[14px] outline-none focus:border-[#1976D2]'/>
   <p className='text-right text-[12px] text-slate-400'>{noteDlg.text.length}/500</p>
   <div className='mt-3 flex justify-end gap-2'><button type='button' onClick={()=>setNoteDlg(null)} className='btn-outline'>Cancel</button><button type='button' disabled={busy} onClick={saveNote} className='rounded-xl bg-[#1976D2] px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-50'>Save</button></div></div></div>}
  {leave&&<div className='fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4'><div role='alertdialog' aria-modal='true' aria-label='Unsaved changes' className='w-full max-w-[440px] rounded-2xl bg-white p-6 shadow-2xl'>
   <div className='flex gap-3'><span className='grid h-9 w-9 shrink-0 place-items-center rounded-full bg-amber-50 text-amber-600'><AlertTriangle size={18}/></span><div><h3 className='text-[17px] font-semibold'>Unsaved changes</h3><p className='mt-1 text-[14px] text-slate-600'>You have unsaved changes on this invoice. Would you like to save them before leaving?</p></div></div>
   <div className='mt-5 flex justify-end gap-2'><button type='button' onClick={()=>setLeave(false)} className='btn-outline'>Keep editing</button><button type='button' onClick={()=>{setLeave(false);onClose();}} className='rounded-xl bg-red-600 px-4 py-2 text-[14px] font-semibold text-white'>Discard</button><button type='button' disabled={busy} onClick={async()=>{setLeave(false);if(await save())onClose();}} className='rounded-xl bg-[#1976D2] px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-50'>Save Changes</button></div></div></div>}
 </div>;
}
