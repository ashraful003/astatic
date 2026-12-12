import publicRoutes from './routes/public.routes';
import {syncVip} from './services/vip.service';
import './asyncErrors';
import {isDbDown,DB_DOWN_MESSAGE} from './db/errors';
import express from 'express';import compression from 'compression';import cors from 'cors';import helmet from 'helmet';import rateLimit from 'express-rate-limit';
import authRoutes from './routes/auth.routes';
import doctorRoutes from './routes/doctor.routes';import moduleRoutes from './routes/modules.routes';import systemRoutes from './routes/system.routes';import patientPhotoRoutes from './routes/patientphotos.routes';
import {webhookRouter,metaPublicRouter,socialRouter,inboxRouter,crmRouter} from './routes/social.routes';
export const app=express();
app.use(helmet());app.use(compression());
if(process.env.TRUST_PROXY)app.set('trust proxy',Number(process.env.TRUST_PROXY)||1);
const ORIGINS=new Set([...String(process.env.WEB_ORIGIN||'http://localhost:3000').split(',').map(s=>s.trim().replace(/\/$/,'')).filter(Boolean),...(process.env.NODE_ENV==='production'?[]:['http://localhost:3000','http://127.0.0.1:3000'])]);
app.use(cors({origin:(o,cb)=>cb(null,!o||ORIGINS.has(o)?(o||true):false),credentials:true,allowedHeaders:['Content-Type','Authorization','X-Requested-With','X-Photo-Meta']}));
app.use(express.json({limit:'2mb',verify:(req:any,_res,buf)=>{req.rawBody=buf;}}));
app.use('/api',rateLimit({windowMs:15*60*1000,limit:Number(process.env.RATE_LIMIT_MAX)||5000,standardHeaders:true,legacyHeaders:false}));
let writeTail:Promise<void>=Promise.resolve();
app.use('/api',(req,res,next)=>{
 if(['GET','HEAD','OPTIONS'].includes(req.method)||req.path.startsWith('/auth/login')||req.path.startsWith('/webhooks'))return next();
 let release=()=>{};const gate=new Promise<void>(r=>{release=r;});
 const prev=writeTail;writeTail=prev.then(()=>gate);
 let done=false;const free=()=>{if(done)return;done=true;
  // a change to money, visits or the VIP limits: work out who is VIP again before the next write starts
  if(process.env.NODE_ENV!=='test'&&res.statusCode<400&&/^\/(modules\/(invoices|payments|appointments|refunds|patients|customers)|system\/org)/.test(req.originalUrl.slice(4)))
   syncVip().catch(e=>console.error('[vip]',e?.message||e)).finally(release);
  else release();
 };
 res.on('finish',free);res.on('close',free);setTimeout(free,60000).unref();
 prev.then(()=>next());
});
app.use('/api/auth/login',rateLimit({windowMs:15*60*1000,limit:Number(process.env.LOGIN_FAIL_LIMIT)||15,skipSuccessfulRequests:true,keyGenerator:(req:any)=>`${req.ip}|${String(req.body?.email||'').trim().toLowerCase()}`,standardHeaders:true,legacyHeaders:false,message:{message:'Too many failed sign-in attempts. Please wait 15 minutes and try again.'}}));
app.use('/api/auth',authRoutes);
app.use('/api/public',publicRoutes);
app.use('/api/modules',moduleRoutes);
app.use('/api/system',systemRoutes);
app.use('/api/doctor',doctorRoutes);
app.use('/api/patient-photos',patientPhotoRoutes);
app.use('/api/webhooks',webhookRouter);
app.use('/api/integrations/meta',metaPublicRouter);
app.use('/api/integrations',socialRouter);
app.use('/api/inbox',inboxRouter);
app.use('/api/crm',crmRouter);
app.use((err:any,_req:any,res:any,_next:any)=>{
 if(err?.type==='entity.too.large')return res.status(413).json({message:'That request is too large.'});
 if(err?.type==='entity.parse.failed')return res.status(400).json({message:'The request could not be read.'});
 if(res.headersSent)return;
 if(isDbDown(err)){console.error('[db] not reachable:',err?.code||err?.message);return res.status(503).json({message:DB_DOWN_MESSAGE,database:'unavailable'});}
 if(err?.status&&err.status<500&&err.message)return res.status(err.status).json({message:err.message});
 console.error(err);res.status(500).json({message:'Internal server error'});});
