import {Actor,loadAll} from './store';
import {AsyncLocalStorage} from 'async_hooks';
// who is making the current request, so a person's own permission overrides apply on top of their role
export const permCtx=new AsyncLocalStorage<{userId:string}>();
export const ACTIONS=['view','create','edit','archive','approve','export','print','manage'] as const;
export const AREAS:{key:string;label:string;resources:string[]}[]=[
 {key:'organization',label:'Organization & settings',resources:['branches','integrations','settings','jobs','backups','dropdownoptions','datasets']},
 {key:'campaigns',label:'Marketing & campaigns',resources:['campaigns','channels','giftcards','loyaltyevents','promotions','referrals','captureforms','ads','referralprograms']},
 {key:'crm',label:'Leads & CRM',resources:['leads','calllogs','tasks','customers','segments','tags','feedback','activityboards']},
 {key:'communication',label:'Communication',resources:['conversations','templates','bulkmessages','suppression','automations','automationruns','deliverylog']},
 {key:'social',label:'Social media integration',resources:['socialaccounts','webhookevents','integrationlogs']},
 {key:'appointments',label:'Appointments',resources:['appointments','schedules']},
 {key:'patients',label:'Patients',resources:['patients','patientfiles','consents','reportvisits','cases','letters','videoconsults','onlinebookings']},
 {key:'emr',label:'Clinical / EMR',resources:['encounters','treatmentplans','prescriptions','treatmentsessions','labs','vaccines','carereferrals','scribenotes']},
 {key:'people',label:'Doctors & staff',resources:['staff','attendance','commissionsheets']},
 {key:'catalog',label:'Services & packages',resources:['services','servicecategories','pricehistory','packages','customerpackages','packageledger','memberships','membershipplans']},
 {key:'inventory',label:'Inventory & pharmacy',resources:['products','reorderrequests','batches','stockmovements','transfers','suppliers','purchaseorders','goodsreceipts','recipes','productionruns']},
 {key:'finance',label:'Billing (invoices & payments)',resources:['invoices','payments','quotes','claims']},
 {key:'accounts',label:'Accounts (refunds, expenses, cash)',resources:['refunds','expenses','expensecategories','cashsessions','reconciliations']},
 {key:'notifications',label:'Notifications',resources:['notifications']},
 {key:'admin',label:'Users & roles',resources:['users','roles']}
];
export const areaOf=(resource:string)=>AREAS.find(a=>a.resources.includes(resource))?.key||'organization';
const ALL=[...ACTIONS] as string[];const RW=['view','create','edit','export','print'];const V=['view'];const VX=['view','export','print'];
type M=Record<string,string[]>;
const base=(o:M):M=>o;
const adminBase:M={social:ALL,organization:['view','create','edit'],campaigns:ALL,crm:ALL,communication:ALL,appointments:ALL,patients:ALL,emr:['view','print'],people:ALL,catalog:ALL,inventory:ALL,finance:ALL,accounts:ALL,notifications:ALL,admin:['view','create','edit','manage']};
export const DEFAULT_MATRIX:Record<string,M>={
 super_admin:Object.fromEntries(AREAS.map(a=>[a.key,ALL])),
 clinic_admin:adminBase,
 branch_manager:{...adminBase,admin:V},
 marketing_manager:base({social:['view','create','edit','export'],campaigns:ALL,crm:[...RW,'archive'],communication:ALL,appointments:V,catalog:V,notifications:['view','edit'],people:V}),
 marketing_executive:base({social:V,campaigns:V,crm:['view','create','edit'],communication:['view','create','edit'],notifications:V}),
 receptionist:base({social:V,crm:['view','create','edit'],communication:['view','create'],appointments:[...RW,'archive'],patients:['view','create','edit','print'],catalog:V,finance:['view','create','edit','approve','print'],people:V,notifications:['view','edit']}),
 call_center_agent:base({crm:['view','create','edit'],communication:['view','create'],appointments:['view','create'],catalog:V,notifications:['view','edit']}),
 doctor:base({appointments:['view','create','edit'],patients:['view','edit','print'],emr:['view','create','edit','approve','print'],catalog:V,people:V,notifications:['view','edit']}),
 // a nurse works from the calendar and sees a client's consent forms, images and packages only (grants below), never the
 // client record itself, the EMR or the money
 nurse:base({appointments:V,catalog:V,notifications:['view','edit']}),
 therapist:base({appointments:V,patients:['view','edit'],emr:['view','create','edit'],catalog:V,notifications:['view','edit']}),
 accountant:base({finance:ALL,accounts:ALL,catalog:V,crm:V,inventory:V,notifications:['view','edit']}),
 inventory_manager:base({inventory:ALL,catalog:V,notifications:['view','edit']}),
 management_viewer:base({organization:V,campaigns:VX,crm:VX,communication:VX,appointments:VX,patients:V,people:VX,catalog:VX,inventory:VX,finance:VX,accounts:VX,notifications:V})
};
// what a role had by default before; a stored role still holding one of these was never changed by hand on the Team page,
// so it follows today's default (nurse: client records and EMR until the calendar-only rule)
const EARLIER:Record<string,M[]>={nurse:[{appointments:V,patients:['view','edit'],emr:['view','create','edit'],catalog:V,notifications:['view','edit']}]};
const sameMatrix=(a:M,b:M)=>AREAS.every(x=>[...(Array.isArray(a[x.key])?a[x.key]:[])].sort().join()===[...(b[x.key]||[])].sort().join());
let cache:{at:number;map:Record<string,M>}|null=null;
export const clearPermissionCache=()=>{cache=null;};
const SYS:Actor={id:'system',role:'super_admin',branchId:null};
async function matrices(){
 if(cache&&Date.now()-cache.at<30000)return cache.map;
 const map:Record<string,M>={...DEFAULT_MATRIX};
 try{for(const r of await loadAll('roles',SYS))if(r.payload.permissions&&typeof r.payload.permissions==='object'&&r.payload.roleKey!=='super_admin'){
   const dflt=DEFAULT_MATRIX[r.payload.roleKey]||{};
   if((EARLIER[r.payload.roleKey]||[]).some(e=>sameMatrix(r.payload.permissions,e))){map[r.payload.roleKey]={...dflt};continue;}
   const stored:M={...r.payload.permissions};
   for(const a of AREAS)if(!(a.key in stored))stored[a.key]=dflt[a.key]||[];
   map[r.payload.roleKey]=stored;}}catch{}
 cache={at:Date.now(),map};return map;
}
// per-person overrides (Team page): for an area listed here, the person's own list replaces their role's
let ocache:{at:number;map:Record<string,M>}|null=null;
export const clearOverrideCache=()=>{ocache=null;};
export async function userOverrides(){
 if(ocache&&Date.now()-ocache.at<30000)return ocache.map;
 const map:Record<string,M>={};
 try{for(const r of await loadAll('userpermissions',SYS))if(r.payload.userId&&r.payload.areas&&typeof r.payload.areas==='object')map[String(r.payload.userId)]=r.payload.areas;}catch{}
 ocache={at:Date.now(),map};return map;
}
// what a role never sees, whatever its areas allow: a nurse sees no client's memberships (they sit with Services & packages)
const RESOURCE_DENY:Record<string,string[]>={nurse:['memberships']};
// the hospital's own information (Settings → Organization Setup: its name, logo, contact and billing details, and its
// locations) is added, changed or switched on and off by an admin only, whatever a role or a person's own permissions
// say; everyone else may at most look. Locations are whole records (branches); the details are settings rows (ORG_FIELDS)
export const HOSPITAL_ADMINS=['super_admin','clinic_admin'];
export const hospitalAdmin=(role:string)=>HOSPITAL_ADMINS.includes(role);
export const HOSPITAL_ONLY='Only an admin can add or change the hospital information. Ask your clinic admin.';
const LOOK=['view','export','print'];
/** true when this is a change to the hospital's locations by someone who is not an admin */
export const hospitalLocked=(role:string,resource:string,action:string)=>resource==='branches'&&!LOOK.includes(action)&&!hospitalAdmin(role);
export async function can(role:string,resource:string,action:string){
 if(role==='super_admin')return true;
 if(hospitalLocked(role,resource,action))return false;
 if(RESOURCE_DENY[role]?.includes(resource))return false;
 if(RESOURCE_GRANTS[role]?.[resource]?.includes(action))return true;
 const area=areaOf(resource);const uid=permCtx.getStore()?.userId;
 if(uid){const o=(await userOverrides())[uid];if(o&&Array.isArray(o[area]))return o[area].includes(action);}
 const m=(await matrices())[role];return !!m?.[area]?.includes(action);
}
// doctors, nurses and therapists take photos of the client they treat (client card → Images), which are Patient Files;
// a nurse also fills in the client's treatment consent form with them (Calendar → appointment → Consent forms), and
// sees the client's packages through Services & packages
const RESOURCE_GRANTS:Record<string,Record<string,string[]>>={call_center_agent:{treatmentplans:['view']},
 doctor:{patientfiles:['view','create']},nurse:{patientfiles:['view','create'],consents:['view','create']},therapist:{patientfiles:['view','create']}};
/** a role that may not open client records but keeps a client's consent forms or images (a nurse): it gets those, the
 * client's packages and their name, nothing else about the client */
export async function folderOnly(role:string){
 return !(await can(role,'patients','view'))&&((await can(role,'consents','view'))||(await can(role,'patientfiles','view')));
}
export async function permissionsFor(role:string,userId?:string){
 const m={...((await matrices())[role]||{})};const out:Record<string,string[]>={};
 const o=userId?(await userOverrides())[userId]:undefined;if(o)for(const a of AREAS)if(Array.isArray(o[a.key]))m[a.key]=o[a.key];
 for(const a of AREAS)for(const r of a.resources)out[r]=role==='super_admin'?ALL:RESOURCE_DENY[role]?.includes(r)?[]:[...new Set([...(m[a.key]||[]),...(RESOURCE_GRANTS[role]?.[r]||[])])].filter(x=>!hospitalLocked(role,r,x));
 return out;
}
// the live permission matrix of every role (stored changes over the defaults), for the Team page
export async function effectiveMatrices(){return {...(await matrices())};}
