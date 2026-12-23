// Home → Report: one week, month or year of the clinic's work: sales, money taken, new clients, finished visits,
// no-shows and package sessions, with the same span of the period before and a figure for every day or month.
// The money figures follow the End of Day report, so a week or a month is exactly the sum of its days.
import {Actor,Row,loadAll} from './store';
import {can} from './permissions';
import {HttpError} from './record.service';
import {clinicToday,clinicDay} from './clock';

export type Period='week'|'month'|'year';
const PERIODS:Period[]=['week','month','year'];
const n=(v:any)=>Number(v)||0;const r2=(x:number)=>Math.round(x*100)/100;
const ymd=/^\d{4}-\d{2}-\d{2}$/;
const at=(s:string)=>new Date(`${s}T00:00:00Z`);const iso=(d:Date)=>d.toISOString().slice(0,10);
const addDays=(s:string,k:number)=>iso(new Date(at(s).getTime()+k*864e5));
const daysIn=(y:number,m:number)=>new Date(Date.UTC(y,m,0)).getUTCDate();// m is 1-12
const pad=(x:number)=>String(x).padStart(2,'0');

/** the week (Saturday to Friday, as on the team schedule), month or year that holds the day */
export function spanOf(period:Period,day:string){
 const [y,m]=day.split('-').map(Number);
 if(period==='week'){const from=addDays(day,-((at(day).getUTCDay()+1)%7));return {from,to:addDays(from,6)};}
 if(period==='month')return {from:`${y}-${pad(m)}-01`,to:`${y}-${pad(m)}-${pad(daysIn(y,m))}`};
 return {from:`${y}-01-01`,to:`${y}-12-31`};
}
/** the period before: all of it when this one is over, else up to the day that matches the last day counted in this one */
export function before(period:Period,from:string,upTo:string){
 const [y,m,d]=upTo.split('-').map(Number);const over=upTo===spanOf(period,from).to;
 if(period==='week'){const p=spanOf('week',addDays(from,-7));return {...p,upTo:addDays(upTo,-7)};}
 if(period==='month'){const py=m===1?y-1:y,pm=m===1?12:m-1;const p=spanOf('month',`${py}-${pad(pm)}-01`);return {...p,upTo:over?p.to:`${py}-${pad(pm)}-${pad(Math.min(d,daysIn(py,pm)))}`};}
 const p=spanOf('year',`${y-1}-01-01`);return {...p,upTo:over?p.to:`${y-1}-${pad(m)}-${pad(Math.min(d,daysIn(y-1,m)))}`};
}
/** a day for every day of a week or month, a month for every month of a year */
function buckets(period:Period,from:string,to:string){
 const out:{key:string;from:string;to:string}[]=[];
 if(period==='year'){const y=Number(from.slice(0,4));for(let m=1;m<=12;m++)out.push({key:`${y}-${pad(m)}`,...spanOf('month',`${y}-${pad(m)}-01`)});return out;}
 for(let d=from;d<=to;d=addDays(d,1))out.push({key:d,from:d,to:d});return out;
}

