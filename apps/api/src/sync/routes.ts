// /api/sync. The first half is what devices ask the host; the second half is what the Sync page and the status light use.
import express,{Router,Request,Response,NextFunction} from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import {promises as fs} from 'fs';
import path from 'path';
import {pool,rawPool} from '../db/pool';
import {withTx} from '../db/tx';
import {auth} from '../middleware/auth';
import {audit} from '../services/audit.service';
import {loadAll,loadOne,saveRow,insertRow,Row} from '../services/store';
import {resourceByKey} from '../modules/registry';
import {can} from '../services/permissions';
import {state,link,getMeta,setMeta,now} from './state';
import {applyTx,firstDone,isFirst,TxResult} from './host';
import {changesSince,rowsNow,fingerprints,deletedIds,missingAudits,people} from './feed';
import {deviceOf,listDevices,makePairCode,pairDevice,setDevice} from './devices';
import {putBranch} from './rows';
import {MONEY,HostDevice,SYS} from './checks';
import {dataStamp,changed} from './refresh';
import {policy,loadPolicy,cleanPolicy,POLICY_KEY,deviceRefusal,daysLeft,NEEDS_HOST} from './policy';
import {PROTOCOL} from './link';
import {waiting} from './capture';
import {syncNow,progress,countWaiting} from './device';
import {connect,disconnect,isFresh} from './connect';
import {backupDir,listBackups,makeBackup} from './backup';
import {countUnlocked,lockAll} from './locking';
import {keyExists,keyKind,locking,recoveryKey,sealBytes,unsealBytes} from './vault';

const router=Router();export default router;
const wrap=(fn:(req:any,res:Response)=>Promise<any>)=>(req:Request,res:Response,next:NextFunction)=>{fn(req,res).catch((e:any)=>{
 if(e?.status&&e.status<600&&!res.headersSent)return res.status(e.status).json({message:e.message,...(e.extra||{})});next(e);});};
router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});

// ───────────────────────────── the host, asked by devices
const big=express.json({limit:'80mb'}),small=express.json({limit:'1mb'});
const host=(_req:Request,res:Response,next:NextFunction)=>state.role==='host'?next():void res.status(404).json({message:'This computer is not a host server.'});
const same=(req:Request,res:Response,next:NextFunction)=>Number(req.get('x-sync-protocol')||PROTOCOL)===PROTOCOL?next():void res.status(426).json({message:'This computer and the host server have different versions of the software. Update both to the same version. Work goes on here and is sent after the update.'});
type DReq=Request&{device:HostDevice};
const device=(req:any,res:Response,next:NextFunction)=>{deviceOf(req.headers.authorization).then(d=>{
 if(!d)return res.status(401).json({message:'The host server does not know this computer.'});
 if(d.status!=='active')return res.status(403).json({message:'This computer was removed from the clinic’s devices.',removed:true});
 req.device=d;next();}).catch(next);};
const H=[host,same,device];

router.get('/about',host,wrap(async(_req,res)=>{res.json({service:'revere-sync',protocol:PROTOCOL,empty:await isFresh(),hostName:await hostName()});}));
const hostName=async()=>String(process.env.SYNC_HOST_NAME||'')||'Host server';
router.post('/pair',host,same,rateLimit({windowMs:15*60*1000,limit:10,skipSuccessfulRequests:true,standardHeaders:true,legacyHeaders:false,message:{message:'Too many wrong codes. Please wait 15 minutes and try again.'}}),small,wrap(async(req,res)=>{
 const d=await pairDevice(req.body);await audit(null,null,'DEVICE_ADD','sync',null,{name:req.body.name,letter:d.code});
 res.json({...d,hostId:await getMeta('host_id'),epoch:await getMeta('host_epoch'),hostName:await hostName(),time:Date.now()});}));
router.post('/hello',...H,small,wrap(async(req:DReq,res)=>{const b=req.body||{};
 await rawPool.query('UPDATE sync_devices SET last_seen_at=?,cursor_seq=?,pending=?,oldest_pending=? WHERE id=?',[new Date(),Number(b.cursor)||0,Number(b.pending)||0,b.oldestPending?new Date(b.oldestPending):null,req.device.id]);
 const [[t]]:any=await rawPool.query('SELECT n FROM sync_counter WHERE id=1');
 res.json({time:Date.now(),epoch:await getMeta('host_epoch'),last:Number(t?.n||0),name:req.device.name,hostName:await hostName()});}));
