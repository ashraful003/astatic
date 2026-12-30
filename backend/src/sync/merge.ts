// How a change made on one device is put together with what happened elsewhere in the meantime. No database in here, so
// every rule can be tested by itself (merge.test.ts).
//
// A device never sends "stock is now 7". It sends "it was 10, I made it 7". When the host already has 8, the device's
// three units come off the 8, and the answer is 5. Money and session counts work the same way (COUNTERS). Lists keep
// what both sides added. Anything else that both sides changed to different values is a real conflict: the later one
// stays, the other is written down so a person can still choose it.
import {createHash} from 'crypto';
import type {RecState} from '../db/tx';

export type FieldDiff={o?:any;n?:any};
export type RecChange=
 |{t:'r';op:'i';id:string;m:string;b:string|null;s:string;p:Record<string,any>;c:string;u?:string|null}
 |{t:'r';op:'r';id:string;m:string;b:string|null;s:string;p:Record<string,any>;c:string;at:number}
 |{t:'r';op:'u';id:string;m:string;s?:[string,string];f:Record<string,FieldDiff>;act?:any[];bh:string;ah?:string;title?:string}
 |{t:'r';op:'d';id:string;m:string;bh:string;title?:string};
export type UserChange={t:'u';op:'i';id:string;row:Record<string,any>}|{t:'u';op:'u';id:string;f:Record<string,FieldDiff>};
export type AuditChange={t:'a';row:Record<string,any>};
export type Change=RecChange|UserChange|AuditChange;
export type SyncTx={id:string;at:number;label:string;target:{m:string;id:string;a:string}|null;actor:{id:string;name?:string;email?:string;role?:string}|null;changes:Change[];final?:boolean};

// numbers that are counted up and down: both sides' changes are added together
export const COUNTERS:Record<string,string[]>={
 products:['quantity'],batches:['quantity'],customers:['lifetimeValue','branchVisits'],
 customerpackages:['purchased','redeemed','adjustments','expired','refunded'],memberships:['points'],giftcards:['sold','redeemed'],
 invoices:['paid'],cashsessions:['cashIn','cashOut'],purchaseorders:['lines[].received'],transfers:['received','lines[].received'],
 leads:['callCount'],promotions:['used'],captureforms:['submissions'],campaigns:['leads','qualifiedLeads','appointments','conversions']};
// values worked out from other values: after a merge they are worked out again (host.ts), so they are never a conflict
export const DERIVED:Record<string,string[]>={
 invoices:['subtotal','tax','total','balance'],customerpackages:['available'],purchaseorders:['total'],cashsessions:['expected'],
 patients:['vip','vipReason'],customers:['vip','vipReason'],automations:['lastRunAt'],tags:['usage'],segments:['members','refreshedAt'],
 leads:['lastContactedAt','score'],conversations:['lastMessage','lastInboundAt']};
const LINES=new Set(['lines','quoteItems','items']);

