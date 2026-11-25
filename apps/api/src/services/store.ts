import {pool} from '../db/pool';
import {randomUUID} from 'crypto';
export type Actor={id:string;role:string;branchId:string|null;email?:string;name?:string};
const same_=(a:any,b:any)=>String(a??'').trim().toLowerCase()!==''&&String(a).trim().toLowerCase()===String(b??'').trim().toLowerCase();
export const ownScoped=(actor:Actor)=>actor.role==='call_center_agent';
const OWN:Record<string,string>={leads:'owner',tasks:'assignee',calllogs:'agent'};
const OVERSEE=['super_admin','clinic_admin','branch_manager'];
const forMe=(r:{payload:Record<string,any>},actor:Actor)=>{const to=String(r.payload.recipient||'').trim();return !to||OVERSEE.includes(actor.role)||[actor.name,actor.email,actor.role].some(x=>same_(to,x))||(to==='admin'&&OVERSEE.includes(actor.role));};
const mine=(key:string,r:{payload:Record<string,any>},actor:Actor)=>(key!=='notifications'||actor.id==='system'||forMe(r,actor))&&(!ownScoped(actor)||!OWN[key]||same_(r.payload[OWN[key]],actor.name));
const DOC_KEYS=new Set(['patients','appointments','encounters','prescriptions','treatmentplans','patientfiles','consents','reportvisits']);
const docCache=new Map<string,{at:number;names:Set<string>}>();
export const forgetDoctorPatients=(actorId:string)=>{docCache.delete(actorId);};
async function doctorNames(actor:Actor):Promise<Set<string>>{
 const hit=docCache.get(actor.id);if(hit&&Date.now()-hit.at<4000)return hit.names;
 const names=new Set<string>();
 const rows:any[]=isTest()?[...(memory.get('patients')||[]),...(memory.get('appointments')||[])]:((await pool.query("SELECT module_key,payload,status FROM resource_records WHERE module_key IN ('patients','appointments')"))[0] as any[]).map(r=>({module_key:r.module_key,status:r.status,payload:typeof r.payload==='string'?JSON.parse(r.payload):r.payload}));
 for(const r of rows){const p=r.payload;
  if(r.module_key==='patients'&&same_(p.assignedDoctor,actor.name))names.add(String(p.name).trim().toLowerCase());
  if(r.module_key==='appointments'&&same_(p.doctor,actor.name)&&r.status!=='cancelled')names.add(String(p.patient||p.customer||'').trim().toLowerCase());}
 docCache.set(actor.id,{at:Date.now(),names});return names;
}
const docOk=(key:string,r:{payload:Record<string,any>},actor:Actor,names:Set<string>|null)=>{
 if(!names)return true;const p=r.payload;
 if(key==='patients')return names.has(String(p.name||'').trim().toLowerCase());
 // the appointment list shows only the appointments booked with this doctor (not other doctors' bookings of the same patient)
 if(key==='appointments')return same_(p.doctor,actor.name);
 return same_(p.doctor,actor.name)||names.has(String(p.patient||p.customer||'').trim().toLowerCase());
};
const docNames=async(key:string,actor:Actor)=>actor.role==='doctor'&&DOC_KEYS.has(key)?await doctorNames(actor):null;
const agentCache=new Map<string,{at:number;names:Set<string>}>();
async function agentPeople(actor:Actor):Promise<Set<string>>{
 const hit=agentCache.get(actor.id);if(hit&&Date.now()-hit.at<4000)return hit.names;
 const rows:any[]=isTest()?[...(memory.get('leads')||[]),...(memory.get('patients')||[])]:((await pool.query("SELECT id,module_key,payload FROM resource_records WHERE module_key IN ('leads','patients')"))[0] as any[]).map(r=>({id:r.id,module_key:r.module_key,payload:typeof r.payload==='string'?JSON.parse(r.payload):r.payload}));
 const names=new Set<string>();const pats=new Map(rows.filter(r=>r.module_key==='patients').map(r=>[r.id,r.payload]));
 for(const r of rows)if(r.module_key==='leads'&&same_(r.payload.owner,actor.name)){names.add(String(r.payload.name).trim().toLowerCase());const pt=r.payload.patientId&&pats.get(r.payload.patientId);if(pt)names.add(String(pt.name).trim().toLowerCase());}
 agentCache.set(actor.id,{at:Date.now(),names});return names;
}
const agentNames=async(key:string,actor:Actor)=>actor.role==='call_center_agent'&&key==='treatmentplans'?await agentPeople(actor):null;
const agentOk=(r:{payload:Record<string,any>},names:Set<string>|null)=>!names||names.has(String(r.payload.patient||'').trim().toLowerCase());
export type Row={id:string;module_key:string;branch_id:string|null;payload:Record<string,any>;status:string;created_at:string;updated_at:string};
const memory=new Map<string,Row[]>();
export const isTest=()=>process.env.NODE_ENV==='test';
export function resetMemory(){memory.clear();}
const scoped=(a:Actor)=>!!a.branchId&&a.role!=='super_admin';
const parse=(r:any):Row=>({...r,payload:typeof r.payload==='string'?JSON.parse(r.payload):r.payload,created_at:new Date(r.created_at).toISOString(),updated_at:new Date(r.updated_at).toISOString()});
export async function loadAll(key:string,actor:Actor):Promise<Row[]>{
 if(isTest()){const dn=await docNames(key,actor);return (memory.get(key)||[]).filter(r=>docOk(key,r,actor,dn));}
 const [rows]:any=await pool.query(`SELECT id,module_key,branch_id,payload,status,created_at,updated_at FROM resource_records WHERE module_key=?${scoped(actor)?' AND branch_id=?':''} ORDER BY created_at DESC LIMIT 20000`,scoped(actor)?[key,actor.branchId]:[key]);
 const dn=await docNames(key,actor);const an=await agentNames(key,actor);
 return rows.map(parse).filter((r:Row)=>mine(key,r,actor)&&docOk(key,r,actor,dn)&&agentOk(r,an));
}
export async function loadOne(key:string,id:string,actor:Actor):Promise<Row|null>{
 if(isTest())return (memory.get(key)||[]).find(r=>r.id===id)||null;
 const [rows]:any=await pool.query(`SELECT id,module_key,branch_id,payload,status,created_at,updated_at FROM resource_records WHERE id=? AND module_key=?${scoped(actor)?' AND branch_id=?':''}`,scoped(actor)?[id,key,actor.branchId]:[id,key]);
 const one=rows[0]?parse(rows[0]):null;const dn=await docNames(key,actor);const an=await agentNames(key,actor);return one&&mine(key,one,actor)&&docOk(key,one,actor,dn)&&agentOk(one,an)?one:null;
}
export async function insertRow(key:string,payload:Record<string,any>,status:string,actor:Actor):Promise<Row>{
 const now=new Date().toISOString();const row:Row={id:randomUUID(),module_key:key,branch_id:actor.branchId,payload,status,created_at:now,updated_at:now};
 if(isTest()){memory.set(key,[row,...(memory.get(key)||[])]);return row;}
 await pool.query('INSERT INTO resource_records(id,module_key,branch_id,payload,status,created_by,updated_by) VALUES(?,?,?,?,?,?,?)',[row.id,key,actor.branchId,JSON.stringify(payload),status,actor.id.length===36?actor.id:null,actor.id.length===36?actor.id:null]);
 return row;
}
export async function saveRow(row:Row,actor:Actor):Promise<Row>{
 row.updated_at=new Date().toISOString();
 if(isTest()){memory.set(row.module_key,(memory.get(row.module_key)||[]).map(r=>r.id===row.id?row:r));return row;}
 await pool.query('UPDATE resource_records SET payload=?,status=?,updated_by=? WHERE id=? AND module_key=?',[JSON.stringify(row.payload),row.status,actor.id.length===36?actor.id:null,row.id,row.module_key]);
 return row;
}
export async function removeRow(row:Row){
 if(isTest()){memory.set(row.module_key,(memory.get(row.module_key)||[]).filter(r=>r.id!==row.id));return;}
 await pool.query('DELETE FROM resource_records WHERE id=? AND module_key=?',[row.id,row.module_key]);
}
