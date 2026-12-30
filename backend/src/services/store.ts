import {pool} from '../db/pool';
import {randomUUID} from 'crypto';
import {withTx,txStore,stableId} from '../db/tx';
import {ready} from '../sync/state';
import {fromColumn,toColumn} from '../sync/vault';
import {trackBefore,trackAfter} from '../sync/capture';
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
 const rows:any[]=isTest()?[...(memory.get('patients')||[]),...(memory.get('appointments')||[])]:((await pool.query("SELECT module_key,payload,status FROM resource_records WHERE module_key IN ('patients','appointments')"))[0] as any[]).map(r=>({module_key:r.module_key,status:r.status,payload:fromColumn(r.payload)}));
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
 const rows:any[]=isTest()?[...(memory.get('leads')||[]),...(memory.get('patients')||[])]:((await pool.query("SELECT id,module_key,payload FROM resource_records WHERE module_key IN ('leads','patients')"))[0] as any[]).map(r=>({id:r.id,module_key:r.module_key,payload:fromColumn(r.payload)}));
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
const parse=(r:any):Row=>({...r,payload:fromColumn(r.payload),created_at:new Date(r.created_at).toISOString(),updated_at:new Date(r.updated_at).toISOString()});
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
// records there may only be one of (a setting, a role, a dropdown value) get an id worked out from what they are, so two
// devices that both add it while offline make the same record
export const NATURAL:Record<string,(p:Record<string,any>)=>string>={settings:p=>p.key,roles:p=>p.roleKey,userpermissions:p=>p.userId,dropdownoptions:p=>[p.resource,p.field,p.kind,p.value].join('|')};
async function newId(key:string,payload:Record<string,any>){
 const tx=txStore.getStore();if(tx?.seed)return stableId(`${tx.seed}|${key}|${tx.seedN++}`);
 const name=NATURAL[key]?.(payload);if(!name)return randomUUID();
 const id=stableId(`${key}|${String(name).toLowerCase()}`);const [r]:any=await pool.query('SELECT id FROM resource_records WHERE id=?',[id]);
 return r.length?randomUUID():id;
}
const personId=(a:Actor)=>a.id.length===36?a.id:null;
export async function insertRow(key:string,payload:Record<string,any>,status:string,actor:Actor):Promise<Row>{
 const now=new Date().toISOString();const row:Row={id:randomUUID(),module_key:key,branch_id:actor.branchId,payload,status,created_at:now,updated_at:now};
 if(isTest()){memory.set(key,[row,...(memory.get(key)||[])]);return row;}
 await ready();
 return withTx({label:'system'},async()=>{
  row.id=await newId(key,payload);
  // made already on this computer by the same event (see db/tx.ts seeded): keep that one
  if(txStore.getStore()?.seed){const [had]:any=await pool.query('SELECT id,module_key,branch_id,payload,status,created_at,updated_at FROM resource_records WHERE id=?',[row.id]);if(had.length)return parse(had[0]);}
  await trackBefore(row.id,true);
  await pool.query('INSERT INTO resource_records(id,module_key,branch_id,payload,status,created_by,updated_by) VALUES(?,?,?,?,?,?,?)',[row.id,key,actor.branchId,toColumn(payload),status,personId(actor),personId(actor)]);
  trackAfter(row.id,{module:key,branch:actor.branchId,status,payload,created:now,by:personId(actor)});
  return row;});
}
export async function saveRow(row:Row,actor:Actor):Promise<Row>{
 row.updated_at=new Date().toISOString();
 if(isTest()){memory.set(row.module_key,(memory.get(row.module_key)||[]).map(r=>r.id===row.id?row:r));return row;}
 await ready();
 return withTx({label:'system'},async()=>{
  await trackBefore(row.id);
  const [r]:any=await pool.query('UPDATE resource_records SET payload=?,status=?,updated_by=? WHERE id=? AND module_key=?',[toColumn(row.payload),row.status,personId(actor),row.id,row.module_key]);
  if(r.affectedRows)trackAfter(row.id,{module:row.module_key,branch:row.branch_id,status:row.status,payload:row.payload,by:personId(actor)});
  return row;});
}
export async function removeRow(row:Row){
 if(isTest()){memory.set(row.module_key,(memory.get(row.module_key)||[]).filter(r=>r.id!==row.id));return;}
 await ready();
 await withTx({label:'system'},async()=>{
  await trackBefore(row.id);
  await pool.query('DELETE FROM resource_records WHERE id=? AND module_key=?',[row.id,row.module_key]);trackAfter(row.id,null);});
}
