'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {Mail,MailCheck,MailWarning,AlertTriangle,PackageX,Pencil,Search,X as XIcon,Download,Clock,Send,Truck,CheckCircle2} from 'lucide-react';
import {api} from '@/lib/api';
import {downloadCsv,fmtDate} from '@/lib/format';
import {Modal,useToast} from '../ui';
import {useAuth} from '../AuthProvider';

type Item={id:string;name:string;sku:string;unit:string;quantity:number;reorderLevel:number;reorderQty:number;orderQty:number;lastReorderAt:string;waiting:boolean;out:boolean};
type Group={supplier:string;known:boolean;email:string;contact:string;lastEmailAt:string;lastStatus:string;items:Item[];pending:number};
type Ov={autoEmail:boolean;emailConfigured:boolean;cooldownDays:number;lowCount:number;outCount:number;suppliers:Group[];lastRun:string};
type Req={id:string;status:string;created_at:string;payload:Record<string,any>};

const ago=(iso?:string)=>{if(!iso)return '';const m=Math.round((Date.now()-Date.parse(iso))/60000);if(isNaN(m))return '';if(m<1)return 'just now';if(m<60)return `${m} min ago`;if(m<1440)return `${Math.floor(m/60)} h ago`;return `${Math.floor(m/1440)} d ago`;};
const CAN=['super_admin','clinic_admin','branch_manager','inventory_manager'];

