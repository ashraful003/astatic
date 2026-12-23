import {Router,Request,Response,NextFunction} from 'express';
import {MODULES,RESOURCES,ROLES,resourceByKey,EDITABLE_OPTIONS} from '../modules/registry';
import {getLists} from '../services/applists.service';
import {resourcesForUi,overridesForUi,effectiveOptions,addOption,renameOption,removeOption} from '../services/options.service';
import {auth} from '../middleware/auth';
import {listRecords,getRecord,createRecord,updateRecord,deleteRecord,allRecords,validate,HttpError,normalizePhone,normalizeEmail,res as resDef,maskRow,today} from '../services/record.service';
import {runAction,bulkAction,permissionFor,createSale,replaceInvoiceLines,saveInvoiceItems,invoicePayments,invoicePayLink,addInvoicePayment,editInvoicePayment,voidInvoicePayment} from '../services/action.service';
import {invoicePdf,invoicePreview} from '../services/invoicedoc.service';
import {poSendPlan,sendPurchaseOrder} from '../services/posend.service';
import {invoiceSendPlan,invoiceSendPdf,invoiceShared} from '../services/invoicesend.service';
import {can,folderOnly,permissionsFor,AREAS,ACTIONS,areaOf,clearPermissionCache,effectiveMatrices,userOverrides,clearOverrideCache,hospitalLocked,HOSPITAL_ONLY} from '../services/permissions';
import {find,findAll,patchRow,SYSTEM,ACTIVE_APPT} from '../services/hooks.service';
import {loadOne,saveRow,loadAll,insertRow,removeRow} from '../services/store';
import {audit} from '../services/audit.service';
import {pool} from '../db/pool';
import {itemTx} from '../db/tx';
import {ensureRxTerms} from '../services/rxterms';
import {getOrg} from '../services/orgsettings';
import {sendMessage,smsNote} from '../services/hooks.service';
import * as qn from '../services/questionnaire.service';
import {consentMeta,submitConsent,patientConsentForms} from '../services/consentform.service';
import {getCustomFields,saveCustomFields,saveClientExtras,getVisibility,saveVisibility} from '../services/clientprofile.service';
import {saveTransfer,receiveTransfer,deleteTransfer,branchStock,createOrders} from '../services/transfer.service';

const router=Router();router.use(auth);
const wrap=(fn:(req:Request,res:Response)=>Promise<any>)=>(req:Request,res:Response,next:NextFunction)=>fn(req,res).catch((e:any)=>{
 if(e instanceof HttpError)return res.status(e.status).json({message:e.message});
 next(e);
});
const need=()=>wrap(async(req,_res)=>{void req;});void need;
async function guard(req:Request,key:string,action:string){
 if(!resourceByKey(key))throw new HttpError(404,'Module not found');
 if(!(await can(req.user!.role,key,action)))throw new HttpError(403,hospitalLocked(req.user!.role,key,action)?HOSPITAL_ONLY:`Your role (${req.user!.role}) does not have "${action}" permission on ${key}`);
}
const parseJson=(v:any)=>{try{return v?JSON.parse(String(v)):undefined}catch{return undefined}};

router.get('/',wrap(async(req,res)=>{res.json({modules:MODULES,resources:await resourcesForUi(),roles:ROLES,permissions:await permissionsFor(req.user!.role,req.user!.id),areas:AREAS,actions:ACTIONS,optionOverrides:await overridesForUi(),editableOptions:EDITABLE_OPTIONS,lists:await getLists()});}));

const optGuard=async(req:Request,action:string)=>{const r=String(req.params.resource);if(!resourceByKey(r))throw new HttpError(404,'Unknown module');await guard(req,r,action);return {resource:r,field:String(req.params.field)};};
router.get('/_options/:resource/:field',wrap(async(req,res)=>{const {resource,field}=await optGuard(req,'view');const e=await effectiveOptions(resource,field);res.json({list:e.list,editable:EDITABLE_OPTIONS.includes(`${resource}.${field}`)});}));
router.post('/_options/:resource/:field',wrap(async(req,res)=>{const {resource,field}=await optGuard(req,'create');res.status(201).json(await addOption(resource,field,req.body?.value,req.user!));}));
router.patch('/_options/:resource/:field',wrap(async(req,res)=>{const {resource,field}=await optGuard(req,'edit');res.json(await renameOption(resource,field,req.body?.from,req.body?.to,req.user!));}));
router.delete('/_options/:resource/:field',wrap(async(req,res)=>{const {resource,field}=await optGuard(req,'archive');res.json(await removeOption(resource,field,String(req.query.value||''),req.user!));}));

// ── find patients by what was recorded at their visits (Patients → Patient List) ──
const lcs=(v:any)=>String(v??'').trim().toLowerCase();
const noteLines=(v:any)=>String(v??'').split(String.fromCharCode(10)).map(x=>x.trim()).filter(x=>x&&x!=='Not recorded');
// "Hair loss — for 7 days (patchy)" -> "Hair loss"; keeps names that really contain brackets, e.g. "Premature Ejaculation (PE)"
const baseName=(line:string,master:Set<string>)=>{const a=line.split(' — ')[0].trim();if(master.has(lcs(a)))return a;const b=a.replace(/\s*\([^)]*\)\s*$/,'').trim();return master.has(lcs(b))?b:a;};
const lineHas=(lines:string[],names:string[])=>names.some(n=>{const b=lcs(n);return lines.some(l=>{const a=lcs(l);return a===b||a.startsWith(b+' (')||a.startsWith(b+' —');});});
async function patientSearchGuard(req:Request){await guard(req,'patients','view');if(!(await can(req.user!.role,'encounters','view')))throw new HttpError(403,'Your role cannot search by visit data (diagnosis, medicines, complaints, tests).');}

router.get('/patients/search-options',wrap(async(req,res)=>{
 await patientSearchGuard(req);const u=req.user as any;
 const [terms,enc,rx,prods]=await Promise.all([ensureRxTerms(u),allRecords('encounters',u),allRecords('prescriptions',u),allRecords('products',u)]);
 const master=(sec:string)=>terms.filter(t=>t.status==='active'&&t.payload.section===sec&&(t.payload.kind||'term')==='term').map(t=>String(t.payload.name));
 const build=(sec:string,field:string)=>{const m=master(sec);const set=new Set(m.map(lcs));const out=new Map<string,string>(m.map(x=>[lcs(x),x]));
  for(const e of enc)for(const l of noteLines(e.payload[field])){const n=baseName(l,set);if(n&&!out.has(lcs(n)))out.set(lcs(n),n);}
  return [...out.values()].sort((a,b)=>a.localeCompare(b)).slice(0,600);};
 const meds=new Map<string,string>();for(const p of prods)if(p.status==='active'&&String(p.payload.name||'').trim())meds.set(lcs(p.payload.name),String(p.payload.name).trim());
 for(const x of rx)if(String(x.payload.medicine||'').trim()&&!meds.has(lcs(x.payload.medicine)))meds.set(lcs(x.payload.medicine),String(x.payload.medicine).trim());
 res.json({diagnosis:build('diagnosis','diagnosis'),complaint:build('complaint','symptoms'),investigation:build('investigation','investigations'),medicine:[...meds.values()].sort((a,b)=>a.localeCompare(b)).slice(0,800)});
}));

