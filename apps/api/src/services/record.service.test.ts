import {test,beforeEach} from 'node:test';import assert from 'node:assert/strict';
import {resetMemory,createRecord,listRecords,getRecord,updateRecord,deleteRecord} from './record.service';
import {runAction} from './action.service';
const actor={id:'test-user',role:'super_admin',branchId:null};
beforeEach(()=>resetMemory());
test('CRUD, search, status filter and pagination work',async()=>{
 const a=await createRecord('leads',{name:'Test Lead Alpha',phone:'01700000000'},actor);
 await createRecord('leads',{name:'Second Lead',phone:'01700000001'},actor);
 assert.equal((await getRecord('leads',a.id,actor))?.payload.name,'Test Lead Alpha');
 assert.equal((await listRecords('leads',actor,'alpha')).pagination.total,1);
 assert.equal((await listRecords('leads',actor,'','new')).pagination.total,2);
 assert.equal((await listRecords('leads',actor,'','',1,1)).data.length,1);
 const r=await runAction('leads',a.id,'change_stage',{stage:'contacted'},actor);
 assert.equal(r.record?.status,'contacted');
 assert.equal(await deleteRecord('leads',a.id,actor),true); // archive, history kept
 assert.equal((await getRecord('leads',a.id,actor))?.status,'archived');
});
test('validation rejects bad input and unknown module',async()=>{
 await assert.rejects(()=>createRecord('leads',{name:'No phone'},actor),/Phone or email is required/);
 await assert.rejects(()=>createRecord('leads',{name:'X',phone:'abc'},actor),/valid phone/);
 await assert.rejects(()=>createRecord('unknown',{},actor));
});
test('lost reason is required and converted leads cannot be lost',async()=>{
 const l=await createRecord('leads',{name:'Lead',phone:'01711111111',consent:true},actor);
 await assert.rejects(()=>runAction('leads',l.id,'mark_lost',{},actor),/Lost Reason is required/);
 const c=await runAction('leads',l.id,'convert',{},actor);assert.equal(c.record?.status,'converted');
 assert.equal((await listRecords('customers',actor)).pagination.total,1);
 await assert.rejects(()=>runAction('leads',l.id,'mark_lost',{lostReason:'Price'},actor),/not available/);
});
test('appointment conflicts are blocked and status workflow is enforced',async()=>{
 const a=await createRecord('appointments',{customer:'A',service:'Facial',doctor:'Dr X',dateTime:'2026-12-01T10:00',duration:60},actor);
 await assert.rejects(()=>createRecord('appointments',{customer:'B',service:'Facial',doctor:'Dr X',dateTime:'2026-12-01T10:30',duration:30},actor),/already has an appointment/);
 await assert.rejects(()=>runAction('appointments',a.id,'complete',{},actor),/not available/);
 await runAction('appointments',a.id,'confirm',{},actor);await runAction('appointments',a.id,'check_in',{},actor);
 const s=await runAction('appointments',a.id,'start_consultation',{},actor);assert.equal(s.created.length,1);
});
test('invoice lifecycle: finalize locks, overpayment blocked, partial then full payment',async()=>{
 const inv=await createRecord('invoices',{customer:'Pay Customer'},actor);assert.equal(inv.status,'draft');
 await runAction('invoices',inv.id,'add_item',{description:'Facial',itemType:'service',quantity:2,unitPrice:5000},actor);
 await runAction('invoices',inv.id,'finalize',{},actor);
 await assert.rejects(()=>updateRecord('invoices',inv.id,{customer:'Hacker'},actor),/locked/);
 await assert.rejects(()=>runAction('invoices',inv.id,'collect_payment',{amount:99999,method:'cash'},actor),/exceeds invoice balance/);
 await runAction('invoices',inv.id,'collect_payment',{amount:4000,method:'cash'},actor);
 assert.equal((await getRecord('invoices',inv.id,actor))?.status,'partially_paid');
 await runAction('invoices',inv.id,'collect_payment',{amount:6000,method:'bkash'},actor);
 const done=await getRecord('invoices',inv.id,actor);assert.equal(done?.status,'paid');assert.equal(done?.payload.balance,0);
});
test('stock cannot go negative and quantity cannot be overwritten',async()=>{
 const p=await createRecord('products',{name:'Serum',sku:'S1',quantity:5,reorderLevel:2},actor);
 await assert.rejects(()=>runAction('products',p.id,'adjust_stock',{adjustment:-9,reason:'x'},actor),/negative/);
 await runAction('products',p.id,'adjust_stock',{adjustment:3,reason:'count'},actor);
 assert.equal((await getRecord('products',p.id,actor))?.payload.quantity,8);
 await assert.rejects(()=>updateRecord('products',p.id,{quantity:1},actor),/Adjust Stock/);
});
