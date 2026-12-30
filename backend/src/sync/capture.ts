// The change log. Every save goes through services/store.ts, which tells the running transaction what the record was
// before and after. When the transaction commits, this writes the log in the same commit:
//   on a device   one entry in sync_outbox for the whole transaction, to be sent to the host
//   on the host   a new version number for each record that changed, which is what the devices ask for
import {gzipSync,gunzipSync} from 'zlib';
import {randomUUID} from 'crypto';
import {Tx,Tracked,RecState,onCommit,txStore,isTestMode} from '../db/tx';
import {pool,rawPool} from '../db/pool';
import {state} from './state';
import {fromColumn,sealBytes,unsealBytes,seal,unseal,isSealed} from './vault';
import {Change,SyncTx,diffRecord,eq,hashRec} from './merge';

const iso=(v:any)=>v?new Date(v).toISOString():undefined;
export async function readRecord(id:string,lock=false):Promise<RecState|null>{
 const [rows]:any=await pool.query(`SELECT module_key,branch_id,payload,status,created_at,updated_by FROM resource_records WHERE id=?${lock?' FOR UPDATE':''}`,[id]);const r=rows[0];
 return r?{module:r.module_key,branch:r.branch_id,status:r.status,payload:fromColumn(r.payload),created:iso(r.created_at),by:r.updated_by}:null;
}
const live=()=>{const tx=txStore.getStore();return !isTestMode()&&state.role!=='off'&&state.phase!=='fill'&&tx&&!tx.done&&tx.mode!=='pull'?tx:null;};
const copy=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
/** remember the record as it is now, before this save (once per transaction) */
export async function trackBefore(id:string,isNew=false){
 const tx=live();if(!tx||tx.recs.has(id))return;
 tx.recs.set(id,{before:isNew?null:await readRecord(id,true),after:null});const t=tx.recs.get(id)!;t.after=t.before;
}
export function trackAfter(id:string,after:RecState|null){
 const tx=live();const t=tx?.recs.get(id);if(!tx||!t)return;tx.clean.delete(id);
 t.after=after?{...after,payload:copy(after.payload),created:t.after?.created||t.before?.created||after.created}:null;
}

// ── sign-in accounts. last_login stays on the device it happened on; the rest of the row travels
export const USER_COLS=['name','email','password_hash','role','branch_id','status','token_epoch','mfa_secret','mfa_enabled','must_change_password','preferences'];
export async function readUser(id:string,lock=false):Promise<Record<string,any>|null>{
 const [rows]:any=await pool.query(`SELECT id,${USER_COLS.join(',')},created_at FROM users WHERE id=?${lock?' FOR UPDATE':''}`,[id]);const r=rows[0];if(!r)return null;
 return {...r,preferences:r.preferences==null?null:typeof r.preferences==='string'?JSON.parse(r.preferences):r.preferences,mfa_secret:r.mfa_secret&&isSealed(r.mfa_secret)?unseal(r.mfa_secret):r.mfa_secret,created_at:iso(r.created_at)};
}
/** call before changing a sign-in account (by id or by email), inside the same transaction */
export async function trackUser(by:{id?:string;email?:string}){
 const tx=live();if(!tx)return;let id=by.id||'';
 if(!id){const [r]:any=await pool.query('SELECT id FROM users WHERE email=?',[by.email]);id=r[0]?.id||'';}
 if(id&&!tx.users.has(id))tx.users.set(id,await readUser(id,true));
}
export function trackNewUser(id:string){const tx=live();if(tx&&!tx.users.has(id))tx.users.set(id,null);}
export function trackAudit(row:any){live()?.audits.push(row);}
export function trackFile(name:string,record:string){live()?.files.push({name,record});}

