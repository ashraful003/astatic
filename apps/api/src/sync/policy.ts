// What a clinic computer may do on its own while the host server cannot be reached, and for how long.
// Set on the Sync page; kept as a setting, so it reaches every device with the rest of the data.
import {state,link,now} from './state';

export type Policy={maxOfflineDays:number;warnDays:number;sessionHours:number};
export const DEFAULT_POLICY:Policy={maxOfflineDays:30,warnDays:7,sessionHours:8};
export const POLICY_KEY='offline_policy';
export let policy:Policy={...DEFAULT_POLICY};
const clamp=(v:any,lo:number,hi:number,d:number)=>{const n=Math.floor(Number(v));return Number.isFinite(n)?Math.min(hi,Math.max(lo,n)):d;};
export const cleanPolicy=(v:any):Policy=>{const maxOfflineDays=clamp(v?.maxOfflineDays,1,90,DEFAULT_POLICY.maxOfflineDays);
 return {maxOfflineDays,warnDays:Math.min(maxOfflineDays,clamp(v?.warnDays,1,30,DEFAULT_POLICY.warnDays)),sessionHours:clamp(v?.sessionHours,1,24,DEFAULT_POLICY.sessionHours)};};
export async function loadPolicy(){
 const {loadAll}=await import('../services/store');
 const r=(await loadAll('settings',{id:'system',role:'super_admin',branchId:null})).find(x=>x.payload.key===POLICY_KEY&&x.status!=='archived');
 let v:any={};try{v=JSON.parse(String(r?.payload.value||'{}'));}catch{}
 policy=cleanPolicy(v);return policy;
}

/** days since this device last reached the host. Turning the computer's clock back does not win time */
export const offlineDays=()=>state.role==='device'&&state.lastOkAt?Math.max(0,(Math.max(now(),state.maxClock)-state.lastOkAt)/864e5):0;
export const daysLeft=()=>Math.max(0,Math.ceil(policy.maxOfflineDays-offlineDays()));
/** why this computer may not be used right now, or '' */
export function deviceRefusal():string{
 if(state.role!=='device')return '';
 if(state.locked)return 'This computer has been removed from the clinic’s devices by an admin, so it cannot be used. Its unsent work is still kept here. Please contact the clinic admin.';
 if(offlineDays()>policy.maxOfflineDays)return `This computer has not reached the host server for more than ${policy.maxOfflineDays} days, so it is locked for safety. Connect it to the internet once and it opens again by itself. Nothing is lost.`;
 return '';
}
/** a sign-in that is too old to keep using without the host */
export const sessionTooOld=(iatSec:number)=>state.role==='device'&&!link.online&&!!iatSec&&Date.now()/1000-iatSec>policy.sessionHours*3600;

// who may sign in, and what each role may do, only changes while the host can be reached: a device that was cut off (or
// taken) must not be able to give anyone more access. Everything else in the clinic works offline.
const ONLINE_ONLY=[/^\/modules\/users(\/|$)/,/^\/modules\/roles\//,/^\/modules\/team\//,/^\/sync\/policy/];
export const needsHost=(path:string)=>state.role==='device'&&!link.online&&ONLINE_ONLY.some(r=>r.test(path));
export const NEEDS_HOST='This changes who can sign in or what they may do, so it needs the host server. It is not reachable right now. Everything else keeps working; please try this again when the computer is online.';
