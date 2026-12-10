'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import dynamic from 'next/dynamic';
const ResourcePage=dynamic(()=>import('@/components/resource/ResourcePage'));
import {useMeta} from '@/lib/meta';

const MOD:any={key:'inbox',label:'Inbox',group:'Communication',icon:'Inbox',submodules:[]};
const SUB:any={slug:'inbox',label:'Inbox',resource:'conversations',view:'inbox',help:'Messages from Facebook, Instagram, WhatsApp, SMS and email in one place.'};

export default function Page(){
 const meta=useMeta();
 return <Shell title='Inbox'>{!meta.loaded?<div className='p-6 text-sm text-slate-500'>Loading…</div>:!meta.can('conversations','view')?<div className='p-6 text-sm text-slate-600'>You do not have access to the inbox.</div>:<Suspense fallback={null}><ResourcePage mod={MOD} sub={SUB}/></Suspense>}</Shell>;
}
