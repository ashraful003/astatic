// Calendar → appointment: doctors, admins and staff set Waiting, Arrived, In Theatre, Complete, No Show and Running Late,
// back as well as forward; each step's own work runs once
import {test,beforeEach} from 'node:test';import assert from 'node:assert/strict';
import {resetMemory,listRecords,getRecord} from './record.service';
import {runAction} from './action.service';
import {insertRow,Actor} from './store';
import {clearPermissionCache} from './permissions';
const admin:Actor={id:'admin-1',role:'clinic_admin',branchId:null,name:'Admin One'};
const as=(role:string,name=role):Actor=>({id:'u-'+role,role,branchId:null,name});
beforeEach(()=>{resetMemory();clearPermissionCache();});
const book=(at='2026-12-23T10:00',status='pending')=>insertRow('appointments',{customer:'Shirin Sultana',patient:'Shirin Sultana',service:'Facial',doctor:'Dr. Test',dateTime:at,duration:30},status,admin);
const set=(id:string,status:string,who:Actor)=>runAction('appointments',id,'set_status',{status},who);
const statusOf=async(id:string)=>(await getRecord('appointments',id,admin))!.status;

test('staff jump to any step and back again; the EMR note and the follow-up task are made once',async()=>{
 const ap=await book();
 await set(ap.id,'in_progress',as('nurse'));assert.equal(await statusOf(ap.id),'in_progress');
 assert.equal((await listRecords('encounters',admin)).data.length,1,'an EMR note opens');
 await set(ap.id,'completed',as('receptionist'));assert.equal(await statusOf(ap.id),'completed');
 const tasks=async()=>(await listRecords('tasks',admin)).data.filter((t:any)=>/Post-treatment follow-up/.test(t.payload.title)).length;
 assert.equal(await tasks(),1);
 await set(ap.id,'checked_in',as('therapist'));const r=(await getRecord('appointments',ap.id,admin))!;assert.equal(r.status,'checked_in');assert.ok(r.payload.checkedInAt);
 const first=r.payload.checkedInAt;
 await set(ap.id,'in_progress',as('call_center_agent'));assert.equal((await listRecords('encounters',admin)).data.length,1,'no second EMR note');
 await set(ap.id,'checked_in',as('branch_manager'));assert.equal((await getRecord('appointments',ap.id,admin))!.payload.checkedInAt,first,'the first arrival time is kept');
 await set(ap.id,'completed',as('doctor','Dr. Test'));assert.equal(await tasks(),1,'no second follow-up task');
 await set(ap.id,'confirmed',admin);assert.equal(await statusOf(ap.id),'confirmed');
 await assert.rejects(()=>set(ap.id,'confirmed',admin),(e:any)=>e?.status===409);
 await set(ap.id,'no_show',as('receptionist'));assert.equal(await statusOf(ap.id),'no_show');
 await set(ap.id,'checked_in',as('receptionist'));assert.equal(await statusOf(ap.id),'checked_in','a no-show set by mistake is put right');
 const log=(await getRecord('appointments',ap.id,admin))!.payload.activity.map((a:any)=>a.note).join(' | ');assert.match(log,/No Show → Arrived/);
});

test('a new booking pressed Waiting is confirmed; a cancelled one stays put; a missed slot taken by someone else is not double-booked',async()=>{
 const ap=await book();await set(ap.id,'confirmed',as('doctor','Dr. Test'));assert.equal(await statusOf(ap.id),'confirmed');
 const c=await book('2026-12-23T12:00','cancelled');await assert.rejects(()=>set(c.id,'checked_in',admin),(e:any)=>e?.status===409);
 const miss=await book('2026-12-23T15:00','no_show');await insertRow('appointments',{customer:'Lamia Chowdhury',service:'Facial',doctor:'Dr. Test',dateTime:'2026-12-23T15:00',duration:30},'confirmed',admin);
 await assert.rejects(()=>set(miss.id,'checked_in',admin),(e:any)=>e?.status===409);
});

test('who may: doctors, admins and staff; not marketing, accounts or view-only roles',async()=>{
 const ap=await book();
 for(const role of ['marketing_manager','management_viewer','accountant','inventory_manager'])
  await assert.rejects(()=>set(ap.id,'checked_in',as(role)),(e:any)=>e?.status===403,role);
 await runAction('appointments',ap.id,'running_late',{late:true},as('nurse'));assert.equal((await getRecord('appointments',ap.id,admin))!.payload.runningLate,true);
 await runAction('appointments',ap.id,'running_late',{late:false},as('call_center_agent'));assert.equal((await getRecord('appointments',ap.id,admin))!.payload.runningLate,false);
 await assert.rejects(()=>runAction('appointments',ap.id,'running_late',{late:true},as('marketing_manager')),(e:any)=>e?.status===403);
 await set(ap.id,'checked_in',{id:'sa',role:'super_admin',branchId:null,name:'Owner'});assert.equal(await statusOf(ap.id),'checked_in');
});
