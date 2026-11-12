// Report engine: every report is computed from live module records (never hard-coded numbers).
// Builders: L = detail list, G = grouped summary, S = time series. Custom reports return an Out directly.
import {Actor,Row,loadAll} from '../store';
import {normalizePhone} from '../record.service';

export type ColType='text'|'money'|'num'|'pct'|'date'|'status';
export type Col={key:string;label:string;type?:ColType};
export type Card={label:string;value:any;type?:ColType};
export type Out={summary?:Card[];chart?:{type:'bar'|'line'|'pie';x:string;y:string[]}|null;chartData?:Record<string,any>[];columns:Col[];rows:Record<string,any>[];notes?:string[]};
export type Filters={from:string;to:string;branch?:string;employee?:string;doctor?:string;service?:string;package?:string;q?:string;days?:number};
export type Rep={key:string;cat:string;title:string;perm:string;desc?:string;span?:number;run:(c:Ctx)=>Promise<Out>|Out};
export const CATS=[['executive','Executive Dashboard'],['lead-crm','Lead & CRM Reports'],['social','Social Media & Communication'],['customer','Customer Reports'],['appointment','Appointment Reports'],['patient','Patient & Treatment Reports'],['staff','Doctor & Staff Reports'],['service','Service Reports'],['package','Package Reports'],['inventory','Pharmacy & Inventory Reports'],['purchase','Purchase & Supplier Reports'],['sales','Sales & Billing Reports'],['finance','Financial & Accounts Reports'],['automation','Marketing Automation & Retention'],['feedback','Feedback & Reviews']] as const;

// ── tiny helpers
export const T=(v:any)=>String(v??'');
export const lc=(v:any)=>T(v).trim().toLowerCase();
export const same=(a:any,b:any)=>lc(a)!==''&&lc(a)===lc(b);
export const n=(v:any)=>Number(v)||0;
export const r2=(x:number)=>Math.round((x||0)*100)/100;
export const pc=(a:number,b:number)=>b?r2(a/b*100):0;
export const avg=(a:number[])=>a.length?r2(a.reduce((s,x)=>s+x,0)/a.length):0;
export const sum=(rs:Row[],k:string)=>r2(rs.reduce((s,r)=>s+n(r.payload[k]),0));
export const col=(key:string,label:string,type?:ColType):Col=>({key,label,type});
export const today=()=>new Date().toISOString().slice(0,10);
export const addDays=(d:string,k:number)=>new Date(Date.parse(d+'T00:00:00Z')+k*864e5).toISOString().slice(0,10);
export const cdate=(r:Row)=>r.created_at.slice(0,10);
export const pdate=(k:string)=>(r:Row)=>T(r.payload[k]).slice(0,10)||cdate(r);
export const DATE:Record<string,(r:Row)=>string>={appointments:pdate('dateTime'),invoices:pdate('issueDate'),payments:pdate('paidAt'),expenses:pdate('date'),tasks:pdate('dueDate'),encounters:pdate('visitDate'),treatmentsessions:pdate('sessionDate'),
 consents:pdate('signedAt'),customerpackages:pdate('purchaseDate'),packageledger:pdate('entryDate'),stockmovements:pdate('movedAt'),purchaseorders:pdate('orderDate'),goodsreceipts:pdate('receivedAt'),cashsessions:pdate('openedAt'),
 deliverylog:pdate('sentAt'),automationruns:pdate('ranAt'),memberships:pdate('startDate'),attendance:pdate('date'),batches:pdate('receivedDate'),reconciliations:pdate('statementDate'),treatmentplans:pdate('followUpDate'),campaigns:pdate('startDate')};
export const week=(d:string)=>{const t=Date.parse(d+'T00:00:00Z');const day=(new Date(t).getUTCDay()+6)%7;return addDays(d,-day);}; // Monday of that week
export const gran=(d:string,g:'day'|'week'|'month'|'year')=>g==='day'?d:g==='week'?week(d):g==='month'?d.slice(0,7):d.slice(0,4);
export const normPhone=(p:any)=>T(p)?normalizePhone(p):'';
const EMP=['owner','assignee','assignedTo','doctor','therapist','openedBy','requestedBy','verifiedBy','respondedBy','manager','staff'];
const SVC=['service','procedure','interestedService'];

