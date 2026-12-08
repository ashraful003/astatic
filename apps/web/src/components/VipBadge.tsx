'use client';
// The VIP mark. The server works out who is VIP (see Setup → VIP clients); this only shows it.
import React,{useEffect,useState} from 'react';
import {Crown} from 'lucide-react';
import {api} from '@/lib/api';

export default function VipBadge({reason,showReason}:{reason?:string;showReason?:boolean}){
 return <span title={reason||'VIP client'} className='inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 align-middle text-[12px] font-semibold text-amber-800'><Crown size={12}/>VIP{showReason&&reason?<span className='font-normal'>· {reason}</span>:null}</span>;
}

// for screens that only know the client's name
export function VipByName({name}:{name:string}){
 const [p,setP]=useState<any>(null);
 useEffect(()=>{setP(null);if(name)api<any>(`/modules/patients?where=${encodeURIComponent(JSON.stringify({name}))}&limit=1`).then(r=>setP(r.data?.[0]?.payload||null)).catch(()=>{});},[name]);
 return p?.vip?<VipBadge reason={p.vipReason} showReason/>:null;
}
