import {HttpError} from './record.service'; // used only when a check fails, so the circular import is safe
const FILE_OK=['application/pdf','image/png','image/jpeg','image/webp','image/gif','text/plain','text/csv','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
const MAGIC:Record<string,number[]>={'application/pdf':[0x25,0x50,0x44,0x46],'image/png':[0x89,0x50,0x4e,0x47],'image/jpeg':[0xff,0xd8,0xff],'image/gif':[0x47,0x49,0x46]};
// uploaded files: only known safe types, a size cap, and the bytes must really be what the label says (no script dressed up as a picture)
export const checkFile=(o:any)=>{
 if(!o.dataUrl)return;
 const m=/^data:([\w.+\/-]+);base64,([A-Za-z0-9+\/=]*)$/.exec(String(o.dataUrl));
 if(!m)throw new HttpError(400,'This file could not be read. Try attaching it again.');
 const type=m[1].toLowerCase();
 if(!FILE_OK.includes(type))throw new HttpError(400,'This file type is not allowed. Use PDF, JPG, PNG, WebP, Word or Excel files.');
 if(o.type&&String(o.type).toLowerCase()!==type)throw new HttpError(400,'The file type does not match its content.');
 if(m[2].length>11_000_000)throw new HttpError(413,'File is too large (8 MB maximum).');
 const sig=MAGIC[type];if(sig){const head=Buffer.from(m[2].slice(0,16),'base64');if(!sig.every((b,i)=>head[i]===b))throw new HttpError(400,'The file content does not match its type.');}
};
// every uploaded file anywhere in a request body (up to two levels deep) is checked
export const checkUploads=(body:any)=>{if(!body||typeof body!=='object')return;for(const v of Object.values(body)){if(v&&typeof v==='object'){if((v as any).dataUrl)checkFile(v);else for(const w of Object.values(v as any))if(w&&typeof w==='object'&&(w as any).dataUrl)checkFile(w);}}};
