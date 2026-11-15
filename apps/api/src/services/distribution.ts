// Lead distribution for the call center: admin decides how many of the waiting leads each agent gets.
import {Actor,Row} from './store';
import {HttpError} from './record.service';
import {SYSTEM,sys,find,findAll,patchRow,notify} from './hooks.service';

const lc=(v:any)=>String(v??'').trim().toLowerCase();
const same=(a:any,b:any)=>lc(a)!==''&&lc(a)===lc(b);
const OPEN=(r:Row)=>!['archived','lost','converted'].includes(r.status);
const untouched=(r:Row)=>r.status==='new'&&!(Number(r.payload.callCount)>0);
const unassigned=(r:Row)=>!String(r.payload.owner||'').trim();

export async function autoAssignOn(){const s=await find('settings',r=>r.payload.key==='lead_auto_assign');return String(s?.payload.value||'on').toLowerCase()!=='off';}
export async function setAutoAssign(on:boolean,actor:Actor){
 const s=await find('settings',r=>r.payload.key==='lead_auto_assign');
 if(s)await patchRow(s,{value:on?'on':'off'},actor,['Updated',`Auto-assign ${on?'on':'off'}`]);
 else await sys('settings',{key:'lead_auto_assign',value:on?'on':'off',group:'organization',description:'Automatically give each new lead to the call-center agent with the fewest open leads'},'active',actor);
}

const agentsOf=()=>findAll('staff',r=>r.status==='active'&&r.payload.role==='call_center_agent');

export async function overview(actor:Actor){
 const [agents,leads,calls]=await Promise.all([agentsOf(),findAll('leads',OPEN),findAll('calllogs')]);
 const day=new Date().toISOString().slice(0,10);
 return {
  autoAssign:await autoAssignOn(),
  unassigned:leads.filter(unassigned).length,
  sources:[...new Set(leads.filter(l=>unassigned(l)||untouched(l)).map(l=>String(l.payload.source||'Unknown')))].sort().map(src=>({source:src,unassigned:leads.filter(l=>unassigned(l)&&String(l.payload.source||'Unknown')===src).length,uncontacted:leads.filter(l=>untouched(l)&&!unassigned(l)&&String(l.payload.source||'Unknown')===src).length})),
  uncontacted:leads.filter(r=>untouched(r)&&!unassigned(r)).length,
  agents:agents.map(a=>{const n=String(a.payload.name);const mine=leads.filter(l=>same(l.payload.owner,n));
   return {name:n,open:mine.length,untouched:mine.filter(untouched).length,callsToday:calls.filter(c=>same(c.payload.agent,n)&&String(c.payload.calledAt||'').slice(0,10)===day).length};})
 };
}

export async function distribute(actor:Actor,plan:{agent:string;count:number}[],includeUncontacted:boolean,source=''){
 const agents=(await agentsOf()).map(a=>String(a.payload.name));
 const clean=plan.map(p=>({agent:String(p.agent),count:Math.max(0,Math.floor(Number(p.count)||0))})).filter(p=>p.count>0);
 if(!clean.length)throw new HttpError(400,'Choose how many leads each agent should get');
 for(const p of clean)if(!agents.some(a=>same(a,p.agent)))throw new HttpError(400,`${p.agent} is not an active call-center agent`);
 const leads=await findAll('leads',OPEN);
 const pool=leads.filter(r=>(!source||String(r.payload.source||'Unknown')===source)&&(unassigned(r)||(includeUncontacted&&untouched(r)))).sort((a,b)=>a.created_at.localeCompare(b.created_at));
 const need=clean.reduce((s,p)=>s+p.count,0);
 if(need>pool.length)throw new HttpError(409,`Only ${pool.length} lead(s) are available, but ${need} were requested`);
 let i=0;const done:Record<string,number>={};
 for(const p of clean){for(let k=0;k<p.count;k++){const l=pool[i++];await patchRow(l,{owner:p.agent},actor,['Assigned',`Assigned to ${p.agent}`]);done[p.agent]=(done[p.agent]||0)+1;}
  await notify(actor,p.agent,'New leads assigned',`${p.count} new lead${p.count===1?'':'s'} assigned to you`,'assignment');}
 return {assigned:need,remaining:pool.length-need,perAgent:done};
}
void SYSTEM;

