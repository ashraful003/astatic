// Calendar → appointment for a nurse: the client's consent forms (fill one in), images and packages, and nothing else
// about the client: no client record, EMR, notes or money
import {test,beforeEach} from 'node:test';import assert from 'node:assert/strict';
import {resetMemory,insertRow,Actor} from './store';
import {can,permissionsFor,folderOnly,clearPermissionCache} from './permissions';
import {consentMeta,submitConsent} from './consentform.service';
import {listRecords,getRecord} from './record.service';
import {catalog,runReport} from './reports';
import {sources,runCustom} from './analytics.service';
const admin:Actor={id:'admin-1',role:'clinic_admin',branchId:null,name:'Admin One'};
const nurse:Actor={id:'nurse-1',role:'nurse',branchId:null,name:'Nurse One'};
const therapist:Actor={id:'th-1',role:'therapist',branchId:null,name:'Therapist One'};
beforeEach(()=>{resetMemory();clearPermissionCache();});
const SIG='data:image/png;base64,iVBORw0KGgo=';

test('a nurse may see and fill in consent forms, see images and packages, and nothing else about a client',async()=>{
 for(const [res,act] of [['consents','view'],['consents','create'],['patientfiles','view'],['patientfiles','create'],['customerpackages','view'],['packageledger','view'],['appointments','view']])
  assert.equal(await can('nurse',res,act),true,`${res} ${act}`);
 for(const [res,act] of [['patients','view'],['patients','edit'],['encounters','view'],['prescriptions','view'],['treatmentplans','view'],['letters','view'],['reportvisits','view'],['conversations','view'],['memberships','view'],['consents','archive'],['invoices','view'],['payments','view'],['patientfiles','archive']])
  assert.equal(await can('nurse',res,act),false,`${res} ${act}`);
 assert.equal(await folderOnly('nurse'),true);for(const r of ['doctor','therapist','receptionist','clinic_admin','call_center_agent','accountant'])assert.equal(await folderOnly(r),false,r);
 assert.ok((await permissionsFor('nurse')).consents.includes('create'));
 assert.equal(await can('therapist','consents','create'),false);// only the nurse was asked for
});

test('a nurse fills in the consent form from the appointment and it lands on the client',async()=>{
 await insertRow('staff',{name:'Dr. Test',role:'doctor'},'active',admin);
 const pt=await insertRow('patients',{name:'Shirin Sultana',phone:'01711000000'},'active',admin);
 const ap=await insertRow('appointments',{customer:'Shirin Sultana',patientId:pt.id,service:'Facial',doctor:'Dr. Test',dateTime:'2026-12-23T10:00'},'confirmed',admin);
 const m=await consentMeta(ap.id,nurse);assert.equal(m.canSubmit,true);assert.equal(m.patient?.name,'Shirin Sultana');
 const data={name:'Shirin Sultana',categories:['Wellness Treatment'],doctor:'Dr. Test',clientName:'Shirin Sultana',clientSignature:SIG,clientDate:'2026-12-23',agreeHistory:true,agreeConsent:true};
 const r:any=await submitConsent({appointmentId:ap.id,data},nurse);assert.ok(r.id);
 await assert.rejects(()=>submitConsent({appointmentId:ap.id,data},therapist),(e:any)=>e?.status===403);
});

test('a stored nurse role still holding the old default follows the new one; one changed by hand stays as it is',async()=>{
 const old={appointments:['view'],patients:['view','edit'],emr:['view','create','edit'],catalog:['view'],notifications:['view','edit']};
 const row=await insertRow('roles',{roleKey:'nurse',label:'nurse',permissions:old},'active',admin);clearPermissionCache();
 assert.equal(await can('nurse','patients','view'),false);assert.equal(await can('nurse','encounters','view'),false);assert.equal(await can('nurse','consents','create'),true);
 resetMemory();await insertRow('roles',{roleKey:'nurse',label:'nurse',permissions:{...old,patients:['view']}},'active',admin);clearPermissionCache();
 assert.equal(await can('nurse','patients','view'),true,'an admin gave nurses client records on the Team page');assert.equal(await folderOnly('nurse'),false);
 assert.ok(row.id);
});

test('on the calendar a nurse sees who is booked, when and for what, but not the booking\'s contact details or notes',async()=>{
 const ap=await insertRow('appointments',{customer:'Shirin Sultana',patientId:'p-1',phone:'01711000000',email:'s@x.test',age:31,area:'Dhanmondi',notes:'Prefers mornings',service:'Facial',doctor:'Dr. Test',dateTime:'2026-12-23T10:00'},'confirmed',admin);
 const seen=(await listRecords('appointments',nurse,'','',1,20)).data[0].payload;const one=(await getRecord('appointments',ap.id,nurse))!.payload;
 for(const p of [seen,one]){for(const k of ['phone','email','age','area','notes'])assert.equal(k in p,false,k);assert.equal(p.customer,'Shirin Sultana');assert.equal(p.service,'Facial');assert.equal(p.dateTime,'2026-12-23T10:00');}
 const full=(await getRecord('appointments',ap.id,admin))!.payload;assert.equal(full.phone,'01711000000');assert.equal(full.notes,'Prefers mornings');
 assert.equal((await getRecord('appointments',ap.id,{...admin,role:'doctor'}))!.payload.phone,'01711000000');
});

test('in Analytics a nurse gets the appointment and package reports only: no money, no custom reports',async()=>{
 const keys=(await catalog('nurse')).flatMap(c=>c.reports.map(r=>r.key));
 assert.ok(keys.includes('apt-daily')&&keys.includes('pkg-active'),keys.join());
 for(const k of keys)assert.ok(/^(apt|doc|pkg)-/.test(k)&&!['pkg-total-sales','pkg-wise-sales','apt-to-treatment'].includes(k),k);
 await assert.rejects(()=>runReport('svc-discount',{},nurse),(e:any)=>e?.status===403);
 await assert.rejects(()=>runReport('svc-revenue',{},nurse),(e:any)=>e?.status===403);
 assert.deepEqual(await sources(nurse),[]);await assert.rejects(()=>runCustom(nurse,{source:'appointments',fields:['customer','phone']}));
 assert.ok((await catalog('doctor')).flatMap(c=>c.reports.map(r=>r.key)).includes('svc-popular'),'other roles keep theirs');
});
