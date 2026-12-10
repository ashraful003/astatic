// The weather on the Home greeting: a name for each Open-Meteo weather code and a flat picture for it
// (a soft grey cloud with blue rain, a yellow sun, a pale moon at night), drawn like the reference design.
import React from 'react';

export type Wx={place:string;temperature:number;code:number;isDay:boolean};
type Kind='clear'|'partly'|'cloudy'|'fog'|'drizzle'|'rain'|'snow'|'storm';

const kindOf=(c:number):Kind=>c===0?'clear':c<=2?'partly':c===3?'cloudy':c<=48?'fog':c<=57?'drizzle':c<=67||(c>=80&&c<=82)?'rain':c<=77||c===85||c===86?'snow':c>=95?'storm':'cloudy';

const NAMES:Record<number,string>={1:'Mainly Clear',2:'Partly Cloudy',3:'Overcast',45:'Fog',48:'Freezing Fog',51:'Light Drizzle',53:'Drizzle',55:'Heavy Drizzle',56:'Freezing Drizzle',57:'Freezing Drizzle',
 61:'Light Rain',63:'Rain',65:'Heavy Rain',66:'Freezing Rain',67:'Freezing Rain',71:'Light Snow',73:'Snow',75:'Heavy Snow',77:'Snow Grains',80:'Light Showers',81:'Showers',82:'Heavy Showers',85:'Snow Showers',86:'Heavy Snow Showers',95:'Thunderstorm',96:'Thunderstorm & Hail',99:'Thunderstorm & Hail'};
export const wxName=(code:number,isDay:boolean)=>code===0?(isDay?'Sunny':'Clear'):NAMES[code]||'Cloudy';

const SUN='#FBBF24',MOON='#C7D2FE',CLOUD='#D5DCE5',SHADE='#C3CCD8',DROP='#2F8CF0';
const Sun=({x,y,r}:{x:number;y:number;r:number})=><g>{[0,45,90,135,180,225,270,315].map(a=>{const t=a*Math.PI/180;return <line key={a} x1={x+Math.cos(t)*(r+4)} y1={y+Math.sin(t)*(r+4)} x2={x+Math.cos(t)*(r+8)} y2={y+Math.sin(t)*(r+8)} stroke={SUN} strokeWidth={3} strokeLinecap='round'/>;})}<circle cx={x} cy={y} r={r} fill={SUN}/></g>;
// a crescent: the full disc with a second disc cut out of its upper right
const Moon=({x,y,r}:{x:number;y:number;r:number})=>{const id=`m${x}${y}${r}`;return <g><mask id={id}><rect width='64' height='64' fill='#fff'/><circle cx={x+r*0.55} cy={y-r*0.45} r={r*0.85} fill='#000'/></mask><circle cx={x} cy={y} r={r} fill={MOON} mask={`url(#${id})`}/></g>;};
// a flat cloud built from three discs on a rounded base, with a slightly darker underside
const Cloud=({dy=0}:{dy?:number})=><g transform={`translate(0 ${dy})`}><rect x='12' y='35' width='42' height='12' rx='6' fill={SHADE}/><g fill={CLOUD}><circle cx='21' cy='36' r='9'/><circle cx='33' cy='29' r='13'/><circle cx='45' cy='35' r='9'/><rect x='12' y='34' width='42' height='10' rx='5'/></g></g>;

export function WeatherArt({code,isDay,size=56}:{code:number;isDay:boolean;size?:number}){
 // the moon has no rays, so it is drawn a little larger than the sun to fill the same space
 const k=kindOf(code);const lights=(x:number,y:number,r:number)=>isDay?<Sun x={x} y={y} r={r}/>:<Moon x={x} y={y} r={Math.round(r*1.35)}/>;
 const wet=['drizzle','rain','snow','storm'].includes(k);
 return <svg width={size} height={size} viewBox='0 0 64 64' aria-hidden='true' className='shrink-0'>
  {k==='clear'?lights(32,32,13):<>
   {k==='partly'&&lights(22,22,9)}
   <Cloud dy={wet?-7:k==='fog'?-6:0}/>
   {k==='rain'&&[20,31,42].map(x=><line key={x} x1={x+2} y1='46' x2={x-2} y2='56' stroke={DROP} strokeWidth={3.2} strokeLinecap='round'/>)}
   {k==='drizzle'&&[20,31,42].map(x=><line key={x} x1={x+1} y1='47' x2={x-1} y2='51' stroke={DROP} strokeWidth={3} strokeLinecap='round'/>)}
   {k==='snow'&&[[20,49],[31,55],[42,49]].map(([x,y])=><circle key={x} cx={x} cy={y} r='2.6' fill='#93C5FD'/>)}
   {k==='storm'&&<><polygon points='34,42 26,53 31,53 28,62 40,49 34,49 37,42' fill='#F59E0B'/>{[18,46].map(x=><line key={x} x1={x+2} y1='46' x2={x-2} y2='55' stroke={DROP} strokeWidth={3} strokeLinecap='round'/>)}</>}
   {k==='fog'&&[[14,50,50],[20,56,44]].map(([a,y,b])=><line key={y} x1={a} y1={y} x2={b} y2={y} stroke='#B8C2CF' strokeWidth={3} strokeLinecap='round'/>)}
  </>}
 </svg>;
}
