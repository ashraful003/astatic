// Backups. Every few hours the whole database is written to one locked file in storage/backups, read back to be sure it is
// good, and old ones are tidied away. The photos are copied next to it. The file opens with the clinic's data key (or the
// recovery key an admin has written down), so a stolen backup is worth nothing.
//
// File: "RVBK1\n", one line of plain JSON about it, then the sealed part: gzipped lines of JSON, one per row.
import fs from 'fs';
import {promises as fsp} from 'fs';
import path from 'path';
import {createCipheriv,createDecipheriv,randomBytes} from 'crypto';
import {createGzip,createGunzip} from 'zlib';
import {createInterface} from 'readline';
import {Readable,Transform} from 'stream';
import {pipeline} from 'stream/promises';
import type {PoolConnection} from 'mysql2/promise';
import {rawPool} from '../db/pool';
import {storageDir,dataKey,keyPrint,seal,unseal,isSealed,sealBytes,unsealBytes,isSealedBytes} from './vault';
import {state,setMeta,getMeta} from './state';

const MARK='RVBK1\n';
// api_requests are answers kept for two days; revoked sign-outs expire by themselves: neither is worth keeping
const SKIP=new Set(['api_requests','revoked_tokens']);
export const backupDir=()=>path.resolve(process.env.BACKUP_DIR||path.join(storageDir(),'backups'));
const EVERY_H=Number(process.env.BACKUP_EVERY_HOURS)||6;
export type BackupInfo={file:string;at:string;why:string;bytes:number;rows:number;key:string;app?:string};

async function*rowsOf(c:PoolConnection,count:{n:number;tables:Record<string,number>}){
 const [ts]:any=await c.query("SELECT TABLE_NAME t FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");
 for(const {t} of ts.sort((a:any,b:any)=>a.t<b.t?-1:1)){if(SKIP.has(t))continue;
  const [cs]:any=await c.query('SELECT COLUMN_NAME c,COLUMN_KEY k,DATA_TYPE d FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? ORDER BY ORDINAL_POSITION',[t]);const cols=cs.map((x:any)=>x.c),key=cs.filter((x:any)=>x.k==='PRI').map((x:any)=>`\`${x.c}\``).join(',')||'1';
  // times and JSON exactly as MySQL keeps them, not as this program would read them
  const plain=new Set(cs.filter((x:any)=>/date|time|text|json|char/.test(x.d)).map((x:any)=>x.c));const asText=(f:any,next:any)=>plain.has(f.name)?f.string('utf8'):next();
  yield JSON.stringify({t,cols})+'\n';count.tables[t]=0;
  for(let at=0;;at+=500){const [rows]:any=await c.query({sql:`SELECT ${cols.map((x:string)=>`\`${x}\``).join(',')} FROM \`${t}\` ORDER BY ${key} LIMIT 500 OFFSET ${at}`,rowsAsArray:true,typeCast:asText} as any);
   for(const r of rows){yield JSON.stringify(r.map((v:any)=>Buffer.isBuffer(v)?{b:v.toString('base64')}:v))+'\n';count.n++;count.tables[t]++;}
   if(rows.length<500)break;}}
 yield JSON.stringify({end:count.n,tables:count.tables})+'\n';
}
let busy:Promise<BackupInfo>|null=null;
export function makeBackup(why='auto'):Promise<BackupInfo>{if(!busy)busy=write(why).finally(()=>{busy=null;});return busy;}
async function write(why:string):Promise<BackupInfo>{
 const dir=backupDir();await fsp.mkdir(dir,{recursive:true});const at=new Date().toISOString();
 const name=`revere-${at.slice(0,19).replace(/:/g,'-')}-${why.replace(/[^a-z0-9]+/gi,'-').toLowerCase()}.rvbk`,full=path.join(dir,name),part=`${full}.part`;
 const c=await rawPool.getConnection();const count={n:0,tables:{} as Record<string,number>};
 try{
  await c.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');await c.query('START TRANSACTION WITH CONSISTENT SNAPSHOT');
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',dataKey(),iv);
  const out=fs.createWriteStream(part,{flags:'w'});out.write(MARK+JSON.stringify({at,why,key:keyPrint(),role:state.role,iv:iv.toString('base64')})+'\n');
  // the seal (16 bytes) goes at the very end: without it the file does not open, so half a file is never mistaken for a backup
  const tail=new Transform({transform(b,_e,cb){cb(null,b);},flush(cb){this.push(cipher.getAuthTag());cb();}});
  await pipeline(Readable.from(rowsOf(c,count)),createGzip({level:6}),cipher,tail,out);
  await c.query('COMMIT');
 }catch(e){await fsp.unlink(part).catch(()=>{});c.destroy();throw e;}
 c.release();
 const h=await fsp.open(part,'r+');await h.sync();await h.close();
 const seen=await readBackup(part);if(seen.rows!==count.n){await fsp.unlink(part).catch(()=>{});throw new Error(`The backup could not be read back (${seen.rows} of ${count.n} rows).`);}
 await fsp.rename(part,full);await copyPhotos(dir);await tidy(dir);
 const info={file:name,at,why,bytes:(await fsp.stat(full)).size,rows:count.n,key:keyPrint()};
 await setMeta('last_backup',JSON.stringify(info));await setMeta('backup_error','');return info;
}
async function headOf(file:string):Promise<{head:any;from:number;size:number}>{
 const h=await fsp.open(file,'r');try{const b=Buffer.alloc(4096);const {bytesRead}=await h.read(b,0,4096,0);const s=b.toString('utf8',0,bytesRead);
  if(!s.startsWith(MARK))throw new Error('This is not a Revere backup file.');const end=b.indexOf(10,MARK.length);
  return {head:JSON.parse(s.slice(MARK.length,s.indexOf('\n',MARK.length))),from:end+1,size:(await h.stat()).size};}finally{await h.close();}
}
/** read a backup from start to end, checking it; each table and row goes to `on` */
export async function readBackup(file:string,key=dataKey(),on?:(table:string,cols:string[],row:any[])=>Promise<void>):Promise<{rows:number;tables:Record<string,number>;head:any}>{
 const {head,from,size}=await headOf(file);
 if(head.key!==keyPrint(key))throw Object.assign(new Error('This backup was made with another key. Give the recovery key that belongs to it.'),{code:'OTHER_KEY'});
 if(size<from+16)throw new Error('The backup file is damaged (cut off).');
 const h=await fsp.open(file,'r');const tag=Buffer.alloc(16);await h.read(tag,0,16,size-16);await h.close();
 const d=createDecipheriv('aes-256-gcm',key,Buffer.from(head.iv,'base64'));d.setAuthTag(tag);
 let t='',cols:string[]=[],n=0,end:any=null;const tables:Record<string,number>={};
 const lines=new Transform({transform(b,_e,cb){cb(null,b);}});
 const flow=pipeline(fs.createReadStream(file,{start:from,end:size-17}),d,createGunzip(),lines);flow.catch(()=>{});
 try{
  for await(const line of createInterface({input:lines,crlfDelay:Infinity})){if(!line)continue;const v=JSON.parse(line);
   if(Array.isArray(v)){n++;tables[t]++;if(on)await on(t,cols,v.map(x=>x&&typeof x==='object'&&'b' in x?Buffer.from(x.b,'base64'):x));}
   else if(v.t){t=v.t;cols=v.cols;tables[t]=0;}else if('end' in v)end=v;}
  await flow;
 }catch(e:any){throw new Error(`The backup file is damaged and cannot be used (${e?.message||e}).`);}
 if(!end||end.end!==n)throw new Error('The backup file is damaged (the end is missing).');
 return {rows:n,tables,head};
}

