import {Actor,Row} from './store';
import {clinicToday,clinicNow,clinicDay} from './clock';
import {HttpError} from './record.service';
import {SYSTEM,sys,find,findAll,patchRow,notify,leadDistSettings,agentLoads,assignPatch,pickAgent} from './hooks.service';

const lc=(v:any)=>String(v??'').trim().toLowerCase();
const same=(a:any,b:any)=>lc(a)!==''&&lc(a)===lc(b);
const OPEN=(r:Row)=>!['archived','lost','converted','not_interested','no_response','cancelled'].includes(r.status);
const untouched=(r:Row)=>['new','assigned'].includes(r.status)&&!(Number(r.payload.callCount)>0);
const unassigned=(r:Row)=>!String(r.payload.owner||'').trim();

export async function setAutoAssign(on:boolean,actor:Actor){
 const s=await find('settings',r=>r.payload.key==='lead_auto_assign');
 if(s)await patchRow(s,{value:on?'on':'off'},actor,['Updated',`Auto-assign ${on?'on':'off'}`]);
 else await sys('settings',{key:'lead_auto_assign',value:on?'on':'off',group:'organization',description:'Automatically give each new lead to the call-center agent with the fewest open leads'},'active',actor);
}

const agentsOf=()=>findAll('staff',r=>r.status==='active'&&r.payload.role==='call_center_agent');

