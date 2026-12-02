'use client';
// Point of sale: pick services and packages for a patient, set quantity, price, discount and who did it,
// then continue to payment. The same screen edits the items of a draft invoice.
import React,{useEffect,useMemo,useState} from 'react';
import {Boxes,Lock,Minus,Package,Plus,Search,ShoppingCart,Sparkles,Trash2,X} from 'lucide-react';
import {api} from '@/lib/api';
import {money} from '@/lib/format';
import {useToast} from '../ui';

type Item={kind:'service'|'package';name:string;price:number;category:string;sessions?:number;duration?:number};
type Line={kind:'service'|'package';name:string;quantity:number;unitPrice:string;discount:string;employee:string;locked?:boolean;sessions?:number};
const n=(v:any)=>Number(v)||0;
const lineTotal=(l:Line)=>Math.max(0,l.quantity*n(l.unitPrice)-n(l.discount));

export default function NewSale({patient:initialPatient='',invoiceId,preset=[],appointment,onClose,onDone}:{patient?:string;invoiceId?:string;preset?:{kind:'service'|'package';name:string;employee?:string}[];appointment?:string;onClose:()=>void;onDone:(invoiceId:string)=>void}){
 const toast=useToast();
 const [items,setItems]=useState<Item[]|null>(null);const [staff,setStaff]=useState<string[]>([]);
 const [tab,setTab]=useState<'service'|'package'>('service');const [cat,setCat]=useState('');const [q,setQ]=useState('');
 const [patient,setPatient]=useState(initialPatient);const [pq,setPq]=useState('');const [hits,setHits]=useState<any[]>([]);
 const [card,setCard]=useState<any>(null);const [cart,setCart]=useState<Line[]>([]);const [busy,setBusy]=useState(false);const [invNo,setInvNo]=useState('');
 useEffect(()=>{Promise.all([api<any>('/modules/services?limit=1000'),api<any>('/modules/packages?limit=500'),api<any>('/modules/staff?limit=300').catch(()=>({data:[]}))]).then(([s,p,st])=>{
   const list:Item[]=[...(s.data||[]).filter((x:any)=>x.status==='active').map((x:any)=>({kind:'service' as const,name:String(x.payload.name),price:n(x.payload.price),category:String(x.payload.category||'Other'),duration:n(x.payload.duration)})),
    ...(p.data||[]).filter((x:any)=>x.status==='published').map((x:any)=>({kind:'package' as const,name:String(x.payload.name),price:n(x.payload.price),category:'Packages',sessions:n(x.payload.sessions)}))];
   setItems(list);setStaff([...new Set((st.data||[]).filter((x:any)=>x.status==='active').map((x:any)=>String(x.payload.name||'')))].filter(Boolean).sort() as string[]);
   if(!invoiceId&&preset.length){const add:Line[]=[];for(const pr of preset){const it=list.find(i=>i.kind===pr.kind&&i.name.toLowerCase()===pr.name.toLowerCase());if(it)add.push({kind:it.kind,name:it.name,quantity:1,unitPrice:String(it.price),discount:'',employee:pr.employee||'',sessions:it.sessions});}
    if(add.length)setCart(add);else if(preset.length)toast.push('err',`"${preset[0].name}" is not in the service list. Pick the service below.`);}
  }).catch(e=>toast.push('err',e.message));},[]);// eslint-disable-line react-hooks/exhaustive-deps
 // editing a draft invoice: start from its items
 useEffect(()=>{if(!invoiceId)return;api<any>(`/modules/invoices/${invoiceId}`).then(r=>{const row=r.data||r;const p=row.payload;setPatient(String(p.customer||''));setInvNo(String(p.invoiceNo||''));
  setCart((p.lines||[]).map((l:any)=>({kind:l.itemType==='package'?'package':'service',name:String(l.description),quantity:n(l.quantity)||1,unitPrice:String(n(l.unitPrice)),discount:n(l.discount)?String(n(l.discount)):'',employee:String(l.employee||''),locked:l.itemType==='package',sessions:l.sessions})));}).catch(e=>toast.push('err',e.message));},[invoiceId]);// eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{if(!patient){setCard(null);return;}api<any>(`/modules/patients/card?name=${encodeURIComponent(patient)}`).then(setCard).catch(()=>setCard(null));},[patient]);
 useEffect(()=>{if(patient||!pq.trim()){setHits([]);return;}const t=setTimeout(()=>api<any>(`/modules/patients?q=${encodeURIComponent(pq)}&limit=8`).then(r=>setHits((r.data||[]).filter((x:any)=>x.status==='active'))).catch(()=>setHits([])),220);return()=>clearTimeout(t);},[pq,patient]);
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[onClose]);

 const pool=(items||[]).filter(i=>i.kind===tab);
 const cats=useMemo(()=>{const m=new Map<string,number>();for(const i of pool)m.set(i.category,(m.get(i.category)||0)+1);return [...m.entries()].sort((a,b)=>a[0].localeCompare(b[0]));},[items,tab]);// eslint-disable-line react-hooks/exhaustive-deps
 const shown=pool.filter(i=>(!cat||i.category===cat)&&(!q.trim()||i.name.toLowerCase().includes(q.trim().toLowerCase())));
 const prev=useMemo(()=>{const seen=new Set<string>();const out:{name:string;at:string;doctor:string;price:number}[]=[];
  for(const inv of [...(card?.invoices||[])].sort((a:any,b:any)=>String(b.issueDate||b.created_at).localeCompare(String(a.issueDate||a.created_at))))for(const l of inv.lines||[])if(l.itemType!=='package'&&!seen.has(String(l.description).toLowerCase())){seen.add(String(l.description).toLowerCase());out.push({name:String(l.description),at:String(inv.issueDate||'').slice(0,10),doctor:String(l.employee||l.doctor||''),price:n(l.unitPrice)});}
  return out.slice(0,4);},[card]);
 const outstanding=(card?.invoices||[]).filter((i:any)=>!['draft','cancelled','refunded'].includes(i.status)).reduce((s:number,i:any)=>s+n(i.balance),0);
 const add=(it:Item)=>{if(tab==='package'&&invoiceId){toast.push('err','Packages are sold on a new sale, not added to an existing invoice.');return;}
  setCart(c=>{const i=c.findIndex(l=>!l.locked&&l.kind===it.kind&&l.name===it.name);if(i>=0)return c.map((l,j)=>j===i?{...l,quantity:Math.min(50,l.quantity+1)}:l);return [...c,{kind:it.kind,name:it.name,quantity:1,unitPrice:String(it.price),discount:'',employee:'',sessions:it.sessions}];});};
 const set=(i:number,p:Partial<Line>)=>setCart(c=>c.map((l,j)=>j===i?{...l,...p}:l));
 const subtotal=cart.reduce((s,l)=>s+l.quantity*n(l.unitPrice),0);const disc=cart.reduce((s,l)=>s+Math.min(l.quantity*n(l.unitPrice),n(l.discount)),0);
 const go=async()=>{if(!patient){toast.push('err','Choose the patient first.');return;}if(!cart.length){toast.push('err','Add a service or package.');return;}
  setBusy(true);const lines=cart.filter(l=>!l.locked).map(l=>({kind:l.kind,name:l.name,quantity:l.quantity,unitPrice:l.unitPrice,discount:l.discount,employee:l.employee}));
  try{if(invoiceId){await api(`/modules/invoices/${invoiceId}/lines`,{method:'PUT',body:JSON.stringify({lines})});toast.push('ok','Items saved.');onDone(invoiceId);}
   else{const r:any=await api('/modules/invoices/sale',{method:'POST',body:JSON.stringify({customer:patient,appointment,lines})});toast.push('ok',`Invoice ${r.invoiceNo} created.`);onDone(r.id);}}
  catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};

 return <div className='fixed inset-0 z-[71] flex bg-slate-900/30' role='dialog' aria-modal='true' aria-label={invoiceId?`Edit items — ${invNo}`:'New sale'}>
  <div className='m-0 flex h-full w-full overflow-hidden bg-[#F6F8F8] md:m-4 md:h-[calc(100%-2rem)] md:rounded-3xl md:shadow-2xl'>
   {/* catalogue */}
   <nav aria-label='Catalogue' className='hidden w-[84px] shrink-0 flex-col items-center gap-2 border-r border-slate-200 bg-white py-4 sm:flex'>
    {([['service','Services',Sparkles],['package','Packages',Package]] as const).map(([k,l,I])=><button key={k} type='button' onClick={()=>{setTab(k);setCat('');}} aria-current={tab===k?'page':undefined} className={`flex w-[68px] flex-col items-center gap-1 rounded-xl py-2 text-[11.5px] ${tab===k?'bg-[#E3F2FD] text-[#1565C0]':'text-slate-500 hover:bg-slate-50'}`}><I size={20}/>{l}</button>)}</nav>
   <section className='flex min-w-0 flex-1 flex-col'>
    <header className='flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-5 py-3'>
     <p className='text-[17px] font-semibold'>{invoiceId?`Edit items · ${invNo}`:'New sale'}</p>
     <div className='flex gap-1 sm:hidden'>{(['service','package'] as const).map(k=><button key={k} type='button' onClick={()=>{setTab(k);setCat('');}} className={`rounded-full px-3 py-1 text-[13px] capitalize ${tab===k?'bg-[#1976D2] text-white':'bg-slate-100'}`}>{k}s</button>)}</div>
     <div className='relative ml-auto w-full max-w-sm'><Search size={15} className='absolute left-3 top-3 text-slate-400'/><input aria-label='Search the catalogue' className='field !rounded-full pl-9' placeholder='Search by name' value={q} onChange={e=>setQ(e.target.value)}/></div>
    </header>
    <div className='flex gap-2 overflow-x-auto border-b border-slate-200 bg-white px-5 py-2.5'>
     <button type='button' onClick={()=>setCat('')} className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] ${!cat?'bg-[#1976D2] text-white':'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>All <span className='opacity-70'>{pool.length}</span></button>
     {cats.map(([c,k])=><button key={c} type='button' onClick={()=>setCat(c)} className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] ${cat===c?'bg-[#1976D2] text-white':'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>{c} <span className='opacity-70'>{k}</span></button>)}</div>
    <div className='flex-1 overflow-y-auto p-5'>
     {tab==='service'&&prev.length>0&&!q&&!cat&&<div className='mb-5'><p className='mb-2 text-[11px] font-semibold uppercase tracking-[.14em] text-muted'>Previously purchased</p>
      <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>{prev.map(x=>{const it=(items||[]).find(i=>i.kind==='service'&&i.name.toLowerCase()===x.name.toLowerCase());return <button key={x.name} type='button' disabled={!it} onClick={()=>it&&add(it)} className='rounded-2xl border border-[#BBDEFB] bg-[#F3F9FE] p-3 text-left hover:border-[#1976D2] disabled:opacity-50'><p className='text-[14px] font-medium'>{x.name}</p><p className='text-[11.5px] text-muted'>{x.at}{x.doctor?` · ${x.doctor}`:''}</p><p className='mt-1 text-[13px] tabular-nums'>{money(x.price)}</p></button>;})}</div></div>}
     {items===null?<div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>{Array.from({length:8}).map((_,i)=><div key={i} className='h-24 animate-pulse rounded-2xl bg-white'/>)}</div>
     :!shown.length?<p className='rounded-2xl border border-dashed border-slate-200 py-12 text-center text-sm text-muted'>Nothing matches.</p>
     :<div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>{shown.map(it=><button key={it.kind+it.name} type='button' onClick={()=>add(it)} className='flex min-h-[96px] flex-col justify-between rounded-2xl border border-slate-100 bg-white p-3 text-left shadow-sm transition hover:border-[#1976D2] hover:shadow-md'>
      <span className='flex items-start justify-between gap-2'><span className='text-[14px] font-medium leading-snug text-slate-900'>{it.name}</span>{it.sessions?<span className='shrink-0 rounded-full bg-[#E3F2FD] px-2 py-0.5 text-[11px] text-[#1565C0]'>{it.sessions} sessions</span>:null}</span>
      <span className='mt-2 flex items-end justify-between'><span className='text-[14px] font-semibold tabular-nums'>{money(it.price)}</span>{it.duration?<span className='text-[11.5px] text-muted'>{it.duration} min</span>:null}</span></button>)}</div>}
    </div>
   </section>
   {/* patient and cart */}
   <aside className='flex w-full max-w-[380px] shrink-0 flex-col border-l border-slate-200 bg-white'>
    <div className='flex items-start gap-3 border-b border-slate-100 p-4'>
     {patient?<><span className='grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#E3F2FD] text-[13px] font-semibold text-[#1565C0]'>{patient.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()}</span>
      <div className='min-w-0 flex-1'><p className='truncate text-[15px] font-semibold'>{patient}</p><p className='truncate text-[12px] text-muted'>{card?.patient?.email||card?.patient?.phone||''}</p>
       {outstanding>0&&<p className='mt-1 inline-block rounded-full bg-[#FCE8EC] px-2.5 py-0.5 text-[11.5px] font-medium text-[#B42343]'>Outstanding balance of {money(outstanding)} is due</p>}</div>
      {!invoiceId&&!initialPatient&&<button type='button' aria-label='Choose another patient' onClick={()=>{setPatient('');setPq('');}} className='icon-btn'><X size={15}/></button>}</>
     :<div className='relative w-full'><label className='label' htmlFor='ns-pt'>Patient</label><input id='ns-pt' className='field' placeholder='Search by name, ID or phone' value={pq} onChange={e=>setPq(e.target.value)} autoComplete='off'/>
      {hits.length>0&&<ul className='absolute left-0 right-0 z-10 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg'>{hits.map(h=><li key={h.id}><button type='button' className='block w-full px-4 py-2 text-left text-[14px] hover:bg-slate-50' onClick={()=>{setPatient(String(h.payload.name));setHits([]);}}><b className='font-medium'>{h.payload.name}</b><span className='block text-[12px] text-muted'>{[h.payload.patientCode,h.payload.phone].filter(Boolean).join(' · ')}</span></button></li>)}</ul>}</div>}
     <button type='button' aria-label='Close' onClick={onClose} className='icon-btn'><X size={17}/></button>
    </div>
    <div className='flex-1 overflow-y-auto p-4'>
     {!cart.length?<div className='grid h-full place-items-center text-center'><div><span className='mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#E3F2FD] text-[#1976D2]'><ShoppingCart size={28}/></span><p className='mt-3 font-medium'>Your cart is empty</p><p className='text-[13px] text-muted'>Add items to check out</p></div></div>
     :<ul className='space-y-3'>{cart.map((l,i)=><li key={i} className='rounded-2xl border border-slate-100 p-3'>
       <div className='flex items-start gap-2'>{l.kind==='package'?<Boxes size={16} className='mt-0.5 shrink-0 text-[#1976D2]'/>:<Sparkles size={16} className='mt-0.5 shrink-0 text-[#1976D2]'/>}
        <p className='min-w-0 flex-1 text-[14px] font-medium'>{l.name}{l.sessions?<span className='block text-[11.5px] font-normal text-muted'>{l.sessions} sessions included</span>:null}</p>
        <span className='text-[14px] font-semibold tabular-nums'>{money(lineTotal(l))}</span>
        {l.locked?<Lock size={14} className='mt-1 text-slate-400' aria-label='Sold package (cannot change here)'/>:<button type='button' aria-label={`Remove ${l.name}`} onClick={()=>setCart(c=>c.filter((_,j)=>j!==i))} className='text-slate-400 hover:text-red-600'><Trash2 size={15}/></button>}</div>
       {!l.locked&&<div className='mt-2 grid grid-cols-[auto_1fr_1fr] items-end gap-2'>
        <div><span className='label !mb-1'>Qty</span><div className='flex items-center rounded-lg border border-slate-200'><button type='button' aria-label='Less' onClick={()=>set(i,{quantity:Math.max(1,l.quantity-1)})} className='px-2 py-1.5 text-slate-500 hover:text-slate-900'><Minus size={13}/></button><span className='w-6 text-center text-[13px] tabular-nums'>{l.quantity}</span><button type='button' aria-label='More' onClick={()=>set(i,{quantity:Math.min(50,l.quantity+1)})} className='px-2 py-1.5 text-slate-500 hover:text-slate-900'><Plus size={13}/></button></div></div>
        <label className='block'><span className='label !mb-1'>Price</span><input type='number' min={0} className='field !py-1.5' value={l.unitPrice} onChange={e=>set(i,{unitPrice:e.target.value})}/></label>
        <label className='block'><span className='label !mb-1'>Discount</span><input type='number' min={0} className='field !py-1.5' placeholder='0' value={l.discount} onChange={e=>set(i,{discount:e.target.value})}/></label>
        <label className='col-span-3 block'><span className='label !mb-1'>Employee</span><select data-native className='field !py-1.5' value={l.employee} onChange={e=>set(i,{employee:e.target.value})}><option value=''>Not set</option>{staff.map(s=><option key={s}>{s}</option>)}</select></label></div>}
      </li>)}</ul>}
    </div>
    <div className='border-t border-slate-100 p-4'>
     <dl className='space-y-1 text-[13.5px]'><div className='flex justify-between'><dt className='text-muted'>Subtotal ({cart.length} item{cart.length===1?'':'s'})</dt><dd className='tabular-nums'>{money(subtotal)}</dd></div>
      {disc>0&&<div className='flex justify-between'><dt className='text-muted'>Discount</dt><dd className='tabular-nums'>−{money(disc)}</dd></div>}
      <div className='flex justify-between pt-1 text-[18px] font-semibold'><dt>Total</dt><dd className='tabular-nums text-[#1976D2]'>{money(subtotal-disc)}</dd></div></dl>
     <p className='mt-1 text-[11.5px] text-muted'>VAT, if set for the clinic, is added on the invoice.</p>
     <div className='mt-3 flex gap-2'><button type='button' className='btn-outline flex-1 justify-center' onClick={()=>setCart(c=>c.filter(l=>l.locked))}>Clear</button>
      <button type='button' disabled={busy||!cart.length||!patient} onClick={go} className='flex-[2] rounded-xl bg-[#1976D2] py-2.5 text-[15px] font-semibold text-white hover:brightness-110 disabled:opacity-50'>{busy?'Saving…':invoiceId?'Save items':'Continue'}</button></div>
    </div>
   </aside>
  </div>
 </div>;
}
