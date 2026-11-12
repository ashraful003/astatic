import express from 'express';import cors from 'cors';import helmet from 'helmet';import rateLimit from 'express-rate-limit';
import authRoutes from './routes/auth.routes';import moduleRoutes from './routes/modules.routes';import systemRoutes from './routes/system.routes';
import {webhookRouter,metaPublicRouter,socialRouter,inboxRouter,crmRouter} from './routes/social.routes';
export const app=express();
app.use(helmet());app.use(cors({origin:process.env.WEB_ORIGIN||'http://localhost:3000'}));
// keep the raw body: Meta signs it (X-Hub-Signature-256) and the signature must be checked against the exact bytes
app.use(express.json({limit:'2mb',verify:(req:any,_res,buf)=>{req.rawBody=buf;}}));
app.use('/api',rateLimit({windowMs:15*60*1000,limit:Number(process.env.RATE_LIMIT_MAX)||5000,standardHeaders:true,legacyHeaders:false}));
app.use('/api/auth',authRoutes);
app.use('/api/modules',moduleRoutes);
app.use('/api/system',systemRoutes);
app.use('/api/webhooks',webhookRouter);                 // public: Meta → Revere
app.use('/api/integrations/meta',metaPublicRouter);     // public: OAuth callback (state-signed)
app.use('/api/integrations',socialRouter);              // auth: /meta/connect, /social/overview
app.use('/api/inbox',inboxRouter);                      // auth: conversations, messages, reply
app.use('/api/crm',crmRouter);                          // auth: leads
app.use((err:any,_req:any,res:any,_next:any)=>{console.error(err);res.status(500).json({message:'Internal server error'});});
