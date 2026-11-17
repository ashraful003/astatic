import express from 'express';import compression from 'compression';import cors from 'cors';import helmet from 'helmet';import rateLimit from 'express-rate-limit';
import authRoutes from './routes/auth.routes';
import doctorRoutes from './routes/doctor.routes';import moduleRoutes from './routes/modules.routes';import systemRoutes from './routes/system.routes';
import {webhookRouter,metaPublicRouter,socialRouter,inboxRouter,crmRouter} from './routes/social.routes';
export const app=express();
// lists and reports arrive ~5x smaller
app.use(helmet());app.use(compression());
if(process.env.TRUST_PROXY)app.set('trust proxy',Number(process.env.TRUST_PROXY)||1); // behind Nginx/Caddy: real client address, secure cookies
app.use(cors({origin:process.env.WEB_ORIGIN||'http://localhost:3000',credentials:true,allowedHeaders:['Content-Type','Authorization','X-Requested-With']}));
// keep the raw body: Meta signs it (X-Hub-Signature-256) and the signature must be checked against the exact bytes
app.use(express.json({limit:'2mb',verify:(req:any,_res,buf)=>{req.rawBody=buf;}}));
app.use('/api',rateLimit({windowMs:15*60*1000,limit:Number(process.env.RATE_LIMIT_MAX)||5000,standardHeaders:true,legacyHeaders:false}));
// slow down password guessing: 15 failed sign-ins per 15 minutes for the same email from the same address
// One write at a time. A clinic's traffic is small, and this removes every read-then-write race:
// two people taking the same payment, selling the last item, or booking the same doctor slot at the same moment.
let writeTail:Promise<void>=Promise.resolve();
app.use('/api',(req,res,next)=>{
 if(['GET','HEAD','OPTIONS'].includes(req.method)||req.path.startsWith('/auth/login')||req.path.startsWith('/webhooks'))return next();
 let release=()=>{};const gate=new Promise<void>(r=>{release=r;});
 const prev=writeTail;writeTail=prev.then(()=>gate);
 let done=false;const free=()=>{if(!done){done=true;release();}};
 res.on('finish',free);res.on('close',free);setTimeout(free,60000).unref();
 prev.then(()=>next());
});
app.use('/api/auth/login',rateLimit({windowMs:15*60*1000,limit:Number(process.env.LOGIN_FAIL_LIMIT)||15,skipSuccessfulRequests:true,keyGenerator:(req:any)=>`${req.ip}|${String(req.body?.email||'').trim().toLowerCase()}`,standardHeaders:true,legacyHeaders:false,message:{message:'Too many failed sign-in attempts. Please wait 15 minutes and try again.'}}));
app.use('/api/auth',authRoutes);
app.use('/api/modules',moduleRoutes);
app.use('/api/system',systemRoutes);
app.use('/api/doctor',doctorRoutes);              // auth: doctor portal (my patients, visit + prescription)
app.use('/api/webhooks',webhookRouter);                 // public: Meta → Revere
app.use('/api/integrations/meta',metaPublicRouter);     // public: OAuth callback (state-signed)
app.use('/api/integrations',socialRouter);              // auth: /meta/connect, /social/overview
app.use('/api/inbox',inboxRouter);                      // auth: conversations, messages, reply
app.use('/api/crm',crmRouter);                          // auth: leads
app.use((err:any,_req:any,res:any,_next:any)=>{
 if(err?.type==='entity.too.large')return res.status(413).json({message:'That request is too large.'});
 if(err?.type==='entity.parse.failed')return res.status(400).json({message:'The request could not be read.'});
 console.error(err);res.status(500).json({message:'Internal server error'});});
