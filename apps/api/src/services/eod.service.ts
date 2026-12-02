// End of Day report (Pabau-style): one day's sales, payments by method, client account movements,
// package collections/redemptions and the cash drawer — all worked out from the clinic's records.
import {Actor,Row,loadAll} from './store';
import {can} from './permissions';
import {HttpError} from './record.service';
import {clinicToday,clinicDay} from './clock';

const n=(v:any)=>Number(v)||0;const r2=(x:number)=>Math.round(x*100)/100;
const METHODS:[string,string][]=[['cash','Cash'],['card','Card'],['bkash','bKash'],['nagad','Nagad'],['bank_transfer','Bank transfer'],['online_gateway','Online gateway']];
type Line={label:string;value:number;type?:'money'|'count';total?:boolean;hint?:string};
type Section={key:string;letter:string;title:string;color:string;lines:Line[];note?:string};

export async function endOfDay(actor:Actor,dateIn?:string,branchIn?:string){
 if(!(await can(actor.role,'invoices','view'))||!(await can(actor.role,'payments','view')))throw new HttpError(403,'Your role cannot see the end of day report.');
 const date=/^\d{4}-\d{2}-\d{2}$/.test(String(dateIn||''))?String(dateIn):clinicToday();
 if(date>clinicToday())throw new HttpError(400,'Choose today or an earlier day.');
 const branchRows=(await loadAll('branches',actor)).filter(b=>b.status==='active');const branches=branchRows.map(b=>String(b.payload.name||'')).filter(Boolean);
 const branch=branches.find(b=>b.toLowerCase()===String(branchIn||'').trim().toLowerCase())||'';
 const bid=branch?branchRows.find(b=>String(b.payload.name)===branch)?.id:undefined;
 // a record belongs to the chosen location by its branch name (or the branch it was saved under)
 const here=(r:Row)=>!branch||String(r.payload.branch||'').trim().toLowerCase()===branch.toLowerCase()||(!!bid&&r.branch_id===bid);
 const [allInvoices,allPayments]=await Promise.all([loadAll('invoices',actor),loadAll('payments',actor)]);
 const invoices=allInvoices.filter(here);const invNos=new Set(invoices.map(i=>String(i.payload.invoiceNo||'')));
 const payments=branch?allPayments.filter(p=>invNos.has(String(p.payload.invoiceNo||''))):allPayments;
 const pkgView=await can(actor.role,'customerpackages','view');
 const [cps0,ledger0]=pkgView?await Promise.all([loadAll('customerpackages',actor),loadAll('packageledger',actor)]):[[],[]] as Row[][];
 const cps=branch?cps0.filter(c=>invNos.has(String(c.payload.invoiceNo||''))):cps0;const cpIds=new Set(cps.map(c=>c.id));const ledger=branch?ledger0.filter(l=>cpIds.has(String(l.payload.customerPackage))):ledger0;
 const cashView=await can(actor.role,'cashsessions','view');const cash=cashView?(await loadAll('cashsessions',actor)).filter(here):[];
 const byNo=new Map(invoices.map(i=>[String(i.payload.invoiceNo||''),i]));
 const dayOf=(r:Row,k:string)=>clinicDay(r.payload[k]||r.created_at);

 // A · sales raised that day
 const sold=invoices.filter(i=>!['draft','cancelled'].includes(i.status)&&String(i.payload.issueDate||clinicDay(i.created_at)).slice(0,10)===date);
 const byType:Record<string,number>={service:0,package:0,product:0,charge:0};let lineDisc=0;
 for(const i of sold)for(const l of (i.payload.lines||[])){byType[l.itemType in byType?l.itemType:'charge']+=n(l.amount)+n(l.discount);lineDisc+=n(l.discount);}
 const discounts=r2(lineDisc+sold.reduce((s,i)=>s+n(i.payload.discount),0));const tax=r2(sold.reduce((s,i)=>s+n(i.payload.tax),0));
 const totalSales=r2(sold.reduce((s,i)=>s+n(i.payload.total),0));

 // B · money taken that day (verified payments) and money given back (refunds)
 const dayPays=payments.filter(p=>dayOf(p,'paidAt')===date);
 const taken=dayPays.filter(p=>p.status==='verified'&&n(p.payload.amount)>0);const back=dayPays.filter(p=>p.status==='refunded'||n(p.payload.amount)<0);
 const byMethod=METHODS.map(([k,l])=>({label:l,value:r2(taken.filter(p=>p.payload.method===k).reduce((s,p)=>s+n(p.payload.amount),0))}));
 const refunds=r2(back.reduce((s,p)=>s+Math.abs(n(p.payload.amount)),0));const pending=r2(dayPays.filter(p=>p.status==='pending').reduce((s,p)=>s+n(p.payload.amount),0));
 const totalPayments=r2(byMethod.reduce((s,m)=>s+m.value,0)-refunds);

 // D · client account: paying off older bills, credit notes used, what clients still owe
 const collections=r2(taken.filter(p=>{const i=byNo.get(String(p.payload.invoiceNo||''));return !!i&&String(i.payload.issueDate||clinicDay(i.created_at)).slice(0,10)<date;}).reduce((s,p)=>s+n(p.payload.amount),0));
 const redemptions=r2(invoices.reduce((s,i)=>s+(i.payload.creditNotes||[]).filter((c:any)=>!c.refund&&clinicDay(c.at)===date).reduce((t:number,c:any)=>t+n(c.amount),0),0));
 const owed=r2(invoices.filter(i=>['finalized','partially_paid','overdue'].includes(i.status)).reduce((s,i)=>s+n(i.payload.balance),0));

 // E · packages: payments towards package lines, sessions used (at their value) and the value still to be used
 const valueEach=(cp:Row)=>{const inv=byNo.get(String(cp.payload.invoiceNo||''));const total=n(cp.payload.purchased)+n(cp.payload.adjustments);if(!inv||!total)return 0;
  const ls=(inv.payload.lines||[]).filter((l:any)=>l.itemType==='package');const l=ls.find((x:any)=>String(x.description||'').startsWith(String(cp.payload.package||'')))||ls[0];
  return l?n(l.amount)/Math.max(1,n(l.quantity)||1)/total:0;};
 const pkgShare=(i:Row)=>{const t=n(i.payload.subtotal)||(i.payload.lines||[]).reduce((s:number,l:any)=>s+n(l.amount),0);const p=(i.payload.lines||[]).filter((l:any)=>l.itemType==='package').reduce((s:number,l:any)=>s+n(l.amount),0);return t?p/t:0;};
 const pkgCollections=r2(taken.reduce((s,p)=>{const i=byNo.get(String(p.payload.invoiceNo||''));return s+(i?n(p.payload.amount)*pkgShare(i):0);},0));
 const cpById=new Map(cps.map(c=>[c.id,c]));
 const usedToday=ledger.filter(l=>l.payload.entryType==='redeem'&&dayOf(l,'entryDate')===date);
 const pkgRedemptions=r2(usedToday.reduce((s,l)=>{const c=cpById.get(String(l.payload.customerPackage));return s+(c?Math.abs(n(l.payload.sessions))*valueEach(c):0);},0));
 const left=(c:Row)=>Math.max(0,n(c.payload.purchased)+n(c.payload.adjustments)-n(c.payload.redeemed)-n(c.payload.expired)-n(c.payload.refunded));
 const pkgOutstanding=r2(cps.filter(c=>['active','suspended'].includes(c.status)).reduce((s,c)=>s+left(c)*valueEach(c),0));

 const sections:Section[]=[
  {key:'sales',letter:'A',title:'Sales',color:'#0F766E',lines:[{label:'Gross Sales',value:r2(byType.service+byType.package+byType.product+byType.charge)},{label:'Services',value:r2(byType.service)},{label:'Packages',value:r2(byType.package)},{label:'Products',value:r2(byType.product)},{label:'Other charges',value:r2(byType.charge)},{label:'Discounts',value:-discounts},...(tax?[{label:'Tax',value:tax}]:[]),{label:'Invoices raised',value:sold.length,type:'count' as const},{label:'Total Sales',value:totalSales,total:true}]},
  {key:'payments',letter:'B',title:'Payments',color:'#1D4ED8',lines:[...byMethod,{label:'Refunds',value:-refunds},...(pending?[{label:'Awaiting gateway confirmation',value:pending,hint:'Not counted until verified'}]:[]),{label:'Total Payments',value:totalPayments,total:true}]},
  {key:'giftcards',letter:'C',title:'Gift Cards',color:'#A16207',lines:[{label:'Gift Card Sales',value:0},{label:'Gift Card Redemption',value:0},{label:'Gift Card outstanding balance',value:0}],note:'The clinic does not sell gift cards, so these stay at zero.'},
  {key:'account',letter:'D',title:'Account',color:'#7C3AED',lines:[{label:'Account collections',value:collections,hint:'Payments today on bills from earlier days'},{label:'Account redemptions',value:redemptions,hint:'Credit notes used today'},{label:'Account outstanding balance',value:owed,hint:'What clients still owe on all bills'}]},
  {key:'packages',letter:'E',title:'Packages',color:'#2563EB',lines:pkgView?[{label:'Package collections',value:pkgCollections},{label:'Package redemptions',value:pkgRedemptions,hint:`${usedToday.length} session${usedToday.length===1?'':'s'} used`},{label:'Package outstanding balance',value:pkgOutstanding,hint:'Value of sessions not used yet'}]:[],note:pkgView?undefined:'Your role cannot see packages.'}];
 if(cashView){const open=cash.filter(c=>dayOf(c,'openedAt')===date);
  sections.push({key:'cash',letter:'F',title:'Cash Drawer',color:'#B45309',lines:open.length?[{label:'Registers opened',value:open.length,type:'count'},{label:'Opening float',value:r2(open.reduce((s,c)=>s+n(c.payload.openingFloat),0))},{label:'Cash in',value:r2(open.reduce((s,c)=>s+n(c.payload.cashIn),0))},{label:'Cash out',value:-r2(open.reduce((s,c)=>s+n(c.payload.cashOut),0))},{label:'Expected in drawer',value:r2(open.reduce((s,c)=>s+n(c.payload.expected),0)),total:true},{label:'Counted',value:r2(open.reduce((s,c)=>s+n(c.payload.counted),0))},{label:'Variance',value:r2(open.reduce((s,c)=>s+n(c.payload.variance),0))}]:[],note:open.length?undefined:'No cash register was opened on this day.'});}
 // registers opened that day (Cash Register panel)
 const registers=cash.filter(c=>dayOf(c,'openedAt')===date).map(c=>({id:c.id,status:c.status,register:c.payload.register,openedBy:c.payload.openedBy||'',openedAt:c.payload.openedAt||'',closedAt:c.payload.closedAt||'',openingFloat:n(c.payload.openingFloat),cashIn:n(c.payload.cashIn),cashOut:n(c.payload.cashOut),expected:n(c.payload.expected),counted:n(c.payload.counted),variance:n(c.payload.variance)}));
 // no-shows: appointments missed that day, valued at the booked service's price
 let noShows={count:0,value:0};
 if(await can(actor.role,'appointments','view')){const [aps,svcs]=await Promise.all([loadAll('appointments',actor),loadAll('services',actor)]);
  const price=new Map(svcs.map(s=>[String(s.payload.name||'').trim().toLowerCase(),n(s.payload.price)]));
  const miss=aps.filter(here).filter(a=>a.status==='no_show'&&String(a.payload.dateTime||'').slice(0,10)===date);
  noShows={count:miss.length,value:r2(miss.reduce((s,a)=>s+(price.get(String(a.payload.service||'').trim().toLowerCase())||0),0))};}
 // audit corrections: payments removed or corrected, credit notes and refunds made that day
 const corrections:{kind:string;ref:string;amount:number;by:string;at:string;detail:string}[]=[];
 for(const p of payments)for(const a of (p.payload.activity||[]))if(clinicDay(a.at)===date&&['Voided','Payment corrected'].includes(a.action))corrections.push({kind:a.action==='Voided'?'Payment removed':'Payment corrected',ref:`${p.payload.receiptNo||''}${p.payload.invoiceNo?` · ${p.payload.invoiceNo}`:''}`,amount:a.action==='Voided'?-n(p.payload.amount):n(p.payload.amount),by:a.by||'',at:a.at,detail:a.note||''});
 for(const i of invoices)for(const c of (i.payload.creditNotes||[]))if(clinicDay(c.at)===date)corrections.push({kind:c.refund?'Refund':'Credit note',ref:String(i.payload.invoiceNo||''),amount:-n(c.amount),by:'',at:c.at,detail:c.reason||''});
 corrections.sort((a,b)=>String(b.at).localeCompare(String(a.at)));
 const paymentsReceived=r2(byMethod.reduce((s,m)=>s+m.value,0));
 return {date,branch,branches,generatedAt:new Date().toISOString(),summary:{totalSales,totalPayments,paymentsReceived,refunds,owed,noShows},sections,registers:cashView?registers:null,corrections};
}

