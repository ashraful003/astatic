'use client';
// Tab strip shared by every Stock screen (overview, inventory, movement, batches, low stock, orders, transfers).
import React,{useState} from 'react';
import WarehouseModal from './stock/WarehouseModal';
import Link from 'next/link';
import {useMeta} from '@/lib/meta';

const TABS=[
 {label:'Overview',href:'/module/products/stock',id:'products/stock',resource:'products'},
 {label:'Inventory',href:'/module/products/product-list',id:'products/product-list',resource:'products'},
 {label:'Movement',href:'/module/products/stock-movement',id:'products/stock-movement',resource:'stockmovements'},
 {label:'Batches',href:'/module/products/batch-expiry',id:'products/batch-expiry',resource:'batches'},
 {label:'Production',href:'/stock/production',id:'stock/production',resource:'recipes'},
 {label:'Orders',href:'/module/suppliers/purchase-orders',id:'suppliers/purchase-orders',resource:'purchaseorders'},
 {label:'Transfers',href:'/module/products/stock-transfers',id:'products/stock-transfers',resource:'transfers'}];

export const isStockScreen=(moduleKey:string,slug?:string)=>moduleKey==='products'||(moduleKey==='suppliers'&&slug==='purchase-orders');

export default function StockTabs({current}:{current:string}){
 const meta=useMeta();const [wh,setWh]=useState(false);
 return <div className='mb-6 no-print'>
  <div className='flex items-start justify-between gap-3'><div><h2 className='text-[26px] font-semibold leading-tight text-slate-900'>Stock</h2>
  <p className='mb-4 mt-1 text-[13.5px] text-slate-500'>Inventory, production, orders and transfers, all in one place</p></div>
  {meta.can('branches','view')&&<button onClick={()=>setWh(true)} className='rounded-full border border-slate-200 bg-white px-4 py-2 text-[14px] font-semibold text-slate-800 shadow-sm hover:bg-slate-50'>Warehouse</button>}</div>
  <nav aria-label='Stock sections' className='flex gap-6 overflow-x-auto border-b border-slate-200'>
   {TABS.filter(t=>meta.can(t.resource,'view')).map(t=>{const on=t.id===current;return <Link key={t.id} href={t.href} aria-current={on?'page':undefined} className={`-mb-px whitespace-nowrap border-b-2 px-0.5 pb-2.5 pt-1 text-[14px] transition ${on?'border-[#1976D2] font-semibold text-[#1976D2]':'border-transparent text-slate-600 hover:text-slate-900'}`}>{t.label}</Link>;})}
  </nav>{wh&&<WarehouseModal onClose={()=>setWh(false)}/>}</div>;
}
