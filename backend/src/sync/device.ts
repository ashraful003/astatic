// A device's side of sync. It runs by itself in the background and never holds up the person working:
//   say hello to the host · send what was done here, oldest first · fetch what others did · the photos · write it down
// Every step can be cut off at any point (power, internet, host) and simply goes on from there the next time: what was
// done here stays in sync_outbox until the host has answered for it, and the host counts each transaction once.
import {promises as fs} from 'fs';
import path from 'path';
import {pool,rawPool} from '../db/pool';
import {exclusive,withTx,stableId,RecState} from '../db/tx';
import {state,link,now,getMeta,setMeta} from './state';
import {fromColumn,sealBytes,unsealBytes} from './vault';
import {applyChange,eq,hashRec,Change,RecChange,SyncTx} from './merge';
import {loadParts,saveParts,pack,readUser,waiting,USER_COLS} from './capture';
import {putRecord,dropRecord,putUser,putAudit,putBranch,forgetPeople} from './rows';
import {settle} from './checks';
import {changed} from './refresh';
import {call,LinkError,PROTOCOL} from './link';
import type {Item} from './feed';
import type {TxResult} from './host';

const EVERY=Number(process.env.SYNC_EVERY_MS)||15_000,RETRIES=8,PAGE=400,CHUNK=100;
const ADMIN_ONLY=new Set(['roles','userpermissions']);
type Run={pushed:number;pulled:number;files:number;conflicts:number};
export const progress={text:'',percent:0};

// ── what waits to be sent
type Pending={n:number;id:string;tx:SyncTx};
const opened=new Map<string,SyncTx>();   // unpacked entries, so a page of changes does not unpack them again
async function pending():Promise<Pending[]>{
 const [rows]:any=await rawPool.query("SELECT n,tx_id FROM sync_outbox WHERE state IN ('pending','failed') ORDER BY n");const out:Pending[]=[];
 for(const id of opened.keys())if(!rows.some((r:any)=>r.tx_id===id))opened.delete(id);
 for(const r of rows){let tx=opened.get(r.tx_id)||null;if(!tx){tx=await loadParts(rawPool as any,r.tx_id);if(!tx)continue;if(opened.size<300)opened.set(r.tx_id,tx);}out.push({n:Number(r.n),id:r.tx_id,tx});}
 return out;
}
export async function countWaiting(){const [r]:any=await rawPool.query("SELECT COUNT(*) n FROM sync_outbox WHERE state='pending'");waiting.count=Number(r[0].n);return waiting.count;}
// a record that was sent whole already holds the changes that were waiting at that moment: they are not sent a second time
const readCovered=async():Promise<Record<string,number>>=>{try{return JSON.parse(await getMeta('covered')||'{}');}catch{return {};}};
const without=(tx:SyncTx,n:number,cov:Record<string,number>):SyncTx=>({...tx,changes:tx.changes.filter(c=>!(c.t==='r'&&c.op!=='r'&&n<=(cov[c.id]??-1)))});

