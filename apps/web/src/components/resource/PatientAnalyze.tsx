'use client';
// Patients → Patient List → Analyze: numbers and charts for the patients found by the filters above.
import React,{useEffect,useState} from 'react';
import {api} from '@/lib/api';
import type {FinderFilters} from './PatientFinder';

type Pair={name:string;n:number};
type Data={patients:number;withVisits:number;visits:number;avgVisits:number;newPatients:number;returning:number;gender:Pair[];ages:Pair[];series:{unit:string;points:{key:string;visits:number}[]};visitsPer:{once:number;repeat:number;none:number};top:{diagnosis:Pair[];complaint:Pair[];medicine:Pair[];investigation:Pair[]}};

// categorical slots 1-3 of the reference palette (validated together); one hue for plain magnitude
const BLUE='#2a78d6',ORANGE='#eb6834',AQUA='#1baf7a',GRID='#e6e9ea',INK='#17343B',MUTED='#66757a';
const GENDER_COLOR:Record<string,string>={Female:BLUE,Male:ORANGE,Other:AQUA,'Not recorded':'#b8c0c3'};
const when=(key:string,unit:string)=>{if(unit==='month')return new Date(key+'-01T00:00').toLocaleDateString('en-GB',{month:'short',year:'2-digit'});const d=new Date(key+'T00:00');return d.toLocaleDateString('en-GB',{day:'2-digit',month:'short'});};

const Card=({title,hint,children}:{title:string;hint?:string;children:React.ReactNode})=><section className='rounded-2xl border border-slate-100 bg-white p-5'><h3 className='font-semibold leading-tight text-slate-900'>{title}</h3>{hint&&<p className='mb-3 mt-0.5 text-[12.5px] text-muted'>{hint}</p>}<div className={hint?'':'mt-3'}>{children}</div></section>;
const Empty=({text='Nothing recorded for these patients yet.'}:{text?:string})=><p className='py-6 text-center text-sm text-muted'>{text}</p>;

function Bars({rows,color=BLUE,suffix=''}:{rows:Pair[];color?:string;suffix?:string}){
 const max=Math.max(1,...rows.map(r=>r.n));
 if(!rows.length||rows.every(r=>!r.n))return <Empty/>;
 return <ul className='space-y-2.5'>{rows.map(r=><li key={r.name} className='grid grid-cols-[minmax(110px,40%)_1fr_auto] items-center gap-3 text-[13.5px]'>
  <span className='truncate text-slate-800' title={r.name}>{r.name}</span>
  <span className='h-2 rounded-r-[4px] bg-slate-100' role='img' aria-label={`${r.name}: ${r.n}${suffix}`}><span className='block h-2 rounded-r-[4px]' style={{width:`${Math.max(r.n?3:0,r.n/max*100)}%`,background:color}}/></span>
  <span className='w-12 text-right tabular-nums text-slate-900'>{r.n}{suffix}</span></li>)}</ul>;
}

function Visits({series}:{series:Data['series']}){
 const pts=series.points;const max=Math.max(1,...pts.map(p=>p.visits));if(!pts.length||pts.every(p=>!p.visits))return <Empty text='No visits in this period.'/>;
 const W=720,H=190,L=34,B=26,T=10,R=6;const bw=(W-L-R)/pts.length;const gap=Math.min(6,bw*.25);const ticks=[0,Math.ceil(max/2),max].filter((v,i,a)=>a.indexOf(v)===i);
 const every=Math.ceil(pts.length/10);
 return <div><svg viewBox={`0 0 ${W} ${H}`} className='h-auto w-full' role='img' aria-label='Visits over time'>
  {ticks.map(t=>{const y=T+(H-T-B)*(1-t/max);return <g key={t}><line x1={L} x2={W-R} y1={y} y2={y} stroke={GRID} strokeWidth={1}/><text x={L-6} y={y+4} textAnchor='end' fontSize={11} fill={MUTED}>{t}</text></g>;})}
  {pts.map((p,i)=>{const h=(H-T-B)*(p.visits/max);const x=L+i*bw+gap/2;const w=Math.max(2,bw-gap);const y=H-B-h;
   return <g key={p.key}><rect x={x} y={y} width={w} height={Math.max(p.visits?2:0,h)} rx={Math.min(4,w/2)} fill={BLUE}><title>{`${when(p.key,series.unit)}${series.unit==='week'?' (week)':''}: ${p.visits} visit${p.visits===1?'':'s'}`}</title></rect>
    {i%every===0&&<text x={x+w/2} y={H-8} textAnchor='middle' fontSize={11} fill={MUTED}>{when(p.key,series.unit)}</text>}</g>;})}
 </svg>
 <details className='mt-2 text-[12.5px] text-muted'><summary className='cursor-pointer'>Show as a table</summary><div className='mt-2 max-h-48 overflow-y-auto'><table className='w-full'><tbody>{pts.map(p=><tr key={p.key} className='border-t border-slate-100'><td className='py-1'>{when(p.key,series.unit)}{series.unit==='week'?' (week)':''}</td><td className='py-1 text-right tabular-nums text-slate-800'>{p.visits}</td></tr>)}</tbody></table></div></details></div>;
}

