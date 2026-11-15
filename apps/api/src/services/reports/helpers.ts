import {Row} from '../store';
import {Ctx,Out,ColType,col,T,n,r2,pc,lc,same,cdate,DATE,today,addDays} from './engine';

export const IV=(r:Row)=>!['draft','cancelled'].includes(r.status);
// money received, net of refunds (a refund is a negative 'refunded' ledger row)
export const PAID=(r:Row)=>(r.status==='verified'&&n(r.payload.amount)>0)||(r.status==='refunded'&&n(r.payload.amount)<0);
export const EXP=(r:Row)=>['approved','paid'].includes(r.status); // pending expenses are not counted until approved
export const DONE=(r:Row)=>r.status==='completed';
export const fmt=(v:any,t?:ColType)=>t==='money'?`৳ ${Number(v||0).toLocaleString('en-BD',{maximumFractionDigits:2})}`:t==='pct'?`${v}%`:T(v);
/** key/value style report (executive KPIs, statements) */
export function kv(rows:[string,any,ColType?,string?][],cards?:{label:string;value:any;type?:ColType}[],notes?:string[]):Out{
 return {summary:cards||rows.slice(0,4).map(([label,value,type])=>({label,value,type})),columns:[col('metric','Metric'),col('value','Value'),col('note','Note')],rows:rows.map(([metric,value,type,note])=>({metric,value:fmt(value,type),note:note||''})),chart:null,notes};
}
export const dateOf=(res:string,r:Row)=>(DATE[res]||cdate)(r);
/** invoice lines (service / package / product / charge) of invoices in the period */
export function invLines(c:Ctx,type?:string){
 const out:{invoice:string;customer:string;desc:string;type:string;qty:number;amount:number;date:string;status:string}[]=[];
 for(const r of c.rows('invoices',{where:IV}))for(const l of (r.payload.lines||[]))if(!type||l.itemType===type)out.push({invoice:r.payload.invoiceNo,customer:r.payload.customer,desc:T(l.description),type:l.itemType,qty:n(l.quantity),amount:n(l.amount),date:dateOf('invoices',r),status:r.status});
 return out;
}
/** customer name → dates of real visits (completed appointment or finalized invoice), all time */
export function visitsMap(c:Ctx){
 const m=new Map<string,string[]>();const push=(k:string,d:string)=>{const key=lc(k);if(!key)return;(m.get(key)||m.set(key,[]).get(key)!).push(d);};
 for(const a of c.all('appointments'))if(a.status==='completed')push(a.payload.customer,dateOf('appointments',a));
 for(const i of c.all('invoices'))if(IV(i))push(i.payload.customer,dateOf('invoices',i));
 for(const v of m.values())v.sort();return m;
}
export const slaMinutes=(c:Ctx)=>n(c.all('settings').find(s=>s.payload.key==='lead_response_sla_minutes')?.payload.value)||30;
export const setting=(c:Ctx,k:string,d:number)=>{const s=c.all('settings').find(x=>x.payload.key===k);return s&&s.payload.value!==''?n(s.payload.value):d;};
export const svcPrice=(c:Ctx)=>{const m=new Map<string,number>();for(const s of c.all('services'))m.set(lc(s.payload.name),n(s.payload.price)*(1-n(s.payload.discountPercent)/100));return m;};
/** revenue attributed to a doctor = net price of the services in their completed appointments */
export function doctorRevenue(c:Ctx){
 const price=svcPrice(c);const m=new Map<string,{revenue:number;done:number}>();
 for(const a of c.rows('appointments',{where:DONE})){const k=T(a.payload.doctor)||'Unassigned';const x=m.get(k)||{revenue:0,done:0};x.revenue+=price.get(lc(a.payload.service))||0;x.done++;m.set(k,x);}
 return m;
}
/** conversation messages (flattened) timestamped inside the period */
export function msgs(c:Ctx,filterRange=true){
 const out:{conv:Row;dir:string;at:string;by:string;status:string;text:string}[]=[];
 for(const cv of c.data.conversations||[]){if(!c.pass(cv))continue;for(const m of (cv.payload.messages||[]))if(!filterRange||c.inRange(T(m.at).slice(0,10)))out.push({conv:cv,dir:m.dir,at:T(m.at),by:T(m.by),status:T(m.status),text:T(m.text)});}
 return out;
}
export const minsBetween=(a:string,b:string)=>Math.max(0,Math.round((Date.parse(b)-Date.parse(a))/60000));
/** response times: every inbound message → next outbound message in the same conversation */
export function responses(c:Ctx){
 const out:{conv:Row;minutes:number;by:string}[]=[];
 for(const cv of c.data.conversations||[]){if(!c.pass(cv))continue;const ms=[...(cv.payload.messages||[])].sort((a:any,b:any)=>T(a.at).localeCompare(T(b.at)));
  for(let i=0;i<ms.length;i++){if(ms[i].dir!=='in')continue;if(!c.inRange(T(ms[i].at).slice(0,10)))continue;const next=ms.slice(i+1).find((x:any)=>x.dir==='out');if(next)out.push({conv:cv,minutes:minsBetween(ms[i].at,next.at),by:T(next.by)});}}
 return out;
}
export const median=(a:number[])=>{if(!a.length)return 0;const s=[...a].sort((x,y)=>x-y);return s[Math.floor(s.length/2)];};
export const daysAgo=(k:number)=>addDays(today(),-k);
export const nm=(v:any)=>T(v)||'—';
export const monthKey=(d:string)=>d.slice(0,7);
