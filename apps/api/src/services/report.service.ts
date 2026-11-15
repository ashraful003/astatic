// Report + dashboard computations over resource records. Every report states its definitions/attribution assumptions.
import {Actor,Row,loadAll} from './store';
import {clinicToday,clinicNow,clinicDay} from './clock';
import {today} from './record.service';
import {can} from './permissions';
const num=(v:any)=>Number(v)||0;const r2=(n:number)=>Math.round(n*100)/100;
const pct=(a:number,b:number)=>b?r2(a/b*100):0;
const DATE_FIELDS=['issueDate','date','dateTime','startDate','paidAt','sessionDate','visitDate','orderDate'];
const dateOf=(r:Row)=>{for(const f of DATE_FIELDS)if(r.payload[f])return String(r.payload[f]).slice(0,10);return clinicDay(r.created_at);};
export type Report={type:string;title:string;definitions:string[];summary:{label:string;value:string|number}[];columns:{key:string;label:string;type?:'money'|'percent'|'number'}[];rows:Record<string,any>[]};
const inRange=(r:Row,from:string,to:string,branch:string)=>{const d=dateOf(r);return (!from||d>=from)&&(!to||d<=to)&&(!branch||r.branch_id===branch);};
async function get(keys:string[],actor:Actor,from:string,to:string,branch:string){
 const out:Record<string,Row[]>={};for(const k of keys)out[k]=(await loadAll(k,actor)).filter(r=>inRange(r,from,to,branch));return out;
}
const bucket=(d:string,g:string)=>g==='year'?d.slice(0,4):g==='month'?d.slice(0,7):d;
export async function buildReport(type:string,actor:Actor,q:{from?:string;to?:string;branch?:string;source?:string;service?:string;doctor?:string;status?:string}):Promise<Report>{
 const from=q.from||'',to=q.to||'',branch=q.branch||'';
 if(['daily','monthly','yearly'].includes(type)){
  const g=type==='daily'?'day':type==='monthly'?'month':'year';
  const d=await get(['leads','appointments','invoices','payments','expenses','patients'],actor,from,to,branch);
  const rows=new Map<string,any>();const row=(k:string)=>{if(!rows.has(k))rows.set(k,{period:k,leads:0,appointments:0,patients:0,invoiced:0,collected:0,expenses:0});return rows.get(k)};
  for(const r of d.leads)row(bucket(dateOf(r),g)).leads++;
  for(const r of d.appointments)row(bucket(dateOf(r),g)).appointments++;
  for(const r of d.patients)row(bucket(dateOf(r),g)).patients++;
  for(const r of d.invoices.filter(x=>x.status!=='cancelled'&&x.status!=='draft'))row(bucket(dateOf(r),g)).invoiced+=num(r.payload.total);
  for(const r of d.payments.filter(x=>netPay(x)))row(bucket(dateOf(r),g)).collected+=num(r.payload.amount);
  for(const r of d.expenses.filter(x=>['approved','paid'].includes(x.status)))row(bucket(dateOf(r),g)).expenses+=num(r.payload.amount);
  const list=[...rows.values()].sort((a,b)=>b.period.localeCompare(a.period)).map(x=>({...x,invoiced:r2(x.invoiced),collected:r2(x.collected),expenses:r2(x.expenses),net:r2(x.collected-x.expenses)}));
  const sum=(k:string)=>r2(list.reduce((s,x:any)=>s+x[k],0));
  return {type,title:`${type[0].toUpperCase()+type.slice(1)} report`,definitions:['Invoiced = finalized invoice value; Collected = verified payments; Net = Collected − Expenses (not statutory accounting).','Dates use the record\'s business date (issue/payment/appointment date).'],
   summary:[{label:'Leads',value:sum('leads')},{label:'Appointments',value:sum('appointments')},{label:'Invoiced',value:sum('invoiced')},{label:'Collected',value:sum('collected')},{label:'Expenses',value:sum('expenses')},{label:'Net',value:sum('net')}],
   columns:[{key:'period',label:g==='day'?'Date':g==='month'?'Month':'Year'},{key:'leads',label:'Leads',type:'number'},{key:'appointments',label:'Appointments',type:'number'},{key:'patients',label:'New patients',type:'number'},{key:'invoiced',label:'Invoiced',type:'money'},{key:'collected',label:'Collected',type:'money'},{key:'expenses',label:'Expenses',type:'money'},{key:'net',label:'Net',type:'money'}],rows:list};
 }
 if(type==='marketing'){
  const d=await get(['campaigns','leads','appointments'],actor,'','',branch);const leads=d.leads.filter(r=>inRange(r,from,to,''));
  const rows=d.campaigns.filter(c=>c.status!=='archived').map(c=>{const mine=leads.filter(l=>String(l.payload.campaign||'').toLowerCase()===String(c.payload.name).toLowerCase());
   const conv=mine.filter(l=>l.status==='converted').length;const spent=num(c.payload.spent),rev=num(c.payload.revenue);
   const nLeads=mine.length||num(c.payload.leads);
   return {campaign:c.payload.name,channel:c.payload.channel,source:c.payload.metricsSource||'Manual estimate',budget:num(c.payload.budget),spent,leads:nLeads,converted:conv||num(c.payload.conversions),cpl:nLeads?r2(spent/nLeads):0,cac:(conv||num(c.payload.conversions))?r2(spent/(conv||num(c.payload.conversions))):0,revenue:rev,roi:spent?r2((rev-spent)/spent*100):0};});
  const spent=rows.reduce((s,x)=>s+x.spent,0),rev=rows.reduce((s,x)=>s+x.revenue,0),nl=rows.reduce((s,x)=>s+x.leads,0);
  return {type,title:'Marketing performance',definitions:['CPL = spend ÷ leads. CAC = spend ÷ converted leads. ROI = (attributed revenue − spend) ÷ spend × 100.','Attribution model: leads are attributed to the campaign recorded on the lead (single-touch). Revenue is the campaign\'s recorded attributed revenue.',`Data completeness: ${pct(rows.filter(r=>r.source==='Platform-reported').length,rows.length)}% of campaigns carry platform-reported metrics; the rest are manual estimates. Budget is not verified spend.`],
   summary:[{label:'Campaigns',value:rows.length},{label:'Spend',value:r2(spent)},{label:'Leads',value:nl},{label:'Blended CPL',value:nl?r2(spent/nl):0},{label:'Attributed revenue',value:r2(rev)},{label:'Blended ROI %',value:spent?r2((rev-spent)/spent*100):0}],
   columns:[{key:'campaign',label:'Campaign'},{key:'channel',label:'Channel'},{key:'source',label:'Metrics source'},{key:'budget',label:'Budget',type:'money'},{key:'spent',label:'Spend',type:'money'},{key:'leads',label:'Leads',type:'number'},{key:'converted',label:'Converted',type:'number'},{key:'cpl',label:'CPL',type:'money'},{key:'cac',label:'CAC',type:'money'},{key:'revenue',label:'Revenue',type:'money'},{key:'roi',label:'ROI %',type:'percent'}],rows};
 }
 if(type==='crm'){
  const d=await get(['leads','customers','tasks'],actor,from,to,branch);const by=new Map<string,any>();
  for(const l of d.leads){if(q.source&&l.payload.source!==q.source)continue;const k=String(l.payload.source||'Unknown');const x=by.get(k)||{source:k,leads:0,contacted:0,booked:0,converted:0,lost:0};x.leads++;if(l.status!=='new')x.contacted++;if(['appointment_booked','visited','converted'].includes(l.status))x.booked++;if(l.status==='converted')x.converted++;if(l.status==='lost')x.lost++;by.set(k,x);}
  const rows=[...by.values()].map(x=>({...x,conversion:pct(x.converted,x.leads-x.lost+x.converted>0?x.leads:0)}));
  const overdue=d.tasks.filter(t=>t.status==='pending'&&String(t.payload.dueDate)<today()+'T23:59').length;
  return {type,title:'CRM & lead conversion',definitions:['Conversion rate = converted leads ÷ leads in the period × 100.','Contacted = any stage beyond New.'],
   summary:[{label:'Leads',value:d.leads.length},{label:'Converted',value:d.leads.filter(l=>l.status==='converted').length},{label:'Lost',value:d.leads.filter(l=>l.status==='lost').length},{label:'Customers',value:d.customers.length},{label:'Overdue follow-ups',value:overdue}],
   columns:[{key:'source',label:'Source'},{key:'leads',label:'Leads',type:'number'},{key:'contacted',label:'Contacted',type:'number'},{key:'booked',label:'Booked',type:'number'},{key:'converted',label:'Converted',type:'number'},{key:'lost',label:'Lost',type:'number'},{key:'conversion',label:'Conversion %',type:'percent'}],rows};
 }
 if(type==='clinic'){
  const d=await get(['appointments'],actor,from,to,branch);const by=new Map<string,any>();
  for(const a of d.appointments){if(q.service&&a.payload.service!==q.service)continue;if(q.doctor&&a.payload.doctor!==q.doctor)continue;const k=String(a.payload.doctor||'Unassigned');const x=by.get(k)||{doctor:k,total:0,completed:0,cancelled:0,noShow:0,attended:0,eligible:0};
   x.total++;if(a.status==='completed')x.completed++;if(a.status==='cancelled')x.cancelled++;if(a.status==='no_show')x.noShow++;if(['completed','checked_in','in_progress'].includes(a.status))x.attended++;if(['completed','checked_in','in_progress','no_show'].includes(a.status))x.eligible++;by.set(k,x);}
  const rows=[...by.values()].map(x=>({...x,showRate:pct(x.attended,x.eligible)}));const t=rows.reduce((s,x)=>({a:s.a+x.attended,e:s.e+x.eligible,t:s.t+x.total,c:s.c+x.cancelled,n:s.n+x.noShow}),{a:0,e:0,t:0,c:0,n:0});
  return {type,title:'Clinic operations',definitions:['Show rate = attended (completed, checked-in, in-progress) ÷ attended + no-show × 100. Pending and cancelled bookings are excluded.'],
   summary:[{label:'Appointments',value:t.t},{label:'Show rate %',value:pct(t.a,t.e)},{label:'Cancelled',value:t.c},{label:'No-shows',value:t.n}],
   columns:[{key:'doctor',label:'Doctor'},{key:'total',label:'Appointments',type:'number'},{key:'completed',label:'Completed',type:'number'},{key:'cancelled',label:'Cancelled',type:'number'},{key:'noShow',label:'No-show',type:'number'},{key:'showRate',label:'Show rate %',type:'percent'}],rows};
 }
 if(type==='finance'){
  const d=await get(['invoices','payments','refunds','expenses'],actor,from,to,branch);const inv=d.invoices.filter(i=>!['draft','cancelled'].includes(i.status));
  const methods=new Map<string,number>();for(const p of d.payments.filter(p=>netPay(p)))methods.set(p.payload.method,(methods.get(p.payload.method)||0)+num(p.payload.amount));
  const invoiced=inv.reduce((s,i)=>s+num(i.payload.total),0),collected=[...methods.values()].reduce((s,v)=>s+v,0),pending=inv.reduce((s,i)=>s+num(i.payload.balance),0),refunds=d.refunds.filter(r=>r.status==='processed').reduce((s,r)=>s+num(r.payload.amount),0),exp=d.expenses.filter(e=>['approved','paid'].includes(e.status)).reduce((s,e)=>s+num(e.payload.amount),0);
  const rows=[...methods.entries()].map(([method,amount])=>({method,amount:r2(amount),share:pct(amount,collected)}));
  return {type,title:'Finance',definitions:['Invoice value = finalized invoices (excl. draft/cancelled). Collected cash = verified payments. Pending = outstanding invoice balances. These are distinct measures.'],
   summary:[{label:'Invoice value',value:r2(invoiced)},{label:'Collected',value:r2(collected)},{label:'Pending (receivable)',value:r2(pending)},{label:'Refunds processed',value:r2(refunds)},{label:'Expenses',value:r2(exp)},{label:'Net (collected − expenses)',value:r2(collected-exp)}],
   columns:[{key:'method',label:'Payment method'},{key:'amount',label:'Collected',type:'money'},{key:'share',label:'Share %',type:'percent'}],rows};
 }
 if(type==='inventory'){
  const d=await get(['products','batches'],actor,'','',branch);const soon=clinicToday(Date.now()+60*864e5);
  const rows=d.products.filter(p=>p.status!=='archived').map(p=>({product:p.payload.name,sku:p.payload.sku,quantity:num(p.payload.quantity),reorder:num(p.payload.reorderLevel),value:r2(num(p.payload.quantity)*num(p.payload.unitCost)),state:num(p.payload.quantity)<=num(p.payload.reorderLevel)?'Low stock':'OK'}));
  return {type,title:'Inventory position',definitions:['Valuation = quantity × unit cost.'],summary:[{label:'Products',value:rows.length},{label:'Stock value',value:r2(rows.reduce((s,x)=>s+x.value,0))},{label:'Low stock',value:rows.filter(x=>x.state!=='OK').length},{label:'Batches expiring ≤60d',value:d.batches.filter(b=>b.status==='available'&&String(b.payload.expiryDate)<=soon).length}],
   columns:[{key:'product',label:'Product'},{key:'sku',label:'SKU'},{key:'quantity',label:'Qty',type:'number'},{key:'reorder',label:'Reorder',type:'number'},{key:'value',label:'Value',type:'money'},{key:'state',label:'State'}],rows};
 }
 if(type==='branch-comparison'){
  const d=await get(['leads','appointments','invoices','payments','expenses'],actor,from,to,'');const by=new Map<string,any>();
  const b=(r:Row)=>{const k=r.branch_id||'Unassigned';if(!by.has(k))by.set(k,{branch:k,leads:0,appointments:0,invoiced:0,collected:0,expenses:0});return by.get(k)};
  d.leads.forEach(r=>b(r).leads++);d.appointments.forEach(r=>b(r).appointments++);d.invoices.filter(i=>!['draft','cancelled'].includes(i.status)).forEach(r=>b(r).invoiced+=num(r.payload.total));d.payments.filter(p=>netPay(p)).forEach(r=>b(r).collected+=num(r.payload.amount));d.expenses.forEach(r=>b(r).expenses+=num(r.payload.amount));
  const rows=[...by.values()].map(x=>({...x,invoiced:r2(x.invoiced),collected:r2(x.collected),expenses:r2(x.expenses)}));
  return {type,title:'Branch comparison',definitions:['Records keep their original branch attribution. Visible only to users with consolidated access.'],summary:[{label:'Branches',value:rows.length}],
   columns:[{key:'branch',label:'Branch'},{key:'leads',label:'Leads',type:'number'},{key:'appointments',label:'Appointments',type:'number'},{key:'invoiced',label:'Invoiced',type:'money'},{key:'collected',label:'Collected',type:'money'},{key:'expenses',label:'Expenses',type:'money'}],rows};
 }
 throw new Error('Unknown report');
}

