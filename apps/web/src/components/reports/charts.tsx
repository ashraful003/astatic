'use client';
import React from 'react';
import {money} from '@/lib/format';
export const COLORS=['#17343B','#B89A63','#3F8F6B','#D08A3C','#C25B5B','#6B8E9B','#8A6F3E','#4F7C82','#D3B982','#7A3E3E'];
const short=(s:any,n=14)=>{const t=String(s??'');return t.length>n?t.slice(0,n-1)+'…':t;};
export const fmtNum=(v:number,money_?:boolean)=>money_?money(v):Math.abs(v)>=1e6?`${(v/1e6).toFixed(1)}M`:Math.abs(v)>=1e3?`${(v/1e3).toFixed(1)}k`:String(Math.round(v*100)/100);
export type Series={key:string;label:string;money?:boolean};
const Legend=({series}:{series:Series[]})=>series.length>1?<div className='flex gap-4 text-[12px] text-muted mb-3 flex-wrap'>{series.map((s,j)=><span key={s.key} className='inline-flex items-center gap-1.5'><i className='w-2.5 h-2.5 rounded-full' style={{background:COLORS[j%COLORS.length]}}/>{s.label}</span>)}</div>:null;

export function BarChart({rows,x,series}:{rows:Record<string,any>[];x:string;series:Series[]}){
 const data=rows.slice(0,24);if(!data.length)return null;
 const max=Math.max(1,...data.flatMap(r=>series.map(s=>Math.abs(Number(r[s.key])||0))));
 const bw=series.length>2?9:series.length>1?13:20;const gw=series.length*(bw+2);const slot=Math.max(gw+16,34);
 const W=Math.max(520,data.length*slot+64),H=260,L=56,B=64,T=10,ph=H-B-T;const wide=W>900;
 return <div><Legend series={series}/><div className={wide?'overflow-x-auto':''}><svg role='img' aria-label='Bar chart' viewBox={`0 0 ${W} ${H}`} width={wide?W:'100%'} className='block'>
  {[0,.25,.5,.75,1].map(t=><g key={t}><line x1={L} x2={W-6} y1={T+ph*(1-t)} y2={T+ph*(1-t)} stroke={t===0?'#DDE3E4':'#F0F3F3'}/><text x={L-8} y={T+ph*(1-t)+3} fontSize='10' textAnchor='end' fill='#8A979B'>{fmtNum(max*t,series[0]?.money)}</text></g>)}
  {data.map((r,i)=>{const gx=L+10+i*slot+(slot-gw)/2-5;return <g key={i}>
   {series.map((s,j)=>{const v=Math.abs(Number(r[s.key])||0);const h=v/max*ph;return <rect key={s.key} x={gx+j*(bw+2)} y={T+ph-h} width={bw} height={Math.max(h,v?2:0)} rx={Math.min(4,bw/2)} fill={COLORS[j%COLORS.length]}><title>{`${r[x]} — ${s.label}: ${fmtNum(Number(r[s.key])||0,s.money)}`}</title></rect>;})}
   <text x={gx+gw/2} y={H-B+16} fontSize='10' fill='#66757A' textAnchor='end' transform={`rotate(-30 ${gx+gw/2} ${H-B+16})`}>{short(r[x],16)}</text></g>;})}
 </svg></div></div>;
}
export function LineChart({rows,x,series,whole,h}:{rows:Record<string,any>[];x:string;series:Series[];whole?:boolean;h?:number}){
 const data=rows.slice(-60);if(data.length<2)return <BarChart rows={rows} x={x} series={series}/>;
 const vals=data.flatMap(r=>series.map(s=>Number(r[s.key])||0));const max=whole?Math.max(4,Math.ceil(Math.max(...vals)/4)*4):Math.max(1,...vals),min=Math.min(0,...vals); // whole: counts of people, so the axis steps are whole numbers
 const W=Math.max(520,data.length*38+70),H=h||260,L=56,B=52,T=10,pw=W-L-16,ph=H-B-T;const px=(i:number)=>L+i*(pw/(data.length-1));const py=(v:number)=>T+ph-(v-min)/((max-min)||1)*ph;const wide=W>900;
 return <div><Legend series={series}/><div className={wide?'overflow-x-auto':''}><svg role='img' aria-label='Line chart' viewBox={`0 0 ${W} ${H}`} width={wide?W:'100%'} className='block'>
  {[0,.25,.5,.75,1].map(t=><g key={t}><line x1={L} x2={W-6} y1={T+ph*(1-t)} y2={T+ph*(1-t)} stroke={t===0?'#DDE3E4':'#F0F3F3'}/><text x={L-8} y={T+ph*(1-t)+3} fontSize='10' textAnchor='end' fill='#8A979B'>{fmtNum(min+(max-min)*t,series[0]?.money)}</text></g>)}
  {series.map((s,j)=>{const c=COLORS[j%COLORS.length];const pts=data.map((r,i)=>`${px(i)},${py(Number(r[s.key])||0)}`).join(' ');return <g key={s.key}>
   {j===0&&<polygon points={`${px(0)},${py(min>0?min:0)} ${pts} ${px(data.length-1)},${py(min>0?min:0)}`} fill={c} opacity={.07}/>}
   <polyline fill='none' stroke={c} strokeWidth={2.2} strokeLinejoin='round' points={pts}/>{data.map((r,i)=><circle key={i} cx={px(i)} cy={py(Number(r[s.key])||0)} r={3} fill='#fff' stroke={c} strokeWidth={2}><title>{`${r[x]} — ${s.label}: ${fmtNum(Number(r[s.key])||0,s.money)}`}</title></circle>)}</g>;})}
  {data.map((r,i)=>(data.length<=14||i%Math.ceil(data.length/12)===0)&&<text key={i} x={px(i)} y={H-B+16} fontSize='10' fill='#66757A' textAnchor='end' transform={`rotate(-30 ${px(i)} ${H-B+16})`}>{short(r[x],10)}</text>)}
 </svg></div></div>;
}
export function PieChart({data,money_}:{data:{label:string;value:number}[];money_?:boolean}){
 const items=data.filter(d=>d.value>0).slice(0,10);const total=items.reduce((s,d)=>s+d.value,0);if(!total)return null;
 let a=-Math.PI/2;const R=84,C=100;
 return <div className='flex flex-wrap items-center gap-8'><svg role='img' aria-label='Donut chart' width={200} height={200} className='shrink-0'>
  {items.length===1?<circle cx={C} cy={C} r={R} fill={COLORS[0]}/>:items.map((d,i)=>{const ang=d.value/total*Math.PI*2;const x1=C+R*Math.cos(a),y1=C+R*Math.sin(a);a+=ang;const x2=C+R*Math.cos(a),y2=C+R*Math.sin(a);
   return <path key={i} d={`M${C},${C} L${x1},${y1} A${R},${R} 0 ${ang>Math.PI?1:0} 1 ${x2},${y2} Z`} fill={COLORS[i%COLORS.length]} stroke='#fff' strokeWidth={2}><title>{`${d.label}: ${fmtNum(d.value,money_)} (${Math.round(d.value/total*100)}%)`}</title></path>;})}
  <circle cx={C} cy={C} r={52} fill='#fff'/><text x={C} y={C-2} textAnchor='middle' fontSize='15' fontWeight='600' fill='#263238'>{fmtNum(total,money_)}</text><text x={C} y={C+14} textAnchor='middle' fontSize='10' fill='#8A979B'>total</text></svg>
  <ul className='text-[13px] space-y-2 min-w-[200px]'>{items.map((d,i)=><li key={i} className='flex items-center gap-2.5'><i className='w-2.5 h-2.5 rounded-full shrink-0' style={{background:COLORS[i%COLORS.length]}}/><span className='truncate max-w-[200px] flex-1'>{d.label}</span><b className='tabular-nums'>{fmtNum(d.value,money_)}</b><span className='text-muted w-9 text-right text-[12px]'>{Math.round(d.value/total*100)}%</span></li>)}</ul></div>;
}
