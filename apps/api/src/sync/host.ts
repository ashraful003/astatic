// The host server takes in what the devices did: one transaction at a time, each one only once, put together with what
// has happened since (merge.ts for the values, checks.ts for the rules).
//
// What must never go wrong is stock and money:
//  * a step that can only happen once (verify a payment, process a refund, dispatch a transfer, receive an order) and that
//    two devices both did, counts once. The second one is taken back on the device that sent it, and written down.
//  * goods sold or money taken by two devices really left the shelf and really came in, so both stay. If that leaves
//    stock below zero or an invoice overpaid, the numbers say so and staff are told to check.
import {randomBytes} from 'crypto';
import {pool} from '../db/pool';
import {withTx,txStore,RecState} from '../db/tx';
import {getMeta,setMeta} from './state';
import {applyChange,eq,hashRec,titleOf,RecChange,SyncTx,UserChange} from './merge';
import {readUser,trackAfter,trackBefore,trackNewUser,trackUser,trackAudit,USER_COLS} from './capture';
import {putRecord,dropRecord,putUser,putAudit,forgetPeople} from './rows';
import {loadAll,insertRow,NATURAL,Row} from '../services/store';
import {resourceByKey} from '../modules/registry';
import {changed} from './refresh';
import {Drop,HostDevice,ISSUED,MONEY,Problem,SYS,byWhom,clashOf,describe,label,look,lc,notAllowed,onlyOnce,same,settle,where,words} from './checks';

/** refresh: records the device has to read again from here, because its own copy is not what the host kept */
export type TxResult={id:string;state:'applied'|'dropped'|'held'|'need'|'error';again?:boolean;note?:string;conflicts:number;refresh:string[];users?:string[];need?:string[]};
const ADMIN_ONLY=new Set(['roles','userpermissions']);
const SELF_COLS=['preferences','password_hash','mfa_secret','mfa_enabled','must_change_password','token_epoch'];
const QUIET=new Set(['notifications','tasks','automationruns','dropdownoptions','reportviews']); // the same event makes the same one on every device
class Need extends Error{constructor(public ids:string[]){super('need');}}

export async function applyTx(tx:SyncTx,dev:HostDevice):Promise<TxResult>{
 const done=await stored(tx,dev);if(done)return done;
 const at=Math.min(Number(tx.at)||Date.now(),Date.now()+60_000);
 const run=(drop:Drop|null)=>withTx({id:tx.id,label:tx.label,mode:'host-apply',origin:dev.id,at,actor:tx.actor},()=>drop?refuse({...tx,at},dev,drop):take({...tx,at},dev));
 try{const r=await run(null);if(!r.again)changed(new Set(tx.changes.flatMap(c=>c.t==='r'?[c.m]:c.t==='u'?['users']:[])));return r;}
 catch(e:any){
  if(e instanceof Need)return {id:tx.id,state:'need',conflicts:0,refresh:[],need:e.ids};
  if(e instanceof Drop){const r=await run(e);changed(new Set(['syncconflicts','notifications']));return r;}
  throw e;}
}
async function stored(tx:SyncTx,dev:HostDevice):Promise<TxResult|null>{
 const [r]:any=await pool.query('SELECT device_id,result FROM sync_applied WHERE tx_id=?',[tx.id]);if(!r.length)return null;
 // the same daily check done by two devices: once is enough, and this one reads the result
 if(r[0].device_id!==dev.id)return {id:tx.id,state:'applied',again:true,conflicts:0,refresh:tx.changes.flatMap(c=>c.t==='r'?[c.id]:[])};
 return {...JSON.parse(r[0].result),again:true};
}
async function finish(tx:SyncTx,dev:HostDevice,r:TxResult):Promise<TxResult>{
 await pool.query('INSERT INTO sync_applied(tx_id,device_id,label,actor_name,state,conflicts,result,made_at,applied_at) VALUES(?,?,?,?,?,?,?,?,?)',
  [tx.id,dev.id,String(tx.label||'').slice(0,160),byWhom(tx).slice(0,190),r.state,r.conflicts,JSON.stringify(r),new Date(tx.at),new Date()]);
 return r;
}
/** the transaction is not taken in: nothing of it counts, but what it was stays written down, with its audit lines */
async function refuse(tx:SyncTx,dev:HostDevice,d:Drop):Promise<TxResult>{
 const again=await stored(tx,dev);if(again)return again;
 for(const c of tx.changes)if(c.t==='a')await audit({...c.row,details:{...(c.row.details||{}),notApplied:d.p.title}});
 const n=await report([{...d.p,...(d.held||d.p.severity==='high'?{data:clip(tx.changes.filter(c=>c.t!=='a'))}:{})}],tx,dev);
 return finish(tx,dev,{id:tx.id,state:d.held?'held':'dropped',note:d.p.title.slice(0,300),conflicts:n,refresh:tx.changes.flatMap(c=>c.t==='r'?[c.id]:[]),users:tx.changes.flatMap(c=>c.t==='u'?[c.id]:[])});
}
const clip=(v:any)=>{const s=JSON.stringify(v);return s.length>300_000?{note:'Too large to keep here',size:s.length}:v;};
async function audit(row:any){await putAudit(row);trackAudit(row);}

