// Writing records that came from the other side: the ids, dates and people on them are kept as they were.
import {pool} from '../db/pool';
import type {RecState} from '../db/tx';
import {toColumn,lockText} from './vault';
import {USER_COLS} from './capture';

let people=new Set<string>(),places=new Set<string>(),readAt=0;
export const forgetPeople=()=>{readAt=0;};
/** ids of the users and branches that exist here: a record may only point at those */
async function known(){
 if(Date.now()-readAt>20000){const [u]:any=await pool.query('SELECT id FROM users');const [b]:any=await pool.query('SELECT id FROM branches');people=new Set(u.map((x:any)=>x.id));places=new Set(b.map((x:any)=>x.id));readAt=Date.now();}
}
const date=(v:any)=>{const d=new Date(v||Date.now());return isNaN(+d)?new Date():d;};
export async function putRecord(id:string,r:RecState&{updated?:string},isNew:boolean){
 await known();const by=r.by&&people.has(r.by)?r.by:null;const branch=r.branch&&places.has(r.branch)?r.branch:null;
 if(isNew)await pool.query('INSERT INTO resource_records(id,module_key,branch_id,payload,status,created_by,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',[id,r.module,branch,toColumn(r.payload),r.status,by,by,date(r.created),date(r.updated)]);
 else await pool.query('UPDATE resource_records SET module_key=?,branch_id=?,payload=?,status=?,updated_by=?,updated_at=? WHERE id=?',[r.module,branch,toColumn(r.payload),r.status,by,date(r.updated),id]);
}
export const dropRecord=(id:string)=>pool.query('DELETE FROM resource_records WHERE id=?',[id]);
export async function putUser(id:string,row:Record<string,any>,isNew:boolean){
 await known();const v={...row,branch_id:row.branch_id&&places.has(row.branch_id)?row.branch_id:null,mfa_secret:row.mfa_secret?lockText(String(row.mfa_secret)):null,preferences:row.preferences==null?null:JSON.stringify(row.preferences)} as any;
 if(isNew)await pool.query(`INSERT INTO users(id,${USER_COLS.join(',')},created_at) VALUES(?,${USER_COLS.map(()=>'?').join(',')},?)`,[id,...USER_COLS.map(k=>v[k]??(k==='token_epoch'||k==='mfa_enabled'||k==='must_change_password'?0:null)),date(row.created_at)]);
 else{const cols=USER_COLS.filter(k=>k in row);if(cols.length)await pool.query(`UPDATE users SET ${cols.map(k=>`${k}=?`).join(',')} WHERE id=?`,[...cols.map(k=>v[k]),id]);}
 people.add(id);
}
export async function putAudit(a:any){
 await known();
 await pool.query('INSERT IGNORE INTO audit_logs(id,user_id,branch_id,action,module_key,record_id,details,created_at) VALUES(?,?,?,?,?,?,?,?)',
  [a.id,a.user_id&&people.has(a.user_id)?a.user_id:null,a.branch_id&&places.has(a.branch_id)?a.branch_id:null,a.action,a.module_key||null,a.record_id||null,toColumn(a.details),date(a.created_at)]);
}
export async function putBranch(b:any){
 const cols=['name','code','address','timezone','status'];
 await pool.query(`INSERT INTO branches(id,${cols.join(',')}) VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE ${cols.map(c=>`${c}=VALUES(${c})`).join(',')}`,[b.id,...cols.map(c=>b[c]??null)]);places.add(b.id);
}
