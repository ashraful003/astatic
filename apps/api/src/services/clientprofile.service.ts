// Client card → Custom fields (definitions kept in settings "patients.customFields") and Edit Client → Sharing & Privacy.
import {Actor,loadOne} from './store';
import {HttpError} from './record.service';
import {sys,find,findAll,patchRow} from './hooks.service';
import {can} from './permissions';
import {pool} from '../db/pool';

export type CustomField={id:string;category:string;label:string;type:'text'|'number'|'date'|'select'|'yesno'|'textarea';options:string[]};
const KEY='patients.customFields';const TYPES=['text','number','date','select','yesno','textarea'];
const row=()=>find('settings',r=>r.payload.key===KEY&&r.status!=='archived');
const clean=(s:any,max=80)=>String(s??'').trim().slice(0,max);

export async function getCustomFields(actor:Actor){
 const r=await row();let fields:CustomField[]=[];
 if(r)try{const x=JSON.parse(String(r.payload.value||'[]'));if(Array.isArray(x))fields=x;}catch{}
 return {fields,canEdit:await can(actor.role,'settings','edit')};
}
export async function saveCustomFields(input:any,actor:Actor){
 if(!(await can(actor.role,'settings','edit')))throw new HttpError(403,'Only people who can change settings can edit custom fields.');
 const list:any[]=Array.isArray(input?.fields)?input.fields:[];if(list.length>200)throw new HttpError(400,'Up to 200 custom fields.');
 const seen=new Set<string>();const fields:CustomField[]=list.map((f,i)=>{const label=clean(f.label);if(!label)throw new HttpError(400,`Field ${i+1} needs a name.`);const category=clean(f.category)||'General';const type=TYPES.includes(f.type)?f.type:'text';
  const options=type==='select'?[...new Set<string>((Array.isArray(f.options)?f.options:String(f.options||'').split(',')).map((o:any)=>clean(o,60)).filter(Boolean))]:[];
  if(type==='select'&&!options.length)throw new HttpError(400,`"${label}" is a drop-down: add at least one option.`);
  const k=(category+'|'+label).toLowerCase();if(seen.has(k))throw new HttpError(400,`"${label}" appears twice in ${category}.`);seen.add(k);
  return {id:clean(f.id,40)||`cf_${Date.now().toString(36)}_${i}`,category,label,type,options};});
 const value=JSON.stringify(fields);const r=await row();
 if(r)await patchRow(r,{value},actor,['Custom fields changed',`${fields.length} field(s)`]);
 else await sys('settings',{key:KEY,value,group:'lists',description:'Client custom fields shown on the client card'},'active',actor);
 return getCustomFields(actor);
}

// Values for one client, plus sharing & privacy choices. Hidden fields, so they go through this route.
const PRIVACY=['marketingEmail','marketingSms','marketingWhatsapp','marketingPhone','newsletter','shareWithGp','portalAccess','photoConsent','recordSharing'];
export async function saveClientExtras(id:string,input:any,actor:Actor){
 const r=await loadOne('patients',id,actor);if(!r)throw new HttpError(404,'Client not found');const patch:Record<string,any>={};
 if(input.customFields&&typeof input.customFields==='object'){const {fields}=await getCustomFields(actor);const v:Record<string,any>={...(r.payload.customFields||{})};
  for(const [k,val] of Object.entries(input.customFields)){const f=fields.find(x=>x.id===k);if(!f)continue;const s=clean(val,1000);
   if(f.type==='number'&&s&&isNaN(Number(s)))throw new HttpError(400,`${f.label} must be a number.`);if(f.type==='select'&&s&&!f.options.includes(s))throw new HttpError(400,`Pick a listed option for ${f.label}.`);
   if(f.type==='date'&&s&&!/^\d{4}-\d{2}-\d{2}$/.test(s))throw new HttpError(400,`${f.label} must be a date.`);v[k]=f.type==='yesno'?(s==='Yes'||s==='true'?'Yes':s?'No':''):s;}
  patch.customFields=v;}
 if(input.privacy&&typeof input.privacy==='object'){const v:Record<string,any>={...(r.payload.privacy||{})};for(const k of PRIVACY)if(k in input.privacy)v[k]=!!input.privacy[k];if('sharedWith' in input.privacy)v.sharedWith=clean(input.privacy.sharedWith,300);v.updatedAt=new Date().toISOString();v.updatedBy=actor.name||actor.email||actor.id;patch.privacy=v;}
 if(!Object.keys(patch).length)throw new HttpError(400,'Nothing to save.');
 await patchRow(r,patch,actor,[patch.privacy?'Sharing & privacy updated':'Custom fields updated']);
 return {ok:true,customFields:patch.customFields??r.payload.customFields??{},privacy:patch.privacy??r.payload.privacy??{}};
}

// Client card → Visibility & ownership: who can see the client, its main location, primary and secondary owners.
const RULES=['owners','team','appointment','location','clinicians','everyone'];
async function staffNames(){if(process.env.NODE_ENV==='test')return [] as string[];const [rows]:any=await pool.query("SELECT name FROM users WHERE status='active' OR status IS NULL ORDER BY name");return [...new Set<string>(rows.map((r:any)=>String(r.name||'')).filter(Boolean))];}
export async function getVisibility(id:string,actor:Actor){
 const r=await loadOne('patients',id,actor);if(!r)throw new HttpError(404,'Client not found');
 const branches=(await findAll('branches',x=>x.status!=='archived')).map(x=>String(x.payload.name));
 const v=r.payload.visibility||{};return {visibility:{rule:RULES.includes(v.rule)?v.rule:'everyone',location:v.location||'',primaryOwner:v.primaryOwner||r.payload.assignedDoctor||'',secondaryOwners:Array.isArray(v.secondaryOwners)?v.secondaryOwners:[],updatedAt:v.updatedAt||''},branches,staff:await staffNames(),canEdit:await can(actor.role,'patients','edit')};
}
export async function saveVisibility(id:string,input:any,actor:Actor){
 const r=await loadOne('patients',id,actor);if(!r)throw new HttpError(404,'Client not found');
 const rule=String(input.rule||'');if(!RULES.includes(rule))throw new HttpError(400,'Pick who can see this client.');
 const branches=(await findAll('branches',x=>x.status!=='archived')).map(x=>String(x.payload.name));const staff=await staffNames();
 const location=clean(input.location);if(location&&!branches.includes(location))throw new HttpError(400,'Pick a location from your branches.');
 if(rule==='location'&&!location)throw new HttpError(400,'"This location only" needs a location.');
 const primaryOwner=clean(input.primaryOwner);if(primaryOwner&&staff.length&&!staff.includes(primaryOwner))throw new HttpError(400,'Pick the primary owner from your team.');
 if(rule==='owners'&&!primaryOwner)throw new HttpError(400,'"Owners only" needs a primary owner.');
 const secondaryOwners=[...new Set<string>((Array.isArray(input.secondaryOwners)?input.secondaryOwners:[]).map((x:any)=>clean(x)))].filter(x=>x&&x!==primaryOwner&&(!staff.length||staff.includes(x))).slice(0,20);
 const visibility={rule,location,primaryOwner,secondaryOwners,updatedAt:new Date().toISOString(),updatedBy:actor.name||actor.email||actor.id};
 await patchRow(r,{visibility},actor,['Visibility & ownership changed',`${rule}${primaryOwner?` · owner ${primaryOwner}`:''}`]);
 return getVisibility(id,actor);
}
