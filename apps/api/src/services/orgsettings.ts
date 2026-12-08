import {Actor} from './store';
import {HttpError} from './record.service';
import {sys,findAll,patchRow} from './hooks.service';

type Def={key:string;def:string;group:string;max:number;kind?:'color'|'number'|'email'|'logo'|'whole'};
export const ORG_FIELDS:Def[]=[
 {key:'org_name',def:'Revere Aesthetic & Wellness Clinic',group:'organization',max:120},
 {key:'org_tagline',def:'The Art of Luxurious Aesthetics',group:'organization',max:160},
 {key:'org_logo',def:'/brand/revere-mark.png',group:'organization',max:350000,kind:'logo'},
 {key:'org_login_image',def:'/brand/revere-logo.webp',group:'organization',max:350000,kind:'logo'},
 {key:'org_primary_color',def:'#17343B',group:'organization',max:7,kind:'color'},
 {key:'org_accent_color',def:'#B89A63',group:'organization',max:7,kind:'color'},
 {key:'org_phone',def:'',group:'organization',max:40},
 {key:'org_email',def:'',group:'organization',max:120,kind:'email'},
 {key:'org_website',def:'',group:'organization',max:160},
 {key:'org_address',def:'',group:'organization',max:300},
 {key:'org_hours',def:'',group:'organization',max:200},
 {key:'currency',def:'BDT',group:'currency',max:8},
 {key:'timezone',def:'Asia/Dhaka',group:'organization',max:60},
 {key:'vat_rate',def:'0',group:'tax',max:6,kind:'number'},
 {key:'invoice_prefix',def:'INV',group:'numbering',max:10},
 {key:'receipt_footer',def:'',group:'organization',max:300},
 {key:'bank_account_name',def:'',group:'bank',max:120},
 {key:'bank_account_no',def:'',group:'bank',max:40},
 {key:'bank_name',def:'',group:'bank',max:120},
 {key:'bank_branch',def:'',group:'bank',max:120},
 {key:'bank_routing',def:'',group:'bank',max:40},
 // who counts as a VIP client (see vip.service); 0 switches a limit off
 {key:'vip_spend',def:'100000',group:'vip',max:12,kind:'whole'},
 {key:'vip_visits',def:'5',group:'vip',max:4,kind:'whole'},
 {key:'vip_visit_spend',def:'25000',group:'vip',max:12,kind:'whole'},
 {key:'vip_months',def:'12',group:'vip',max:3,kind:'whole'}
];

export async function getOrg():Promise<Record<string,string>>{
 const rows=await findAll('settings');const out:Record<string,string>={};
 for(const f of ORG_FIELDS){const r=rows.find(x=>x.payload.key===f.key);out[f.key]=r?String(r.payload.value??''):f.def;}
 return out;
}

export async function saveOrg(input:Record<string,any>,actor:Actor){
 const rows=await findAll('settings');const changed:string[]=[];
 for(const f of ORG_FIELDS){
  if(!(f.key in input))continue;let v=String(input[f.key]??'').trim();
  if(f.kind==='color'&&!/^#[0-9a-fA-F]{6}$/.test(v))throw new HttpError(400,'Colours must look like #17343B');
  if(f.kind==='number'){const n=Number(v||0);if(!isFinite(n)||n<0||n>100)throw new HttpError(400,'VAT must be between 0 and 100');v=String(n);}
  if(f.kind==='whole'){const n=Number(v||0);if(!Number.isInteger(n)||n<0)throw new HttpError(400,'VIP limits must be whole numbers, 0 or more');v=String(n);}
  if(f.kind==='email'&&v&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v))throw new HttpError(400,'That email address does not look right');
  if(f.kind==='logo'&&!v)v=f.def;
  if(f.kind==='logo'&&v!==f.def&&!/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/.test(v))throw new HttpError(400,'The logo must be a PNG, JPG, WebP or SVG image');
  if(f.key==='org_name'&&!v)throw new HttpError(400,'Organization name is required');
  if(v.length>f.max)throw new HttpError(400,f.kind==='logo'?'The logo is too large (max about 250 KB)':`${f.key.replace(/_/g,' ')} is too long`);
  const r=rows.find(x=>x.payload.key===f.key);
  if(r){if(String(r.payload.value??'')!==v){await patchRow(r,{value:v},actor,['Updated',f.kind==='logo'?'org_logo changed':`${f.key} = ${v.slice(0,60)}`]);changed.push(f.key);}}
  else if(v!==f.def){await sys('settings',{key:f.key,value:v,group:f.group,description:f.key.replace(/_/g,' ')},'active',actor);changed.push(f.key);}
 }
 return {changed,settings:await getOrg()};
}