export default function ReorderView({refreshKey,onDone}:{refreshKey:number;onDone?:()=>void}){
 const toast=useToast();const {user}=useAuth();const canAct=!!user&&CAN.includes(user.role);
 const [tab,setTab]=useState<'todo'|'history'>('todo');
 const [d,setD]=useState<Ov|null>(null);const [err,setErr]=useState('');const [busy,setBusy]=useState('');
 const [q,setQ]=useState('');const [sup,setSup]=useState('');const [state,setState]=useState<'all'|'out'|'pending'|'waiting'>('all');
 const [edit,setEdit]=useState<Item|null>(null);const [lvl,setLvl]=useState('');const [oq,setOq]=useState('');
 const [hist,setHist]=useState<Req[]|null>(null);const [hSup,setHSup]=useState('');const [hStatus,setHStatus]=useState('');const [hRange,setHRange]=useState<'all'|'7'|'30'>('all');const [open,setOpen]=useState('');

 const load=useCallback(()=>{setErr('');api<Ov>('/system/reorder').then(setD).catch(e=>setErr(e.message));},[]);
 const loadHist=useCallback(()=>{api<any>('/modules/reorderrequests?limit=500&sort=created_at&dir=DESC').then(r=>setHist(r.data)).catch(()=>setHist([]));},[]);
 useEffect(()=>{load();loadHist();},[load,loadHist,refreshKey]);

 const send=async(supplier?:string,force=false)=>{
  setBusy(supplier||'*');
  try{const r:any=await api('/system/reorder/send',{method:'POST',body:JSON.stringify({supplier,force})});
   const res=r.results as any[];const sent=res.filter(x=>x.status==='sent').length,queued=res.filter(x=>x.status==='queued').length,failed=res.filter(x=>x.status==='failed');
   const skipped=res.filter(x=>x.status==='skipped');
   if(failed.length)toast.push('err',`${failed[0].supplier}: ${failed[0].error}`);
   else if(sent)toast.push('ok',`Email sent to ${sent} supplier${sent===1?'':'s'}`);
   else if(queued)toast.push('info',`${queued} request${queued===1?'':'s'} saved. Email is not set up yet, so nothing was sent.`);
   else toast.push('info',skipped[0]?.reason||'Nothing to send');
   load();loadHist();onDone?.();
  }catch(e:any){toast.push('err',e.message)}finally{setBusy('')}
 };
 const toggleAuto=async()=>{if(!d)return;const next=!d.autoEmail;setD({...d,autoEmail:next});try{await api('/system/reorder/auto',{method:'POST',body:JSON.stringify({on:next})});toast.push('ok',next?'Suppliers will be emailed automatically':'Automatic emails are off');}catch(e:any){setD(d);toast.push('err',e.message)}};
 const saveLevel=async()=>{if(!edit)return;setBusy('edit');try{await api(`/modules/products/${edit.id}`,{method:'PATCH',body:JSON.stringify({reorderLevel:Number(lvl)||0,reorderQty:Number(oq)||0})});toast.push('ok','Saved');setEdit(null);load();}catch(e:any){toast.push('err',e.message)}finally{setBusy('')}};

 const groups=useMemo(()=>{
  if(!d)return [];const s=q.toLowerCase();
  return d.suppliers.filter(g=>!sup||g.supplier===sup).map(g=>({...g,items:g.items.filter(i=>(!s||`${i.name} ${i.sku} ${g.supplier}`.toLowerCase().includes(s))&&(state==='all'||(state==='out'&&i.out)||(state==='pending'&&!i.waiting)||(state==='waiting'&&i.waiting)))})).filter(g=>g.items.length);
 },[d,q,sup,state]);
 const anyFilter=!!(q||sup||state!=='all');
 const pendingSuppliers=d?d.suppliers.filter(g=>g.supplier!=='No supplier set'&&g.pending>0&&g.email).length:0;

 const histRows=useMemo(()=>{if(!hist)return [];const lim=hRange==='all'?0:Date.now()-Number(hRange)*864e5;return hist.filter(r=>(!hSup||r.payload.supplier===hSup)&&(!hStatus||r.status===hStatus)&&(!lim||Date.parse(String(r.payload.sentAt||r.created_at))>=lim));},[hist,hSup,hStatus,hRange]);
 const exp=()=>downloadCsv('reorder-emails.csv',[{key:'sentAt',label:'Date'},{key:'supplier',label:'Supplier'},{key:'email',label:'Email'},{key:'itemCount',label:'Items'},{key:'items',label:'Products'},{key:'trigger',label:'Sent by'},{key:'status',label:'Status'},{key:'error',label:'Note'}],histRows.map(r=>({...r.payload,status:r.status})));
 const sel='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none focus:border-teal';

 if(err)return <div className='panel text-red-600 text-sm'>{err}</div>;
 return <div className='space-y-6'>
  {/* hero */}
  <section className='rounded-3xl bg-gradient-to-br from-teal to-[#24505a] text-white p-6 md:p-7 relative overflow-hidden'>
   <div className='absolute -right-10 -top-10 w-48 h-48 rounded-full bg-white/5'/><div className='absolute right-24 -bottom-16 w-40 h-40 rounded-full bg-gold/10'/>
   <div className='relative flex flex-wrap items-end justify-between gap-6'>
    <div><p className='text-[12px] uppercase tracking-[.18em] text-white/60'>Inventory · low stock</p>
     <p className='text-4xl md:text-5xl font-semibold mt-2 leading-none'>{d?d.lowCount:'–'} <span className='text-lg font-normal text-white/70'>product{d?.lowCount===1?'':'s'} to restock</span></p>
     <p className='text-sm text-white/70 mt-3'>{d?`${d.outCount} out of stock · ${d.suppliers.filter(g=>g.supplier!=='No supplier set').length} supplier${d.suppliers.length===1?'':'s'} involved`:'Loading…'}</p></div>
    {canAct&&<button className='inline-flex items-center gap-2 bg-gold text-teal font-semibold rounded-full px-5 py-3 hover:brightness-105 disabled:opacity-60' disabled={!d||!pendingSuppliers||busy==='*'} onClick={()=>send()}><Send size={16}/>{busy==='*'?'Sending…':pendingSuppliers?`Email ${pendingSuppliers} supplier${pendingSuppliers===1?'':'s'} now`:'Nothing to send'}</button>}
   </div></section>

  {/* automatic emails */}
  {d&&<section className='bg-white rounded-3xl border border-slate-100 p-5 flex flex-wrap items-center justify-between gap-4'>
   <div className='flex items-start gap-3 max-w-2xl'><span className={`w-10 h-10 rounded-xl grid place-items-center shrink-0 ${d.autoEmail?'bg-green-50 text-green-700':'bg-slate-100 text-slate-500'}`}>{d.autoEmail?<MailCheck size={19}/>:<Mail size={19}/>}</span>
    <div><p className='font-medium text-sm'>Automatic supplier emails</p>
     <p className='text-[12.5px] text-muted mt-0.5'>{d.autoEmail?`On: the system checks stock every 30 minutes and emails each supplier a list of products at or below their reorder level. The same product is not emailed again for ${d.cooldownDays} days.`:'Off: nothing is emailed by itself. You can still send a request yourself with the buttons below.'}{d.lastRun?` Last check ${ago(d.lastRun)}.`:''}</p>
     {!d.emailConfigured&&<p className='text-[12.5px] text-amber-700 mt-1.5 inline-flex items-start gap-1.5'><AlertTriangle size={14} className='mt-0.5 shrink-0'/>Email sending is not set up yet. Requests are saved in “Email history” but not sent. Ask your developer to add the SMTP details (SMTP_HOST, SMTP_USER, SMTP_PASS) to the server.</p>}</div></div>
   {canAct&&<button role='switch' aria-checked={d.autoEmail} aria-label='Automatic supplier emails' onClick={toggleAuto} className={`relative w-11 h-6 rounded-full transition ${d.autoEmail?'bg-teal':'bg-slate-300'}`}><span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${d.autoEmail?'left-[22px]':'left-0.5'}`}/></button>}
  </section>}

  {/* tabs */}
  <div className='inline-flex rounded-full bg-white border border-slate-200 p-1' role='tablist'>{([['todo','To reorder'],['history','Email history']] as const).map(([k,l])=><button key={k} role='tab' aria-selected={tab===k} onClick={()=>setTab(k)} className={`px-4 py-1.5 rounded-full text-[13px] transition ${tab===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}{k==='history'&&hist?` ${hist.length}`:''}</button>)}</div>

  {tab==='todo'&&<>
   <div className='flex flex-wrap items-center gap-2 no-print'>
    <div className='relative flex-1 min-w-[200px] max-w-xs'><Search size={15} className='absolute left-3.5 top-2.5 text-muted'/><input aria-label='Search products' className='w-full rounded-full bg-white border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-teal' placeholder='Search product or supplier…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select aria-label='Supplier' className={sel} value={sup} onChange={e=>setSup(e.target.value)}><option value=''>All suppliers</option>{(d?.suppliers||[]).map(g=><option key={g.supplier}>{g.supplier}</option>)}</select>
    <div className='inline-flex rounded-full bg-white border border-slate-200 p-1' role='group' aria-label='Show'>{([['all','All'],['out','Out of stock'],['pending','Not emailed yet'],['waiting','Already emailed']] as const).map(([k,l])=><button key={k} onClick={()=>setState(k)} aria-pressed={state===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${state===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
    {anyFilter&&<button className='text-[13px] text-teal hover:underline inline-flex items-center gap-1' onClick={()=>{setQ('');setSup('');setState('all');}}><XIcon size={13}/> Clear filters</button>}</div>

   {!d?<div className='grid md:grid-cols-2 gap-4'>{[0,1].map(i=><div key={i} className='h-64 rounded-3xl bg-white border border-slate-100 animate-pulse'/>)}</div>
   :groups.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center'>{d.lowCount===0?<><CheckCircle2 size={28} className='mx-auto text-green-600 mb-2'/><p className='font-medium'>Everything is well stocked</p><p className='text-sm text-muted mt-1'>Set a reorder level on a product and it will appear here when it runs low.</p></>:<p className='text-sm text-muted'>No products match these filters.</p>}</div>
   :<div className='grid lg:grid-cols-2 gap-5'>{groups.map(g=>{const none=g.supplier==='No supplier set';const waitingAll=g.items.every(i=>i.waiting);
    return <article key={g.supplier} className='bg-white rounded-3xl border border-slate-100 overflow-hidden flex flex-col'>
     <header className='px-5 pt-5 pb-4 flex items-start gap-3'>
      <span className='w-11 h-11 rounded-2xl bg-cream text-teal grid place-items-center shrink-0'><Truck size={20}/></span>
      <div className='min-w-0 flex-1'><h3 className='font-semibold leading-tight truncate'>{g.supplier}</h3>
       <p className='text-[12.5px] mt-0.5 truncate'>{none?<span className='text-amber-700'>Set a supplier on these products to email them</span>:g.email?<span className='text-muted'>{g.email}</span>:<span className='text-amber-700 inline-flex items-center gap-1'><MailWarning size={13}/> No email on file{g.known?'':' (supplier not in the list)'}</span>}</p></div>
      <span className={`text-[11.5px] rounded-full px-2.5 py-1 whitespace-nowrap ${waitingAll?'bg-green-50 text-green-700':'bg-amber-50 text-amber-800'}`}>{waitingAll?`Emailed ${ago(g.lastEmailAt||g.items[0].lastReorderAt)}`:`${g.pending} to email`}</span></header>
     <ul className='px-5 divide-y divide-slate-100 flex-1'>{g.items.map(i=>{const pct=Math.min(100,i.reorderLevel?i.quantity/i.reorderLevel*100:0);
      return <li key={i.id} className='py-3'>
       <div className='flex items-start gap-3'><div className='min-w-0 flex-1'><p className='text-sm font-medium truncate'>{i.name}</p><p className='text-[12px] text-muted truncate'>{i.sku}{i.unit?` · ${i.unit}`:''}</p></div>
        <div className='text-right shrink-0'><p className='text-[12.5px]'><b className={i.out?'text-red-600':'text-amber-700'}>{i.quantity}</b><span className='text-muted'> / {i.reorderLevel}</span></p><p className='text-[11.5px] text-muted'>order <b className='text-ink'>{i.orderQty}</b></p></div>
        {canAct&&<button aria-label={`Edit reorder level for ${i.name}`} title='Change reorder level' className='icon-btn' onClick={()=>{setEdit(i);setLvl(String(i.reorderLevel||''));setOq(String(i.reorderQty||''));}}><Pencil size={14}/></button>}</div>
       <div className='flex items-center gap-2 mt-2'><div className='flex-1 h-1.5 rounded-full bg-slate-100'><div className={`h-1.5 rounded-full ${i.out?'bg-red-500':pct<50?'bg-amber-500':'bg-amber-300'}`} style={{width:`${Math.max(pct,i.quantity>0?4:0)}%`}}/></div>
        {i.out&&<span className='text-[11px] text-red-600 inline-flex items-center gap-1'><PackageX size={11}/> out</span>}{i.waiting&&<span className='text-[11px] text-green-700 inline-flex items-center gap-1'><Clock size={11}/> emailed {ago(i.lastReorderAt)}</span>}</div></li>;})}</ul>
     {canAct&&!none&&<footer className='px-5 py-4 border-t border-slate-100 mt-2 flex items-center justify-between gap-3'>
      <span className='text-[12px] text-muted'>{g.items.length} product{g.items.length===1?'':'s'}</span>
      <button className={waitingAll?'btn-outline !rounded-full':'btn-primary !rounded-full'} disabled={!g.email||busy===g.supplier} title={g.email?'':'Add an email address to this supplier first'} onClick={()=>send(g.supplier,waitingAll)}><Mail size={14}/> {busy===g.supplier?'Sending…':waitingAll?'Email again':`Email ${g.supplier.split(' ')[0]}`}</button></footer>}
    </article>;})}</div>}
  </>}

  {tab==='history'&&<>
   <div className='flex flex-wrap items-center gap-2 no-print'>
    <select aria-label='Supplier' className={sel} value={hSup} onChange={e=>setHSup(e.target.value)}><option value=''>All suppliers</option>{[...new Set((hist||[]).map(r=>String(r.payload.supplier)))].sort().map(s=><option key={s}>{s}</option>)}</select>
    <div className='inline-flex rounded-full bg-white border border-slate-200 p-1' role='group' aria-label='Status'>{([['','Any status'],['sent','Sent'],['queued','Saved only'],['failed','Failed']] as const).map(([k,l])=><button key={k||'any'} onClick={()=>setHStatus(k)} aria-pressed={hStatus===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${hStatus===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
    <div className='inline-flex rounded-full bg-white border border-slate-200 p-1' role='group' aria-label='Period'>{([['all','All time'],['7','7 days'],['30','30 days']] as const).map(([k,l])=><button key={k} onClick={()=>setHRange(k)} aria-pressed={hRange===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${hRange===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
    <button className='btn-outline !rounded-full ml-auto' onClick={exp} disabled={!histRows.length}><Download size={14}/> CSV</button></div>
   {!hist?<div className='h-40 rounded-3xl bg-white border border-slate-100 animate-pulse'/>
   :histRows.length===0?<div className='bg-white rounded-3xl border border-slate-100 py-14 text-center text-sm text-muted'>No supplier emails yet.</div>
   :<div className='bg-white rounded-3xl border border-slate-100 divide-y divide-slate-100 overflow-hidden'>{histRows.map(r=>{const p=r.payload;const on=open===r.id;const st=r.status;
    return <div key={r.id}><button className='w-full text-left flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 hover:bg-slate-50/70' onClick={()=>setOpen(on?'':r.id)} aria-expanded={on}>
     <span className={`w-9 h-9 rounded-full grid place-items-center shrink-0 ${st==='sent'?'bg-green-50 text-green-700':st==='failed'?'bg-red-50 text-red-600':'bg-slate-100 text-slate-500'}`}>{st==='sent'?<MailCheck size={16}/>:st==='failed'?<MailWarning size={16}/>:<Mail size={16}/>}</span>
     <div className='min-w-0 flex-1 basis-48'><p className='font-medium text-sm truncate'>{p.supplier}</p><p className='text-[12px] text-muted truncate'>{p.email||'no email'} · {p.itemCount} product{p.itemCount===1?'':'s'}</p></div>
     <span className='text-[12px] text-muted w-28'>{fmtDate(String(p.sentAt||r.created_at))}</span>
     <span className='text-[11.5px] rounded-full px-2 py-0.5 bg-slate-100 text-slate-600'>{p.trigger==='auto'?'Automatic':'By hand'}</span>
     <span className={`text-[11.5px] rounded-full px-2.5 py-0.5 ${st==='sent'?'bg-green-50 text-green-700':st==='failed'?'bg-red-50 text-red-700':'bg-amber-50 text-amber-800'}`}>{st==='sent'?'Sent':st==='failed'?'Failed':'Saved, not sent'}</span></button>
     {on&&<div className='px-5 pb-4 pl-[68px] text-[13px]'><p className='text-muted mb-1'>{p.subject}</p><pre className='whitespace-pre-wrap font-sans text-slate-700 bg-slate-50 rounded-xl p-3'>{p.items}</pre>{p.error&&<p className={`mt-2 text-[12.5px] ${st==='failed'?'text-red-600':'text-amber-700'}`}>{p.error}</p>}</div>}</div>;})}</div>}
  </>}

  {edit&&<Modal title={edit.name} eyebrow='Reorder level' onClose={()=>setEdit(null)}>
   <div className='p-6 space-y-4'>
    <p className='text-sm text-muted'>When stock is at or below the reorder level, the supplier is asked to send more. Currently <b className='text-ink'>{edit.quantity}</b> in stock.</p>
    <div className='grid sm:grid-cols-2 gap-4'>
     <div><label className='label'>Reorder level</label><input type='number' min={0} className='field' value={lvl} onChange={e=>setLvl(e.target.value)} autoFocus/><p className='text-[11.5px] text-muted mt-1'>Email the supplier at or below this many.</p></div>
     <div><label className='label'>How many to order</label><input type='number' min={0} className='field' value={oq} onChange={e=>setOq(e.target.value)} placeholder='Automatic'/><p className='text-[11.5px] text-muted mt-1'>Leave empty to let the system suggest.</p></div></div>
    <div className='flex justify-end gap-2'><button className='btn-outline' onClick={()=>setEdit(null)}>Cancel</button><button className='btn-primary' disabled={busy==='edit'} onClick={saveLevel}>{busy==='edit'?'Saving…':'Save'}</button></div></div></Modal>}
 </div>;
}