// ── a transaction as it is kept in the outbox: packed, locked, and cut into parts that fit any MySQL
const PART=400_000;
export const pack=(tx:SyncTx)=>sealBytes(gzipSync(JSON.stringify(tx)));
export const unpack=(b:Buffer):SyncTx=>JSON.parse(gunzipSync(unsealBytes(b)).toString('utf8'));
export async function saveParts(q:{query:(s:string,p?:any[])=>Promise<any>},id:string,b:Buffer){
 await q.query('DELETE FROM sync_outbox_parts WHERE tx_id=?',[id]);
 for(let i=0,n=0;i<b.length;i+=PART,n++)await q.query('INSERT INTO sync_outbox_parts(tx_id,part,data) VALUES(?,?,?)',[id,n,b.subarray(i,i+PART)]);
}
export async function loadParts(q:{query:(s:string,p?:any[])=>Promise<any>},id:string):Promise<SyncTx|null>{
 const [r]:any=await q.query('SELECT data FROM sync_outbox_parts WHERE tx_id=? ORDER BY part',[id]);
 return r.length?unpack(Buffer.concat(r.map((x:any)=>x.data))):null;
}

export const same=(t:Tracked)=>t.before===t.after||(!!t.before&&!!t.after&&t.before.status===t.after.status&&t.before.branch===t.after.branch&&eq(t.before.payload,t.after.payload));
async function userChanges(tx:Tx){
 const out:{id:string;before:any|null;after:any|null}[]=[];
 for(const [id,before] of tx.users){const after=await readUser(id);if(!eq(before,after))out.push({id,before,after});}
 return out;
}
export const waiting={count:0,wake:()=>{}};   // device: how many changes wait to be sent, and "something new to send"

async function toOutbox(tx:Tx){
 const c=tx.conn!;const changes:Change[]=[];
 for(const [id,t] of tx.recs){if(same(t))continue;const d=diffRecord(id,t.before,t.after);if(d)changes.push(d);}
 for(const u of await userChanges(tx)){
  if(!u.before)changes.push({t:'u',op:'i',id:u.id,row:u.after});
  else if(u.after){const f:any={};for(const k of USER_COLS)if(!eq(u.before[k],u.after[k]))f[k]={o:u.before[k],n:u.after[k]};changes.push({t:'u',op:'u',id:u.id,f});}}
 for(const row of tx.audits)changes.push({t:'a',row});
 if(!changes.length)return;
 {const [had]:any=await c.query('SELECT 1 FROM sync_outbox WHERE tx_id=?',[tx.id]);if(had.length)tx.id=randomUUID();}
 const body:SyncTx={id:tx.id,at:tx.at+state.offset,label:tx.label,target:tx.target,actor:tx.actor,changes};const b=pack(body);
 await c.query('INSERT INTO sync_outbox(tx_id,label,actor_name,made_at,changes,bytes) VALUES(?,?,?,?,?,?)',[tx.id,tx.label.slice(0,160),String(tx.actor?.name||tx.actor?.email||'').slice(0,190),new Date(body.at),changes.length,b.length]);
 await saveParts(c,tx.id,b);
 for(const f of tx.files)await c.query("INSERT IGNORE INTO sync_files(name,way,changed_at) VALUES(?,'up',?)",[f.name,new Date()]);
 tx.after.push(()=>{waiting.count++;waiting.wake();});
}

/** the next version numbers. The counter row stays locked until the commit, so numbers appear in the order they are saved
 *  and a device that has read up to N can never miss one below N that was still being saved */
