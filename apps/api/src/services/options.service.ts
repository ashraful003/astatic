// Clinic-managed dropdown options: add / rename / remove values of business dropdowns (see EDITABLE_OPTIONS).
// Stored as records in `dropdownoptions`: kind=base (the built-in values, copied from the registry into MySQL once),
// kind=custom (added value) and kind=hidden (a built-in value removed from the list). Screens and validation read MySQL.
import {RESOURCES,EDITABLE_OPTIONS} from '../modules/registry';
import {Actor,loadAll,saveRow,removeRow,insertRow} from './store';
import {sys,findAll,SYSTEM} from './hooks.service';
import {HttpError} from './record.service';
import {audit} from './audit.service';

type Entry={base:string[];custom:string[];hidden:string[]};
let cache:{at:number;map:Map<string,Entry>}|null=null;
export const invalidateOptions=()=>{cache=null;};
const key=(r:string,f:string)=>`${r}.${f}`;
/** the registry's list: only used to fill MySQL the first time (syncBaseOptions) */
export function registryOptions(resource:string,field:string):string[]{
 const r=RESOURCES.find(x=>x.key===resource);if(!r)return [];
 const f=r.fields.find(x=>x.key===field&&x.options)||r.actions.flatMap(a=>a.inputs||[]).find(x=>x.key===field&&x.options);
 return f?.options||[];
}
/** built-in option list for resource.field, as stored in MySQL (falls back to the registry only before the first sync) */
export function staticOptions(resource:string,field:string):string[]{const e=cache?.map.get(key(resource,field));return e&&e.base.length?e.base:registryOptions(resource,field);}
export async function loadOptionOverrides(){
 if(cache&&Date.now()-cache.at<20000)return cache.map;
 const map=new Map<string,Entry>();
 const ord=new Map<string,[number,string][]>();
 for(const r of await loadAll('dropdownoptions',SYSTEM)){const k=key(r.payload.resource,r.payload.field);const e=map.get(k)||{base:[],custom:[],hidden:[]};const v=String(r.payload.value);
  if(r.payload.kind==='base'){const o=ord.get(k)||[];o.push([Number(r.payload.order)||0,v]);ord.set(k,o);}else (r.payload.kind==='hidden'?e.hidden:e.custom).push(v);map.set(k,e);}
 for(const [k,o] of ord)map.get(k)!.base=o.sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
 cache={at:Date.now(),map};return map;
}
/** every value that was ever valid (built-in + custom + hidden): used so existing records stay editable */
export function knownOptions(resource:string,field:string):string[]{
 const e=cache?.map.get(key(resource,field));return e?[...e.base,...e.custom,...e.hidden]:[];
}
export async function effectiveOptions(resource:string,field:string){
 const map=await loadOptionOverrides();const e=map.get(key(resource,field))||{base:[],custom:[],hidden:[]};
 const base=staticOptions(resource,field);const lc=(s:string)=>s.toLowerCase();
 return {base,custom:e.custom,hidden:e.hidden,list:[...base.filter(b=>!e.hidden.map(lc).includes(lc(b))),...e.custom.filter(c=>!base.map(lc).includes(lc(c)))]};
}
/** overrides for the UI (only keys that have been customised) */
export async function overridesForUi(){
 const map=await loadOptionOverrides();const out:Record<string,string[]>={};
 for(const k of map.keys()){const [r,f]=k.split('.');out[k]=(await effectiveOptions(r,f)).list;}
 return out;
}
const check=(resource:string,field:string)=>{if(!EDITABLE_OPTIONS.includes(key(resource,field)))throw new HttpError(400,'This dropdown is fixed because system workflows depend on its values.');};
const clean=(v:any)=>{const s=String(v??'').trim().replace(/\s+/g,' ');if(!s)throw new HttpError(400,'Enter a value');if(s.length>60)throw new HttpError(400,'Keep the value under 60 characters');return s;};
const rec=async(resource:string,field:string,kind:string,value?:string)=>(await findAll('dropdownoptions',r=>r.payload.resource===resource&&r.payload.field===field&&r.payload.kind===kind&&(value===undefined||r.payload.value.toLowerCase()===value.toLowerCase())));