// shared by "Search" (list), "Report" and "Analyze" on Patients → Patient List
type FoundVisit={patientId:string;day:string;dx:string[];cc:string[];inv:string[];meds:string[]};
async function runPatientSearch(u:any,b:any){
 const arr=(v:any)=>(Array.isArray(v)?v:[]).map((x:any)=>String(x||'').trim()).filter(Boolean).slice(0,50);
 const sel={diagnosis:arr(b.diagnosis),complaint:arr(b.complaint),investigation:arr(b.investigation),medicine:arr(b.medicine)};
 const isD=(x:any)=>/^\d{4}-\d{2}-\d{2}$/.test(String(x||''));const from=isD(b.from)?String(b.from):'';const to=isD(b.to)?String(b.to):'';
 if(from&&to&&from>to)throw new HttpError(400,'The start date must be on or before the end date.');
 const all=b.match==='all';
 const [enc,rx,patients]=await Promise.all([allRecords('encounters',u),allRecords('prescriptions',u),allRecords('patients',u)]);
 const medsByEnc=new Map<string,string[]>();for(const x of rx){if(x.status==='cancelled')continue;const k=String(x.payload.encounter||'');if(!k)continue;(medsByEnc.get(k)||medsByEnc.set(k,[]).get(k)!).push(String(x.payload.medicine||''));}
 const cats=(Object.keys(sel) as (keyof typeof sel)[]).filter(k=>sel[k].length);
 const byName=new Map<string,any>();for(const p of patients)if(p.status!=='archived')byName.set(lcs(p.payload.name),p);
 const found=new Map<string,{visits:number;last:string;hits:Set<string>}>();const visits:FoundVisit[]=[];
 for(const e of enc){if(e.status==='archived')continue;const p=byName.get(lcs(e.payload.patient));if(!p)continue;
  const day=String(e.payload.visitDate||e.created_at).slice(0,10);if((from&&day<from)||(to&&day>to))continue;
  const meds=medsByEnc.get(e.id)||[];const dx=noteLines(e.payload.diagnosis),cc=noteLines(e.payload.symptoms),inv=noteLines(e.payload.investigations);
  const hit:Record<string,boolean>={diagnosis:lineHas(dx,sel.diagnosis),complaint:lineHas(cc,sel.complaint),investigation:lineHas(inv,sel.investigation),medicine:sel.medicine.some(n=>meds.some(m=>lcs(m)===lcs(n)))};
  if(cats.length&&!(all?cats.every(k=>hit[k]):cats.some(k=>hit[k])))continue;
  const cur=found.get(p.id)||{visits:0,last:'',hits:new Set<string>()};cur.visits++;if(day>cur.last)cur.last=day;
  if(hit.diagnosis)dx.forEach(l=>{if(lineHas([l],sel.diagnosis))cur.hits.add(l.split(' — ')[0]);});
  if(hit.complaint)cc.forEach(l=>{if(lineHas([l],sel.complaint))cur.hits.add(l.split(' — ')[0]);});
  if(hit.investigation)inv.forEach(l=>{if(lineHas([l],sel.investigation))cur.hits.add(l.split(' — ')[0]);});
  if(hit.medicine)meds.filter(m=>sel.medicine.some(n=>lcs(n)===lcs(m))).forEach(m=>cur.hits.add(m));
  found.set(p.id,cur);visits.push({patientId:p.id,day,dx,cc,inv,meds});}
 // nothing chosen at all = everyone
 const live=patients.filter(p=>p.status!=='archived');
 const ids=cats.length||from||to?[...found.keys()]:live.map(p=>p.id);
 const details:Record<string,{visits:number;last:string;matched:string}>={};for(const [id,v] of found)details[id]={visits:v.visits,last:v.last,matched:[...v.hits].slice(0,6).join(', ')};
 return {ids,details,visits,patients:live,from,to};
}
// client card → EMR → Medical history questionnaire (versions + secure share)
router.get('/patients/:id/questionnaire',wrap(async(req,res)=>{await guard(req,'patients','view');res.json(await qn.getQuestionnaire(req.user as any,String(req.params.id)));}));
router.put('/patients/:id/questionnaire',wrap(async(req,res)=>{await guard(req,'patients','edit');res.json(await qn.saveQuestionnaire(req.user as any,String(req.params.id),req.body));}));
router.post('/patients/:id/questionnaire/share',wrap(async(req,res)=>{await guard(req,'patients','edit');res.json(await qn.shareQuestionnaire(req.user as any,String(req.params.id),req.body));}));
// client card → Create → Communication: one email / SMS / WhatsApp to this client (not marketing)
router.post('/patients/:id/message',wrap(async(req,res)=>{await guard(req,'patients','view');
 const row=await loadOne('patients',String(req.params.id),req.user!);if(!row)throw new HttpError(404,'Patient not found');
 const channel=String(req.body?.channel||'');if(!['Email','SMS','WhatsApp'].includes(channel))throw new HttpError(400,'Choose email, SMS or WhatsApp.');
 const message=String(req.body?.message||'').trim().slice(0,4000);if(!message)throw new HttpError(400,'Write the message first.');
 const subject=String(req.body?.subject||'').trim().slice(0,160);
 const to=String(channel==='Email'?row.payload.email||'':row.payload.phone||'');
 const out=await sendMessage(req.user as any,{channel,to,name:String(row.payload.name),message:subject&&channel==='Email'?message:message,subject:subject||undefined});
 res.json({ok:true,result:out});}));
