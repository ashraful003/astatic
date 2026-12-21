// Client card → Images: photos of a client, taken with the camera during a treatment or added from the computer.
// Each photo is a Patient Files record (kind 'photo'), so EMR → Photos counts it too, but the picture itself is kept on
// the server's disk (PATIENT_PHOTOS_DIR, by default apps/api/storage/patient-photos, which git leaves out), not in
// MySQL: its max_allowed_packet (1 MB on XAMPP) is smaller than a photo. Pictures only go out through the API, to
// signed-in staff whose role may view Patient Files and who may see that client (routes/patientphotos.routes.ts).
// A photo can only be added once the client has given photo consent (a granted 'photo' consent that has not expired),
// the same rule as the Upload photo action; the consent can be recorded from the Images tab.
import {randomUUID} from 'crypto';
import {promises as fs} from 'fs';
import path from 'path';
import {Actor,Row,loadOne,insertRow} from './store';
import {HttpError,nowIso} from './record.service';
import {findAll,patchRow,sys} from './hooks.service';
import {can} from './permissions';
import {locking,sealBytes,unsealBytes} from '../sync/vault';
import {trackFile} from '../sync/capture';

export const MAX_PHOTO_BYTES=15*1024*1024;
const EXT={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'} as const;
type PhotoType=keyof typeof EXT;
export const PHOTO_CATEGORIES=['Before','After','Progress'];
export const CONSENT_TEXT='The client agrees that photos may be taken during treatment and kept in their client record, seen only by the clinic’s staff.';

export const photoRoot=()=>path.resolve(process.env.PATIENT_PHOTOS_DIR||path.join(__dirname,'..','..','storage','patient-photos'));

// what a picture is, read from its first bytes rather than from what the browser says
export function imageTypeOf(buf:Buffer):PhotoType|null{
 if(buf.length>=3&&buf[0]===0xff&&buf[1]===0xd8&&buf[2]===0xff)return 'image/jpeg';
 if(buf.length>=8&&buf.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a])))return 'image/png';
 if(buf.length>=12&&buf.toString('latin1',0,4)==='RIFF'&&buf.toString('latin1',8,12)==='WEBP')return 'image/webp';
 return null;
}

// a stored picture is "<client id>/<random id>.<jpg|png|webp>" inside the photo folder; any other name is refused
const STORED=/^[A-Za-z0-9-]{1,64}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;
export function storedPath(stored:any):string|null{
 const s=String(stored??'');if(!STORED.test(s))return null;
 const root=photoRoot();const full=path.resolve(root,s);
 return full.startsWith(root+path.sep)?full:null;
}
// a photo added earlier with the Upload photo action keeps its picture inside the record
const DATA_URL=/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/;
const hasPicture=(p:Record<string,any>)=>!!storedPath(p.stored)||DATA_URL.test(String(p.file?.dataUrl||''));

const lc=(v:any)=>String(v??'').trim().toLowerCase();
const clean=(v:any,max:number)=>String(v??'').replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
const who=(a:Actor)=>a.name||a.email||'';
// a record points at its client by id or patient code; older records, and ones whose patientId is free text (such as
// "Patient Id 17"), name the client only. One that points at another client is never matched by name.
const SOME_CLIENT=/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[A-Z]{1,6}-\d{2,})$/i;
const forClient=(r:Row,pt:Row)=>{
 const ref=String(r.payload.patientId??'').trim();
 if(ref&&(ref===pt.id||lc(ref)===lc(pt.payload.patientCode)))return true;
 if(SOME_CLIENT.test(ref))return false;
 return !!lc(r.payload.patient)&&lc(r.payload.patient)===lc(pt.payload.name);
};
type Photo=Record<string,any>&{id:string;created_at:string};
const shape=(r:Row):Photo=>{const {file,stored,...p}=r.payload;void file;void stored;return {...p,id:r.id,created_at:r.created_at};};

