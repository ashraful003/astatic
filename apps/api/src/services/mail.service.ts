// The clinic's own email account. Invoices (with the PDF attached), supplier restock requests and scheduled reports
// are emailed from it. An admin connects it once in Setup → Organization Setup → Clinic email (for Gmail: the address
// and an App password), or right from an invoice's Send. The developer can instead put SMTP_* in apps/api/.env, which
// is used when nothing is connected in Setup. The password is kept in the integration's secret field and is never sent
// back to the browser.
import nodemailer from 'nodemailer';
import {Actor,saveRow} from './store';
import {HttpError,createRecord} from './record.service';
import {find,logDelivery} from './hooks.service';
import {getOrg} from './orgsettings';

export const MAIL_PROVIDER='Email (SMTP)';
export type MailConfig={host:string;port:number;user:string;pass:string;from:string;name:string};
export type MailPublic={enabled:boolean;address:string;senderName:string;host:string;port:number;user:string;hasPassword:boolean;connected:boolean;server:boolean};

// the usual servers, so most clinics only type their address and app password
const KNOWN:[RegExp,string,number][]=[[/@(gmail|googlemail)\.com$/i,'smtp.gmail.com',587],[/@(outlook|hotmail|live|msn)\.[a-z.]+$/i,'smtp-mail.outlook.com',587],
 [/@(yahoo|ymail)\.[a-z.]+$/i,'smtp.mail.yahoo.com',465],[/@zoho(mail)?\.[a-z.]+$/i,'smtp.zoho.com',465]];
export const knownServer=(address:string)=>{const k=KNOWN.find(([re])=>re.test(address.trim()));return k?{host:k[1],port:k[2]}:null;};
const isEmail=(v:string)=>/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(v);
const gmail=(host:string)=>/(^|\.)gmail\.com$/i.test(host);
// "Clinic <billing@x.com>" → billing@x.com
export const plainAddress=(from:string)=>(from.match(/<([^>]+)>/)?.[1]||from).trim();

const setting=async(key:string)=>(await find('settings',r=>r.payload.key===key))?.payload.value;
const row=()=>find('integrations',r=>r.status!=='archived'&&r.payload.provider===MAIL_PROVIDER);

// SMTP_* in .env (or the older smtp_* settings): the developer's setup
async function serverConfig():Promise<MailConfig|null>{
 const host=process.env.SMTP_HOST||String((await setting('smtp_host'))||'');
 if(!host)return null;
 const user=process.env.SMTP_USER||String((await setting('smtp_user'))||'');
 return {host,port:Number(process.env.SMTP_PORT||(await setting('smtp_port')))||587,user,pass:process.env.SMTP_PASS||String((await setting('smtp_pass'))||''),
  from:process.env.SMTP_FROM||String((await setting('smtp_from'))||'')||user||'no-reply@revere.local',name:''};
}
const fromRow=(p:Record<string,any>|undefined):MailConfig|null=>p&&p.enabled&&p.smtpHost&&p.accountId&&p.secret
 ?{host:String(p.smtpHost),port:Number(p.smtpPort)||587,user:String(p.smtpUser||p.accountId),pass:String(p.secret),from:String(p.accountId),name:String(p.senderName||'')}:null;

// the account email goes out from: the one connected in Setup, else the server's (null: email is not set up)
export async function mailConfig():Promise<MailConfig|null>{return fromRow((await row())?.payload)||serverConfig();}
// the From line, "Clinic name <address>"
export const mailFrom=(c:MailConfig,name='')=>c.from.includes('<')?c.from:(c.name||name)?{name:c.name||name,address:c.from}:c.from;
export const mailTransport=(c:MailConfig)=>nodemailer.createTransport({host:c.host,port:c.port,secure:c.port===465,auth:c.user?{user:c.user,pass:c.pass}:undefined,
 connectionTimeout:15000,greetingTimeout:15000,socketTimeout:30000});

// what went wrong, in words an admin can act on
export function mailError(e:any,c:{host:string}){
 const code=String(e?.code||''),said=String(e?.response||e?.message||e||'').split('\n')[0].slice(0,200);
 if(code==='EAUTH'||/^5\d\d[ -]5\.7\.|^53[45]\b/.test(said))return gmail(c.host)
  ?'Gmail did not accept this address and password. Use an App password (16 letters, made in the Google account under Security → 2-Step Verification → App passwords), not the normal Gmail password.'
  :`The email server did not accept this address and password (${said}).`;
 if(code==='EDNS'||/ENOTFOUND|EAI_AGAIN/.test(said))return `The email server “${c.host}” could not be found. Check the SMTP server name.`;
 if(['ETIMEDOUT','ECONNECTION','ESOCKET'].includes(code)||/ECONNREFUSED|ECONNRESET|timed? ?out/i.test(said))return `Could not connect to ${c.host}. Check the server name and port, and that this computer is online.`;
 return `The email server said: ${said}`;
}

