import type {Field,Resource,Row} from './meta';
export const money=(n:any)=>`৳ ${Number(n||0).toLocaleString('en-BD',{maximumFractionDigits:2})}`;
export const pretty=(s:string)=>String(s).replace(/_/g,' ');
export const titleCase=(s:string)=>s.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase());
export const fmtDate=(v:any)=>{if(!v)return '—';const s=String(v);const d=new Date(s);if(isNaN(d.getTime()))return s;return s.length>10?d.toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});};
export function fmtValue(f:Field|undefined,v:any):string{
 if(v===undefined||v===null||v==='')return '—';
 if(!f)return Array.isArray(v)?v.join(', '):typeof v==='object'?JSON.stringify(v):String(v);
 switch(f.type){case 'currency':return money(v);case 'boolean':return v?'Yes':'No';case 'date':case 'datetime':return fmtDate(v);case 'list':return Array.isArray(v)?v.map(x=>typeof x==='object'?JSON.stringify(x):x).join(', '):String(v);case 'secret':return '••••••';case 'file':return v?.name||'file';default:return typeof v==='object'?JSON.stringify(v):String(v);}
}
export const tone=(s:string)=>['active','completed','paid','verified','confirmed','published','approved','processed','received','granted','connected','configured','succeeded','matched','delivered','resolved','success','present','converted','available','sent','finalized','posted','applied','read','replied','subscribed','logged'].includes(s)?'good'
 :['pending','new','draft','submitted','requested','scheduled','partially_paid','partially_received','queued','pending_review','pending_approval','unread','open','planned','in_progress','checked_in','paused','variance','invited','dispatched','ordered','late','test','retrying','closed'].includes(s)?'warn'
 :['cancelled','failed','overdue','rejected','lost','no_show','disabled','error','blocked','expired','absent','revoked','escalated','refunded','suppressed','unreachable'].includes(s)?'bad':'neutral';
const esc=(v:any)=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
export function printRecord(res:Resource,row:Row,user?:string){
 const w=window.open('','_blank','width=800,height=900');if(!w)return;
 const rows=res.fields.filter(f=>f.type!=='secret'&&row.payload[f.key]!==undefined&&row.payload[f.key]!=='').map(f=>`<tr><th>${esc(f.label)}</th><td>${esc(fmtValue(f,row.payload[f.key]))}</td></tr>`).join('');
 const no=row.payload.invoiceNo||row.payload.receiptNo||row.payload.refundNo||row.payload.poNumber||row.payload.patientCode||row.id.slice(0,8).toUpperCase();
 w.document.write(`<html><head><title>${esc(res.singular)} ${esc(no)}</title><style>body{font-family:Inter,Arial,sans-serif;color:#263238;padding:32px}h1{margin:0;letter-spacing:.2em;color:#17343B}small{color:#66757a}table{width:100%;border-collapse:collapse;margin-top:20px}th{width:32%;text-align:left;font-size:12px;color:#66757a;padding:8px;border-bottom:1px solid #eee}td{padding:8px;font-size:13px;border-bottom:1px solid #eee}.hd{border-bottom:2px solid #B89A63;padding-bottom:10px;display:flex;justify-content:space-between;align-items:end}</style></head><body><div class="hd"><div style="display:flex;gap:12px;align-items:center"><img src="${location.origin}/brand/revere-mark.png" width="52" height="52" style="border-radius:10px"><div><h1>REVERE</h1><small>Aesthetic &amp; Wellness Clinic · The Art of Luxurious Aesthetics</small></div></div><div style="text-align:right"><b>${esc(res.singular)}</b><br/><small>No. ${esc(no)}</small></div></div><table>${rows}<tr><th>Status</th><td>${esc(pretty(row.status))}</td></tr></table><p><small>Printed ${new Date().toLocaleString()} ${user?'by '+esc(user):''} · Document ${esc(no)}</small></p></body></html>`);
 w.document.close();w.focus();setTimeout(()=>w.print(),300);
}
export const safeCell=(s:string)=>/^[=+\-@\t\r]/.test(s)&&!/^-?\d+(\.\d+)?$/.test(s)?`'${s}`:s;
export function downloadCsv(name:string,cols:{key:string;label:string}[],rows:Record<string,any>[]){
 const esc=(v:any)=>`"${safeCell(String(Array.isArray(v)?v.join('; '):v??'')).replace(/"/g,'""')}"`;
 const csv=[cols.map(c=>esc(c.label)).join(','),...rows.map(r=>cols.map(c=>esc(r[c.key])).join(','))].join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'}));a.download=name;a.click();URL.revokeObjectURL(a.href);
}
