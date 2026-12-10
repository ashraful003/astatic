'use client';
// Analytics → Team Report (what each team member did) and Medical Data Report (what was diagnosed, treated and prescribed).
// Both are worked out from live records in the clinic database.
import React,{useMemo,useState} from 'react';
import {Download} from 'lucide-react';
import {downloadCsv,money,pretty} from '@/lib/format';
import {Avatar,Btn,Card,Empty,Loading,PageHead,PERIODS,Pick,Stat,inPeriod,useRows} from './kit';
import {useMeta} from '@/lib/meta';

const num=(v:any)=>Number(v)||0;
const th='!bg-transparent !px-4 !py-3 !text-[12px] !normal-case !tracking-normal !font-semibold !text-slate-500';

type TeamRow={name:string;appts:number;done:number;noShow:number;sales:number;invoices:number;leads:number;converted:number;acts:number};
// a column shows only when the role can see the records behind it, so nobody reads a 0 that only means "not allowed"
const TEAM_COLS:{key:Exclude<keyof TeamRow,'name'>;label:string;res:string;money?:boolean}[]=[
 {key:'appts',label:'Appointments',res:'appointments'},{key:'done',label:'Completed',res:'appointments'},{key:'noShow',label:'No-shows',res:'appointments'},
 {key:'invoices',label:'Invoices',res:'invoices'},{key:'sales',label:'Sales',res:'invoices',money:true},
 {key:'leads',label:'Leads',res:'leads'},{key:'converted',label:'Converted',res:'leads'},{key:'acts',label:'Activities done',res:'tasks'}];

export function TeamReport(){
 const [period,setPeriod]=useState('30');const meta=useMeta();const see=(res:string)=>meta.can(res,'view');
 const appts=useRows(see('appointments')?'appointments':'',{limit:1000});const inv=useRows(see('invoices')?'invoices':'',{limit:1000});const leads=useRows(see('leads')?'leads':'',{limit:1000});const tasks=useRows(see('tasks')?'tasks':'',{limit:1000});
 const cols=TEAM_COLS.filter(c=>see(c.res));
 const loading=appts.loading||inv.loading||leads.loading||tasks.loading;
 const rows=useMemo(()=>{
  const m=new Map<string,TeamRow>();
  const get=(n:string)=>{const k=String(n||'').trim();if(!k)return null;if(!m.has(k))m.set(k,{name:k,appts:0,done:0,noShow:0,sales:0,invoices:0,leads:0,converted:0,acts:0});return m.get(k)!;};
  for(const r of appts.rows){if(!inPeriod(r.payload.dateTime,period)||r.status==='cancelled')continue;const e=get(r.payload.doctor);if(!e)continue;e.appts++;if(r.status==='completed')e.done++;if(r.status==='no_show')e.noShow++;}
  for(const r of inv.rows){if(['draft','cancelled','refunded'].includes(r.status)||!inPeriod(r.payload.issueDate,period))continue;const e=get(r.payload.salesperson);if(!e)continue;e.invoices++;for(const l of r.payload.lines||[])e.sales+=num(l.amount);}
  for(const r of leads.rows){if(!inPeriod(r.created_at,period))continue;const e=get(r.payload.owner);if(!e)continue;e.leads++;if(r.status==='converted')e.converted++;}
  for(const r of tasks.rows){if(r.status!=='completed'||!inPeriod(r.payload.completedAt||r.payload.dueDate,period))continue;const e=get(r.payload.assignee);if(e)e.acts++;}
  return [...m.values()].sort((a,b)=>b.sales-a.sales||b.appts-a.appts);
 },[appts.rows,inv.rows,leads.rows,tasks.rows,period]);
 const tot=rows.reduce((a,r)=>({appts:a.appts+r.appts,sales:a.sales+r.sales,leads:a.leads+r.leads,acts:a.acts+r.acts}),{appts:0,sales:0,leads:0,acts:0});
 return <div>
  <PageHead crumbs='Analytics' title='Team Report' sub='Appointments, sales, leads and activities for every team member.'>
   <Btn onClick={()=>downloadCsv('team-report',[{key:'name',label:'Team member'},...cols.map(c=>({key:c.key,label:c.label}))],rows)}><Download size={15}/>Export CSV</Btn></PageHead>
  <div className='mb-4'><Pick label='Period' value={period} onChange={setPeriod} options={PERIODS}/></div>
  <div className='mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5'><Stat label='Team members' value={rows.length}/>{see('appointments')&&<Stat label='Appointments' value={tot.appts}/>}{see('invoices')&&<Stat label='Sales' value={money(tot.sales)} tone='good'/>}{see('leads')&&<Stat label='Leads handled' value={tot.leads}/>}{see('tasks')&&<Stat label='Activities done' value={tot.acts}/>}</div>
  <Card>{loading?<Loading/>:!rows.length?<Empty title='Nothing in this period' sub='Pick a longer period to see more of the team’s work.'/>:
   <div className='overflow-x-auto'><table className='w-full min-w-[820px]'><thead><tr>{['Team member',...cols.map(c=>c.label)].map((h,i)=><th key={h} className={`${th} ${i?'text-right':'text-left'}`}>{h}</th>)}</tr></thead>
    <tbody className='divide-y divide-slate-100'>{rows.map(r=><tr key={r.name} className='hover:bg-slate-50/70'><td className='!px-4 !py-3 !text-[13.5px] font-medium'><span className='flex items-center gap-2'><Avatar name={r.name} size={28}/>{r.name}</span></td>{cols.map(c=><td key={c.key} className={`!px-4 !py-3 text-right !text-[13.5px] tabular-nums ${c.money?'font-semibold':''}`}>{c.money?money(r[c.key]):r[c.key]}</td>)}</tr>)}</tbody></table></div>}</Card></div>;
}

