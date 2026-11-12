// Social media integration engine: Meta webhooks (Facebook Lead Ads, Messenger, Instagram DM, WhatsApp Cloud API)
// → CRM leads + Unified Inbox conversations. One engine for all platforms.
import crypto from 'crypto';
import {Row} from './store';
import {SYSTEM,sys,find,findAll,patchRow,notify} from './hooks.service';
import {HttpError,normalizePhone,nowIso} from './record.service';

export type Platform='facebook'|'messenger'|'instagram'|'whatsapp';
export const PLATFORM_LABEL:Record<Platform,string>={facebook:'Facebook Lead Ads',messenger:'Messenger',instagram:'Instagram DM',whatsapp:'WhatsApp Business'};
export const PLATFORMS=Object.keys(PLATFORM_LABEL) as Platform[];
const SOURCE:Record<Platform,string>={facebook:'Facebook',messenger:'Messenger',instagram:'Instagram',whatsapp:'WhatsApp'};
const CHANNEL_PLATFORM:Record<string,Platform>={Messenger:'messenger',Instagram:'instagram',WhatsApp:'whatsapp',Facebook:'facebook'};
export const SOCIAL_CHANNELS=['Messenger','Instagram','WhatsApp','Facebook'];
const GRAPH=process.env.META_GRAPH_URL||'https://graph.facebook.com/v21.0';
const lc=(v:any)=>String(v??'').trim().toLowerCase();
const same=(a:any,b:any)=>lc(a)!==''&&lc(a)===lc(b);
const DAY=864e5;

export async function socialLog(platform:Platform|string,level:'info'|'warn'|'error',action:string,message:string,detail?:any){
 try{await sys('integrationlogs',{platform:(PLATFORM_LABEL as any)[platform]||platform,level,action,message,detail:detail?JSON.stringify(detail).slice(0,1500):'',at:nowIso()},'logged');}catch(e){console.error('integration log failed',e);}
}
// ── Meta Graph API (token travels in the Authorization header, never in the URL or logs)
export async function graph(path:string,token:string,opts:{method?:'GET'|'POST';body?:any;query?:Record<string,string>}={}):Promise<any>{
 if(process.env.NODE_ENV==='test')throw new HttpError(503,'Network calls are disabled in test mode');
 const url=new URL(GRAPH+path);for(const [k,v] of Object.entries(opts.query||{}))url.searchParams.set(k,v);
 const ctrl=new AbortController();const t=setTimeout(()=>ctrl.abort(),12000);
 try{
  const r=await fetch(url,{method:opts.method||'GET',headers:{Authorization:`Bearer ${token}`,...(opts.body?{'Content-Type':'application/json'}:{})},body:opts.body?JSON.stringify(opts.body):undefined,signal:ctrl.signal});
  const j:any=await r.json().catch(()=>({}));
  if(!r.ok||j.error)throw new HttpError(502,`Meta API: ${j.error?.message||`HTTP ${r.status}`}`);
  return j;
 }catch(e:any){if(e instanceof HttpError)throw e;throw new HttpError(502,`Could not reach Meta: ${e.name==='AbortError'?'timed out':e.message}`);}
 finally{clearTimeout(t);}
}
export function verifySignature(raw:Buffer|undefined,header:string|undefined,secret:string){
 if(!raw||!header||!header.startsWith('sha256=')||!secret)return false;
 const expected=crypto.createHmac('sha256',secret).update(raw).digest('hex');const got=header.slice(7);
 try{return got.length===expected.length&&crypto.timingSafeEqual(Buffer.from(got),Buffer.from(expected));}catch{return false;}
}
export const appSecret=async()=>process.env.META_APP_SECRET||String((await find('settings',r=>r.payload.key==='meta_app_secret'))?.payload.value||'');
export async function verifyTokens(platform:Platform){
 const accts=await findAll('socialaccounts',r=>r.payload.platform===PLATFORM_LABEL[platform]);
 return [process.env.META_VERIFY_TOKEN,...accts.map(a=>a.payload.verifyToken)].filter(Boolean) as string[];
}
export const newVerifyToken=()=>'rv_'+crypto.randomBytes(12).toString('hex');
export const findAccount=(platform:Platform,key:string)=>find('socialaccounts',r=>r.payload.platform===PLATFORM_LABEL[platform]&&r.status==='connected'&&[r.payload.accountId,r.payload.pageId].some(x=>x&&String(x)===String(key)));

