// The host hands out everything that changed since a device last asked, in the order it was saved, in pieces of a few MB.
import {rawPool} from '../db/pool';
import {fromColumn} from './vault';
import {hashRec} from './merge';
import {readUser} from './capture';
import type {HostDevice} from './checks';

/** e: record, user or audit line. del: it is deleted. same: the device sent exactly this itself, nothing to read */
export type Item={e:'r'|'u'|'a';id:string;seq:number;del?:1;same?:1;m?:string;b?:string|null;s?:string;p?:any;c?:string;u?:string;by?:string|null;row?:any};
const BUDGET=4_000_000;
export async function changesSince(dev:HostDevice,cursor:number,limit:number,full:boolean):Promise<{items:Item[];cursor:number;more:boolean;last:number}>{
 const [[top]]:any=await rawPool.query('SELECT n FROM sync_counter WHERE id=1');
 const [vs]:any=await rawPool.query('SELECT entity,record_id,seq,deleted,origin,clean FROM sync_versions WHERE seq>? ORDER BY seq LIMIT ?',[cursor,limit]);
 const own=(v:any)=>!full&&v.origin===dev.id&&!!v.clean;
 const want=vs.filter((v:any)=>v.entity==='record'&&!v.deleted&&!own(v)).map((v:any)=>v.record_id);
 const size=new Map<string,number>();if(want.length){const [l]:any=await rawPool.query('SELECT id,LENGTH(payload) n FROM resource_records WHERE id IN (?)',[want]);for(const x of l)size.set(x.id,Number(x.n));}
 let sum=0,upto=0;for(const v of vs){sum+=(size.get(v.record_id)||200)+200;if(upto>0&&sum>BUDGET)break;upto++;}
 const page=vs.slice(0,upto);
 const items=await fill(page.map((v:any)=>({e:v.entity==='record'?'r':v.entity==='user'?'u':'a',id:v.record_id,seq:Number(v.seq),...(v.deleted?{del:1}:{}),...(own(v)?{same:1}:{})})));
 return {items,cursor:page.length?Number(page[page.length-1].seq):cursor,more:vs.length>upto||vs.length===limit,last:Number(top?.n||0)};
}
async function fill(items:Item[]):Promise<Item[]>{
 const need=(e:string)=>items.filter(i=>i.e===e&&!i.del&&!i.same).map(i=>i.id);
 const r=need('r'),u=need('u'),a=need('a');const recs=new Map<string,any>(),users=new Map<string,any>(),audits=new Map<string,any>();
 if(r.length){const [x]:any=await rawPool.query('SELECT id,module_key,branch_id,payload,status,updated_by,created_at,updated_at FROM resource_records WHERE id IN (?)',[r]);for(const y of x)recs.set(y.id,y);}
 for(const id of u){const x=await readUser(id);if(x)users.set(id,x);}
 if(a.length){const [x]:any=await rawPool.query('SELECT id,user_id,branch_id,action,module_key,record_id,details,created_at FROM audit_logs WHERE id IN (?)',[a]);
  for(const y of x)audits.set(y.id,{...y,details:fromColumn(y.details),created_at:new Date(y.created_at).toISOString()});}
 return items.map(i=>{if(i.del||i.same)return i;
  if(i.e==='r'){const y=recs.get(i.id);return y?{...i,m:y.module_key,b:y.branch_id,s:y.status,p:fromColumn(y.payload),by:y.updated_by,c:new Date(y.created_at).toISOString(),u:new Date(y.updated_at).toISOString()}:{...i,del:1 as const};}
  const row=(i.e==='u'?users:audits).get(i.id);return row?{...i,row}:{...i,del:1 as const};});
}
/** the host's copy of these records as they are now (a device putting its own copy right) */
export const rowsNow=(ids:string[],users:string[])=>fill([...ids.map(id=>({e:'r' as const,id,seq:0})),...users.map(id=>({e:'u' as const,id,seq:0}))]);

/** what the host holds, as fingerprints, for a device to compare with its own: [id, fingerprint, changed at] */
export async function fingerprints(after:string,limit:number,hash=true){
 if(!hash){const [x]:any=await rawPool.query('SELECT id FROM resource_records WHERE id>? ORDER BY id LIMIT ?',[after,limit]);return x.map((y:any)=>[y.id]);}
 const [r]:any=await rawPool.query('SELECT id,module_key,branch_id,payload,status,updated_at FROM resource_records WHERE id>? ORDER BY id LIMIT ?',[after,limit]);
 return r.map((x:any)=>[x.id,hashRec({module:x.module_key,branch:x.branch_id,status:x.status,payload:fromColumn(x.payload)}),+new Date(x.updated_at)]);
}
/** which of these history lines the host does not have */
export async function missingAudits(ids:string[]):Promise<string[]>{if(!ids.length)return [];const [r]:any=await rawPool.query('SELECT id FROM audit_logs WHERE id IN (?)',[ids]);const have=new Set(r.map((x:any)=>x.id));return ids.filter(i=>!have.has(i));}
export async function deletedIds():Promise<string[]>{const [r]:any=await rawPool.query("SELECT record_id FROM sync_versions WHERE entity='record' AND deleted=1");return r.map((x:any)=>x.record_id);}
/** the people and branches, which a new device needs before anything else because the records point at them */
export async function people(){
 const [b]:any=await rawPool.query('SELECT id,name,code,address,timezone,status FROM branches');const [u]:any=await rawPool.query('SELECT id FROM users');
 return {branches:b,users:await fill(u.map((x:any)=>({e:'u' as const,id:x.id,seq:0})))};
}