// client card → Insurance: the insurance policies kept on the patient record
router.put('/patients/:id/insurance',wrap(async(req,res)=>{await guard(req,'patients','edit');
 const row=await loadOne('patients',String(req.params.id),req.user!);if(!row)throw new HttpError(404,'Patient not found');
 const list=(Array.isArray(req.body?.policies)?req.body.policies:[]).slice(0,10).map((x:any)=>({insurer:String(x?.insurer||'').trim().slice(0,120),policyNo:String(x?.policyNo||'').trim().slice(0,60),holder:String(x?.holder||'').trim().slice(0,120),phone:String(x?.phone||'').trim().slice(0,40),address:String(x?.address||'').trim().slice(0,240)}));
 if(list.some((x:any)=>!x.insurer||!x.policyNo))throw new HttpError(400,'Each policy needs an insurer and a policy number.');
 const before=Array.isArray(row.payload.insurancePolicies)?row.payload.insurancePolicies.length:0;
 await patchRow(row,{insurancePolicies:list},req.user as any,[list.length>before?'Insurance policy added':'Insurance policies changed',list.map((x:any)=>x.insurer).join(', ')]);
 res.json({policies:list});}));
router.get('/transfers/branch-stock',wrap(async(req,res)=>{await guard(req,'transfers','view');res.json({branches:await branchStock()});}));
router.post('/transfers/save',wrap(async(req,res)=>{await guard(req,'transfers','create');const r=await saveTransfer(req.user as any,null,req.body||{});res.status(201).json({id:r.id,status:r.status,transferNo:r.payload.transferNo});}));
router.put('/transfers/:id/save',wrap(async(req,res)=>{await guard(req,'transfers','edit');const r=await saveTransfer(req.user as any,String(req.params.id),req.body||{});res.json({id:r.id,status:r.status});}));
router.post('/transfers/:id/receive-lines',wrap(async(req,res)=>{await guard(req,'transfers','edit');const r=await receiveTransfer(req.user as any,String(req.params.id),req.body||{});res.json({id:r.id,status:r.status});}));
router.post('/transfers/:id/delete-transfer',wrap(async(req,res)=>{await guard(req,'transfers','archive');const r=await deleteTransfer(req.user as any,String(req.params.id));res.json({id:r.id,status:r.status});}));
router.post('/purchaseorders/create-orders',wrap(async(req,res)=>{await guard(req,'purchaseorders','create');const out=await createOrders(req.user as any,req.body||{});res.status(201).json({orders:out.map(r=>({id:r.id,poNumber:r.payload.poNumber,supplier:r.payload.supplier,status:r.status}))});}));
router.post('/invoices/sale',wrap(async(req,res)=>{await guard(req,'invoices','create');const inv=await createSale(req.user as any,req.body||{});res.status(201).json({id:inv.id,invoiceNo:inv.payload.invoiceNo,total:inv.payload.total});}));
router.put('/invoices/:id/lines',wrap(async(req,res)=>{await guard(req,'invoices','edit');const inv=await replaceInvoiceLines(req.user as any,String(req.params.id),req.body||{});res.json({id:inv.id,total:inv.payload.total});}));
router.put('/invoices/:id/items',wrap(async(req,res)=>{await guard(req,'invoices','edit');const inv=await saveInvoiceItems(req.user as any,String(req.params.id),req.body||{});res.json({id:inv.id,status:inv.status,total:inv.payload.total});}));
router.post('/invoices/:id/pay-link',wrap(async(req,res)=>{await guard(req,'invoices','edit');res.json(await invoicePayLink(req.user as any,String(req.params.id),req.body?.channel?String(req.body.channel):undefined));}));
// the invoice as a PDF file (same layout as Print; ?inline=1 opens it in the browser), and Send → Email / WhatsApp
// with that PDF (invoicesend.service): GET preview is the page the PDF is printed from, for its picture in the message,
// GET send-pdf says what Send will do, POST send-pdf sends it with the PDF attached,
// POST share records that Send opened WhatsApp / a new email on this computer with the PDF link instead
router.get('/invoices/:id/pdf',wrap(async(req,res)=>{await guard(req,'invoices','view');const {fileName,pdf}=await invoicePdf(req.user as any,String(req.params.id));
 const inline=req.query.inline==='1';
 // the browser's PDF viewer does not run under this API's content policy
 if(inline)res.removeHeader('Content-Security-Policy');
 res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`${inline?'inline':'attachment'}; filename="${fileName}"`);res.setHeader('Cache-Control','no-store');res.send(pdf);}));
// Purchase order → Send: email it to the supplier with the quantities set in the Send popup (posend.service)
const apiBase=(req:any)=>process.env.PUBLIC_API_URL||`${req.protocol}://${req.get('host')}`;
router.get('/purchaseorders/:id/send-plan',wrap(async(req,res)=>{await guard(req,'purchaseorders','view');res.json(await poSendPlan(req.user as any,String(req.params.id),apiBase(req)));}));
router.post('/purchaseorders/:id/send',wrap(async(req,res)=>{await guard(req,'purchaseorders','edit');res.json(await sendPurchaseOrder(req.user as any,String(req.params.id),req.body||{},apiBase(req)));}));
router.get('/invoices/:id/preview',wrap(async(req,res)=>{await guard(req,'invoices','view');res.setHeader('Cache-Control','no-store');res.json(await invoicePreview(req.user as any,String(req.params.id)));}));
router.get('/invoices/:id/send-pdf',wrap(async(req,res)=>{await actionGuard(req,'invoices','send');
 res.json(await invoiceSendPlan(req.user as any,String(req.params.id),String(req.query.channel||''),process.env.PUBLIC_API_URL||`${req.protocol}://${req.get('host')}`));}));