router.post('/push',...H,big,wrap(async(req:DReq,res)=>{
 const txs=Array.isArray(req.body?.txs)?req.body.txs:[];const began=Date.now();const results:TxResult[]=[];let conflicts=0,error='';
 for(const tx of txs){
  if(!tx||!/^[0-9a-f-]{36}$/.test(String(tx.id))||!Array.isArray(tx.changes)){results.push({id:String(tx?.id||''),state:'error',conflicts:0,refresh:[],note:'The entry could not be read'});break;}
  try{const r=await applyTx(tx,req.device);results.push(r);if(!r.again)conflicts+=r.conflicts;if(r.state==='need')break;}
  catch(e:any){console.error('[sync] could not take in',tx.id,tx.label,e?.code||'',e?.message||e);error=String(e?.message||e).slice(0,300);results.push({id:tx.id,state:'error',conflicts:0,refresh:[],note:`The host server could not save it (${e?.code||'error'})`});break;}
  if(Date.now()-began>20_000)break;} // the rest comes in the next call
 const took=results.filter(r=>r.state!=='error'&&r.state!=='need').length;
 await rawPool.query('INSERT INTO sync_runs(started_at,ms,cause,device_id,ok,pushed,conflicts,error) VALUES(?,?,?,?,?,?,?,?)',[new Date(began),Date.now()-began,'device',req.device.id,error?0:1,took,conflicts,error||null]);
 await rawPool.query('UPDATE sync_devices SET last_sync_at=? WHERE id=?',[new Date(),req.device.id]);
 res.json({results});}));
router.get('/changes',...H,wrap(async(req:DReq,res)=>{const out=await changesSince(req.device,Math.max(0,Number(req.query.since)||0),Math.min(1000,Math.max(1,Number(req.query.limit)||400)),req.query.full==='1');
 if(!out.more)await rawPool.query('UPDATE sync_devices SET last_sync_at=?,cursor_seq=? WHERE id=?',[new Date(),out.cursor,req.device.id]);res.json(out);}));
const ids=(v:any)=>(Array.isArray(v)?v:[]).map(String).filter(x=>/^[0-9a-f-]{36}$/.test(x)).slice(0,500);
router.post('/rows',...H,small,wrap(async(req,res)=>{res.json({items:await rowsNow(ids(req.body?.ids),ids(req.body?.users))});}));
router.get('/people',...H,wrap(async(_req,res)=>{res.json(await people());}));
router.get('/fingerprints',...H,wrap(async(req,res)=>{res.json({rows:await fingerprints(String(req.query.after||''),1000,req.query.hash!=='0')});}));
router.post('/missing-audits',...H,small,wrap(async(req,res)=>{res.json({ids:await missingAudits(ids(req.body?.ids))});}));
router.get('/deleted',...H,wrap(async(_req,res)=>{res.json({ids:await deletedIds()});}));
router.post('/branches',...H,small,wrap(async(req:DReq,res)=>{if(!await isFirst(req.device))return res.status(403).json({message:'The host server already has the clinic’s data.'});
 for(const b of (req.body?.branches||[]).slice(0,500))await putBranch(b);res.json({ok:true});}));
router.post('/first-done',...H,small,wrap(async(req:DReq,res)=>{if(await isFirst(req.device)){await firstDone(req.device.id);changed(new Set(['settings','roles','dropdownoptions']));}res.json({ok:true});}));
const filePath=async(req:Request)=>{const {storedPath}=await import('../services/patientphotos.service');const f=storedPath(req.query.name);if(!f)throw Object.assign(new Error('Unknown file name'),{status:400});return f;};
router.get('/files',...H,wrap(async(req,res)=>{const b=await fs.readFile(await filePath(req)).catch(()=>null);if(!b)return res.status(404).json({message:'The host server does not have this picture yet.'});
 res.set('Content-Type','application/octet-stream').end(unsealBytes(b));}));
router.put('/files',...H,express.raw({type:()=>true,limit:'20mb'}),wrap(async(req,res)=>{const {imageTypeOf}=await import('../services/patientphotos.service');const f=await filePath(req);
 if(!Buffer.isBuffer(req.body)||!imageTypeOf(req.body))return res.status(400).json({message:'This is not a picture.'});
 await fs.mkdir(path.dirname(f),{recursive:true});const part=`${f}.${Date.now()}.part`;await fs.writeFile(part,locking()?sealBytes(req.body):req.body);await fs.rename(part,f);res.json({ok:true});}));

