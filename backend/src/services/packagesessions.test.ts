import {test,beforeEach} from 'node:test';import assert from 'node:assert/strict';
import {resetMemory,listRecords} from './record.service';
import {runAction} from './action.service';
import {insertRow} from './store';
const actor={id:'test-user',role:'super_admin',branchId:null};
beforeEach(()=>resetMemory());

test('package session hint matches what Complete Session (Package) can do',async()=>{
 await insertRow('packages',{name:'Wellness IV Drip 3-Session Pack',services:['Wellness IV Drip']},'published',actor);
 await insertRow('packages',{name:'Dermal Filler 3-Session Pack',services:['Dermal Filler']},'published',actor);
 const cp=await insertRow('customerpackages',{customer:'Shirin Sultana',package:'Dermal Filler 3-Session Pack',purchased:3,redeemed:0,available:3},'active',actor);
 const iv=await insertRow('appointments',{customer:'Shirin Sultana',service:'Wellness IV Drip',dateTime:'2026-11-18T12:00',duration:45},'in_progress',actor);
 const filler=await insertRow('appointments',{customer:'Shirin Sultana',service:'Dermal Filler',dateTime:'2026-11-18T14:00',duration:45},'in_progress',actor);

 const hint=async(id:string)=>((await listRecords('appointments',actor,'','',1,100)).data.find((r:any)=>r.id===id) as any)?.hints?.packageSessions;
 assert.equal(await hint(iv.id),0);
 await assert.rejects(()=>runAction('appointments',iv.id,'redeem_package',{},actor),/no active package with sessions left/);

 assert.equal(await hint(filler.id),3);
 const r=await runAction('appointments',filler.id,'redeem_package',{},actor);
 assert.match(String(r.message),/Dermal Filler 3-Session Pack/);
 const after=(await listRecords('customerpackages',actor)).data.find((x:any)=>x.id===cp.id)!;
 assert.equal(Number(after.payload.redeemed),1);
 assert.equal(await hint(filler.id),2);
});

test('only a doctor or an admin completes or undoes a package session; a nurse and the rest only look',async()=>{
 await insertRow('packages',{name:'Dermal Filler 3-Session Pack',services:['Dermal Filler']},'published',actor);
 const cp=await insertRow('customerpackages',{customer:'Shirin Sultana',package:'Dermal Filler 3-Session Pack',purchased:3,redeemed:0,available:3},'active',actor);
 const ap=await insertRow('appointments',{customer:'Shirin Sultana',service:'Dermal Filler',dateTime:'2026-11-18T14:00',duration:45},'in_progress',actor);
 const as=(role:string)=>({id:'u-'+role,role,branchId:null});
 const used=async()=>Number((await listRecords('customerpackages',actor)).data.find((x:any)=>x.id===cp.id)!.payload.redeemed);
 for(const role of ['nurse','therapist','branch_manager','receptionist','accountant','call_center_agent']){
  await assert.rejects(()=>runAction('customerpackages',cp.id,'redeem',{},as(role)),(e:any)=>e?.status===403,role+' redeem');
  await assert.rejects(()=>runAction('appointments',ap.id,'redeem_package',{},as(role)),(e:any)=>e?.status===403,role+' redeem_package');
 }
 assert.equal(await used(),0);
 await runAction('customerpackages',cp.id,'redeem',{},as('doctor'));assert.equal(await used(),1);
 await assert.rejects(()=>runAction('customerpackages',cp.id,'undo_session',{reason:'Wrong client'},as('nurse')),(e:any)=>e?.status===403,'nurse undo');
 await runAction('customerpackages',cp.id,'undo_session',{reason:'Wrong client'},as('clinic_admin'));assert.equal(await used(),0);
 await runAction('appointments',ap.id,'redeem_package',{},as('clinic_admin'));assert.equal(await used(),1);// a session tied to the visit skips the few-seconds double-deduction wait
 await runAction('customerpackages',cp.id,'undo_session',{reason:'Taken back'},as('super_admin'));assert.equal(await used(),0);
});
