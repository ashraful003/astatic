import {pool} from './pool';
import {randomUUID} from 'crypto';
import {DEFAULT_LISTS} from '../services/applists.service';

const OLD_MENU_GROUPS=[{"name":"Overview","items":["dashboard"]},{"name":"Growth & Relationships","items":["leads","customers","tasks"]},{"name":"Clinic Operations","items":["appointments","patients","encounters","staff","services","packages"]},{"name":"Stock & Finance","items":["products","suppliers","invoices"]},{"name":"Insights & Control","items":["reports","users","integrations"]}];
const OLD_MENU_LABELS={"campaigns":"Marketing","leads":"Leads","customers":"Customers","tasks":"Tasks","conversations":"Messages","social":"Social Channels","encounters":"Clinical Records","staff":"Doctors","packages":"Packages","products":"Inventory","suppliers":"Suppliers","invoices":"Billing","expenses":"Expenses","reports":"Reports","branches":"Branches","integrations":"Settings"};
const MARK='migration.workflow_v2';
const parse=(p:any)=>typeof p==='string'?JSON.parse(p):p;
const lc=(v:any)=>String(v??'').trim().toLowerCase();
const phone=(v:any)=>String(v??'').replace(/[^\d]/g,'').slice(-10);
const stamp=(d:any)=>new Date(d).toISOString().slice(0,16);

export async function migrateWorkflow(){
 const [done]:any=await pool.query("SELECT id FROM resource_records WHERE module_key='settings' AND JSON_UNQUOTE(JSON_EXTRACT(payload,'$.key'))=? LIMIT 1",[MARK]);
 if(done.length)return;
 const [rows]:any=await pool.query("SELECT id,module_key,payload,status,created_at FROM resource_records WHERE module_key IN ('leads','patients','invoices','settings') ORDER BY created_at ASC");
 const all=rows.map((r:any)=>({...r,payload:parse(r.payload)}));
 const save=(r:any)=>pool.query('UPDATE resource_records SET payload=?,status=? WHERE id=?',[JSON.stringify({...r.payload,status:r.status}),r.status,r.id]);
 const leads=all.filter((r:any)=>r.module_key==='leads'),patients=all.filter((r:any)=>r.module_key==='patients');
 let n=0;
 let max=leads.reduce((m:number,r:any)=>Math.max(m,Number(String(r.payload.leadCode||'').split('-').pop())||0),0);
 for(const l of leads){let ch=false;
  if(!l.payload.leadCode){l.payload.leadCode=`LD-${String(++max).padStart(5,'0')}`;ch=true;}
  if(l.status==='consultation_requested'){l.status='follow_up';ch=true;}
  if(String(l.payload.owner||'').trim()){if(!l.payload.assignedAt){l.payload.assignedAt=stamp(l.created_at);ch=true;}if(l.status==='new'){l.status='assigned';ch=true;}}
  if(ch){await save(l);n++;}}
 for(const p of patients){if(p.payload.leadId)continue;
  const l=leads.find((x:any)=>x.status!=='archived'&&!x.payload.patientId&&((phone(p.payload.phone)!==''&&phone(x.payload.phone)===phone(p.payload.phone))||lc(x.payload.name)===lc(p.payload.name)));
  if(!l)continue;p.payload.leadId=l.id;p.payload.leadCode=l.payload.leadCode;if(!p.payload.leadSource&&l.payload.source)p.payload.leadSource=l.payload.source;
  l.payload.patientId=p.id;if(!l.payload.customerId&&p.payload.customerId)l.payload.customerId=p.payload.customerId;await save(p);await save(l);n++;}
 for(const i of all.filter((r:any)=>r.module_key==='invoices')){let ch=false;
  const pat=patients.find((p:any)=>lc(p.payload.name)===lc(i.payload.patient||i.payload.customer));
  const l=(pat?.payload.leadId&&leads.find((x:any)=>x.id===pat.payload.leadId))||leads.find((x:any)=>x.status!=='archived'&&lc(x.payload.name)===lc(i.payload.customer));
  if(!String(i.payload.salesperson||'').trim()&&l?.payload.owner){i.payload.salesperson=l.payload.owner;ch=true;}
  if(!i.payload.patientCode&&pat?.payload.patientCode){i.payload.patientCode=pat.payload.patientCode;ch=true;}
  if(ch){await save(i);n++;}}
 const lists=all.filter((r:any)=>r.module_key==='settings'&&String(r.payload.key||'').startsWith('list.'));
 const setList=async(name:string,onlyIf?:any)=>{const r=lists.find((x:any)=>x.payload.key===`list.${name}`);if(!r)return;
  if(onlyIf!==undefined){try{if(JSON.stringify(JSON.parse(r.payload.value))!==JSON.stringify(onlyIf))return;}catch{return;}}
  r.payload.value=JSON.stringify(DEFAULT_LISTS[name]);await save(r);n++;};
 await setList('leadJourney');await setList('leadStages');await setList('menuGroups',OLD_MENU_GROUPS);await setList('menuLabels',OLD_MENU_LABELS);
 const [b]:any=await pool.query('SELECT id FROM branches LIMIT 1');
 await pool.query('INSERT INTO resource_records(id,module_key,branch_id,payload,status) VALUES(?,?,?,?,?)',[randomUUID(),'settings',b[0]?.id||null,JSON.stringify({key:MARK,value:new Date().toISOString(),group:'organization',description:'Lead → Sale → Patient workflow data upgrade done',status:'active'}),'active']);
 console.log(`[migrate] workflow upgrade applied (${n} records updated)`);
}