/** the photos are never changed once taken, so only new ones are copied */
async function copyPhotos(dir:string){
 const {photoRoot}=await import('../services/patientphotos.service');const root=photoRoot(),to=path.join(dir,'photos');
 for(const d of await fsp.readdir(root,{withFileTypes:true}).catch(()=>[] as fs.Dirent[])){if(!d.isDirectory())continue;await fsp.mkdir(path.join(to,d.name),{recursive:true});
  const had=new Set(await fsp.readdir(path.join(to,d.name)));
  for(const f of await fsp.readdir(path.join(root,d.name))){if(had.has(f)||f.endsWith('.part'))continue;const b=await fsp.readFile(path.join(root,d.name,f));const x=path.join(to,d.name,f);await fsp.writeFile(`${x}.part`,isSealedBytes(b)?b:sealBytes(b));await fsp.rename(`${x}.part`,x);}}
}
export async function listBackups():Promise<BackupInfo[]>{
 const dir=backupDir();const out:BackupInfo[]=[];
 for(const f of await fsp.readdir(dir).catch(()=>[] as string[])){if(!f.endsWith('.rvbk'))continue;try{const {head,size}=await headOf(path.join(dir,f));out.push({file:f,at:head.at,why:head.why,bytes:size,rows:0,key:head.key});}catch{}}
 return out.sort((a,b)=>b.at.localeCompare(a.at));
}
/** keep: everything of the last 2 days, one a day for 30 days, one a week for half a year */
async function tidy(dir:string){
 const seen=new Set<string>();const nowMs=Date.now();
 for(const b of await listBackups()){const age=(nowMs-Date.parse(b.at))/864e5;if(age<2)continue;
  const slot=age<30?b.at.slice(0,10):age<183?`w${Math.floor(Date.parse(b.at)/(7*864e5))}`:'';
  if(slot&&!seen.has(slot)){seen.add(slot);continue;}
  await fsp.unlink(path.join(dir,b.file)).catch(()=>{});}
 for(const f of await fsp.readdir(dir))if(f.endsWith('.part')&&nowMs-(await fsp.stat(path.join(dir,f))).mtimeMs>864e5)await fsp.unlink(path.join(dir,f)).catch(()=>{});
}

