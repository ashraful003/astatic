// Connecting this computer to a host server, and taking it off again.
import os from 'os';
import {rawPool} from '../db/pool';
import {exclusive} from '../db/tx';
import {state,setMeta,setSecret,loadState} from './state';
import {keyPrint,dataKey,setLocking} from './vault';
import {call,hostAddress,forgetToken,LinkError,PROTOCOL} from './link';
import {startDevice,stopDevice} from './device';
import {startCapture} from './capture';
import {makeBackup} from './backup';
import {lockAll} from './locking';

const bad=(status:number,message:string,extra:any={})=>Object.assign(new Error(message),{status,extra});
export async function isFresh(){const [[r]]:any=await rawPool.query('SELECT COUNT(*) n FROM users');return !Number(r.n);}
/** clear=true: this computer's own data makes way for the host's (it is kept in a backup first) */
export async function connect(input:{url?:any;code?:any;name?:any;clear?:any}):Promise<{mode:'upload'|'fill';code:string;backup:string}>{
 if(state.role==='host')throw bad(400,'This computer is the host server, so it cannot be connected to another one.');
 if(state.role==='device')throw bad(400,`This computer is already connected to ${state.hostName||state.hostUrl}.`);
 const base=hostAddress(input.url);const name=String(input.name||'').trim();if(!name)throw bad(400,'Give this computer a name, such as “Reception”.');if(!String(input.code||'').trim())throw bad(400,'Enter the connection code.');
 const ask=async(p:string,o:any={})=>{try{return await call(p,{...o,base,anonymous:true,timeout:12_000});}catch(e:any){if(e instanceof LinkError)throw bad(e.status===403||e.status===400||e.status===429?e.status:502,e.status===404?'There is no Revere host server at this address.':e.message);throw e;}};
 const about=await ask('/about');if(about.service!=='revere-sync')throw bad(502,'There is no Revere host server at this address.');
 const fresh=await isFresh();
 if(about.empty&&fresh)throw bad(409,'The host server has no data yet, and neither does this computer. Connect the computer that has the clinic’s data first.');
 if(!about.empty&&!fresh&&input.clear!==true)throw bad(409,'The host server already has the clinic’s data, and so does this computer. If you go on, this computer takes over the host’s data. What is here now is kept in a backup first.',{needsClear:true});
 const backup=fresh?'':(await makeBackup('before-connecting')).file;
 const p=await ask('/pair',{json:{code:input.code,name,platform:`${os.type()} ${os.release()}`.slice(0,100),protocol:PROTOCOL}});
 const mode:'upload'|'fill'=p.empty?'upload':'fill';
 await exclusive(async()=>{dataKey();const c=await rawPool.getConnection();
  try{await c.beginTransaction();
   if(mode==='fill'){for(const t of ['resource_records','audit_logs','users','branches','sync_outbox','sync_outbox_parts','sync_files','sync_versions'])await c.query(`DELETE FROM ${t}`);}
   const m:Record<string,string>={device_id:p.deviceId,device_code:p.code,device_name:name.slice(0,60),host_url:base,host_id:p.hostId,host_epoch:p.epoch,host_name:p.hostName||'',clock_offset:String(Math.round(p.time-Date.now())),phase:mode,cursor:'0',need_full:'',compare:'',covered:'',refresh:'',upload_step:'',locked:'',encrypt:'on',key_print:keyPrint(),last_ok_at:String(p.time),max_clock:String(p.time)};
   for(const [k,v] of Object.entries(m))await setMeta(k,v,c);await setSecret('device_token',p.token,c);await c.commit();}
  catch(e){await c.rollback().catch(()=>{});throw e;}finally{c.release();}
  forgetToken();await loadState();startCapture();setLocking(true);
  const a=await import('../middleware/auth');a.forgetAll();});
 await startDevice();
 // what is already here is locked in the background
 if(mode==='upload')void lockAll().catch(e=>console.error('[lock]',e?.message||e));
 return {mode,code:p.code,backup};
}
/** this computer works on its own again, with the data it has. Work that was never sent stays only here */
export async function disconnect(){
 if(state.role!=='device')throw bad(400,'This computer is not connected to a host server.');
 if(state.phase==='fill')throw bad(409,'Please wait until this computer has received all data.');
 await stopDevice();
 await exclusive(async()=>{for(const k of ['device_id','device_code','device_name','device_token','host_url','host_id','host_epoch','host_name','clock_offset','phase','cursor','need_full','compare','covered','refresh','upload_step','locked'])await setMeta(k,'');
  await rawPool.query('DELETE FROM sync_outbox_parts');await rawPool.query("UPDATE sync_outbox SET state='kept',note='Not sent: this computer was disconnected' WHERE state<>'done'");await rawPool.query('DELETE FROM sync_files');
  forgetToken();await loadState();});
}
