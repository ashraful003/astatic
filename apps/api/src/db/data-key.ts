// npm run db:key -w apps/api
// Puts this computer's data key back from the recovery key (after Windows was installed again, or on a new computer that
// takes over the database). It never replaces a key that is there.
import dotenv from 'dotenv';dotenv.config();
import {keyExists,keyFromRecovery,keyPrint,writeKey} from '../sync/vault';
import {rawPool} from './pool';
import {ask} from './ask';

(async()=>{
 if(keyExists())throw new Error('This computer already has a data key (storage/keys/data.key). Move that file away first if it is the wrong one.');
 const k=keyFromRecovery(process.env.RECOVERY_KEY||await ask('Recovery key: ',true));
 const [r]:any=await rawPool.query("SELECT v FROM sync_meta WHERE k='key_print'").catch(()=>[[]]);
 if(r[0]?.v&&r[0].v!==keyPrint(k))throw new Error('This recovery key does not belong to the database on this computer.');
 writeKey(k);console.log('The data key is back. Start the software again.');await rawPool.end();
})().catch(e=>{console.error(e?.message||e);process.exit(1);});