// ── putting the host's changes into the local database
/** host's version of each record, with what still waits here put back on top, so nothing the person just did disappears */
export async function applyItems(items:Item[],after?:()=>Promise<void>):Promise<number>{
 const modules=new Set<string>(),people:string[]=[];let n=0;
 const order={u:0,r:1,a:2};const list=items.filter(i=>!i.same).sort((a,b)=>order[a.e]-order[b.e]);
 for(let i=0;i===0||i<list.length;i+=CHUNK){const part=list.slice(i,i+CHUNK);const last=i+CHUNK>=list.length;
  if(!part.length&&!after)break;
  await withTx({label:'sync',mode:'pull'},async()=>{
   const mine=new Map<string,RecChange[]>(),mineUsers=new Map<string,Record<string,any>>();
   if(part.some(x=>x.e!=='a'))for(const p of await pending())for(const c of p.tx.changes){if(c.t==='r')mine.set(c.id,[...(mine.get(c.id)||[]),c]);else if(c.t==='u'&&c.op==='u')mineUsers.set(c.id,{...(mineUsers.get(c.id)||{}),...Object.fromEntries(Object.entries(c.f).map(([k,d])=>[k,d.n]))});}
   const here=new Map<string,RecState>();const ids=part.filter(x=>x.e==='r').map(x=>x.id);
   if(ids.length){const [r]:any=await pool.query('SELECT id,module_key,branch_id,payload,status FROM resource_records WHERE id IN (?)',[ids]);for(const x of r)here.set(x.id,{module:x.module_key,branch:x.branch_id,status:x.status,payload:fromColumn(x.payload)});}
   for(const it of part){
    if(it.e==='a'){if(!it.del)await putAudit(it.row);n++;continue;}
    if(it.e==='u'){const had=await readUser(it.id);if(it.del||!it.row)continue;const row={...it.row,...(mineUsers.get(it.id)||{})};
     if(!had||USER_COLS.some(k=>!eq(had[k],row[k]))){await putUser(it.id,row,!had).catch((e:any)=>{if(e?.code!=='ER_DUP_ENTRY')throw e;console.error('[sync] a sign-in with the same e-mail exists here:',it.id);});people.push(it.id);n++;}continue;}
    const cur=here.get(it.id)||null;let next:RecState|null=it.del?null:{module:it.m!,branch:it.b??null,status:it.s!,payload:it.p,created:it.c,by:it.by};
    const base=next;
    if(next)for(const c of mine.get(it.id)||[]){next=applyChange(next,c,()=>'mine').next;if(!next)break;if(c.op==='u'&&base)next=await settle(c,{...next,payload:{...next.payload}},base,[],{id:'',name:'',code:'',status:''});}
    if(!next){if(cur){await dropRecord(it.id);modules.add(cur.module);n++;}continue;}
    if(cur&&hashRec(cur)===hashRec(next))continue;
    await putRecord(it.id,{...next,updated:it.u} as any,!cur);modules.add(next.module);n++;
    if(next.payload.stored&&next.module==='patientfiles')await wantFile(String(next.payload.stored));
   }
   if(last&&after)await after();
  });
  if(last)break;}
 if(people.length){forgetPeople();const {forgetUser}=await import('../middleware/auth');people.forEach(forgetUser);modules.add('users');}
 changed(modules);return n;
}

// ── sending
/** ids whose local copy has to be read again from the host; written down first, so a power cut cannot lose it */
async function refresh(run:Run){
 let want:{r:string[];u:string[]};try{want=JSON.parse(await getMeta('refresh')||'null');}catch{want=null as any;}
 if(!want?.r?.length&&!want?.u?.length)return;
 for(let i=0;i<Math.max(want.r.length,1);i+=200){const out=await call('/rows',{json:{ids:want.r.slice(i,i+200),users:i===0?want.u:[]},timeout:60_000});run.pulled+=await applyItems(out.items);}
 await setMeta('refresh','');
}
const addRefresh=async(ids:string[],users:string[],c:any)=>{if(!ids.length&&!users.length)return;let had:any={};try{had=JSON.parse(await getMeta('refresh',c)||'{}');}catch{}
 await setMeta('refresh',JSON.stringify({r:[...new Set([...(had.r||[]),...ids])],u:[...new Set([...(had.u||[]),...users])]}),c);};

