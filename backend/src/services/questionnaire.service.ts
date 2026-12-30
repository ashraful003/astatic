// Client card → EMR → Medical history: the client's health questionnaire, every saved version (change log)
// and sharing it with the client by email / SMS. Kept on the patient record under "questionnaire".
import {Actor,loadOne} from './store';
import {HttpError} from './record.service';
import {patchRow,sendMessage} from './hooks.service';
import {getOrg} from './orgsettings';

type Version={at:string;by:string;answers:Record<string,string>};
const clean=(a:any)=>{const out:Record<string,string>={};if(!a||typeof a!=='object')return out;
 for(const [k,v] of Object.entries(a).slice(0,80))if(/^[a-z][a-zA-Z0-9]{0,40}$/.test(k))out[k]=String(v??'').trim().slice(0,600);return out;};
const state=(p:any)=>{const q=p.questionnaire&&typeof p.questionnaire==='object'?p.questionnaire:{};return {versions:Array.isArray(q.versions)?q.versions as Version[]:[],shares:Array.isArray(q.shares)?q.shares:[]};};

export async function getQuestionnaire(actor:Actor,id:string){
 const row=await loadOne('patients',id,actor);if(!row)throw new HttpError(404,'Patient not found');return state(row.payload);
}
export async function saveQuestionnaire(actor:Actor,id:string,body:any){
 const row=await loadOne('patients',id,actor);if(!row)throw new HttpError(404,'Patient not found');
 const answers=clean(body?.answers);if(!Object.values(answers).some(Boolean))throw new HttpError(400,'Answer at least one question before saving.');
 const s=state(row.payload);const v:Version={at:new Date().toISOString(),by:String(actor.email||actor.id||''),answers};
 const versions=[v,...s.versions].slice(0,20);
 await patchRow(row,{questionnaire:{versions,shares:s.shares}},actor,['Medical history updated',`Version ${versions.length}`]);
 return {versions,shares:s.shares};
}
export async function shareQuestionnaire(actor:Actor,id:string,body:any){
 const row=await loadOne('patients',id,actor);if(!row)throw new HttpError(404,'Patient not found');
 const p=row.payload;const org=await getOrg();const channels=(Array.isArray(body?.channels)?body.channels:[]).filter((c:string)=>['Email','SMS'].includes(c));
 if(!channels.length)throw new HttpError(400,'Choose email, SMS or both.');
 const comment=String(body?.comment||'').trim().slice(0,500);
 const message=`Hello ${p.name}, ${org.org_name||'your clinic'} has shared your medical history questionnaire with you. Please check your answers and tell us about any changes at your next visit${org.org_phone?` or call ${org.org_phone}`:''}.${comment?`\n\n${comment}`:''}`;
 const sent:string[]=[];const failed:string[]=[];
 for(const c of channels){try{await sendMessage(actor,{channel:c,to:String(c==='Email'?p.email||'':p.phone||''),name:String(p.name),message,subject:'Your medical history questionnaire'});sent.push(c);}catch(e:any){failed.push(`${c}: ${e.message}`);}}
 if(!sent.length)throw new HttpError(400,failed.join(' · '));
 const s=state(p);const shares=[{at:new Date().toISOString(),by:String(actor.email||actor.id||''),channels:sent},...s.shares].slice(0,30);
 await patchRow(row,{questionnaire:{versions:s.versions,shares}},actor,['Medical history shared',sent.join(' + ')]);
 return {sent,failed,shares};
}
