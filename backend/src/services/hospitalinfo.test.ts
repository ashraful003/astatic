// Settings → Organization Setup: the hospital's details and its locations are added and changed by an admin only
// (super_admin, clinic_admin), whatever a role's or a person's permissions say; everyone else only looks
import {test,beforeEach} from 'node:test';import assert from 'node:assert/strict';
import {resetMemory,insertRow,Actor} from './store';
import {can,permissionsFor,clearPermissionCache,clearOverrideCache,hospitalAdmin,permCtx,ACTIONS} from './permissions';
import {createRecord,updateRecord} from './record.service';
import {saveOrg,getOrg} from './orgsettings';
const as=(role:string):Actor=>({id:`${role}-1`,role,branchId:null,name:`Test ${role}`});
const admin=as('clinic_admin');const boss=as('super_admin');const manager=as('branch_manager');
const OTHERS=['branch_manager','marketing_manager','marketing_executive','receptionist','call_center_agent','doctor','nurse','therapist','accountant','inventory_manager','management_viewer'];
const WRITES=['create','edit','archive','approve','manage'];
beforeEach(()=>{resetMemory();clearPermissionCache();clearOverrideCache();});
const denied=async(p:Promise<any>)=>{await assert.rejects(p,(e:any)=>e.status===403&&/Only an admin/.test(e.message));};

test('only an admin adds, changes or switches off a hospital location; the rest may only look',async()=>{
 for(const a of ['view','create','edit'])assert.equal(await can('clinic_admin','branches',a),true,`clinic_admin ${a}`);
 for(const a of ACTIONS)assert.equal(await can('super_admin','branches',a),true,`super_admin ${a}`);
 for(const r of OTHERS)for(const a of WRITES)assert.equal(await can(r,'branches',a),false,`${r} ${a}`);
 // a branch manager and a viewer still look at the locations, and the screens are told the same
 for(const r of ['branch_manager','management_viewer'])assert.equal(await can(r,'branches','view'),true,r);
 assert.deepEqual((await permissionsFor('branch_manager')).branches,['view']);
 assert.ok((await permissionsFor('clinic_admin')).branches.includes('edit'));
 // the rest of Organization & settings is as it was for a branch manager (custom fields, loyalty, integrations, fields)
 for(const res of ['settings','integrations','dropdownoptions'])assert.equal(await can('branch_manager',res,'edit'),true,res);
 assert.equal(hospitalAdmin('clinic_admin'),true);assert.equal(hospitalAdmin('super_admin'),true);for(const r of OTHERS)assert.equal(hospitalAdmin(r),false,r);
});

test('a role or person given every Organization permission still cannot change the hospital locations',async()=>{
 const all=Object.fromEntries(['organization'].map(k=>[k,[...ACTIONS]]));
 await insertRow('roles',{roleKey:'receptionist',label:'Receptionist',permissions:all},'active',admin);
 await insertRow('userpermissions',{userId:'acc-1',areas:all},'active',admin);clearPermissionCache();clearOverrideCache();
 assert.equal(await can('receptionist','branches','view'),true);
 for(const a of WRITES)assert.equal(await can('receptionist','branches',a),false,a);
 assert.deepEqual((await permissionsFor('receptionist')).branches,['view','export','print']);
 // one accountant given every Organization permission on the Team page
 await permCtx.run({userId:'acc-1'},async()=>{assert.equal(await can('accountant','branches','view'),true);for(const a of WRITES)assert.equal(await can('accountant','branches',a),false,a);});
 assert.deepEqual((await permissionsFor('accountant','acc-1')).branches,['view','export','print']);
});

test('the hospital details in settings are an admin’s to add or change; other settings are as before',async()=>{
 const name=await insertRow('settings',{key:'org_name',value:'Revere Clinic',group:'organization'},'active',admin);
 const quiet=await insertRow('settings',{key:'quiet_hours',value:'22:00-08:00',group:'notifications'},'active',admin);
 // a branch manager: no new hospital detail, no change to one, and no turning another setting into one
 await denied(createRecord('settings',{key:'org_phone',value:'+8801700000000',group:'organization'},manager));
 await denied(updateRecord('settings',name.id,{value:'Not Revere'},manager));
 await denied(updateRecord('settings',quiet.id,{key:'org_name',value:'Not Revere'},manager));
 await denied(createRecord('settings',{key:'bank_account_no',value:'123',group:'bank'},as('receptionist')));
 assert.equal((await getOrg()).org_name,'Revere Clinic');
 // other settings stay open to whoever could change them before
 const r=await updateRecord('settings',quiet.id,{value:'23:00-07:00'},manager);assert.equal(r?.payload.value,'23:00-07:00');
 // an admin changes the details, from the generic list or from Organization Setup
 assert.equal((await updateRecord('settings',name.id,{value:'Revere Hospital'},admin))?.payload.value,'Revere Hospital');
 const out=await saveOrg({org_phone:'+8801711111111',org_address:'Banani, Dhaka'},boss);
 assert.deepEqual(out.changed.sort(),['org_address','org_phone']);assert.equal((await getOrg()).org_phone,'+8801711111111');
});

test('an admin adds a location and changes it',async()=>{
 const loc=await createRecord('branches',{name:'Revere Banani Branch',code:'REV-BAN',phone:'01711000000',openingHours:'Sat–Thu 10:00–20:00'},admin);
 assert.equal(loc.status,'active');assert.equal(loc.payload.phone,'+8801711000000');
 const next=await updateRecord('branches',loc.id,{address:'Road 11, Banani',manager:'Test branch_manager'},admin);
 assert.equal(next?.payload.address,'Road 11, Banani');
 await assert.rejects(createRecord('branches',{name:'Second',code:'rev-ban'},admin),(e:any)=>e.status===409);
});
