// What this installation is, and the sync tables.
//   off     one computer on its own (as before). Nothing is logged for sync.
//   host    the host server: the shared copy every device syncs with (SYNC_ROLE=host in .env)
//   device  a clinic computer with its own full local copy, connected to a host server from the Sync page
import {rawPool} from '../db/pool';
import {setLocking,seal,unseal,isSealed,keyExists,keyPrint} from './vault';

export type Role='off'|'host'|'device';
export const state={ready:false,role:'off' as Role,
 deviceId:'',code:'',deviceName:'',hostUrl:'',hostName:'',offset:0,       // offset: host clock minus this clock (ms)
 lastOkAt:0,locked:'' as string,maxClock:0,
 // device, just connected: 'upload' its data goes to a new host, 'fill' the host's data is being fetched
 phase:'' as ''|'upload'|'fill',hostId:'',epoch:''};
export const now=()=>Date.now()+state.offset;
/** device: whether the host answers right now, and if not, what is wrong */
export const link={online:false,busy:false,reason:'' as ''|'internet'|'server'|'refused'|'version',detail:'',triedAt:0,okAt:0};

const E='DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
const TABLES=[
 `CREATE TABLE IF NOT EXISTS sync_meta (k VARCHAR(80) PRIMARY KEY, v MEDIUMTEXT) ${E}`,
 `CREATE TABLE IF NOT EXISTS sync_counter (id TINYINT PRIMARY KEY, n BIGINT NOT NULL) ${E}`,
 // host: the newest version number of every record, so a device can ask "what changed since number N"
 `CREATE TABLE IF NOT EXISTS sync_versions (entity VARCHAR(10) NOT NULL, record_id CHAR(36) NOT NULL, module_key VARCHAR(60) NOT NULL DEFAULT '', seq BIGINT NOT NULL, deleted TINYINT NOT NULL DEFAULT 0, origin VARCHAR(36) NOT NULL DEFAULT '', clean TINYINT NOT NULL DEFAULT 0, tx_id CHAR(36) NOT NULL DEFAULT '', field_times MEDIUMTEXT, changed_at DATETIME(3) NOT NULL, PRIMARY KEY(entity,record_id), UNIQUE KEY uq_sync_seq(seq)) ${E}`,
 // device: changes waiting to go to the host, one row per transaction, the content in parts (MySQL here takes 1 MB at most)
 `CREATE TABLE IF NOT EXISTS sync_outbox (n BIGINT AUTO_INCREMENT PRIMARY KEY, tx_id CHAR(36) NOT NULL UNIQUE, label VARCHAR(160), actor_name VARCHAR(190), made_at DATETIME(3) NOT NULL, changes INT NOT NULL DEFAULT 0, bytes INT NOT NULL DEFAULT 0, state VARCHAR(12) NOT NULL DEFAULT 'pending', attempts INT NOT NULL DEFAULT 0, last_error VARCHAR(500), result VARCHAR(20), note VARCHAR(500), done_at DATETIME(3), KEY idx_outbox_state(state,n)) ${E}`,
 `CREATE TABLE IF NOT EXISTS sync_outbox_parts (tx_id CHAR(36) NOT NULL, part INT NOT NULL, data MEDIUMBLOB NOT NULL, PRIMARY KEY(tx_id,part)) ${E}`,
 // host: every transaction already taken in, with its answer, so one that is sent twice is counted once
 `CREATE TABLE IF NOT EXISTS sync_applied (tx_id CHAR(36) PRIMARY KEY, device_id CHAR(36) NOT NULL, label VARCHAR(160), actor_name VARCHAR(190), state VARCHAR(12) NOT NULL, conflicts INT NOT NULL DEFAULT 0, result MEDIUMTEXT, made_at DATETIME(3), applied_at DATETIME(3) NOT NULL, KEY idx_applied_at(applied_at)) ${E}`,
 `CREATE TABLE IF NOT EXISTS sync_runs (id BIGINT AUTO_INCREMENT PRIMARY KEY, started_at DATETIME(3) NOT NULL, ms INT NOT NULL DEFAULT 0, cause VARCHAR(20), device_id CHAR(36), ok TINYINT NOT NULL, pushed INT NOT NULL DEFAULT 0, pulled INT NOT NULL DEFAULT 0, files INT NOT NULL DEFAULT 0, conflicts INT NOT NULL DEFAULT 0, error VARCHAR(500), KEY idx_runs_at(started_at)) ${E}`,
 `CREATE TABLE IF NOT EXISTS sync_devices (id CHAR(36) PRIMARY KEY, name VARCHAR(120) NOT NULL, code VARCHAR(4) NOT NULL UNIQUE, secret_hash CHAR(64) NOT NULL, status VARCHAR(12) NOT NULL DEFAULT 'active', platform VARCHAR(120), added_by VARCHAR(190), created_at DATETIME(3) NOT NULL, last_seen_at DATETIME(3), last_sync_at DATETIME(3), cursor_seq BIGINT NOT NULL DEFAULT 0, pending INT NOT NULL DEFAULT 0, oldest_pending DATETIME(3)) ${E}`,
 `CREATE TABLE IF NOT EXISTS sync_pair_codes (code_hash CHAR(64) PRIMARY KEY, added_by VARCHAR(190), created_at DATETIME(3) NOT NULL, expires_at DATETIME(3) NOT NULL, used_at DATETIME(3), device_id CHAR(36)) ${E}`,
 `CREATE TABLE IF NOT EXISTS sync_files (name VARCHAR(160) PRIMARY KEY, way VARCHAR(4) NOT NULL, state VARCHAR(10) NOT NULL DEFAULT 'pending', attempts INT NOT NULL DEFAULT 0, last_error VARCHAR(300), changed_at DATETIME(3) NOT NULL, KEY idx_files_state(state)) ${E}`,
 `CREATE TABLE IF NOT EXISTS sync_renumbers (device_id CHAR(36) NOT NULL, old_no VARCHAR(80) NOT NULL, new_no VARCHAR(80) NOT NULL, made_at DATETIME(3) NOT NULL, PRIMARY KEY(device_id,old_no)) ${E}`,
 // answers already given, so the browser asking again after a lost connection gets the same answer, not a second sale
 `CREATE TABLE IF NOT EXISTS api_requests (id CHAR(36) PRIMARY KEY, user_id CHAR(36), status INT NOT NULL, body MEDIUMTEXT, at DATETIME(3) NOT NULL, KEY idx_requests_at(at)) ${E}`
];
export async function ensureSyncTables(){
 for(const t of TABLES)await rawPool.query(t);
 await rawPool.query('INSERT IGNORE INTO sync_counter(id,n) VALUES(1,0)');
}
type Q={query:(sql:string,p?:any[])=>Promise<any>};
export async function getMeta(k:string,c:Q=rawPool as any):Promise<string>{const [r]:any=await c.query('SELECT v FROM sync_meta WHERE k=?',[k]);return r[0]?.v??'';}
export async function setMeta(k:string,v:string,c:Q=rawPool as any){await c.query('INSERT INTO sync_meta(k,v) VALUES(?,?) ON DUPLICATE KEY UPDATE v=VALUES(v)',[k,v]);}
export async function getSecret(k:string){const v=await getMeta(k);return v&&isSealed(v)?unseal(v):v;}
export const setSecret=(k:string,v:string,c?:Q)=>setMeta(k,v?seal(v):'',c);

