// Inventory → Stock overview (Pabau-style): item counts, stock movements over the last 30 days
// and where purchase orders stand. Worked out from products, movements, orders and deliveries.
import {Actor,loadAll} from './store';
import {can} from './permissions';
import {HttpError} from './record.service';
import {clinicToday,clinicDay} from './clock';

const n=(v:any)=>Number(v)||0;
const back=(d:string,k:number)=>new Date(Date.parse(d+'T00:00:00Z')-k*864e5).toISOString().slice(0,10);
export async function stockOverview(actor:Actor,span=30){
 const N=[7,30,90].includes(span)?span:30;
 if(!(await can(actor.role,'products','view')))throw new HttpError(403,'Your role cannot see stock.');
 const today=clinicToday();const from=back(today,N-1);const soon=back(today,-14);
 const products=(await loadAll('products',actor)).filter(p=>p.status!=='archived');
 const moves=(await can(actor.role,'stockmovements','view'))?await loadAll('stockmovements',actor):[];
 const poView=await can(actor.role,'purchaseorders','view');const pos=poView?await loadAll('purchaseorders',actor):[];
 const grs=(await can(actor.role,'goodsreceipts','view'))?await loadAll('goodsreceipts',actor):[];
 const active=products.filter(p=>p.status==='active');
 const out=active.filter(p=>n(p.payload.quantity)<=0);
 const low=active.filter(p=>n(p.payload.quantity)>0&&n(p.payload.reorderLevel)>0&&n(p.payload.quantity)<=n(p.payload.reorderLevel));
 // the last stock count is the latest adjustment movement
 const counts=moves.filter(m=>m.payload.movementType==='adjustment').map(m=>clinicDay(m.payload.movedAt||m.created_at)).sort();
 const days:{date:string;count:number;in:number;out:number}[]=[];for(let i=N-1;i>=0;i--)days.push({date:back(today,i),count:0,in:0,out:0});
 const idx=new Map(days.map((d,i)=>[d.date,i]));
 for(const m of moves){const d=clinicDay(m.payload.movedAt||m.created_at);const i=idx.get(d);if(i===undefined)continue;days[i].count++;const q=n(m.payload.quantity);if(q>=0)days[i].in+=q;else days[i].out+=-q;}
 const by=(s:string[])=>pos.filter(p=>s.includes(p.status)).length;
 const arriving=pos.filter(p=>['ordered','partially_received'].includes(p.status)&&(!p.payload.expectedDate||String(p.payload.expectedDate)<=soon));
 const received30=grs.filter(g=>clinicDay(g.payload.receivedAt||g.created_at)>=from).reduce((s,g)=>s+n(g.payload.quantity),0);
 const spend30=pos.filter(p=>!['draft','cancelled'].includes(p.status)&&String(p.payload.orderDate||clinicDay(p.created_at))>=from).reduce((s,p)=>s+n(p.payload.total),0);
 return {today,from,span:N,
  items:{all:active.length,out:out.length,low:low.length,arriving:arriving.length,lastCount:counts[counts.length-1]||'',blocked:products.filter(p=>p.status==='blocked').length},
  movements:{total:days.reduce((s,d)=>s+d.count,0),days},
  orders:poView?{open:by(['draft']),processing:by(['submitted','approved']),sent:by(['ordered']),received:by(['partially_received']),complete:by(['received']),itemsReceived30:received30,spend30:Math.round(spend30*100)/100}:null};
}

// Big Spender report: how much was spent in a period, split by client, service, category, employee,
// payment method or location, biggest first. Sales come from finalised invoices; methods from payments.
export const SEGMENTS=['client','service','category','employee','method','location'] as const;
export async function bigSpenders(actor:Actor,q:{from?:string;to?:string;segment?:string}){
 if(!(await can(actor.role,'invoices','view')))throw new HttpError(403,'Your role cannot see sales.');
 const ok=(s?:string)=>/^\d{4}-\d{2}-\d{2}$/.test(String(s||''));
 const to=ok(q.to)?String(q.to):clinicToday();const from=ok(q.from)?String(q.from):back(to,364);
 if(from>to)throw new HttpError(400,'“From” date is after “To” date');
 const seg=(SEGMENTS as readonly string[]).includes(String(q.segment))?String(q.segment):'client';
 const inRange=(d:string)=>d>=from&&d<=to;
 const map=new Map<string,{label:string;value:number;count:number}>();
 const add=(k:string,v:number)=>{const key=k.trim()||'Not recorded';const e=map.get(key.toLowerCase())||{label:key,value:0,count:0};e.value+=v;e.count++;map.set(key.toLowerCase(),e);};
 if(seg==='method'){
  if(!(await can(actor.role,'payments','view')))throw new HttpError(403,'Your role cannot see payments.');
  const METHOD:Record<string,string>={cash:'Cash',card:'Card',bkash:'bKash',nagad:'Nagad',bank_transfer:'Bank transfer',online_gateway:'Online gateway'};
  const mName=(m:any)=>METHOD[String(m||'')]||String(m||'');
  for(const p of await loadAll('payments',actor)){if(!inRange(clinicDay(p.payload.paidAt||p.created_at)))continue;const a=n(p.payload.amount);if(p.status==='verified'&&a>0)add(mName(p.payload.method),a);else if(p.status==='refunded'||a<0)add(mName(p.payload.method),-Math.abs(a));}
 }else{
  const svc=seg==='category'?new Map((await loadAll('services',actor)).map(s=>[String(s.payload.name||'').toLowerCase(),String(s.payload.category||'')])):new Map<string,string>();
  for(const i of await loadAll('invoices',actor)){if(['draft','cancelled'].includes(i.status))continue;if(!inRange(String(i.payload.issueDate||clinicDay(i.created_at)).slice(0,10)))continue;
   if(seg==='client'){add(String(i.payload.customer||''),n(i.payload.total));continue;}
   if(seg==='location'){add(String(i.payload.branch||'Main clinic'),n(i.payload.total));continue;}
   for(const l of (i.payload.lines||[])){const v=n(l.amount);if(seg==='service')add(String(l.description||''),v);else if(seg==='employee')add(String(l.employee||l.doctor||i.payload.salesperson||'').replace(/@.*/,''),v);else add(l.itemType==='package'?'Packages':l.itemType==='product'?'Products':(svc.get(String(l.description||'').toLowerCase())||l.category||'Other'),v);}}
 }
 const rows=[...map.values()].map(r=>({...r,value:Math.round(r.value*100)/100})).filter(r=>r.value!==0).sort((a,b)=>b.value-a.value);
 const total=Math.round(rows.reduce((s,r)=>s+r.value,0)*100)/100;
 return {from,to,segment:seg,total,count:rows.length,rows:rows.map(r=>({...r,share:total?Math.round(r.value/total*1000)/10:0}))};
}