async function push(run:Run){
 for(;;){
  const [rows]:any=await rawPool.query("SELECT n,tx_id,bytes,attempts FROM sync_outbox WHERE state='pending' ORDER BY n LIMIT 80");
  if(!rows.length){if(await getMeta('covered'))await setMeta('covered','');break;}
  const cov=await readCovered();const txs:SyncTx[]=[];let size=0;
  for(const r of rows){if(txs.length&&size+Number(r.bytes)>500_000)break;const tx=await loadParts(rawPool as any,r.tx_id);
   if(!tx){await rawPool.query("UPDATE sync_outbox SET state='failed',last_error='The content of this entry is missing' WHERE tx_id=?",[r.tx_id]);if(!txs.length)break;continue;}
   size+=Number(r.bytes);txs.push(without(tx,Number(r.n),cov));}
  if(!txs.length)continue;
  progress.text=`Sending ${rows.length} change${rows.length===1?'':'s'}`;
  let results:TxResult[];
  try{results=(await call('/push',{json:{txs},timeout:90_000})).results||[];}
  catch(e:any){ // the host is there but will not take this: count it against the first one, so one bad entry cannot stop the rest for ever
   if(e instanceof LinkError&&e.status>=400&&e.status!==429&&e.status!==503&&e.reason==='server')await failed(txs[0].id,e.message);throw e;}
  if(!results.length)throw new LinkError('server','The host server did not take the changes. Trying again.');
  let stop:Error|null=null;
  for(const r of results){
   if(r.state==='need'){await sendWhole(r.id,r.need||[]);break;}
   if(r.state==='error'){if(!await failed(r.id,r.note||'The host server could not save it'))stop=new LinkError('server',r.note||'The host server could not save a change. Trying again.');break;}
   const c=await rawPool.getConnection();
   try{await c.beginTransaction();await addRefresh(r.refresh||[],r.users||[],c);
    await c.query("UPDATE sync_outbox SET state='done',result=?,note=?,last_error=NULL,done_at=? WHERE tx_id=?",[r.state,r.note?String(r.note).slice(0,500):null,new Date(),r.id]);
    await c.query('DELETE FROM sync_outbox_parts WHERE tx_id=?',[r.id]);await c.commit();}
   catch(e){await c.rollback().catch(()=>{});throw e;}finally{c.release();}
   opened.delete(r.id);run.pushed++;run.conflicts+=r.conflicts||0;}
  await countWaiting();await refresh(run);if(stop)throw stop;}
}
/** one more failed try; after several it is put aside (Sync page, Error log) so the changes after it can go. true = put aside */
async function failed(id:string,why:string){
 const [r]:any=await rawPool.query('SELECT attempts FROM sync_outbox WHERE tx_id=?',[id]);const n=Number(r[0]?.attempts||0)+1;const aside=n>=RETRIES;
 await rawPool.query('UPDATE sync_outbox SET attempts=?,last_error=?,state=? WHERE tx_id=?',[n,String(why).slice(0,500),aside?'failed':'pending',id]);
 if(aside)await countWaiting();return aside;
}
/** the host does not know these records (its data was put back from an older backup, say): send them whole */
async function sendWhole(id:string,ids:string[]){
 opened.delete(id);
 await exclusive(async()=>{const tx=await loadParts(rawPool as any,id);if(!tx)return;
  const [[m]]:any=await rawPool.query('SELECT MAX(n) n FROM sync_outbox');const [rows]:any=await rawPool.query('SELECT id,module_key,branch_id,payload,status,created_at,updated_at FROM resource_records WHERE id IN (?)',[ids]);
  const asked=new Set(ids);const cov=await readCovered();const had=tx.changes.some(c=>c.t==='r'&&c.op==='r'&&asked.has(c.id));
  const changes:Change[]=[...rows.map(whole),...tx.changes.filter(c=>!(c.t==='r'&&asked.has(c.id)))];for(const r of rows)cov[r.id]=Number(m.n);
  const c=await rawPool.getConnection();
  try{await c.beginTransaction();await saveParts(c,id,pack({...tx,changes,...(had?{final:true}:{})}));await setMeta('covered',JSON.stringify(cov),c);await c.commit();}
  catch(e){await c.rollback().catch(()=>{});throw e;}finally{c.release();}});
}
const whole=(r:any):RecChange=>({t:'r',op:'r',id:r.id,m:r.module_key,b:r.branch_id,s:r.status,p:fromColumn(r.payload),c:new Date(r.created_at).toISOString(),at:+new Date(r.updated_at)+state.offset});

const auditLine=(r:any):Change=>({t:'a',row:{...r,details:fromColumn(r.details),created_at:new Date(r.created_at).toISOString()}});

