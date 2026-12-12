// Client images (services/patientphotos.service): /api/patient-photos
//  GET  /?patientId=…          the client's photos, their photo consent, and what this person may do
//  POST /?patientId=…          a picture as the request body (image/jpeg, png or webp); details in the X-Photo-Meta
//                              header as URI-encoded JSON {source, category, treatment, note, fileName}
//  GET  /:id                   the picture (?download=1 to save it)
//  POST /:id/remove            take a photo off the client's images
//  POST /consent?patientId=…   record the client's photo consent {signedBy, agreed:true}
import express,{Router,Request,Response,NextFunction} from 'express';
import {auth} from '../middleware/auth';
import {Actor} from '../services/store';
import {HttpError} from '../services/record.service';
import {audit} from '../services/audit.service';
import {MAX_PHOTO_BYTES,listPatientPhotos,savePatientPhoto,readPatientPhoto,removePatientPhoto,recordPhotoConsent} from '../services/patientphotos.service';

const router=Router();router.use(auth);
const wrap=(fn:(req:Request,res:Response)=>Promise<any>)=>(req:Request,res:Response,next:NextFunction)=>fn(req,res).catch((e:any)=>{
 if(e instanceof HttpError)return res.status(e.status).json({message:e.message});
 if(e?.type==='entity.too.large')return res.status(413).json({message:'This picture is larger than 15 MB.'});
 next(e);
});
const actorOf=(req:Request)=>req.user! as Actor;
const metaOf=(req:Request):Record<string,any>=>{
 const v=req.get('x-photo-meta');if(!v)return {};
 try{const o=JSON.parse(decodeURIComponent(v));return o&&typeof o==='object'?o:{};}catch{throw new HttpError(400,'The photo details could not be read.');}
};
const asciiName=(s:string)=>s.replace(/[^A-Za-z0-9 ._()-]+/g,'_').slice(0,120)||'photo';
const raw=express.raw({type:()=>true,limit:MAX_PHOTO_BYTES});

router.get('/',wrap(async(req,res)=>{res.set('Cache-Control','no-store');res.json(await listPatientPhotos(actorOf(req),String(req.query.patientId||'')));}));
router.post('/consent',wrap(async(req,res)=>{
 const a=actorOf(req);const out=await recordPhotoConsent(a,String(req.query.patientId||''),req.body||{});
 if(out.created)await audit(a.id,a.branchId,'CONSENT_PHOTO','consents',out.consent?.id||null,{patientId:String(req.query.patientId||'')});
 res.status(out.created?201:200).json(out);}));
router.post('/',(req,res,next)=>raw(req,res,(e?:any)=>e?(e.type==='entity.too.large'?res.status(413).json({message:'This picture is larger than 15 MB.'}):next(e)):next()),wrap(async(req,res)=>{
 const a=actorOf(req);
 const photo=await savePatientPhoto(a,String(req.query.patientId||''),req.body,String(req.get('content-type')||''),metaOf(req));
 await audit(a.id,a.branchId,'PHOTO_ADD','patientfiles',photo.id,{patientId:photo.patientId,sizeKb:photo.sizeKb,source:photo.source});
 res.status(201).json({photo});}));
router.get('/:id',wrap(async(req,res)=>{
 const {data,type,fileName}=await readPatientPhoto(actorOf(req),String(req.params.id));
 // the web app (another port of the same site) shows it in an <img>; it stays private to this browser
 res.set({'Content-Type':type,'Content-Length':String(data.length),'Cache-Control':'private, max-age=600','Cross-Origin-Resource-Policy':'same-site',
  'Content-Disposition':`${req.query.download?'attachment':'inline'}; filename="${asciiName(fileName)}"`});
 res.end(data);}));
router.post('/:id/remove',wrap(async(req,res)=>{
 const a=actorOf(req);const r=await removePatientPhoto(a,String(req.params.id));
 await audit(a.id,a.branchId,'PHOTO_REMOVE','patientfiles',r.id,{patientId:r.patientId});
 res.json({ok:true});}));

export default router;