async function clientOf(actor:Actor,patientId:any){
 const pt=await loadOne('patients',String(patientId??''),actor);
 if(!pt)throw new HttpError(404,'Client not found');
 return pt;
}

// the client's photo consent in force: granted, and not past its expiry date
export async function photoConsent(pt:Row){
 const today=nowIso().slice(0,10);
 const live=(await findAll('consents',r=>r.payload.type==='photo'&&r.status==='granted'&&forClient(r,pt)))
  .filter(r=>!r.payload.expiresAt||String(r.payload.expiresAt).slice(0,10)>=today)
  .sort((a,b)=>String(b.payload.signedAt||b.created_at).localeCompare(String(a.payload.signedAt||a.created_at)));
 const c=live[0];
 return c?{id:c.id,signedBy:String(c.payload.signedBy||''),signedAt:String(c.payload.signedAt||c.created_at),expiresAt:String(c.payload.expiresAt||'')}:null;
}
// whoever may add photos may also record the client's photo consent when they take them
const mayRecordConsent=async(actor:Actor)=>(await can(actor.role,'consents','create'))||(await can(actor.role,'patientfiles','create'));

export async function listPatientPhotos(actor:Actor,patientId:string){
 if(!(await can(actor.role,'patientfiles','view')))throw new HttpError(403,'Your role cannot see client images.');
 const pt=await clientOf(actor,patientId);
 const rows=(await findAll('patientfiles',r=>r.payload.kind==='photo'&&r.status!=='archived'&&forClient(r,pt)&&hasPicture(r.payload),actor))
  .sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
 return {photos:rows.map(shape),consent:await photoConsent(pt),canAdd:await can(actor.role,'patientfiles','create'),
  canRemoveAny:await can(actor.role,'patientfiles','archive'),canRecordConsent:await mayRecordConsent(actor)};
}

const fileNameOf=(v:any,ext:string)=>{
 const base=clean(v,100).replace(/\.[A-Za-z0-9]{1,5}$/,'').replace(/[^A-Za-z0-9 ._()-]+/g,'-').replace(/^[-. ]+|[-. ]+$/g,'');
 return `${base||`photo-${nowIso().slice(0,19).replace(/[:T]/g,'-')}`}.${ext}`;
};

// a picture from the camera or the computer: checked, kept on disk, and recorded as a Patient Files photo
export async function savePatientPhoto(actor:Actor,patientId:string,buf:unknown,declared:string,meta:Record<string,any>){
 if(!(await can(actor.role,'patientfiles','create')))throw new HttpError(403,'Your role cannot add client images.');
 const pt=await clientOf(actor,patientId);
 if(!(await photoConsent(pt)))throw new HttpError(409,`${pt.payload.name||'This client'} has not given photo consent yet. Record the photo consent first.`);
 if(!Buffer.isBuffer(buf)||!buf.length)throw new HttpError(400,'No picture was received. Take or choose the photo again.');
 if(buf.length>MAX_PHOTO_BYTES)throw new HttpError(413,'This picture is larger than 15 MB.');
 const type=imageTypeOf(buf);
 if(!type)throw new HttpError(400,'Only JPG, PNG or WebP pictures can be added.');
 const said=lc(declared.split(';')[0]);if(said&&said!=='application/octet-stream'&&said!==type)throw new HttpError(400,'The picture does not match its file type.');
 const ext=EXT[type];const stored=`${/^[A-Za-z0-9-]{1,64}$/.test(pt.id)?pt.id:'other'}/${randomUUID()}.${ext}`;
 const full=storedPath(stored);if(!full)throw new HttpError(500,'The picture could not be stored.');
 await fs.mkdir(path.dirname(full),{recursive:true});await fs.writeFile(full,locking()?sealBytes(buf):buf,{flag:'wx'});
 const payload={patient:String(pt.payload.name||''),patientId:pt.id,fileName:fileNameOf(meta.fileName,ext),kind:'photo',
  category:PHOTO_CATEGORIES.find(c=>lc(c)===lc(meta.category))||'',treatment:clean(meta.treatment,120),note:clean(meta.note,500),
  sizeKb:Math.max(1,Math.round(buf.length/1024)),mimeType:type,uploadedBy:who(actor),uploadedById:actor.id,source:meta.source==='camera'?'camera':'upload',stored};
 let row:Row;
 try{row=await insertRow('patientfiles',payload,'active',{...actor,branchId:pt.branch_id});trackFile(stored,row.id);}
 catch(e){await fs.unlink(full).catch(()=>{});throw e;}
 await patchRow(pt,{},actor,['Photo added',[payload.category,payload.treatment,payload.fileName].filter(Boolean).join(' · ')]).catch(()=>{});
 return shape(row);
}

