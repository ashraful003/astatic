import {Router,Request,Response} from 'express';
import jwt from 'jsonwebtoken';
import {auth} from '../middleware/auth';
import {PLATFORMS,PLATFORM_LABEL,Platform,handleWebhook,verifySignature,appSecret,verifyTokens,socialLog,newVerifyToken,graph} from '../services/social.service';
import {find,findAll,sys,patchRow,SYSTEM} from '../services/hooks.service';
import {listRecords,getRecord,HttpError} from '../services/record.service';
import {runAction} from '../services/action.service';
import {can} from '../services/permissions';

const wrap=(fn:(req:Request,res:Response)=>Promise<any>)=>(req:Request,res:Response)=>fn(req,res).catch((e:any)=>{
 if(e instanceof HttpError)return res.status(e.status).json({message:e.message});
 console.error(e);res.status(500).json({message:'Internal server error'});
});
const isPlatform=(p:string):p is Platform=>(PLATFORMS as string[]).includes(p);
export const publicBase=(req:Request)=>process.env.PUBLIC_API_URL||`${req.protocol}://${req.get('host')}`;

// ───────── Public webhooks (Meta calls these; no login). Verified by hub.verify_token + HMAC signature.
export const webhookRouter=Router();
webhookRouter.get('/:platform',wrap(async(req,res)=>{
 const p=String(req.params.platform);if(!isPlatform(p))return res.sendStatus(404);
 const {['hub.mode']:mode,['hub.verify_token']:token,['hub.challenge']:challenge}=req.query as any;
 if(mode==='subscribe'&&token&&(await verifyTokens(p)).includes(String(token))){
  await socialLog(p,'info','verify','Webhook verified by Meta');
  const a=await findAll('socialaccounts',r=>r.payload.platform===PLATFORM_LABEL[p]&&r.payload.verifyToken===String(token));for(const x of a)await patchRow(x,{webhookStatus:'verified'},SYSTEM);
  return res.status(200).type('text/plain').send(String(challenge));
 }
 await socialLog(p,'warn','verify','Webhook verification failed (verify token mismatch)');return res.sendStatus(403);
}));
webhookRouter.post('/:platform',wrap(async(req,res)=>{
 const p=String(req.params.platform);if(!isPlatform(p))return res.sendStatus(404);
 const secret=await appSecret();const sigOk=secret?verifySignature((req as any).rawBody,req.get('x-hub-signature-256'),secret):false;
 if(!sigOk&&process.env.ALLOW_UNSIGNED_WEBHOOKS!=='true'){
  await socialLog(p,'error','webhook',secret?'Rejected: invalid X-Hub-Signature-256':'Rejected: META_APP_SECRET is not configured, so the signature cannot be verified');
  return res.sendStatus(secret?401:503);
 }
 const r=await handleWebhook(p,req.body,{signatureValid:sigOk});
 res.status(200).json({received:true,...r});
}));

// ───────── Meta OAuth (admin connects the Meta account, then selects pages / IG / WhatsApp numbers)
export const metaPublicRouter=Router();
const web=()=>process.env.WEB_ORIGIN||'http://localhost:3000';
const SCOPES='pages_show_list,pages_read_engagement,pages_manage_metadata,pages_messaging,leads_retrieval,instagram_basic,instagram_manage_messages,whatsapp_business_management,whatsapp_business_messaging,business_management';
metaPublicRouter.get('/callback',wrap(async(req,res)=>{
 const back=(q:string)=>res.redirect(`${web()}/module/integrations/social-channels?${q}`);
 const {code,state,error_description}=req.query as any;
 if(error_description)return back(`error=${encodeURIComponent(error_description)}`);
 try{jwt.verify(String(state),process.env.JWT_SECRET||'dev-only-secret');}catch{return back('error=Invalid%20or%20expired%20connect%20session');}
 const {META_APP_ID:id,META_APP_SECRET:secret,META_REDIRECT_URI:redirect}=process.env;
 if(!id||!secret||!redirect)return back('error=Meta%20app%20is%20not%20configured');
 try{
  const base=process.env.META_GRAPH_URL||'https://graph.facebook.com/v21.0';
  const ex=async(params:Record<string,string>)=>{const u=new URL(base+'/oauth/access_token');for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);const r=await fetch(u);const j:any=await r.json();if(!r.ok||j.error)throw new Error(j.error?.message||'token exchange failed');return j.access_token as string;};
  const short=await ex({client_id:id,redirect_uri:redirect,client_secret:secret,code:String(code)});
  const long=await ex({grant_type:'fb_exchange_token',client_id:id,client_secret:secret,fb_exchange_token:short});
  let n=0;
  const upsert=async(platform:Platform,rec:Record<string,any>)=>{
   const ex2=await find('socialaccounts',r=>r.payload.platform===PLATFORM_LABEL[platform]&&String(r.payload.accountId)===String(rec.accountId));
   if(ex2)await patchRow(ex2,{accessToken:rec.accessToken,accountName:rec.accountName},SYSTEM);
   else await sys('socialaccounts',{platform:PLATFORM_LABEL[platform],verifyToken:newVerifyToken(),webhookStatus:'not_subscribed',...rec},'disconnected');n++;
  };
  const pages=await graph('/me/accounts',long,{query:{fields:'id,name,access_token,instagram_business_account{id,username}'}});
  for(const pg of pages.data||[]){
   await upsert('facebook',{accountId:pg.id,pageId:pg.id,accountName:pg.name,accessToken:pg.access_token});
   await upsert('messenger',{accountId:pg.id,pageId:pg.id,accountName:pg.name,accessToken:pg.access_token});
   if(pg.instagram_business_account)await upsert('instagram',{accountId:pg.instagram_business_account.id,pageId:pg.id,accountName:`@${pg.instagram_business_account.username||pg.name}`,accessToken:pg.access_token});
  }
  try{
   const biz=await graph('/me',long,{query:{fields:'businesses{id,name,owned_whatsapp_business_accounts{id,name,phone_numbers{id,display_phone_number,verified_name}}}'}});
   for(const b of biz.businesses?.data||[])for(const w of b.owned_whatsapp_business_accounts?.data||[])for(const ph of w.phone_numbers?.data||[])
    await upsert('whatsapp',{accountId:ph.id,wabaId:w.id,phoneNumber:ph.display_phone_number,accountName:ph.verified_name||w.name,accessToken:long});
  }catch(e:any){await socialLog('whatsapp','warn','oauth',`WhatsApp accounts not discovered: ${e.message}`);}
  await socialLog('facebook','info','oauth',`Meta account connected; ${n} asset(s) discovered`);
  return back(`discovered=${n}`);
 }catch(e:any){await socialLog('facebook','error','oauth',e.message);return back(`error=${encodeURIComponent(e.message)}`);}
}));

