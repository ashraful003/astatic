import {Actor} from '../store';
import {can,folderOnly} from '../permissions';
import {pool} from '../../db/pool';
import {loadAll} from '../store';
import './cat-a';import './cat-b';import './cat-c';import './cat-d';
import {REPORTS,CATS,Ctx,Filters,today,addDays} from './engine';

const PLAN:[string,string,string[]][]=[["overview", "Business overview", ["exec-overall", "exec-revenue", "exec-monthly-growth", "exec-yoy", "exec-top-services"]], ["callcenter", "Call center & sales", ["cc-agent-distribution", "cc-agent-performance", "cc-agent-conversion", "sales-salesperson", "lead-to-payment"]], ["leads", "Leads & calls", ["lead-new", "lead-source", "lead-status", "lead-pipeline", "lead-employee", "lead-followup-overdue", "lead-conversion-rate", "lead-lost", "lead-to-appointment"]], ["customers", "Customers", ["cus-new", "cus-vip", "cus-inactive", "cus-clv", "cus-revenue", "cus-retention", "cus-birthday", "cus-referral", "aut-membership", "aut-loyalty"]], ["appointments", "Appointments", ["apt-daily", "apt-monthly", "apt-doctor", "apt-service", "apt-source", "apt-cancelled", "apt-noshow", "apt-completed", "apt-utilization", "apt-to-treatment"]], ["patients", "Patients & treatments", ["pat-total", "pat-new-returning", "pat-sessions", "pat-completion", "pat-prescriptions", "pat-followup", "pat-doctor-treatment"]], ["reception", "Reception", ["rec-performance"]], ["doctors", "Doctors", ["doc-performance", "doc-patients", "doc-revenue", "doc-appointments", "fin-doctor-commission"]], ["catalog", "Services & packages", ["svc-revenue", "svc-popular", "svc-least", "svc-profitability", "svc-discount", "pkg-total-sales", "pkg-wise-sales", "pkg-active", "pkg-expired", "pkg-session-usage", "pkg-remaining", "pkg-expiry-upcoming"]], ["stock", "Inventory & purchases", ["inv-stock", "inv-low", "inv-near-expiry", "inv-expired", "inv-valuation", "inv-movement", "inv-product-sales", "pur-summary", "pur-supplier", "pur-pending", "pur-received", "pur-outstanding-due"]], ["money", "Sales & payments", ["sal-daily", "sal-monthly", "sal-unpaid", "sal-partial", "sal-discount", "sal-refund", "fin-payment-method", "fin-collection", "fin-due", "fin-tax", "fin-income-monthly"]]];
CATS.length=0;PLAN.forEach(([k,l])=>CATS.push([k,l]));
{const order=new Map<string,[string,number]>();PLAN.forEach(([c,,ks])=>ks.forEach((k,i)=>order.set(k,[c,i])));
 const keep=REPORTS.filter(r=>order.has(r.key));keep.forEach(r=>{r.cat=order.get(r.key)![0];});
 keep.sort((a,b)=>order.get(a.key)![1]-order.get(b.key)![1]);REPORTS.length=0;REPORTS.push(...keep);}

export {REPORTS,CATS};
const MANAGEMENT=new Set(["cc-agent-distribution","cc-agent-performance","cc-agent-conversion","sales-salesperson","lead-to-payment","rec-performance","lead-employee"]);
// a nurse (calendar, and a client's consent forms, images and packages) gets the appointment and package reports, none with money
const FOLDER_REPORTS=new Set(["apt-daily","apt-monthly","apt-doctor","apt-service","apt-cancelled","apt-noshow","apt-completed","apt-utilization","apt-source","doc-appointments","pkg-active","pkg-expired","pkg-session-usage","pkg-remaining","pkg-expiry-upcoming"]);
const allowed=async(role:string,r:{key:string;perm:string})=>!(MANAGEMENT.has(r.key)&&["call_center_agent","doctor"].includes(role))&&(FOLDER_REPORTS.has(r.key)||!(await folderOnly(role)))&&await can(role,r.perm,"view");
export async function catalog(role:string){
 const out=[];
 for(const [key,label] of CATS){
  const list=[];for(const r of REPORTS.filter(x=>x.cat===key))if(await allowed(role,r))list.push({key:r.key,title:r.title,desc:r.desc||'',span:r.span||30});
  out.push({key,label,reports:list});
 }
 return out;
}
export async function reportOptions(actor:Actor){
 const names=async(key:string,where?:(p:any)=>boolean)=>[...new Set((await loadAll(key,actor)).filter(r=>r.status!=='archived'&&(!where||where(r.payload))).map(r=>String(r.payload.name||'')).filter(Boolean))].sort();
 let branches:{id:string;name:string}[]=[];
 if(process.env.NODE_ENV!=='test'){try{const [rows]:any=await pool.query('SELECT id,name FROM branches ORDER BY name');branches=rows;}catch{}}
 const staff=await names('staff');
 return {branches,employees:staff,doctors:await names('staff',p=>p.role==='doctor'),services:await names('services'),packages:await names('packages')};
}
const clean=(v:any)=>typeof v==='string'&&v.trim()?v.trim():undefined;
export async function runReport(key:string,q:Record<string,any>,actor:Actor){
 const rep=REPORTS.find(r=>r.key===key);if(!rep)throw Object.assign(new Error('Unknown report'),{status:404});
 if(!(await allowed(actor.role,rep)))throw Object.assign(new Error('Your role cannot open this report'),{status:403});
 const to=/^\d{4}-\d{2}-\d{2}$/.test(q.to)?q.to:today();
 const from=/^\d{4}-\d{2}-\d{2}$/.test(q.from)?q.from:addDays(to,-(rep.span||30));
 if(from>to)throw Object.assign(new Error('“From” date is after “To” date'),{status:400});
 const f:Filters={from,to,branch:clean(q.branch),employee:clean(q.employee),doctor:clean(q.doctor),service:clean(q.service),package:clean(q.package),q:clean(q.q),days:Number(q.days)||undefined};
 const out=await rep.run(new Ctx(f,actor));
 const cat=CATS.find(c=>c[0]===rep.cat);
 return {key:rep.key,title:rep.title,category:rep.cat,categoryLabel:cat?cat[1]:rep.cat,description:rep.desc||'',filters:f,summary:out.summary||[],chart:out.chart||null,chartData:out.chartData||null,columns:out.columns,rows:out.rows,rowCount:out.rows.length,notes:out.notes||[],generatedAt:new Date().toISOString()};
}