// ───────────────────────────── this computer, asked by its own pages
router.use(small);
const ADMINS=['super_admin','clinic_admin'],LEADS=[...ADMINS,'branch_manager'];
const role=(list:string[])=>(req:any,res:Response,next:NextFunction)=>list.includes(req.user?.role)?next():void res.status(403).json({message:'Only an admin can do this.'});
const failedCount=async()=>{const [[r]]:any=await rawPool.query("SELECT COUNT(*) n FROM sync_outbox WHERE state='failed'");return Number(r.n);};
const openConflicts=async()=>{const [[r]]:any=await rawPool.query("SELECT COUNT(*) n FROM resource_records WHERE module_key='syncconflicts' AND status='open'");return Number(r.n);};

/** for the sign-in page: nothing about the clinic's data */
router.get('/public',wrap(async(_req,res)=>{res.json({role:state.role,fresh:state.role==='off'&&await isFresh().catch(()=>false),phase:state.phase,progress:state.phase?{...progress}:null,refused:deviceRefusal(),online:link.online,hostName:state.hostName,detail:state.phase?link.detail:''});}));
let counted={at:0,failed:0,conflicts:0};
router.get('/status',auth,wrap(async(req,res)=>{
 if(Date.now()-counted.at>4000)counted={at:Date.now(),failed:await failedCount(),conflicts:LEADS.includes(req.user.role)||state.role!=='off'?await openConflicts():0};
 res.json({role:state.role,online:state.role==='device'?link.online:true,busy:link.busy,reason:link.reason,detail:link.detail,lastSync:state.lastOkAt?new Date(state.role==='device'?Math.max(link.okAt,state.lastOkAt-state.offset):state.lastOkAt).toISOString():null,
  pending:waiting.count,failed:counted.failed,conflicts:counted.conflicts,phase:state.phase,progress:state.phase?{...progress}:null,hostName:state.hostName,deviceName:state.deviceName,code:state.code,
  daysLeft:state.role==='device'&&!link.online?daysLeft():null,warnDays:policy.warnDays,stamp:dataStamp(),lead:LEADS.includes(req.user.role)});}));
router.post('/now',auth,wrap(async(_req,res)=>{
 if(state.role!=='device')return res.json({ok:true});
 await Promise.race([syncNow('manual'),new Promise(r=>setTimeout(r,25_000))]);counted.at=0;
 res.json({ok:!link.reason,busy:link.busy,message:link.busy?'Still syncing. It goes on in the background.':link.reason?link.detail:'Everything is up to date.'});}));

const page=(v:any)=>Math.min(10_000,Math.max(0,Math.floor(Number(v)||0)));
router.get('/history',auth,role(LEADS),wrap(async(req,res)=>{const skip=page(req.query.skip);
 const [runs]:any=await rawPool.query(`SELECT r.id,r.started_at at,r.ms,r.cause,r.ok,r.pushed,r.pulled,r.files,r.conflicts,r.error,d.name device FROM sync_runs r LEFT JOIN sync_devices d ON d.id=r.device_id ORDER BY r.id DESC LIMIT 50 OFFSET ${skip}`);
 res.json({runs});}));
router.get('/changes-list',auth,role(LEADS),wrap(async(req,res)=>{const skip=page(req.query.skip);const only=String(req.query.state||'');
 if(state.role==='host'){const [rows]:any=await rawPool.query(`SELECT a.tx_id id,a.label,a.actor_name who,a.made_at at,a.applied_at doneAt,a.state result,a.conflicts,d.name device FROM sync_applied a LEFT JOIN sync_devices d ON d.id=a.device_id ORDER BY a.applied_at DESC LIMIT 50 OFFSET ${skip}`);return res.json({rows});}
 const [rows]:any=await rawPool.query(`SELECT tx_id id,label,actor_name who,made_at at,done_at doneAt,state,result,note,attempts,last_error error FROM sync_outbox ${only==='pending'?"WHERE state='pending'":only==='failed'?"WHERE state='failed'":''} ORDER BY n DESC LIMIT 50 OFFSET ${skip}`);res.json({rows});}));
router.get('/log',auth,role(LEADS),wrap(async(_req,res)=>{
 const [failed]:any=await rawPool.query("SELECT tx_id id,label,actor_name who,made_at at,state,attempts,last_error error FROM sync_outbox WHERE state='failed' OR (state='pending' AND attempts>0) ORDER BY n DESC LIMIT 100");
 const [files]:any=await rawPool.query("SELECT name,way,state,attempts,last_error error,changed_at at FROM sync_files WHERE state='failed' OR attempts>2 ORDER BY changed_at DESC LIMIT 50");
 const [runs]:any=await rawPool.query('SELECT r.id,r.started_at at,r.cause,r.error,d.name device FROM sync_runs r LEFT JOIN sync_devices d ON d.id=r.device_id WHERE r.ok=0 ORDER BY r.id DESC LIMIT 100');
 res.json({failed,files:files.map((f:any)=>({...f,name:String(f.name).split('/').pop()})),runs,backupError:await getMeta('backup_error')});}));