export class Ctx{
 data:Record<string,Row[]>={};
 constructor(public f:Filters,public actor:Actor){}
 async need(...keys:string[]){for(const k of keys)if(!this.data[k]){let rs=await loadAll(k,this.actor);if(this.f.branch)rs=rs.filter(r=>r.branch_id===this.f.branch);this.data[k]=rs;}}
 /** all rows of a resource, no date/filters (for look-ups such as price lists) */
 all(res:string){return this.data[res]||[];}
 inRange(d:string){return (!this.f.from||d>=this.f.from)&&(!this.f.to||d<=this.f.to);}
 pass(r:Row){
  const f=this.f,p=r.payload;
  if(f.employee){const has=EMP.filter(k=>p[k]!==undefined);if(has.length&&!has.some(k=>same(p[k],f.employee)))return false;}
  if(f.doctor&&p.doctor!==undefined&&!same(p.doctor,f.doctor))return false;
  if(f.service){const has=SVC.filter(k=>p[k]!==undefined);if(has.length&&!has.some(k=>Array.isArray(p[k])?p[k].some((x:any)=>same(x,f.service)):same(p[k],f.service)))return false;}
  if(f.package&&p.package!==undefined&&!same(p.package,f.package))return false;
  if(f.q&&!JSON.stringify(p).toLowerCase().includes(lc(f.q))&&!r.status.includes(lc(f.q)))return false;
  return true;
 }
 /** rows of a resource within the selected period and filters */
 rows(res:string,o:{date?:((r:Row)=>string)|false;where?:(r:Row)=>boolean}={}){
  const dfn=o.date===false?null:(o.date||DATE[res]||cdate);
  return (this.data[res]||[]).filter(r=>(!dfn||this.inRange(dfn(r)))&&this.pass(r)&&(!o.where||o.where(r)));
 }
 /** like rows() but ignores the date range (current state reports) */
 live(res:string,where?:(r:Row)=>boolean){return this.rows(res,{date:false,where});}
 /** period buckets between from and to */
 periods(g:'day'|'week'|'month'|'year'){
  const out:string[]=[];const end=this.f.to;
  if(g==='day'){let d=this.f.from<addDays(end,-399)?addDays(end,-399):this.f.from;for(;d<=end;d=addDays(d,1))out.push(d);return out;} // daily view is limited to the last 400 days of the range
  if(g==='week'){for(let d=week(this.f.from);d<=end&&out.length<600;d=addDays(d,7))out.push(d);return out;}
  let y=+this.f.from.slice(0,4),m=+this.f.from.slice(5,7);const ey=+end.slice(0,4),em=+end.slice(5,7);
  while((y<ey||(y===ey&&m<=em))&&out.length<600){out.push(g==='year'?String(y):`${y}-${String(m).padStart(2,'0')}`);if(g==='year')y++;else{m++;if(m>12){m=1;y++;}}}
  return out;
 }
}
export const group=(rows:Row[],key:(r:Row)=>string)=>{const m=new Map<string,Row[]>();for(const r of rows){const k=key(r)||'—';(m.get(k)||m.set(k,[]).get(k)!).push(r);}return m;};

// ── builders
export type Metric={k:string;l:string;t?:ColType;f:(rs:Row[],c:Ctx)=>number;total?:'sum'|'avg'|'none'};
export const M=(k:string,l:string,f:(rs:Row[],c:Ctx)=>number,t:ColType='num',total:'sum'|'avg'|'none'='sum'):Metric=>({k,l,t,f,total});
export const cnt=(l='Count',k='count')=>M(k,l,rs=>rs.length);
export const sumM=(k:string,l:string,field:string,t:ColType='money')=>M(k,l,rs=>sum(rs,field),t);

