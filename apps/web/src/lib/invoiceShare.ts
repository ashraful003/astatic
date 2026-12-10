// Invoice → Send by Email or WhatsApp, with the invoice PDF and a short "Dear …" message.
// The server sends both itself with the PDF file attached: email from the clinic's own email account (an admin can
// connect it right from Send), WhatsApp from the clinic's WhatsApp Business number. A web page cannot put a file into
// WhatsApp or Gmail on this computer, so without those, staff can only open WhatsApp / a new Gmail email with a message
// that holds the client's link to the PDF.
import {api,apiBase} from './api';

export type SendPlan={channel:'WhatsApp'|'Email';to:string;name:string;invoiceNo:string;file:string;subject:string;text:string;
 // auto: the server attaches the PDF and sends it. Otherwise setup says what is missing ('email' | 'whatsapp' | 'window')
 // and canSetup whether this person can connect the clinic's email right here. via: the address email goes out from.
 auto?:boolean;setup?:''|'email'|'whatsapp'|'window';reason?:string;canSetup?:boolean;via?:string;
 // the other way: the message with the client's link to the PDF (local: a link only this computer can open)
 link?:string;linkText?:string;local?:boolean;sent?:boolean};
const at=(id:string)=>`/modules/invoices/${encodeURIComponent(id)}`;

// what Send will do and the message it sends, without sending anything
export const sendPlan=(id:string,channel:string)=>api<SendPlan>(`${at(id)}/send-pdf?channel=${encodeURIComponent(channel)}`);
// the server emails it / sends it on WhatsApp itself, with the PDF attached
export const sendByServer=(id:string,channel:string)=>api<SendPlan>(`${at(id)}/send-pdf`,{method:'POST',body:JSON.stringify({channel})});
// note on the invoice and in the delivery log that Send opened WhatsApp / a new email on this computer
export const noteOpened=(id:string,channel:string)=>api(`${at(id)}/share`,{method:'POST',body:JSON.stringify({channel})});
// the page the PDF is printed from, for the picture of the PDF in the message
export const invoicePreview=(id:string)=>api<{fileName:string;html:string}>(`${at(id)}/preview`);
// the PDF itself, open in a browser tab
export const pdfViewUrl=(id:string)=>`${apiBase()}${at(id)}/pdf?inline=1`;

// the clinic's email account (admins): Send's quick connect and Setup → Clinic email
export type EmailSetup={address:string;password:string;host:string;port:string};
export const KNOWN_MAIL:[RegExp,string,number][]=[[/@(gmail|googlemail)\.com$/i,'smtp.gmail.com',587],[/@(outlook|hotmail|live|msn)\.[a-z.]+$/i,'smtp-mail.outlook.com',587],
 [/@(yahoo|ymail)\.[a-z.]+$/i,'smtp.mail.yahoo.com',465],[/@zoho(mail)?\.[a-z.]+$/i,'smtp.zoho.com',465]];
// the server of a well-known email address (Gmail, Outlook, Yahoo, Zoho), or null
export const knownMailServer=(address:string)=>{const k=KNOWN_MAIL.find(([re])=>re.test(address.trim()));return k?{host:k[1],port:k[2]}:null;};
export const isGmail=(address:string)=>/@(gmail|googlemail)\.com$/i.test(address.trim());
export const connectEmail=(s:EmailSetup)=>{const known=!!knownMailServer(s.address);
 return api(`/system/email-config`,{method:'PUT',body:JSON.stringify({enabled:true,address:s.address.trim(),password:s.password,...(known?{}:{host:s.host.trim(),port:s.port.trim()})})});};

export async function invoicePdf(id:string):Promise<Blob>{
 let r:Response;
 try{r=await fetch(`${apiBase()}${at(id)}/pdf`,{credentials:'include',cache:'no-store',headers:{'X-Requested-With':'revere'}});}
 catch{throw new Error('Cannot reach the server to make the invoice PDF.');}
 if(!r.ok){const b=await r.json().catch(()=>({}));throw new Error(b.message||`Could not make the invoice PDF (${r.status})`);}
 const blob=await r.blob();
 return blob.type==='application/pdf'?blob:new Blob([blob],{type:'application/pdf'});
}

export function saveFile(blob:Blob,name:string){
 const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.rel='noopener';
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}

const enc=encodeURIComponent;const digits=(s:string)=>s.replace(/\D/g,'');
// the WhatsApp app on this computer, straight on the client's chat with the message typed in
export const whatsappApp=(p:SendPlan)=>`whatsapp://send?phone=${digits(p.to)}&text=${enc(p.text)}`;
// the same in WhatsApp Web, for a computer without the app
export const whatsappWeb=(p:SendPlan)=>`https://web.whatsapp.com/send?phone=${digits(p.to)}&text=${enc(p.text)}`;
// a new Gmail email, addressed and written
export const gmailCompose=(p:SendPlan)=>`https://mail.google.com/mail/?view=cm&fs=1&to=${enc(p.to)}&su=${enc(p.subject)}&body=${enc(p.text)}`;
// the computer's own email app (Outlook, Mail …)
export const mailApp=(p:SendPlan)=>`mailto:${p.to}?subject=${enc(p.subject)}&body=${enc(p.text.replace(/\r?\n/g,'\r\n'))}`;

// whatsapp: and mailto: open their app from a link click, and this page stays where it is
export function openApp(url:string){
 const a=document.createElement('a');a.href=url;a.rel='noopener';a.style.display='none';
 document.body.appendChild(a);a.click();a.remove();
}
