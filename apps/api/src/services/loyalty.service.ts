// Loyalty programme settings (Marketing → Loyalty) and automatic point earning when an invoice is paid.
// Settings live in the settings table under key "loyalty.programme" as JSON.
import {Actor} from './store';
import {HttpError,today} from './record.service';
import {sys,find,patchRow,SYSTEM} from './hooks.service';
import {can} from './permissions';

export const EARN_KINDS=['service','product','package'] as const;
export type Programme={name:string;active:boolean;earnsOn:string[];pointsPer100:number};
const DEFAULT:Programme={name:'Revere Points',active:true,earnsOn:['service','product','package'],pointsPer100:1};
const KEY='loyalty.programme';
const row=()=>find('settings',r=>r.payload.key===KEY&&r.status!=='archived');

export async function getProgramme():Promise<Programme>{
 const r=await row();if(!r)return {...DEFAULT};
 try{const v=JSON.parse(String(r.payload.value||'{}'));return {...DEFAULT,...v,earnsOn:Array.isArray(v.earnsOn)?v.earnsOn.filter((k:string)=>(EARN_KINDS as readonly string[]).includes(k)):DEFAULT.earnsOn};}catch{return {...DEFAULT};}
}
export async function saveProgramme(input:any,actor:Actor){
 if(!(await can(actor.role,'settings','edit')))throw new HttpError(403,'Only people who can change settings can change the loyalty programme.');
 const name=String(input.name??'').trim().slice(0,60);if(!name)throw new HttpError(400,'Give the programme a name.');
 const per=Number(input.pointsPer100);if(!isFinite(per)||per<0||per>1000)throw new HttpError(400,'Points per ৳100 must be between 0 and 1000.');
 const v:Programme={name,active:!!input.active,earnsOn:(Array.isArray(input.earnsOn)?input.earnsOn:[]).filter((k:string)=>(EARN_KINDS as readonly string[]).includes(k)),pointsPer100:per};
 const r=await row();const value=JSON.stringify(v);
 if(r)await patchRow(r,{value},actor,['Loyalty programme changed','']);
 else await sys('settings',{key:KEY,value,group:'lists',description:'Loyalty programme: name, on/off, what earns points and how many'},'active',actor);
 return v;
}
// called once an invoice is fully paid; posts the points the programme gives for what was bought
export async function earnForInvoice(p:Record<string,any>,actor:Actor=SYSTEM){
 const prog=await getProgramme();if(!prog.active||!prog.pointsPer100||!p.customer)return;
 const lines=Array.isArray(p.lines)?p.lines:[];
 const spend=lines.filter((l:any)=>prog.earnsOn.includes(String(l.itemType||'service'))).reduce((s:number,l:any)=>s+Number(l.amount||0),0);
 const points=Math.floor(spend/100*prog.pointsPer100);if(points<=0)return;
 if(await find('loyaltyevents',r=>r.payload.reference===p.invoiceNo&&r.payload.reason==='Purchase'&&r.status!=='void'))return;
 await sys('loyaltyevents',{customer:p.customer,type:'earned',points,reason:'Purchase',reference:p.invoiceNo,eventDate:today()},'posted',actor);
}
