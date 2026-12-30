// VIP clients are never picked on the form: they are worked out from what the client paid and how often
// they came in the last few months. The limits are set under Setup. The result is saved on the patient and
// customer records (vip, vipReason) so lists, reports and segments all read the same answer.
import {findAll,patchRow,SYSTEM} from './hooks.service';
import {getOrg} from './orgsettings';
import {today,money} from './record.service';

const lc=(v:any)=>String(v??'').trim().toLowerCase();

export type VipRule={spend:number;visits:number;visitSpend:number;months:number};
export type VipTally={spend:number;days:Set<string>};

export async function vipRule():Promise<VipRule>{
 const o=await getOrg();
 return {spend:Number(o.vip_spend)||0,visits:Number(o.vip_visits)||0,visitSpend:Number(o.vip_visit_spend)||0,months:Number(o.vip_months)||0};
}

// why this client is VIP under the rule, or '' if they are not. A limit of 0 switches that path off.
export function vipReason(t:VipTally,rule:VipRule){
 const period=rule.months?` in ${rule.months} month${rule.months===1?'':'s'}`:'';
 const taka=`৳${money(t.spend).toLocaleString('en-IN')}`;
 if(rule.spend>0&&t.spend>=rule.spend)return `Spent ${taka}${period}`;
 if(rule.visits>0&&t.days.size>=rule.visits&&t.spend>=rule.visitSpend)return `${t.days.size} visits, ${taka} spent${period}`;
 return '';
}

const since=(months:number)=>{if(!months)return '';const d=new Date(`${today()}T00:00:00Z`);d.setUTCMonth(d.getUTCMonth()-months);return d.toISOString().slice(0,10);};

export async function syncVip(){
 const rule=await vipRule();const from=since(rule.months);
 const [patients,customers,invoices,payments,appts]=await Promise.all(['patients','customers','invoices','payments','appointments'].map(k=>findAll(k)));
 // one person = their Patient ID; records that only carry a name are matched to the patient of that name
 const codeByName=new Map<string,string>();for(const p of patients)if(p.status!=='archived'&&p.payload.patientCode)codeByName.set(lc(p.payload.name),String(p.payload.patientCode));
 const codes=new Set(patients.map(p=>String(p.payload.patientCode||'')).filter(Boolean));
 // an ID that belongs to no patient is ignored and the name is used instead
 const keyOf=(code:any,name:any)=>(codes.has(String(code||''))?String(code):'')||codeByName.get(lc(name))||`name:${lc(name)}`;
 const tallies=new Map<string,VipTally>();
 const tally=(key:string)=>{let t=tallies.get(key);if(!t){t={spend:0,days:new Set()};tallies.set(key,t);}return t;};
 const invoiceByNo=new Map(invoices.map(i=>[String(i.payload.invoiceNo),i.payload]));
 for(const p of payments){
  const amount=Number(p.payload.amount)||0;const day=String(p.payload.paidAt||p.created_at||'').slice(0,10);
  // money received counts once verified; a processed refund is a negative "refunded" entry
  if(!(p.status==='verified'||(p.status==='refunded'&&amount<0))||(from&&day<from))continue;
  const inv=invoiceByNo.get(String(p.payload.invoiceNo));const t=tally(keyOf(inv?.patientCode,inv?.customer||p.payload.customer));
  t.spend+=amount;if(amount>0)t.days.add(day);
 }
 for(const a of appts){
  const day=String(a.payload.dateTime||'').slice(0,10);
  if(!['completed','follow_up'].includes(a.status)||(from&&day<from))continue;
  tally(keyOf(a.payload.patientId,a.payload.customer||a.payload.patient)).days.add(day);
 }
 let changed=0;
 for(const [rows,key] of [[patients,(p:any)=>keyOf(p.patientCode,p.name)],[customers,(p:any)=>keyOf('',p.name)]] as const){
  for(const r of rows){
   const t=tallies.get(key(r.payload));
   const reason=(t&&vipReason(t,rule))||(r.payload.vipManual?'Added by an admin':'');
   if(!!r.payload.vip===!!reason&&String(r.payload.vipReason||'')===reason)continue;
   await patchRow(r,{vip:!!reason,vipReason:reason},SYSTEM);changed++;
  }
 }
 return changed;
}