export async function addOption(resource:string,field:string,raw:string,actor:Actor){
 check(resource,field);const value=clean(raw);const eff=await effectiveOptions(resource,field);
 if(eff.list.some(x=>x.toLowerCase()===value.toLowerCase()))throw new HttpError(409,`"${value}" already exists`);
 const hid=await rec(resource,field,'hidden',value);
 if(hid.length){ // re-adding a removed value brings it back: built-ins are simply un-hidden, custom values become custom again
  const builtin=eff.base.some(b=>b.toLowerCase()===value.toLowerCase());
  for(const h of hid){if(builtin)await removeRow(h);else{h.payload.kind='custom';h.payload.value=value;await saveRow(h,actor);}}
 }else await sys('dropdownoptions',{resource,field,value,kind:'custom'},'active',actor);
 invalidateOptions();await audit(actor.id,actor.branchId,'OPTION_ADD',resource,null,{field,value});return {value,list:(await effectiveOptions(resource,field)).list};
}
export async function removeOption(resource:string,field:string,raw:string,actor:Actor){
 check(resource,field);const value=clean(raw);const eff=await effectiveOptions(resource,field);
 const match=eff.list.find(x=>x.toLowerCase()===value.toLowerCase());if(!match)throw new HttpError(404,'That option does not exist');
 const custom=await rec(resource,field,'custom',match);
 if(custom.length)for(const c of custom){c.payload.kind='hidden';await saveRow(c,actor);} // keep as hidden so records that already use it stay valid
 else await sys('dropdownoptions',{resource,field,value:match,kind:'hidden'},'active',actor);
 const used=(await loadAll(resource,SYSTEM)).filter(r=>String(r.payload[field]??'').toLowerCase()===match.toLowerCase()).length;
 invalidateOptions();await audit(actor.id,actor.branchId,'OPTION_REMOVE',resource,null,{field,value:match,recordsUsing:used});
 return {list:(await effectiveOptions(resource,field)).list,recordsUsing:used};
}
export async function renameOption(resource:string,field:string,fromRaw:string,toRaw:string,actor:Actor){
 check(resource,field);const to=clean(toRaw);const from=clean(fromRaw);const eff=await effectiveOptions(resource,field);
 const match=eff.list.find(x=>x.toLowerCase()===from.toLowerCase());if(!match)throw new HttpError(404,'That option does not exist');
 if(match.toLowerCase()!==to.toLowerCase()&&eff.list.some(x=>x.toLowerCase()===to.toLowerCase()))throw new HttpError(409,`"${to}" already exists`);
 const custom=await rec(resource,field,'custom',match);
 if(custom.length){for(const c of custom){c.payload.value=to;await saveRow(c,actor);}}
 else{await sys('dropdownoptions',{resource,field,value:match,kind:'hidden'},'active',actor);await sys('dropdownoptions',{resource,field,value:to,kind:'custom'},'active',actor);}
 let updated=0;for(const r of await loadAll(resource,SYSTEM)){if(String(r.payload[field]??'').toLowerCase()===match.toLowerCase()){r.payload[field]=to;await saveRow(r,actor);updated++;}}
 invalidateOptions();await audit(actor.id,actor.branchId,'OPTION_RENAME',resource,null,{field,from:match,to,recordsUpdated:updated});
 return {list:(await effectiveOptions(resource,field)).list,recordsUpdated:updated};
}

/** first start: copy every built-in dropdown list from the registry into MySQL (kind=base). Lists already in MySQL are left alone. */
export async function syncBaseOptions(){
 const have=new Set((await loadAll('dropdownoptions',SYSTEM)).filter(r=>r.payload.kind==='base').map(r=>key(r.payload.resource,r.payload.field)));let n=0;
 for(const r of RESOURCES){const seen=new Set<string>();
  for(const f of [...r.fields,...r.actions.flatMap(a=>a.inputs||[])]){if(!f.options||seen.has(f.key))continue;seen.add(f.key);if(have.has(key(r.key,f.key)))continue;
   for(const [i,v] of f.options.entries()){await insertRow('dropdownoptions',{resource:r.key,field:f.key,value:v,kind:'base',order:i},'active',SYSTEM);n++;}}}
 invalidateOptions();return n;
}
/** the module definitions sent to the screens, with every dropdown's values taken from MySQL */
export async function resourcesForUi(){
 await loadOptionOverrides();
 const fix=async(resource:string,f:any)=>f.options?{...f,options:(await effectiveOptions(resource,f.key)).list}:f;
 return Promise.all(RESOURCES.map(async r=>({...r,fields:await Promise.all(r.fields.map(f=>fix(r.key,f))),actions:await Promise.all(r.actions.map(async a=>a.inputs?{...a,inputs:await Promise.all(a.inputs.map(f=>fix(r.key,f)))}:a))})));
}
