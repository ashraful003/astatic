// One change at a time, and every change saved whole.
//
// * The gate: only one write runs at a time in this process (requests, background jobs, and sync applying what came from
//   the other side), so nothing works from numbers that another write is just changing.
// * The transaction: everything one request writes is committed together just before its answer goes out. If the power
//   goes or the server stops half way, none of it is there, so an invoice is never paid without its payment.
// * The change list: while it runs, the transaction keeps what each record was before and after. sync/capture.ts turns
//   that into the change log when it commits, in the same commit, so a saved change can never be missing from the log.
import {AsyncLocalStorage} from 'async_hooks';
import {randomUUID,createHash} from 'crypto';
import type {Pool,PoolConnection} from 'mysql2/promise';

export type RecState={module:string;branch:string|null;status:string;payload:Record<string,any>;created?:string;by?:string|null};
export type Tracked={before:RecState|null;after:RecState|null};
export type Target={m:string;id:string;a:string};
export type TxActor={id:string;name?:string;email?:string;role?:string};
export type Tx={
 id:string;at:number;label:string;target:Target|null;actor:TxActor|null;
 mode:'capture'|'host-apply'|'pull';            // where the change comes from (see sync/capture.ts)
 origin:string;                                  // the device it came from, when the host applies a device's change
 conn:PoolConnection|null;opening:Promise<PoolConnection>|null;done:boolean;split?:boolean;dead?:boolean; // split: saved in several steps (itemTx). dead: stopped because it took too long
 recs:Map<string,Tracked>;users:Map<string,any|null>;audits:any[];files:{name:string;record:string}[];
 clean:Set<string>;                              // records whose new state the device that sent them already has
 seed:string;seedN:number;after:(()=>void)[];
};
export const txStore=new AsyncLocalStorage<Tx>();
export const isTestMode=()=>process.env.NODE_ENV==='test';

// ── the gate
let tail:Promise<void>=Promise.resolve();
type Hold={held:boolean};
const holding=new AsyncLocalStorage<Hold>();
export async function acquireGate():Promise<{hold:Hold;release:()=>void}>{
 let open=()=>{};const mine=new Promise<void>(r=>{open=r;});
 const prev=tail;tail=prev.then(()=>mine);await prev;
 const hold={held:true};
 return {hold,release:()=>{if(hold.held){hold.held=false;open();}}};
}
export const insideGate=<T>(hold:Hold,fn:()=>T)=>holding.run(hold,fn);
/** run fn with no other write going on; inside a write that is already running it simply runs */
export async function exclusive<T>(fn:()=>Promise<T>):Promise<T>{
 if(holding.getStore()?.held)return fn();
 const {hold,release}=await acquireGate();
 try{return await insideGate(hold,fn);}finally{release();}
}

// ── the transaction
type Opts={id?:string;label?:string;target?:Target|null;actor?:TxActor|null;mode?:Tx['mode'];origin?:string;at?:number;seed?:string};
export const newTx=(o:Opts={}):Tx=>({id:o.id||randomUUID(),at:o.at||Date.now(),label:o.label||'',target:o.target||null,actor:o.actor||null,mode:o.mode||'capture',origin:o.origin||'',
 conn:null,opening:null,done:false,recs:new Map(),users:new Map(),audits:[],files:[],clean:new Set(),seed:o.seed||'',seedN:0,after:[]});
export function txConnection(tx:Tx,pool:Pool):Promise<PoolConnection>{
 if(tx.conn)return Promise.resolve(tx.conn);
 if(!tx.opening)tx.opening=(async()=>{const c=await pool.getConnection();
  // READ COMMITTED: always see what is saved now, not a picture from when the request began
  try{await c.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');await c.query('START TRANSACTION');}catch(e){c.destroy();throw e;}
  tx.conn=c;return c;})().finally(()=>{tx.opening=null;});
 return tx.opening;
}
let flush:((tx:Tx)=>Promise<void>)|null=null;
/** sync/capture.ts registers itself here; it writes the change log inside the same commit */
export const onCommit=(fn:(tx:Tx)=>Promise<void>)=>{flush=fn;};
const clear=(tx:Tx)=>{tx.conn=null;tx.recs.clear();tx.users.clear();tx.audits=[];tx.files=[];tx.clean.clear();};
export async function rollbackTx(tx:Tx,final=true){
 const c=tx.conn;clear(tx);tx.after=[];if(final)tx.done=true;
 if(!c)return;
 try{await c.query('ROLLBACK');c.release();}catch{c.destroy();}
}
export async function commitTx(tx:Tx,final=true){
 if(tx.opening)await tx.opening.catch(()=>{});
 const c=tx.conn;
 if(c){
  try{if(flush)await txStore.run(tx,()=>flush!(tx));await c.query('COMMIT');}
  catch(e){await rollbackTx(tx,final);throw e;}
  c.release();
 }
 const run=tx.after;tx.after=[];clear(tx);if(final)tx.done=true;
 for(const f of run)try{f();}catch(e:any){console.error('[after save]',e?.message||e);}
}
/** everything fn saves is one change: joined to the one already running, otherwise its own */
export async function withTx<T>(o:Opts,fn:()=>Promise<T>):Promise<T>{
 const cur=txStore.getStore();if((cur&&!cur.done)||isTestMode())return fn();
 return exclusive(async()=>{const tx=newTx(o);
  try{const r=await txStore.run(tx,fn);await commitTx(tx);return r;}catch(e){if(!tx.done)await rollbackTx(tx);throw e;}});
}
/** one row of an import or one record of a bulk action: saved, or undone, on its own */
export async function itemTx<T>(target:Target|null,fn:()=>Promise<T>):Promise<T>{
 const tx=txStore.getStore();if(!tx||tx.done||isTestMode())return fn();
 await commitTx(tx,false);tx.split=true;
 const whole={id:tx.id,target:tx.target};const next=()=>{tx.id=randomUUID();tx.at=Date.now();tx.target=target;};
 next();
 try{const r=await fn();await commitTx(tx,false);return r;}
 catch(e){await rollbackTx(tx,false);throw e;}
 finally{tx.id=randomUUID();tx.target=whole.target;tx.at=Date.now();}
}

// ── record ids
/** a UUID that is the same wherever the same text is used (version 5 style) */
export function stableId(text:string){
 const h=createHash('sha1').update('revere:'+text).digest().subarray(0,16);
 h[6]=(h[6]&0x0f)|0x50;h[8]=(h[8]&0x3f)|0x80;const s=h.toString('hex');
 return `${s.slice(0,8)}-${s.slice(8,12)}-${s.slice(12,16)}-${s.slice(16,20)}-${s.slice(20)}`;
}
/** Work the clock triggers (an invoice falls overdue, a package runs out) happens on every device by itself. Records made
 *  inside fn get ids worked out from the seed, so two devices make the same record instead of two. */
export async function seeded<T>(seed:string,fn:()=>Promise<T>):Promise<T>{
 // the same change made by two devices also gets the same transaction id, so the host counts it once
 return withTx({label:'Daily check',id:stableId(`tx|${seed}`)},async()=>{const tx=txStore.getStore();if(!tx)return fn();
  const was=[tx.seed,tx.seedN] as const;tx.seed=seed;tx.seedN=0;try{return await fn();}finally{tx.seed=was[0];tx.seedN=was[1];}});
}
