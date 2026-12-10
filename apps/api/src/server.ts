import dotenv from 'dotenv';dotenv.config();import {app} from './app';
process.on('unhandledRejection',(e:any)=>{console.error('[unhandled]',e?.code||e?.message||e);});
const port=Number(process.env.API_PORT||4000);
if(process.env.NODE_ENV==='production'){if(!process.env.DB_USER||process.env.DB_USER==='root'||!process.env.DB_PASSWORD){console.error('FATAL: do not run the API as the MySQL "root" user or with an empty password. Run `npm run db:app-user -w apps/api` to create a limited database login.');process.exit(1);}
 const k=String(process.env.JWT_SECRET||'');if(k.length<32||/replace-this|dev-only|secret$/i.test(k)){console.error('FATAL: set JWT_SECRET to a long random value (32+ characters) before running in production.');process.exit(1);}}
(async()=>{if(process.env.NODE_ENV!=='test'){try{{const m=await import('./db/migrate');await m.ensureAuthColumns();await m.ensureIndexes();
 // sign-outs saved before this start keep their sessions refused
 await m.ensureRevokedTokens();const a=await import('./middleware/auth');const out=await a.loadRevoked();if(out)console.log(`[auth] ${out} signed-out session(s) still refused`);
 try{const w=await import('./db/workflow-migrate');await w.migrateWorkflow();}catch(e:any){console.error('[migrate] workflow upgrade failed:',e.message);}
 const o=await import('./services/options.service');const n=await o.syncBaseOptions();if(n)console.log(`[options] ${n} built-in dropdown value(s) brought up to date in MySQL`);}}catch(e:any){console.error('Could not prepare the sign-in tables:',e.message);}}
app.listen(port,()=>{console.log(`Revere API listening on :${port}`);
 if(process.env.NODE_ENV!=='test'){const run=()=>import('./services/reorder.service').then(m=>m.runAuto()).then(r=>{if(r.some(x=>x.status!=='skipped'))console.log('[reorder]',JSON.stringify(r));}).catch(e=>console.error('[reorder] check failed',e?.message||e));
  setTimeout(run,60_000);setInterval(run,30*60_000);
  const due=()=>import('./services/scheduled.service').then(m=>m.runDue()).then(r=>{if(r.length)console.log('[scheduled reports]',JSON.stringify(r));}).catch(e=>console.error('[scheduled reports] check failed',e?.message||e));
  setTimeout(due,90_000);setInterval(due,10*60_000);
  // VIP also lapses with time, so check regularly as well as after changes
  const vip=()=>import('./services/vip.service').then(m=>m.syncVip()).then(n=>{if(n)console.log(`[vip] updated ${n} records`);}).catch(e=>console.error('[vip] check failed',e?.message||e));
  setTimeout(vip,5_000);setInterval(vip,60*60_000);
  // pick up sign-outs made through other API processes, and clear expired ones
  setInterval(()=>import('./middleware/auth').then(m=>m.loadRevoked()).catch(e=>console.error('[auth] could not read sign-outs',e?.code||e?.message||e)),60_000);}
});
})();
