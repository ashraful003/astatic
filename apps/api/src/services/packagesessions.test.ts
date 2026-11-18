import {test,beforeEach} from 'node:test';import assert from 'node:assert/strict';
import {resetMemory,listRecords} from './record.service';
import {runAction} from './action.service';
import {insertRow} from './store';
const actor={id:'test-user',role:'super_admin',branchId:null};
beforeEach(()=>resetMemory());

// "Complete Session (Package)": offered only when the customer owns a paid package for the service, and then it deducts a session
test('package session hint matches what Complete Session (Package) can do',async()=>{
 await insertRow('packages',{name:'Wellness IV Drip 3-Session Pack',services:['Wellness IV Drip']},'published',actor);
 await insertRow('packages',{name:'Dermal Filler 3-Session Pack',services:['Dermal Filler']},'published',actor);
 const cp=await insertRow('customerpackages',{customer:'Shirin Sultana',package:'Dermal Filler 3-Session Pack',purchased:3,redeemed:0,available:3},'active',actor);
 const iv=await insertRow('appointments',{customer:'Shirin Sultana',service:'Wellness IV Drip',dateTime:'2026-11-18T12:00',duration:45},'in_progress',actor);
 const filler=await insertRow('appointments',{customer:'Shirin Sultana',service:'Dermal Filler',dateTime:'2026-11-18T14:00',duration:45},'in_progress',actor);

 const hint=async(id:string)=>((await listRecords('appointments',actor,'','',1,100)).data.find((r:any)=>r.id===id) as any)?.hints?.packageSessions;
 assert.equal(await hint(iv.id),0); // no IV Drip package → button hidden
 await assert.rejects(()=>runAction('appointments',iv.id,'redeem_package',{},actor),/no active package with sessions left/);

 assert.equal(await hint(filler.id),3); // matching package → button shown, and it works
 const r=await runAction('appointments',filler.id,'redeem_package',{},actor);
 assert.match(String(r.message),/Dermal Filler 3-Session Pack/);
 const after=(await listRecords('customerpackages',actor)).data.find((x:any)=>x.id===cp.id)!;
 assert.equal(Number(after.payload.redeemed),1);
 assert.equal(await hint(filler.id),2);
});
