'use client';
import {useState} from 'react';
import {useMeta,Sub} from '@/lib/meta';
import {AnalyticsView} from './views';

const STAGES=['new','contacted','interested','consultation_requested','appointment_booked','visited','converted','lost'];
const VIEWS:{key:string;label:string;resource:string;groupBy:string;filter?:Sub['filter'];help:string}[]=[
 {key:'agents',label:'Agent performance',resource:'leads',groupBy:'owner',filter:{status:STAGES},help:'Leads handed to each agent and how many became customers.'},
 {key:'sources',label:'Lead sources',resource:'leads',groupBy:'source',filter:{status:STAGES},help:'Where your leads come from and which channel converts best.'},
 {key:'lost',label:'Lost reasons',resource:'leads',groupBy:'lostReason',filter:{status:['lost']},help:'Why leads were lost.'},
 {key:'calls',label:'Calls by agent',resource:'calllogs',groupBy:'agent',help:'How many calls each agent has made.'},
 {key:'outcomes',label:'Call outcomes',resource:'calllogs',groupBy:'outcome',help:'How calls ended: interested, no answer, busy and so on.'}
];

export default function InsightsView({refreshKey}:{refreshKey:number}){
 const meta=useMeta();const [k,setK]=useState('agents');
 const v=VIEWS.find(x=>x.key===k)!;const res=meta.resources[v.resource];
 const sub={slug:`insights-${v.key}`,label:v.label,resource:v.resource,view:'analytics',groupBy:v.groupBy,filter:v.filter,help:v.help} as Sub;
 return <div className='space-y-4'>
  <div className='flex flex-wrap gap-1.5' role='tablist' aria-label='Insight'>{VIEWS.map(x=><button key={x.key} role='tab' aria-selected={k===x.key} onClick={()=>setK(x.key)} className={`px-3.5 py-1.5 rounded-full text-[13px] border transition ${k===x.key?'bg-teal text-white border-teal':'bg-white border-slate-200 text-muted hover:text-ink hover:border-slate-300'}`}>{x.label}</button>)}</div>
  {res?<AnalyticsView key={v.key} res={res} sub={sub} refreshKey={refreshKey}/>:<div className='panel text-muted'>Not available.</div>}
 </div>;
}
