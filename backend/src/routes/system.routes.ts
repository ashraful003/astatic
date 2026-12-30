import {errorStatus} from '../db/errors';
import {Router} from 'express';import {auth} from '../middleware/auth';import {pool} from '../db/pool';
import {getOrg,saveOrg} from '../services/orgsettings';import {getSmsPublic,saveSms,sendSmsNow} from '../services/sms';import {getMailPublic,saveMail,sendTestMail} from '../services/mail.service';import {logDelivery} from '../services/hooks.service';import * as reorder from '../services/reorder.service';import {overview,distribute,setAutoAssign,agentReport,saveSettings,reassign} from '../services/distribution';import {dashboard,myWork} from '../services/report.service';import {catalog as reportCatalog,reportOptions,runReport} from '../services/reports';import {can,hospitalAdmin,HOSPITAL_ONLY} from '../services/permissions';import {allRecords} from '../services/record.service';
import {MODULES,resourceByKey} from '../modules/registry';import {listRecords} from '../services/record.service';
import * as an from '../services/analytics.service';
import * as sched from '../services/scheduled.service';
import {getProgramme,saveProgramme} from '../services/loyalty.service';
import {getWarehouse,saveWarehouse} from '../services/warehouse.service';
import {endOfDay,cashRegister} from '../services/eod.service';
import {homeReport} from '../services/homereport.service';
import {stockOverview,bigSpenders} from '../services/stock.service';
import {clinicWeather} from '../services/weather.service';
import {fromColumn} from '../sync/vault';
const router=Router();
router.get('/search',auth,async(req,res)=>{try{
 const q=String(req.query.q||'').trim();if(q.length<2)return res.json({hits:[]});
 const keys=[...new Set(MODULES.flatMap(m=>m.submodules.map(s=>s.resource)))];const hits:any[]=[];
 await Promise.all(keys.map(async k=>{try{const def=resourceByKey(k);if(!def||!(await can(req.user!.role,k,'view')))return;
  const r=await listRecords(k,req.user!,q,'',1,4);for(const x of r.data)if(x.status!=='archived')hits.push({res:k,id:x.id,title:String(x.payload[def.titleField]??x.payload[def.columns[0]]??''),sub:String(x.payload[def.columns.find(c=>c!==def.titleField)||'']??''),status:x.status,type:def.singular});}catch{}}));
 res.json({hits:hits.slice(0,40)});}catch(e:any){console.error(e);res.status(errorStatus(e)).json({message:'Search failed'});}});
