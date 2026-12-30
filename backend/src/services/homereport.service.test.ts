import {test,beforeEach} from 'node:test';import assert from 'node:assert/strict';
import {resetMemory} from './record.service';
import {homeReport,spanOf,before} from './homereport.service';
import {endOfDay} from './eod.service';
import {clinicToday} from './clock';
import {insertRow} from './store';
const actor={id:'test-user',role:'super_admin',branchId:null};
beforeEach(()=>resetMemory());
const day=(k:number)=>clinicToday(Date.now()+k*864e5);

test('weeks run Saturday to Friday, months and years are whole, and the period before matches the days counted',()=>{
 assert.deepEqual(spanOf('week','2026-12-23'),{from:'2026-12-19',to:'2026-12-25'});
 assert.deepEqual(spanOf('week','2026-12-19'),{from:'2026-12-19',to:'2026-12-25'});
 assert.deepEqual(spanOf('week','2026-12-18'),{from:'2026-12-12',to:'2026-12-18'});
 assert.deepEqual(spanOf('week','2027-01-01'),{from:'2026-12-26',to:'2027-01-01'});
 assert.deepEqual(spanOf('month','2028-02-10'),{from:'2028-02-01',to:'2028-02-29'});
 assert.deepEqual(spanOf('year','2026-07-04'),{from:'2026-01-01',to:'2026-12-31'});
 assert.deepEqual(before('week','2026-12-19','2026-12-23'),{from:'2026-12-12',to:'2026-12-18',upTo:'2026-12-16'});
 assert.deepEqual(before('month','2026-03-01','2026-03-31'),{from:'2026-02-01',to:'2026-02-28',upTo:'2026-02-28'});
 assert.deepEqual(before('month','2026-11-01','2026-11-30'),{from:'2026-10-01',to:'2026-10-31',upTo:'2026-10-31'});
 assert.deepEqual(before('month','2026-11-01','2026-11-20'),{from:'2026-10-01',to:'2026-10-31',upTo:'2026-10-20'});
 assert.deepEqual(before('year','2025-01-01','2025-12-31'),{from:'2024-01-01',to:'2024-12-31',upTo:'2024-12-31'});
 assert.deepEqual(before('month','2027-01-01','2027-01-15'),{from:'2026-12-01',to:'2026-12-31',upTo:'2026-12-15'});
 assert.deepEqual(before('year','2028-01-01','2028-02-29'),{from:'2027-01-01',to:'2027-12-31',upTo:'2027-02-28'});
});

test('a period is the sum of its days on the End of Day report, and the chart adds up to the figures',async()=>{
 const bill=(no:string,d:number,amount:number,o:any={},status='paid')=>insertRow('invoices',{invoiceNo:no,customer:'Shirin Sultana',issueDate:day(d),lines:[{itemType:'service',description:o.service||'Facial',quantity:1,amount}],subtotal:amount,discount:o.discount||0,tax:o.tax||0,total:amount-(o.discount||0)+(o.tax||0)-(o.credit||0),creditNotes:o.credit?[{amount:o.credit,refund:true,at:`${day(0)}T10:00`}]:[],paid:0,balance:0},status,actor);
 const pay=(no:string,d:number,amount:number,status='verified')=>insertRow('payments',{invoiceNo:no,amount,method:'cash',paidAt:`${day(d)}T11:00`},status,actor);
 await bill('I1',-1,1000,{discount:100,tax:50,credit:400});await pay('I1',-1,950);await pay('I1',0,-400,'refunded');
 await bill('I2',0,3000,{service:'Peel'});await pay('I2',0,2000);await pay('I2',0,500,'pending');await bill('I3',0,999,{},'draft');
 await insertRow('patients',{name:'New one'},'active',actor);await insertRow('patients',{name:'Merged one'},'merged',actor);
 for(const [s,d] of [['completed',0],['follow_up',0],['no_show',0],['cancelled',0],['confirmed',1]] as [string,number][])await insertRow('appointments',{customer:'Shirin Sultana',service:'Facial',dateTime:`${day(d)}T10:00`},s,actor);
 await insertRow('packageledger',{customerPackage:'P',entryType:'redeem',sessions:-1,reference:'M1',entryDate:`${day(0)}T12:00`},'posted',actor);
 await insertRow('packageledger',{customerPackage:'P',entryType:'redeem',sessions:-1,reference:'M2',entryDate:`${day(0)}T12:05`},'posted',actor);
 await insertRow('packageledger',{customerPackage:'P',entryType:'adjust',sessions:1,reference:'UNDO:M2',entryDate:`${day(0)}T12:10`},'posted',actor);
 for(const p of ['week','month','year']){const r=await homeReport(actor,p);
  let sales=0,taken=0;for(let d=r.from;d<=r.upTo;d=new Date(Date.parse(d+'T00:00:00Z')+864e5).toISOString().slice(0,10)){const e=await endOfDay(actor,d);const v:Record<string,number>={};for(const s of e.sections)for(const l of s.lines)v[`${s.letter} ${l.label}`]=l.value;sales+=v['A Total Sales'];taken+=v['B Total Payments'];}
  assert.equal(r.figures.sales,Math.round(sales*100)/100,p);assert.equal(r.figures.payments,Math.round(taken*100)/100,p);
  for(const k of ['sales','payments','newClients','visits','noShows','sessions'] as const)assert.equal(Math.round(r.series.reduce((s:number,x:any)=>s+(x[k]||0),0)*100)/100,r.figures[k],`${p} ${k}`);}
 const r=await homeReport(actor,'month');
 assert.equal(r.figures.sales,3950);assert.equal(r.figures.payments,2550);assert.equal(r.figures.refunds,400);assert.equal(r.figures.invoices,2);
 assert.equal(r.figures.newClients,1);assert.equal(r.figures.visits,2);assert.equal(r.figures.noShows,1);assert.equal(r.figures.completion,50);assert.equal(r.figures.sessions,1);
 assert.equal(r.top.rows[0].name,'Peel');assert.equal(r.top.rows[0].amount,3000);
 await assert.rejects(()=>homeReport(actor,'week',day(14)),/earlier one/);
});

test('a role without money sees no money, and its top list is by visits',async()=>{
 await insertRow('appointments',{customer:'Shirin Sultana',service:'Facial',doctor:'Test',dateTime:`${day(0)}T10:00`},'completed',actor);
 const r=await homeReport({...actor,role:'doctor',name:'Test'} as any,'week');
 assert.equal(r.figures.sales,null);assert.equal(r.figures.payments,null);assert.equal(r.can.money,false);assert.equal(r.top.by,'visits');
});
