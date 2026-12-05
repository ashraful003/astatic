'use client';
// Commissions: what each team member earned from their sales, and the commission sheets that set the rates.
// Sheets are saved in the clinic database; earnings are worked out from invoices.
import React,{useMemo,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {Download,Plus} from 'lucide-react';
import {api} from '@/lib/api';
import {downloadCsv,money,pretty} from '@/lib/format';
import {useMeta,Row} from '@/lib/meta';
import {useToast} from '../ui';
import {Avatar,Badge,Btn,Card,ConfirmModal,Empty,Loading,PageHead,PERIODS,Pick,RecordModal,RowMenu,Stat,Tabs,act,inPeriod,useRows} from './kit';

const num=(v:any)=>Number(v)||0;
const KIND:Record<string,string>={service:'Services',product:'Products',package:'Packages'};
const TABS=[{key:'overview',label:'Overview'},{key:'sheets',label:'Commission sheets'}];

export default function CommissionsPage(){
 const router=useRouter();const sp=useSearchParams();const meta=useMeta();const toast=useToast();
 const tab=TABS.some(t=>t.key===sp.get('tab'))?String(sp.get('tab')):'overview';
 const [period,setPeriod]=useState('30');const [modal,setModal]=useState<null|{k:'new'}|{k:'edit';row:Row}|{k:'del';row:Row}>(null);
 const sheets=useRows('commissionsheets',{limit:200,sort:'created_at'});const inv=useRows('invoices',{limit:1000});
 const active=sheets.rows.filter(r=>r.status==='active');
 const sheetOf=(name:string)=>active.find(s=>(s.payload.members||[]).map((m:string)=>m.trim().toLowerCase()).includes(name.trim().toLowerCase()));
 const earnings=useMemo(()=>{
  const m=new Map<string,{name:string;sales:number;commission:number;invoices:number;sheet?:string;rate:number}>();
  for(const r of inv.rows){if(['draft','cancelled','refunded'].includes(r.status)||!inPeriod(r.payload.issueDate,period))continue;
   const who=String(r.payload.salesperson||'').trim();if(!who)continue;const sheet=sheetOf(who);const e=m.get(who)||{name:who,sales:0,commission:0,invoices:0,sheet:sheet?.payload.name,rate:num(sheet?.payload.rate)};
   const applies:string[]=sheet?.payload.appliesTo||[];
   for(const l of r.payload.lines||[]){const amount=num(l.amount);e.sales+=amount;if(sheet&&(!applies.length||applies.includes(KIND[l.itemType||'service'])))e.commission+=amount*num(sheet.payload.rate)/100;}
   e.invoices++;m.set(who,e);}
  return [...m.values()].sort((a,b)=>b.commission-a.commission||b.sales-a.sales);
 },[inv.rows,sheets.rows,period]);
 const totals=earnings.reduce((a,e)=>({sales:a.sales+e.sales,commission:a.commission+e.commission}),{sales:0,commission:0});
 const canManage=meta.can('commissionsheets','create');

 return <div>
  <PageHead title='Commissions' sub='Your team’s performance and rewards.'>
   {tab==='overview'&&<Btn onClick={()=>downloadCsv('commissions',[{key:'name',label:'Team member'},{key:'sheet',label:'Sheet'},{key:'invoices',label:'Invoices'},{key:'sales',label:'Sales'},{key:'rate',label:'Rate %'},{key:'commission',label:'Commission'}],earnings.map(e=>({...e,commission:Math.round(e.commission*100)/100})))}><Download size={15}/>Export CSV</Btn>}
   {tab==='sheets'&&canManage&&<Btn kind='primary' onClick={()=>setModal({k:'new'})}><Plus size={16}/>New commission sheet</Btn>}
  </PageHead>
  <Tabs items={TABS} value={tab} onChange={k=>router.replace(`/team/commissions?tab=${k}`)}/>
  <div className='mt-5'>
  {tab==='overview'?<div className='space-y-4'>
   <div className='flex flex-wrap items-center gap-3'><Pick label='Period' value={period} onChange={setPeriod} options={PERIODS}/></div>
   <div className='grid grid-cols-2 gap-3 lg:grid-cols-4'><Stat label='Sales' value={money(totals.sales)}/><Stat label='Commission payable' value={money(totals.commission)} tone='good'/><Stat label='Team members earning' value={earnings.filter(e=>e.commission>0).length}/><Stat label='Active sheets' value={active.length}/></div>
   <Card>{inv.loading||sheets.loading?<Loading/>:!earnings.length?<Empty title='No sales in this period' sub='Sales appear here once invoices are raised under a team member’s name.'/>:
    <div className='overflow-x-auto'><table className='w-full min-w-[640px]'><thead><tr>{['Team member','Commission sheet','Invoices','Sales','Rate','Commission'].map((h,i)=><th key={h} className={`!bg-transparent !px-4 !py-3 !text-[12px] !normal-case !tracking-normal !font-semibold !text-slate-500 ${i>=2?'text-right':'text-left'}`}>{h}</th>)}</tr></thead>
     <tbody className='divide-y divide-slate-100'>{earnings.map(e=><tr key={e.name} className='hover:bg-slate-50/70'><td className='!px-4 !py-3 !text-[13.5px] font-medium'><span className='flex items-center gap-2'><Avatar name={e.name} size={28}/>{e.name}</span></td><td className='!px-4 !py-3 !text-[13px] !text-slate-600'>{e.sheet||<span className='text-slate-400'>No sheet assigned</span>}</td><td className='!px-4 !py-3 text-right !text-[13.5px]'>{e.invoices}</td><td className='!px-4 !py-3 text-right !text-[13.5px] tabular-nums'>{money(e.sales)}</td><td className='!px-4 !py-3 text-right !text-[13.5px]'>{e.sheet?`${e.rate}%`:'—'}</td><td className='!px-4 !py-3 text-right !text-[13.5px] font-semibold tabular-nums'>{money(e.commission)}</td></tr>)}</tbody></table></div>}</Card></div>
  :<div>{sheets.loading?<Card><Loading/></Card>:!sheets.rows.filter(r=>r.status!=='archived').length?<Card><Empty title='No commission sheets yet' sub='A sheet sets the commission rate and says which team members it applies to.'>{canManage&&<Btn kind='primary' onClick={()=>setModal({k:'new'})}>New commission sheet</Btn>}</Empty></Card>:
   <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>{sheets.rows.filter(r=>r.status!=='archived').map(s=><Card key={s.id} className='p-5'>
    <div className='flex items-start justify-between'><Badge tone={s.status==='active'?'good':'neutral'}>{s.status}</Badge><RowMenu items={[...(meta.can('commissionsheets','edit')?[{label:'Edit sheet',onClick:()=>setModal({k:'edit',row:s})},s.status==='active'?{label:'Deactivate',onClick:async()=>{try{await act('commissionsheets',s.id,'deactivate');toast.push('ok','Sheet deactivated');sheets.reload();}catch(e:any){toast.push('err',e.message);}}}:{label:'Activate',onClick:async()=>{try{await act('commissionsheets',s.id,'activate');toast.push('ok','Sheet activated');sheets.reload();}catch(e:any){toast.push('err',e.message);}}}]:[]),...(meta.can('commissionsheets','archive')?[{label:'Delete',danger:true,onClick:()=>setModal({k:'del',row:s})}]:[])]}/></div>
    <h3 className='mt-3 text-[16px] font-semibold text-slate-900'>{s.payload.name}</h3>
    <p className='mt-1 text-[26px] font-semibold text-[#1976D2]'>{num(s.payload.rate)}%<span className='ml-1 text-[12px] font-normal text-slate-400'>of sales</span></p>
    <p className='mt-3 text-[12px] text-slate-400'>Commission on</p><p className='mt-1 flex flex-wrap gap-1.5'>{(s.payload.appliesTo?.length?s.payload.appliesTo:['All sales']).map((a:string)=><Badge key={a} tone='info'>{pretty(a)}</Badge>)}</p>
    <p className='mt-3 text-[12px] text-slate-400'>{(s.payload.members||[]).length} team member{(s.payload.members||[]).length===1?'':'s'}</p><p className='mt-1 flex -space-x-2'>{(s.payload.members||[]).slice(0,6).map((m:string)=><span key={m} title={m} className='rounded-full ring-2 ring-white'><Avatar name={m} size={28}/></span>)}</p></Card>)}</div>}</div>}
  </div>
  {modal?.k==='new'&&<RecordModal resource='commissionsheets' title='New commission sheet' preset={{appliesTo:['Services','Products','Packages']}} onClose={()=>setModal(null)} onSaved={()=>{setModal(null);sheets.reload();}}/>}
  {modal?.k==='edit'&&<RecordModal resource='commissionsheets' row={modal.row} title='Edit commission sheet' onClose={()=>setModal(null)} onSaved={()=>{setModal(null);sheets.reload();}}/>}
  {modal?.k==='del'&&<ConfirmModal danger title='Delete this sheet?' message={`“${modal.row.payload.name}” stops applying to its team members. Past invoices are not changed.`} confirm='Delete' onClose={()=>setModal(null)} onYes={async()=>{await api(`/modules/commissionsheets/${(modal as any).row.id}`,{method:'DELETE'});toast.push('ok','Deleted');setModal(null);sheets.reload();}}/>}
 </div>;
}