function Split({rows}:{rows:Pair[]}){
 const total=rows.reduce((s,r)=>s+r.n,0);if(!total)return <Empty/>;
 return <div><div className='flex h-3 overflow-hidden rounded-full bg-slate-100' role='img' aria-label={rows.map(r=>`${r.name} ${r.n}`).join(', ')}>
  {rows.filter(r=>r.n).map(r=><span key={r.name} title={`${r.name}: ${r.n} (${Math.round(r.n/total*100)}%)`} style={{width:`${r.n/total*100}%`,background:GENDER_COLOR[r.name]||'#b8c0c3',marginRight:2}}/>)}</div>
  <ul className='mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]'>{rows.map(r=><li key={r.name} className='inline-flex items-center gap-2 text-slate-800'><span className='h-2.5 w-2.5 rounded-sm' style={{background:GENDER_COLOR[r.name]||'#b8c0c3'}}/>{r.name}<span className='tabular-nums text-muted'>{r.n} · {Math.round(r.n/total*100)}%</span></li>)}</ul></div>;
}

export default function PatientAnalyze({filters,summary=[]}:{filters:FinderFilters|null;summary?:string[]}){
 const [d,setD]=useState<Data|null>(null);const [err,setErr]=useState('');
 useEffect(()=>{let stop=false;setD(null);setErr('');
  const f=filters;api<Data>('/modules/patients/analyze',{method:'POST',body:JSON.stringify({from:f?.from||'',to:f?.to||'',diagnosis:f?.diagnosis||[],medicine:f?.medicine||[],complaint:f?.complaint||[],investigation:f?.investigation||[],match:f?.all?'all':'any'})})
   .then(r=>{if(!stop)setD(r);}).catch(e=>{if(!stop)setErr(e.message);});return()=>{stop=true;};},[JSON.stringify(filters)]);
 if(err)return <p role='alert' className='rounded-lg bg-red-50 p-3 text-sm text-red-700'>{err}</p>;
 if(!d)return <div className='grid gap-4 md:grid-cols-2'>{[0,1,2,3].map(i=><div key={i} className='h-56 animate-pulse rounded-2xl border border-slate-100 bg-white'/>)}</div>;
 if(!d.patients)return <div className='rounded-2xl border border-slate-100 bg-white py-14 text-center text-sm text-muted'>No patients match these choices, so there is nothing to analyze.</div>;
 const kpi:[string,string|number,string][]=[['Patients',d.patients,`${d.withVisits} with a visit`],['Visits',d.visits,'in this selection'],['Visits per patient',d.avgVisits,'among those who came'],['New patients',d.newPatients,'first visit in this period'],['Came back',d.returning,'2 or more visits']];
 return <div className='space-y-4'>
  {summary.length>0&&<ul aria-label='Choices used' className='flex flex-wrap gap-1.5'>{summary.map(x=><li key={x} className='rounded-full bg-slate-100 px-3 py-1 text-[12.5px] text-slate-700'>{x}</li>)}</ul>}
  <div className='grid grid-cols-2 gap-3 lg:grid-cols-5'>{kpi.map(([l,v,h])=><div key={l} className='rounded-2xl border border-slate-100 bg-white p-4'><p className='text-[12px] uppercase tracking-[.12em] text-muted'>{l}</p><p className='mt-1 text-[28px] font-semibold leading-none tabular-nums' style={{color:INK}}>{v}</p><p className='mt-1.5 text-[12px] text-muted'>{h}</p></div>)}</div>
  <Card title='Visits over time' hint={`One ${d.series.unit==='day'?'bar per day':d.series.unit==='week'?'bar per week':'bar per month'}`}><Visits series={d.series}/></Card>
  <div className='grid gap-4 md:grid-cols-2'>
   <Card title='Gender' hint='Patients in this selection'><Split rows={d.gender}/></Card>
   <Card title='Age' hint='Patients in this selection, in years'><Bars rows={d.ages.filter(a=>a.n||a.name!=='Not recorded')}/></Card>
   <Card title='How often they come' hint='Patients, by number of visits in this period'><Bars rows={[{name:'One visit',n:d.visitsPer.once},{name:'Came back (2+)',n:d.visitsPer.repeat},{name:'No visit in this period',n:d.visitsPer.none}]}/></Card>
   <Card title='Top diagnoses' hint='Visits that mention each'><Bars rows={d.top.diagnosis}/></Card>
   <Card title='Top complaints' hint='Visits that mention each'><Bars rows={d.top.complaint}/></Card>
   <Card title='Top medicines' hint='Prescribed on visits'><Bars rows={d.top.medicine}/></Card>
   <Card title='Top investigations' hint='Visits that mention each'><Bars rows={d.top.investigation}/></Card>
  </div>
 </div>;
}