router.post('/invoices/:id/send-pdf',wrap(async(req,res)=>{await actionGuard(req,'invoices','send');res.json(await invoiceSendPdf(req.user as any,String(req.params.id),String(req.body?.channel||'')));}));
router.post('/invoices/:id/share',wrap(async(req,res)=>{await actionGuard(req,'invoices','send');res.json(await invoiceShared(req.user as any,String(req.params.id),String(req.body?.channel||'')));}));
router.get('/invoices/:id/payments',wrap(async(req,res)=>{await guard(req,'invoices','view');res.json(await invoicePayments(req.user as any,String(req.params.id)));}));
router.post('/invoices/:id/payments',wrap(async(req,res)=>{await guard(req,'invoices','edit');await guard(req,'payments','create');const p=await addInvoicePayment(req.user as any,String(req.params.id),req.body||{});res.status(201).json({id:p.id,receiptNo:p.payload.receiptNo,status:p.status});}));
router.put('/invoices/:id/payments/:pid',wrap(async(req,res)=>{await guard(req,'invoices','edit');const p=await editInvoicePayment(req.user as any,String(req.params.id),String(req.params.pid),req.body||{});res.json({id:p.id});}));
router.delete('/invoices/:id/payments/:pid',wrap(async(req,res)=>{await guard(req,'invoices','edit');res.json(await voidInvoicePayment(req.user as any,String(req.params.id),String(req.params.pid),String(req.query.reason||req.body?.reason||'')));}));
router.get('/patients/card',wrap(async(req,res)=>{
 const u=req.user as any;const folder=await folderOnly(u.role);if(!folder)await guard(req,'patients','view');
 const id=String(req.query.id||''),name=lcs(req.query.name);
 const pts=await allRecords('patients',u);const p=pts.find(x=>x.id===id)||pts.find(x=>lcs(x.payload.name)===name||lcs(x.payload.patientCode)===name);
 const who=p?lcs(p.payload.name):name;if(!who)throw new HttpError(404,'Patient not found');
 const mine=(r:any)=>[r.payload.patient,r.payload.customer].some((v:any)=>lcs(v)===who);
 const part=async(key:string)=>(await can(u.role,key,'view'))?(await allRecords(key,u)).filter(mine).map(r=>({id:r.id,status:r.status,created_at:r.created_at,...r.payload,activity:undefined})):null;
 // a nurse: the client's name and ID, and their packages; consent forms and images come from their own routes
 if(folder){if(!p)throw new HttpError(404,'Patient not found');const [customerpackages,packageledger]=await Promise.all([part('customerpackages'),part('packageledger')]);
  return res.json({limited:true,patient:{id:p.id,status:p.status,name:p.payload.name,patientCode:p.payload.patientCode||''},appointments:null,invoices:null,encounters:null,prescriptions:null,treatmentplans:null,customerpackages,payments:null,packageledger,notes:[],communications:[]});}
 const [appointments,invoices,encounters,prescriptions,treatmentplans,customerpackages,payments,packageledger]=await Promise.all(['appointments','invoices','encounters','prescriptions','treatmentplans','customerpackages','payments','packageledger'].map(part));
 // notes written on the patient (activity entries called "Note") and everything said to or about them
 const notes=p?(Array.isArray(p.payload.activity)?p.payload.activity:[]).filter((a:any)=>a.action==='Note').map((a:any)=>({at:a.at,by:a.by,text:a.note||''})):[];
 const phone=normalizePhone(p?.payload.phone||'');const email=lcs(p?.payload.email);
 const comms:any[]=[];
 if(await can(u.role,'conversations','view'))for(const r of await allRecords('conversations',u))if([r.payload.customer,r.payload.linkedCustomer,r.payload.profileName].some((v:any)=>lcs(v)===who))comms.push({id:r.id,kind:'message',channel:r.payload.channel||'Inbox',title:r.payload.subject||`Conversation on ${r.payload.channel||'inbox'}`,text:r.payload.lastMessage||'',status:r.status,at:r.payload.lastInboundAt||r.updated_at});
 if(await can(u.role,'calllogs','view'))for(const r of await allRecords('calllogs',u))if(lcs(r.payload.lead)===who||(phone&&normalizePhone(r.payload.phone||'')===phone))comms.push({id:r.id,kind:'call',channel:r.payload.channel||'Phone',title:`Call — ${pretty_(r.payload.outcome||r.status)}`,text:r.payload.summary||'',status:r.status,at:r.payload.calledAt||r.created_at,by:r.payload.agent||''});
 if(await can(u.role,'deliverylog','view'))for(const r of await allRecords('deliverylog',u)){const to=lcs(r.payload.recipient);if((phone&&normalizePhone(r.payload.recipient||'')===phone)||(email&&to===email)||to===who)comms.push({id:r.id,kind:'sent',channel:r.payload.channel||'Message',title:r.payload.subject||'Message sent',text:r.payload.error||'',status:r.status,at:r.payload.sentAt||r.created_at});}
 comms.sort((a,b)=>String(b.at).localeCompare(String(a.at)));
 res.json({patient:p?{id:p.id,status:p.status,created_at:p.created_at,...p.payload,activity:undefined}:{name:req.query.name},appointments,invoices,encounters,prescriptions,treatmentplans,customerpackages,payments,packageledger,notes,communications:comms.slice(0,200)});
}));
const pretty_=(s:string)=>String(s||'').replace(/_/g,' ');
router.post('/patients/search',wrap(async(req,res)=>{
 await patientSearchGuard(req);const r=await runPatientSearch(req.user as any,req.body||{});
 res.json({total:r.ids.length,ids:r.ids,details:r.details});
}));

