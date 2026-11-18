import {Router,Request,Response,NextFunction} from 'express';
import {MODULES,RESOURCES,ROLES,resourceByKey,EDITABLE_OPTIONS} from '../modules/registry';
import {getLists} from '../services/applists.service';
import {resourcesForUi,overridesForUi,effectiveOptions,addOption,renameOption,removeOption} from '../services/options.service';
import {auth} from '../middleware/auth';
import {listRecords,getRecord,createRecord,updateRecord,deleteRecord,allRecords,validate,HttpError,normalizePhone,normalizeEmail,res as resDef,maskRow,today} from '../services/record.service';
import {runAction,bulkAction,permissionFor} from '../services/action.service';
import {can,permissionsFor,AREAS,ACTIONS,areaOf,clearPermissionCache} from '../services/permissions';
import {find,findAll,patchRow,SYSTEM,ACTIVE_APPT} from '../services/hooks.service';
import {loadOne,saveRow} from '../services/store';
import {audit} from '../services/audit.service';

const router=Router();router.use(auth);
const wrap=(fn:(req:Request,res:Response)=>Promise<any>)=>(req:Request,res:Response,next:NextFunction)=>fn(req,res).catch((e:any)=>{
 if(e instanceof HttpError)return res.status(e.status).json({message:e.message});
 console.error(e);res.status(500).json({message:'Internal server error'});
});
const need=(action:string)=>wrap(async(req,_res)=>{void req;});void need;
async function guard(req:Request,key:string,action:string){
 if(!resourceByKey(key))throw new HttpError(404,'Module not found');
 if(!(await can(req.user!.role,key,action)))throw new HttpError(403,`Your role (${req.user!.role}) does not have "${action}" permission on ${key}`);
}
const parseJson=(v:any)=>{try{return v?JSON.parse(String(v)):undefined}catch{return undefined}};

router.get('/',wrap(async(req,res)=>{res.json({modules:MODULES,resources:await resourcesForUi(),roles:ROLES,permissions:await permissionsFor(req.user!.role),areas:AREAS,actions:ACTIONS,optionOverrides:await overridesForUi(),editableOptions:EDITABLE_OPTIONS,lists:await getLists()});}));

// ── clinic-managed dropdown options: add / rename / remove (see options.service.ts)
const optGuard=async(req:Request,action:string)=>{const r=String(req.params.resource);if(!resourceByKey(r))throw new HttpError(404,'Unknown module');await guard(req,r,action);return {resource:r,field:String(req.params.field)};};
router.get('/_options/:resource/:field',wrap(async(req,res)=>{const {resource,field}=await optGuard(req,'view');const e=await effectiveOptions(resource,field);res.json({list:e.list,editable:EDITABLE_OPTIONS.includes(`${resource}.${field}`)});}));
router.post('/_options/:resource/:field',wrap(async(req,res)=>{const {resource,field}=await optGuard(req,'create');res.status(201).json(await addOption(resource,field,req.body?.value,req.user!));}));
router.patch('/_options/:resource/:field',wrap(async(req,res)=>{const {resource,field}=await optGuard(req,'edit');res.json(await renameOption(resource,field,req.body?.from,req.body?.to,req.user!));}));
router.delete('/_options/:resource/:field',wrap(async(req,res)=>{const {resource,field}=await optGuard(req,'archive');res.json(await removeOption(resource,field,String(req.query.value||''),req.user!));}));