const cur=async(id:string):Promise<RecState|null>=>{await trackBefore(id);return txStore.getStore()!.recs.get(id)?.after||null;};
async function save(id:string,next:RecState&{updated?:string},isNew:boolean){await putRecord(id,next,isNew);trackAfter(id,next);}
const exact=(id:string)=>txStore.getStore()!.clean.add(id);   // the device has exactly this already
async function fieldTimes(ids:string[]){const m=new Map<string,Record<string,number>>();if(!ids.length)return m;
 const [r]:any=await pool.query("SELECT record_id,field_times FROM sync_versions WHERE entity='record' AND record_id IN (?)",[ids]);for(const x of r)if(x.field_times)m.set(x.record_id,JSON.parse(x.field_times));return m;}
const laterWins=(tx:SyncTx,ft:Record<string,number>)=>(f:string)=>tx.at>=(ft[f.split(/[.[]/)[0]]||0)?'mine' as const:'theirs' as const;

const swap=(v:any,m:Map<string,string>):any=>typeof v==='string'?m.get(v)??v:Array.isArray(v)?v.map(x=>swap(x,m)):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,swap(x,m)])):v;
/** numbers this device gave out that turned out to be taken (see `add`) are read as their new number in its later work */
async function renumbered(tx:SyncTx,dev:HostDevice):Promise<SyncTx>{
 const [r]:any=await pool.query('SELECT old_no,new_no FROM sync_renumbers WHERE device_id=?',[dev.id]);
 return r.length?{...tx,changes:swap(tx.changes,new Map<string,string>(r.map((x:any)=>[x.old_no,x.new_no])))}:tx;
}

type Work={tx:SyncTx;dev:HostDevice;problems:Problem[];refresh:Set<string>;shift:Map<string,number>;times:Map<string,Record<string,number>>;first:boolean;admin:boolean;who:any};
async function take(tx0:SyncTx,dev:HostDevice):Promise<TxResult>{
 const again=await stored(tx0,dev);if(again)return again;
 const tx=await renumbered(tx0,dev);const users=new Set<string>();
 // who did it, as the host knows them now
 const who=tx.actor&&String(tx.actor.id).length===36?((await pool.query('SELECT id,role,status,name FROM users WHERE id=?',[tx.actor.id])) as any)[0][0]:null;
 const w:Work={tx,dev,problems:[],refresh:new Set(),shift:new Map(),times:new Map(),first:await isFirst(dev),admin:who?.status==='active'&&['super_admin','clinic_admin'].includes(who.role),who};
 const recs=tx.changes.filter((c):c is RecChange=>c.t==='r');
 if(who&&who.status!=='active'&&recs.length)w.problems.push({kind:'switched_off_user',severity:'high',title:`Work by ${who.name}, whose sign-in is switched off`,detail:`${describe(tx,dev)} ${dev.name} was offline and did not know yet. The work was taken in. Please check it: ${tx.label}.`,...where(tx,recs),tell:'branch_manager'});

 const before=new Map<string,RecState|null>();for(const id of [...new Set(recs.map(c=>c.id))].sort())before.set(id,await cur(id));
 w.times=await fieldTimes([...before.keys()]);
 await onlyOnce(tx,recs,before);
 await missing(w,recs,before);
 const skip=finalizedTwice(w,recs,before);

 const merged=new Set<string>();
 for(const c of recs)if(c.op!=='i'&&!skip.has(c)&&(before.get(c.id)||c.op==='r'))if(await change(w,c,before.get(c.id)||null))merged.add(c.id);
 for(const c of recs)if(c.op==='i'&&!skip.has(c))await add(w,c,before.get(c.id)||null);
 for(const c of tx.changes)if(c.t==='u')await userChange(w,c,users);
 for(const c of tx.changes)if(c.t==='a'){await audit(c.row);exact(c.row.id);}
 await afterMerge(recs,merged);
 const n=await report(w.problems,tx,dev);
 return finish(tx,dev,{id:tx.id,state:'applied',conflicts:n,refresh:[...w.refresh],users:[...users]});
}