// ── event ledger (idempotency + audit trail)
async function recordEvent(platform:Platform,eventType:string,eventKey:string,payload:any,signatureValid:boolean,status:'processed'|'failed'|'ignored'|'duplicate',detail:string){
 return sys('webhookevents',{platform:PLATFORM_LABEL[platform],eventType,eventKey,signatureValid,outcome:status,detail,payload:JSON.stringify(payload).slice(0,1800),receivedAt:nowIso()},status);
}
const seen=(key:string)=>find('webhookevents',r=>r.payload.eventKey===key&&['processed','duplicate'].includes(r.status));
void seen;

// ── lead capture + assignment
async function autoAssign():Promise<string>{
 const staff=await findAll('staff',r=>r.status==='active'&&['marketing_executive','receptionist'].includes(r.payload.role));
 if(!staff.length)return '';
 const leads=await findAll('leads',r=>!['archived','lost','converted'].includes(r.status));
 const load=(n:string)=>leads.filter(l=>same(l.payload.owner,n)).length;
 return staff.map(s=>String(s.payload.name)).sort((a,b)=>load(a)-load(b))[0];
}
type LeadIn={source:string;name?:string;phone?:string;email?:string;campaign?:string;adId?:string;adName?:string;formId?:string;externalId?:string;platformUserId?:string;note?:string;simulated?:boolean};
export async function captureLead(o:LeadIn):Promise<{lead:Row;duplicate:boolean}>{
 const phone=o.phone?normalizePhone(o.phone):'';const email=lc(o.email);
 const existing=await find('leads',r=>!['archived'].includes(r.status)&&!!((o.externalId&&r.payload.externalId===o.externalId)||(phone&&normalizePhone(r.payload.phone)===phone)||(email&&lc(r.payload.email)===email)||(o.platformUserId&&r.payload.platformUserId===o.platformUserId&&r.payload.source===o.source)));
 if(existing){
  await patchRow(existing,{},SYSTEM,['Repeat inquiry',`Again via ${o.source}${o.campaign?` (${o.campaign})`:''}`]);
  if(existing.payload.owner)await notify(SYSTEM,existing.payload.owner,'Repeat inquiry',`${existing.payload.name} contacted again via ${o.source}`,'lead');
  return {lead:existing,duplicate:true};
 }
 const owner=await autoAssign();
 const lead=await sys('leads',{name:o.name||`${o.source} lead ${String(o.externalId||o.platformUserId||Date.now()).slice(-4)}`,phone,email,source:o.source,campaign:o.campaign||'',adId:o.adId||'',adName:o.adName||'',formId:o.formId||'',externalId:o.externalId||'',
  platformUserId:o.platformUserId||(!phone&&!email?`lead:${o.externalId||Date.now()}`:''),priority:'medium',owner,consent:false,notes:o.simulated?'[TEST] Simulated event':(o.note||'')},'new');
 return {lead,duplicate:false};
}
async function processLead(acct:Row|null,change:any,simulated:boolean){
 const v=change.value||{};const key=String(v.leadgen_id||'');if(!key)throw new Error('leadgen_id missing');
 let fields:Record<string,string>={};let adName=v.ad_name||'',campaign=v.campaign_name||'',note='';
 const token=acct?.payload.accessToken;
 if(simulated&&v.__lead){fields=v.__lead.fields;adName=v.__lead.adName;campaign=v.__lead.campaignName;}
 else if(token){
  try{ // never lose a lead: if Meta cannot be reached, keep the ids so staff can open it in Meta Lead Center
   const l=await graph(`/${key}`,token,{query:{fields:'field_data,created_time,ad_id,ad_name,adset_name,campaign_name,form_id'}});
   for(const f of l.field_data||[])fields[f.name]=(f.values||[])[0];adName=l.ad_name||adName;campaign=l.campaign_name||campaign;
  }catch(e:any){note=`Lead details could not be fetched from Meta (${e.message}). Open lead ${key} in Meta Lead Center.`;await socialLog('facebook','error','leadgen',`Fetching lead ${key} failed: ${e.message}`);}
 }else{note='Lead details could not be fetched from Meta (no access token on the connected account). Open it in Meta Lead Center.';await socialLog('facebook','warn','leadgen',`Lead ${key} received but no token to fetch details`);}
 const name=fields.full_name||[fields.first_name,fields.last_name].filter(Boolean).join(' ')||'';
 const r=await captureLead({source:'Facebook',name,phone:fields.phone_number||fields.phone,email:fields.email,campaign,adId:String(v.ad_id||''),adName,formId:String(v.form_id||''),externalId:key,note,simulated});
 return {leadId:r.lead.id,duplicate:r.duplicate,id:key};
}