// the picture itself, for someone who may see this client's files
export async function readPatientPhoto(actor:Actor,id:string){
 if(!(await can(actor.role,'patientfiles','view')))throw new HttpError(403,'Your role cannot see client images.');
 const row=await loadOne('patientfiles',String(id??''),actor);
 if(!row||row.payload.kind!=='photo'||row.status==='archived')throw new HttpError(404,'Image not found');
 const p=row.payload;const full=storedPath(p.stored);
 if(full){
  let data=await fs.readFile(full).then(b=>unsealBytes(b),()=>null);
  // added on another computer and not copied here yet: ask the host for it now
  if(!data)data=await (await import('../sync/device')).fetchFile(String(p.stored));
  if(!data)throw new HttpError(404,'This picture has not reached this computer yet. It comes when the computer is online.');
  const type=imageTypeOf(data);if(!type)throw new HttpError(404,'Image not found');
  return {data,type:type as string,fileName:String(p.fileName||'photo')};
 }
 const m=DATA_URL.exec(String(p.file?.dataUrl||''));
 if(m)return {data:Buffer.from(m[2],'base64'),type:m[1],fileName:String(p.fileName||'photo')};
 throw new HttpError(404,'This photo has no picture attached.');
}

// taken off the client's images (archived, the file stays): by the person who took it, or by someone who may archive files
export async function removePatientPhoto(actor:Actor,id:string){
 const row=await loadOne('patientfiles',String(id??''),actor);
 if(!row||row.payload.kind!=='photo'||row.status==='archived')throw new HttpError(404,'Image not found');
 const own=row.payload.uploadedById===actor.id&&(await can(actor.role,'patientfiles','create'));
 if(!own&&!(await can(actor.role,'patientfiles','archive')))throw new HttpError(403,'Only the person who took this photo, or an admin, can remove it.');
 await patchRow(row,{removedBy:who(actor),removedAt:nowIso()},actor,['Removed from client images',String(row.payload.fileName||'')],'archived');
 const pt=row.payload.patientId?await loadOne('patients',String(row.payload.patientId),actor):null;
 if(pt)await patchRow(pt,{},actor,['Photo removed',String(row.payload.fileName||'')]).catch(()=>{});
 return {id:row.id,patientId:String(row.payload.patientId||'')};
}

// the client agrees to photos: recorded as a granted 'photo' consent
export async function recordPhotoConsent(actor:Actor,patientId:string,input:Record<string,any>){
 if(!(await mayRecordConsent(actor)))throw new HttpError(403,'Your role cannot record consent.');
 const pt=await clientOf(actor,patientId);
 if(input?.agreed!==true)throw new HttpError(400,'Tick that the client agrees to photos first.');
 const had=await photoConsent(pt);if(had)return {consent:had,created:false};
 const signedBy=clean(input.signedBy,120)||String(pt.payload.name||'');
 await sys('consents',{patient:String(pt.payload.name||''),patientId:pt.id,type:'photo',form:'Photo consent',details:CONSENT_TEXT,signedBy,signedAt:nowIso()},'granted',{...actor,branchId:pt.branch_id});
 await patchRow(pt,{},actor,['Photo consent recorded',`Signed by ${signedBy}`]).catch(()=>{});
 return {consent:await photoConsent(pt),created:true};
}