export async function overview(){
 const [agents,leads,all,calls,cfg,loads,inactive]=await Promise.all([agentsOf(),findAll('leads',OPEN),findAll('leads',r=>r.status!=='archived'),findAll('calllogs'),leadDistSettings(),agentLoads(),
  findAll('staff',r=>r.status!=='active'&&r.payload.role==='call_center_agent')]);
 const day=clinicToday();const month=day.slice(0,7);
 return {
  autoAssign:cfg.auto,mode:cfg.mode,
  unassigned:leads.filter(unassigned).length,
  unassignedList:leads.filter(unassigned).sort((a,b)=>a.created_at.localeCompare(b.created_at)).slice(0,50).map(l=>({id:l.id,code:l.payload.leadCode||'',name:l.payload.name,source:l.payload.source||'',createdAt:l.created_at})),
  sources:[...new Set(leads.filter(l=>unassigned(l)||untouched(l)).map(l=>String(l.payload.source||'Unknown')))].sort().map(src=>({source:src,unassigned:leads.filter(l=>unassigned(l)&&String(l.payload.source||'Unknown')===src).length,uncontacted:leads.filter(l=>untouched(l)&&!unassigned(l)&&String(l.payload.source||'Unknown')===src).length})),
  uncontacted:leads.filter(r=>untouched(r)&&!unassigned(r)).length,
  agents:agents.map(a=>{const n=String(a.payload.name);const mine=leads.filter(l=>same(l.payload.owner,n));const ld=loads.find(x=>same(x.name,n));
   const ever=all.filter(l=>same(l.payload.owner,n));
   return {name:n,open:mine.length,untouched:mine.filter(untouched).length,callsToday:calls.filter(c=>same(c.payload.agent,n)&&String(c.payload.calledAt||'').slice(0,10)===day).length,
    total:ever.length,receivedThisMonth:ever.filter(l=>String(l.payload.assignedAt||l.created_at).slice(0,7)===month).length,converted:ever.filter(l=>l.status==='converted').length,
    limit:ld?.limit||0,paused:!!ld?.paused,full:!!ld?.full};}),
  inactiveAgents:inactive.map(s=>({name:String(s.payload.name),status:s.status}))
 };
}
export async function saveSettings(actor:Actor,body:{mode?:string;agents?:Record<string,{limit?:number;paused?:boolean}>}){
 const put=async(key:string,value:string,description:string)=>{const s=await find('settings',r=>r.payload.key===key);
  if(s)await patchRow(s,{value},actor,['Updated',`${key} = ${value.slice(0,80)}`]);else await sys('settings',{key,value,group:'organization',description},'active',actor);};
 if(body.mode!==undefined){if(!['least_open','equal'].includes(String(body.mode)))throw new HttpError(400,'Mode must be least_open or equal');await put('lead_distribution_mode',String(body.mode),'How new leads are shared: least_open (fewest open leads) or equal (same number for everyone)');}
 if(body.agents!==undefined){const names=(await agentsOf()).map(a=>String(a.payload.name));const clean:Record<string,{limit:number;paused:boolean}>={};
  for(const [k,v] of Object.entries(body.agents||{})){const n=names.find(x=>same(x,k));if(!n)throw new HttpError(400,`${k} is not an active call-center agent`);
   const limit=Math.floor(Number(v?.limit)||0);if(limit<0||limit>1000)throw new HttpError(400,'Lead limit must be between 0 (no limit) and 1000');clean[n]={limit,paused:!!v?.paused};}
  await put('lead_agent_limits',JSON.stringify(clean),'Per call-center agent: maximum open leads (0 = no limit) and paused (gets no new leads)');}
 return overview();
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
 for(const p of clean){for(let k=0;k<p.count;k++){const l=pool[i++];if(same(l.payload.owner,p.agent))continue;const from=String(l.payload.owner||'');
   await patchRow(l,assignPatch(l,p.agent,actor,'distribution'),actor,[from?'Reassigned':'Assigned',`${from?from+' → ':''}${p.agent} (admin distribution)`],l.status==='new'?'assigned':undefined);done[p.agent]=(done[p.agent]||0)+1;}
  if(done[p.agent])await notify(actor,p.agent,'New leads assigned',`${done[p.agent]} new lead${done[p.agent]===1?'':'s'} assigned to you`,'lead');}
 return {assigned:Object.values(done).reduce((s,x)=>s+x,0),remaining:pool.length-need,perAgent:done};
}
export async function reassign(actor:Actor,from:string,to:string,onlyUntouched:boolean){
 const src=String(from||'').trim();if(!src)throw new HttpError(400,'Choose whose leads to move');
 const leads=(await findAll('leads',r=>OPEN(r)&&same(r.payload.owner,src)&&(!onlyUntouched||untouched(r)))).sort((a,b)=>a.created_at.localeCompare(b.created_at));
 if(!leads.length)throw new HttpError(409,`${src} has no ${onlyUntouched?'untouched ':''}open leads to move`);
 const target=String(to||'').trim();
 if(target&&target!=='auto'){if(same(target,src))throw new HttpError(400,'Choose a different agent');if(!(await agentsOf()).some(a=>same(a.payload.name,target)))throw new HttpError(400,`${target} is not an active call-center agent`);}
 const done:Record<string,number>={};
 for(const l of leads){let who=target;
  if(!who||who==='auto'){const cfg=await leadDistSettings();const ok=(await agentLoads()).filter(a=>!a.paused&&!a.full&&!same(a.name,src));if(!ok.length)break;const k=cfg.mode==='equal'?'total':'open';who=ok.sort((a,b)=>a[k]-b[k]||a.name.localeCompare(b.name))[0].name;}
  await patchRow(l,assignPatch(l,who,actor,'reassign'),actor,['Reassigned',`${src} → ${who}`]);done[who]=(done[who]||0)+1;}
 for(const [n,c] of Object.entries(done))await notify(actor,n,'Leads reassigned to you',`${c} lead${c===1?'':'s'} moved to you from ${src}`,'lead');
 const moved=Object.values(done).reduce((s,x)=>s+x,0);
 return {moved,left:leads.length-moved,perAgent:done};
}
void pickAgent;
void SYSTEM;

export async function agentReport(from:string,to:string,only=''){
 const day=clinicToday();const nowIso=clinicNow();
 const f=from||day,t=to||day;const inRange=(iso:any)=>{const d=clinicDay(iso);return !!d&&d>=f&&d<=t;};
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