function Rank({title,rows,empty}:{title:string;rows:[string,number][];empty:string}){
 const max=Math.max(1,...rows.map(r=>r[1]));
 return <Card className='p-5'><h3 className='text-[15px] font-semibold text-slate-900'>{title}</h3>{!rows.length?<p className='py-8 text-center text-[13px] text-slate-500'>{empty}</p>:<ul className='mt-4 space-y-3'>{rows.map(([k,n])=><li key={k}><div className='flex justify-between text-[13px]'><span className='truncate pr-3 text-slate-700'>{k}</span><b className='tabular-nums text-slate-900'>{n}</b></div><div className='mt-1 h-2 rounded-full bg-slate-100'><div className='h-2 rounded-full bg-[#1976D2]' style={{width:`${n/max*100}%`}}/></div></li>)}</ul>}</Card>;
}
const tally=(items:string[],top=8):[string,number][]=>{const m=new Map<string,number>();for(const x of items){const k=String(x||'').trim();if(k)m.set(k,(m.get(k)||0)+1);}return [...m.entries()].sort((a,b)=>b[1]-a[1]).slice(0,top);};

export function MedicalDataReport(){
 const [period,setPeriod]=useState('90');
 const enc=useRows('encounters',{limit:1000});const plans=useRows('treatmentplans',{limit:1000});const rx=useRows('prescriptions',{limit:1000});
 const loading=enc.loading||plans.loading||rx.loading;
 const E=enc.rows.filter(r=>r.status!=='archived'&&inPeriod(r.payload.visitDate||r.created_at,period));
 const P=plans.rows.filter(r=>r.status!=='archived'&&inPeriod(r.created_at,period));
 const R=rx.rows.filter(r=>r.status!=='archived'&&inPeriod(r.created_at,period));
 const dx=tally(E.map(r=>String(r.payload.diagnosis||'').split(/[\n,;]/)[0].slice(0,48)));
 const proc=tally(P.map(r=>r.payload.procedure));const med=tally(R.map(r=>r.payload.medicine));const doc=tally(E.map(r=>r.payload.doctor));
 const patients=new Set(E.map(r=>r.payload.patient)).size;
 return <div>
  <PageHead crumbs='Analytics' title='Medical Data Report' sub='What was diagnosed, treated and prescribed. Counts only, never a patient’s notes.'>
   <Btn onClick={()=>downloadCsv('medical-data',[{key:'metric',label:'Measure'},{key:'name',label:'Name'},{key:'count',label:'Count'}],[...dx.map(([name,count])=>({metric:'Diagnosis',name,count})),...proc.map(([name,count])=>({metric:'Procedure',name,count})),...med.map(([name,count])=>({metric:'Medicine',name,count}))])}><Download size={15}/>Export CSV</Btn></PageHead>
  <div className='mb-4'><Pick label='Period' value={period} onChange={setPeriod} options={PERIODS}/></div>
  <div className='mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4'><Stat label='Consultations' value={E.length} hint={`${pretty(String(E.filter(r=>r.status==='finalized').length))} finalized`}/><Stat label='Patients seen' value={patients}/><Stat label='Treatment plans' value={P.length}/><Stat label='Prescriptions' value={R.length}/></div>
  {loading?<Card><Loading/></Card>:<div className='grid gap-4 lg:grid-cols-2'><Rank title='Top diagnoses' rows={dx} empty='No diagnoses recorded in this period.'/><Rank title='Top treatments' rows={proc} empty='No treatment plans in this period.'/><Rank title='Most prescribed medicines' rows={med} empty='No prescriptions in this period.'/><Rank title='Consultations by doctor' rows={doc} empty='No consultations in this period.'/></div>}</div>;
}
