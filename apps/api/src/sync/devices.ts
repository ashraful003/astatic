// The host's list of devices: which computers may sync, and how a new one is let in.
import {createHash,randomBytes,randomUUID,timingSafeEqual} from 'crypto';
import {pool,rawPool} from '../db/pool';
import {withTx} from '../db/tx';
import {setMeta} from './state';
import type {HostDevice} from './checks';

const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const A32='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const fail=(status:number,message:string)=>Object.assign(new Error(message),{status});
export const PAIR_MINUTES=30;
/** a code an admin reads out to the person at the new computer. It works once, for half an hour */
export async function makePairCode(by:string){
 const code=[...randomBytes(10)].map(b=>A32[b%32]).join('');
 await rawPool.query('DELETE FROM sync_pair_codes WHERE expires_at<?',[new Date(Date.now()-864e5)]);
 await rawPool.query('INSERT INTO sync_pair_codes(code_hash,added_by,created_at,expires_at) VALUES(?,?,?,?)',[sha(code),by,new Date(),new Date(Date.now()+PAIR_MINUTES*6e4)]);
 return {code:`${code.slice(0,5)}-${code.slice(5)}`,minutes:PAIR_MINUTES};
}
const LETTERS='ABCDEFGHJKLMNPQRSTUVWXYZ';
const letters=(n:number):string=>n<24?LETTERS[n]:letters(Math.floor(n/24)-1)+LETTERS[n%24];
export async function pairDevice(input:any):Promise<{deviceId:string;code:string;token:string;empty:boolean}>{
 const code=String(input?.code||'').toUpperCase().replace(/[^A-Z0-9]/g,'');const name=String(input?.name||'').replace(/\s+/g,' ').trim().slice(0,60);
 if(!name)throw fail(400,'Give this computer a name, such as “Reception”.');
 return withTx({label:'pair'},async()=>{
  const [r]:any=await pool.query('SELECT code_hash,added_by FROM sync_pair_codes WHERE code_hash=? AND used_at IS NULL AND expires_at>?',[sha(code),new Date()]);
  if(!r.length)throw fail(403,'That connection code is not valid any more. Make a new one on the host server (Sync, then Devices).');
  const [d]:any=await pool.query('SELECT code FROM sync_devices');const used=new Set(d.map((x:any)=>x.code));let n=0;while(used.has(letters(n)))n++;
  const id=randomUUID(),token=randomBytes(32).toString('base64url'),mark=letters(n);
  await pool.query("INSERT INTO sync_devices(id,name,code,secret_hash,status,platform,added_by,created_at,last_seen_at) VALUES(?,?,?,?,'active',?,?,?,?)",[id,name,mark,sha(token),String(input?.platform||'').slice(0,120),r[0].added_by,new Date(),new Date()]);
  await pool.query('UPDATE sync_pair_codes SET used_at=?,device_id=? WHERE code_hash=?',[new Date(),id,r[0].code_hash]);
  // a host without a single sign-in is new: this computer brings the clinic's data
  const [u]:any=await pool.query('SELECT COUNT(*) n FROM users');const empty=!Number(u[0].n);if(empty)await setMeta('first_device',id,pool as any);
  return {deviceId:id,code:mark,token,empty};});
}
/** who is calling, from the header every device sends */
export async function deviceOf(header:any):Promise<HostDevice|null>{
 const m=/^Device ([0-9a-f-]{36})\.([\w-]{20,100})$/.exec(String(header||''));if(!m)return null;
 const [r]:any=await rawPool.query('SELECT id,name,code,status,secret_hash FROM sync_devices WHERE id=?',[m[1]]);
 return r.length&&timingSafeEqual(Buffer.from(sha(m[2])),Buffer.from(r[0].secret_hash))?{id:r[0].id,name:r[0].name,code:r[0].code,status:r[0].status}:null;
}
export async function listDevices(){
 const [r]:any=await rawPool.query('SELECT id,name,code,status,platform,added_by,created_at,last_seen_at,last_sync_at,pending,oldest_pending FROM sync_devices ORDER BY created_at');
 return r.map((x:any)=>({id:x.id,name:x.name,code:x.code,status:x.status,platform:x.platform,addedBy:x.added_by,createdAt:x.created_at,lastSeenAt:x.last_seen_at,lastSyncAt:x.last_sync_at,pending:x.pending,oldestPending:x.oldest_pending}));
}
export async function setDevice(id:string,p:{status?:string;name?:string}){
 const name=p.name===undefined?undefined:String(p.name).replace(/\s+/g,' ').trim().slice(0,60);if(name==='')throw fail(400,'Give this computer a name.');
 if(p.status!==undefined&&!['active','removed'].includes(p.status))throw fail(400,'Unknown status');
 const [r]:any=await rawPool.query('UPDATE sync_devices SET name=COALESCE(?,name),status=COALESCE(?,status) WHERE id=?',[name??null,p.status??null,id]);
 if(!r.affectedRows)throw fail(404,'That computer is not on the list.');
}