const locked:(x:any)=>boolean=isSealed;
const reseal=(v:any,from:Buffer,to:Buffer)=>{
 if(typeof v==='string'){const s:string=v;if(locked(s))return seal(unseal(s,from),to);if(s.startsWith('"enc')){const x=JSON.parse(s);if(locked(x))return JSON.stringify(seal(unseal(x,from),to));}return s;}
 return Buffer.isBuffer(v)&&isSealedBytes(v)?sealBytes(unsealBytes(v,from),to):v;
};
/** put a backup back. It is read to the end first, the present data is saved first, and it goes in as one change: if
 *  anything fails, everything stays as it was */
export async function restoreBackup(file:string,key=dataKey(),say:(s:string)=>void=()=>{}):Promise<{rows:number;safety:string}>{
 say('Checking the backup');const seen=await readBackup(file,key);
 say('Saving the present data first');const safety=await makeBackup('before-restore');
 const c=await rawPool.getConnection();const own=dataKey();const swap=!own.equals(key);
 try{
  await c.query('SET FOREIGN_KEY_CHECKS=0');await c.beginTransaction();
  const [ts]:any=await c.query("SELECT TABLE_NAME t FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");const here=new Set<string>(ts.map((x:any)=>x.t));
  const colsHere=new Map<string,Set<string>>();for(const t of Object.keys(seen.tables)){if(!here.has(t))continue;const [cs]:any=await c.query('SELECT COLUMN_NAME c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?',[t]);colsHere.set(t,new Set(cs.map((x:any)=>x.c)));await c.query(`DELETE FROM \`${t}\``);}
  if(here.has('api_requests'))await c.query('DELETE FROM api_requests');
  say(`Putting back ${seen.rows} rows`);
  let table='',use:number[]=[],names='',batch:any[][]=[],size=0;
  const flush=async()=>{if(batch.length)await c.query(`INSERT INTO \`${table}\`(${names}) VALUES ?`,[batch]);batch=[];size=0;};
  await readBackup(file,key,async(t,cols,row)=>{
   if(t!==table){await flush();table=t;const ok=colsHere.get(t);use=ok?cols.map((x,i)=>ok.has(x)?i:-1).filter(i=>i>=0):[];names=use.map(i=>`\`${cols[i]}\``).join(',');}
   if(!use.length)return;const v=use.map(i=>swap?reseal(row[i],key,own):row[i]);batch.push(v);size+=v.reduce((s,x)=>s+(typeof x==='string'||Buffer.isBuffer(x)?x.length:8),0);
   if(batch.length>=200||size>300_000)await flush();});
  await flush();
  await afterRestore(c);
  await c.commit();await c.query('SET FOREIGN_KEY_CHECKS=1');
 }catch(e){await c.rollback().catch(()=>{});c.destroy();throw e;}
 c.release();
 say('Photos');const from=path.join(path.dirname(file),'photos');const {photoRoot}=await import('../services/patientphotos.service');
 for(const d of await fsp.readdir(from).catch(()=>[] as string[]))for(const f of await fsp.readdir(path.join(from,d)).catch(()=>[] as string[])){const to=path.join(photoRoot(),d,f);
  if(f.endsWith('.part')||fs.existsSync(to))continue;await fsp.mkdir(path.dirname(to),{recursive:true});const b=unsealBytes(await fsp.readFile(path.join(from,d,f)),key);const lock=await getMeta('encrypt')==='on'||!!await getMeta('device_id');await fsp.writeFile(to,lock?sealBytes(b):b);}
 return {rows:seen.rows,safety:safety.file};
}
/** so sync goes on from the older data without a gap or a number used twice */
async function afterRestore(c:PoolConnection){
 const q={query:(s:string,p?:any[])=>c.query(s,p) as Promise<any>};const {skipNumbers}=await import('./numbers');const {randomUUID}=await import('crypto');
 if(await getMeta('device_id',q)){await setMeta('compare','1',q);await skipNumbers(q);}
 else await setMeta('host_epoch',randomUUID(),q); // every device sees this and compares itself with the host
}

/** keeps a fresh backup without anyone thinking of it */
export function startBackups(){
 const run=async()=>{try{const last=JSON.parse(await getMeta('last_backup')||'null');if(last&&Date.now()-Date.parse(last.at)<EVERY_H*36e5-6e4)return;
  if(state.phase==='fill')return;const [[u]]:any=await rawPool.query('SELECT COUNT(*) n FROM users');if(!Number(u.n))return;
  const b=await makeBackup('auto');console.log(`[backup] ${b.file} (${b.rows} rows)`);}
  catch(e:any){console.error('[backup] failed:',e?.message||e);await setMeta('backup_error',`${new Date().toISOString()}|${String(e?.message||e).slice(0,300)}`).catch(()=>{});}};
 setTimeout(run,45_000).unref();setInterval(run,20*60_000).unref();
}
