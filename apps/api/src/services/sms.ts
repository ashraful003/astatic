import {Actor,loadAll,saveRow} from './store';
import {HttpError,createRecord,normalizePhone} from './record.service';

// SMS gateway: one saved setup (Integrations → provider "SMS Gateway") with a URL template, so any gateway that accepts
// an HTTP request can be used. The API key lives in the integration's secret field and is never sent back to the browser.
export const SMS_PROVIDER='SMS Gateway';
export type SmsPublic={enabled:boolean;method:'GET'|'POST';url:string;body:string;sender:string;success:string;hasKey:boolean;configured:boolean};
const PLACEHOLDERS=['to','to_local','to_plus','message','sender','apiKey'] as const;
const isProd=()=>process.env.NODE_ENV==='production';

async function rawRow(actor:Actor){return (await loadAll('integrations',actor)).find(r=>r.status!=='archived'&&r.payload.provider===SMS_PROVIDER)||null;}
const toPublic=(p:Record<string,any>|undefined):SmsPublic=>({enabled:!!p?.enabled,method:p?.smsMethod==='POST'?'POST':'GET',url:String(p?.smsUrl||''),body:String(p?.smsBody||''),sender:String(p?.accountId||''),success:String(p?.smsSuccess||''),hasKey:!!String(p?.secret||'').trim(),
 configured:!!p?.enabled&&!!String(p?.smsUrl||'').trim()});
export async function getSmsPublic(actor:Actor):Promise<SmsPublic>{return toPublic((await rawRow(actor))?.payload);}

function checkUrl(u:string){
 if(!u)return;
 let url:URL;try{url=new URL(u.replace(/\{[a-zA-Z_]+\}/g,'x'));}catch{throw new HttpError(400,'The gateway address is not a valid web address.');}
 const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
 if(url.protocol!=='https:'&&!(local&&!isProd()&&url.protocol==='http:'))throw new HttpError(400,'The gateway address must start with https://');
 if(!local&&/^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname))throw new HttpError(400,'The gateway address cannot point to a private network.');
}

export async function saveSms(input:Record<string,any>,actor:Actor):Promise<SmsPublic>{
 const method=input.method==='POST'?'POST':'GET';const url=String(input.url??'').trim();const body=String(input.body??'').trim();const sender=String(input.sender??'').trim();const success=String(input.success??'').trim();
 if(url.length>600||body.length>2000||sender.length>60||success.length>120)throw new HttpError(400,'One of the SMS settings is too long.');
 checkUrl(url);
 const enabled=!!input.enabled;
 if(enabled){
  if(!url)throw new HttpError(400,'Write the gateway address first.');
  const all=url+' '+(method==='POST'?body:'');
  if(!/\{(to|to_local|to_plus)\}/.test(all))throw new HttpError(400,'The address (or body) must contain {to}, the phone number placeholder.');
  if(!all.includes('{message}'))throw new HttpError(400,'The address (or body) must contain {message}, the text placeholder.');
 }
 const existing=await rawRow(actor);const newKey=String(input.apiKey??'').trim();
 if(newKey.length>400)throw new HttpError(400,'The API key is too long.');
 const key=input.clearKey?'':newKey||String(existing?.payload.secret||'');
 if(enabled&&(url+body).includes('{apiKey}')&&!key)throw new HttpError(400,'The address uses {apiKey}, so the API key is needed.');
 const payload={name:'SMS Gateway',provider:SMS_PROVIDER,category:'Messaging',enabled,environment:'production',accountId:sender,secret:key,smsMethod:method,smsUrl:url,smsBody:body,smsSuccess:success};
 if(existing){existing.payload={...existing.payload,...payload};existing.status=enabled&&url?'configured':'disconnected';existing.payload.status=existing.status;await saveRow(existing,actor);}
 else await createRecord('integrations',payload,actor,{system:true,status:enabled&&url?'configured':'disconnected'});
 return getSmsPublic(actor);
}

export type SmsResult={attempted:boolean;ok:boolean;detail:string;providerId:string};
// Send one text through the saved gateway. attempted=false means no gateway is set up (the message is only logged).
export async function sendSmsNow(actor:Actor,to:string,text:string):Promise<SmsResult>{
 const row=await rawRow(actor);const p=row?.payload;
 if(!p||!p.enabled||!String(p.smsUrl||'').trim())return {attempted:false,ok:false,detail:'',providerId:''};
 const digits=normalizePhone(to).replace(/\D/g,'');
 if(digits.length<10||digits.length>15)return {attempted:true,ok:false,detail:`“${to}” does not look like a valid phone number.`,providerId:''};
 const local=digits.startsWith('880')?'0'+digits.slice(3):digits;
 const vals:Record<(typeof PLACEHOLDERS)[number],string>={to:digits,to_local:local,to_plus:'+'+digits,message:text,sender:String(p.accountId||''),apiKey:String(p.secret||'')};
 const fill=(t:string,enc:(v:string)=>string)=>t.replace(/\{(to|to_local|to_plus|message|sender|apiKey)\}/g,(_m,k:(typeof PLACEHOLDERS)[number])=>enc(vals[k]));
 const redact=(s:string)=>vals.apiKey?s.split(vals.apiKey).join('***'):s;
 const method=p.smsMethod==='POST'?'POST':'GET';
 try{checkUrl(String(p.smsUrl));}catch(e:any){return {attempted:true,ok:false,detail:e.message,providerId:''};}
 const url=fill(String(p.smsUrl),encodeURIComponent);
 const init:RequestInit={method,headers:{},signal:AbortSignal.timeout(12000),redirect:'error'};
 if(method==='POST'){const b=String(p.smsBody||'').trim();const json=b.startsWith('{')||b.startsWith('[');
  (init.headers as Record<string,string>)['Content-Type']=json?'application/json':'application/x-www-form-urlencoded';
  init.body=fill(b,json?(v=>JSON.stringify(v).slice(1,-1)):encodeURIComponent);}
 try{
  const res=await fetch(url,init);const body=(await res.text()).slice(0,400);const ok=res.ok&&(!p.smsSuccess||body.includes(String(p.smsSuccess)));
  let providerId='';try{const j=JSON.parse(body);providerId=String(j.message_id??j.messageId??j.msg_id??j.id??j.request_id??j.data?.id??'').slice(0,80);}catch{/* plain text reply */}
  return {attempted:true,ok,providerId,detail:ok?'':redact(`The gateway replied ${res.status}${body?': '+body.replace(/\s+/g,' ').slice(0,160):''}`)};
 }catch(e:any){return {attempted:true,ok:false,providerId:'',detail:redact(e?.name==='TimeoutError'?'The gateway did not answer in time.':`Could not reach the gateway (${e?.cause?.code||e?.message||'network error'}).`)};}
}
