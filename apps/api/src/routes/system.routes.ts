import {Router} from 'express';import {auth} from '../middleware/auth';import {pool} from '../db/pool';
import {dashboard,myWork} from '../services/report.service';import {catalog as reportCatalog,reportOptions,runReport} from '../services/reports';import {can} from '../services/permissions';import {allRecords} from '../services/record.service';
const router=Router();
router.get('/health',async(_req,res)=>{try{if(process.env.NODE_ENV!=='test')await pool.query('SELECT 1');res.json({status:'ok',service:'revere-api',database:process.env.NODE_ENV==='test'?'test-adapter':'connected'});}catch{res.status(503).json({status:'degraded',database:'unavailable'});}});
router.get('/my-work',auth,async(req,res)=>{try{res.json(await myWork(req.user!,req.query.agent?String(req.query.agent):undefined));}catch(e:any){console.error(e);res.status(500).json({message:'Could not load your work'});}});
router.get('/dashboard',auth,async(req,res)=>{try{res.json(await dashboard(req.user!,String(req.query.scope||'org')));}catch(e:any){console.error(e);res.status(500).json({message:'Could not build dashboard'});}});
// Reports & Analytics: catalog (permission-aware), filter options, and the report runner
router.get('/reports/catalog',auth,async(req,res)=>{try{res.json({categories:await reportCatalog(req.user!.role)});}catch(e:any){console.error(e);res.status(500).json({message:'Could not load reports'});}});
router.get('/reports/options',auth,async(req,res)=>{try{res.json(await reportOptions(req.user!));}catch(e:any){console.error(e);res.status(500).json({message:'Could not load filter options'});}});
router.get('/reports/run/:key',auth,async(req,res)=>{
 try{res.json(await runReport(String(req.params.key),req.query as any,req.user!));}
 catch(e:any){if(e.status)return res.status(e.status).json({message:e.message});console.error(e);res.status(500).json({message:'Could not generate this report'});}
});
router.get('/audit',auth,async(req,res)=>{
 if(!(await can(req.user!.role,'settings','view')))return res.status(403).json({message:'Not allowed'});
 if(process.env.NODE_ENV==='test')return res.json({data:[],pagination:{total:0}});
 const q=`%${String(req.query.q||'')}%`;const limit=Math.min(200,Number(req.query.limit)||50),offset=((Number(req.query.page)||1)-1)*limit;
 const [c]:any=await pool.query(`SELECT COUNT(*) n FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id WHERE (a.action LIKE ? OR a.module_key LIKE ? OR u.email LIKE ?)`,[q,q,q]);
 const [rows]:any=await pool.query(`SELECT a.id,a.action,a.module_key,a.record_id,a.details,a.created_at,u.email user_email FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id WHERE (a.action LIKE ? OR a.module_key LIKE ? OR u.email LIKE ?) ORDER BY a.created_at DESC LIMIT ? OFFSET ?`,[q,q,q,limit,offset]);
 res.json({data:rows,pagination:{total:Number(c[0].n),page:Number(req.query.page)||1,limit}});
});
router.get('/integrations/status',auth,async(req,res)=>{
 const rows=await allRecords('integrations',req.user!);
 res.json({providers:rows.map(r=>({key:r.id,label:r.payload.name,configured:r.status==='configured',mode:r.status==='configured'?'credentials-saved':'adapter-ready'}))});
});
export default router;