// Cash Register screen: the registers for a day (plus any still open), with their history,
// the cash taken that day and what this person may do.
export async function cashRegister(actor:Actor,dateIn?:string){
 if(!(await can(actor.role,'cashsessions','view')))throw new HttpError(403,'Your role cannot see the cash register.');
 const date=/^\d{4}-\d{2}-\d{2}$/.test(String(dateIn||''))?String(dateIn):clinicToday();
 const all=await loadAll('cashsessions',actor);
 const day=(r:Row)=>clinicDay(r.payload.openedAt||r.created_at);
 const sessions=all.filter(r=>day(r)===date||(r.status==='open'&&date===clinicToday())).sort((a,b)=>String(b.payload.openedAt).localeCompare(String(a.payload.openedAt)))
  .map(r=>({id:r.id,status:r.status,...r.payload,activity:(r.payload.activity||[]).slice(0,30)}));
 const pays=(await can(actor.role,'payments','view'))?(await loadAll('payments',actor)).filter(p=>p.payload.method==='cash'&&clinicDay(p.payload.paidAt||p.created_at)===date):[];
 const cashTaken=r2(pays.filter(p=>p.status==='verified'&&n(p.payload.amount)>0).reduce((s,p)=>s+n(p.payload.amount),0));
 const cashRefunded=r2(pays.filter(p=>p.status==='refunded'||n(p.payload.amount)<0).reduce((s,p)=>s+Math.abs(n(p.payload.amount)),0));
 const names=[...new Set(all.map(r=>String(r.payload.register||'')).filter(Boolean))].sort();
 const branches=(await loadAll('branches',actor)).filter(b=>b.status==='active').map(b=>String(b.payload.name||'')).filter(Boolean);
 return {date,today:clinicToday(),sessions,cashTaken,cashRefunded,cashPayments:pays.length,registers:names,branches};
}
