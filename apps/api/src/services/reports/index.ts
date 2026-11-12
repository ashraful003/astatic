import {Actor} from '../store';
import {can} from '../permissions';
import {pool} from '../../db/pool';
import {loadAll} from '../store';
import './cat-a';import './cat-b';import './cat-c';
import {REPORTS,CATS,Ctx,Filters,today,addDays} from './engine';

export {REPORTS,CATS};
export async function catalog(role:string){
 const out=[];
 for(const [key,label] of CATS){
  const list=[];for(const r of REPORTS.filter(x=>x.cat===key))if(await can(role,r.perm,'view'))list.push({key:r.key,title:r.title,desc:r.desc||'',span:r.span||30});
  out.push({key,label,reports:list});
 }
 return out;
}
export async function reportOptions(actor:Actor){
 const names=async(key:string,where?:(p:any)=>boolean)=>[...new Set((await loadAll(key,actor)).filter(r=>r.status!=='archived'&&(!where||where(r.payload))).map(r=>String(r.payload.name||'')).filter(Boolean))].sort();
 let branches:{id:string;name:string}[]=[];
 if(process.env.NODE_ENV!=='test'){try{const [rows]:any=await pool.query('SELECT id,name FROM branches ORDER BY name');branches=rows;}catch{/* none */}}
 const staff=await names('staff');
 return {branches,employees:staff,doctors:await names('staff',p=>p.role==='doctor'),services:await names('services'),packages:await names('packages')};
}
const clean=(v:any)=>typeof v==='string'&&v.trim()?v.trim():undefined;
export async function runReport(key:string,q:Record<string,any>,actor:Actor){
 const rep=REPORTS.find(r=>r.key===key);if(!rep)throw Object.assign(new Error('Unknown report'),{status:404});
 if(!(await can(actor.role,rep.perm,'view')))throw Object.assign(new Error('Your role cannot open this report'),{status:403});
 const to=/^\d{4}-\d{2}-\d{2}$/.test(q.to)?q.to:today();
 const from=/^\d{4}-\d{2}-\d{2}$/.test(q.from)?q.from:addDays(to,-(rep.span||30));
 if(from>to)throw Object.assign(new Error('“From” date is after “To” date'),{status:400});
 const f:Filters={from,to,branch:clean(q.branch),employee:clean(q.employee),doctor:clean(q.doctor),service:clean(q.service),package:clean(q.package),q:clean(q.q),days:Number(q.days)||undefined};
 const out=await rep.run(new Ctx(f,actor));
 const cat=CATS.find(c=>c[0]===rep.cat);
 return {key:rep.key,title:rep.title,category:rep.cat,categoryLabel:cat?cat[1]:rep.cat,description:rep.desc||'',filters:f,summary:out.summary||[],chart:out.chart||null,chartData:out.chartData||null,columns:out.columns,rows:out.rows,rowCount:out.rows.length,notes:out.notes||[],generatedAt:new Date().toISOString()};
}