// ── Agent report: what each call-center agent did in a date range (plus what is still pending right now)
export async function agentReport(actor:Actor,from:string,to:string,only=''){
 const day=new Date().toISOString().slice(0,10);const nowIso=new Date().toISOString().slice(0,16);
 const f=from||day,t=to||day;const inRange=(iso:any)=>{const d=String(iso||'').slice(0,10);return !!d&&d>=f&&d<=t;};
 const [agents,leads,calls,tasks]=await Promise.all([agentsOf(),findAll('leads',r=>r.status!=='archived'),findAll('calllogs'),findAll('tasks',r=>['pending','escalated'].includes(r.status))]);
 const acted=(r:Row,action:string)=>(Array.isArray(r.payload.activity)?r.payload.activity:[]).some((a:any)=>a.action===action&&inRange(a.at));
 const count=(xs:string[])=>xs.reduce((m:Record<string,number>,x)=>{m[x]=(m[x]||0)+1;return m;},{});
 const rows=agents.map(a=>String(a.payload.name)).filter(n=>!only||same(n,only)).map(n=>{
  const mine=leads.filter(l=>same(l.payload.owner,n));
  const myCalls=calls.filter(c=>same(c.payload.agent,n)&&inRange(c.payload.calledAt));
  const connected=myCalls.filter(c=>c.status==='connected');
  const minutes=connected.reduce((s,c)=>s+(Number(c.payload.durationMin)||0),0);
  return {agent:n,
   received:mine.filter(l=>inRange(l.created_at)||acted(l,'Assigned')).length,
   calls:myCalls.length,phone:myCalls.filter(c=>c.payload.channel!=='WhatsApp').length,whatsapp:myCalls.filter(c=>c.payload.channel==='WhatsApp').length,connected:connected.length,
   outcomes:count(myCalls.map(c=>String(c.payload.outcome||'Other'))),tags:count(myCalls.flatMap(c=>Array.isArray(c.payload.tags)?c.payload.tags.map(String):[])),
   connectRate:myCalls.length?Math.round(connected.length/myCalls.length*100):0,
   avgMinutes:connected.length?Math.round(minutes/connected.length*10)/10:0,
   interested:myCalls.filter(c=>/Interested|Appointment/.test(String(c.payload.outcome))).length,
   appointments:myCalls.filter(c=>c.payload.outcome==='Appointment booked').length,
   converted:mine.filter(l=>l.status==='converted'&&acted(l,'Converted')).length,
   open:mine.filter(OPEN).length,
   notCalled:mine.filter(l=>OPEN(l)&&untouched(l)).length,
   followUpsDue:tasks.filter(x=>same(x.payload.assignee,n)&&String(x.payload.dueDate||'')<=nowIso.slice(0,10)+'T23:59').length};
 });
 const sum=(k:string)=>rows.reduce((s,r:any)=>s+(Number(r[k])||0),0);
 const merge=(k:'outcomes'|'tags')=>rows.reduce((m:Record<string,number>,r:any)=>{for(const [x,n] of Object.entries(r[k] as Record<string,number>))m[x]=(m[x]||0)+n;return m;},{});
 const totals={phone:sum('phone'),whatsapp:sum('whatsapp'),outcomes:merge('outcomes'),tags:merge('tags'),received:sum('received'),calls:sum('calls'),connected:sum('connected'),appointments:sum('appointments'),converted:sum('converted'),open:sum('open'),notCalled:sum('notCalled'),followUpsDue:sum('followUpsDue'),interested:sum('interested')};
 return {from:f,to:t,rows,totals};
}