/** changes to records the host does not have: deleted here, or never arrived */
async function missing(w:Work,recs:RecChange[],before:Map<string,RecState|null>){
 const lost=recs.filter(c=>c.op==='u'&&!before.get(c.id));if(!lost.length)return;
 const [del]:any=await pool.query("SELECT record_id FROM sync_versions WHERE entity='record' AND deleted=1 AND record_id IN (?)",[lost.map(c=>c.id)]);const deleted=new Set(del.map((x:any)=>x.record_id));
 const need=lost.filter(c=>!deleted.has(c.id)).map(c=>c.id);
 if(need.length&&!w.tx.final)throw new Need(need);
 if(need.length)throw new Drop({kind:'not_applied',severity:'high',title:`Not saved on the host: ${w.tx.label}`,detail:`It continues a record that the host does not have. ${describe(w.tx,w.dev)} The full content is kept here. Please enter it again if it is still needed.`,...where(w.tx,recs),tell:'branch_manager'},true);
 for(const c of lost){w.refresh.add(c.id);const t='title' in c?c.title:'';
  w.problems.push({kind:'deleted_elsewhere',severity:MONEY.has(c.m)?'high':'info',title:`${label(c.m)} ${t||''} was changed on ${w.dev.name} after it was deleted`,detail:'It was deleted before this change arrived, so it stays deleted. What was changed is kept here.',module:c.m,recordId:c.id,label:t,data:clip([c]),tell:MONEY.has(c.m)?'accountant':undefined});}
}
/** the invoice was finalized on two devices: its goods left the shelf once, so the second copy of that step must not take
 *  them again. Its payment, if one came with it, still counts. */
function finalizedTwice(w:Work,recs:RecChange[],before:Map<string,RecState|null>){
 const skip=new Set<RecChange>();
 for(const c of recs){if(c.m!=='invoices'||c.op!=='u'||c.s?.[0]!=='draft'||!ISSUED.includes(c.s[1]))continue;
  const was=before.get(c.id);if(!was||!ISSUED.includes(was.status))continue;
  for(const x of recs)if(x.m==='products'||x.m==='batches'||(x.m==='stockmovements'&&x.op==='i')){skip.add(x);w.refresh.add(x.id);}
  const no=was.payload.invoiceNo;const differs=!eq(c.f.stockTaken?.n||[],was.payload.stockTaken||[]);
  if(skip.size)w.problems.push({kind:'finalized_twice',severity:differs?'high':'info',title:`${no} was finalized on two devices`,detail:differs?`The two copies did not have the same products, so please check the stock for ${no}.`:'Its products were taken out of stock once.',module:'invoices',recordId:c.id,label:no,tell:differs?'inventory_manager':undefined});}
 return skip;
}