async function nextSeq(c:any,n:number):Promise<number>{
 await c.query('UPDATE sync_counter SET n=LAST_INSERT_ID(n+?) WHERE id=1',[n]);const [r]:any=await c.query('SELECT LAST_INSERT_ID() n');return Number(r[0].n)-n;
}
export type Version={entity:'record'|'user'|'audit';id:string;module:string;deleted?:boolean;clean?:boolean;ft?:Record<string,number>|null};
export async function writeVersions(c:any,list:Version[],o:{origin:string;tx:string}){
 if(!list.length)return;let seq=await nextSeq(c,list.length);
 for(let i=0;i<list.length;i+=200){const part=list.slice(i,i+200);
  await c.query(`INSERT INTO sync_versions(entity,record_id,module_key,seq,deleted,origin,clean,tx_id,field_times,changed_at) VALUES ${part.map(()=>'(?,?,?,?,?,?,?,?,?,?)').join(',')}
   ON DUPLICATE KEY UPDATE module_key=VALUES(module_key),seq=VALUES(seq),deleted=VALUES(deleted),origin=VALUES(origin),clean=VALUES(clean),tx_id=VALUES(tx_id),field_times=VALUES(field_times),changed_at=VALUES(changed_at)`,
   part.flatMap(v=>[v.entity,v.id,v.module,++seq,v.deleted?1:0,o.origin,v.clean?1:0,o.tx,v.ft?JSON.stringify(v.ft):null,new Date()]));}
}
async function toVersions(tx:Tx){
 const c=tx.conn!;const list:Version[]=[];
 const changed=[...tx.recs].filter(([,t])=>!same(t));
 // when each field was last changed, so of two different values the later one stays
 const times=new Map<string,Record<string,number>>();
 if(changed.length)for(let i=0;i<changed.length;i+=500){const ids=changed.slice(i,i+500).map(x=>x[0]);const [r]:any=await c.query("SELECT record_id,field_times FROM sync_versions WHERE entity='record' AND record_id IN (?)",[ids]);for(const x of r)if(x.field_times)times.set(x.record_id,JSON.parse(x.field_times));}
 for(const [id,t] of changed){const ft={...(times.get(id)||{})};
  if(t.before&&t.after){for(const k of new Set([...Object.keys(t.before.payload),...Object.keys(t.after.payload)]))if(k!=='activity'&&!eq(t.before.payload[k],t.after.payload[k]))ft[k]=Math.max(tx.at,ft[k]||0);if(t.before.status!==t.after.status)ft.status=Math.max(tx.at,ft.status||0);}
  list.push({entity:'record',id,module:(t.after||t.before)!.module,deleted:!t.after,clean:tx.clean.has(id),ft:Object.keys(ft).length?ft:null});}
 for(const u of await userChanges(tx))list.push({entity:'user',id:u.id,module:'',deleted:!u.after});
 for(const a of tx.audits)list.push({entity:'audit',id:a.id,module:'',clean:tx.clean.has(a.id)});
 await writeVersions(c,list,{origin:tx.origin,tx:tx.id});
}
export function startCapture(){onCommit(async tx=>{
 if(tx.mode==='pull'||state.role==='off')return;
 if(state.role==='device')return toOutbox(tx);
 return toVersions(tx);
});}
startCapture();

/** host: give a version number to everything that has none, or that was changed in the database without the software
 *  (seed scripts, restored backups), so the devices get it too. Runs when the server starts. */
export async function versionTheRest():Promise<number>{
 let total=0;
 for(;;){
  const [rows]:any=await rawPool.query(`SELECT e,id,m,at FROM (
    SELECT 'user' e,u.id,'' m,u.created_at at FROM users u LEFT JOIN sync_versions v ON v.entity='user' AND v.record_id=u.id WHERE v.record_id IS NULL
    UNION ALL SELECT 'record',r.id,r.module_key,r.updated_at FROM resource_records r LEFT JOIN sync_versions v ON v.entity='record' AND v.record_id=r.id WHERE v.record_id IS NULL OR r.updated_at>v.changed_at + INTERVAL 3 SECOND
    UNION ALL SELECT 'audit',a.id,'',a.created_at FROM audit_logs a LEFT JOIN sync_versions v ON v.entity='audit' AND v.record_id=a.id WHERE v.record_id IS NULL) x ORDER BY e DESC LIMIT 2000`);   // people first: records point at them
  if(!rows.length)return total;
  const c=await rawPool.getConnection();
  try{await c.beginTransaction();await writeVersions(c,rows.map((r:any)=>({entity:r.e,id:r.id,module:r.m})),{origin:'',tx:''});await c.commit();}catch(e){await c.rollback().catch(()=>{});throw e;}finally{c.release();}
  total+=rows.length;if(total>5_000_000)return total;
 }
}
export {hashRec,seal};
