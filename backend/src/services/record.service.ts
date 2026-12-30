import {resourceByKey,ResourceDef,FieldDef} from '../modules/registry';
import {clinicToday,clinicNow,clinicDay} from './clock';
import {audit} from './audit.service';
import {checkUploads} from './uploads';
import {Actor,Row,loadAll,loadOne,insertRow,saveRow,removeRow,resetMemory as resetStore} from './store';
import {beforeSave,afterSave,beforeList} from './hooks.service';
import {knownOptions,loadOptionOverrides} from './options.service';
import {packageSessionsFor} from './packagesessions.service';
import {folderOnly} from './permissions';
// a nurse works from the calendar: who is booked, when and for what, but not the booking's contact details, age or notes
const FOLDER_HIDES=['phone','email','age','area','notes'];
async function withHints(key:string,def:ResourceDef,rows:Row[],actor?:Actor){let m=rows.map(r=>maskRow(def,r));if(key!=='appointments')return m;
 if(actor&&await folderOnly(actor.role))m=m.map(r=>{const payload={...r.payload};for(const k of FOLDER_HIDES)delete payload[k];return {...r,payload};});const ps=await packageSessionsFor(rows);return m.map(r=>({...r,hints:{packageSessions:ps.get(r.id)||0}}));}
export type {Actor,Row};
export class HttpError extends Error{constructor(public status:number,message:string){super(message)}}
export const resetMemory=()=>resetStore();
export const today=()=>clinicToday();
export const nowIso=()=>clinicNow();
export const money=(n:number)=>Math.round((Number(n)||0)*100)/100;
export function normalizePhone(p:any){let s=String(p||'').replace(/[^\d+]/g,'');if(!s)return '';if(s.startsWith('00'))s='+'+s.slice(2);if(s.startsWith('+'))return s;if(s.startsWith('880'))return '+'+s;if(s.startsWith('0'))return '+880'+s.slice(1);return '+880'+s;}
export const normalizeEmail=(e:any)=>String(e||'').trim().toLowerCase();
export const res=(key:string):ResourceDef=>{const r=resourceByKey(key);if(!r)throw new HttpError(404,'Unknown module');return r;};
const MASK='••••••';

function coerce(f:FieldDef,v:any,errors:string[],resKey?:string){
 if(v===undefined||v===null||v==='')return v===''?'':v;
 switch(f.type){
  case 'number':case 'currency':{const n=Number(String(v).replace(/,/g,''));if(!Number.isFinite(n)){errors.push(`${f.label} must be a number`);return v;}if(f.type==='currency')return money(n);return n;}
  case 'boolean':return v===true||v==='true'||v==='yes'||v==='on'||v==='1'||v===1;
  case 'email':{const s=String(v).trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))errors.push(`${f.label} is not a valid email`);return s;}
  case 'phone':{const s=String(v).trim();if(!/^[+\d][\d\s\-()]{5,19}$/.test(s))errors.push(`${f.label} is not a valid phone number`);return s;}
  case 'date':{const s=String(v).slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||isNaN(Date.parse(s)))errors.push(`${f.label} must be a valid date`);return s;}
  case 'datetime':{const s=String(v).slice(0,16);if(isNaN(Date.parse(s)))errors.push(`${f.label} must be a valid date and time`);return s;}
  case 'time':{const s=String(v);if(!/^\d{2}:\d{2}$/.test(s))errors.push(`${f.label} must be a time (HH:MM)`);return s;}
  case 'select':{const s=String(v);if(f.options){const known=resKey?knownOptions(resKey,f.key):[];const allowed=known.length?known:f.options;
   if(!allowed.includes(s))errors.push(`${f.label} must be one of: ${[...new Set(allowed)].join(', ')}`);}return s;}
  case 'list':return Array.isArray(v)?v:String(v).split(',').map(x=>x.trim()).filter(Boolean);
  case 'file':return typeof v==='object'?v:{name:String(v)};
  default:return typeof v==='string'?v.trim():v;
 }
}
export function validate(def:{fields?:FieldDef[];key?:string},data:any,opts:{partial?:boolean;system?:boolean;skipRequired?:boolean}={}):Record<string,any>{
 checkUploads(data);
 const out:Record<string,any>={};const errors:string[]=[];const fields=def.fields||[];
 for(const f of fields){
  if(!opts.system&&(f.readOnly||f.hidden)&&f.type!=='secret'){continue;}
  const has=Object.prototype.hasOwnProperty.call(data,f.key);
  if(!has){if(!opts.partial&&!opts.skipRequired&&f.required)errors.push(`${f.label} is required`);continue;}
  if(f.type==='secret'&&String(data[f.key])===MASK)continue;
  if(typeof data[f.key]==='string'&&data[f.key].length>20000)errors.push(`${f.label} is too long (20,000 characters maximum)`);
  const v=coerce(f,data[f.key],errors,def.key);
  if(!opts.system&&(f.type==='currency'||f.type==='number')&&typeof v==='number'&&v<0)errors.push(`${f.label} cannot be negative`);
  if(f.required&&(v===''||v===null||v===undefined)&&!opts.skipRequired)errors.push(`${f.label} is required`);
  out[f.key]=v;
 }
 if(errors.length)throw new HttpError(400,errors.join('; '));
 return out;
}
export const maskRow=(def:ResourceDef,row:Row):Row=>{const secrets=def.fields.filter(f=>f.type==='secret');if(!secrets.length)return row;const payload={...row.payload};for(const f of secrets)if(payload[f.key])payload[f.key]=MASK;return {...row,payload};};
export function addActivity(payload:Record<string,any>,actor:Actor,action:string,note=''){const list=Array.isArray(payload.activity)?payload.activity:[];list.unshift({at:new Date().toISOString(),by:actor.email||actor.id,action,note});payload.activity=list.slice(0,200);}