/** the same text for the same value, whatever order MySQL keeps the keys in */
export function canon(v:any):string{
 if(v===undefined)return 'null';
 if(v===null||typeof v!=='object')return JSON.stringify(v)??'null';
 if(Array.isArray(v))return `[${v.map(canon).join(',')}]`;
 return `{${Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>`${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
}
export const eq=(a:any,b:any)=>a===b||canon(a)===canon(b);
export const hashRec=(r:{module:string;branch:string|null;status:string;payload:any})=>createHash('sha1').update(canon([r.module,r.branch||null,r.status,r.payload])).digest('hex').slice(0,20);
const isObj=(v:any)=>!!v&&typeof v==='object'&&!Array.isArray(v);
const num=(v:any)=>v===undefined||v===null||v===''?0:Number(v);
const round=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;

export type Clash={field:string;base:any;mine:any;theirs:any;kept:'mine'|'theirs'};
type Ctx={module:string;pick:(field:string)=>'mine'|'theirs';clashes:Clash[]};

function mergeList(path:string,base:any[],mine:any[],theirs:any[],c:Ctx):any[]|null{
 const top=path.split(/[.[]/)[0];
 if(LINES.has(top)||[...base,...mine,...theirs].every(isObj)&&base.length===mine.length&&mine.length===theirs.length&&base.length>0){
  // the same rows on both sides: put them together row by row; rows added or removed on both sides is a real conflict
  if(base.length!==mine.length||mine.length!==theirs.length)return null;
  return base.map((b,i)=>isObj(b)&&isObj(mine[i])&&isObj(theirs[i])?mergeObject(`${path}[]`,b,mine[i],theirs[i],c):mergeValue(`${path}[]`,b,mine[i],theirs[i],c));
 }
 const key=(x:any)=>isObj(x)&&x.id!==undefined?`id:${x.id}`:canon(x);
 const inBase=new Set(base.map(key)),inMine=new Set(mine.map(key)),inTheirs=new Set(theirs.map(key));
 const added=mine.filter(x=>!inBase.has(key(x))&&!inTheirs.has(key(x)));
 const kept=theirs.filter(x=>!(inBase.has(key(x))&&!inMine.has(key(x))));
 const front=added.length>0&&!inBase.has(key(mine[0]));
 return front?[...added,...kept]:[...kept,...added];
}
function mergeObject(path:string,base:any,mine:any,theirs:any,c:Ctx):any{
 const out:Record<string,any>={};
 for(const k of new Set([...Object.keys(theirs||{}),...Object.keys(mine||{})])){
  const v=mergeValue(path?`${path}.${k}`:k,base?.[k],mine?.[k],theirs?.[k],c);if(v!==undefined)out[k]=v;}
 return out;
}
// two devices that each sold 4 of 5 both say "1 left": the same value, and still two sales. So a counter, or a list with
// a counter in its lines, is never settled by "both sides say the same"
const counts=(module:string,path:string)=>!!COUNTERS[module]?.some(k=>k===path||k.startsWith(`${path}[`)||k.startsWith(`${path}.`));
export function mergeValue(path:string,base:any,mine:any,theirs:any,c:Ctx):any{
 if(eq(theirs,base))return mine;
 if(eq(mine,base))return theirs;
 if(eq(mine,theirs)&&!counts(c.module,path))return mine;
 if(COUNTERS[c.module]?.includes(path)&&Number.isFinite(num(mine))&&Number.isFinite(num(theirs))&&Number.isFinite(num(base)))return round(num(theirs)+num(mine)-num(base));
 if(DERIVED[c.module]?.includes(path))return c.pick(path)==='mine'?mine:theirs;
 if(isObj(mine)&&isObj(theirs)&&(base===undefined||base===null||isObj(base)))return mergeObject(path,base||{},mine,theirs,c);
 if(Array.isArray(mine)&&Array.isArray(theirs)&&(base===undefined||base===null||base===''||Array.isArray(base))){const l=mergeList(path,Array.isArray(base)?base:[],mine,theirs,c);if(l)return l;}
 const kept=c.pick(path);c.clashes.push({field:path,base,mine,theirs,kept});
 return kept==='mine'?mine:theirs;
}

const HISTORY=200;
/** the history on a record: what both sides wrote, newest first */
export function mergeActivity(theirs:any,mineNew:any[]){
 const list=Array.isArray(theirs)?theirs:[];const have=new Set(list.map(canon));
 const add=mineNew.filter(x=>!have.has(canon(x)));if(!add.length)return list;
 return [...add,...list].map((x,i)=>({x,i})).sort((a,b)=>String(b.x?.at||'').localeCompare(String(a.x?.at||''))||a.i-b.i).map(x=>x.x).slice(0,HISTORY);
}

/** what one save changed, field by field; null when nothing did */
export function diffRecord(id:string,before:RecState|null,after:RecState|null):RecChange|null{
 if(!before&&!after)return null;
 if(!before)return {t:'r',op:'i',id,m:after!.module,b:after!.branch,s:after!.status,p:after!.payload,c:after!.created||new Date().toISOString(),u:after!.by||null};
 const title=titleOf(before.payload);
 if(!after)return {t:'r',op:'d',id,m:before.module,bh:hashRec(before),title};
 const f:Record<string,FieldDiff>={};let act:any[]|undefined;
 for(const k of new Set([...Object.keys(before.payload),...Object.keys(after.payload)])){
  const o=before.payload[k],n=after.payload[k];if(eq(o,n))continue;
  if(k==='status'&&o!==undefined&&n===after.status)continue; // follows the record's own status
  if(k==='activity'&&Array.isArray(n)&&(o===undefined||Array.isArray(o))){const had=new Set((o||[]).map(canon));act=n.filter((x:any)=>!had.has(canon(x)));continue;}
  f[k]={...(o!==undefined?{o}:{}),...(n!==undefined?{n}:{})};}
 const s:[string,string]|undefined=before.status!==after.status?[before.status,after.status]:undefined;
 if(!s&&!act?.length&&!Object.keys(f).length)return null;
 return {t:'r',op:'u',id,m:after.module,...(s?{s}:{}),f,...(act?.length?{act}:{}),bh:hashRec(before),ah:hashRec(after),title}; // the fingerprints before and after
}
export const titleOf=(p:any)=>String(p?.invoiceNo||p?.receiptNo||p?.refundNo||p?.poNumber||p?.transferNo||p?.name||p?.customer||p?.patient||p?.title||p?.product||p?.key||'').slice(0,120);

/** put a change onto the record as it is now. `pick` says which side stays when both changed the same thing */
export function applyChange(cur:RecState|null,ch:RecChange,pick:Ctx['pick']):{next:RecState|null;clashes:Clash[]}{
 if(ch.op==='i'||ch.op==='r')return {next:{module:ch.m,branch:ch.b,status:ch.s,payload:ch.p,created:ch.c},clashes:[]};
 if(ch.op==='d'||!cur)return {next:null,clashes:[]};
 const c:Ctx={module:ch.m,pick,clashes:[]};const payload={...cur.payload};
 for(const [k,d] of Object.entries(ch.f)){const v=mergeValue(k,d.o,d.n,cur.payload[k],c);if(v===undefined)delete payload[k];else payload[k]=v;}
 if(ch.act?.length)payload.activity=mergeActivity(cur.payload.activity,ch.act);
 let status=cur.status;
 if(ch.s){const [o,n]=ch.s;if(cur.status===o||cur.status===n)status=n;else{const kept=pick('status');c.clashes.push({field:'status',base:o,mine:n,theirs:cur.status,kept});if(kept==='mine')status=n;}}
 if('status' in payload)payload.status=status;
 return {next:{...cur,status,payload},clashes:c.clashes};
}