/** a changed, replaced or deleted record. true when it had to be put together with other work */
async function change(w:Work,c:Exclude<RecChange,{op:'i'}>,was:RecState|null):Promise<boolean>{
 const {tx,dev}=w;
 if(ADMIN_ONLY.has(c.m)&&!w.admin&&!w.first){w.refresh.add(c.id);w.problems.push(notAllowed(c,dev,tx));return false;}
 if(c.op==='r'){ // the whole record: the first upload, or putting a restored host right again. The newer one stays
  if(was){const [v]:any=await pool.query('SELECT updated_at FROM resource_records WHERE id=?',[c.id]);if(v.length&&!w.first&&+new Date(v[0].updated_at)>c.at){w.refresh.add(c.id);return false;}}
  const next={module:c.m,branch:c.b,status:c.s,payload:c.p,created:c.c,updated:new Date(c.at).toISOString()};
  if(!was||hashRec(was)!==hashRec(next)){await save(c.id,next,!was);exact(c.id);}
  return false;}
 const clean=hashRec(was!)===c.bh;
 if(c.op==='d'){
  if(clean){await dropRecord(c.id);trackAfter(c.id,null);exact(c.id);return false;}
  w.refresh.add(c.id);w.problems.push({kind:'changed_elsewhere',severity:'info',title:`${label(c.m)} ${c.title||''} was deleted on ${dev.name}, but changed elsewhere`,detail:'It was changed on another device in the meantime, so it was kept.',module:c.m,recordId:c.id,label:c.title});return false;}
 const r=applyChange(was,c,laterWins(tx,w.times.get(c.id)||{}));let next=r.next!;
 for(const k of r.clashes)w.problems.push(clashOf(k,c,dev,tx));
 if(!clean){next=await settle(c,next,was!,w.problems,dev);
  // how far this device's own running balance is from the real one
  if(c.m==='products'&&c.f.quantity)w.shift.set(`p:${lc(next.payload.name)}`,Number(next.payload.quantity||0)-Number(c.f.quantity.n||0));
  if(c.m==='customerpackages'&&c.f.available)w.shift.set(`c:${c.id}`,Number(next.payload.available||0)-Number(c.f.available.n||0));}
 await save(c.id,{...next,by:tx.actor?.id||null},false);if(clean&&hashRec(next)===c.ah)exact(c.id);
 return !clean;
}

