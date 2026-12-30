// End of Day report (Pabau-style): one day's sales, payments by method, client account movements,
// package collections/redemptions and the cash drawer — all worked out from the clinic's records.
// A finished day keeps its figures: later payments, credit notes and sessions never change an earlier day.
// One day to the next: what clients owe + total sales - money taken - credit notes = what they owe at the end.
import {pool} from '../db/pool';
import {Actor,Row,loadAll,isTest} from './store';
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
 // a record belongs to the location written on it, or else to the branch it was saved under
 const savedUnder=new Map<string,string>(isTest()||!branch?[]:((await pool.query('SELECT id,name FROM branches'))[0] as any[]).map(b=>[String(b.id),String(b.name||'')]));for(const b of branchRows)savedUnder.set(b.id,String(b.payload.name||''));
 const here=(r:Row)=>!branch||(String(r.payload.branch||'').trim()||savedUnder.get(String(r.branch_id||''))||'').trim().toLowerCase()===branch.toLowerCase();
 const [allInvoices,allPayments]=await Promise.all([loadAll('invoices',actor),loadAll('payments',actor)]);
 const known=new Set(allInvoices.map(i=>String(i.payload.invoiceNo||'')));const invoices=allInvoices.filter(here);const byNo=new Map(invoices.map(i=>[String(i.payload.invoiceNo||''),i]));
 // money and packages follow their invoice; without one they belong where they were saved
 const withInvoice=(r:Row)=>{const no=String(r.payload.invoiceNo||'');return !branch||(no&&known.has(no)?byNo.has(no):here(r));};
 const payments=allPayments.filter(withInvoice);
 const pkgView=await can(actor.role,'customerpackages','view');
 const [cps0,ledger0,catalogue]=pkgView?await Promise.all([loadAll('customerpackages',actor),loadAll('packageledger',actor),loadAll('packages',actor)]):[[],[],[]] as Row[][];
 const cps=cps0.filter(withInvoice);
 const cashView=await can(actor.role,'cashsessions','view');const cash=cashView?(await loadAll('cashsessions',actor)).filter(here):[];
 const dayOf=(r:Row,k:string)=>clinicDay(r.payload[k]||r.created_at);const past=date<clinicToday();
 const issued=(i:Row)=>String(i.payload.issueDate||clinicDay(i.created_at)).slice(0,10);
 // the bill as it was raised, before any credit note or refund took something off it
 const net=(i:Row)=>r2(n(i.payload.subtotal)-n(i.payload.discount));const billed=(i:Row)=>r2(net(i)+n(i.payload.tax));

 // A · sales raised that day
 const real=invoices.filter(i=>!['draft','cancelled'].includes(i.status));const sold=real.filter(i=>issued(i)===date);
 const byType:Record<string,number>={service:0,package:0,product:0,membership:0,giftcard:0,charge:0};let lineDisc=0;
 for(const i of sold){let sum=0;for(const l of (i.payload.lines||[])){byType[l.itemType in byType?l.itemType:'charge']+=n(l.amount)+n(l.discount);lineDisc+=n(l.discount);sum+=n(l.amount);}byType.charge+=n(i.payload.subtotal)-sum;}
 const discounts=r2(lineDisc+sold.reduce((s,i)=>s+n(i.payload.discount),0));const tax=r2(sold.reduce((s,i)=>s+n(i.payload.tax),0));
 const totalSales=r2(sold.reduce((s,i)=>s+billed(i),0));

 // B · money taken that day (verified payments) and money given back (refunds)
 const dayPays=payments.filter(p=>dayOf(p,'paidAt')===date);
 const taken=dayPays.filter(p=>p.status==='verified'&&n(p.payload.amount)>0);const back=dayPays.filter(p=>p.status==='refunded'||(p.status==='verified'&&n(p.payload.amount)<0));
 const others=[...new Set(taken.map(p=>String(p.payload.method||'')))].filter(m=>!METHODS.some(([k])=>k===m)).sort();
 const byMethod=[...METHODS,...others.map((k):[string,string]=>[k,k?k.charAt(0).toUpperCase()+k.slice(1).replace(/_/g,' '):'Method not set'])].map(([k,l])=>({label:l,value:r2(taken.filter(p=>String(p.payload.method||'')===k).reduce((s,p)=>s+n(p.payload.amount),0))}));
 const refunds=r2(back.reduce((s,p)=>s+Math.abs(n(p.payload.amount)),0));const pending=r2(dayPays.filter(p=>p.status==='pending').reduce((s,p)=>s+n(p.payload.amount),0));
 const totalPayments=r2(byMethod.reduce((s,m)=>s+m.value,0)-refunds);

 // D · client account: paying off older bills, credit notes used, what clients still owed when the day ended
 const credits=(i:Row)=>(i.payload.creditNotes||[]) as any[];
 const collections=r2(taken.filter(p=>{const i=byNo.get(String(p.payload.invoiceNo||''));return !!i&&issued(i)<date;}).reduce((s,p)=>s+n(p.payload.amount),0));
 const redemptions=r2(invoices.reduce((s,i)=>s+credits(i).filter(c=>!c.refund&&clinicDay(c.at)===date).reduce((t:number,c:any)=>t+n(c.amount),0),0));
 // today's balances with everything that came after this day put back
 const open=real.filter(i=>issued(i)<=date);const openNos=new Set(open.map(i=>String(i.payload.invoiceNo||'')));
 const owed=r2(open.reduce((s,i)=>s+n(i.payload.balance)+credits(i).filter(c=>!c.refund&&clinicDay(c.at)>date).reduce((t:number,c:any)=>t+n(c.amount),0),0)
  +payments.filter(p=>p.status==='verified'&&n(p.payload.amount)>0&&dayOf(p,'paidAt')>date&&openNos.has(String(p.payload.invoiceNo||''))).reduce((s,p)=>s+n(p.payload.amount),0));

 // C · gift cards: what was charged for them that day and the value of the paid cards that had not run out
 const cards=(l:any)=>l.itemType==='giftcard';
 const giftSales=r2(sold.reduce((s,i)=>s+(i.payload.lines||[]).filter(cards).reduce((t:number,l:any)=>t+n(l.amount),0),0));
 const runsOut=(day:string,months:number)=>{const [y,m,d]=day.split('-').map(Number);const last=new Date(Date.UTC(y,m-1+months+1,0)).getUTCDate();return new Date(Date.UTC(y,m-1+months,Math.min(d,last))).toISOString().slice(0,10);};
 const giftLeft=r2(open.filter(i=>!(i.status==='refunded'&&credits(i).every(c=>clinicDay(c.at)<=date))).reduce((s,i)=>s+(i.payload.lines||[]).filter((l:any)=>cards(l)&&l.fulfilled&&runsOut(issued(i),n(l.validityMonths)||12)>=date).reduce((t:number,l:any)=>t+(n(l.voucherValue)||n(l.unitPrice))*(n(l.quantity)||1),0),0));

 // E · packages: payments towards package lines, sessions used (at their value) and the value still to be used
 const pkgLines=(i:Row)=>(i.payload.lines||[]).filter((l:any)=>l.itemType==='package') as any[];
 const pkgShare=(i:Row)=>{const all=billed(i),sub=n(i.payload.subtotal);if(!all||!sub)return 0;const perLine=(i.payload.lines||[]).some((l:any)=>l.taxRate!==undefined&&l.taxRate!==null&&l.taxRate!=='');
  return pkgLines(i).reduce((s,l)=>s+n(l.amount)*net(i)/sub+(perLine?n(l.tax):n(i.payload.tax)*n(l.amount)/sub),0)/all;};
 const pkgCollections=r2(taken.reduce((s,p)=>{const i=byNo.get(String(p.payload.invoiceNo||''));return s+(i?n(p.payload.amount)*pkgShare(i):0);},0));
 const moves=new Map<string,Row[]>();for(const l of ledger0){const k=String(l.payload.customerPackage||'');moves.set(k,[...(moves.get(k)||[]),l]);}
 const sessions=(ls:Row[])=>ls.reduce((s,l)=>s+n(l.payload.sessions),0);const undo=(l:Row)=>String(l.payload.reference||'').startsWith('UNDO:');
 const onDay=(c:Row)=>{const later=(moves.get(c.id)||[]).filter(l=>dayOf(l,'entryDate')>date);const p=c.payload;
  return {total:n(p.purchased)+n(p.adjustments)-sessions(later.filter(l=>l.payload.entryType==='adjust'&&!undo(l))),left:Math.max(0,n(p.purchased)+n(p.adjustments)-n(p.redeemed)-n(p.expired)-n(p.refunded)-sessions(later))};};
 // one session is worth the price paid for the package over its sessions. A package whose bill does not show it has no
 // such price, so it is counted apart, at the list price, and never mixed into the exact figures
 const same=(a:any,b:any)=>String(a||'').trim().toLowerCase()===String(b||'').trim().toLowerCase();
 const worth=(c:Row,total:number)=>{const inv=byNo.get(String(c.payload.invoiceNo||''));const name=c.payload.package;
  const l=inv&&pkgLines(inv).find(x=>same(x.description,name)||String(x.description||'').toLowerCase().startsWith(`${String(name||'').trim().toLowerCase()} (v`));
  if(inv&&l&&total>0)return {exact:true,each:n(l.amount)*(n(inv.payload.subtotal)?net(inv)/n(inv.payload.subtotal):1)/(n(l.quantity)||1)/total};
  const list=catalogue.filter(x=>same(x.payload.name,name)&&n(x.payload.sessions)>0).sort((a,b)=>Number(b.status==='published')-Number(a.status==='published')||n(b.payload.version)-n(a.payload.version))[0];
  return {exact:false,each:list?n(list.payload.price)/n(list.payload.sessions):0};};
 const used={count:0,undone:0,value:0},usedList={count:0,value:0},unused={count:0,value:0},unusedList={packs:0,count:0,value:0};
 for(const c of cps){const {total,left}=onDay(c);const w=worth(c,total);
  const today=(moves.get(c.id)||[]).filter(l=>dayOf(l,'entryDate')===date);const undone=sessions(today.filter(undo));const k=-sessions(today.filter(l=>l.payload.entryType==='redeem'))-undone;
  used.undone+=undone;const u=w.exact?used:usedList;u.count+=k;u.value+=k*w.each;
  const live=c.status==='expired'?String(c.payload.expiryDate||'')>=date:c.status!=='cancelled';
  if(!live||!left||c.payload.awaitingPayment||String(c.payload.purchaseDate||clinicDay(c.created_at)).slice(0,10)>date)continue;
  const v=w.exact?unused:unusedList;v.count+=left;v.value+=left*w.each;if(!w.exact)unusedList.packs++;}
 const plural=(k:number,w:string)=>`${k} ${w}${k===1?'':'s'}`;

 // F · cash drawer: a register still open is counted up to the end of this day only. Payments do not say which register
 // took them, so cash taken while two registers were open is counted once.
 const opened=cash.filter(c=>dayOf(c,'openedAt')===date);const isOpen=(c:Row)=>c.status==='open';
 const cashPays=payments.filter(p=>p.payload.method==='cash'&&(p.status==='refunded'||p.status==='verified')&&dayOf(p,'paidAt')<=date);
 const cashOf=(p:Row)=>p.status==='refunded'?-Math.abs(n(p.payload.amount)):n(p.payload.amount);
 const during=(c:Row,p:Row)=>String(p.payload.paidAt)>=String(c.payload.openedAt)&&(isOpen(c)||String(p.payload.paidAt)<=String(c.payload.closedAt||''));
 const expectedOf=(c:Row)=>isOpen(c)?r2(n(c.payload.openingFloat)+n(c.payload.cashIn)-n(c.payload.cashOut)+cashPays.filter(p=>during(c,p)).reduce((s,p)=>s+cashOf(p),0)):n(c.payload.expected);
 const twice=cashPays.reduce((s,p)=>s+cashOf(p)*Math.max(0,opened.filter(c=>during(c,p)).length-1),0);
 const drawer={float:r2(opened.reduce((s,c)=>s+n(c.payload.openingFloat),0)),in:r2(opened.reduce((s,c)=>s+n(c.payload.cashIn),0)),out:r2(opened.reduce((s,c)=>s+n(c.payload.cashOut),0)),expected:r2(opened.reduce((s,c)=>s+expectedOf(c),0)-twice)};
 const uncounted=opened.filter(isOpen).length,counted=r2(opened.filter(c=>!isOpen(c)).reduce((s,c)=>s+n(c.payload.counted),0));
 const leftOpen=cash.filter(c=>isOpen(c)&&dayOf(c,'openedAt')<date).map(c=>`${c.payload.register} (since ${dayOf(c,'openedAt').split('-').reverse().join('/')})`);
 const drawerNote=leftOpen.length?`Still open from an earlier day: ${leftOpen.join(', ')}. Close a register at the end of its day to count it.`:'';

 const sections:Section[]=[
  {key:'sales',letter:'A',title:'Sales',color:'#0F766E',lines:[{label:'Gross Sales',value:r2(Object.values(byType).reduce((s,v)=>s+v,0))},{label:'Services',value:r2(byType.service)},{label:'Packages',value:r2(byType.package)},{label:'Products',value:r2(byType.product)},{label:'Memberships',value:r2(byType.membership)},{label:'Gift cards',value:r2(byType.giftcard)},{label:'Other charges',value:r2(byType.charge)},{label:'Discounts',value:-discounts},...(tax?[{label:'Tax',value:tax}]:[]),{label:'Invoices raised',value:sold.length,type:'count' as const},{label:'Total Sales',value:totalSales,total:true}]},
  {key:'payments',letter:'B',title:'Payments',color:'#1D4ED8',lines:[...byMethod,{label:'Refunds',value:-refunds},...(pending?[{label:'Awaiting gateway confirmation',value:pending,hint:'Not counted until verified'}]:[]),{label:'Total Payments',value:totalPayments,total:true}]},
  {key:'giftcards',letter:'C',title:'Gift Cards',color:'#A16207',lines:[{label:'Gift Card Sales',value:giftSales},{label:'Gift Card Redemption',value:0},{label:'Gift Card outstanding balance',value:giftLeft,hint:'Paid cards that have not run out'}],note:'Using a gift card is not recorded in this system yet, so redemption stays at zero.'},
  {key:'account',letter:'D',title:'Account',color:'#7C3AED',lines:[{label:'Account collections',value:collections,hint:'Payments on this day for bills from earlier days'},{label:'Account redemptions',value:redemptions,hint:'Credit notes used on this day'},{label:'Account outstanding balance',value:owed,hint:past?'What clients still owed when this day ended':'What clients still owe on all bills'}]},
  {key:'packages',letter:'E',title:'Packages',color:'#2563EB',lines:pkgView?[{label:'Package collections',value:pkgCollections,hint:'Money taken for packages, tax included'},
   {label:'Package redemptions',value:r2(used.value),hint:`${plural(used.count,'session')} used${used.undone?`, after ${used.undone} undone`:''}, before tax`},
   ...(usedList.count?[{label:'Used from packages with no price on the bill',value:r2(usedList.value),hint:`${plural(usedList.count,'session')}, at the list price`}]:[]),
   {label:'Package outstanding balance',value:r2(unused.value),hint:`${plural(unused.count,'session')} not used yet, before tax`},
   ...(unusedList.count?[{label:'Left in packages with no price on the bill',value:r2(unusedList.value),hint:`${plural(unusedList.packs,'package')}, ${plural(unusedList.count,'session')}, at the list price`}]:[])]:[],note:pkgView?undefined:'Your role cannot see packages.'}];
 if(cashView)sections.push({key:'cash',letter:'F',title:'Cash Drawer',color:'#B45309',lines:opened.length?[{label:'Registers opened',value:opened.length,type:'count'},{label:'Opening float',value:drawer.float},{label:'Cash in',value:drawer.in},{label:'Cash out',value:-drawer.out},{label:'Cash payments less cash refunds',value:r2(drawer.expected-drawer.float-drawer.in+drawer.out)},{label:'Expected in drawer',value:drawer.expected,total:true},
  ...(uncounted?[{label:'Not counted yet',value:uncounted,type:'count' as const,hint:'Registers still open'}]:[{label:'Counted',value:counted},{label:'Variance',value:r2(counted-drawer.expected)}])]:[],note:[opened.length?'':'No cash register was opened on this day.',drawerNote].filter(Boolean).join(' ')||undefined});
 // registers opened that day (Cash Register panel)
 const registers=opened.map(c=>({id:c.id,status:c.status,register:c.payload.register,openedBy:c.payload.openedBy||'',openedAt:c.payload.openedAt||'',closedAt:c.payload.closedAt||'',openingFloat:n(c.payload.openingFloat),cashIn:n(c.payload.cashIn),cashOut:n(c.payload.cashOut),expected:expectedOf(c),counted:n(c.payload.counted),variance:n(c.payload.variance)}));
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