router.get('/health',async(_req,res)=>{try{if(process.env.NODE_ENV!=='test')await pool.query('SELECT 1');res.json({status:'ok',service:'revere-api',database:process.env.NODE_ENV==='test'?'test-adapter':'connected'});}catch{res.status(503).json({status:'degraded',database:'unavailable'});}});
router.get('/my-work',auth,async(req,res)=>{try{res.json(await myWork(req.user!,req.query.agent?String(req.query.agent):undefined));}catch(e:any){console.error(e);res.status(errorStatus(e)).json({message:'Could not load your work'});}});
router.get('/dashboard',auth,async(req,res)=>{try{res.json(await dashboard(req.user!,String(req.query.scope||'org')));}catch(e:any){console.error(e);res.status(errorStatus(e)).json({message:'Could not build dashboard'});}});
router.get('/reports/catalog',auth,async(req,res)=>{try{res.json({categories:await reportCatalog(req.user!.role)});}catch(e:any){console.error(e);res.status(errorStatus(e)).json({message:'Could not load reports'});}});
router.get('/reports/options',auth,async(req,res)=>{try{res.json(await reportOptions(req.user!));}catch(e:any){console.error(e);res.status(errorStatus(e)).json({message:'Could not load filter options'});}});
router.get('/reports/run/:key',auth,async(req,res)=>{
 try{res.json(await runReport(String(req.params.key),req.query as any,req.user!));}
 catch(e:any){if(e.status)return res.status(e.status).json({message:e.message});console.error(e);res.status(errorStatus(e)).json({message:'Could not generate this report'});}
});
router.get('/audit',auth,async(req,res)=>{
 if(!(await can(req.user!.role,'settings','view')))return res.status(403).json({message:'Not allowed'});
 if(process.env.NODE_ENV==='test')return res.json({data:[],pagination:{total:0}});
 const q=`%${String(req.query.q||'')}%`;const limit=Math.min(200,Number(req.query.limit)||50),offset=((Number(req.query.page)||1)-1)*limit;
 const [c]:any=await pool.query(`SELECT COUNT(*) n FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id WHERE (a.action LIKE ? OR a.module_key LIKE ? OR u.email LIKE ?)`,[q,q,q]);
 const [rows]:any=await pool.query(`SELECT a.id,a.action,a.module_key,a.record_id,a.details,a.created_at,u.email user_email FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id WHERE (a.action LIKE ? OR a.module_key LIKE ? OR u.email LIKE ?) ORDER BY a.created_at DESC LIMIT ? OFFSET ?`,[q,q,q,limit,offset]);
 for(const r of rows)r.details=fromColumn(r.details);
 res.json({data:rows,pagination:{total:Number(c[0].n),page:Number(req.query.page)||1,limit}});
});
router.get('/integrations/status',auth,async(req,res)=>{
 const rows=await allRecords('integrations',req.user!);
 res.json({providers:rows.map(r=>({key:r.id,label:r.payload.name,configured:r.status==='configured',mode:r.status==='configured'?'credentials-saved':'adapter-ready'}))});
});
router.get('/doctor-availability',auth,async(req,res)=>{try{const {doctorAvailability}=await import('../services/availability.service');res.json(await doctorAvailability(String(req.query.doctor||''),String(req.query.from||''),String(req.query.to||''),req.query.exclude?String(req.query.exclude):undefined));}catch(e:any){if(e?.status){res.status(e.status).json({message:e.message});return;}console.error(e);res.status(errorStatus(e)).json({message:'Could not load the doctor availability'});}});
router.get('/lists',auth,async(_req,res)=>{try{const {getLists}=await import('../services/applists.service');res.json(await getLists());}catch(e:any){console.error(e);res.status(errorStatus(e)).json({message:'Could not load lists'});}});
// Home greeting: the weather where the clinic is ({weather:null} when it is off or cannot be had)
router.get('/weather',auth,async(_req,res)=>{try{res.json({weather:await clinicWeather()});}catch(e:any){console.error(e);res.json({weather:null});}});
router.get('/org',auth,async(_req,res)=>{try{res.json(await getOrg());}catch(e:any){console.error(e);res.status(errorStatus(e)).json({message:'Could not load organization settings'});}});
router.put('/org',auth,async(req,res)=>{try{if(!hospitalAdmin(req.user!.role)){res.status(403).json({message:HOSPITAL_ONLY});return;}res.json(await saveOrg(req.body||{},req.user!));}catch(e:any){if(e.status)return res.status(e.status).json({message:e.message});console.error(e);res.status(errorStatus(e)).json({message:'Could not save'});}});
const isAdmin=(req:any,res:any)=>{if(!['super_admin','clinic_admin'].includes(req.user.role)){res.status(403).json({message:'Only admins can change SMS settings'});return false;}return true;};
router.get('/sms-config',auth,async(req,res)=>{try{if(!isAdmin(req,res))return;res.json(await getSmsPublic(req.user!));}catch(e:any){if(e.status)return res.status(e.status).json({message:e.message});console.error(e);res.status(errorStatus(e)).json({message:'Could not load SMS settings'});}});
router.put('/sms-config',auth,async(req,res)=>{try{if(!isAdmin(req,res))return;res.json(await saveSms(req.body||{},req.user!));}catch(e:any){if(e.status)return res.status(e.status).json({message:e.message});console.error(e);res.status(errorStatus(e)).json({message:'Could not save the SMS settings'});}});
router.post('/sms-test',auth,async(req,res)=>{try{if(!isAdmin(req,res))return;const to=String(req.body?.to||'').trim();if(!to){res.status(400).json({message:'Write the phone number to test with.'});return;}
 const org=(await getOrg()).org_name||'the clinic';const out=await sendSmsNow(req.user!,to,'Test message from '+org+'. If you can read this, SMS sending works.');
 if(!out.attempted){res.status(409).json({message:'Turn on the SMS gateway and save it first.'});return;}
 await logDelivery(req.user!,'SMS',to,'SMS gateway test',out.ok?'':out.detail,out.ok?'delivered':'failed',out.providerId);
 if(!out.ok){res.status(502).json({message:'Test failed: '+out.detail});return;}res.json({ok:true,message:'The gateway accepted the test message for '+to+'.',providerId:out.providerId});}catch(e:any){if(e.status)return res.status(e.status).json({message:e.message});console.error(e);res.status(errorStatus(e)).json({message:'Could not send the test'});}});