// ── fetching
async function pull(run:Run){
 let full=await getMeta('need_full')==='1';
 for(;;){
  const cursor=Number(await getMeta('cursor'))||0;
  const out=await call(`/changes?since=${cursor}&limit=${PAGE}${full?'&full=1':''}`,{timeout:90_000});
  if(out.items.length||out.cursor!==cursor)run.pulled+=await applyItems(out.items,()=>setMeta('cursor',String(out.cursor),pool as any));
  if(state.phase==='fill'){progress.percent=out.last?Math.min(99,Math.round(out.cursor/out.last*100)):99;progress.text='Receiving the clinic’s data';}
  if(!out.more)break;}
 if(full)await setMeta('need_full','');
}

// ── the first time
const LABEL='first upload';
/** a new host without data: this computer brings everything the clinic has */
async function upload(run:Run){
 progress.text='Sending the clinic’s data to the host server';
 const step=JSON.parse(await getMeta('upload_step')||'{"s":"people","after":""}') as {s:string;after:string};const save=()=>setMeta('upload_step',JSON.stringify(step));
 const send=async(changes:Change[],name:string,at=now())=>{const tx:SyncTx={id:stableId(`${state.deviceId}|${name}`),at,label:LABEL,target:null,actor:null,changes};
  const r=(await call('/push',{json:{txs:[tx]},timeout:120_000})).results?.[0] as TxResult;if(!r||r.state==='error')throw new LinkError('server',r?.note||'The host server could not save the data. Trying again.');run.pushed+=changes.length;};
 if(step.s==='people'){
  const [b]:any=await rawPool.query('SELECT id,name,code,address,timezone,status FROM branches');await call('/branches',{json:{branches:b}});
  const [u]:any=await rawPool.query('SELECT id FROM users');const changes:Change[]=[];for(const x of u)changes.push({t:'u',op:'i',id:x.id,row:(await readUser(x.id))!});
  await send(changes,'users');step.s='records';step.after='';await save();}
 const [[tot]]:any=await rawPool.query('SELECT COUNT(*) n FROM resource_records');let sent=0;
 while(step.s==='records'){
  // read the page while nothing is being written, and note which waiting changes it already holds
  const page=await exclusive(async()=>{const [rows]:any=await rawPool.query('SELECT id,module_key,branch_id,payload,status,created_at,updated_at FROM resource_records WHERE id>? ORDER BY id LIMIT 200',[step.after]);
   const wait=await pending();if(rows.length&&wait.length){const ids=new Set(rows.map((r:any)=>r.id)),cov=await readCovered();let n=0;
    for(const p of wait)for(const c of p.tx.changes)if(c.t==='r'&&ids.has(c.id)){cov[c.id]=p.n;n++;}if(n)await setMeta('covered',JSON.stringify(cov));}
   return rows;});
  if(!page.length){step.s='audit';step.after='';await save();break;}
  // a page that changed since a cut-off try is a different page: its own name, so the host reads it again
  const changes=page.map(whole);let part:Change[]=[],size=0,k=0;const go=async()=>{if(part.length)await send(part,`rec|${step.after}|${k++}|${hashRec({module:'',branch:null,status:'',payload:part.map((c:any)=>hashRec({module:c.m,branch:c.b,status:c.s,payload:c.p}))})}`);part=[];size=0;};
  for(const c of changes){const z=JSON.stringify(c).length;if(size+z>4_000_000)await go();part.push(c);size+=z;}await go();
  for(const r of page)if(r.module_key==='patientfiles'){const s=fromColumn(r.payload).stored;if(s)await rawPool.query("INSERT IGNORE INTO sync_files(name,way,changed_at) VALUES(?,'up',?)",[s,new Date()]);}
  step.after=page[page.length-1].id;await save();sent+=page.length;progress.percent=Math.min(95,Math.round(sent/Math.max(1,Number(tot.n))*95));}
 while(step.s==='audit'){
  const [rows]:any=await rawPool.query('SELECT id,user_id,branch_id,action,module_key,record_id,details,created_at FROM audit_logs WHERE id>? ORDER BY id LIMIT 500',[step.after]);
  if(!rows.length){step.s='done';await save();break;}
  await send(rows.map(auditLine),`aud|${step.after}`);
  step.after=rows[rows.length-1].id;await save();}
 await call('/first-done',{json:{}});await setPhase('');await setMeta('upload_step','');
}
const setPhase=async(p:'')=>{await setMeta('phase',p);state.phase=p;progress.text='';progress.percent=0;};
/** a host that has the clinic's data: fetch all of it. Until that is finished nobody can work here */
async function fill(run:Run){
 progress.text='Receiving the clinic’s data';
 if(await getMeta('cursor')==='0'){const p=await call('/people',{timeout:60_000});await withTx({label:'sync',mode:'pull'},async()=>{for(const b of p.branches)await putBranch(b);});await applyItems(p.users);}
 await setMeta('need_full','1');await pull(run);
 const there=new Set((await fingerprints(false)).keys());await dropOthers(id=>!there.has(id));
 await setPhase('');changed(new Set(['settings','roles','dropdownoptions']));
}
async function fingerprints(hash=true){
 const all=new Map<string,[string,number]>();let after='';
 for(;;){const page:any[]=(await call(`/fingerprints?after=${after}&hash=${hash?1:0}`,{timeout:90_000})).rows;for(const [id,h,at] of page)all.set(id,[h,at]);if(page.length<1000)return all;after=page[page.length-1][0];}
}
async function localPages(each:(rows:any[])=>Promise<void>){let after='';for(;;){const [rows]:any=await rawPool.query('SELECT id,module_key,branch_id,payload,status,created_at,updated_at FROM resource_records WHERE id>? ORDER BY id LIMIT 300',[after]);if(!rows.length)return;after=rows[rows.length-1].id;await each(rows);}}
async function dropOthers(unknown:(id:string)=>boolean){await localPages(async rows=>{const bad=rows.filter(r=>unknown(r.id));if(bad.length)await withTx({label:'sync',mode:'pull'},async()=>{for(const r of bad)await dropRecord(r.id);});});}

