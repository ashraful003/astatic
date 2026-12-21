import test from 'node:test';import assert from 'node:assert/strict';
import {applyChange,diffRecord,hashRec,canon,mergeActivity} from './merge';
import type {RecState} from '../db/tx';

const rec=(module:string,status:string,payload:any):RecState=>({module,branch:null,status,payload});
const both=(base:RecState,a:RecState,b:RecState,pick:'mine'|'theirs'='mine')=>applyChange(b,diffRecord('x',base,a)!,()=>pick);

test('sync: stock and money changed on two devices are added up, not overwritten',()=>{
 const p=both(rec('products','active',{name:'Serum',quantity:10}),rec('products','active',{name:'Serum',quantity:7}),rec('products','active',{name:'Serum',quantity:8}));
 assert.equal(p.next!.payload.quantity,5);assert.equal(p.clashes.length,0);
 const i=both(rec('invoices','finalized',{paid:0,total:100.1,balance:100.1}),rec('invoices','partially_paid',{paid:33.4,total:100.1,balance:66.7}),rec('invoices','partially_paid',{paid:33.3,total:100.1,balance:66.8}));
 assert.equal(i.next!.payload.paid,66.7);assert.equal(i.clashes.length,0);
});
test('sync: the same count on two devices is still two sales',()=>{
 const p=both(rec('products','active',{quantity:5}),rec('products','active',{quantity:1}),rec('products','active',{quantity:1}));assert.equal(p.next!.payload.quantity,-3);
 const l=(n:number)=>rec('purchaseorders','ordered',{lines:[{product:'x',quantity:10,received:n}]});
 assert.equal(both(l(0),l(4),l(4)).next!.payload.lines[0].received,8);
});
test('sync: different fields of one record are both kept',()=>{
 const r=both(rec('patients','active',{name:'A',phone:'1',email:'a'}),rec('patients','active',{name:'A',phone:'2',email:'a'}),rec('patients','active',{name:'A',phone:'1',email:'b'}));
 assert.deepEqual(r.next!.payload,{name:'A',phone:'2',email:'b'});assert.equal(r.clashes.length,0);
});
test('sync: the same field with two values keeps the later one and writes down the other',()=>{
 const base=rec('patients','active',{phone:'1'}),a=rec('patients','active',{phone:'2'}),b=rec('patients','active',{phone:'3'});
 const m=both(base,a,b,'mine'),t=both(base,a,b,'theirs');
 assert.equal(m.next!.payload.phone,'2');assert.equal(t.next!.payload.phone,'3');
 assert.deepEqual(m.clashes,[{field:'phone',base:'1',mine:'2',theirs:'3',kept:'mine'}]);
 assert.equal(both(base,a,a).clashes.length,0,'the same value on both sides is no conflict');
});
test('sync: lists keep what both sides added and what either removed',()=>{
 const r=both(rec('patients','active',{tags:['a','b']}),rec('patients','active',{tags:['b','c']}),rec('patients','active',{tags:['a','b','d']}));
 assert.deepEqual([...r.next!.payload.tags].sort(),['b','c','d']);
 const po=both(rec('purchaseorders','ordered',{lines:[{product:'x',quantity:10,received:0}]}),rec('purchaseorders','partially_received',{lines:[{product:'x',quantity:10,received:4}]}),rec('purchaseorders','partially_received',{lines:[{product:'x',quantity:10,received:3}]}));
 assert.equal(po.next!.payload.lines[0].received,7);assert.equal(po.clashes.length,0);
});
test('sync: history lines from both sides are kept once, newest first',()=>{
 const old={at:'2026-01-01',a:'old'},x={at:'2026-01-03',a:'x'},y={at:'2026-01-02',a:'y'};
 assert.deepEqual(mergeActivity([y,old],[x]),[x,y,old]);assert.deepEqual(mergeActivity([x,old],[x]),[x,old]);
 const d=diffRecord('i',rec('leads','new',{activity:[old]}),rec('leads','new',{activity:[x,old]})) as any;
 assert.deepEqual(d.act,[x]);assert.deepEqual(d.f,{},'only the new line travels');
});
test('sync: a fingerprint does not depend on the order of the keys',()=>{
 assert.equal(canon({b:1,a:{d:[1,{z:1,y:2}],c:undefined}}),canon({a:{d:[1,{y:2,z:1}]},b:1}));
 assert.equal(hashRec(rec('m','s',{a:1,b:2})),hashRec(rec('m','s',{b:2,a:1})));
 assert.equal(diffRecord('x',rec('m','s',{a:1}),rec('m','s',{a:1})),null);
});
test('sync: a status moved on two devices is a conflict only when they differ',()=>{
 const base=rec('appointments','confirmed',{status:'confirmed'});
 assert.equal(both(base,rec('appointments','completed',{status:'completed'}),rec('appointments','completed',{status:'completed'})).clashes.length,0);
 const r=both(base,rec('appointments','completed',{status:'completed'}),rec('appointments','cancelled',{status:'cancelled'}),'theirs');
 assert.equal(r.next!.status,'cancelled');assert.equal(r.next!.payload.status,'cancelled');assert.equal(r.clashes[0].field,'status');
});
