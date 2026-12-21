import dotenv from 'dotenv';dotenv.config();import {app} from './app';
process.on('unhandledRejection',(e:any)=>{console.error('[unhandled]',e?.code||e?.message||e);});
const port=Number(process.env.API_PORT||4000);
if(process.env.NODE_ENV==='production'){if(!process.env.DB_USER||process.env.DB_USER==='root'||!process.env.DB_PASSWORD){console.error('FATAL: do not run the API as the MySQL "root" user or with an empty password. Run `npm run db:app-user -w apps/api` to create a limited database login.');process.exit(1);}
 const k=String(process.env.JWT_SECRET||'');if(k.length<32||/replace-this|dev-only|secret$/i.test(k)){console.error('FATAL: set JWT_SECRET to a long random value (32+ characters) before running in production.');process.exit(1);}}
// MySQL may start after this program (both start with the computer): try again until it is there
const prepare=async()=>{const s=await import('./sync/start');await s.prepareSync();{const m=await import('./db/migrate');await m.ensureAuthColumns();await m.ensureIndexes();
 // sign-outs saved before this start keep their sessions refused
 await m.ensureRevokedTokens();const a=await import('./middleware/auth');const out=await a.loadRevoked();if(out)console.log(`[auth] ${out} signed-out session(s) still refused`);
 const {state}=await import('./sync/state');
 // on a device these come from the host with the rest of the data
 if(state.role!=='device'){try{const w=await import('./db/workflow-migrate');await w.migrateWorkflow();}catch(e:any){console.error('[migrate] workflow upgrade failed:',e.message);}
  const o=await import('./services/options.service');const n=await o.syncBaseOptions();if(n)console.log(`[options] ${n} built-in dropdown value(s) brought up to date in MySQL`);}}
 await s.startSync();return s;};
(async()=>{let sync:any=null;const again=async()=>{try{sync=await prepare();}catch(e:any){
  if(e?.code==='NO_KEY'||e?.code==='WRONG_KEY'){console.error(`FATAL: ${e.message}`);process.exit(1);}
  console.error('Could not prepare the database, trying again in 5 seconds:',e?.code||e?.message);setTimeout(()=>void again(),5000);}};
if(process.env.NODE_ENV!=='test')await again();
app.listen(port,()=>{console.log(`Revere API listening on :${port}`);
 if(process.env.NODE_ENV!=='test'){const shared=(f:()=>any)=>()=>{if(sync?.doesSharedJobs())f();};
  const run=()=>import('./services/reorder.service').then(m=>m.runAuto()).then(r=>{if(r.some(x=>x.status!=='skipped'))console.log('[reorder]',JSON.stringify(r));}).catch(e=>console.error('[reorder] check failed',e?.message||e));
  setTimeout(shared(run),60_000);setInterval(shared(run),30*60_000);
  const due=()=>import('./services/scheduled.service').then(m=>m.runDue()).then(r=>{if(r.length)console.log('[scheduled reports]',JSON.stringify(r));}).catch(e=>console.error('[scheduled reports] check failed',e?.message||e));
  setTimeout(shared(due),90_000);setInterval(shared(due),10*60_000);
  // VIP also lapses with time, so check regularly as well as after changes
  const vip=()=>Promise.resolve(sync?.vipCheck()).then((n:any)=>{if(n)console.log(`[vip] updated ${n} records`);}).catch(e=>console.error('[vip] check failed',e?.message||e));
  setTimeout(vip,5_000);setInterval(vip,60*60_000);
  // pick up sign-outs made through other API processes, and clear expired ones
  setInterval(()=>import('./middleware/auth').then(m=>m.loadRevoked()).catch(e=>console.error('[auth] could not read sign-outs',e?.code||e?.message||e)),60_000);}
});
})();