// ── inbound messages → conversation + lead
type MsgIn={senderId:string;name?:string;username?:string;text:string;mid:string;ts?:number;phone?:string};
async function resolveProfile(platform:Platform,acct:Row|null,m:MsgIn,simulated:boolean){
 if(m.name||platform==='whatsapp'||simulated)return m.name||'';
 const token=acct?.payload.accessToken;if(!token)return '';
 try{const p=await graph(`/${m.senderId}`,token,{query:{fields:platform==='instagram'?'name,username':'name'}});return p.name||p.username||'';}catch(e:any){await socialLog(platform,'warn','profile',`Could not read profile of ${m.senderId}: ${e.message}`);return '';}
}
async function processInbound(platform:Platform,acct:Row|null,m:MsgIn,simulated:boolean){
 const channel=SOURCE[platform];const at=new Date(m.ts||Date.now()).toISOString();
 const msg={dir:'in',text:m.text,at,id:m.mid,status:'received',by:m.name||m.senderId};
 let conv=await find('conversations',r=>r.payload.channel===channel&&r.payload.platformUserId===m.senderId);
 if(conv){
  const status=['replied','resolved','closed'].includes(conv.status)?'new':conv.status;
  await patchRow(conv,{messages:[msg,...(conv.payload.messages||[])],lastMessage:m.text,lastInboundAt:at,windowExpiresAt:new Date(Date.parse(at)+DAY).toISOString().slice(0,16)},SYSTEM,undefined,status);
  const to=conv.payload.assignedTo||'receptionist';await notify(SYSTEM,to,`New ${channel} message`,`${conv.payload.customer}: ${m.text.slice(0,80)}`,'lead');
  return {conversationId:conv.id,leadId:conv.payload.leadId,newConversation:false};
 }
 const name=(await resolveProfile(platform,acct,m,simulated))||m.name||'';
 const phone=platform==='whatsapp'?'+'+m.senderId.replace(/\D/g,''):(m.phone||'');
 const cust=phone?await find('customers',r=>r.status!=='merged'&&normalizePhone(r.payload.phone)===normalizePhone(phone)):null;
 const display=cust?.payload.name||name||(platform==='whatsapp'?phone:`${channel} user ${m.senderId.slice(-4)}`);
 const {lead}=await captureLead({source:SOURCE[platform],name:display,phone,platformUserId:m.senderId,note:simulated?'[TEST] Simulated event':`First message via ${channel}: ${m.text.slice(0,100)}`,simulated});
 conv=await sys('conversations',{customer:display,channel,subject:m.text.slice(0,60),lastMessage:m.text,assignedTo:lead.payload.owner||'',consent:false,profileName:name,platformUserId:m.senderId,account:acct?.payload.accountName||'',
  externalConversationId:`${platform}:${acct?.payload.accountId||'unknown'}:${m.senderId}`,tags:simulated?['test']:[],leadId:lead.id,customerId:cust?.id||'',linkedCustomer:cust?.payload.name||'',lastInboundAt:at,windowExpiresAt:new Date(Date.parse(at)+DAY).toISOString().slice(0,16),simulated,messages:[msg]},'new');
 await patchRow(lead,{conversationId:conv.id},SYSTEM);
 await notify(SYSTEM,lead.payload.owner||'receptionist',`New ${channel} conversation`,`${display}: ${m.text.slice(0,80)}`,'lead','high');
 return {conversationId:conv.id,leadId:lead.id,newConversation:true};
}
async function processWhatsAppStatus(s:any){
 const convs=await findAll('conversations',r=>r.payload.channel==='WhatsApp'&&(r.payload.messages||[]).some((x:any)=>x.id===s.id));
 for(const c of convs){const messages=(c.payload.messages||[]).map((x:any)=>x.id===s.id?{...x,status:s.status,...(s.errors?.[0]?{error:s.errors[0].title}:{})}:x);await patchRow(c,{messages},SYSTEM);}
 return {id:`${s.id}:${s.status}`,updated:convs.length};
}