export async function homeReport(actor:Actor,periodIn?:string,dateIn?:string){
 const period:Period=PERIODS.includes(periodIn as Period)?periodIn as Period:'month';
 const today=clinicToday();const day=ymd.test(String(dateIn||''))?String(dateIn):today;
 const {from,to}=spanOf(period,day);
 if(from>today)throw new HttpError(400,'Choose this period or an earlier one.');
 const upTo=to<today?to:today;const prev=before(period,from,upTo);

 const money=(await can(actor.role,'invoices','view'))&&(await can(actor.role,'payments','view'));
 const [seeClients,seeVisits,seePackages]=await Promise.all([can(actor.role,'patients','view'),can(actor.role,'appointments','view'),can(actor.role,'customerpackages','view')]);
 const none:Row[]=[];
 const [invoices,payments,patients,appts,ledger]=await Promise.all([money?loadAll('invoices',actor):none,money?loadAll('payments',actor):none,seeClients?loadAll('patients',actor):none,seeVisits?loadAll('appointments',actor):none,seePackages?loadAll('packageledger',actor):none]);

 // each record once, on its own day
 const dayOf=(r:Row,k:string)=>clinicDay(r.payload[k]||r.created_at);
 const sold=invoices.filter(i=>!['draft','cancelled'].includes(i.status)).map(i=>({day:String(i.payload.issueDate||clinicDay(i.created_at)).slice(0,10),i,billed:n(i.payload.subtotal)-n(i.payload.discount)+n(i.payload.tax)}));
 const moneyIn=payments.filter(p=>p.status==='verified'&&n(p.payload.amount)>0).map(p=>({day:dayOf(p,'paidAt'),v:n(p.payload.amount)}));
 const moneyBack=payments.filter(p=>p.status==='refunded'||(p.status==='verified'&&n(p.payload.amount)<0)).map(p=>({day:dayOf(p,'paidAt'),v:Math.abs(n(p.payload.amount))}));
 const joined=patients.filter(p=>p.status!=='merged').map(p=>clinicDay(p.created_at));
 const booked=appts.map(a=>({day:String(a.payload.dateTime||'').slice(0,10),a}));
 const done=(s:string)=>['completed','follow_up'].includes(s);
 const used=ledger.map(l=>({day:dayOf(l,'entryDate'),k:l.payload.entryType==='redeem'?-n(l.payload.sessions):String(l.payload.reference||'').startsWith('UNDO:')?-n(l.payload.sessions):0})).filter(x=>x.k);

 const figures=(a:string,b:string)=>{const inR=(d:string)=>d>=a&&d<=b;const sum=(l:{day:string;v:number}[])=>l.filter(x=>inR(x.day)).reduce((s,x)=>s+x.v,0);
  const ap=booked.filter(x=>inR(x.day));const visits=ap.filter(x=>done(x.a.status)).length,noShows=ap.filter(x=>x.a.status==='no_show').length,cancelled=ap.filter(x=>x.a.status==='cancelled').length;
  const refunds=sum(moneyBack);
  return {sales:money?r2(sold.filter(x=>inR(x.day)).reduce((s,x)=>s+x.billed,0)):null,invoices:money?sold.filter(x=>inR(x.day)).length:null,
   payments:money?r2(sum(moneyIn)-refunds):null,refunds:money?r2(refunds):null,
   newClients:seeClients?joined.filter(inR).length:null,
   visits:seeVisits?visits:null,noShows:seeVisits?noShows:null,completion:seeVisits&&visits+noShows+cancelled?r2(visits/(visits+noShows+cancelled)*100):null,
   sessions:seePackages?used.filter(x=>inR(x.day)).reduce((s,x)=>s+x.k,0):null};};

 const series=buckets(period,from,to).map(b=>{const f=b.from>today?null:figures(b.from,b.to<upTo?b.to:upTo);return {key:b.key,from:b.from,to:b.to,future:!f,
  sales:f?.sales??null,payments:f?.payments??null,newClients:f?.newClients??null,visits:f?.visits??null,noShows:f?.noShows??null,sessions:f?.sessions??null};});

 // what earned the most in the period, or for those who cannot see money, what was done most often
 const lc=(s:any)=>String(s||'').trim();const tally=new Map<string,{name:string;count:number;amount:number}>();
 const add=(name:string,count:number,amount:number)=>{const k=name.toLowerCase();const t=tally.get(k)||{name,count:0,amount:0};t.count+=count;t.amount+=amount;tally.set(k,t);};
 if(money){for(const x of sold)if(x.day>=from&&x.day<=upTo)for(const l of (x.i.payload.lines||[]))if(l.itemType==='service'&&lc(l.description))add(lc(l.description),n(l.quantity)||1,n(l.amount));}
 else for(const x of booked)if(x.day>=from&&x.day<=upTo&&done(x.a.status)&&lc(x.a.payload.service))add(lc(x.a.payload.service),1,0);
 const all=[...tally.values()];const top=all.sort((p,q)=>money?q.amount-p.amount||q.count-p.count:q.count-p.count).slice(0,5).map(t=>({...t,amount:r2(t.amount)}));

 // the first year there is anything to show, for the year picker
 const firsts=[...sold.map(x=>x.day),...joined,...booked.map(x=>x.day)].filter(d=>ymd.test(d)).sort();
 return {period,from,to,upTo,today,previous:prev,firstDay:firsts[0]||today,figures:figures(from,upTo),before:figures(prev.from,prev.upTo),series,
  top:{by:money?'sales':'visits',rows:top,total:money?r2(all.reduce((s,t)=>s+t.amount,0)):all.reduce((s,t)=>s+t.count,0)},can:{money,clients:seeClients,visits:seeVisits,packages:seePackages}};
}