router.post('/patients/analyze',wrap(async(req,res)=>{
 await patientSearchGuard(req);const u=req.user as any;const r=await runPatientSearch(u,req.body||{});
 const terms=(await ensureRxTerms(u)).filter(t=>t.status==='active');
 const master=(sec:string)=>new Set(terms.filter(t=>t.payload.section===sec&&(t.payload.kind||'term')==='term').map(t=>lcs(t.payload.name)));
 const idSet=new Set(r.ids);const byId=new Map(r.patients.map(p=>[p.id,p]));
 const ageOf=(p:any)=>{const d=String(p?.dateOfBirth||'').slice(0,10);if(d){const bd=new Date(d+'T00:00');if(!isNaN(+bd))return Math.floor((Date.now()-+bd)/31557600000);}const n=Number(p?.age);return p?.age!==''&&p?.age!=null&&Number.isFinite(n)&&n>=0?n:null;};
 const gender:Record<string,number>={};const bands:Record<string,number>={'0–12':0,'13–17':0,'18–59':0,'60+':0,'Not recorded':0};
 for(const id of r.ids){const p=byId.get(id);if(!p)continue;const g=['Female','Male','Other'].includes(p.payload.gender)?p.payload.gender:'Not recorded';gender[g]=(gender[g]||0)+1;
  const a=ageOf(p.payload);bands[a===null?'Not recorded':a<=12?'0–12':a<=17?'13–17':a<=59?'18–59':'60+']++;}
 // visits over time: one point per day / week / month, empty buckets kept so the shape is honest
 const days=r.visits.map(v=>v.day).sort();const lo=r.from||days[0]||'';const hi=r.to||days[days.length-1]||'';
 let series:{unit:string;points:{key:string;visits:number}[]}={unit:'day',points:[]};
 if(lo&&hi){const span=Math.round((Date.parse(hi)-Date.parse(lo))/864e5)+1;const unit=span<=45?'day':span<=200?'week':'month';
  const bucket=(d:string)=>{if(unit==='day')return d;if(unit==='month')return d.slice(0,7);const t=new Date(d+'T00:00:00Z');const dow=(t.getUTCDay()+6)%7;return new Date(t.getTime()-dow*864e5).toISOString().slice(0,10);};
  const cnt:Record<string,number>={};for(const v of r.visits)cnt[bucket(v.day)]=(cnt[bucket(v.day)]||0)+1;
  const keys:string[]=[];let t=Date.parse(lo+'T00:00:00Z');const end=Date.parse(hi+'T00:00:00Z');while(t<=end){const k=bucket(new Date(t).toISOString().slice(0,10));if(keys[keys.length-1]!==k)keys.push(k);t+=864e5;}
  series={unit,points:keys.slice(-60).map(k=>({key:k,visits:cnt[k]||0}))};}
 const per=new Map<string,number>();for(const v of r.visits)per.set(v.patientId,(per.get(v.patientId)||0)+1);
 const once=[...per.values()].filter(n=>n===1).length,repeat=[...per.values()].filter(n=>n>1).length;
 // first ever visit inside the period = a new patient for that period
 const firstEver=new Map<string,string>();
 for(const e of await allRecords('encounters',u)){if(e.status==='archived')continue;const p=r.patients.find(x=>lcs(x.payload.name)===lcs(e.payload.patient));if(!p)continue;const d=String(e.payload.visitDate||e.created_at).slice(0,10);if(!firstEver.has(p.id)||d<firstEver.get(p.id)!)firstEver.set(p.id,d);}
 const inP=(d:string)=>(!r.from||d>=r.from)&&(!r.to||d<=r.to);
 const newPatients=[...per.keys()].filter(id=>idSet.has(id)&&firstEver.has(id)&&inP(firstEver.get(id)!)).length;
 const tally=(pick:(v:FoundVisit)=>string[],sec:string|null,limit=10)=>{const m=sec?master(sec):new Set<string>();const c=new Map<string,{name:string;n:number}>();
  for(const v of r.visits)for(const raw of new Set(pick(v))){const name=sec?baseName(raw,m):raw;if(!name)continue;const k=lcs(name);const x=c.get(k)||{name,n:0};x.n++;c.set(k,x);}
  return [...c.values()].sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name)).slice(0,limit);};
 res.json({patients:r.ids.length,withVisits:per.size,visits:r.visits.length,avgVisits:per.size?Math.round(r.visits.length/per.size*10)/10:0,newPatients,returning:repeat,
  gender:Object.entries(gender).map(([name,n])=>({name,n})).sort((a,b)=>b.n-a.n),ages:Object.entries(bands).map(([name,n])=>({name,n})),
  series,visitsPer:{once,repeat,none:Math.max(0,r.ids.length-per.size)},
  top:{diagnosis:tally(v=>v.dx,'diagnosis'),complaint:tally(v=>v.cc,'complaint'),medicine:tally(v=>v.meds,null),investigation:tally(v=>v.inv,'investigation')}});
}));

