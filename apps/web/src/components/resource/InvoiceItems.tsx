'use client';
// Edit Invoice → Items (Pabau-style line editor): employee, item, unit price, quantity, discount with
// reason, tax and total per line, plus Add Line Item / Add Tip and the invoice totals.
import React,{useEffect,useState} from 'react';
import {ChevronDown,DollarSign,Gift,Lock,Plus,Trash2,X} from 'lucide-react';

export type ItemRow={key:string;ref?:number;kind:'service'|'package'|'product'|'charge'|'tip';name:string;employee:string;unitPrice:string;quantity:string;disc:string;custom:string;reason:string;taxRate:string;lockQty?:boolean;locked?:boolean};
export type Catalog={services:{name:string;price:number;category:string}[];products:{name:string;price:number;stock:number}[];taxRates:number[];staff:string[]};
const DISC:[string,string][]=[['none','No discount'],['5','5%'],['10','10%'],['15','15%'],['20','20%'],['25','25%'],['50','50%'],['custom','Custom']];
const TAXL=(r:number)=>r===0?'Zero rated (0%)':`VAT (${r}%)`;
const n=(v:any)=>Number(v)||0;
export const tk=(v:number)=>`${v<0?'-':''}৳${Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
let seq=0;export const newKey=()=>`n${++seq}`;
// figures for one line
export const calc=(r:ItemRow)=>{const gross=Math.round(n(r.unitPrice)*Math.max(1,Math.floor(n(r.quantity)||1))*100)/100;
 const d=r.disc==='none'?0:r.disc==='custom'?Math.min(gross,n(r.custom)):Math.round(gross*n(r.disc))/100;
 const amount=Math.round((gross-d)*100)/100;const tax=Math.round(amount*n(r.taxRate))/100;return {gross,discount:Math.round(d*100)/100,amount,tax};};
// the stored invoice lines as editable rows
export const toRows=(lines:any[],draft:boolean):ItemRow[]=>lines.map((l,i)=>{const kind=l.tip?'tip':(['service','package','product','charge'].includes(l.itemType)?l.itemType:'charge') as ItemRow['kind'];
 return {key:`o${i}`,ref:i,kind,name:String(l.description||''),employee:String(l.employee||l.doctor||''),unitPrice:String(n(l.unitPrice)),quantity:String(n(l.quantity)||1),disc:n(l.discount)>0?'custom':'none',custom:n(l.discount)>0?String(n(l.discount)):'',reason:String(l.discountReason||''),taxRate:String(l.taxRate??0),lockQty:kind==='package'||(kind==='product'&&!draft),locked:false};});
export const toBody=(rows:ItemRow[])=>rows.map(r=>({...(r.ref!==undefined?{ref:r.ref}:{kind:r.kind,name:r.name}),employee:r.employee,unitPrice:n(r.unitPrice),quantity:Math.max(1,Math.floor(n(r.quantity)||1)),discount:calc(r).discount,discountReason:r.reason,taxRate:n(r.taxRate)}));

export default function InvoiceItems({rows,setRows,cat,editable,draft,lockNote,invoice}:{rows:ItemRow[];setRows:(f:(r:ItemRow[])=>ItemRow[])=>void;cat:Catalog;editable:boolean;draft:boolean;lockNote:string;invoice:any}){
 const [menu,setMenu]=useState(false);const [tip,setTip]=useState<{amount:string;mode:'tk'|'pct';staff:string}|null>(null);
 useEffect(()=>{if(!menu)return;const c=()=>setMenu(false);window.addEventListener('click',c);return()=>window.removeEventListener('click',c);},[menu]);
 const upd=(k:string,p:Partial<ItemRow>)=>setRows(rs=>rs.map(r=>r.key===k?{...r,...p}:r));
 const add=(kind:ItemRow['kind'])=>{setMenu(false);const s=cat.services[0];
  setRows(rs=>[...rs,{key:newKey(),kind,name:kind==='service'?'':kind==='tip'?'Tip':'',employee:kind==='tip'?(cat.staff[0]||''):(rs[rs.length-1]?.employee||''),unitPrice:kind==='tip'?'':'0',quantity:'1',disc:'none',custom:'',reason:'',taxRate:'0'}]);void s;};
 const pick=(r:ItemRow,name:string)=>{const src=r.kind==='product'?cat.products:cat.services;const hit=src.find(x=>x.name===name);upd(r.key,{name,unitPrice:hit?String(hit.price):r.unitPrice});};
 const t=rows.map(calc);const gross=t.reduce((s,x)=>s+x.gross,0),disc=t.reduce((s,x)=>s+x.discount,0),tax=t.reduce((s,x)=>s+x.tax,0);
 const credit=(invoice.creditNotes||[]).reduce((s:number,c:any)=>s+n(c.amount),0);const total=Math.round((gross-disc+tax-n(invoice.discount)-credit)*100)/100;
 const inp='h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[14px] text-slate-800 outline-none focus:border-[#1976D2] focus:ring-2 focus:ring-[#1976D2]/15 disabled:bg-slate-50 disabled:text-slate-500';
 const sel=`${inp} appearance-none pr-8`;
 const Sel=({children,...p}:React.SelectHTMLAttributes<HTMLSelectElement>)=><span className='relative block'><select data-native {...p} className={sel}>{children}</select><ChevronDown size={15} className='pointer-events-none absolute right-2.5 top-3 text-slate-500'/></span>;
 return <section className='mx-auto max-w-[1180px] rounded-2xl border border-slate-200 bg-white p-6'>
  <div className='mb-5 flex flex-wrap items-center justify-between gap-3'><h2 className='text-[18px] font-semibold'>Items</h2>
   {editable?<div className='flex flex-wrap gap-2'>
    <div className='relative'><button type='button' aria-haspopup='menu' aria-expanded={menu} onClick={e=>{e.stopPropagation();setMenu(v=>!v);}} className='inline-flex h-11 items-center gap-2 rounded-full bg-[#1E88E5] px-5 text-[14.5px] font-semibold text-white hover:brightness-110'><Plus size={17}/> Add Line Item <ChevronDown size={15}/></button>
     {menu&&<div role='menu' onClick={e=>e.stopPropagation()} className='absolute right-0 top-full z-20 mt-1 w-64 rounded-xl border border-slate-200 bg-white py-1 shadow-xl'>
      <button type='button' role='menuitem' onClick={()=>add('service')} className='block w-full px-4 py-2.5 text-left text-[14px] hover:bg-slate-50'><b className='font-semibold'>Service</b><span className='block text-[12.5px] text-slate-500'>From the service list</span></button>
      <button type='button' role='menuitem' disabled={!draft} onClick={()=>add('product')} className='block w-full px-4 py-2.5 text-left text-[14px] hover:bg-slate-50 disabled:opacity-50'><b className='font-semibold'>Product</b><span className='block text-[12.5px] text-slate-500'>{draft?'Stock is taken out when finalized':'Only on a draft invoice'}</span></button>
      <button type='button' role='menuitem' onClick={()=>add('charge')} className='block w-full px-4 py-2.5 text-left text-[14px] hover:bg-slate-50'><b className='font-semibold'>Custom charge</b><span className='block text-[12.5px] text-slate-500'>Any other amount, with a description</span></button></div>}</div>
    <button type='button' onClick={()=>setTip({amount:'',mode:'tk',staff:''})} className='inline-flex h-11 items-center gap-2 rounded-full bg-[#1565C0] px-5 text-[14.5px] font-semibold text-white hover:brightness-110'><Plus size={17}/> Add Tip</button></div>
   :<span className='inline-flex items-center gap-1.5 text-[13px] text-slate-500'><Lock size={14}/>{lockNote}</span>}</div>
  <div className='overflow-x-auto'><div className='min-w-[1010px]'>
   <div className='grid grid-cols-[158px_minmax(190px,1.6fr)_108px_66px_150px_138px_128px_32px] gap-2.5 px-3 pb-2 text-[12.5px] font-semibold text-[#3D6FA8]'><span>Employee</span><span>Item</span><span>Unit price</span><span>Quantity</span><span>Discount</span><span>Tax</span><span>Total price</span><span/></div>
   {!rows.length&&<p className='rounded-xl border border-dashed border-slate-200 py-10 text-center text-[14px] text-slate-500'>No items. Use Add Line Item to add one.</p>}
   <ul className='space-y-3'>{rows.map((r,i)=>{const c=t[i];const lockItem=r.ref!==undefined;return <li key={r.key} className='rounded-xl border-l-[3px] border-[#1E88E5] bg-[#FAFCFE] px-3 py-3 ring-1 ring-slate-100'>
    <div className='grid grid-cols-[158px_minmax(190px,1.6fr)_108px_66px_150px_138px_128px_32px] items-center gap-2.5'>
     <Sel aria-label={`Employee for line ${i+1}`} disabled={!editable} value={r.employee} onChange={e=>upd(r.key,{employee:e.target.value})}><option value=''>{r.kind==='tip'?'Who is the tip for?':'No employee'}</option>{[...new Set([...cat.staff,...(r.employee?[r.employee]:[])])].map(s=><option key={s}>{s}</option>)}</Sel>
     {lockItem||r.kind==='tip'?<div className={`${inp} flex items-center gap-2 truncate bg-white`} title={r.name}>{r.kind==='tip'&&<Gift size={14} className='shrink-0 text-[#1E88E5]'/>}<span className='truncate'>{r.name}</span><span className='ml-auto shrink-0 rounded bg-slate-100 px-1.5 text-[11px] capitalize text-slate-500'>{r.kind}</span></div>
     :r.kind==='charge'?<input aria-label={`Description for line ${i+1}`} className={inp} placeholder='Description' value={r.name} onChange={e=>upd(r.key,{name:e.target.value})}/>
     :<Sel aria-label={`Item for line ${i+1}`} value={r.name} onChange={e=>pick(r,e.target.value)}><option value=''>Choose {r.kind}…</option>{(r.kind==='product'?cat.products.map(p=>({...p,label:`${p.name} (${p.stock} in stock)`})):cat.services.map(s=>({...s,label:s.name}))).map(x=><option key={x.name} value={x.name}>{x.label}</option>)}</Sel>}
     <label className='relative block'><span className='pointer-events-none absolute left-3 top-2.5 text-[14px] text-slate-400'>৳</span><input aria-label={`Unit price for line ${i+1}`} type='number' min={0} step='0.01' disabled={!editable} className={`${inp} pl-7`} value={r.unitPrice} onChange={e=>upd(r.key,{unitPrice:e.target.value})}/></label>
     <input aria-label={`Quantity for line ${i+1}`} type='number' min={1} max={50} disabled={!editable||r.lockQty||r.kind==='tip'} title={r.lockQty?(r.kind==='package'?'Sessions already sold':'Stock already taken out'):undefined} className={inp} value={r.quantity} onChange={e=>upd(r.key,{quantity:e.target.value})}/>
     <div className='space-y-1.5'><Sel aria-label={`Discount for line ${i+1}`} disabled={!editable||r.kind==='tip'} value={r.disc} onChange={e=>upd(r.key,{disc:e.target.value,custom:e.target.value==='custom'?(r.custom||String(c.discount||'')):r.custom})}>{DISC.map(([k,l])=><option key={k} value={k}>{k==='custom'&&r.disc==='custom'?`Custom: ${tk(-n(r.custom))}`:l}</option>)}</Sel>
      {r.disc==='custom'&&editable&&<label className='relative block'><span className='pointer-events-none absolute left-3 top-2.5 text-[13px] text-slate-400'>৳</span><input aria-label={`Custom discount for line ${i+1}`} type='number' min={0} step='0.01' className={`${inp} h-9 pl-7`} value={r.custom} onChange={e=>upd(r.key,{custom:e.target.value})}/></label>}</div>
     <Sel aria-label={`Tax for line ${i+1}`} disabled={!editable||r.kind==='tip'} value={r.taxRate} onChange={e=>upd(r.key,{taxRate:e.target.value})}>{cat.taxRates.map(x=><option key={x} value={String(x)}>{TAXL(x)}</option>)}</Sel>
     <div className='text-right'><p className='text-[15px] font-semibold tabular-nums text-slate-900'>{tk(c.amount)}</p>{c.discount>0&&<p className='text-[12.5px] tabular-nums text-slate-400 line-through'>{tk(c.gross)}</p>}{c.tax>0&&<p className='text-[11.5px] text-slate-500'>+ {tk(c.tax)} tax</p>}</div>
     {editable&&!(r.ref!==undefined&&(r.kind==='package'||(r.kind==='product'&&!draft)))?<button type='button' aria-label={`Remove line ${i+1}`} onClick={()=>setRows(rs=>rs.filter(x=>x.key!==r.key))} className='grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600'><Trash2 size={16}/></button>:<span title={r.kind==='package'?'Sold sessions cannot be removed':'Stock already taken out'} className='grid h-9 w-9 place-items-center text-slate-300'>{editable&&<Lock size={14}/>}</span>}
    </div>
    {r.kind!=='tip'&&<div className='mt-2.5 flex items-center gap-3'><span className='w-[158px] shrink-0 text-[12px] font-semibold uppercase tracking-[.1em] text-[#3D6FA8]'>Discount reason</span><input aria-label={`Discount reason for line ${i+1}`} disabled={!editable} className={`${inp} max-w-[420px]`} placeholder='e.g. Friends & Family' value={r.reason} onChange={e=>upd(r.key,{reason:e.target.value})}/></div>}
   </li>;})}</ul>
  </div></div>
  <dl className='mt-6 flex flex-wrap justify-end gap-x-10 gap-y-3 border-t border-slate-100 pt-5 text-right'>
   <div><dt className='text-[13px] text-slate-500'>Total Discount</dt><dd className='text-[17px] font-semibold tabular-nums text-slate-900'>{tk(disc+n(invoice.discount))}</dd></div>
   <div><dt className='text-[13px] text-slate-500'>Subtotal</dt><dd className='text-[17px] font-semibold tabular-nums text-slate-900'>{tk(gross)}</dd></div>
   <div><dt className='text-[13px] text-slate-500'>Total tax</dt><dd className='text-[17px] font-semibold tabular-nums text-slate-900'>{tk(tax)}</dd></div>
   {credit>0&&<div><dt className='text-[13px] text-slate-500'>Credit notes</dt><dd className='text-[17px] font-semibold tabular-nums text-red-600'>{tk(-credit)}</dd></div>}
   <div><dt className='text-[13px] text-slate-500'>Invoice Total</dt><dd className='text-[19px] font-bold tabular-nums text-[#1565C0]'>{tk(total)}</dd></div></dl>
 {tip&&(()=>{const base=Math.max(0,gross-disc);const amt=tip.mode==='pct'?Math.round(base*n(tip.amount))/100:n(tip.amount);const ok=amt>=1&&!!tip.staff;
   const saveTip=()=>{if(!ok)return;setRows(rs=>[...rs,{key:newKey(),kind:'tip',name:'Tip',employee:tip.staff,unitPrice:String(amt),quantity:'1',disc:'none',custom:'',reason:'',taxRate:'0'}]);setTip(null);};
   return <div className='fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)setTip(null);}}><div role='dialog' aria-modal='true' aria-label='Add Tip' className='w-full max-w-[420px] rounded-2xl bg-white p-6 shadow-2xl'>
    <div className='flex items-start gap-3'><span className='grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#E8F1FD] text-[#1976D2]'><DollarSign size={18}/></span><div className='flex-1'><p className='text-[11px] font-semibold uppercase tracking-wider text-slate-500'>Tips</p><h3 className='text-[17px] font-semibold'>Add Tip</h3><p className='text-[13px] text-slate-500'>Record a gratuity on this invoice and choose who earned it.</p></div><button type='button' aria-label='Close' onClick={()=>setTip(null)} className='grid h-8 w-8 place-items-center rounded-full text-slate-500 hover:bg-slate-100'><X size={17}/></button></div>
    <label className='mt-5 block text-[13px] font-semibold text-slate-700' htmlFor='tip-amt'>Tip Amount</label>
    <div className='mt-1.5 flex gap-2'><input id='tip-amt' type='number' min={0} step='0.01' autoFocus value={tip.amount} placeholder='0' onChange={e=>setTip({...tip,amount:e.target.value})} className={inp}/>
     <div className='flex shrink-0 overflow-hidden rounded-lg border border-slate-200'>{([['tk','৳'],['pct','%']] as const).map(([k,l])=><button key={k} type='button' aria-pressed={tip.mode===k} onClick={()=>setTip({...tip,mode:k})} className={`w-10 text-[14px] font-semibold ${tip.mode===k?'bg-[#1976D2] text-white':'bg-white text-slate-600'}`}>{l}</button>)}</div></div>
    <p className='mt-1 text-[12.5px] text-slate-500'>Adds {tk(amt)} to this invoice.</p>
    <label className='mt-4 block text-[13px] font-semibold text-slate-700' htmlFor='tip-staff'>Staff Tipped</label>
    <Sel id='tip-staff' value={tip.staff} onChange={e=>setTip({...tip,staff:e.target.value})}><option value=''>Select Staff</option>{cat.staff.map(x=><option key={x}>{x}</option>)}</Sel>
    {!ok&&<p className='mt-4 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-800'>{amt<1?'Enter a tip of at least 1 to continue.':'Choose who earned the tip to continue.'}</p>}
    <div className='mt-5 flex justify-end gap-2'><button type='button' onClick={()=>setTip(null)} className='btn-outline'>Cancel</button><button type='button' disabled={!ok} onClick={saveTip} className='rounded-xl bg-[#1976D2] px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-50'>Save</button></div></div></div>;})()}
 </section>;
}