/** the host's data was put back from a backup, or this computer's was: compare the two and bring over what is missing */
async function compare(run:Run){
 progress.text='Comparing with the host server';
 const there=await fingerprints();const gone=new Set<string>((await call('/deleted',{timeout:60_000})).ids);
 const drop:string[]=[];
 await localPages(async rows0=>{
  const send=await exclusive(async()=>{const ids=rows0.map(r=>r.id);const [rows]:any=await rawPool.query('SELECT id,module_key,branch_id,payload,status,created_at,updated_at FROM resource_records WHERE id IN (?)',[ids]);const out:any[]=[];
   for(const r of rows){const h=there.get(r.id);
    if(!h){if(gone.has(r.id)||ADMIN_ONLY.has(r.module_key))drop.push(r.id);else out.push(r);continue;}
    if(h[1]<+new Date(r.updated_at)+state.offset-1000&&!ADMIN_ONLY.has(r.module_key)&&h[0]!==hashRec({module:r.module_key,branch:r.branch_id,status:r.status,payload:fromColumn(r.payload)}))out.push(r);}
   if(out.length){const sent=new Set(out.map(r=>r.id)),cov=await readCovered();for(const p of await pending())for(const c of p.tx.changes)if(c.t==='r'&&sent.has(c.id))cov[c.id]=p.n;await setMeta('covered',JSON.stringify(cov));}
   return out;});
  if(!send.length)return;
  const changes=send.map(whole);const id=stableId(`${state.deviceId}|compare|${state.epoch}|${hashRec({module:'',branch:null,status:'',payload:changes})}`);
  const r=(await call('/push',{json:{txs:[{id,at:now(),label:'Compared after a restore',target:null,actor:null,changes} as SyncTx]},timeout:120_000})).results?.[0] as TxResult;
  if(!r||r.state==='error')throw new LinkError('server',r?.note||'The host server could not save the data. Trying again.');
  run.pushed+=changes.length;for(const x of send)if(x.module_key==='patientfiles'){const s=fromColumn(x.payload).stored;if(s)await rawPool.query("INSERT IGNORE INTO sync_files(name,way,changed_at) VALUES(?,'up',?)",[s,new Date()]);}});
 if(drop.length){const waitingFor=new Set((await pending()).flatMap(p=>p.tx.changes.flatMap(c=>c.t==='r'?[c.id]:[])));await dropOthers(id=>drop.includes(id)&&!waitingFor.has(id));}
 // the history lines: those written after the host's backup are only here
 for(let after='';;){const [ids]:any=await rawPool.query('SELECT id FROM audit_logs WHERE id>? ORDER BY id LIMIT 500',[after]);if(!ids.length)break;after=ids[ids.length-1].id;
  const miss:string[]=(await call('/missing-audits',{json:{ids:ids.map((x:any)=>x.id)},timeout:60_000})).ids;if(!miss.length)continue;
  const [rows]:any=await rawPool.query('SELECT id,user_id,branch_id,action,module_key,record_id,details,created_at FROM audit_logs WHERE id IN (?)',[miss]);
  await call('/push',{json:{txs:[{id:stableId(`${state.deviceId}|audit|${state.epoch}|${miss.join()}`),at:now(),label:'History after a restore',target:null,actor:null,changes:rows.map(auditLine)} as SyncTx]},timeout:120_000});}
 await setMeta('cursor','0');await setMeta('need_full','1');await setMeta('compare','');
}

