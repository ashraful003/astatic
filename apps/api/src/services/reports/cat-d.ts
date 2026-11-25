import {Row} from '../store';
import {add,G,M,cnt,col,T,n,r2,pc,lc,same,group,Ctx,Out,today} from './engine';
import {PAID,nm} from './helpers';

const ORDER=['new','assigned','contacted','interested','follow_up','appointment_booked','visited','consultation_completed','offered','converted'];
const reached=(s:string)=>(r:Row)=>ORDER.indexOf(r.status)>=ORDER.indexOf(s);
const leadDate=(r:Row)=>T(r.payload.assignedAt||r.created_at).slice(0,10);
const hist=(r:Row)=>Array.isArray(r.payload.assignmentHistory)?r.payload.assignmentHistory:[];
const createdBy=(r:Row)=>T((Array.isArray(r.payload.activity)?r.payload.activity:[]).find((a:any)=>a.action==='Created')?.by)||'—';
const acts=(r:Row,action:string)=>(Array.isArray(r.payload.activity)?r.payload.activity:[]).filter((a:any)=>a.action===action);
const people=(c:Ctx)=>{const by=new Map<string,string>();for(const u of c.all('users'))if(u.payload.email)by.set(lc(u.payload.email),T(u.payload.name));return (e:string)=>by.get(lc(e))||e;};