// ── webhook dispatcher (same code path for real Meta calls and "Send Test Event")
export async function handleWebhook(platform:Platform,body:any,ctx:{signatureValid:boolean;simulated?:boolean}){
 const out={processed:0,duplicates:0,ignored:0,failed:0,created:[] as {type:string;id:string}[]};
 const run=async(type:string,key:string,acctKey:string,fn:(acct:Row|null)=>Promise<any>)=>{
  const acct=await findAccount(platform,acctKey)||(ctx.simulated?await find('socialaccounts',r=>r.payload.platform===PLATFORM_LABEL[platform]&&String(r.payload.accountId||r.payload.pageId||'')===String(acctKey)):null);
  if(await seen(key)){out.duplicates++;await recordEvent(platform,type,key,body,ctx.signatureValid,'duplicate','Already processed (idempotent)');return;}
  if(!acct&&!ctx.simulated){out.ignored++;await recordEvent(platform,type,key,body,ctx.signatureValid,'ignored',`No connected ${PLATFORM_LABEL[platform]} account matches ${acctKey}`);await socialLog(platform,'warn','webhook',`Ignored ${type}: no connected account for ${acctKey}`);return;}
  try{
   const r=await fn(acct);out.processed++;if(r?.leadId)out.created.push({type:'lead',id:r.leadId});if(r?.conversationId)out.created.push({type:'conversation',id:r.conversationId});
   await recordEvent(platform,type,key,body,ctx.signatureValid,'processed',JSON.stringify(r||{}).slice(0,300));
   if(acct)await patchRow(acct,{lastEventAt:nowIso(),webhookStatus:'verified'},SYSTEM);
  }catch(e:any){out.failed++;await recordEvent(platform,type,key,body,ctx.signatureValid,'failed',e.message);await socialLog(platform,'error','webhook',`${type} failed: ${e.message}`,{key});}
 };
 const sim=!!ctx.simulated;
 for(const entry of body?.entry||[]){
  if(platform==='facebook'){for(const ch of entry.changes||[])if(ch.field==='leadgen')await run('leadgen',String(ch.value?.leadgen_id),String(ch.value?.page_id||entry.id),a=>processLead(a,ch,sim));else out.ignored++;}
  else if(platform==='messenger'||platform==='instagram'){
   for(const ev of entry.messaging||[]){
    if(ev.message&&!ev.message.is_echo){const text=ev.message.text||(ev.message.attachments?.length?`[${ev.message.attachments[0].type||'attachment'}]`:'');
     await run('message',String(ev.message.mid),String(entry.id),a=>processInbound(platform,a,{senderId:String(ev.sender?.id),text,mid:String(ev.message.mid),ts:ev.timestamp,name:ev.__name},sim));}
    else out.ignored++; // delivery / read / echo / postback receipts
   }}
  else if(platform==='whatsapp'){
   for(const ch of entry.changes||[]){if(ch.field!=='messages')continue;const v=ch.value||{};const acctKey=String(v.metadata?.phone_number_id||entry.id);
    for(const m of v.messages||[]){const name=(v.contacts||[]).find((c:any)=>c.wa_id===m.from)?.profile?.name;
     const text=m.type==='text'?m.text?.body:m.type==='button'?m.button?.text:m.type==='interactive'?(m.interactive?.button_reply?.title||m.interactive?.list_reply?.title):`[${m.type}]`;
     await run('message',String(m.id),acctKey,a=>processInbound('whatsapp',a,{senderId:String(m.from),name,text:text||`[${m.type}]`,mid:String(m.id),ts:Number(m.timestamp)*1000},sim));}
    for(const s of v.statuses||[])await run('status',`${s.id}:${s.status}`,acctKey,()=>processWhatsAppStatus(s));}}
 }
 return out;
}

// ── outbound replies from the Unified Inbox
export async function sendSocial(conv:Row,text:string,opts:{template?:{name:string;language?:string}}={}):Promise<{status:'sent'|'queued'|'failed'|'sent_simulated';providerId?:string;error?:string}>{
 const channel=conv.payload.channel;const platform=CHANNEL_PLATFORM[channel];
 const expires=conv.payload.windowExpiresAt?Date.parse(conv.payload.windowExpiresAt):0;
 if(!opts.template&&expires&&Date.now()>expires)throw new HttpError(409,channel==='WhatsApp'
  ?'The 24-hour WhatsApp customer-service window has closed. Send an approved template message instead (use “Use Template”).'
  :`The 24-hour ${channel} messaging window has closed. ${channel} only allows replies within 24 hours of the customer's last message.`);
 const accts=await findAll('socialaccounts',r=>r.payload.platform===PLATFORM_LABEL[platform]&&r.status==='connected');
 const acct=accts.find(a=>same(a.payload.accountName,conv.payload.account))||accts[0];
 if(conv.payload.simulated||acct?.payload.simulated)return {status:'sent_simulated',providerId:`sim_${Date.now().toString(36)}`};
 const token=acct?.payload.accessToken;
 if(!acct||!token)return {status:'queued',error:`No connected ${channel} account with an access token — message logged, not sent.`};
 try{
  if(platform==='whatsapp'){
   const body:any=opts.template?{messaging_product:'whatsapp',to:conv.payload.platformUserId,type:'template',template:{name:opts.template.name,language:{code:opts.template.language||'en'}}}:{messaging_product:'whatsapp',to:conv.payload.platformUserId,type:'text',text:{body:text}};
   const j=await graph(`/${acct.payload.accountId}/messages`,token,{method:'POST',body});return {status:'sent',providerId:j.messages?.[0]?.id};
  }
  const j=await graph(`/${acct.payload.pageId||acct.payload.accountId}/messages`,token,{method:'POST',body:{recipient:{id:conv.payload.platformUserId},message:{text},messaging_type:'RESPONSE'}});
  return {status:'sent',providerId:j.message_id};
 }catch(e:any){await socialLog(platform,'error','send',`Reply to ${conv.payload.customer} failed: ${e.message}`);return {status:'failed',error:e.message};}
}