// ───────── Authenticated helpers for the UI
export const socialRouter=Router();socialRouter.use(auth);
socialRouter.get('/meta/connect',wrap(async(req,res)=>{
 if(!(await can(req.user!.role,'socialaccounts','manage')))throw new HttpError(403,'Only admins can connect a Meta account');
 const {META_APP_ID:id,META_APP_SECRET:s,META_REDIRECT_URI:redirect}=process.env;
 if(!id||!s||!redirect)throw new HttpError(409,'Meta app is not configured. Set META_APP_ID, META_APP_SECRET and META_REDIRECT_URI in apps/api/.env (see README → Social Media Integration), or use “Connect Account” with a System User access token.');
 const state=jwt.sign({uid:req.user!.id},process.env.JWT_SECRET||'dev-only-secret',{expiresIn:'10m'});
 const u=new URL('https://www.facebook.com/v21.0/dialog/oauth');u.searchParams.set('client_id',id);u.searchParams.set('redirect_uri',redirect);u.searchParams.set('state',state);u.searchParams.set('scope',SCOPES);u.searchParams.set('response_type','code');
 res.json({url:u.toString()});
}));
socialRouter.get('/social/overview',wrap(async(req,res)=>{
 if(!(await can(req.user!.role,'socialaccounts','view')))throw new HttpError(403,'No permission');
 const accts=await findAll('socialaccounts',()=>true);
 const base=publicBase(req);
 res.json({
  platforms:PLATFORMS.map(p=>({key:p,label:PLATFORM_LABEL[p],webhookUrl:`${base}/api/webhooks/${p}`,
   accounts:accts.filter(a=>a.payload.platform===PLATFORM_LABEL[p]).map(a=>({id:a.id,accountName:a.payload.accountName,accountId:a.payload.accountId,status:a.status,webhookStatus:a.payload.webhookStatus||'not_subscribed',lastSync:a.payload.lastSync,lastEventAt:a.payload.lastEventAt,permissionStatus:a.payload.permissionStatus,verifyToken:a.payload.verifyToken,simulated:!!a.payload.simulated,lastError:a.payload.lastError}))})),
  readiness:{appIdConfigured:!!process.env.META_APP_ID,appSecretConfigured:!!(await appSecret()),redirectConfigured:!!process.env.META_REDIRECT_URI,unsignedAllowed:process.env.ALLOW_UNSIGNED_WEBHOOKS==='true'}
 });
}));

// ───────── Spec endpoints: /api/inbox/* and /api/crm/leads
export const inboxRouter=Router();inboxRouter.use(auth);
inboxRouter.get('/conversations',wrap(async(req,res)=>{
 if(!(await can(req.user!.role,'conversations','view')))throw new HttpError(403,'No permission');
 const q=req.query as any;res.json(await listRecords('conversations',req.user!,String(q.q||''),String(q.status||''),Number(q.page)||1,Math.min(200,Number(q.limit)||50),'updated_at','DESC',{where:q.channel?{channel:String(q.channel)}:undefined}));
}));
inboxRouter.get('/messages',wrap(async(req,res)=>{
 if(!(await can(req.user!.role,'conversations','view')))throw new HttpError(403,'No permission');
 const c=await getRecord('conversations',String((req.query as any).conversationId||''),req.user!);if(!c)throw new HttpError(404,'Conversation not found');
 res.json({conversationId:c.id,channel:c.payload.channel,customer:c.payload.customer,windowExpiresAt:c.payload.windowExpiresAt||null,messages:[...(c.payload.messages||[])].reverse()});
}));
inboxRouter.post('/reply',wrap(async(req,res)=>{
 if(!(await can(req.user!.role,'conversations','edit')))throw new HttpError(403,'No permission to reply');
 const {conversationId,text}=req.body||{};if(!conversationId||!String(text||'').trim())throw new HttpError(400,'conversationId and text are required');
 res.json(await runAction('conversations',String(conversationId),'reply',{message:String(text)},req.user!));
}));
export const crmRouter=Router();crmRouter.use(auth);
crmRouter.get('/leads',wrap(async(req,res)=>{
 if(!(await can(req.user!.role,'leads','view')))throw new HttpError(403,'No permission');
 const q=req.query as any;res.json(await listRecords('leads',req.user!,String(q.q||''),String(q.status||''),Number(q.page)||1,Math.min(200,Number(q.limit)||50),'created_at','DESC',{special:q.social==='1'?'social':undefined,where:q.source?{source:String(q.source)}:undefined}));
}));
