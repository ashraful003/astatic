import {test,beforeEach} from 'node:test';import assert from 'node:assert/strict';
import {resetMemory} from './record.service';
import {endOfDay} from './eod.service';
import {clinicToday} from './clock';
import {insertRow} from './store';
const actor={id:'test-user',role:'super_admin',branchId:null};
beforeEach(()=>resetMemory());
const day=(k:number)=>clinicToday(Date.now()+k*864e5);
const bill=(no:string,issueDate:string,lines:any[],o:any={},status='paid')=>{const subtotal=lines.reduce((s,l)=>s+l.amount,0);const total=subtotal-(o.discount||0)+(o.tax||0)-(o.creditNotes||[]).reduce((s:number,c:any)=>s+c.amount,0);const paid=o.paid??total;
 return insertRow('invoices',{invoiceNo:no,customer:'Shirin Sultana',issueDate,lines,discount:0,tax:0,...o,subtotal,total,paid,balance:total-paid},status,actor);};
const pay=(invoiceNo:string,amount:number,paidAt:string,method='cash',status='verified')=>insertRow('payments',{invoiceNo,amount,method,paidAt},status,actor);
const line=(itemType:string,description:string,amount:number,o:any={})=>({itemType,description,quantity:1,unitPrice:amount,amount,...o});
const get=async(date:string,branch='')=>{const r=await endOfDay(actor,date,branch);const v:Record<string,number>={};for(const s of r.sections)for(const l of s.lines)v[`${s.letter} ${l.label}`]=l.value;return {r,v,note:(k:string)=>r.sections.find(s=>s.letter===k)?.note||''};};

test('a day keeps its sales and debts when a refund, credit note or payment comes later',async()=>{
 await bill('I1',day(-2),[line('service','Facial',1000)],{paid:0,creditNotes:[{amount:1000,refund:true,at:`${day(-1)}T10:00`}]},'refunded');await pay('I1',1000,`${day(-2)}T11:00`);await pay('I1',-1000,`${day(-1)}T10:00`,'cash','refunded');
 await bill('I2',day(-2),[line('service','Peel',5000,{discount:500,unitPrice:5500})],{discount:200,tax:300,paid:2000,creditNotes:[{amount:600,at:`${day(-1)}T12:00`}]},'partially_paid');await pay('I2',2000,`${day(0)}T09:00`,'bkash');await pay('I2',999,`${day(-2)}T09:00`,'cash','voided');
 const a=await get(day(-2)),b=await get(day(-1)),c=await get(day(0));
 assert.equal(a.v['A Gross Sales'],6500);assert.equal(a.v['A Discounts'],-700);assert.equal(a.v['A Tax'],300);assert.equal(a.v['A Total Sales'],6100);assert.equal(a.r.summary.totalSales,6100);
 assert.equal(a.v['B Cash'],1000);assert.equal(a.v['D Account outstanding balance'],5100);
 assert.equal(b.v['A Total Sales'],0);assert.equal(b.v['B Refunds'],-1000);assert.equal(b.v['D Account redemptions'],600);assert.equal(b.v['D Account outstanding balance'],4500);
 assert.equal(c.v['B bKash'],2000);assert.equal(c.v['D Account collections'],2000);assert.equal(c.v['D Account outstanding balance'],2500);
});

test('every kind of item has its own line and gift cards and other methods are counted',async()=>{
 await bill('I1',day(0),[line('service','Facial',1000),line('product','Cream',200),line('membership','Gold',3000),line('giftcard','Spa Day Voucher',2500,{voucherValue:3000,validityMonths:6,fulfilled:true}),line('charge','Tip',100)]);await pay('I1',6000,`${day(0)}T10:00`,'cash');await pay('I1',800,`${day(0)}T10:05`,'cheque');
 const {v}=await get(day(0));
 assert.deepEqual([v['A Services'],v['A Products'],v['A Memberships'],v['A Gift cards'],v['A Other charges'],v['A Gross Sales']],[1000,200,3000,2500,100,6800]);
 assert.equal(v['B Cheque'],800);assert.equal(v['B Total Payments'],6800);assert.equal(v['C Gift Card Sales'],2500);assert.equal(v['C Gift Card outstanding balance'],3000);
});