let loading:Promise<void>|null=null;
export async function loadState(){
 const [rows]:any=await rawPool.query('SELECT k,v FROM sync_meta');const m=new Map<string,string>(rows.map((r:any)=>[r.k,r.v||'']));
 const hostRole=String(process.env.SYNC_ROLE||'').toLowerCase()==='host';
 Object.assign(state,{ready:true,role:hostRole?'host':m.get('device_id')?'device':'off',deviceId:m.get('device_id')||'',code:m.get('device_code')||'',deviceName:m.get('device_name')||'',
  hostUrl:m.get('host_url')||'',hostName:m.get('host_name')||'',offset:Number(m.get('clock_offset'))||0,lastOkAt:Number(m.get('last_ok_at'))||0,locked:m.get('locked')||'',maxClock:Number(m.get('max_clock'))||0,
  phase:hostRole?'':(m.get('phase')||''),hostId:m.get('host_id')||'',epoch:m.get('host_epoch')||''});
 const lock=state.role==='device'||m.get('encrypt')==='on';
 // never make a new key when the database was locked with one that is gone: nothing would open, and it would look like lost data
 if(m.get('key_print')&&!keyExists())throw Object.assign(new Error('The data key of this computer (storage/keys/data.key) is missing, so its data cannot be opened. Put it back with the recovery key: npm run db:key -w apps/api'),{code:'NO_KEY'});
 if(lock&&m.get('key_print')&&m.get('key_print')!==keyPrint())throw Object.assign(new Error('The data key of this computer does not belong to its database. Put the right one back with the recovery key: npm run db:key -w apps/api'),{code:'WRONG_KEY'});
 setLocking(lock);
}
/** scripts (seeds, one-off jobs) use the same save functions without starting the server: work out the role once */
export function ready(){
 if(state.ready)return Promise.resolve();
 if(!loading)loading=loadState().catch((e:any)=>{if(e?.code!=='ER_NO_SUCH_TABLE'){loading=null;throw e;}state.ready=true;});
 return loading;
}
