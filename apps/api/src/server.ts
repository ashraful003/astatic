import dotenv from 'dotenv';dotenv.config();import {app} from './app';
const port=Number(process.env.API_PORT||4000);
// refuse to run a live system with a guessable signing key
if(process.env.NODE_ENV==='production'){if(!process.env.DB_USER||process.env.DB_USER==='root'||!process.env.DB_PASSWORD){console.error('FATAL: do not run the API as the MySQL "root" user or with an empty password. Run `npm run db:app-user -w apps/api` to create a limited database login.');process.exit(1);}
 const k=String(process.env.JWT_SECRET||'');if(k.length<32||/replace-this|dev-only|secret$/i.test(k)){console.error('FATAL: set JWT_SECRET to a long random value (32+ characters) before running in production.');process.exit(1);}}
(async()=>{if(process.env.NODE_ENV!=='test'){try{{const m=await import('./db/migrate');await m.ensureAuthColumns();await m.ensureIndexes();const o=await import('./services/options.service');const n=await o.syncBaseOptions();if(n)console.log(`[options] copied ${n} built-in dropdown values into MySQL`);}}catch(e:any){console.error('Could not prepare the sign-in tables:',e.message);}}
app.listen(port,()=>{console.log(`Revere API listening on :${port}`);
 // check stock every 30 minutes and email suppliers for products that reached their reorder level
 if(process.env.NODE_ENV!=='test'){const run=()=>import('./services/reorder.service').then(m=>m.runAuto()).then(r=>{if(r.some(x=>x.status!=='skipped'))console.log('[reorder]',JSON.stringify(r));}).catch(e=>console.error('[reorder] check failed',e?.message||e));
  setTimeout(run,60_000);setInterval(run,30*60_000);}
});
})();