export type ListOpts={statuses?:string[];where?:Record<string,any>;whereNot?:Record<string,any>;special?:string;dateField?:string;from?:string;to?:string;f?:Record<string,string>};
const eq=(a:any,b:any)=>String(a??'').toLowerCase()===String(b??'').toLowerCase();
export function matches(row:Row,def:ResourceDef,q:string,status:string,o:ListOpts){
 const p=row.payload;
 if(status&&row.status!==status)return false;
 if(o.statuses?.length&&!o.statuses.includes(row.status))return false;
 for(const [k,v] of Object.entries(o.where||{}))if(!eq(p[k],v))return false;
 for(const [k,v] of Object.entries(o.whereNot||{}))if(eq(p[k],v))return false;
 for(const [k,v] of Object.entries(o.f||{}))if(v!==''&&!(Array.isArray(p[k])?p[k].map(String).includes(v):eq(p[k],v)))return false;
 if(o.special==='overdue'&&!(row.status==='pending'&&String(p.dueDate||'')<nowIso()))return false;
 if(o.special==='lowstock'&&!(Number(p.quantity)<=Number(p.reorderLevel)&&row.status!=='archived'))return false;
 if(o.special==='unassigned'&&(String(p.owner||'').trim()!==''||['converted','lost','archived'].includes(row.status)))return false;
 if(o.special==='social'&&!['Facebook','Messenger','Instagram','WhatsApp'].includes(String(p.source)))return false;
 if(o.special==='expiring'&&!(['available','blocked','expired'].includes(row.status)&&Number(p.quantity)>0&&String(p.expiryDate||'')<=clinicToday(Date.now()+60*864e5)))return false;
 if(o.special==='pkgexpiring'&&!(['active','expired'].includes(row.status)&&Number(p.available)>0&&String(p.expiryDate||'')<=clinicToday(Date.now()+30*864e5)))return false;
 if(o.dateField&&(o.from||o.to)){const d=o.dateField==='created_at'?clinicDay(row.created_at):String(p[o.dateField]||'').slice(0,10);if(!d||(o.from&&d<o.from)||(o.to&&d>o.to))return false;}
 if(q){const hay=(def.fields.filter(f=>f.type!=='secret').map(f=>JSON.stringify(p[f.key]??'')).join(' ')+' '+row.status.replace(/_/g,' ')).toLowerCase();for(const w of q.toLowerCase().split(/\s+/).filter(Boolean))if(!hay.includes(w))return false;}
 return true;
}
export async function listRecords(key:string,actor:Actor,q='',status='',page=1,limit=20,sort='created_at',dir='DESC',o:ListOpts={}){
 const def=res(key);await beforeList(key,actor);
 let rows=(await loadAll(key,actor)).filter(r=>matches(r,def,q,status,o));
 const field=def.fields.find(f=>f.key===sort);const asc=String(dir).toUpperCase()==='ASC';
 const val=(r:Row)=>sort==='status'?r.status:sort==='created_at'||sort==='updated_at'?(r as any)[sort]:r.payload[sort];
 // created_at keeps whole seconds, so records saved in the same second tie; a tie keeps the order they were numbered in (PO-00043 is newer
 // than PO-00042), so the record added last is first when the list runs newest first
 const seq=def.autoNumber?.field;
 rows.sort((x,y)=>{const a=val(x),b=val(y);let c:number;if(field&&(field.type==='number'||field.type==='currency'))c=(Number(a)||0)-(Number(b)||0);else c=String(a??'').localeCompare(String(b??''),undefined,{numeric:true});
  if(c===0&&seq&&sort!==seq)c=String(x.payload[seq]??'').localeCompare(String(y.payload[seq]??''),undefined,{numeric:true});return asc?c:-c;});
 const total=rows.length;
 return {data:await withHints(key,def,rows.slice((page-1)*limit,page*limit),actor),pagination:{page,limit,total,totalPages:Math.ceil(total/limit)}};
}
export async function getRecord(key:string,id:string,actor:Actor){const def=res(key);const r=await loadOne(key,id,actor);return r?(await withHints(key,def,[r],actor))[0]:null;}
export async function allRecords(key:string,actor:Actor){return loadAll(key,actor);}

