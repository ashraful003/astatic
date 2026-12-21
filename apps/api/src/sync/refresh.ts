// Records arrived from the other side: drop what this process keeps in memory about them, and let the open pages know.
let stamp=Date.now();
/** changes whenever synced data changed something here; the open pages compare it and load again */
export const dataStamp=()=>stamp;
export function changed(modules:Set<string>){
 if(!modules.size)return;stamp=Date.now();
 const any=(...k:string[])=>k.some(x=>modules.has(x));
 (async()=>{
  if(any('roles','userpermissions')){const p=await import('../services/permissions');p.clearPermissionCache();p.clearOverrideCache();}
  if(any('dropdownoptions'))(await import('../services/options.service')).invalidateOptions();
  if(any('settings')){(await import('../services/applists.service')).forgetLists();await (await import('./policy')).loadPolicy();}
 })().catch(e=>console.error('[sync] refresh',e?.message||e));
}
