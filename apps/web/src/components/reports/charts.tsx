'use client';
import React from 'react';
import {money} from '@/lib/format';
const COLORS=['#17343B','#B89A63','#258653','#C58A22','#B94141','#6B8E9B','#8A6F3E','#4F7C82','#D3B982','#7A3E3E'];
const short=(s:any,n=14)=>{const t=String(s??'');return t.length>n?t.slice(0,n-1)+'…':t;};
export const fmtNum=(v:number,money_?:boolean)=>money_?money(v):Math.abs(v)>=1e6?`${(v/1e6).toFixed(1)}M`:Math.abs(v)>=1e3?`${(v/1e3).toFixed(1)}k`:String(Math.round(v*100)/100);
export type Series={key:string;label:string;money?:boolean};

export function BarChart({rows,x,series}:{rows:Record<string,any>[];x:string;series:Series[]}){
 const data=rows.slice(0,24);if(!data.length)return null;
 const max=Math.max(1,...data.flatMap(r=>series.map(s=>Math.abs(Number(r[s.key])||0))));
 const W=Math.max(560,data.length*(series.length*16+22)+60),H=250,L=52,B=62,T=14,ph=H-B-T;
 return <div className='overflow-x-auto'><svg role='img' aria-label='Bar chart' width={W} height={H} className='block'>
  {[0,.25,.5,.75,1].map(t=><g key={t}><line x1={L} x2={W-8} y1={T+ph*(1-t)} y2={T+ph*(1-t)} stroke='#EEF1F2'/><text x={L-6} y={T+ph*(1-t)+3} fontSize='10' textAnchor='end' fill='#66757A'>{fmtNum(max*t,series[0]?.money)}</text></g>)}
  {data.map((r,i)=>{const gw=series.length*14+6;const gx=L+8+i*(gw+8);return <g key={i}>
   {series.map((s,j)=>{const v=Math.abs(Number(r[s.key])||0);const h=v/max*ph;return <rect key={s.key} x={gx+j*14} y={T+ph-h} width={12} height={Math.max(h,v?1:0)} rx={2} fill={COLORS[j%COLORS.length]}><title>{`${r[x]} — ${s.label}: ${fmtNum(Number(r[s.key])||0,s.money)}`}</title></rect>;})}
   <text x={gx+gw/2-3} y={H-B+14} fontSize='10' fill='#526166' textAnchor='end' transform={`rotate(-35 ${gx+gw/2-3} ${H-B+14})`}>{short(r[x])}</text></g>;})}
 </svg>
 {series.length>1&&<div className='flex gap-4 text-[11px] mt-1 flex-wrap'>{series.map((s,j)=><span key={s.key} className='inline-flex items-center gap-1'><i className='w-2.5 h-2.5 rounded-sm' style={{background:COLORS[j%COLORS.length]}}/>{s.label}</span>)}</div>}</div>;
}
export function LineChart({rows,x,series}:{rows:Record<string,any>[];x:string;series:Series[]}){
 const data=rows.slice(-60);if(data.length<2)return <BarChart rows={rows} x={x} series={series}/>;
 const max=Math.max(1,...data.flatMap(r=>series.map(s=>Number(r[s.key])||0)));const min=Math.min(0,...data.flatMap(r=>series.map(s=>Number(r[s.key])||0)));
 const W=Math.max(560,data.length*34+70),H=250,L=52,B=48,T=14,pw=W-L-14,ph=H-B-T;const px=(i:number)=>L+i*(pw/(data.length-1));const py=(v:number)=>T+ph-(v-min)/((max-min)||1)*ph;
 return <div className='overflow-x-auto'><svg role='img' aria-label='Line chart' width={W} height={H} className='block'>
  {[0,.25,.5,.75,1].map(t=><g key={t}><line x1={L} x2={W-8} y1={T+ph*(1-t)} y2={T+ph*(1-t)} stroke='#EEF1F2'/><text x={L-6} y={T+ph*(1-t)+3} fontSize='10' textAnchor='end' fill='#66757A'>{fmtNum(min+(max-min)*t,series[0]?.money)}</text></g>)}
  {series.map((s,j)=><g key={s.key}><polyline fill='none' stroke={COLORS[j%COLORS.length]} strokeWidth={2} points={data.map((r,i)=>`${px(i)},${py(Number(r[s.key])||0)}`).join(' ')}/>{data.map((r,i)=><circle key={i} cx={px(i)} cy={py(Number(r[s.key])||0)} r={3} fill={COLORS[j%COLORS.length]}><title>{`${r[x]} — ${s.label}: ${fmtNum(Number(r[s.key])||0,s.money)}`}</title></circle>)}</g>)}
  {data.map((r,i)=>(data.length<=14||i%Math.ceil(data.length/12)===0)&&<text key={i} x={px(i)} y={H-B+14} fontSize='10' fill='#526166' textAnchor='end' transform={`rotate(-35 ${px(i)} ${H-B+14})`}>{short(r[x],10)}</text>)}
 </svg>
 {series.length>1&&<div className='flex gap-4 text-[11px] mt-1 flex-wrap'>{series.map((s,j)=><span key={s.key} className='inline-flex items-center gap-1'><i className='w-2.5 h-2.5 rounded-sm' style={{background:COLORS[j%COLORS.length]}}/>{s.label}</span>)}</div>}</div>;
}
export function PieChart({data,money_}:{data:{label:string;value:number}[];money_?:boolean}){
 const items=data.filter(d=>d.value>0).slice(0,10);const total=items.reduce((s,d)=>s+d.value,0);if(!total)return null;
 let a=-Math.PI/2;const R=82,C=100;
 return <div className='flex flex-wrap items-center gap-6'><svg role='img' aria-label='Pie chart' width={200} height={200}>
  {items.length===1?<circle cx={C} cy={C} r={R} fill={COLORS[0]}/>:items.map((d,i)=>{const ang=d.value/total*Math.PI*2;const x1=C+R*Math.cos(a),y1=C+R*Math.sin(a);a+=ang;const x2=C+R*Math.cos(a),y2=C+R*Math.sin(a);
   return <path key={i} d={`M${C},${C} L${x1},${y1} A${R},${R} 0 ${ang>Math.PI?1:0} 1 ${x2},${y2} Z`} fill={COLORS[i%COLORS.length]} stroke='#fff' strokeWidth={1.5}><title>{`${d.label}: ${fmtNum(d.value,money_)} (${Math.round(d.value/total*100)}%)`}</title></path>;})}
  <circle cx={C} cy={C} r={44} fill='#fff'/><text x={C} y={C+4} textAnchor='middle' fontSize='13' fontWeight='600' fill='#263238'>{fmtNum(total,money_)}</text></svg>
  <ul className='text-xs space-y-1.5'>{items.map((d,i)=><li key={i} className='flex items-center gap-2'><i className='w-2.5 h-2.5 rounded-sm shrink-0' style={{background:COLORS[i%COLORS.length]}}/><span className='truncate max-w-[180px]'>{d.label}</span><b>{fmtNum(d.value,money_)}</b><span className='text-muted'>{Math.round(d.value/total*100)}%</span></li>)}</ul></div>;
}
