// How many package sessions a customer can still use for an appointment's service.
// Same match as the "Complete Session (Package)" action (appointments.redeem_package in action.service.ts):
// an active, paid customer package with sessions left, whose package covers the appointment's service.
// The list uses it so that button is offered only when it can actually deduct a session.
import {loadAll,Row,Actor} from './store';

const SYS:Actor={id:'system',role:'super_admin',branchId:null,email:'system'};
const lc=(s:any)=>String(s??'').trim().toLowerCase();
const left=(p:any)=>Number(p.purchased||0)+Number(p.adjustments||0)-Number(p.redeemed||0)-Number(p.expired||0)-Number(p.refunded||0);

export async function packageSessionsFor(appts:Row[]):Promise<Map<string,number>>{
 const out=new Map<string,number>();if(!appts.length)return out;
 const owned=(await loadAll('customerpackages',SYS)).filter(r=>r.status==='active'&&left(r.payload)>0&&!r.payload.awaitingPayment);
 if(!owned.length)return out;
 const pkgs=await loadAll('packages',SYS);
 const covers=(pkg:string,service:string)=>{const d=pkgs.find(x=>lc(x.payload.name)===lc(pkg));return (d?.payload.services||[]).map(lc).includes(lc(service));};
 for(const a of appts){
  const who=lc(a.payload.customer);if(!who)continue;
  const hit=owned.find(p=>lc(p.payload.customer)===who&&covers(p.payload.package,a.payload.service));
  if(hit)out.set(a.id,left(hit.payload));
 }
 return out;
}