router.post('/retry',auth,role(LEADS),wrap(async(req,res)=>{const id=String(req.body?.id||'');
 await rawPool.query(`UPDATE sync_outbox SET state='pending',attempts=0 WHERE state='failed'${id?' AND tx_id=?':''}`,id?[id]:[]);await rawPool.query("UPDATE sync_files SET state='pending',attempts=0 WHERE state='failed'");
 await countWaiting();counted.at=0;await audit(req.user.id,req.user.branchId,'SYNC_RETRY','sync',null,{id:id||'all'});void syncNow('manual');res.json({ok:true});}));

// ── conflicts
const shape=(r:Row)=>{const {data,...p}=r.payload;return {id:r.id,status:r.status,...p,hasData:!!data,canUseOther:usable(r)};};
/** the other value can be put in with one click only where it is a plain field; money and stock go through their own screens */
const usable=(r:Row)=>r.payload.kind==='field'&&r.status==='open'&&!MONEY.has(r.payload.module)&&!/[.[]/.test(String(r.payload.field))&&r.payload.field!=='status'&&!!resourceByKey(r.payload.module);
router.get('/conflicts',auth,role(LEADS),wrap(async(req,res)=>{const all=await loadAll('syncconflicts',SYS);const want=req.query.show==='all'?all:all.filter(r=>r.status==='open');
 res.json({rows:want.sort((a,b)=>String(b.payload.at).localeCompare(String(a.payload.at))).slice(0,300).map(shape),open:all.filter(r=>r.status==='open').length,total:all.length});}));
router.get('/conflicts/:id',auth,role(LEADS),wrap(async(req,res)=>{const r=await loadOne('syncconflicts',String(req.params.id),SYS);if(!r)return res.status(404).json({message:'Not found'});res.json({...shape(r),data:r.payload.data??null});}));
router.post('/conflicts/:id',auth,role(LEADS),wrap(async(req,res)=>{const use=req.body?.use==='other';
 const out=await withTx({label:use?'Conflict: use the other value':'Conflict: checked',actor:{id:req.user.id,name:req.user.name,email:req.user.email,role:req.user.role}},async()=>{
  const r=await loadOne('syncconflicts',String(req.params.id),SYS);if(!r)throw Object.assign(new Error('Not found'),{status:404});
  if(r.status!=='open')throw Object.assign(new Error('Someone has already settled this one.'),{status:409});
  if(use){if(!usable(r))throw Object.assign(new Error('Please change this one on its own screen.'),{status:400});
   if(!(await can(req.user.role,r.payload.module,'edit')))throw Object.assign(new Error('Your role cannot change this record.'),{status:403});
   const row=await loadOne(r.payload.module,r.payload.recordId,req.user);if(!row)throw Object.assign(new Error('The record is not there any more.'),{status:404});
   const {patchRow}=await import('../services/hooks.service');await patchRow(row,{[r.payload.field]:r.payload.other??null},req.user,['Sync conflict settled',`${r.payload.field}: the other value was chosen`]);}
  r.status='resolved';Object.assign(r.payload,{settled:use?'other':'kept',settledBy:req.user.name||req.user.email,settledAt:new Date().toISOString()});await saveRow(r,req.user);return shape(r);});
 counted.at=0;await audit(req.user.id,req.user.branchId,'SYNC_CONFLICT','sync',out.id,{use:use?'other':'kept',title:(out as any).title});res.json(out);}));

// ── rules for working offline
router.get('/policy',auth,role(ADMINS),wrap(async(_req,res)=>{res.json(await loadPolicy());}));
router.put('/policy',auth,role(ADMINS),wrap(async(req,res)=>{
 if(state.role==='device'&&!link.online)return res.status(409).json({message:NEEDS_HOST});
 const p=cleanPolicy(req.body);const had=(await loadAll('settings',SYS)).find(r=>r.payload.key===POLICY_KEY);
 if(had){had.payload.value=JSON.stringify(p);await saveRow(had,req.user);}else await insertRow('settings',{key:POLICY_KEY,value:JSON.stringify(p),group:'security',description:'Working offline: days, warning and session length',status:'active'},'active',req.user);
 await audit(req.user.id,req.user.branchId,'OFFLINE_POLICY','sync',null,p);res.json(await loadPolicy());}));

// ── devices (on the host)
router.get('/devices',auth,role(ADMINS),host,wrap(async(_req,res)=>{res.json({devices:await listDevices()});}));
router.post('/devices/code',auth,role(ADMINS),host,wrap(async(req,res)=>{const c=await makePairCode(req.user.name||req.user.email);await audit(req.user.id,req.user.branchId,'DEVICE_CODE','sync',null,{});res.json(c);}));
router.patch('/devices/:id',auth,role(ADMINS),host,wrap(async(req,res)=>{const p={...(req.body?.name!==undefined?{name:req.body.name}:{}),...(req.body?.status!==undefined?{status:req.body.status}:{})};
 await setDevice(String(req.params.id),p);await audit(req.user.id,req.user.branchId,'DEVICE_CHANGE','sync',String(req.params.id),p);res.json({devices:await listDevices()});}));

// ── connecting this computer. A computer without any data has no sign-ins yet, so there the code is enough
const mayConnect=(req:any,res:Response,next:NextFunction)=>{if(state.role!=='off')return auth(req,res,()=>role(ADMINS)(req,res,next));isFresh().then(f=>f?next():auth(req,res,()=>role(ADMINS)(req,res,next))).catch(next);};
router.post('/connect',rateLimit({windowMs:15*60*1000,limit:20,standardHeaders:true,legacyHeaders:false,message:{message:'Too many tries. Please wait 15 minutes.'}}),mayConnect,wrap(async(req,res)=>{const r=await connect(req.body||{});await countWaiting();res.json(r);}));
router.post('/disconnect',auth,role(ADMINS),wrap(async(req,res)=>{const n=await countWaiting()+await failedCount();if(n&&req.body?.sure!==true)return res.status(409).json({message:`${n} change${n===1?' has':'s have'} not been sent to the host server yet. If you go on, ${n===1?'it stays':'they stay'} only on this computer.`,needsSure:true});
 await audit(req.user.id,req.user.branchId,'DEVICE_DISCONNECT','sync',null,{host:state.hostName});await disconnect();res.json({ok:true});}));

// ── protection and backups
router.get('/safety',auth,role(ADMINS),wrap(async(_req,res)=>{const list=await listBackups();
 res.json({locked:locking(),unlocked:locking()?await countUnlocked():0,key:keyExists()?keyKind():'',recoverySaved:await getMeta('recovery_saved'),backups:list.slice(0,60),folder:backupDir(),ownFolder:!!process.env.BACKUP_DIR,backupError:await getMeta('backup_error')});}));
router.post('/safety/backup',auth,role(ADMINS),wrap(async(req,res)=>{const b=await makeBackup('by-hand');await audit(req.user.id,req.user.branchId,'BACKUP','sync',null,{file:b.file,rows:b.rows});res.json(b);}));
const again=rateLimit({windowMs:15*60*1000,limit:8,skipSuccessfulRequests:true,standardHeaders:true,legacyHeaders:false,message:{message:'Too many wrong passwords. Please wait 15 minutes.'}});
const password=async(req:any)=>{const [r]:any=await pool.query('SELECT password_hash FROM users WHERE id=?',[req.user.id]);if(!r.length||!(await bcrypt.compare(String(req.body?.password||''),r[0].password_hash)))throw Object.assign(new Error('That is not your password.'),{status:403});};
router.post('/safety/recovery-key',auth,role(ADMINS),again,wrap(async(req,res)=>{await password(req);await audit(req.user.id,req.user.branchId,'RECOVERY_KEY_SHOWN','sync',null,{});res.json({key:recoveryKey()});}));
router.post('/safety/recovery-saved',auth,role(ADMINS),wrap(async(req,res)=>{await setMeta('recovery_saved',`${req.user.name||req.user.email}|${new Date(now()).toISOString()}`);res.json({ok:true});}));
router.post('/safety/lock',auth,role(ADMINS),again,wrap(async(req,res)=>{await password(req);
 if(!await getMeta('recovery_saved'))return res.status(409).json({message:'Save the recovery key first. Without it, locked data is lost if this computer breaks.'});
 await makeBackup('before-locking');await audit(req.user.id,req.user.branchId,'DATA_LOCK','sync',null,{});const n=await lockAll(true);res.json({ok:true,changed:n});}));