// ── photos
const photoPath=async(name:string)=>(await import('../services/patientphotos.service')).storedPath(name);
const exists=(f:string)=>fs.access(f).then(()=>true,()=>false);
async function wantFile(name:string){const f=await photoPath(name);if(f&&!(await exists(f)))await pool.query("INSERT IGNORE INTO sync_files(name,way,changed_at) VALUES(?,'down',?)",[name,new Date()]);}
async function getFile(name:string){const f=await photoPath(name);if(!f)return null;const b:Buffer=await call(`/files?name=${encodeURIComponent(name)}`,{raw:true,timeout:60_000});
 await fs.mkdir(path.dirname(f),{recursive:true});const part=`${f}.${process.pid}.part`;const {locking}=await import('./vault');await fs.writeFile(part,locking()?sealBytes(b):b);await fs.rename(part,f);return b;}
/** a picture that has not come over yet, asked for now */
export async function fetchFile(name:string):Promise<Buffer|null>{if(state.role!=='device'||!link.online)return null;try{const b=await getFile(name);await rawPool.query('DELETE FROM sync_files WHERE name=?',[name]);return b;}catch{return null;}}
async function files(run:Run){
 const [rows]:any=await rawPool.query("SELECT name,way,attempts FROM sync_files WHERE state='pending' AND (attempts<4 OR changed_at<?) ORDER BY attempts,changed_at LIMIT 40",[new Date(Date.now()-10*60_000)]);
 for(const r of rows){
  try{
   if(r.way==='up'){const f=await photoPath(r.name);const b=f?await fs.readFile(f).catch(()=>null):null;if(b)await call(`/files?name=${encodeURIComponent(r.name)}`,{method:'PUT',bytes:unsealBytes(b),timeout:120_000});}
   else await getFile(r.name);
   await rawPool.query('DELETE FROM sync_files WHERE name=?',[r.name]);run.files++;
  }catch(e:any){if(e instanceof LinkError&&!e.status)throw e;
   await rawPool.query('UPDATE sync_files SET attempts=attempts+1,last_error=?,changed_at=?,state=IF(attempts>=200,\'failed\',\'pending\') WHERE name=?',[String(e?.message||e).slice(0,300),new Date(),r.name]);}}
}

