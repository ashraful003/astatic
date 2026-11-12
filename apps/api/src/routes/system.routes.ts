import {Router} from 'express';import {auth} from '../middleware/auth';import {pool} from '../db/pool';
import {buildReport,dashboard} from '../services/report.service';import {can} from '../services/permissions';import {allRecords} from '../services/record.service';
const router=Router();
router.get('/health',async(_req,res)=>{try{if(process.env.NODE_ENV!=='test')await pool.query('SELECT 1');res.json({status:'ok',service:'revere-api',database:process.env.NODE_ENV==='test'?'test-adapter':'connected'});}catch{res.status(503).json({status:'degraded',database:'unavailable'});}});
router.get('/dashboard',auth,async(req,res)=>{try{res.json(await dashboard(req.user!,String(req.query.scope||'org')));}catch(e:any){console.error(e);res.status(500).json({message:'Could not build dashboard'});}});
const REPORT_PERM:Record<string,string>={marketing:'campaigns',crm:'leads',clinic:'appointments',finance:'invoices',inventory:'products',daily:'invoices',monthly:'invoices',yearly:'invoices','branch-comparison':'branches'};
router.get('/reports/:type',auth,async(req,res)=>{
 const t=String(req.params.type);if(!(REPORT_PERM[t]))return res.status(404).json({message:'Unknown report'});
 if(!(await can(req.user!.role,REPORT_PERM[t],'view')))return res.status(403).json({message:'Your role cannot open this report'});
 if(t==='branch-comparison'&&!['super_admin','clinic_admin','management_viewer'].includes(req.user!.role))return res.status(403).json({message:'Consolidated reports need organization-level access'});
 try{res.json(await buildReport(t,req.user!,req.query as any));}catch(e:any){res.status(400).json({message:e.message});}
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

