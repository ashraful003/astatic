// Analytics → Scheduled reports: a person picks a report, how often and who receives it; a background check
// emails the report as CSV when it is due. Runs as the person who made the schedule, so their permissions apply.
import nodemailer from 'nodemailer';
import {Actor,Row} from './store';
import {HttpError,nowIso} from './record.service';
import {SYSTEM,sys,findAll,find,patchRow} from './hooks.service';
import {smtpConfig} from './reorder.service';
import {runReport,catalog} from './reports';
import {pool} from '../db/pool';

const FREQ=['Daily','Weekly','Monthly'];
const pad=(n:number)=>String(n).padStart(2,'0');
// next run after `from`: at hh:mm, every day / same weekday / same day of month as the start
export function nextRun(freq:string,time:string,from:Date,anchor:Date){
 const [h,m]=(/^\d{2}:\d{2}$/.test(time)?time:'08:00').split(':').map(Number);
 const d=new Date(from);d.setSeconds(0,0);d.setHours(h,m);
 if(freq==='Daily'){if(d<=from)d.setDate(d.getDate()+1);}
 else if(freq==='Weekly'){while(d.getDay()!==anchor.getDay()||d<=from)d.setDate(d.getDate()+1);}
 else{d.setDate(1);const day=Math.min(anchor.getDate(),28);d.setDate(day);if(d<=from){d.setMonth(d.getMonth()+1);d.setDate(day);}}
 return d.toISOString();
}
const emails=(v:any)=>(Array.isArray(v)?v:String(v||'').split(/[,;\s]+/)).map((x:string)=>String(x).trim().toLowerCase()).filter(Boolean);
const okMail=(e:string)=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const isAdmin=(a:Actor)=>['super_admin','clinic_admin','branch_manager'].includes(a.role);
const shape=(r:Row)=>({id:r.id,status:r.status,...r.payload,activity:undefined});

export async function list(actor:Actor){
 const rows=await findAll('scheduledreports',r=>r.status!=='archived'&&(isAdmin(actor)||r.payload.owner===actor.id));
 return rows.sort((a,b)=>String(a.payload.nextRun||'').localeCompare(String(b.payload.nextRun||''))).map(shape);
}
async function check(input:any,actor:Actor){
 const rep=(await catalog(actor.role)).flatMap((c:any)=>c.reports).find((x:any)=>x.key===input.report);
 if(!rep)throw new HttpError(400,'Choose a report you are allowed to open.');
 const freq=FREQ.includes(input.frequency)?input.frequency:'';if(!freq)throw new HttpError(400,'Choose how often: Daily, Weekly or Monthly.');
 const to=emails(input.recipients);if(!to.length)throw new HttpError(400,'Add at least one email address.');
 const bad=to.find(e=>!okMail(e));if(bad)throw new HttpError(400,`"${bad}" is not an email address.`);if(to.length>20)throw new HttpError(400,'Up to 20 recipients.');
 const time=/^\d{2}:\d{2}$/.test(String(input.sendTime||''))?String(input.sendTime):'08:00';
 return {rep,freq,to,time};
}
export async function create(input:any,actor:Actor){
 const {rep,freq,to,time}=await check(input,actor);const now=new Date();
 const row=await sys('scheduledreports',{report:rep.key,title:rep.title,frequency:freq,sendTime:time,recipients:to,owner:actor.id,ownerName:actor.name||actor.email||'',ownerRole:actor.role,ownerBranch:actor.branchId,anchor:now.toISOString(),nextRun:nextRun(freq,time,now,now),lastSentAt:'',lastResult:''},'active',actor);
 return shape(row);
}
async function mine(id:string,actor:Actor){const r=await find('scheduledreports',x=>x.id===id&&x.status!=='archived');if(!r||(!isAdmin(actor)&&r.payload.owner!==actor.id))throw new HttpError(404,'Scheduled report not found');return r;}
export async function update(id:string,input:any,actor:Actor){
 const r=await mine(id,actor);
 if(input.status==='paused'||input.status==='active'){const st=input.status;const patch:any=st==='active'?{nextRun:nextRun(r.payload.frequency,r.payload.sendTime,new Date(),new Date(r.payload.anchor||r.created_at))}:{};
  return shape(await patchRow(r,patch,actor,[st==='active'?'Resumed':'Paused',''],st));}
 const {freq,to,time}=await check({...r.payload,...input,report:r.payload.report},actor);
 return shape(await patchRow(r,{frequency:freq,recipients:to,sendTime:time,nextRun:nextRun(freq,time,new Date(),new Date(r.payload.anchor||r.created_at))},actor,['Schedule changed','']));
}
export async function remove(id:string,actor:Actor){const r=await mine(id,actor);await patchRow(r,{},actor,['Deleted',''],'archived');return {ok:true};}

