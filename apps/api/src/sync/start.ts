// What happens when the API starts: the tables, what this computer is (alone, host or device), and the work that goes on
// by itself in the background.
import {randomUUID} from 'crypto';
import {rawPool} from '../db/pool';
import {withTx} from '../db/tx';
import {ensureSyncTables,loadState,state,link,getMeta,setMeta} from './state';
import {startCapture,versionTheRest} from './capture';
import {startDevice} from './device';
import {startBackups} from './backup';
import {pruneRequests} from './gate';
import {loadPolicy} from './policy';
import {locking} from './vault';
import {countUnlocked,lockAll} from './locking';

/** before anything reads a record */
export async function prepareSync(){
 await ensureSyncTables();await loadState();startCapture();
 if(state.role==='host'){
  if(!await getMeta('host_id'))await setMeta('host_id',randomUUID());if(!await getMeta('host_epoch'))await setMeta('host_epoch',randomUUID());
  const n=await versionTheRest();if(n)console.log(`[sync] ${n} records given a version number`);}
}
export async function startSync(){
 await loadPolicy().catch(()=>{});
 console.log(state.role==='host'?'[sync] this is the host server':state.role==='device'?`[sync] this computer is “${state.deviceName}” (${state.code}), host ${state.hostUrl}`:'[sync] this computer works on its own');
 await startDevice();startBackups();
 // locking that was cut off goes on
 if(locking()&&state.phase!=='fill')setTimeout(()=>{countUnlocked().then(n=>n?lockAll(true):0).catch(e=>console.error('[lock]',e?.message||e));},20_000).unref();
 const old=(days:number)=>new Date(Date.now()-days*864e5);
 const tidy=async()=>{await pruneRequests();await rawPool.query('DELETE FROM sync_runs WHERE started_at<? LIMIT 20000',[old(90)]);await rawPool.query('DELETE FROM sync_applied WHERE applied_at<? LIMIT 20000',[old(200)]);
  await rawPool.query("DELETE FROM sync_outbox WHERE state='done' AND done_at<? LIMIT 20000",[old(90)]);};
 setTimeout(()=>tidy().catch(e=>console.error('[tidy]',e?.message||e)),120_000).unref();setInterval(()=>tidy().catch(e=>console.error('[tidy]',e?.message||e)),6*36e5).unref();
 if(state.role==='host'){const {dailyChecks}=await import('../services/hooks.service');setTimeout(()=>void dailyChecks(),10_000).unref();setInterval(()=>void dailyChecks(),10*60_000).unref();}
}
/** the host, or a computer on its own, does the jobs that must happen once: scheduled reports, automatic orders */
export const doesSharedJobs=()=>state.role!=='device';
/** VIP lapses with time. With a host in reach, the host works it out for everyone */
export async function vipCheck(){if(state.role==='device'&&(link.online||state.phase))return 0;const {syncVip}=await import('../services/vip.service');return withTx({label:'VIP check'},()=>syncVip() as Promise<any>);}