/** L: detail list. cols map to payload keys (or special: status, created, id). */
export function L(key:string,cat:string,title:string,perm:string,res:string,cols:Col[],o:{where?:(r:Row)=>boolean;date?:((r:Row)=>string)|false;sort?:(a:Row,b:Row)=>number;cards?:{label:string;f:(rs:Row[],c:Ctx)=>any;type?:ColType}[];pie?:string;extra?:(r:Row,c:Ctx)=>Record<string,any>;desc?:string;uses?:string[];span?:number}={}):Rep{
 return {key,cat,title,perm,desc:o.desc,span:o.span,run:async c=>{
  await c.need(res,...(o.uses||[]));
  let rs=c.rows(res,{date:o.date,where:o.where});if(o.sort)rs=[...rs].sort(o.sort);
  const rows=rs.slice(0,1000).map(r=>{const x:Record<string,any>={};for(const cl of cols){x[cl.key]=cl.key==='status'?r.status:cl.key==='created'?cdate(r):r.payload[cl.key];}return {...x,...(o.extra?o.extra(r,c):{})};});
  const cards=[{label:'Records',value:rs.length,type:'num' as ColType},...(o.cards||[]).map(k=>({label:k.label,value:k.f(rs,c),type:k.type}))];
  if(o.pie){const g=group(rs,r=>o.pie==='status'?r.status:T(r.payload[o.pie!]));
   return {summary:cards,columns:cols,rows,chart:{type:'pie' as const,x:'label',y:['value']},chartData:[...g.entries()].map(([label,v])=>({label,value:v.length}))};}
  return {summary:cards,columns:cols,rows,chart:null};
 }};
}
/** G: grouped summary. */
export function G(key:string,cat:string,title:string,perm:string,res:string,o:{by:(r:Row,c:Ctx)=>string;label:string;metrics:Metric[];where?:(r:Row)=>boolean;date?:((r:Row)=>string)|false;sort?:string;dir?:'asc'|'desc';top?:number;chart?:'bar'|'pie'|'line'|null;chartY?:string[];desc?:string;uses?:string[];labels?:(k:string,c:Ctx)=>string;span?:number}):Rep{
 return {key,cat,title,perm,desc:o.desc,span:o.span,run:async c=>{
  await c.need(res,...(o.uses||[]));
  const rs=c.rows(res,{date:o.date,where:o.where});
  let rows=[...group(rs,r=>o.by(r,c)).entries()].map(([k,v])=>{const x:Record<string,any>={__k:k,key:o.labels?o.labels(k,c):k};for(const m of o.metrics)x[m.k]=m.f(v,c);return x;});
  const sk=o.sort||o.metrics[0].k;rows.sort((a,b)=>(o.dir==='asc'?1:-1)*((n(a[sk])-n(b[sk]))||T(a.key).localeCompare(T(b.key))));
  if(o.top)rows=rows.slice(0,o.top);
  const tot:Record<string,any>={};for(const m of o.metrics){if(m.total==='none')continue;tot[m.k]=m.total==='avg'?avg(rows.map(r=>n(r[m.k]))):r2(rows.reduce((s,r)=>s+n(r[m.k]),0));}
  const summary:Card[]=[{label:`${o.label}s`,value:rows.length,type:'num'},...o.metrics.filter(m=>m.total!=='none').slice(0,5).map(m=>({label:(m.total==='avg'?'Avg ':'Total ')+m.l,value:tot[m.k],type:m.t}))];
  return {summary,columns:[col('key',o.label),...o.metrics.map(m=>col(m.k,m.l,m.t))],rows:rows.map(({__k,...r})=>r),chart:o.chart===null?null:{type:o.chart||'bar',x:'key',y:o.chartY||[o.metrics[0].k]}};
 }};
}
/** S: time series (day / week / month / year) combining metrics from one or several resources. */
export function S(key:string,cat:string,title:string,perm:string,g:'day'|'week'|'month'|'year',sources:{res:string;date?:(r:Row)=>string;where?:(r:Row)=>boolean;metrics:Metric[]}[],o:{derived?:{k:string;l:string;t?:ColType;f:(row:Record<string,any>)=>number}[];growth?:string;desc?:string;chartY?:string[];chartType?:'bar'|'line';span?:number}={}):Rep{
 return {key,cat,title,perm,desc:o.desc,span:o.span,run:async c=>{
  await c.need(...sources.map(s=>s.res));
  const ps=c.periods(g);const rows=ps.map(p=>({period:p} as Record<string,any>));const idx=new Map(ps.map((p,i)=>[p,i]));
  for(const s of sources){const dfn=s.date||DATE[s.res]||cdate;const by=group(c.rows(s.res,{where:s.where}),r=>gran(dfn(r),g));
   for(const [p,rs] of by){const i=idx.get(p);if(i===undefined)continue;for(const m of s.metrics)rows[i][m.k]=m.f(rs,c);}
   for(const m of s.metrics)for(const r of rows)if(r[m.k]===undefined)r[m.k]=0;}
  for(const d of o.derived||[])for(const r of rows)r[d.k]=d.f(r);
  if(o.growth)rows.forEach((r,i)=>{const prev=i?n(rows[i-1][o.growth!]):0;r.growth=i&&prev?pc(n(r[o.growth!])-prev,prev):0;});
  const metrics=[...sources.flatMap(s=>s.metrics),...(o.derived||[]).map(d=>({k:d.k,l:d.l,t:d.t||'num' as ColType,total:'sum' as const}))];
  const columns=[col('period',g==='day'?'Date':g==='week'?'Week of':g==='month'?'Month':'Year'),...metrics.map(m=>col(m.k,m.l,m.t)),...(o.growth?[col('growth','Growth %','pct')]:[])];
  const summary:Card[]=metrics.filter((m:any)=>m.total!=='none').slice(0,6).map(m=>({label:`Total ${m.l}`,value:r2(rows.reduce((s,r)=>s+n(r[m.k]),0)),type:m.t}));
  return {summary,columns,rows,chart:{type:o.chartType||'line',x:'period',y:o.chartY||metrics.slice(0,3).map(m=>m.k)}};
 }};
}
export const REPORTS:Rep[]=[];
export const add=(...r:Rep[])=>{REPORTS.push(...r);};
export const statusIs=(...s:string[])=>(r:Row)=>s.includes(r.status);
export const isSocial=(r:Row)=>['Facebook','Messenger','Instagram','WhatsApp'].includes(T(r.payload.source));
/** segment rule parser shared with the Customers module (tag=, vip=, source=, consent=, id=) */
export function segmentMatch(rule:string,c:Row){
 return T(rule).split('&').map(s=>s.trim()).filter(Boolean).every(part=>{const [k,...v]=part.split('=');const val=v.join('=').trim();const p=c.payload;
  switch(k.trim()){case 'tag':return (p.tags||[]).map(lc).includes(lc(val));case 'vip':return !!p.vip===(val==='true');case 'source':return same(p.source,val);case 'consent':return !!p.marketingConsent===(val==='true');case 'id':return c.id===val;default:return true;}});
}
