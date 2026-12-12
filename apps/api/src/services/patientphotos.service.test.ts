import {test,beforeEach,after} from 'node:test';import assert from 'node:assert/strict';
import fs from 'fs';import os from 'os';import path from 'path';
import {resetMemory,insertRow,Actor} from './store';
import {imageTypeOf,storedPath,photoRoot,listPatientPhotos,savePatientPhoto,readPatientPhoto,removePatientPhoto,recordPhotoConsent} from './patientphotos.service';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'revere-photos-'));process.env.PATIENT_PHOTOS_DIR=dir;
after(()=>{if(dir.startsWith(os.tmpdir()))fs.rmSync(dir,{recursive:true,force:true});});
const admin:Actor={id:'admin-1',role:'clinic_admin',branchId:null,name:'Admin One'};
const doctor:Actor={id:'doc-1',role:'doctor',branchId:null,name:'Dr. Test'};
const otherDoctor:Actor={id:'doc-2',role:'doctor',branchId:null,name:'Dr. Other'};
const front:Actor={id:'rec-1',role:'receptionist',branchId:null,name:'Front Desk'};
const agent:Actor={id:'cc-1',role:'call_center_agent',branchId:null,name:'Agent'};
const JPEG=Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0,0x00,0x10]),Buffer.from('JFIF picture bytes')]);
const PNG=Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),Buffer.from('png bytes')]);
const WEBP=Buffer.concat([Buffer.from('RIFF'),Buffer.from([1,2,3,4]),Buffer.from('WEBPVP8 ')]);
const status=(n:number)=>(e:any)=>e?.status===n;
beforeEach(()=>resetMemory());

test('client photos: a picture is known by its bytes, and only a stored name inside the photo folder is opened',()=>{
 assert.equal(imageTypeOf(JPEG),'image/jpeg');assert.equal(imageTypeOf(PNG),'image/png');assert.equal(imageTypeOf(WEBP),'image/webp');
 assert.equal(imageTypeOf(Buffer.from('GIF89a')),null);assert.equal(imageTypeOf(Buffer.from('<svg/>')),null);
 const ok='3f0c2a1e-1111-4222-8333-944455556666/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d.jpg';
 assert.equal(storedPath(ok),path.join(photoRoot(),ok));
 for(const bad of ['../.env','..\\x.jpg','/etc/passwd','p/../../x.jpg','p/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d.svg','',null])assert.equal(storedPath(bad),null);
});