// ── availability (doctor slots)
router.get('/appointments/availability',wrap(async(req,res)=>{
 await guard(req,'appointments','view');
 const doctor=String(req.query.doctor||''),date=String(req.query.date||today()),svcName=String(req.query.service||'');
 const svc=svcName?await find('services',r=>String(r.payload.name).toLowerCase()===svcName.toLowerCase()):null;
 const requestedStep=Number(req.query.minutes)||Number(svc?.payload.duration)||0;
 const dow=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(date+'T00:00').getDay()];
 const sched=doctor?await findAll('schedules',r=>r.status==='active'&&String(r.payload.doctor).toLowerCase()===doctor.toLowerCase()):[];
 const blocked=sched.find(s=>['blocked','leave','holiday'].includes(s.payload.type)&&String(s.payload.dateFrom||'')<=date&&date<=String(s.payload.dateTo||s.payload.dateFrom||''));
 if(blocked)return res.json({slots:[],source:'blocked',message:`${doctor} is unavailable (${blocked.payload.type}${blocked.payload.reason?': '+blocked.payload.reason:''})`});
 const availableRows=sched.filter(s=>s.payload.type==='available');
 const dayRows=availableRows.filter(s=>!s.payload.day||s.payload.day===dow);
 // a doctor who has working hours set but none for this weekday is simply not working that day
 if(doctor&&availableRows.length&&!dayRows.length)return res.json({slots:[],source:'schedule',step:Number(availableRows[0].payload.slotMinutes)||30,message:`${doctor} does not work on ${dow}. See their working hours on the Doctors page.`});
 const windows=dayRows.map(s=>[s.payload.startTime||'10:00',s.payload.endTime||'18:00']);
 const source=windows.length?'schedule':'default';if(!windows.length)windows.push(['10:00','19:00']);
 // visit length: the service's duration if one was chosen, otherwise the doctor's own slot length, otherwise 30 minutes
 const step=requestedStep||Number(dayRows.find(s=>Number(s.payload.slotMinutes)>0)?.payload.slotMinutes)||30;
 const booked=doctor?await findAll('appointments',r=>ACTIVE_APPT.includes(r.status)&&String(r.payload.doctor).toLowerCase()===doctor.toLowerCase()&&String(r.payload.dateTime).slice(0,10)===date):[];
 const toMin=(t:string)=>+t.slice(0,2)*60+ +t.slice(3,5);const slots:any[]=[];
 for(const [a,b] of windows)for(let m=toMin(a);m+step<=toMin(b);m+=step){
  const hh=`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
  const clash=booked.find(x=>{const s=toMin(String(x.payload.dateTime).slice(11,16)),e=s+(Number(x.payload.duration)||30);return m<e&&s<m+step;});
  slots.push({time:hh,available:!clash,reason:clash?`Booked: ${clash.payload.customer}`:undefined});
 }
 res.json({slots,source,step});
}));

router.put('/roles/:id/permissions',wrap(async(req,res)=>{
 await guard(req,'roles','manage');
 const row=await loadOne('roles',String(req.params.id),req.user!);if(!row)throw new HttpError(404,'Role not found');
 if(row.payload.roleKey==='super_admin')throw new HttpError(409,'Super Admin permissions cannot be changed');
 const perms=req.body?.permissions||{};const clean:Record<string,string[]>={};
 for(const a of AREAS)clean[a.key]=(Array.isArray(perms[a.key])?perms[a.key]:[]).filter((x:string)=>(ACTIONS as readonly string[]).includes(x));
 await patchRow(row,{permissions:clean},req.user!,['Permissions changed',row.payload.roleKey]);clearPermissionCache();
 await audit(req.user!.id,req.user!.branchId,'PERMISSIONS',  'roles',row.id,{role:row.payload.roleKey});
 res.json({ok:true});
}));

// ── list (supports sub-module filters, calendar ranges, sorting)
router.get('/:key',wrap(async(req,res)=>{
 const key=String(req.params.key);await guard(req,key,'view');
 const q=req.query;const page=Math.max(1,Number(q.page)||1),limit=Math.min(1000,Math.max(1,Number(q.limit)||20));
 const result=await listRecords(key,req.user!,String(q.q||''),String(q.status||''),page,limit,String(q.sort||'created_at'),String(q.dir||'DESC'),{
  statuses:q.statuses?String(q.statuses).split(',').filter(Boolean):undefined,where:parseJson(q.where),whereNot:parseJson(q.whereNot),special:q.special?String(q.special):undefined,
  dateField:q.dateField?String(q.dateField):undefined,from:q.from?String(q.from):undefined,to:q.to?String(q.to):undefined,f:parseJson(q.f)});
 res.json(result);
}));

// ── analytics / grouping
router.get('/:key/stats',wrap(async(req,res)=>{
 const key=String(req.params.key);await guard(req,key,'view');const def=resDef(key);
 const groupBy=String(req.query.groupBy||'status');const statuses=req.query.statuses?String(req.query.statuses).split(','):null;
 const rows=(await allRecords(key,req.user!)).filter(r=>!statuses||statuses.includes(r.status));
 const numeric=key==='products'?['quantity']:def.fields.filter(f=>f.type==='currency'||f.type==='number').map(f=>f.key).slice(0,4);
 const groups=new Map<string,{key:string;count:number;statuses:Record<string,number>;sums:Record<string,number>}>();
 for(const r of rows){const raw=groupBy==='status'?r.status:r.payload[groupBy];const k=Array.isArray(raw)?raw.join(', '):String(raw??'—')||'—';
  const g=groups.get(k)||{key:k,count:0,statuses:{},sums:{}};g.count++;g.statuses[r.status]=(g.statuses[r.status]||0)+1;
  for(const n of numeric)g.sums[n]=Math.round(((g.sums[n]||0)+(Number(r.payload[n])||0))*100)/100;
  if(key==='products')g.sums.stockValue=Math.round(((g.sums.stockValue||0)+(Number(r.payload.quantity)||0)*(Number(r.payload.unitCost)||0))*100)/100;
  groups.set(k,g);}
 res.json({groupBy,total:rows.length,groups:[...groups.values()].sort((a,b)=>b.count-a.count),numeric:key==='products'?[...numeric,'stockValue']:numeric});
}));

// ── duplicates & merge
router.get('/:key/duplicates',wrap(async(req,res)=>{
 const key=String(req.params.key);await guard(req,key,'view');
 const rows=(await allRecords(key,req.user!)).filter(r=>!['archived','merged'].includes(r.status));
 const by=new Map<string,any[]>();
 for(const r of rows){for(const k of [normalizePhone(r.payload.phone)&&'p:'+normalizePhone(r.payload.phone),normalizeEmail(r.payload.email)&&'e:'+normalizeEmail(r.payload.email)].filter(Boolean) as string[]){by.set(k,[...(by.get(k)||[]),r]);}}
 const seen=new Set<string>();const groups:any[]=[];
 for(const [k,list] of by){const uniq=[...new Map(list.map(x=>[x.id,x])).values()];if(uniq.length<2)continue;const sig=uniq.map(x=>x.id).sort().join();if(seen.has(sig))continue;seen.add(sig);
  groups.push({matchedOn:k.startsWith('p:')?'Phone':'Email',value:k.slice(2),members:uniq.map(x=>({id:x.id,name:x.payload.name,phone:x.payload.phone,email:x.payload.email,source:x.payload.source,status:x.status,createdAt:x.created_at}))});}
 res.json({groups});
}));
router.post('/:key/merge',wrap(async(req,res)=>{
 const key=String(req.params.key);await guard(req,key,'edit');if(!['leads','customers'].includes(key))throw new HttpError(400,'Merge is supported for leads and customers');
 const {keepId,mergeIds}=req.body||{};if(!keepId||!Array.isArray(mergeIds)||!mergeIds.length)throw new HttpError(400,'keepId and mergeIds are required');
 const keep=await loadOne(key,keepId,req.user!);if(!keep)throw new HttpError(404,'Record to keep not found');let n=0;
 for(const id of mergeIds){if(id===keepId)continue;
  if(key==='customers'){await runAction('customers',id,'merge',{targetCustomer:keepId},req.user!);n++;}
  else{const dup=await loadOne('leads',id,req.user!);if(!dup)continue;const fill:Record<string,any>={};for(const [k,v] of Object.entries(dup.payload))if(['activity','status'].includes(k)===false&&(keep.payload[k]===undefined||keep.payload[k]===''))fill[k]=v;
   await patchRow(keep,fill,req.user!,['Merged in',dup.payload.name]);await patchRow(dup,{mergedInto:keep.payload.name},req.user!,['Merged',`Into ${keep.payload.name}`],'archived');n++;}}
 await audit(req.user!.id,req.user!.branchId,'MERGE',key,keepId,{mergeIds});
 res.json({ok:true,message:`${n} duplicate(s) merged into "${keep.payload.name}"`});
}));

// ── CSV/XLSX import (rows parsed by the browser). preview=true validates only.
router.post('/:key/import',wrap(async(req,res)=>{
 const key=String(req.params.key);await guard(req,key,'create');const def=resDef(key);
 const rows:any[]=Array.isArray(req.body?.rows)?req.body.rows.slice(0,2000):[];const preview=!!req.body?.preview;
 const valid:any[]=[];const errors:{row:number;message:string}[]=[];
 for(let i=0;i<rows.length;i++){try{validate(def,rows[i]);valid.push(rows[i]);}catch(e:any){errors.push({row:i+2,message:e.message});}}
 if(preview)return res.json({total:rows.length,valid:valid.length,invalid:errors.length,errors:errors.slice(0,50)});
 let created=0;const warnings:string[]=[];
 // a file imported twice must not double the customers: skip anyone whose phone or email is already on file
 const known=(key==='customers'||key==='patients')?(await allRecords(key,req.user!)).filter(x=>x.status!=='merged'&&x.status!=='archived'):[];
 const seen=new Set<string>();for(const x of known){const ph=normalizePhone(x.payload.phone),em=normalizeEmail(x.payload.email);if(ph)seen.add('p:'+ph);if(em)seen.add('e:'+em);}
 for(const r of valid){try{if(known.length||key==='customers'||key==='patients'){const ph=normalizePhone(r.phone),em=normalizeEmail(r.email);if((ph&&seen.has('p:'+ph))||(em&&seen.has('e:'+em)))throw new HttpError(409,`${r.name||'This person'} is already on file (same ${ph&&seen.has('p:'+ph)?'phone':'email'}), so the row was skipped.`);if(ph)seen.add('p:'+ph);if(em)seen.add('e:'+em);}
  const c=await createRecord(key,{...r,status:r.status},req.user!);created++;if(c.warnings?.length&&warnings.length<20)warnings.push(`${r[def.titleField]||''}: ${c.warnings[0]}`);}catch(e:any){errors.push({row:valid.indexOf(r)+2,message:e.message});}}
 await audit(req.user!.id,req.user!.branchId,'IMPORT',key,null,{created,failed:errors.length});
 res.json({created,failed:errors.length,errors:errors.slice(0,50),warnings});
}));
router.post('/:key/export-log',wrap(async(req,res)=>{await guard(req,String(req.params.key),'export');await audit(req.user!.id,req.user!.branchId,'EXPORT',String(req.params.key),null,{rows:Number(req.body?.rows)||0,filter:req.body?.filter||''});res.json({ok:true});}));

// ── actions
async function actionGuard(req:Request,key:string,actionKey:string){
 const def=resourceByKey(key)?.actions.find(a=>a.key===actionKey);if(!def)throw new HttpError(404,`Unknown action "${actionKey}"`);
 if(def.roles?.includes(req.user!.role))return guard(req,key,'view'); // explicitly granted authorised staff (e.g. doctor completing a package session)
 await guard(req,key,permissionFor(def));
}
router.post('/:key/bulk',wrap(async(req,res)=>{
 const {ids,action,input}=req.body||{};if(!Array.isArray(ids)||!ids.length)throw new HttpError(400,'Select at least one record');
 await actionGuard(req,String(req.params.key),String(action));res.json(await bulkAction(String(req.params.key),ids,String(action),input,req.user!));
}));
router.post('/:key/actions/:action',wrap(async(req,res)=>{await actionGuard(req,String(req.params.key),String(req.params.action));res.json(await runAction(String(req.params.key),null,String(req.params.action),req.body,req.user!));}));
router.post('/:key/:id/actions/:action',wrap(async(req,res)=>{await actionGuard(req,String(req.params.key),String(req.params.action));res.json(await runAction(String(req.params.key),String(req.params.id),String(req.params.action),req.body,req.user!));}));

// ── related records (Customer 360, Patient history, ledgers…)
const RELATED:Record<string,[string,string,(r:any,n:any)=>boolean][]>={
 customers:[['Leads','leads',(r,c)=>r.payload.customerId===c.id||r.payload.name===c.payload.name],['Appointments','appointments',(r,c)=>r.payload.customer===c.payload.name],['Invoices','invoices',(r,c)=>r.payload.customer===c.payload.name],['Packages','customerpackages',(r,c)=>r.payload.customer===c.payload.name],['Conversations','conversations',(r,c)=>r.payload.customer===c.payload.name||r.payload.linkedCustomer===c.payload.name],['Feedback','feedback',(r,c)=>r.payload.customer===c.payload.name]],
 patients:[['Appointments','appointments',(r,p)=>r.payload.patient===p.payload.name||r.payload.customer===p.payload.name],['Encounters','encounters',(r,p)=>r.payload.patient===p.payload.name],['Prescriptions','prescriptions',(r,p)=>r.payload.patient===p.payload.name],['Treatment plans','treatmentplans',(r,p)=>r.payload.patient===p.payload.name],['Consents','consents',(r,p)=>r.payload.patient===p.payload.name],['Files','patientfiles',(r,p)=>r.payload.patient===p.payload.name],['Invoices','invoices',(r,p)=>r.payload.customer===p.payload.name||r.payload.patient===p.payload.name]],
 leads:[['Call log','calllogs',(r,l)=>r.payload.leadId===l.id||r.payload.lead===l.payload.name],['Follow-ups','tasks',(r,l)=>r.payload.relatedTo===l.payload.name],['Appointments','appointments',(r,l)=>r.payload.customer===l.payload.name],['Invoices (sale)','invoices',(r,l)=>r.payload.customer===l.payload.name],['Conversations','conversations',(r,l)=>r.payload.customer===l.payload.name]],
 invoices:[['Payments','payments',(r,i)=>r.payload.invoiceNo===i.payload.invoiceNo],['Refunds','refunds',(r,i)=>r.payload.invoiceNo===i.payload.invoiceNo]],
 customerpackages:[['Ledger','packageledger',(r,c)=>r.payload.customerPackage===c.id]],
 packages:[['Sold packages','customerpackages',(r,p)=>r.payload.package===p.payload.name]],
 appointments:[['Encounters','encounters',(r,a)=>r.payload.appointment===a.id]],
 staff:[['Appointments','appointments',(r,s)=>r.payload.doctor===s.payload.name],['Schedules','schedules',(r,s)=>r.payload.doctor===s.payload.name],['Attendance','attendance',(r,s)=>r.payload.staff===s.payload.name]],
 products:[['Batches','batches',(r,p)=>r.payload.product===p.payload.name],['Movements','stockmovements',(r,p)=>r.payload.product===p.payload.name]],
 suppliers:[['Purchase orders','purchaseorders',(r,s)=>r.payload.supplier===s.payload.name]],
 purchaseorders:[['Receipts','goodsreceipts',(r,p)=>r.payload.poNumber===p.payload.poNumber]],
 encounters:[['Prescriptions','prescriptions',(r,e)=>r.payload.encounter===e.id],['Treatment plans','treatmentplans',(r,e)=>r.payload.encounter===e.id]]
};
router.get('/:key/:id/related',wrap(async(req,res)=>{
 const key=String(req.params.key);await guard(req,key,'view');const rec=await loadOne(key,String(req.params.id),req.user!);if(!rec)throw new HttpError(404,'Record not found');
 const groups:any[]=[];
 for(const [label,rk,fn] of RELATED[key]||[]){if(!(await can(req.user!.role,rk,'view')))continue;const d=resDef(rk);
  const rows=(await allRecords(rk,req.user!)).filter(r=>fn(r,rec)).slice(0,25);
  groups.push({label,resource:rk,rows:rows.map(r=>({id:r.id,title:String(r.payload[d.titleField]??r.id),status:r.status,summary:d.columns.slice(1,4).map(c=>r.payload[c]).filter(v=>v!==undefined&&v!=='').map(v=>Array.isArray(v)?v.join(', '):String(v)).join(' · ')}))});}
 // the same person as the other kind of record: a Customer (sales, marketing) and a Patient (clinical) are linked by customerId, or by phone
 let link:any=null;
 if(key==='customers'||key==='patients'){
  const other=key==='customers'?'patients':'customers';
  if(await can(req.user!.role,other,'view')){
   const ph=normalizePhone(rec.payload.phone);
   const hit=(await allRecords(other,req.user!)).find(r=>r.status!=='merged'&&(key==='customers'?r.payload.customerId===rec.id:r.id===rec.payload.customerId)||(!!ph&&normalizePhone(r.payload.phone)===ph&&r.status!=='merged'));
   if(hit){const p=hit.payload;link={resource:other,id:hit.id,title:String(p.name||''),status:hit.status,
    details:(other==='customers'?[['Source',p.source],['Tags',(p.tags||[]).join(', ')],['VIP',p.vip?'Yes':''],['Lifetime value',p.lifetimeValue?`৳ ${Number(p.lifetimeValue).toLocaleString('en-US')}`:''],['Marketing messages',p.marketingConsent?'Allowed':'Not allowed'],['Visits',p.branchVisits]]:[['Patient code',p.patientCode],['Gender',p.gender],['Blood group',p.bloodGroup],['Doctor',p.assignedDoctor],['Allergies',p.allergies],['Alerts',p.alerts]]).filter(([,v])=>v!==undefined&&v!==''&&v!==null).map(([label,value])=>({label,value:String(value)}))};}
  }
 }
 res.json({groups,link,linkable:key==='customers'&&!link&&(await can(req.user!.role,'patients','create'))});
}));

// ── CRUD
router.get('/:key/:id',wrap(async(req,res)=>{await guard(req,String(req.params.key),'view');const row=await getRecord(String(req.params.key),String(req.params.id),req.user!);if(!row)throw new HttpError(404,'Record not found');res.json(row);}));
router.post('/:key',wrap(async(req,res)=>{
 const key=String(req.params.key);await guard(req,key,'create');const d=resDef(key);if(d.noCreate)throw new HttpError(405,`${d.label} cannot be created directly. Use the page buttons.`);
 res.status(201).json(await createRecord(key,req.body||{},req.user!));
}));
router.patch('/:key/:id',wrap(async(req,res)=>{await guard(req,String(req.params.key),'edit');const row=await updateRecord(String(req.params.key),String(req.params.id),req.body||{},req.user!);if(!row)throw new HttpError(404,'Record not found');res.json(row);}));
router.delete('/:key/:id',wrap(async(req,res)=>{await guard(req,String(req.params.key),'archive');const ok=await deleteRecord(String(req.params.key),String(req.params.id),req.user!);if(!ok)throw new HttpError(404,'Record not found');res.status(204).send();}));
void areaOf;void maskRow;void saveRow;void SYSTEM;
export default router;

