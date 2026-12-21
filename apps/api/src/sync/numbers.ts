// Invoice, receipt, lead, order and patient numbers on a clinic computer that syncs with a host. The host gave this
// computer its own letter, so its numbers are INV-B-00012 and 211226B001: unique without asking anyone.
import {pool} from '../db/pool';
import {withTx} from '../db/tx';
import {state,getMeta,setMeta} from './state';

export async function deviceNumber(key:string,prefix:string,used:string[],today:string):Promise<string>{
 return withTx({label:'system'},async()=>{
  const q=pool as any;const mark=`num:${key}`;
  if(key==='patients'){const [y,m,d]=today.split('-');const head=`${d}${m}${y.slice(2)}${state.code}`;
   const [day,n]=(await getMeta(mark,q)).split(':');
   const top=used.reduce((x,c)=>c.startsWith(head)&&/^\d+$/.test(c.slice(head.length))?Math.max(x,Number(c.slice(head.length))):x,day===head?Number(n)||0:0)+1;
   await setMeta(mark,`${head}:${top}`,q);return `${head}${String(top).padStart(3,'0')}`;}
  const head=`${prefix}-${state.code}-`;
  // the highest number ever given out is remembered, so a number is not used again even when its record is gone
  const top=used.reduce((x,c)=>c.startsWith(head)?Math.max(x,Number(c.slice(head.length))||0):x,Number(await getMeta(mark,q))||0)+1;
  await setMeta(mark,String(top),q);return `${head}${String(top).padStart(5,'0')}`;});
}
/** after an older backup is put back, numbers given out since that backup are not known here: jump well past them */
export async function skipNumbers(c:{query:(s:string,p?:any[])=>Promise<any>}){
 const [r]:any=await c.query("SELECT k,v FROM sync_meta WHERE k LIKE 'num:%'");
 for(const x of r){const m=/^(.*:)?(\d+)$/.exec(String(x.v||''));if(m)await setMeta(x.k,`${m[1]||''}${Number(m[2])+500}`,c);}
}