export async function getMailPublic():Promise<MailPublic>{
 const p=(await row())?.payload;
 return {enabled:!!p?.enabled,address:String(p?.accountId||''),senderName:String(p?.senderName||''),host:String(p?.smtpHost||''),port:Number(p?.smtpPort)||0,user:String(p?.smtpUser||''),
  hasPassword:!!String(p?.secret||'').trim(),connected:!!fromRow(p),server:!!(await serverConfig())};
}

// save the clinic's email. Turning it on signs in to the email server first, so a wrong password is never saved as connected.
// Fields left out keep their saved value (Send's quick connect sends only the address and password).
export async function saveMail(input:Record<string,any>,actor:Actor):Promise<MailPublic>{
 const existing=await row();const old=existing?.payload||{};
 const s=(k:string,max:number,keep='')=>{const v=input[k]===undefined?keep:String(input[k]??'').trim();if(v.length>max)throw new HttpError(400,'One of the email settings is too long.');return v;};
 const address=s('address',200,String(old.accountId||'')),senderName=s('senderName',80,String(old.senderName||'')).replace(/["<>\r\n]/g,''),user=s('user',200,String(old.smtpUser||''));
 if(address&&!isEmail(address))throw new HttpError(400,`“${address}” does not look like an email address.`);
 const sameAccount=!!existing&&String(old.accountId||'').toLowerCase()===address.toLowerCase();
 const guess=knownServer(address);
 const host=(s('host',200)||(sameAccount?String(old.smtpHost||''):'')||guess?.host||'').toLowerCase();
 const port=Number(input.port)||(sameAccount?Number(old.smtpPort)||0:0)||guess?.port||587;
 if(host&&!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/.test(host))throw new HttpError(400,'The SMTP server name is not valid. For Gmail it is smtp.gmail.com.');
 if(!Number.isInteger(port)||port<1||port>65535)throw new HttpError(400,'The port must be a number such as 587 or 465.');
 // Gmail shows app passwords in groups of four ("abcd efgh ijkl mnop")
 let pass=String(input.password??'');pass=gmail(host)?pass.replace(/\s+/g,''):pass.trim();
 if(pass.length>300)throw new HttpError(400,'The password is too long.');
 if(!pass&&!input.clearPassword&&sameAccount)pass=String(old.secret||'');
 const enabled=!!input.enabled;
 if(enabled){
  if(!address)throw new HttpError(400,'Write the clinic’s email address.');
  if(!host)throw new HttpError(400,'Write the SMTP server of this email account (for Gmail: smtp.gmail.com).');
  if(!pass)throw new HttpError(400,gmail(host)?'Paste the Gmail App password.':'Write the password of this email account.');
  const c={host,port,user:user||address,pass,from:address,name:senderName};
  try{await mailTransport(c).verify();}catch(e:any){throw new HttpError(400,mailError(e,c));}
 }
 const payload={name:'Clinic email',provider:MAIL_PROVIDER,category:'Messaging',enabled,environment:'production',accountId:address,secret:pass,smtpHost:host,smtpPort:port,smtpUser:user,senderName,lastError:''};
 const status=enabled?'configured':'disconnected';
 if(existing){existing.payload={...existing.payload,...payload};existing.status=status;existing.payload.status=status;await saveRow(existing,actor);}
 else await createRecord('integrations',payload,actor,{system:true,status});
 return getMailPublic();
}

export async function sendTestMail(actor:Actor,to:string){
 if(!isEmail(to))throw new HttpError(400,'Write the email address to send the test to.');
 const c=await mailConfig();if(!c)throw new HttpError(409,'Connect the clinic’s email first.');
 const org=String((await getOrg()).org_name||'the clinic');
 try{
  const info=await mailTransport(c).sendMail({from:mailFrom(c,org),to,subject:`Test email from ${org}`,
   text:`This is a test from ${org}’s CRM. If you can read it, invoices and other emails can be sent from ${plainAddress(c.from)}.`});
  await logDelivery(actor,'Email',to,'Email test','','delivered',String(info.messageId||''));
 }catch(e:any){const m=mailError(e,c);await logDelivery(actor,'Email',to,'Email test',m,'failed');throw new HttpError(502,'The test failed: '+m);}
 return {ok:true,message:`A test email was sent to ${to} from ${plainAddress(c.from)}.`};
}