export async function createRecord(key:string,input:any,actor:Actor,opts:{system?:boolean;status?:string;skipRequired?:boolean}={}):Promise<Row&{warnings?:string[]}>{
 const def=res(key);const data=input||{};
 await loadOptionOverrides();
 const payload=validate(def,data,{system:opts.system,skipRequired:opts.skipRequired});
 if(key==='appointments'&&data.override===true)payload.override=true;
 if(opts.system)for(const [k,v] of Object.entries(data))if(k!=='status'&&!(k in payload)&&!def.fields.some(f=>f.key===k)&&v!==undefined)payload[k]=v;
 let status=String(opts.status||(opts.system?data.status:undefined)||def.statuses[0]);
 if(!def.statuses.includes(status)&&!opts.system)status=def.statuses[0];
 const ctx:{warnings:string[]}={warnings:[]};
 const finalStatus=await beforeSave(def,payload,null,actor,ctx,status);
 if(finalStatus)status=finalStatus;
 payload.status=status;addActivity(payload,actor,'Created');
 const row=await insertRow(key,payload,status,actor);
 await audit(actor.id,actor.branchId,'CREATE',key,row.id,{fields:Object.keys(payload).filter(k=>k!=='activity')});
 await afterSave(def,row,null,actor,ctx);
 return Object.assign(maskRow(def,row),{warnings:ctx.warnings});
}
export async function updateRecord(key:string,id:string,input:any,actor:Actor){
 const def=res(key);const old=await loadOne(key,id,actor);if(!old)return null;
 await loadOptionOverrides();
 if(def.immutable)throw new HttpError(409,`${def.label} entries are immutable. Use the available actions instead.`);
 const data={...(input||{})};
 const locked=def.lockedStatuses?.includes(old.status);
 if(locked){const keep=['notes',...(def.lockedAllow||[])];for(const k of Object.keys(data))if(!keep.includes(k)&&k!=='status')delete data[k];
  if(Object.keys(data).filter(k=>k!=='status').length===0&&Object.keys(input||{}).some(k=>k!=='status'))throw new HttpError(409,`This ${def.singular.toLowerCase()} is ${old.status.replace('_',' ')} and locked. Use an adjustment/amendment action to change it.`);}
 delete data.status;
 const patch=validate(def,data,{partial:true});
 if(key==='appointments'&&(input||{}).override===true)patch.override=true;
 const merged={...old.payload,...patch};
 const ctx:{warnings:string[]}={warnings:[]};
 await beforeSave(def,merged,old,actor,ctx,old.status);
 addActivity(merged,actor,'Updated',Object.keys(patch).join(', '));
 const next=await saveRow({...old,payload:{...merged,status:old.status}},actor);
 await audit(actor.id,actor.branchId,'UPDATE',key,id,{fields:Object.keys(patch),...(def.confirmEdit?{before:Object.fromEntries(Object.keys(patch).map(k=>[k,old.payload[k]])),after:patch}:{})});
 await afterSave(def,next,old,actor,ctx);
 return Object.assign(maskRow(def,next),{warnings:ctx.warnings});
}
export async function deleteRecord(key:string,id:string,actor:Actor){
 const def=res(key);const old=await loadOne(key,id,actor);if(!old)return false;
 if(def.immutable||def.noCreate&&def.archiveOnly===undefined)throw new HttpError(409,`${def.label} records cannot be deleted.`);
 if(def.archiveOnly&&def.statuses.includes('archived')){old.status='archived';old.payload.status='archived';addActivity(old.payload,actor,'Archived');await saveRow(old,actor);await audit(actor.id,actor.branchId,'ARCHIVE',key,id,{});return true;}
 if(def.archiveOnly&&def.key==='users'){old.status='disabled';old.payload.status='disabled';await saveRow(old,actor);await audit(actor.id,actor.branchId,'DISABLE',key,id,{});return true;}
 await removeRow(old);await audit(actor.id,actor.branchId,'DELETE',key,id,{});return true;
}
export {insertRow,saveRow,loadAll,loadOne};