const csv=(cols:{key:string;label:string}[],rows:Record<string,any>[])=>{const q=(v:any)=>{const s=v==null?'':String(v);return /[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;};return [cols.map(c=>q(c.label)).join(','),...rows.map(r=>cols.map(c=>q(r[c.key])).join(','))].join('\n');};
async function ownerActor(r:Row):Promise<Actor|null>{
 const [u]:any=await pool.query('SELECT id,name,email,role,branch_id,status FROM users WHERE id=?',[r.payload.owner]);
 const x=u[0];if(!x||x.status!=='active')return null;return {id:x.id,role:x.role,branchId:x.branch_id,email:x.email,name:x.name};
}
export async function send(r:Row,trigger:'auto'|'manual'){
 const actor=await ownerActor(r);let result='';let ok=false;
 if(!actor)result='The person who made this schedule can no longer sign in.';
 else try{
  const out=await runReport(r.payload.report,{},actor);
  const cfg=await smtpConfig();
  if(!cfg)result='Email is not set up yet (no SMTP settings), so the report was not sent.';
  else{const tr=nodemailer.createTransport({host:cfg.host,port:cfg.port,secure:cfg.port===465,auth:cfg.user?{user:cfg.user,pass:cfg.pass}:undefined});
   const day=new Date();const stamp=`${day.getFullYear()}-${pad(day.getMonth()+1)}-${pad(day.getDate())}`;
   await tr.sendMail({from:cfg.from,to:emails(r.payload.recipients).join(', '),subject:`${out.title} — ${stamp}`,text:`${out.title}\n${out.filters.from} to ${out.filters.to}\n${out.rowCount} rows attached as CSV.\n\nSent by the ${r.payload.frequency.toLowerCase()} schedule set up by ${r.payload.ownerName||'a colleague'}.`,
    attachments:[{filename:`${out.key}-${stamp}.csv`,content:csv(out.columns,out.rows)}]});
   ok=true;result=`Sent ${out.rowCount} rows to ${emails(r.payload.recipients).length} recipient(s).`;}
 }catch(e:any){result=String(e?.message||e).slice(0,300);}
 const now=new Date();
 const patch:any={lastSentAt:nowIso(),lastResult:result,lastOk:ok};
 if(trigger==='auto'||new Date(r.payload.nextRun||0)<=now)patch.nextRun=nextRun(r.payload.frequency,r.payload.sendTime,now,new Date(r.payload.anchor||r.created_at));
 await patchRow(r,patch,SYSTEM,[trigger==='auto'?'Scheduled send':'Sent now',result]);
 return {ok,result};
}
export async function sendNow(id:string,actor:Actor){return send(await mine(id,actor),'manual');}
export async function runDue(){
 const now=new Date().toISOString();const due=await findAll('scheduledreports',r=>r.status==='active'&&!!r.payload.nextRun&&String(r.payload.nextRun)<=now);
 const out=[];for(const r of due)out.push({id:r.id,...(await send(r,'auto'))});return out;
}