test('sessions are worth what was paid for them, an undone one is taken off, and no price is guessed',async()=>{
 await insertRow('packages',{name:'Laser 4',sessions:4,price:8000},'published',actor);
 await bill('I1',day(-3),[line('package','Peel 6 (v2)',6000),line('service','Facial',4000)],{discount:1000,tax:1000});await pay('I1',10000,`${day(-3)}T10:00`);
 const peel=await insertRow('customerpackages',{customer:'Shirin Sultana',package:'Peel 6',purchased:6,redeemed:2,available:4,purchaseDate:day(-3),expiryDate:day(90),invoiceNo:'I1'},'active',actor);
 const laser=await insertRow('customerpackages',{customer:'Shirin Sultana',package:'Laser 4',purchased:4,redeemed:1,available:3,purchaseDate:day(-3),expiryDate:day(90),invoiceNo:'I1'},'active',actor);
 const move=(cp:any,entryType:string,sessions:number,d:number,reference='X')=>insertRow('packageledger',{customerPackage:cp.id,entryType,sessions,reference,entryDate:`${day(d)}T12:00`},'posted',actor);
 await move(peel,'purchase',6,-3);await move(peel,'redeem',-1,-1,'M1');await move(peel,'redeem',-1,0,'M2');await move(peel,'redeem',-1,0,'M3');await move(peel,'adjust',1,0,'UNDO:M3');await move(laser,'purchase',4,-3);await move(laser,'redeem',-1,0);
 const a=await get(day(-3)),b=await get(day(-1)),c=await get(day(0));
 // 6,000 less its part of the 1,000 discount is 5,400 for six sessions; with its part of the tax it is 6,000 of the bill's 10,000
 assert.equal(a.v['E Package collections'],6000);assert.equal(a.v['E Package outstanding balance'],5400);assert.equal(b.v['E Package outstanding balance'],4500);
 assert.equal(c.v['E Package redemptions'],900);assert.equal(c.v['E Package outstanding balance'],3600);
 assert.equal(c.v['E Used from packages with no price on the bill'],2000);assert.equal(c.v['E Left in packages with no price on the bill'],6000);
});

test('the drawer adds up: only cash of the day, and once when two registers are open',async()=>{
 await insertRow('cashsessions',{register:'Desk 1',openingFloat:500,cashIn:0,cashOut:100,expected:99999,openedAt:`${day(-1)}T09:00`},'open',actor);
 let v=(await get(day(-1))).v;assert.equal(v['F Expected in drawer'],400);
 await pay('',1000,`${day(-1)}T10:00`);await pay('',-200,`${day(-1)}T11:00`,'cash','refunded');await pay('',7000,`${day(0)}T10:00`);
 v=(await get(day(-1))).v;assert.equal(v['F Cash payments less cash refunds'],800);assert.equal(v['F Expected in drawer'],1200);assert.equal(v['F Not counted yet'],1);
 await insertRow('cashsessions',{register:'Desk 2',openingFloat:300,cashIn:0,cashOut:0,expected:1100,counted:1100,openedAt:`${day(-1)}T09:30`,closedAt:`${day(-1)}T20:00`},'closed',actor);
 v=(await get(day(-1))).v;assert.equal(v['F Expected in drawer'],1500);
 const t=await get(day(0));assert.match(t.note('F'),/Desk 1/);
});

test('the locations together make the total, whichever way the branch is saved',async()=>{
 const main=await insertRow('branches',{name:'Main'},'active',actor);await insertRow('branches',{name:'Uttara'},'active',actor);const at={...actor,branchId:main.id};
 await insertRow('invoices',{invoiceNo:'I1',issueDate:day(0),branch:'',lines:[line('service','Facial',1000)],subtotal:1000,total:1000,paid:0,balance:1000},'finalized',at);
 await insertRow('invoices',{invoiceNo:'I2',issueDate:day(0),branch:'Uttara',lines:[line('service','Facial',400)],subtotal:400,total:400,paid:400,balance:0},'paid',at);await pay('I2',400,`${day(0)}T10:00`);
 const all=(await get(day(0))).v,m=(await get(day(0),'Main')).v,u=(await get(day(0),'Uttara')).v;
 for(const k of ['A Total Sales','B Total Payments','D Account outstanding balance'])assert.equal(m[k]+u[k],all[k],k);
 assert.equal(m['A Total Sales'],1000);assert.equal(u['B Total Payments'],400);
});
