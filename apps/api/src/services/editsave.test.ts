import {test,beforeEach} from 'node:test';import assert from 'node:assert/strict';
import {resetMemory,createRecord,getRecord,updateRecord} from './record.service';
import {insertRow} from './store';
const actor={id:'test-user',role:'super_admin',branchId:null};
beforeEach(()=>resetMemory());
const p=async(key:string,id:string)=>(await getRecord(key,id,actor))!.payload;

// Edit package: the field the user changed is kept, and the linked field follows it
test('package edit keeps the changed validity and price',async()=>{
 const pk=await createRecord('packages',{name:'Acne Pack',sessions:6,listPrice:15000,discountPercent:15,validityDays:180},actor);
 let x=await p('packages',pk.id);assert.equal(x.price,12750);
 await updateRecord('packages',pk.id,{...x,validityMonths:9},actor);
 x=await p('packages',pk.id);assert.equal(x.validityMonths,9);assert.equal(x.validityDays,270);
 await updateRecord('packages',pk.id,{...x,validityDays:90},actor);
 x=await p('packages',pk.id);assert.equal(x.validityDays,90);assert.equal(x.validityMonths,3);
 await updateRecord('packages',pk.id,{...x,price:12000},actor); // typed price is kept, discount follows
 x=await p('packages',pk.id);assert.equal(x.price,12000);assert.equal(x.discountPercent,20);
 await updateRecord('packages',pk.id,{...x,discountPercent:10},actor); // changed discount recalculates price
 x=await p('packages',pk.id);assert.equal(x.price,13500);
});

// Edit appointment: details can be saved even when the booking would no longer pass today's booking rules
test('appointment details save without re-checking an unchanged booking',async()=>{
 await insertRow('services',{name:'Hydrafacial',duration:45},'inactive',actor); // service switched off after booking
 await insertRow('staff',{name:'Dr. Nabila Khan',role:'doctor'},'active',actor);
 await insertRow('schedules',{doctor:'Dr. Nabila Khan',type:'available',day:'Mon',startTime:'10:00',endTime:'18:00'},'active',actor); // 2026-11-15 is a Sunday
 const a=await insertRow('appointments',{customer:'Shirin Sultana',doctor:'Dr. Nabila Khan',service:'Hydrafacial',dateTime:'2026-11-15T12:00',duration:45,notes:''},'completed',actor);
 await updateRecord('appointments',a.id,{...(await p('appointments',a.id)),notes:'Follow up in 2 weeks'},actor);
 assert.equal((await p('appointments',a.id)).notes,'Follow up in 2 weeks');
 // moving it is still checked
 await assert.rejects(async()=>updateRecord('appointments',a.id,{...(await p('appointments',a.id)),dateTime:'2026-11-22T12:00'},actor),/inactive|does not work/);
});
