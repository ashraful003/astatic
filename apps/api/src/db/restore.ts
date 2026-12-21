// npm run db:restore -w apps/api -- <backup file> [--recovery]
// Puts a backup back. Stop the software first. The present data is saved to its own backup before anything is changed.
// --recovery: the backup comes from another computer; asks for the recovery key (or reads it from RECOVERY_KEY).
import dotenv from 'dotenv';dotenv.config();
import fs from 'fs';
import path from 'path';
import {rawPool} from './pool';
import {ensureAuthColumns} from './migrate';
import {ensureSyncTables,loadState} from '../sync/state';
import {backupDir,listBackups,restoreBackup} from '../sync/backup';
import {dataKey,keyExists,keyFromRecovery,keyPrint,writeKey} from '../sync/vault';
import {ask} from './ask';

(async()=>{
 const args=process.argv.slice(2);const given=args.find(a=>!a.startsWith('--'));
 if(!given){console.log('Which backup? Give its file name:\n');for(const b of (await listBackups()).slice(0,30))console.log(`  ${b.at}  ${b.file}`);process.exit(1);}
 const file=fs.existsSync(given)?path.resolve(given):path.join(backupDir(),given);if(!fs.existsSync(file))throw new Error(`There is no such file: ${given}`);
 const up=await fetch(`http://127.0.0.1:${process.env.API_PORT||4000}/api/system/health`,{signal:AbortSignal.timeout(2500)}).then(r=>r.json()).catch(()=>null) as any;
 if(up?.service==='revere-api')throw new Error('The software is running on this computer. Stop it first, then run this again.');
 let key:Buffer|undefined;
 if(args.includes('--recovery')){key=keyFromRecovery(process.env.RECOVERY_KEY||await ask('Recovery key: ',true));if(!keyExists())writeKey(key);}
 await ensureAuthColumns().catch(()=>{});await ensureSyncTables();await loadState();
 if(!args.includes('--yes')){const a=await ask(`This replaces everything in the database "${process.env.DB_NAME||'revere_clinic'}" with ${path.basename(file)}.\nType RESTORE to go on: `);if(a.trim()!=='RESTORE'){console.log('Nothing was changed.');process.exit(1);}}
 const r=await restoreBackup(file,key||dataKey(),s=>console.log(`${s}…`));
 console.log(`Done: ${r.rows} rows are back. What was here before is in ${r.safety}. Key ${keyPrint()}.\nStart the software again. If this computer syncs, the rest comes back by itself.`);
 await rawPool.end();
})().catch(e=>{console.error(e?.message||e);process.exit(1);});