router.get('/appointments/availability',wrap(async(req,res)=>{
 await guard(req,'appointments','view');
 const doctor=String(req.query.doctor||''),date=String(req.query.date||today()),svcName=String(req.query.service||'');
 const svc=svcName?await find('services',r=>String(r.payload.name).toLowerCase()===svcName.toLowerCase()):null;
 const requestedStep=Number(req.query.minutes)||Number(svc?.payload.duration)||0;
 const dow=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(date+'T00:00').getDay()];
 const sched=doctor?await findAll('schedules',r=>r.status==='active'&&String(r.payload.doctor).toLowerCase()===doctor.toLowerCase()):[];
 const blocked=sched.find(s=>['blocked','leave','holiday'].includes(s.payload.type)&&String(s.payload.dateFrom||'')<=date&&date<=String(s.payload.dateTo||s.payload.dateFrom||''));
 if(blocked)return res.json({slots:[],source:'blocked',message:`${doctor} is unavailable (${blocked.payload.type}${blocked.payload.reason?': '+blocked.payload.reason:''})`});
 const availableRows=sched.filter(s=>s.payload.type==='available'&&(s.payload.day||!s.payload.dateFrom||(String(s.payload.dateFrom)<=date&&date<=String(s.payload.dateTo||s.payload.dateFrom))));
 const dayRows=availableRows.filter(s=>!s.payload.day||s.payload.day===dow);
 if(doctor&&availableRows.length&&!dayRows.length)return res.json({slots:[],source:'schedule',step:Number(availableRows[0].payload.slotMinutes)||30,message:`${doctor} does not work on ${dow}. See their working hours on the Doctors page.`});
 const windows=dayRows.map(s=>[s.payload.startTime||'10:00',s.payload.endTime||'18:00']);
 const source=windows.length?'schedule':'default';if(!windows.length)windows.push(['10:00','19:00']);
 const step=requestedStep||Number(dayRows.find(s=>Number(s.payload.slotMinutes)>0)?.payload.slotMinutes)||30;
 const booked=doctor?await findAll('appointments',r=>ACTIVE_APPT.includes(r.status)&&String(r.payload.doctor).toLowerCase()===doctor.toLowerCase()&&String(r.payload.dateTime).slice(0,10)===date):[];
 const toMin=(t:string)=>t.slice(0,5)==='23:59'?1440:+t.slice(0,2)*60+ +t.slice(3,5);const slots:any[]=[];const seen=new Set<string>();// overlapping windows must not repeat a time
 for(const [a,b] of windows)for(let m=toMin(a);m+step<=toMin(b);m+=step){if(seen.has(String(m)))continue;seen.add(String(m));
  const hh=`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
  const clash=booked.find(x=>{const s=toMin(String(x.payload.dateTime).slice(11,16)),e=s+(Number(x.payload.duration)||30);return m<e&&s<m+step;});
  slots.push({time:hh,available:!clash,reason:clash?`Booked: ${clash.payload.customer}`:undefined});
 }
 slots.sort((x,y)=>x.time.localeCompare(y.time));
 res.json({slots,source,step});
}));
// the clinic's active doctors by name, for anyone who books appointments: the call center books them but cannot open
// the staff list itself (names only; the same names already show on appointments, the calendar and services)
router.get('/appointments/doctors',wrap(async(req,res)=>{
 await guard(req,'appointments','view');
 const staff=await allRecords('staff',req.user!);
 res.json({doctors:[...new Set(staff.filter(s=>s.payload.role==='doctor'&&s.status==='active').map(s=>String(s.payload.name||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b))});
}));

// Team page: everyone with a login, the permissions their role gives them, timesheets and leave
router.get('/team',wrap(async(req,res)=>{
 await guard(req,'users','view');const u=req.user!;
 // people who can sign in (the login table), so a person's own permissions follow their login
 let users:any[]=[];
 if(process.env.NODE_ENV!=='test'){const [rows]:any=await pool.query('SELECT u.id,u.name,u.email,u.role,u.status,u.last_login,b.name branch FROM users u LEFT JOIN branches b ON b.id=u.branch_id'+(u.role!=='super_admin'&&u.branchId?' WHERE u.branch_id=? OR u.branch_id IS NULL':''),u.role!=='super_admin'&&u.branchId?[u.branchId]:[]);
  users=rows.map((r:any)=>({id:r.id,status:r.status,name:r.name,email:r.email,role:r.role,branch:r.branch||'',lastLogin:r.last_login?new Date(r.last_login).toISOString():''})).sort((a:any,b:any)=>String(a.name).localeCompare(String(b.name)));}
 const ov=await userOverrides();const overrides=Object.fromEntries(users.filter(x=>ov[x.id]).map(x=>[x.id,ov[x.id]]));
 const roles=(await allRecords('roles',u)).map(r=>({id:r.id,roleKey:r.payload.roleKey,label:r.payload.label||r.payload.roleKey,description:r.payload.description||''}));
 const matrix=await effectiveMatrices();
 const staffView=await can(u.role,'attendance','view');
 const timesheets=staffView?(await allRecords('attendance',u)).sort((a,b)=>String(b.payload.date).localeCompare(String(a.payload.date))).slice(0,500).map(r=>({id:r.id,status:r.status,...r.payload,activity:undefined})):null;
 const leave=(await can(u.role,'schedules','view'))?(await allRecords('schedules',u)).filter(r=>['leave','holiday'].includes(r.payload.type)&&r.status!=='archived').sort((a,b)=>String(b.payload.dateFrom||'').localeCompare(String(a.payload.dateFrom||''))).map(r=>({id:r.id,...r.payload,activity:undefined})):null;
 res.json({users,roles,matrix,overrides,me:u.id,areas:AREAS,actions:ACTIONS,canManage:await can(u.role,'roles','manage'),timesheets,leave});
}));
// Team → Schedule: every active staff member and their working hours / leave (the schedules table)
router.get('/team/schedule',wrap(async(req,res)=>{
 await guard(req,'schedules','view');const u=req.user!;
 const staff=(await allRecords('staff',u)).filter(r=>r.status!=='inactive'&&r.status!=='archived').map(r=>({id:r.id,name:r.payload.name,role:r.payload.role||'',designation:r.payload.designation||'',branch:r.payload.branch||'',status:r.status})).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
 const shifts=(await allRecords('schedules',u)).filter(r=>r.status==='active').map(r=>({id:r.id,...r.payload,activity:undefined}));
 const branches=(await allRecords('branches',u)).filter(r=>r.status==='active').map(r=>String(r.payload.name||'')).filter(Boolean);
 res.json({staff,shifts,branches,canCreate:await can(u.role,'schedules','create'),canEdit:await can(u.role,'schedules','edit'),canArchive:await can(u.role,'schedules','archive')});
}));
// one person's own permissions: {areas:{area:[actions]|null}} (null = follow the role again for that area)
router.put('/team/:userId/permissions',wrap(async(req,res)=>{
 await guard(req,'roles','manage');const u=req.user!;const uid=String(req.params.userId);
 const [rows]:any=process.env.NODE_ENV==='test'?[[{id:uid,role:'doctor',name:'Test'}]]:await pool.query('SELECT id,name,role FROM users WHERE id=?',[uid]);const who=rows[0];
 if(!who)throw new HttpError(404,'Team member not found');
 if(who.role==='super_admin')throw new HttpError(409,'Super Admin always has full access and cannot be changed.');
 const body=req.body?.areas||{};const all=await loadAll('userpermissions',SYSTEM);const row=all.find(r=>r.payload.userId===uid);
 const areas:Record<string,string[]>={...(row?.payload.areas||{})};
 for(const a of AREAS){if(!(a.key in body))continue;const v=body[a.key];if(v===null){delete areas[a.key];continue;}
  areas[a.key]=(Array.isArray(v)?v:[]).filter((x:string)=>(ACTIONS as readonly string[]).includes(x));}
 if(uid===u.id&&areas.admin&&!(areas.admin.includes('view')&&areas.admin.includes('manage')))throw new HttpError(409,'You cannot take away your own access to manage permissions.');
 if(row){row.payload={...row.payload,areas,name:who.name};if(Object.keys(areas).length)await saveRow(row,u);else await removeRow(row);}
 else if(Object.keys(areas).length)await insertRow('userpermissions',{userId:uid,name:who.name,areas},'active',u);
 clearOverrideCache();
 await audit(u.id,u.branchId,'PERMISSIONS','users',uid,{person:who.name,areas:Object.keys(body)});
 res.json({ok:true,areas});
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

router.get('/:key',wrap(async(req,res)=>{
 const key=String(req.params.key);await guard(req,key,'view');
 const q=req.query;const page=Math.max(1,Number(q.page)||1),limit=Math.min(1000,Math.max(1,Number(q.limit)||20));
 const result=await listRecords(key,req.user!,String(q.q||''),String(q.status||''),page,limit,String(q.sort||'created_at'),String(q.dir||'DESC'),{
  statuses:q.statuses?String(q.statuses).split(',').filter(Boolean):undefined,where:parseJson(q.where),whereNot:parseJson(q.whereNot),special:q.special?String(q.special):undefined,
  dateField:q.dateField?String(q.dateField):undefined,from:q.from?String(q.from):undefined,to:q.to?String(q.to):undefined,f:parseJson(q.f)});
 res.json(result);
}));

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

router.get('/:key/duplicates',wrap(async(req,res)=>{
 const key=String(req.params.key);await guard(req,key,'view');
 const rows=(await allRecords(key,req.user!)).filter(r=>!['archived','merged'].includes(r.status));
 const by=new Map<string,any[]>();
 for(const r of rows){for(const k of [normalizePhone(r.payload.phone)&&'p:'+normalizePhone(r.payload.phone),normalizeEmail(r.payload.email)&&'e:'+normalizeEmail(r.payload.email)].filter(Boolean) as string[]){by.set(k,[...(by.get(k)||[]),r]);}}
 const seen=new Set<string>();const groups:any[]=[];
 for(const [k,list] of by){const uniq=[...new Map(list.map(x=>[x.id,x])).values()];if(uniq.length<2)continue;const sig=uniq.map(x=>x.id).sort().join();if(seen.has(sig))continue;seen.add(sig);if(uniq.every(x=>uniq.every(y=>y.id===x.id||(x.payload.notDuplicateOf||[]).includes(y.id))))continue;
  groups.push({matchedOn:k.startsWith('p:')?'Phone':'Email',value:k.slice(2),members:uniq.map(x=>({id:x.id,name:x.payload.name,phone:x.payload.phone,email:x.payload.email,source:x.payload.source,status:x.status,createdAt:x.created_at}))});}
 res.json({groups});
}));
router.post('/:key/not-duplicate',wrap(async(req,res)=>{
 const key=String(req.params.key);await guard(req,key,'edit');if(!['leads','customers'].includes(key))throw new HttpError(400,'Supported for leads and customers');
 const ids:string[]=Array.isArray(req.body?.ids)?req.body.ids.map(String):[];if(ids.length<2)throw new HttpError(400,'ids are required');
 for(const id of ids){const r=await loadOne(key,id,req.user!);if(!r)continue;const others=ids.filter(x=>x!==id);await patchRow(r,{notDuplicateOf:[...new Set([...(r.payload.notDuplicateOf||[]),...others])]},req.user!,['Marked not a duplicate',`${others.length} record(s)`]);}
 await audit(req.user!.id,req.user!.branchId,'NOT_DUPLICATE',key,ids[0],{ids});
 res.json({ok:true,message:'Marked as not a duplicate'});
}));
// Appointment → Consent form page: meta (client, doctors), submit, and the client's saved forms.
router.get('/consent-forms/meta',wrap(async(req,res)=>{await guard(req,'consents','view');res.json(await consentMeta(String(req.query.appointment||''),req.user!));}));
router.post('/consent-forms',wrap(async(req,res)=>{await guard(req,'consents','create');res.json(await submitConsent(req.body||{},req.user!));}));
router.get('/patients/:id/consent-forms',wrap(async(req,res)=>{if(!(await can(req.user!.role,'consents','view')))await guard(req,'patients','view');res.json(await patientConsentForms(String(req.params.id),req.user!));}));
// Lead detail → Add services to lead: the treatments a lead is interested in, with price, quantity and discount.
router.put('/leads/:id/services',wrap(async(req,res)=>{
 await guard(req,'leads','edit');const r=await loadOne('leads',String(req.params.id),req.user!);if(!r)throw new HttpError(404,'Lead not found');
 const list:any[]=Array.isArray(req.body?.items)?req.body.items:[];if(list.length>50)throw new HttpError(400,'Up to 50 services.');
 const svc=await findAll('services',x=>x.status!=='archived');const items=list.map((it,i)=>{const s=svc.find(x=>x.id===it.serviceId||x.payload.name===it.service);if(!s)throw new HttpError(400,`Line ${i+1}: pick a service from the list.`);
  const qty=Math.max(1,Math.min(99,Math.round(Number(it.qty)||1)));const price=Math.max(0,Number(it.price??s.payload.price)||0);const discount=Math.max(0,Math.min(price*qty,Number(it.discount)||0));
  return {serviceId:s.id,service:String(s.payload.name),employee:String(it.employee||'').slice(0,80),price,qty,discount};});
 const total=items.reduce((a,x)=>a+x.price*x.qty-x.discount,0);
 await patchRow(r,{quoteItems:items,interestedService:[...new Set([...(Array.isArray(r.payload.interestedService)?r.payload.interestedService:[]).filter((x:string)=>!(r.payload.quoteItems||[]).some((q:any)=>q.service===x)||items.some(i=>i.service===x)),...items.map(x=>x.service)])],estimatedValue:Math.round(total*100)/100},req.user!,['Services updated',items.length?items.map(x=>`${x.service} ×${x.qty}`).join(', '):'Cleared']);
 res.json({ok:true,items,total});
}));
// Client card → Custom fields (definitions) and Edit Client → custom values / Sharing & Privacy.
router.get('/patients/custom-fields',wrap(async(req,res)=>{await guard(req,'patients','view');res.json(await getCustomFields(req.user!));}));
router.put('/patients/custom-fields',wrap(async(req,res)=>{await guard(req,'patients','view');res.json(await saveCustomFields(req.body||{},req.user!));}));
router.get('/patients/:id/visibility',wrap(async(req,res)=>{await guard(req,'patients','view');res.json(await getVisibility(String(req.params.id),req.user!));}));
router.put('/patients/:id/visibility',wrap(async(req,res)=>{await guard(req,'patients','edit');res.json(await saveVisibility(String(req.params.id),req.body||{},req.user!));}));
// client card → client's leads (open / closed, won / lost) for the Leads popover
router.get('/patients/:id/leads',wrap(async(req,res)=>{await guard(req,'patients','view');const p=await loadOne('patients',String(req.params.id),req.user!);if(!p)throw new HttpError(404,'Client not found');let leads:any[]=[];
 if(await can(req.user!.role,'leads','view')){const ph=normalizePhone(p.payload.phone),em=normalizeEmail(p.payload.email);leads=(await findAll('leads',r=>r.status!=='archived'&&(r.payload.patientId===p.id||(!!p.payload.leadId&&r.id===p.payload.leadId)||(!!ph&&normalizePhone(r.payload.phone)===ph)||(!!em&&normalizeEmail(r.payload.email)===em)))).map(r=>({id:r.id,name:r.payload.name,owner:r.payload.owner||'',status:r.status,value:Number(r.payload.estimatedValue)||0,createdAt:r.created_at}));}
 res.json({leads});}));
router.put('/patients/:id/extras',wrap(async(req,res)=>{await guard(req,'patients','edit');res.json(await saveClientExtras(String(req.params.id),req.body||{},req.user!));}));
// Client card → Merge duplicate clients: keep one patient, fill its blank fields from the other, move every
// record that names the other patient (appointments, invoices, notes, consents…) across, then deactivate it.
router.post('/patients/merge',wrap(async(req,res)=>{
 await guard(req,'patients','edit');const {keepId,mergeId}=req.body||{};if(!keepId||!mergeId||keepId===mergeId)throw new HttpError(400,'Pick the record to keep.');
 const keep=await loadOne('patients',String(keepId),req.user!);const dup=await loadOne('patients',String(mergeId),req.user!);if(!keep||!dup)throw new HttpError(404,'Client not found');
 if(['merged','archived'].includes(dup.status))throw new HttpError(400,'That record is already deactivated.');
 const fill:Record<string,any>={};for(const k of ['phone','email','dateOfBirth','age','gender','address','leadSource','bloodGroup','emergencyContact','assignedDoctor','medicalHistory'])if((keep.payload[k]===undefined||keep.payload[k]===''||keep.payload[k]===null)&&dup.payload[k]!==undefined&&dup.payload[k]!=='')fill[k]=dup.payload[k];
 for(const k of ['allergies','alerts']){const a=String(keep.payload[k]||'').trim(),b=String(dup.payload[k]||'').trim();if(b&&!a.includes(b))fill[k]=a?a+'\n'+b:b;}
 for(const k of ['insurancePolicies','interestedService'])if(Array.isArray(dup.payload[k])&&dup.payload[k].length)fill[k]=[...(keep.payload[k]||[]),...dup.payload[k]];
 const from=String(dup.payload.name||''),to=String(keep.payload.name||'');let moved=0;
 for(const m of RESOURCES){if(m.key==='patients')continue;const names=m.fields.map((f:any)=>f.key).filter((k:string)=>['patient','customer','patientName','client'].includes(k));const ids=m.fields.map((f:any)=>f.key).filter((k:string)=>k==='patientId');if(!names.length&&!ids.length)continue;
  const rows=await findAll(m.key,r=>names.some((k:string)=>from&&String(r.payload[k]||'')===from)||ids.some((k:string)=>String(r.payload[k]||'')===dup.id||String(r.payload[k]||'')===dup.payload.patientCode));
  for(const r of rows){const p:Record<string,any>={};for(const k of names)if(String(r.payload[k]||'')===from)p[k]=to;for(const k of ids)if([dup.id,dup.payload.patientCode].includes(String(r.payload[k]||'')))p[k]=r.payload[k]===dup.id?keep.id:keep.payload.patientCode;if(Object.keys(p).length){await patchRow(r,p,req.user!,['Client merged',`${from} → ${to}`]);moved++;}}}
 await patchRow(keep,fill,req.user!,['Merged in',`${from} (${dup.payload.patientCode||dup.id})`]);
 await patchRow(dup,{mergedInto:to},req.user!,['Merged',`Into ${to}`],'inactive');
 await audit(req.user!.id,req.user!.branchId,'MERGE','patients',keep.id,{mergeId:dup.id,moved});
 res.json({ok:true,moved,filled:Object.keys(fill),message:`${from} merged into ${to} · ${moved} record(s) moved`});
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

router.post('/:key/import',wrap(async(req,res)=>{
 const key=String(req.params.key);await guard(req,key,'create');const def=resDef(key);
 const rows:any[]=Array.isArray(req.body?.rows)?req.body.rows.slice(0,2000):[];const preview=!!req.body?.preview;
 const valid:any[]=[];const errors:{row:number;message:string}[]=[];
 for(let i=0;i<rows.length;i++){try{validate(def,rows[i]);valid.push(rows[i]);}catch(e:any){errors.push({row:i+2,message:e.message});}}
 if(preview)return res.json({total:rows.length,valid:valid.length,invalid:errors.length,errors:errors.slice(0,50)});
 let created=0,skipped=0;const warnings:string[]=[];
 const known=(key==='customers'||key==='patients')?(await allRecords(key,req.user!)).filter(x=>x.status!=='merged'&&x.status!=='archived'):[];
 const seen=new Set<string>();for(const x of known){const ph=normalizePhone(x.payload.phone),em=normalizeEmail(x.payload.email);if(ph)seen.add('p:'+ph);if(em)seen.add('e:'+em);}
 for(const r of valid){try{if(known.length||key==='customers'||key==='patients'){const ph=normalizePhone(r.phone),em=normalizeEmail(r.email);if((ph&&seen.has('p:'+ph))||(em&&seen.has('e:'+em)))throw new HttpError(409,`${r.name||'This person'} is already on file (same ${ph&&seen.has('p:'+ph)?'phone':'email'}), so the row was skipped.`);if(ph)seen.add('p:'+ph);if(em)seen.add('e:'+em);}
  const c=await itemTx(null,()=>createRecord(key,{...r,status:r.status},req.user!));created++;if(c.warnings?.length&&warnings.length<20)warnings.push(`${r[def.titleField]||''}: ${c.warnings[0]}`);}catch(e:any){if(e.status===409)skipped++;errors.push({row:valid.indexOf(r)+2,message:e.message});}}
 await audit(req.user!.id,req.user!.branchId,'IMPORT',key,null,{created,failed:errors.length-skipped,skipped,file:String(req.body?.file||'').slice(0,160),batch:String(req.body?.batch||'').slice(0,40)});
 res.json({created,failed:errors.length,skipped,errors:errors.slice(0,50),warnings});
}));
router.post('/:key/export-log',wrap(async(req,res)=>{await guard(req,String(req.params.key),'export');await audit(req.user!.id,req.user!.branchId,'EXPORT',String(req.params.key),null,{rows:Number(req.body?.rows)||0,filter:req.body?.filter||''});res.json({ok:true});}));

async function actionGuard(req:Request,key:string,actionKey:string){
 const def=resourceByKey(key)?.actions.find(a=>a.key===actionKey);if(!def)throw new HttpError(404,`Unknown action "${actionKey}"`);
 if(def.roles?.includes(req.user!.role))return guard(req,key,'view');
 await guard(req,key,permissionFor(def));
}
router.post('/:key/bulk',wrap(async(req,res)=>{
 const {ids,action,input}=req.body||{};if(!Array.isArray(ids)||!ids.length)throw new HttpError(400,'Select at least one record');
 await actionGuard(req,String(req.params.key),String(action));res.json(await bulkAction(String(req.params.key),ids,String(action),input,req.user!));
}));
router.post('/:key/actions/:action',wrap(async(req,res)=>{await actionGuard(req,String(req.params.key),String(req.params.action));res.json(await runAction(String(req.params.key),null,String(req.params.action),req.body,req.user!));}));
router.post('/:key/:id/actions/:action',wrap(async(req,res)=>{await actionGuard(req,String(req.params.key),String(req.params.action));res.json(await runAction(String(req.params.key),String(req.params.id),String(req.params.action),req.body,req.user!));}));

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

router.get('/:key/:id',wrap(async(req,res)=>{await guard(req,String(req.params.key),'view');const row=await getRecord(String(req.params.key),String(req.params.id),req.user!);if(!row)throw new HttpError(404,'Record not found');res.json(row);}));
router.post('/:key',wrap(async(req,res)=>{
 const key=String(req.params.key);await guard(req,key,'create');const d=resDef(key);if(d.noCreate)throw new HttpError(405,`${d.label} cannot be created directly. Use the page buttons.`);
 res.status(201).json(await createRecord(key,req.body||{},req.user!));
}));
router.patch('/:key/:id',wrap(async(req,res)=>{await guard(req,String(req.params.key),'edit');const row=await updateRecord(String(req.params.key),String(req.params.id),req.body||{},req.user!);if(!row)throw new HttpError(404,'Record not found');res.json(row);}));
router.delete('/:key/:id',wrap(async(req,res)=>{await guard(req,String(req.params.key),'archive');const ok=await deleteRecord(String(req.params.key),String(req.params.id),req.user!);if(!ok)throw new HttpError(404,'Record not found');res.status(204).send();}));
void areaOf;void maskRow;void saveRow;void SYSTEM;
export default router;