// ── one round
let savedOk=0;
async function hello(){
 const t0=Date.now();const [[p]]:any=await rawPool.query("SELECT COUNT(*) n,MIN(made_at) old FROM sync_outbox WHERE state='pending'");
 const h=await call('/hello',{json:{protocol:PROTOCOL,pending:Number(p.n),oldestPending:p.old,cursor:Number(await getMeta('cursor'))||0},timeout:8_000});
 const offset=Math.round(h.time-(t0+Date.now())/2);if(Math.abs(offset-state.offset)>1500){state.offset=offset;await setMeta('clock_offset',String(offset));}
 for(const [k,m,v] of [['deviceName','device_name',h.name],['hostName','host_name',h.hostName]] as const)if(v&&state[k]!==v){state[k]=v;await setMeta(m,v);}
 if(state.locked){state.locked='';await setMeta('locked','');}
 state.lastOkAt=now();state.maxClock=now();
 if(Date.now()-savedOk>30_000){savedOk=Date.now();await setMeta('last_ok_at',String(state.lastOkAt));await setMeta('max_clock',String(state.maxClock));}
 // the host's data was put back from a backup since the last time
 if(state.phase===''&&(h.epoch!==state.epoch||h.last<(Number(await getMeta('cursor'))||0)))await setMeta('compare','1');
 if(h.epoch!==state.epoch){state.epoch=h.epoch;await setMeta('host_epoch',h.epoch);}
}
let running:Promise<void>|null=null,timer:NodeJS.Timeout|null=null,again=false,fails=0,lastSaid='',stopped=true;
async function round(cause:string){
 const began=Date.now();const run:Run={pushed:0,pulled:0,files:0,conflicts:0};link.triedAt=began;let error='';
 try{
  await hello();link.online=true;link.reason='';link.detail='';link.busy=true;
  if(state.phase==='fill')await fill(run);
  else{if(state.phase==='upload')await upload(run);
   else if(await getMeta('compare')==='1')await compare(run);
   await refresh(run);await push(run);await pull(run);await files(run);}
  link.okAt=Date.now();fails=0;
 }catch(e:any){
  error=String(e?.message||e);
  if(e instanceof LinkError){link.online=e.status>0&&e.status<=500&&e.reason==='server';link.reason=e.reason;
   if(e.body?.removed&&!state.locked){state.locked='removed';await setMeta('locked','removed').catch(()=>{});}}
  else{link.reason='server';console.error('[sync]',e?.code||'',error);}
  link.detail=error;fails++;}
 link.busy=false;if(!state.phase){progress.text='';progress.percent=0;}
 const told=error?`${link.reason}|${error}`:'';
 // the history holds rounds that did something, and the moments the connection went or came back
 if(run.pushed+run.pulled+run.files>0||told!==lastSaid||cause==='manual')await rawPool.query('INSERT INTO sync_runs(started_at,ms,cause,ok,pushed,pulled,files,conflicts,error) VALUES(?,?,?,?,?,?,?,?,?)',[new Date(began),Date.now()-began,cause,error?0:1,run.pushed,run.pulled,run.files,run.conflicts,error?error.slice(0,500):null]).catch(()=>{});
 lastSaid=told;
}
const plan=(ms:number)=>{if(timer)clearTimeout(timer);if(stopped)return;timer=setTimeout(()=>void syncNow('auto'),ms);timer.unref?.();};
export async function syncNow(cause='auto'):Promise<void>{
 if(state.role!=='device'||stopped)return;
 if(running){if(cause!=='manual'){again=true;return running;}await running;if(running)return running;}
 if(timer)clearTimeout(timer);
 running=round(cause).catch(e=>console.error('[sync]',e?.message||e)).finally(()=>{running=null;});await running;
 const more=again;again=false;plan(link.reason?Math.min(60_000,5_000*2**Math.min(4,fails-1)):more?500:EVERY);
}
export async function startDevice(){
 if(state.role!=='device'||!stopped)return;stopped=false;await countWaiting();
 // something was saved here: send it a moment later (several quick saves go together)
 waiting.wake=()=>{if(link.online&&!stopped){if(running)again=true;else plan(800);}};plan(200);
}
export async function stopDevice(){stopped=true;if(timer)clearTimeout(timer);await running?.catch(()=>{});link.online=false;link.okAt=0;opened.clear();}