// ── Call-center "My Work": everything assigned that still needs action. The goal is to bring "toDo" to zero each day.
const netPay=(r:Row)=>r.status==='verified'||(r.status==='refunded'&&num(r.payload.amount)<0); // received money net of refunds
export async function myWork(actor:Actor,agentName?:string){
 const a=agentName&&actor.role!=='call_center_agent'?{...actor,role:'call_center_agent',name:agentName}:actor;
 const now=clinicNow();const day=now.slice(0,10);
 const leads=(await loadAll('leads',a)).filter(r=>!['archived','lost','converted'].includes(r.status));
 const tasks=(await loadAll('tasks',a)).filter(r=>['pending','escalated'].includes(r.status)&&String(r.payload.dueDate||'').slice(0,10)<=day);
 const calls=(await loadAll('calllogs',a)).filter(r=>String(r.payload.calledAt||'').slice(0,10)===day);
 const fresh=leads.filter(l=>l.status==='new'&&!(Number(l.payload.callCount)>0)).sort((x,y)=>x.created_at.localeCompare(y.created_at));
 const allCalls=(await loadAll('calllogs',a));
 const lead=(r:Row)=>({id:r.id,name:r.payload.name,phone:r.payload.phone,email:r.payload.email||'',source:r.payload.source,campaign:r.payload.campaign||'',interestedService:r.payload.interestedService,status:r.status,priority:r.payload.priority,notes:r.payload.notes||'',nextFollowUp:r.payload.nextFollowUp||'',createdAt:r.created_at,lastContactedAt:r.payload.lastContactedAt,callCount:Number(r.payload.callCount)||0,
  calls:allCalls.filter(c=>c.payload.leadId===r.id||(!c.payload.leadId&&c.payload.lead===r.payload.name)).sort((x,y)=>String(y.payload.calledAt).localeCompare(String(x.payload.calledAt))).slice(0,4).map(c=>({outcome:c.payload.outcome,channel:c.payload.channel||'Phone',tags:c.payload.tags||[],summary:c.payload.summary,calledAt:c.payload.calledAt,minutes:c.payload.durationMin}))});
 const follow=tasks.map(t=>{const l=leads.find(x=>x.payload.name===t.payload.relatedTo);return {id:t.id,title:t.payload.title,type:t.payload.type,dueDate:t.payload.dueDate,overdue:String(t.payload.dueDate||'')<now,lead:l?lead(l):null,relatedTo:t.payload.relatedTo};}).sort((x,y)=>String(x.dueDate).localeCompare(String(y.dueDate)));
 const done=calls.length;const toDo=fresh.length+follow.length;
 const inProgress=leads.filter(l=>!fresh.includes(l)).sort((x,y)=>String(x.payload.lastContactedAt||'').localeCompare(String(y.payload.lastContactedAt||'')));
 return {agent:a.name||'',toDo,newLeads:fresh.map(lead),inProgress:inProgress.map(lead),followUps:follow,callsToday:done,connectedToday:calls.filter(c=>c.status==='connected').length,openLeads:leads.length,
  byStage:['new','contacted','interested','consultation_requested','appointment_booked','visited'].map(s=>({stage:s,count:leads.filter(l=>l.status===s).length})),
  recentCalls:calls.sort((x,y)=>String(y.payload.calledAt).localeCompare(String(x.payload.calledAt))).slice(0,8).map(c=>({lead:c.payload.lead,outcome:c.payload.outcome,channel:c.payload.channel||'Phone',tags:c.payload.tags||[],summary:c.payload.summary,calledAt:c.payload.calledAt}))};
}
async function dashboardRaw(actor:Actor,scope:string){
 const keys=['conversations','leads','appointments','patients','invoices','payments','campaigns','tasks','products','customers','expenses','customerpackages'];
 const d:Record<string,Row[]>={};for(const k of keys)d[k]=await loadAll(k,actor);
 const month=today().slice(0,7);const inv=d.invoices.filter(i=>!['draft','cancelled'].includes(i.status));
 const collected=d.payments.filter(p=>netPay(p)).reduce((s,p)=>s+num(p.payload.amount),0);
 const attended=d.appointments.filter(a=>['completed','checked_in','in_progress'].includes(a.status)).length,noShow=d.appointments.filter(a=>a.status==='no_show').length;
 const spent=d.campaigns.reduce((s,c)=>s+num(c.payload.spent),0);const conv=d.leads.filter(l=>l.status==='converted').length;
 const stages=['new','contacted','interested','consultation_requested','appointment_booked','visited','converted','lost'].map(s=>({stage:s,count:d.leads.filter(l=>l.status===s).length}));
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

// Takings, collections and expenses are for accounts-level roles only; everyone else gets the day-to-day numbers.
export async function dashboard(actor:Actor,scope:string){
 const d:any=await dashboardRaw(actor,scope);
 if(!(await can(actor.role,'expenses','view')))for(const k of ['revenue','collected','expenses'])delete d.kpis[k];
 return d;
}