// ── account operations
const REQUIRED:Record<Platform,string[]>={facebook:['leads_retrieval','pages_show_list','pages_read_engagement','pages_manage_metadata'],messenger:['pages_messaging','pages_manage_metadata','pages_show_list'],instagram:['instagram_basic','instagram_manage_messages','pages_show_list'],whatsapp:['whatsapp_business_messaging','whatsapp_business_management']};
export async function checkPermissions(platform:Platform,token:string){
 const j=await graph('/me/permissions',token);const granted=(j.data||[]).filter((p:any)=>p.status==='granted').map((p:any)=>p.permission);
 const missing=REQUIRED[platform].filter(p=>!granted.includes(p));return {granted,missing};
}
export async function subscribeAccount(platform:Platform,acct:{accountId?:string;pageId?:string;wabaId?:string},token:string){
 if(platform==='facebook')return graph(`/${acct.pageId||acct.accountId}/subscribed_apps`,token,{method:'POST',body:{subscribed_fields:'leadgen'}});
 if(platform==='messenger')return graph(`/${acct.pageId||acct.accountId}/subscribed_apps`,token,{method:'POST',body:{subscribed_fields:'messages,messaging_postbacks'}});
 if(platform==='instagram')return graph(`/${acct.accountId}/subscribed_apps`,token,{method:'POST',body:{subscribed_fields:'messages'}});
 return graph(`/${acct.wabaId||acct.accountId}/subscribed_apps`,token,{method:'POST',body:{}});
}
export const platformOfLabel=(label:string):Platform=>(PLATFORMS.find(p=>PLATFORM_LABEL[p]===label)||'facebook');

// ── realistic Meta-shaped payloads for "Send Test Event" (goes through the real pipeline, flagged simulated)
export function buildTestPayload(platform:Platform,acct:Row){
 const id=String(acct.payload.accountId||acct.payload.pageId||'TEST_ACCOUNT');const t=Date.now();const rid=Math.random().toString(36).slice(2,10);
 if(platform==='facebook')return {object:'page',entry:[{id,time:t,changes:[{field:'leadgen',value:{leadgen_id:`test_${rid}`,page_id:id,form_id:'TEST_FORM_1',ad_id:'TEST_AD_1',created_time:Math.floor(t/1000),
  __lead:{adName:'Laser Hair Removal – Eid Offer',campaignName:'Summer Glow Facial',fields:{full_name:'Test Lead '+rid.slice(0,3),phone_number:'+88017'+String(10000000+Math.floor(Math.random()*8e7)),email:`test.${rid}@example.com`}}}}]}]};
 if(platform==='messenger'||platform==='instagram')return {object:platform==='instagram'?'instagram':'page',entry:[{id,time:t,messaging:[{sender:{id:`${platform==='instagram'?'IG':'PSID'}${rid}`},recipient:{id},timestamp:t,message:{mid:`m_${rid}`,text:platform==='instagram'?'I want an appointment for laser':'What is the price of laser treatment?'},__name:`Test ${platform==='instagram'?'Instagram':'Messenger'} User`}]}]};
 const wa='88017'+String(10000000+Math.floor(Math.random()*8e7));
 return {object:'whatsapp_business_account',entry:[{id:String(acct.payload.wabaId||id),changes:[{field:'messages',value:{messaging_product:'whatsapp',metadata:{display_phone_number:acct.payload.phoneNumber||'8801700000000',phone_number_id:id},contacts:[{profile:{name:'Test WhatsApp User'},wa_id:wa}],messages:[{from:wa,id:`wamid.${rid}`,timestamp:String(Math.floor(t/1000)),type:'text',text:{body:'Please share details about your packages'}}]}}]}]};
}
