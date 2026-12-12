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
 assert.equal(await deleteRecord('leads',a.id,actor),true);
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
 await assert.rejects(()=>runAction('leads',l.id,'convert',{},actor),/only after an invoice is paid/);
 await createRecord('payments',{customer:'Lead',amount:1000,method:'cash'},actor);
 const c=await runAction('leads',l.id,'convert',{},actor);assert.equal(c.record?.status,'converted');
 assert.equal((await listRecords('customers',actor)).pagination.total,1);
 await assert.rejects(()=>runAction('leads',l.id,'mark_lost',{lostReason:'Price'},actor),/not available/);
});
test('appointment conflicts are blocked and status workflow is enforced',async()=>{
 await createRecord('services',{name:'Facial',price:3000,duration:60},actor);await createRecord('staff',{name:'Dr X',role:'doctor'},actor);
 const a=await createRecord('appointments',{customer:'A',age:30,phone:'01711000005',service:'Facial',doctor:'Dr X',dateTime:'2030-12-01T10:00',duration:60},actor);
 await assert.rejects(()=>createRecord('appointments',{customer:'B',age:30,phone:'01711000006',service:'Facial',doctor:'Dr X',dateTime:'2030-12-01T10:30',duration:30},actor),/already has an appointment/);
 await assert.rejects(()=>createRecord('appointments',{customer:'A',age:30,phone:'01711000005',service:'Facial',doctor:'Dr X',dateTime:'2030-12-01T10:30',duration:30},actor),/already has an appointment|cannot be in two places/);
 await assert.rejects(()=>createRecord('appointments',{customer:'C',age:30,phone:'01711000007',service:'Nope',doctor:'Dr X',dateTime:'2030-12-01T15:00'},actor),/not in the service list/);
 await assert.rejects(()=>createRecord('appointments',{customer:'C',age:30,phone:'01711000007',service:'Facial',doctor:'Dr X',dateTime:'2020-01-01T11:00'},actor),/already passed/);
 await assert.rejects(()=>createRecord('appointments',{customer:'C',age:30,phone:'01711000007',service:'Facial',doctor:'Dr X',dateTime:'2030-12-01T03:00'},actor),/outside/);
 await assert.rejects(()=>runAction('appointments',a.id,'complete',{},actor),/not available/);
 await runAction('appointments',a.id,'confirm',{},actor);await runAction('appointments',a.id,'check_in',{},actor);
 const s=await runAction('appointments',a.id,'start_consultation',{},actor);assert.equal(s.created.length,1);
});
test('everyone who books an appointment is on the client list, once',async()=>{
 await createRecord('services',{name:'Facial',price:3000,duration:60},actor);await createRecord('staff',{name:'Dr X',role:'doctor'},actor);
 const book=(customer:string,dateTime:string,extra:Record<string,any>={})=>createRecord('appointments',{customer,age:30,service:'Facial',doctor:'Dr X',dateTime,duration:30,...extra},actor);
 const clients=async(name:string)=>(await listRecords('patients',actor,name,'',1,50)).data.filter(r=>r.payload.name===name);
 // a new person is registered as a client
 const a=await book('Nila Roy','2030-12-02T10:00',{phone:'01711000101'});
 assert.equal((await clients('Nila Roy')).length,1);assert.equal(a.payload.patientId,(await clients('Nila Roy'))[0].payload.patientCode);
 // the same name and phone is the same client, not a second one
 const b=await book('Nila Roy','2030-12-03T10:00',{phone:'01711000101'});
 assert.equal((await clients('Nila Roy')).length,1);assert.equal(b.payload.patientId,a.payload.patientId);
 // a client set inactive is active again after a new booking
 const nila=(await clients('Nila Roy'))[0];await updateRecord('patients',nila.id,{status:'inactive'},actor);
 await book('Nila Roy','2030-12-04T10:00',{phone:'01711000101'});
 assert.equal((await getRecord('patients',nila.id,actor))?.status,'active');
 // a booking whose Patient ID names nobody is linked to its client when it is next saved
 const c=await book('Omar Faruk','2030-12-05T10:00',{phone:'01711000102'});
 const omar=(await clients('Omar Faruk'))[0];await deleteRecord('patients',omar.id,actor);
 const c2=await updateRecord('appointments',c.id,{notes:'Bring the old report'},actor);
 const now=await clients('Omar Faruk');assert.equal(now.filter(r=>r.status!=='archived').length,1);assert.equal(c2?.payload.patientId,now.find(r=>r.status!=='archived')!.payload.patientCode);
 // an older booking with an out-of-date phone is linked to the one client with its name, not registered twice
 const old=await book('Nila Roy','2030-12-06T10:00',{phone:'01711000101'});
 const {insertRow}=await import('./store');
 const stale=await insertRow('appointments',{...old.payload,patientId:'Patient ID 99',phone:'01711000999',dateTime:'2030-12-07T10:00'},'scheduled',actor);
 const s2=await updateRecord('appointments',stale.id,{notes:'Moved from the old diary'},actor);
 assert.equal((await clients('Nila Roy')).length,1);assert.equal(s2?.payload.patientId,a.payload.patientId);
 // a confirmed online booking puts its client on the list too
 const ob=await createRecord('onlinebookings',{name:'Rima Sen',phone:'01711000103',email:'rima@example.com',service:'Facial',doctor:'Dr X',preferredDate:'2030-12-08',preferredTime:'10:00'},actor);
 assert.equal((await clients('Rima Sen')).length,0);
 const conf=await runAction('onlinebookings',ob.id,'confirm',{},actor);
 assert.equal(conf.record?.status,'confirmed');assert.equal((await clients('Rima Sen')).length,1);
});
test('invoice lifecycle: finalize locks, overpayment blocked, partial then full payment',async()=>{
 const inv=await createRecord('invoices',{customer:'Pay Customer'},actor);assert.equal(inv.status,'draft');
 await runAction('invoices',inv.id,'add_item',{description:'Facial',itemType:'service',quantity:2,unitPrice:5000},actor);
 await runAction('invoices',inv.id,'finalize',{},actor);
 await assert.rejects(()=>updateRecord('invoices',inv.id,{customer:'Hacker'},actor),/locked/);
 await assert.rejects(()=>runAction('invoices',inv.id,'collect_payment',{amount:99999,method:'cash'},actor),/exceeds invoice balance/);
 await runAction('invoices',inv.id,'collect_payment',{amount:4000,method:'cash'},actor);
 assert.equal((await getRecord('invoices',inv.id,actor))?.status,'partially_paid');
 await assert.rejects(()=>runAction('invoices',inv.id,'collect_payment',{amount:6000,method:'bkash'},actor),/transaction ID/);
 await runAction('invoices',inv.id,'collect_payment',{amount:6000,method:'bkash',reference:'TX-1'},actor);
 const done=await getRecord('invoices',inv.id,actor);assert.equal(done?.status,'paid');assert.equal(done?.payload.balance,0);
});
test('stock cannot go negative and quantity cannot be overwritten',async()=>{
 const p=await createRecord('products',{name:'Serum',sku:'S1',quantity:5,reorderLevel:2},actor);
 await assert.rejects(()=>runAction('products',p.id,'adjust_stock',{adjustment:-9,reason:'x'},actor),/negative/);
 await runAction('products',p.id,'adjust_stock',{adjustment:3,reason:'count'},actor);
 assert.equal((await getRecord('products',p.id,actor))?.payload.quantity,8);
 await assert.rejects(()=>updateRecord('products',p.id,{quantity:1},actor),/Adjust Stock/);
});