// Setup → Clinic email: the account invoices, restock requests and scheduled reports are emailed from (mail.service)
const mailAdmin=(req:any,res:any)=>{if(!['super_admin','clinic_admin'].includes(req.user.role)){res.status(403).json({message:'Only admins can change the clinic’s email'});return false;}return true;};
router.get('/email-config',auth,async(req,res)=>{try{if(!mailAdmin(req,res))return;res.json(await getMailPublic());}catch(e:any){if(e.status)return res.status(e.status).json({message:e.message});console.error(e);res.status(errorStatus(e)).json({message:'Could not load the email settings'});}});
router.put('/email-config',auth,async(req,res)=>{try{if(!mailAdmin(req,res))return;res.json(await saveMail(req.body||{},req.user!));}catch(e:any){if(e.status)return res.status(e.status).json({message:e.message});console.error(e);res.status(errorStatus(e)).json({message:'Could not save the email settings'});}});
router.post('/email-test',auth,async(req,res)=>{try{if(!mailAdmin(req,res))return;res.json(await sendTestMail(req.user!,String(req.body?.to||'').trim()));}catch(e:any){if(e.status)return res.status(e.status).json({message:e.message});console.error(e);res.status(errorStatus(e)).json({message:'Could not send the test email'});}});
const STOCK_ROLES=['super_admin','clinic_admin','branch_manager','inventory_manager'];
const needStock=(req:any,res:any)=>{if(!STOCK_ROLES.includes(req.user.role)){res.status(403).json({message:'Only inventory managers and admins can email suppliers'});return false;}return true;};
router.get('/reorder',auth,async(req,res)=>{try{res.json({...(await reorder.overview()),canAct:STOCK_ROLES.includes(req.user!.role)});}catch(e:any){console.error(e);res.status(errorStatus(e)).json({message:'Could not load low-stock data'});}});
router.post('/reorder/send',auth,async(req,res)=>{try{if(!needStock(req,res))return;const b=req.body||{};res.json({results:b.supplier?[await reorder.sendToSupplier(String(b.supplier),req.user!,'manual',!!b.force)]:await reorder.sendAll(req.user!,'manual',!!b.force)});}catch(e:any){if(e.status)return res.status(e.status).json({message:e.message});console.error(e);res.status(errorStatus(e)).json({message:'Could not send the request'});}});
router.post('/reorder/auto',auth,async(req,res)=>{try{if(!needStock(req,res))return;await reorder.setAutoEmail(!!req.body?.on,req.user!);res.json({autoEmail:!!req.body?.on});}catch(e:any){console.error(e);res.status(errorStatus(e)).json({message:'Could not save the setting'});}});
const MANAGERS=['super_admin','clinic_admin','branch_manager','marketing_manager'];
const needManager=(req:any,res:any)=>{if(!MANAGERS.includes(req.user.role)){res.status(403).json({message:'Only managers can distribute leads'});return false;}return true;};
router.get('/distribution',auth,async(req,res)=>{try{if(!needManager(req,res))return;res.json(await overview());}catch(e:any){console.error(e);res.status(errorStatus(e)).json({message:'Could not load distribution'});}});
router.post('/distribution',auth,async(req,res)=>{try{if(!needManager(req,res))return;res.json(await distribute(req.user!,Array.isArray(req.body?.plan)?req.body.plan:[],!!req.body?.includeUncontacted,String(req.body?.source||'')));}catch(e:any){if(e.status)return res.status(e.status).json({message:e.message});console.error(e);res.status(errorStatus(e)).json({message:'Could not distribute leads'});}});
router.get('/agent-report',auth,async(req,res)=>{try{if(!needManager(req,res))return;res.json(await agentReport(String(req.query.from||''),String(req.query.to||''),String(req.query.agent||'')));}catch(e:any){console.error(e);res.status(errorStatus(e)).json({message:'Could not build the agent report'});}});
router.post('/distribution/auto',auth,async(req,res)=>{try{if(!needManager(req,res))return;await setAutoAssign(!!req.body?.on,req.user!);res.json({autoAssign:!!req.body?.on});}catch(e:any){console.error(e);res.status(errorStatus(e)).json({message:'Could not save the setting'});}});
router.post('/distribution/settings',auth,async(req,res)=>{try{if(!needManager(req,res))return;res.json(await saveSettings(req.user!,req.body||{}));}catch(e:any){if(e.status)return res.status(e.status).json({message:e.message});console.error(e);res.status(errorStatus(e)).json({message:'Could not save the distribution settings'});}});
router.post('/distribution/reassign',auth,async(req,res)=>{try{if(!needManager(req,res))return;res.json(await reassign(req.user!,String(req.body?.from||''),String(req.body?.to||''),!!req.body?.onlyUntouched));}catch(e:any){if(e.status)return res.status(e.status).json({message:e.message});console.error(e);res.status(errorStatus(e)).json({message:'Could not reassign the leads'});}});
// Analytics hub (each user's favourites, folders, custom reports and exports)
const A=(fn:(req:any)=>Promise<any>,code=200)=>async(req:any,res:any)=>{try{res.status(code).json(await fn(req));}catch(e:any){if(e.status)return res.status(e.status).json({message:e.message});console.error(e);res.status(errorStatus(e)).json({message:'Something went wrong in Analytics'});}};
router.get('/analytics',auth,A(req=>an.overview(req.user)));
router.get('/leads/meta',auth,A(req=>an.leadsMeta(req.user)));
router.get('/reports/big-spenders',auth,A(req=>bigSpenders(req.user,{from:String(req.query.from||''),to:String(req.query.to||''),segment:String(req.query.segment||'')})));
router.get('/stock/overview',auth,A(req=>stockOverview(req.user,Number(req.query.days)||30)));
router.get('/cash-register',auth,A(req=>cashRegister(req.user,String(req.query.date||''))));
router.get('/eod',auth,A(req=>endOfDay(req.user,String(req.query.date||''),String(req.query.branch||''))));
// Home → Report: a week, month or year at a glance
router.get('/home-report',auth,A(req=>homeReport(req.user,String(req.query.period||''),String(req.query.date||''))));
// Data Hub: imports people ran (from the audit log), grouped per upload. Admins see everyone's, others their own.
router.get('/loyalty',auth,A(async req=>{if(!(await can(req.user!.role,'loyaltyevents','view')))throw Object.assign(new Error('Not allowed'),{status:403});return {...(await getProgramme()),canEdit:await can(req.user!.role,'settings','edit')};}));
router.put('/loyalty',auth,A(req=>saveProgramme(req.body||{},req.user!)));
router.get('/warehouse',auth,A(req=>getWarehouse(req.user!)));
router.put('/warehouse',auth,A(req=>saveWarehouse(req.body||{},req.user!)));
router.get('/datahub/imports',auth,A(async req=>{
 if(process.env.NODE_ENV==='test')return [];
 const me=req.user!;const all=['super_admin','clinic_admin','branch_manager'].includes(me.role);
 const [rows]:any=await pool.query(`SELECT a.user_id,a.module_key,a.details,a.created_at,u.name user_name FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id WHERE a.action='IMPORT'${all?'':' AND a.user_id=?'} ORDER BY a.created_at DESC LIMIT 1000`,all?[]:[me.id]);
 const ok=new Map<string,boolean>();const out:any[]=[];const by=new Map<string,any>();
 for(const r of rows){const k0=String(r.module_key||'');if(!ok.has(k0))ok.set(k0,await can(me.role,k0,'view'));if(!ok.get(k0))continue;
  const d=fromColumn(r.details);const k=d.batch?`${k0}:${d.batch}`:`${k0}:${r.user_id}:${new Date(r.created_at).toISOString()}`;
  let g=by.get(k);if(!g){g={id:k,object:k0,label:resourceByKey(k0)?.label||k0,file:d.file||'',created:0,skipped:0,failed:0,by:r.user_name||'',at:r.created_at};by.set(k,g);out.push(g);}
  g.created+=Number(d.created)||0;g.skipped+=Number(d.skipped)||0;g.failed+=Number(d.failed)||0;}
 return out.slice(0,Math.min(200,Number(req.query.limit)||50));
}));
router.get('/analytics/scheduled',auth,A(req=>sched.list(req.user)));
router.post('/analytics/scheduled',auth,A(req=>sched.create(req.body||{},req.user),201));
router.patch('/analytics/scheduled/:id',auth,A(req=>sched.update(String(req.params.id),req.body||{},req.user)));
router.delete('/analytics/scheduled/:id',auth,A(req=>sched.remove(String(req.params.id),req.user)));
router.post('/analytics/scheduled/:id/send',auth,A(req=>sched.sendNow(String(req.params.id),req.user)));
router.post('/analytics/favourites',auth,A(req=>an.toggleFavourite(req.user,String(req.body?.report||''))));
router.post('/analytics/folders',auth,A(req=>an.createFolder(req.user,String(req.body?.name||'')),201));
router.patch('/analytics/folders/:id',auth,A(req=>an.renameFolder(req.user,String(req.params.id),String(req.body?.name||''))));
router.delete('/analytics/folders/:id',auth,A(req=>an.deleteFolder(req.user,String(req.params.id))));
router.post('/analytics/folders/:id/items',auth,A(req=>an.folderItem(req.user,String(req.params.id),String(req.body?.report||''),true)));
router.delete('/analytics/folders/:id/items',auth,A(req=>an.folderItem(req.user,String(req.params.id),String(req.query.report||''),false)));
router.post('/analytics/custom/run',auth,A(req=>an.runCustom(req.user,req.body||{})));
router.post('/analytics/custom',auth,A(req=>an.saveCustom(req.user,req.body||{}),201));
router.put('/analytics/custom/:id',auth,A(req=>an.saveCustom(req.user,req.body||{},String(req.params.id))));
router.delete('/analytics/custom/:id',auth,A(req=>an.deleteCustom(req.user,String(req.params.id))));
router.post('/analytics/views',auth,A(req=>an.logView(req.user,String(req.body?.report||''))));
router.post('/analytics/exports',auth,A(req=>an.logExport(req.user,req.body||{}),201));
export default router;