add(
 G('cc-agent-distribution','callcenter','Agent-wise Lead Distribution','leads','leads',{label:'Agent',by:r=>T(r.payload.owner)||'Unassigned',date:leadDate,
  desc:'Leads given to each call-center agent in the period (by assignment date), and how they were assigned.',
  metrics:[cnt('Leads received'),M('auto','Automatic',rs=>rs.filter(r=>['auto','distribution'].includes(T(hist(r).slice(-1)[0]?.how))).length),M('manual','By admin',rs=>rs.filter(r=>['manual','reassign'].includes(T(hist(r).slice(-1)[0]?.how))).length),
   M('handover','Handed over',rs=>rs.filter(r=>T(hist(r).slice(-1)[0]?.how)==='handover').length),M('untouched','Not called yet',rs=>rs.filter(r=>['new','assigned'].includes(r.status)&&!(n(r.payload.callCount)>0)).length),
   M('share','Share %',(rs,c)=>pc(rs.length,c.rows('leads',{date:leadDate}).length),'pct','none')],chartY:['count']}),
 G('cc-agent-performance','callcenter','Call Center Agent Performance','leads','calllogs',{label:'Agent',by:r=>nm(r.payload.agent),uses:['tasks'],
  desc:'Calls made by each agent in the period: how many connected, how long, and how many ended in an appointment.',
  metrics:[cnt('Calls'),M('connected','Connected',rs=>rs.filter(r=>r.status==='connected').length),M('rate','Connect %',rs=>pc(rs.filter(r=>r.status==='connected').length,rs.length),'pct','avg'),
   M('minutes','Talk minutes',rs=>rs.reduce((s,r)=>s+n(r.payload.durationMin),0)),M('booked','Appointments booked',rs=>rs.filter(r=>r.payload.outcome==='Appointment booked').length),
   M('interested','Interested',rs=>rs.filter(r=>/Interested/.test(T(r.payload.outcome))&&!/Not interested/.test(T(r.payload.outcome))).length),
   M('followups','Follow-ups done',(rs,c)=>c.live('tasks',t=>t.status==='completed'&&same(t.payload.assignee,rs[0]?.payload.agent)&&c.inRange(T(t.payload.completedAt||t.updated_at).slice(0,10))).length)],chartY:['count','connected']}),
 G('cc-agent-conversion','callcenter','Agent-wise Conversion','leads','leads',{label:'Agent',by:r=>T(r.payload.owner)||'Unassigned',date:leadDate,uses:['invoices'],
  desc:'For leads received in the period: how far each agent took them, from appointment to paid sale.',
  metrics:[cnt('Leads'),M('booked','Appointment',rs=>rs.filter(reached('appointment_booked')).length),M('consulted','Consultation',rs=>rs.filter(reached('consultation_completed')).length),
   M('offered','Offered',rs=>rs.filter(reached('offered')).length),M('converted','Paid sale',rs=>rs.filter(r=>r.status==='converted').length),
   M('rate','Conversion %',rs=>pc(rs.filter(r=>r.status==='converted').length,rs.length),'pct','avg'),
   M('lost','Lost / closed',rs=>rs.filter(r=>['lost','not_interested','no_response','cancelled'].includes(r.status)).length)],chartY:['count','converted']}),
 G('sales-salesperson','callcenter','Salesperson-wise Revenue','invoices','invoices',{label:'Salesperson',by:r=>nm(r.payload.salesperson||'Not assigned'),where:r=>!['draft','cancelled'].includes(r.status),
  desc:'Invoices issued in the period, credited to the salesperson of the customer\'s lead.',
  metrics:[cnt('Invoices'),M('total','Sold',rs=>r2(rs.reduce((s,r)=>s+n(r.payload.total),0)),'money'),M('paid','Collected',rs=>r2(rs.reduce((s,r)=>s+n(r.payload.paid),0)),'money'),
   M('balance','Due',rs=>r2(rs.reduce((s,r)=>s+n(r.payload.balance),0)),'money'),M('avg','Average sale',rs=>rs.length?r2(rs.reduce((s,r)=>s+n(r.payload.total),0)/rs.length):0,'money','avg')],sort:'total',chartY:['total']}),
 G('lead-to-payment','callcenter','Lead-to-Payment Conversion','leads','leads',{label:'Source',by:r=>nm(r.payload.source),uses:['payments','customers'],
  desc:'Leads created in the period by source, and how many became a paying customer (a sale is counted only when an invoice is paid).',
  metrics:[cnt('Leads'),M('booked','Booked',rs=>rs.filter(reached('appointment_booked')).length),M('paid','Paid',rs=>rs.filter(r=>r.status==='converted').length),
   M('rate','Lead → payment %',rs=>pc(rs.filter(r=>r.status==='converted').length,rs.length),'pct','avg'),
   M('revenue','Money received',(rs,c)=>{const names=new Set<string>();for(const r of rs.filter(x=>x.status==='converted')){names.add(lc(r.payload.name));const cu=c.all('customers').find(x=>x.id===r.payload.customerId);if(cu)names.add(lc(cu.payload.name));}
    return r2(c.live('payments',PAID).filter(p=>names.has(lc(p.payload.customer))).reduce((s,p)=>s+n(p.payload.amount),0));},'money')],chartY:['count','paid']}),
 {key:'rec-performance',cat:'reception',title:'Receptionist Performance',perm:'patients',desc:'Front-desk work per staff member in the period: patients registered, appointments booked, check-ins and payments collected.',
  run:async c=>{await c.need('patients','appointments','payments','users');const who=people(c);const m=new Map<string,any>();const row=(e:string)=>{const k=who(e);if(!m.has(k))m.set(k,{key:k,registered:0,booked:0,checkins:0,payments:0,collected:0});return m.get(k);};
   for(const p of c.rows('patients',{date:r=>T(r.payload.registeredAt||r.created_at).slice(0,10)}))row(createdBy(p)).registered++;
   for(const a of c.live('appointments')){if(c.inRange(T(a.created_at).slice(0,10)))row(createdBy(a)).booked++;for(const x of acts(a,'Checked in'))if(c.inRange(T(x.at).slice(0,10)))row(T(x.by)).checkins++;}
   for(const p of c.rows('payments',{where:PAID})){const r=row(T(p.payload.verifiedBy||createdBy(p)));r.payments++;r.collected=r2(r.collected+n(p.payload.amount));}
   const rows=[...m.values()].filter(r=>r.key!=='—'&&r.key!=='system').sort((a,b)=>b.registered-a.registered||b.booked-a.booked);
   return {summary:[{label:'Patients registered',value:rows.reduce((s,r)=>s+r.registered,0),type:'num'},{label:'Appointments booked',value:rows.reduce((s,r)=>s+r.booked,0),type:'num'},{label:'Check-ins',value:rows.reduce((s,r)=>s+r.checkins,0),type:'num'},{label:'Collected',value:r2(rows.reduce((s,r)=>s+r.collected,0)),type:'money'}],
    columns:[col('key','Staff member'),col('registered','Patients registered','num'),col('booked','Appointments booked','num'),col('checkins','Check-ins','num'),col('payments','Payments taken','num'),col('collected','Collected','money')],rows,chart:{type:'bar',x:'key',y:['registered','booked']}} as Out;}},
 {key:'doc-patients',cat:'doctors',title:'Doctor-wise Patient Report',perm:'patients',desc:'Patients assigned to each doctor, new ones in the period, consultations done and treatment plans written.',
  run:async c=>{await c.need('patients','encounters','treatmentplans','staff');
   const docs=c.all('staff').filter(s=>s.payload.role==='doctor').map(s=>T(s.payload.name));const names=[...new Set([...docs,...c.live('patients').map(p=>T(p.payload.assignedDoctor)).filter(Boolean)])];
   const rows=names.map(d=>{const pts=c.live('patients',p=>p.status!=='archived'&&same(p.payload.assignedDoctor,d));const enc=c.rows('encounters',{where:e=>same(e.payload.doctor,d)});const plans=c.rows('treatmentplans',{date:r=>T(r.created_at).slice(0,10),where:p=>same(p.payload.doctor,d)});
    return {key:d,patients:pts.length,newPatients:pts.filter(p=>c.inRange(T(p.payload.registeredAt||p.created_at).slice(0,10))).length,consultations:enc.length,finalized:enc.filter(e=>['finalized','amended'].includes(e.status)).length,plans:plans.length,
     activePlans:c.live('treatmentplans',p=>same(p.payload.doctor,d)&&['planned','in_progress'].includes(p.status)).length};}).filter(r=>r.patients||r.consultations||r.plans).sort((a,b)=>b.patients-a.patients);
   return {summary:[{label:'Doctors',value:rows.length,type:'num'},{label:'Assigned patients',value:rows.reduce((s,r)=>s+r.patients,0),type:'num'},{label:'Consultations',value:rows.reduce((s,r)=>s+r.consultations,0),type:'num'},{label:'Treatment plans',value:rows.reduce((s,r)=>s+r.plans,0),type:'num'}],
    columns:[col('key','Doctor'),col('patients','Assigned patients','num'),col('newPatients','New in period','num'),col('consultations','Consultations','num'),col('finalized','Signed','num'),col('plans','Plans written','num'),col('activePlans','Active plans','num')],rows,chart:{type:'bar',x:'key',y:['patients','consultations']}} as Out;}},
 {key:'apt-to-treatment',cat:'appointments',title:'Appointment-to-Treatment Conversion',perm:'appointments',desc:'Completed appointments in the period by doctor: how many led to a signed consultation, a treatment plan, and a paid invoice.',
  run:async c=>{await c.need('appointments','encounters','treatmentplans','invoices');
   const done=c.rows('appointments',{where:a=>['completed','follow_up','in_progress','checked_in'].includes(a.status)});
   const rows=[...group(done,a=>T(a.payload.doctor)||'—').entries()].map(([d,as])=>{const pts=new Set(as.map(a=>lc(a.payload.patient||a.payload.customer)));
    const consulted=as.filter(a=>c.all('encounters').some(e=>e.payload.appointment===a.id&&['finalized','amended'].includes(e.status))).length;
    const planned=[...pts].filter(p=>c.all('treatmentplans').some(t=>lc(t.payload.patient)===p&&same(t.payload.doctor,d))).length;
    const paid=[...pts].filter(p=>c.all('invoices').some(i=>lc(i.payload.customer)===p&&n(i.payload.paid)>0)).length;
    return {key:d,visits:as.length,patients:pts.size,consulted,planned,paid,planRate:pc(planned,pts.size),paidRate:pc(paid,pts.size)};}).sort((a,b)=>b.visits-a.visits);
   return {summary:[{label:'Visits',value:rows.reduce((s,r)=>s+r.visits,0),type:'num'},{label:'Patients',value:rows.reduce((s,r)=>s+r.patients,0),type:'num'},{label:'Got a treatment plan',value:rows.reduce((s,r)=>s+r.planned,0),type:'num'},{label:'Paid',value:rows.reduce((s,r)=>s+r.paid,0),type:'num'}],
    columns:[col('key','Doctor'),col('visits','Visits','num'),col('patients','Patients','num'),col('consulted','Signed consultations','num'),col('planned','With treatment plan','num'),col('planRate','Plan %','pct'),col('paid','Paid','num'),col('paidRate','Paid %','pct')],rows,chart:{type:'bar',x:'key',y:['visits','planned','paid']}} as Out;}}
);
void today;