test('selling a product takes it out of stock, refunds do not reopen the balance, bad money input is rejected',async()=>{
 const p=await createRecord('products',{name:'Cream Q',sku:'CQ1',quantity:4,reorderLevel:1,sellingPrice:1000},actor);
 await runAction('products',p.id,'stock_in',{quantity:6,batchNo:'B1',expiryDate:'2031-01-01'},actor);
 await assert.rejects(()=>runAction('products',p.id,'stock_in',{quantity:1,batchNo:'B0',expiryDate:'2020-01-01'},actor),/already passed/);
 const inv=await createRecord('invoices',{customer:'Buyer Q'},actor);
 await runAction('invoices',inv.id,'add_item',{description:'Cream Q',itemType:'product',quantity:3},actor);
 await runAction('invoices',inv.id,'finalize',{},actor);
 assert.equal((await getRecord('products',p.id,actor))?.payload.quantity,7);
 const big=await createRecord('invoices',{customer:'Buyer Z'},actor);await runAction('invoices',big.id,'add_item',{description:'Cream Q',itemType:'product',quantity:50},actor);
 await assert.rejects(()=>runAction('invoices',big.id,'finalize',{},actor),/Not enough stock/);
 await runAction('invoices',inv.id,'collect_payment',{amount:3000,method:'cash'},actor);
 const r=await runAction('invoices',inv.id,'request_refund',{amount:500,reason:'unhappy'},actor);const rf=r.created[0];
 await runAction('refunds',rf.id,'approve',{},actor);await runAction('refunds',rf.id,'process',{},actor);
 const after=await getRecord('invoices',inv.id,actor);assert.equal(after?.status,'paid');assert.equal(after?.payload.balance,0);assert.equal(after?.payload.paid,2500);
 await assert.rejects(()=>createRecord('expenses',{title:'Bad',date:'2026-01-01',amount:-5},actor),/negative/);
});
test('correcting a patient name, phone or email updates the linked customer, but never a value set on purpose',async()=>{
 const pt=await createRecord('patients',{name:'Old Name',phone:'01711000099',email:'old@example.com'},actor);
 const cid=pt.payload.customerId;assert.ok(cid,'a linked customer is created');
 const cust=await getRecord('customers',cid,actor);
 await updateRecord('customers',cid,{...cust!.payload,email:'chosen@example.com'},actor);
 await updateRecord('patients',pt.id,{...pt.payload,name:'New Name',phone:'01711000098',email:'new@example.com'},actor);
 const after=await getRecord('customers',cid,actor);
 assert.equal(after?.payload.name,'New Name');assert.equal(String(after?.payload.phone).slice(-11),'01711000098');
 assert.equal(after?.payload.email,'chosen@example.com');
});
test('a doctor writes, changes and signs only their own notes; a colleague on the same patient may still read them',async()=>{
 await createRecord('staff',{name:'Dr. A',role:'doctor'},actor);await createRecord('staff',{name:'Dr. B',role:'doctor'},actor);
 const drA={id:'dr-a-test',role:'doctor',branchId:null,name:'Dr. A'},drB={id:'dr-b-test',role:'doctor',branchId:null,name:'Dr. B'};
 await createRecord('patients',{name:'Shared Patient',phone:'01711000077',assignedDoctor:'Dr. B'},actor);
 // naming a colleague as the doctor does not file the note under their name
 const enc=await createRecord('encounters',{patient:'Shared Patient',doctor:'Dr. B',symptoms:'itch',diagnosis:'eczema'},drA);
 assert.equal(enc.payload.doctor,'Dr. A');
 assert.ok(await getRecord('encounters',enc.id,drB),'the colleague can read it');
 await assert.rejects(()=>updateRecord('encounters',enc.id,{notes:'changed'},drB),/written by Dr\. A/);
 await assert.rejects(()=>runAction('encounters',enc.id,'finalize',{},drB),/written by Dr\. A/);
 await assert.rejects(()=>runAction('encounters',enc.id,'add_prescription',{medicine:'Cetirizine'},drB),/written by Dr\. A/);
 await updateRecord('encounters',enc.id,{notes:'checked'},drA);
 assert.equal((await runAction('encounters',enc.id,'finalize',{},drA)).record?.status,'finalized');
});
test('records saved in the same second list the last numbered first',async()=>{
 const {insertRow}=await import('./store');
 // created_at keeps whole seconds: three orders saved in one second, stored out of number order
 const made=[];for(const n of ['PO-00003','PO-00001','PO-00002'])made.push(await insertRow('purchaseorders',{poNumber:n,supplier:'Aesthetic Supplies Ltd'},'draft',actor));
 for(const r of made)r.created_at='2026-12-12T10:45:24.000Z';
 const order=async(dir:string)=>(await listRecords('purchaseorders',actor,'','',1,10,'created_at',dir)).data.map(r=>r.payload.poNumber);
 assert.deepEqual(await order('DESC'),['PO-00003','PO-00002','PO-00001']);
 assert.deepEqual(await order('ASC'),['PO-00001','PO-00002','PO-00003']);
});
test('the signed-in user can own a lead, so it shows in their My leads',async()=>{
 const {leadsMeta}=await import('./analytics.service');
 const me={...actor,name:'Revere System Admin'};
 // the owner list offers the signed-in user
 assert.ok((await leadsMeta(me)).owners.includes('Revere System Admin'));
 // added with themself as owner: theirs, assigned, and no "new lead" notice to themself
 const a=await createRecord('leads',{name:'Mine From Form',phone:'01711000001',owner:'revere system admin'},me);
 assert.equal(a.payload.owner,'Revere System Admin');assert.equal(a.status,'assigned');
 assert.equal(a.payload.assignmentHistory.at(-1).how,'self');
 const notes=(await listRecords('notifications',me)).data;
 assert.equal(notes.filter(n=>n.payload.recipient==='Revere System Admin').length,0);
 // and it is not reported as an unassigned lead
 assert.equal(notes.filter(n=>/Unassigned lead/.test(n.payload.title)).length,0);
 // taken with Assign
 const b=await createRecord('leads',{name:'Taken Later',phone:'01711000002'},me);
 const r=await runAction('leads',b.id,'assign',{owner:'Revere System Admin'},me);
 assert.equal(r.record?.payload.owner,'Revere System Admin');assert.match(String(r.message),/yours now/);
 // anyone else still has to be an active call-center agent
 await assert.rejects(()=>createRecord('leads',{name:'Someone Else',phone:'01711000003',owner:'Dr. Tareq Hasan'},me),/call-center agent or to yourself/);
 await assert.rejects(()=>runAction('leads',b.id,'assign',{owner:'Dr. Tareq Hasan'},me),/call-center agent or to yourself/);
});
