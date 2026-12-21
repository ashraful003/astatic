// npm run db:backup -w apps/api            make a backup now
// npm run db:backup -w apps/api -- --list  show the backups there are
import dotenv from 'dotenv';dotenv.config();
import {rawPool} from './pool';
import {ensureSyncTables,loadState} from '../sync/state';
import {backupDir,listBackups,makeBackup} from '../sync/backup';

(async()=>{
 await ensureSyncTables();await loadState();
 if(process.argv.includes('--list')){console.log(backupDir());for(const b of await listBackups())console.log(`${b.at}  ${String(Math.round(b.bytes/1024)).padStart(8)} KB  ${b.file}`);}
 else{const b=await makeBackup('by-hand');console.log(`Saved and checked: ${b.file} (${b.rows} rows) in ${backupDir()}`);}
 await rawPool.end();
})().catch(e=>{console.error(e?.message||e);process.exit(1);});
