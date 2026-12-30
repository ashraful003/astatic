// Every request that changes something goes through here: it waits for its turn (db/tx.ts), and everything it saves is
// committed together just before its answer goes out. A request the browser sends again after a lost connection (same
// X-Request-Id) gets the first answer again instead of being done twice.
import type {Request,Response,NextFunction} from 'express';
import {randomUUID} from 'crypto';
import jwt from 'jsonwebtoken';
import {pool} from '../db/pool';
import {acquireGate,insideGate,newTx,txStore,commitTx,rollbackTx,withTx,Target,Tx,isTestMode} from '../db/tx';
import {isDbDown,DB_DOWN_MESSAGE} from '../db/errors';
import {resourceByKey} from '../modules/registry';
import {state} from './state';
import {needsHost,NEEDS_HOST} from './policy';
import {lockText,openText} from './vault';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIMIT_MS=Number(process.env.WRITE_LIMIT_MS)||120_000;
const cap=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const words=(s:string)=>s.replace(/[-_]/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase();
/** what the request does, in words, for the sync history */
export function labelOf(method:string,path:string){
 const p=path.split('?')[0].split('/').filter(Boolean);
 if(p[0]==='modules'&&p[1]){const d:any=resourceByKey(p[1]);const one=d?.singular||d?.label||cap(words(p[1]));
  const a=p.indexOf('actions');if(a>0&&p[a+1])return `${one}: ${words(p[a+1])}`;
  if(p.length===2)return method==='POST'?`New ${one.toLowerCase()}`:`${one}`;
  if(p.length===3)return UUID.test(p[2])?`${one}: ${method==='DELETE'?'delete':'edit'}`:`${one}: ${words(p[2])}`;
  return `${one}: ${words(p.slice(2).filter(x=>!UUID.test(x)).join(' '))}${method==='DELETE'?' (remove)':''}`;}
 return cap(words(p.filter(x=>!UUID.test(x)).join(' ')))||method;
}
/** the record a one-time step is about (checks.ts) */
export function targetOf(method:string,path:string):Target|null{
 const p=path.split('?')[0].split('/').filter(Boolean);if(p[0]!=='modules')return null;
 if(p[1]==='invoices'&&p[3]==='payments'&&p[4]&&UUID.test(p[4]))return {m:'payments',id:p[4],a:method==='DELETE'?'void':'edit'};
 if(p[2]&&UUID.test(p[2]))return {m:p[1],id:p[2],a:p[3]==='actions'?String(p[4]||''):p[3]||(method==='DELETE'?'delete':'edit')};
 return null;
}
const userOf=(req:Request):string=>{ // who asks, before the route has checked it
 const h=req.headers.authorization;const m=/(?:^|;\s*)revere_session=([^;]+)/.exec(String(req.headers.cookie||''));
 const t=h?.startsWith('Bearer ')?h.slice(7):m?decodeURIComponent(m[1]):'';if(!t)return '';
 try{return String((jwt.verify(t,process.env.JWT_SECRET||'dev-only-secret') as any).id||'');}catch{return '';}
};
const open=(req:Request)=>['GET','HEAD','OPTIONS'].includes(req.method)||req.path.startsWith('/auth/login')||req.path.startsWith('/webhooks')||req.path.startsWith('/sync/');
const VIP=/^\/(modules\/(invoices|payments|appointments|refunds|patients|customers)|system\/org)/;
const replayable=(p:string)=>!p.startsWith('/auth')&&!p.startsWith('/modules/users')&&!p.startsWith('/modules/team'); // answers that may hold a password are never kept
export const FILLING='This computer is still receiving the clinic’s data from the host server. Please wait until it has finished.';

export function writeGate(req:Request,res:Response,next:NextFunction){
 if(open(req))return next();
 const path=req.path;
 if(!isTestMode()){
  if(state.phase==='fill')return void res.status(503).json({message:FILLING,filling:true});
  if(needsHost(path))return void res.status(409).json({message:NEEDS_HOST,needsHost:true});}
 acquireGate().then(({hold,release})=>{
  if(isTestMode()){let done=false;const free=()=>{if(!done){done=true;release();}};res.on('finish',free);res.on('close',free);return insideGate(hold,()=>next());}
  const given=String(req.get('x-request-id')||'');const again=UUID.test(given)&&replayable(path);
  const tx=newTx({id:again?given.toLowerCase():randomUUID(),label:labelOf(req.method,path),target:targetOf(req.method,path)});
  insideGate(hold,()=>{void serve(req,res,next,tx,again,release).catch(e=>{release();next(e);});});
 });
}
async function serve(req:Request,res:Response,next:NextFunction,tx:Tx,again:boolean,release:()=>void){
 const path=req.path;const key=tx.id;
 if(again){const [r]:any=await pool.query('SELECT user_id,status,body FROM api_requests WHERE id=?',[key]);
  if(r.length){release();
   if((r[0].user_id||'')!==userOf(req)){res.status(409).json({message:'This request was already used. Please try again.'});return;}
   res.set('X-Replayed','1');res.status(r[0].status).type('application/json').send(openText(r[0].body)||'{}');return;}}
 const end=res.end.bind(res) as any;let ending=false;
 const stop=setTimeout(()=>{if(ending)return;ending=true;tx.dead=true;console.error(`[write] stopped after ${LIMIT_MS/1000}s: ${req.method} ${path}`);
  rollbackTx(tx).finally(()=>{answer(res,end,503,'This took too long and was not saved. Please try again.');release();});},LIMIT_MS);stop.unref();
 (res as any).end=(...args:any[])=>{if(ending)return res;ending=true;clearTimeout(stop);void finish(args);return res;};
 async function finish(args:any[]){
  // a refused request leaves nothing behind. 502 is "saved, but the e-mail or SMS could not go", which is written down;
  // sign-in pages write down failed tries
  const s=res.statusCode;const keep=s<400||s===502||(s<500&&path.startsWith('/auth'));
  try{
   if(!keep)await rollbackTx(tx);
   else{if(!tx.actor&&req.user)tx.actor={id:String((req.user as any).id),name:(req.user as any).name,email:(req.user as any).email,role:(req.user as any).role};
    if(again&&(tx.conn||tx.split)&&s<400){const body=args[0]===undefined||typeof args[0]==='function'?'':Buffer.isBuffer(args[0])?args[0].toString('utf8'):String(args[0]);
     if(body.length<300_000&&/json/.test(String(res.getHeader('content-type')||'')))await txStore.run(tx,()=>pool.query('INSERT INTO api_requests(id,user_id,status,body,at) VALUES(?,?,?,?,?)',[key,userOf(req)||null,s,lockText(body),new Date()]));}
    await commitTx(tx);}
   end(...args);
  }catch(e:any){console.error('[write] could not be saved:',req.method,path,e?.code||e?.message||e);
   answer(res,end,503,isDbDown(e)?DB_DOWN_MESSAGE:'This could not be saved. Nothing was changed. Please try again.');}
  // a change to money, visits or the VIP limits: work out who is VIP again before the next write starts
  if(keep&&s<400&&VIP.test(path))await import('../services/vip.service').then(m=>withTx({label:'VIP check'},()=>m.syncVip() as Promise<any>)).catch(e=>console.error('[vip]',e?.message||e));
  release();
 }
 txStore.run(tx,()=>next());
}
function answer(res:Response,end:any,status:number,message:string){
 if(res.headersSent)return end();
 for(const h of ['Content-Length','Set-Cookie','ETag','Content-Disposition'])res.removeHeader(h);
 res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');end(JSON.stringify({message}));
}
/** forget kept answers after two days */
export const pruneRequests=()=>pool.query('DELETE FROM api_requests WHERE at<? LIMIT 5000',[new Date(Date.now()-2*864e5)]);