/** a record made on the device */
async function add(w:Work,c:Extract<RecChange,{op:'i'}>,was:RecState|null){
 const {tx,dev}=w;let p=c.p,ok=true;
 if(ADMIN_ONLY.has(c.m)&&!w.admin&&!w.first){w.refresh.add(c.id);w.problems.push(notAllowed(c,dev,tx));return;}
 if(was){ // both sides made it (a setting, or something the clock makes)
  if(hashRec(was)===hashRec({module:c.m,branch:c.b,status:c.s,payload:p}))return;
  w.refresh.add(c.id);if(QUIET.has(c.m))return;
  const f=Object.fromEntries(Object.entries(p).filter(([k])=>k!=='activity'&&k!=='status').map(([k,n])=>[k,{n}]));
  await save(c.id,applyChange(was,{t:'r',op:'u',id:c.id,m:c.m,f,act:Array.isArray(p.activity)?p.activity:[],bh:''},laterWins(tx,w.times.get(c.id)||{})).next!,false);return;}
 // a setting, role or dropdown value the host already has under another id: one is enough
 if(NATURAL[c.m]&&!w.first){const name=lc(NATURAL[c.m](p));const twin=name?(await loadAll(c.m,SYS)).find(r=>lc(NATURAL[c.m](r.payload))===name):null;
  if(twin){w.refresh.add(c.id);if(tx.actor&&!QUIET.has(c.m)){const now_=await cur(twin.id);if(now_){const f=Object.fromEntries(Object.entries(p).filter(([k])=>k!=='activity'&&k!=='status').map(([k,n])=>[k,{n}]));
    await save(twin.id,applyChange(now_,{t:'r',op:'u',id:twin.id,m:c.m,f,bh:''},()=>'mine').next!,false);}}return;}}
 // what an invoice gives when it is paid (points, a membership) comes once, whoever saw it paid
 if(c.m==='loyaltyevents'&&p.reason==='Purchase'&&p.reference&&(await loadAll('loyaltyevents',SYS)).some(r=>r.payload.reference===p.reference&&r.payload.reason==='Purchase'&&r.status!=='void')){w.refresh.add(c.id);return;}
 if(c.m==='memberships'&&/\(invoice \S+\)/.test(String(p.benefits||''))&&(await loadAll('memberships',SYS)).some(r=>r.payload.benefits===p.benefits&&same(r.payload.customer,p.customer))){w.refresh.add(c.id);return;}
 const auto=(resourceByKey(c.m) as any)?.autoNumber;
 if(auto&&p[auto.field]&&(await loadAll(c.m,SYS)).some(r=>r.id!==c.id&&same(r.payload[auto.field],p[auto.field]))){
  // cannot happen with a letter per device, unless a computer was copied. Two records may never share a number
  const old=String(p[auto.field]),no=`${old}-${dev.code}${randomBytes(2).toString('hex')}`;const m=new Map([[old,no]]);
  await pool.query('INSERT INTO sync_renumbers(device_id,old_no,new_no,made_at) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE new_no=VALUES(new_no)',[dev.id,old,no,new Date()]);
  for(const y of tx.changes)if(y.t==='r'&&y!==c&&y.op==='i')y.p=swap(y.p,m);
  p=swap(p,m);ok=false;w.problems.push({kind:'renumbered',severity:'high',title:`${old} was already used, so this one is now ${no}`,detail:describe(tx,dev),module:c.m,recordId:c.id,label:no,kept:no,other:old,tell:'accountant'});}
 // the running balance written on a stock or package line, with the other devices' work counted in
 const off=c.m==='stockmovements'?w.shift.get(`p:${lc(p.product)}`):c.m==='packageledger'?w.shift.get(`c:${p.customerPackage}`):0;
 if(off){p={...p,balanceAfter:Number(p.balanceAfter||0)+off};ok=false;}
 await save(c.id,{module:c.m,branch:c.b,status:c.s,payload:p,created:c.c,by:c.u||null},true);
 if(ok)exact(c.id);else w.refresh.add(c.id);
 if(!w.first)await look(c.id,c.m,c.s,p,dev,w.problems);
}

async function afterMerge(recs:RecChange[],merged:Set<string>){
 const t=txStore.getStore()!;
 for(const c of recs){if(!merged.has(c.id))continue;
  // a batch cannot hold less than nothing: what is missing comes from the next batch to expire
  if(c.m==='batches'){const b=await cur(c.id);if(!b)continue;let less=-Number(b.payload.quantity||0);
   if(less>0){const others=(await loadAll('batches',SYS)).filter(r=>r.id!==c.id&&same(r.payload.product,b.payload.product)&&r.status==='available'&&Number(r.payload.quantity)>0).sort((x,y)=>String(x.payload.expiryDate).localeCompare(String(y.payload.expiryDate)));
    for(const n of others){if(less<=0)break;const w=await cur(n.id);if(!w)continue;const has=Number(w.payload.quantity)||0,q=has-Math.min(less,has);less-=has-q;const status=q===0?'depleted':w.status;
     await save(n.id,{...w,status,payload:{...w.payload,quantity:q,...('status' in w.payload?{status}:{})}},false);}}
   if(Number(b.payload.quantity)<=0&&(b.status==='available'||Number(b.payload.quantity)<0))await save(c.id,{...b,status:'depleted',payload:{...b.payload,quantity:0,...('status' in b.payload?{status:'depleted'}:{})}},false);}
  // the last part of the money came from another device, so this one never saw the invoice become fully paid
  if(c.m==='invoices'&&c.op==='u'){const inv=await cur(c.id);
   if(inv?.status==='paid'&&t.recs.get(c.id)?.before?.status!=='paid'&&c.s?.[1]!=='paid'){const {onInvoicePaid}=await import('../services/hooks.service');
    await onInvoicePaid({id:c.id,module_key:'invoices',branch_id:inv.branch,payload:JSON.parse(JSON.stringify(inv.payload)),status:inv.status,created_at:inv.created||'',updated_at:''} as Row,SYS);}}}
 // the money that should be in the open drawers
 if(recs.some(c=>['payments','refunds','expenses','cashsessions'].includes(c.m)&&c.op!=='r')){const {refreshRegisters}=await import('../services/hooks.service');await refreshRegisters(SYS);}
}

