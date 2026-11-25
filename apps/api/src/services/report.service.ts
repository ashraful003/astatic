import {Actor,Row,loadAll} from './store';
import {clinicToday,clinicNow,clinicDay} from './clock';
import {today} from './record.service';
import {can} from './permissions';
import {agentLoads} from './hooks.service';
const num=(v:any)=>Number(v)||0;const r2=(n:number)=>Math.round(n*100)/100;
const pct=(a:number,b:number)=>b?r2(a/b*100):0;
export type Report={type:string;title:string;definitions:string[];summary:{label:string;value:string|number}[];columns:{key:string;label:string;type?:'money'|'percent'|'number'}[];rows:Record<string,any>[]};

const netPay=(r:Row)=>r.status==='verified'||(r.status==='refunded'&&num(r.payload.amount)<0);
export async function myWork(actor:Actor,agentName?:string){
 const a=agentName&&actor.role!=='call_center_agent'?{...actor,role:'call_center_agent',name:agentName}:actor;
 const now=clinicNow();const day=now.slice(0,10);
 const leads=(await loadAll('leads',a)).filter(r=>!['archived','lost','converted'].includes(r.status));
 const tasks=(await loadAll('tasks',a)).filter(r=>['pending','escalated'].includes(r.status)&&String(r.payload.dueDate||'').slice(0,10)<=day);
 const calls=(await loadAll('calllogs',a)).filter(r=>String(r.payload.calledAt||'').slice(0,10)===day);
 const fresh=leads.filter(l=>['new','assigned'].includes(l.status)&&!(Number(l.payload.callCount)>0)).sort((x,y)=>x.created_at.localeCompare(y.created_at));
 const allCalls=(await loadAll('calllogs',a));
 const lead=(r:Row)=>({id:r.id,code:r.payload.leadCode||'',name:r.payload.name,phone:r.payload.phone,email:r.payload.email||'',source:r.payload.source,campaign:r.payload.campaign||'',interestedService:r.payload.interestedService,status:r.status,priority:r.payload.priority,notes:r.payload.notes||'',nextFollowUp:r.payload.nextFollowUp||'',createdAt:r.created_at,lastContactedAt:r.payload.lastContactedAt,callCount:Number(r.payload.callCount)||0,
  calls:allCalls.filter(c=>c.payload.leadId===r.id||(!c.payload.leadId&&c.payload.lead===r.payload.name)).sort((x,y)=>String(y.payload.calledAt).localeCompare(String(x.payload.calledAt))).slice(0,4).map(c=>({outcome:c.payload.outcome,channel:c.payload.channel||'Phone',tags:c.payload.tags||[],summary:c.payload.summary,calledAt:c.payload.calledAt,minutes:c.payload.durationMin}))});
 const follow=tasks.map(t=>{const l=leads.find(x=>x.payload.name===t.payload.relatedTo);return {id:t.id,title:t.payload.title,type:t.payload.type,dueDate:t.payload.dueDate,overdue:String(t.payload.dueDate||'')<now,lead:l?lead(l):null,relatedTo:t.payload.relatedTo};}).sort((x,y)=>String(x.dueDate).localeCompare(String(y.dueDate)));
 const done=calls.length;const toDo=fresh.length+follow.length;
 const inProgress=leads.filter(l=>!fresh.includes(l)).sort((x,y)=>String(x.payload.lastContactedAt||'').localeCompare(String(y.payload.lastContactedAt||'')));
 const mine=(await loadAll('leads',a)).filter(r=>r.status!=='archived');const month=day.slice(0,7);
 const openTasks=(await loadAll('tasks',a)).filter(r=>['pending','escalated'].includes(r.status));
 const sold=(await loadAll('invoices',a)).filter(i=>!['draft','cancelled'].includes(i.status)&&String(i.payload.salesperson||'').trim().toLowerCase()===String(a.name||'').trim().toLowerCase());
 const soldMonth=sold.filter(i=>String(i.payload.issueDate||i.created_at).slice(0,7)===month);
 const cnt=(...s:string[])=>mine.filter(l=>s.includes(l.status)).length;
 const ORDER=['new','assigned','contacted','interested','follow_up','appointment_booked','visited','consultation_completed','offered','converted'];
 const reached=(s:string)=>mine.filter(l=>ORDER.indexOf(l.status)>=ORDER.indexOf(s)).length;
 const doneTasks=(await loadAll('tasks',a)).filter(r=>r.status==='completed').length;
 const pipeline={assigned:mine.length,newLeads:cnt('new','assigned'),contacted:cnt('contacted'),interested:cnt('interested'),followUpToday:openTasks.filter(t=>String(t.payload.dueDate||'').slice(0,10)===day).length,
  overdue:openTasks.filter(t=>String(t.payload.dueDate||'')<now&&String(t.payload.dueDate||'').slice(0,10)<day).length,followUpsCompleted:doneTasks,
  appointmentBooked:reached('appointment_booked'),consultationCompleted:reached('consultation_completed'),packageOffered:reached('offered'),
  pendingSales:cnt('offered'),converted:cnt('converted'),lost:cnt('lost','not_interested','no_response','cancelled')};
 const sales={month,invoices:soldMonth.length,sold:r2(soldMonth.reduce((s,i)=>s+num(i.payload.total),0)),collected:r2(soldMonth.reduce((s,i)=>s+num(i.payload.paid),0)),due:r2(soldMonth.reduce((s,i)=>s+num(i.payload.balance),0)),
  convertedThisMonth:mine.filter(l=>l.status==='converted'&&String(l.updated_at).slice(0,7)===month).length,allTime:r2(sold.reduce((s,i)=>s+num(i.payload.total),0))};
 const recommendations=(await loadAll('treatmentplans',a)).filter(p=>['planned','in_progress'].includes(p.status)).sort((x,y)=>y.created_at.localeCompare(x.created_at)).slice(0,20)
  .map(p=>({id:p.id,patient:p.payload.patient,patientCode:p.payload.patientCode||'',procedure:p.payload.procedure,sessions:p.payload.sessions||'',frequency:p.payload.frequency||'',doctor:p.payload.doctor||'',diagnosis:p.payload.diagnosis||'',followUpDate:p.payload.followUpDate||'',status:p.status,createdAt:p.created_at}));
 return {agent:a.name||'',toDo,newLeads:fresh.map(lead),inProgress:inProgress.map(lead),followUps:follow,callsToday:done,connectedToday:calls.filter(c=>c.status==='connected').length,openLeads:leads.length,pipeline,sales,recommendations,
  agents:(await agentLoads()).filter(x=>x.name.trim().toLowerCase()!==String(a.name||'').trim().toLowerCase()).map(x=>({name:x.name,open:x.open,available:!x.paused&&!x.full})),
  byStage:['new','assigned','contacted','interested','follow_up','appointment_booked','visited','consultation_completed','offered'].map(s=>({stage:s,count:leads.filter(l=>l.status===s).length})),
  recentCalls:calls.sort((x,y)=>String(y.payload.calledAt).localeCompare(String(x.payload.calledAt))).slice(0,8).map(c=>({lead:c.payload.lead,outcome:c.payload.outcome,channel:c.payload.channel||'Phone',tags:c.payload.tags||[],summary:c.payload.summary,calledAt:c.payload.calledAt}))};
}
async function dashboardRaw(actor:Actor,scope:string){
 const keys=['conversations','leads','appointments','patients','invoices','payments','campaigns','tasks','products','customers','expenses','customerpackages'];
 const d:Record<string,Row[]>={};for(const k of keys)d[k]=await loadAll(k,actor);
 const month=today().slice(0,7);const inv=d.invoices.filter(i=>!['draft','cancelled'].includes(i.status));
 const collected=d.payments.filter(p=>netPay(p)).reduce((s,p)=>s+num(p.payload.amount),0);
 const attended=d.appointments.filter(a=>['completed','follow_up','checked_in','in_progress'].includes(a.status)).length,noShow=d.appointments.filter(a=>a.status==='no_show').length;
 const spent=d.campaigns.reduce((s,c)=>s+num(c.payload.spent),0);const conv=d.leads.filter(l=>l.status==='converted').length;
 const stages=['new','assigned','contacted','interested','follow_up','appointment_booked','visited','consultation_completed','offered','converted','not_interested','no_response','cancelled','lost'].map(s=>({stage:s,count:d.leads.filter(l=>l.status===s).length}));
 const srcMap=new Map<string,number>();d.leads.forEach(l=>srcMap.set(l.payload.source||'Unknown',(srcMap.get(l.payload.source||'Unknown')||0)+1));
 const todayAppts=d.appointments.filter(a=>String(a.payload.dateTime).slice(0,10)===today());
 const low=d.products.filter(p=>p.status!=='archived'&&num(p.payload.quantity)<=num(p.payload.reorderLevel));
 return {scope,kpis:{leads:d.leads.length,appointments:d.appointments.length,patients:d.patients.length,revenue:r2(inv.reduce((s,i)=>s+num(i.payload.total),0)),collected:r2(collected),outstanding:r2(inv.reduce((s,i)=>s+num(i.payload.balance),0)),
  conversionRate:pct(conv,d.leads.length),costPerLead:d.campaigns.reduce((s,c)=>s+num(c.payload.leads),0)?r2(spent/d.campaigns.reduce((s,c)=>s+num(c.payload.leads),0)):0,showRate:pct(attended,attended+noShow),appointmentsToday:todayAppts.length,activeCampaigns:d.campaigns.filter(c=>c.status==='active').length,
  overdueTasks:d.tasks.filter(t=>t.status==='pending'&&String(t.payload.dueDate)<clinicNow()).length,lowStock:low.length,customers:d.customers.length,newLeadsThisMonth:d.leads.filter(l=>clinicDay(l.created_at).slice(0,7)===month).length,
  unanswered:d.conversations.filter(c=>['new','open','pending'].includes(c.status)&&(c.payload.messages||[])[0]?.dir==='in').length,
  expiringPackages:d.customerpackages.filter(c=>c.status==='active'&&num(c.payload.available)>0&&String(c.payload.expiryDate||'')>=today()&&String(c.payload.expiryDate||'')<=clinicToday(Date.now()+30*864e5)).length,
  activePackages:d.customerpackages.filter(c=>c.status==='active').length,expenses:r2(d.expenses.filter(e=>['approved','paid'].includes(e.status)).reduce((s,e)=>s+num(e.payload.amount),0))},
  stages,sources:[...srcMap.entries()].map(([source,count])=>({source,count})).sort((a,b)=>b.count-a.count).slice(0,6),
  today:todayAppts.slice(0,8).map(a=>({id:a.id,customer:a.payload.customer,service:a.payload.service,doctor:a.payload.doctor,time:String(a.payload.dateTime).slice(11,16),status:a.status})),
  lowStock:low.slice(0,6).map(p=>({name:p.payload.name,quantity:num(p.payload.quantity),reorder:num(p.payload.reorderLevel)})),
  campaigns:d.campaigns.filter(c=>c.status==='active').slice(0,5).map(c=>({name:c.payload.name,channel:c.payload.channel,spent:num(c.payload.spent),leads:num(c.payload.leads)}))};
}

export async function dashboard(actor:Actor,scope:string){
 const d:any=await dashboardRaw(actor,scope);
 if(!(await can(actor.role,'expenses','view')))for(const k of ['revenue','collected','expenses'])delete d.kpis[k];
 return d;
}
