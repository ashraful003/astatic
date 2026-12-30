import publicRoutes from './routes/public.routes';
import syncRoutes from './sync/routes';import {writeGate} from './sync/gate';import {MAX_PHOTO_BYTES} from './services/patientphotos.service';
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
app.use(cors({origin:(o,cb)=>cb(null,!o||ORIGINS.has(o)?(o||true):false),credentials:true,allowedHeaders:['Content-Type','Authorization','X-Requested-With','X-Photo-Meta','X-Request-Id'],maxAge:600}));
// devices send large, packed batches: their own limits, and not counted with the browsers' requests
app.use('/api/sync',syncRoutes);
app.use(express.json({limit:'2mb',verify:(req:any,_res,buf)=>{req.rawBody=buf;}}));
app.use('/api',rateLimit({windowMs:15*60*1000,limit:Number(process.env.RATE_LIMIT_MAX)||5000,standardHeaders:true,legacyHeaders:false}));
// a picture is read completely before its request takes its turn, so a slow upload holds nobody up
app.post('/api/patient-photos',express.raw({type:['image/*','application/octet-stream'],limit:MAX_PHOTO_BYTES}));
app.use('/api',writeGate);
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