// ── the first computer brings the clinic's data to a new, empty host
export const isFirst=async(dev:HostDevice)=>await getMeta('first_device',pool as any)===dev.id;
export async function firstDone(id:string){
 await withTx({label:'first upload'},async()=>{
  // settings the empty host made for itself give way to the clinic's own
  for(const m of Object.keys(NATURAL)){const [v]:any=await pool.query("SELECT record_id FROM sync_versions WHERE entity='record' AND module_key=? AND origin=?",[m,id]);const own=new Set(v.map((x:any)=>x.record_id));
   const all=await loadAll(m,SYS);const names=new Set(all.filter(r=>own.has(r.id)).map(r=>lc(NATURAL[m](r.payload))));
   for(const r of all)if(!own.has(r.id)&&names.has(lc(NATURAL[m](r.payload)))){await trackBefore(r.id);await dropRecord(r.id);trackAfter(r.id,null);}}
  await setMeta('first_device','',pool as any);});
}

async function userChange(w:Work,c:UserChange,gone:Set<string>){
 const {tx,dev,who,admin}=w;
 const no=(why:string)=>{gone.add(c.id);w.problems.push({kind:'not_allowed',severity:'high',title:'A change to a sign-in was refused',detail:`${why} ${describe(tx,dev)}`,module:'users',recordId:c.id,tell:'super_admin'});};
 const had=await readUser(c.id,true);
 if(c.op==='i'){
  if(had)return;
  if(!w.first&&(!admin||(c.row.role==='super_admin'&&who.role!=='super_admin')))return no('Only an admin may add a sign-in.');
  const [e]:any=await pool.query('SELECT id FROM users WHERE email=?',[c.row.email]);if(e.length)return no(`${c.row.email} already has a sign-in on the host.`);
  trackNewUser(c.id);await putUser(c.id,c.row,true);return;}
 if(!had)return no('That sign-in is not on the host.');
 await trackUser({id:c.id});
 const row:Record<string,any>={};const [v]:any=await pool.query("SELECT changed_at FROM sync_versions WHERE entity='user' AND record_id=?",[c.id]);const hostAt=v[0]?+new Date(v[0].changed_at):0;
 for(const [k,d] of Object.entries(c.f)){if(!USER_COLS.includes(k))continue;
  const own=SELF_COLS.includes(k)&&tx.actor?.id===c.id;
  if(!own&&!(admin&&(who.role==='super_admin'||(had.role!=='super_admin'&&!(k==='role'&&d.n==='super_admin')))))return no(`${had.name}: ${words(k)} may only be changed by an admin.`);
  if(k==='token_epoch'){row[k]=eq(had[k],d.o)?d.n:Math.max(Number(had[k])||0,Number(d.n)||0)+1;if(row[k]!==d.n)gone.add(c.id);continue;}
  if(!eq(had[k],d.o)&&!eq(had[k],d.n)){gone.add(c.id);
   if(k==='preferences'){row[k]={...(had[k]||{}),...(d.n||{})};continue;}
   if(hostAt>tx.at)continue;}
  row[k]=d.n;}
 if(Object.keys(row).length){await putUser(c.id,row,false);forgetPeople();}
 (await import('../middleware/auth')).forgetUser(c.id);
}

/** keep the problems as records (they go to every device like anything else) and tell the people concerned */
async function report(list:Problem[],tx:SyncTx,dev:HostDevice):Promise<number>{
 for(const p of list){const {tell,...rest}=p;
  await insertRow('syncconflicts',{...rest,device:dev.name,deviceId:dev.id,by:byWhom(tx),txId:tx.id,what:tx.label,at:new Date(tx.at).toISOString()},p.severity==='info'?'noted':'open',SYS);
  if(tell&&p.severity==='high'){const {notify}=await import('../services/hooks.service');await notify(SYS,tell,p.title,p.detail,'system','high');}}
 return list.filter(p=>p.severity!=='info').length;
}
export {titleOf};