test('client photos need photo consent; they are kept on disk, shown to those who may see the client, and removed by their taker or an admin',async()=>{
 const pt=await insertRow('patients',{name:'Photo Client',assignedDoctor:'Dr. Test'},'active',admin);
 // no consent yet: nothing can be added, and consent needs a tick
 await assert.rejects(()=>savePatientPhoto(admin,pt.id,JPEG,'image/jpeg',{}),status(409));
 await assert.rejects(()=>recordPhotoConsent(admin,pt.id,{signedBy:'Photo Client'}),status(400));
 await assert.rejects(()=>recordPhotoConsent(agent,pt.id,{agreed:true}),status(403));
 const c=await recordPhotoConsent(doctor,pt.id,{agreed:true,signedBy:'Parent of Photo Client'});
 assert.equal(c.created,true);assert.equal(c.consent?.signedBy,'Parent of Photo Client');
 assert.equal((await recordPhotoConsent(admin,pt.id,{agreed:true})).created,false);
 // bad pictures are refused
 await assert.rejects(()=>savePatientPhoto(admin,pt.id,Buffer.from('not a picture'),'image/jpeg',{}),status(400));
 await assert.rejects(()=>savePatientPhoto(admin,pt.id,JPEG,'image/png',{}),status(400));
 await assert.rejects(()=>savePatientPhoto(admin,pt.id,Buffer.alloc(0),'image/jpeg',{}),status(400));
 await assert.rejects(()=>savePatientPhoto(admin,'no-such-client',JPEG,'image/jpeg',{}),status(404));
 await assert.rejects(()=>savePatientPhoto(agent,pt.id,JPEG,'image/jpeg',{}),status(403));
 // the doctor takes one with the camera, the front desk adds one from the computer
 const a=await savePatientPhoto(doctor,pt.id,JPEG,'image/jpeg',{source:'camera',category:'before',treatment:'PRP Hair Therapy',note:'Crown, top view',fileName:'../IMG 001.HEIC'});
 assert.equal(a.kind,'photo');assert.equal(a.category,'Before');assert.equal(a.source,'camera');assert.equal(a.fileName,'IMG 001.jpg');
 assert.equal(a.uploadedBy,'Dr. Test');assert.equal(a.patientId,pt.id);assert.equal('stored' in a,false);
 const b=await savePatientPhoto(front,pt.id,PNG,'image/png',{category:'Sideways',fileName:''});
 assert.equal(b.category,'');assert.equal(b.source,'upload');assert.match(String(b.fileName),/^photo-\d{4}-\d{2}-\d{2}-.*\.png$/);
 assert.equal(fs.readdirSync(path.join(dir,pt.id)).length,2);
 // who sees what
 const mine=await listPatientPhotos(admin,pt.id);
 assert.deepEqual(mine.photos.map(p=>p.id).sort(),[a.id,b.id].sort());assert.equal(mine.canAdd,true);assert.equal(mine.canRemoveAny,true);assert.ok(mine.consent);
 const doc=await listPatientPhotos(doctor,pt.id);assert.equal(doc.photos.length,2);assert.equal(doc.canAdd,true);assert.equal(doc.canRemoveAny,false);
 assert.equal((await listPatientPhotos(otherDoctor,pt.id)).photos.length,0);
 assert.equal((await listPatientPhotos(front,pt.id)).canAdd,true);
 await assert.rejects(()=>listPatientPhotos(agent,pt.id),status(403));
 const pic=await readPatientPhoto(front,a.id);assert.equal(pic.type,'image/jpeg');assert.ok(pic.data.equals(JPEG));
 await assert.rejects(()=>readPatientPhoto(agent,a.id),status(403));
 // removing: not someone else's photo (unless an admin), but your own
 await assert.rejects(()=>removePatientPhoto(doctor,b.id),status(403));
 await removePatientPhoto(doctor,a.id);
 await removePatientPhoto(admin,b.id);
 assert.equal((await listPatientPhotos(admin,pt.id)).photos.length,0);
 await assert.rejects(()=>readPatientPhoto(admin,a.id),status(404));
});

test('client photos: a consent counts for the client its id or patient code names, and by name only when it names no other client',async()=>{
 const a=await insertRow('patients',{name:'Same Name',patientCode:'PT-00901'},'active',admin);
 const b=await insertRow('patients',{name:'Same Name',patientCode:'PT-00902'},'active',admin);
 const c=await insertRow('patients',{name:'Seed Client',patientCode:'PT-00017'},'active',admin);
 await insertRow('consents',{patient:'Same Name',patientId:a.id,type:'photo',signedBy:'A',signedAt:'2026-01-01T10:00'},'granted',admin);
 await insertRow('consents',{patient:'Seed Client',patientId:'Patient Id 17',type:'photo',signedBy:'C',signedAt:'2026-01-01T10:00'},'granted',admin);
 assert.equal((await listPatientPhotos(admin,a.id)).consent?.signedBy,'A');
 assert.equal((await listPatientPhotos(admin,b.id)).consent,null);
 assert.equal((await listPatientPhotos(admin,c.id)).consent?.signedBy,'C');
 await insertRow('consents',{patient:'Same Name',patientId:'pt-00902',type:'photo',signedBy:'B',signedAt:'2026-01-02T10:00'},'granted',admin);
 assert.equal((await listPatientPhotos(admin,b.id)).consent?.signedBy,'B');
 assert.equal((await listPatientPhotos(admin,a.id)).consent?.signedBy,'A');
});

test('client photos: an expired or revoked photo consent does not count',async()=>{
 const pt=await insertRow('patients',{name:'Lapsed Client'},'active',admin);
 await insertRow('consents',{patient:'Lapsed Client',type:'photo',signedBy:'Lapsed Client',signedAt:'2025-01-01T10:00',expiresAt:'2025-12-31'},'granted',admin);
 await insertRow('consents',{patient:'Lapsed Client',patientId:pt.id,type:'photo',signedBy:'Lapsed Client',signedAt:'2026-01-01T10:00'},'revoked',admin);
 await insertRow('consents',{patient:'Lapsed Client',patientId:pt.id,type:'treatment',signedBy:'Lapsed Client',signedAt:'2026-01-01T10:00'},'granted',admin);
 assert.equal((await listPatientPhotos(admin,pt.id)).consent,null);
 await assert.rejects(()=>savePatientPhoto(admin,pt.id,JPEG,'image/jpeg',{}),status(409));
});
