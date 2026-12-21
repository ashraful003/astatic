// npm run host:init -w apps/api
// On the host server, once: makes the tables and prints a code to connect the first computer (the one that has the
// clinic's data) with. Run it again for a new code as long as the host has no data; after that, codes come from the Sync page.
import dotenv from 'dotenv';dotenv.config();
import {pool,rawPool} from './pool';
import {ensureAuthColumns,ensureIndexes} from './migrate';
import {ensureSyncTables} from '../sync/state';
import {makePairCode} from '../sync/devices';

(async()=>{
 if(String(process.env.SYNC_ROLE||'').toLowerCase()!=='host')throw new Error('Set SYNC_ROLE=host in apps/api/.env on the host server first.');
 await ensureAuthColumns();await ensureIndexes();await ensureSyncTables();
 const [[u]]:any=await pool.query('SELECT COUNT(*) n FROM users');
 if(Number(u.n))throw new Error('This host server already has the clinic’s data. Sign in to it and make a connection code on the Sync page.');
 const c=await makePairCode('host:init');
 console.log(`\nThe host server is ready.\n\nConnection code: ${c.code}   (works once, for ${c.minutes} minutes)\n\nStart the host, then on the computer that has the clinic's data open Setup, Sync, and enter this server's address and the code.\n`);
 await rawPool.end();
})().catch(e=>{console.error(e?.message||e);process.exit(1);});
