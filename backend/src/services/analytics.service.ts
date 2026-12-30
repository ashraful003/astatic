// Analytics hub: the report catalogue plus each user's favourites, folders, saved custom reports,
// reports shared by colleagues and an export history. Everything is stored in resource_records.
import {Actor,Row,loadAll,loadOne,insertRow,saveRow,removeRow} from './store';
import {can,folderOnly} from './permissions';
import {resourceByKey,FieldDef} from '../modules/registry';
import {HttpError} from './record.service';
import {catalog} from './reports';
import {DATE} from './reports/engine';
import {clinicToday,clinicDay} from './clock';

const VIEWS='analyticsviews',FAV='analyticsfavs',FOLDER='analyticsfolders',CUSTOM='analyticsreports',EXPORT='analyticsexports';
const me=(a:Actor)=>a.id;
const mineOnly=(rs:Row[],a:Actor)=>rs.filter(r=>r.payload.owner===me(a));
const clip=(v:any,n=120)=>String(v??'').trim().slice(0,n);

// sources a custom report can be built from (each still needs the role's view permission)
export const SOURCES:[string,string][]=[['patients','Clients'],['invoices','Invoices'],['payments','Payments'],['appointments','Appointments'],['leads','Leads'],['customerpackages','Package sessions'],['services','Services'],['expenses','Expenses']];
const SKIP:FieldDef['type'][]=['secret','file','textarea'];
const kind=(t:FieldDef['type'])=>t==='currency'?'money':t==='number'?'num':t==='date'||t==='datetime'?'date':t==='list'?'list':t==='boolean'?'bool':'text';
function fieldsOf(key:string){const d=resourceByKey(key);if(!d)return [];
 return [...d.fields.filter(f=>!SKIP.includes(f.type)).map(f=>({key:f.key,label:f.label,type:kind(f.type),options:f.options||[]})),{key:'status',label:'Status',type:'text',options:d.statuses},{key:'created_at',label:'Created',type:'date',options:[]}];}
export async function sources(actor:Actor){
 // a nurse builds no reports of their own: a source would show the bookings' contact details and the money
 if(await folderOnly(actor.role))return [];
 const out=[];for(const [key,label] of SOURCES)if(await can(actor.role,key,'view'))out.push({key,label,fields:fieldsOf(key)});return out;
}

// the library is grouped the Pabau way: a few broad categories, each split into named sections
const HUB:[string,string,[string,string[]][]][]=[
 ['clients','Clients',[['Client base',['cus-new','cus-vip','cus-inactive','cus-retention','cus-birthday','cus-referral']],['Value',['cus-clv','cus-revenue']],['Patients & treatments',['pat-total','pat-new-returning','pat-sessions','pat-completion','pat-prescriptions','pat-followup','pat-doctor-treatment']]]],
 ['finance','Sales & Finance',[['Sales',['link:big-spenders','sal-daily','sal-monthly','sal-unpaid','sal-discount','fin-income-monthly']],['Finance',['fin-due','fin-tax']],['Services & products',['svc-revenue','svc-popular','svc-least','svc-profitability','svc-discount','inv-product-sales']]]],
 ['appointments','Appointments',[['Bookings',['apt-daily','apt-monthly','apt-doctor','apt-service']],['Attendance',['apt-cancelled','apt-noshow','apt-completed','apt-utilization']],['Conversion & sources',['apt-source','lead-to-appointment','apt-to-treatment']]]],
 ['activities','Activities',[['Leads & enquiries',['lead-new','lead-source','lead-status','lead-pipeline','lead-followup-overdue','lead-conversion-rate','lead-lost','lead-employee']],['Call centre & front desk',['cc-agent-distribution','cc-agent-performance','cc-agent-conversion','sales-salesperson','lead-to-payment','rec-performance']]]],
 ['business','Business',[['Performance',['link:end-of-day','exec-overall','exec-revenue','exec-monthly-growth','exec-yoy','exec-top-services']],['Team',['doc-performance','doc-patients','doc-appointments','doc-revenue','fin-doctor-commission']],['Stock & purchasing',['inv-stock','inv-low','inv-near-expiry','inv-expired','inv-valuation','inv-movement','pur-summary','pur-supplier','pur-pending','pur-received','pur-outstanding-due']]]],
 ['memberships','Memberships',[['Packages',['pkg-total-sales','pkg-wise-sales','pkg-active','pkg-expired','pkg-session-usage','pkg-remaining','pkg-expiry-upcoming']],['Loyalty',['aut-membership','aut-loyalty']]]],
 ['payments','Payments',[['Payments',['fin-payment-method','fin-collection','sal-partial','sal-refund']]]]];
// pages that are reports but live on their own screen
const LINKS:Record<string,{title:string;desc:string;href:string;perm:string;isNew?:boolean}>={
 'big-spenders':{title:'Big Spenders',desc:'Who spent the most — by client, service, category, employee, payment method or location.',href:'/analytics/big-spenders',perm:'invoices',isNew:true},
 'end-of-day':{title:'End of Day',desc:'The day closed out: takings by method, cash register, corrections and no-shows.',href:'/eod/report',perm:'invoices',isNew:true}};
// plain-English descriptions for reports that do not carry their own
const DESC:Record<string,string>={
 'apt-cancelled':'Cancelled appointments by reason, staff and lead time.','apt-noshow':"Clients who didn't turn up — frequency, value lost, and patterns.",'apt-completed':'Visits that were completed, by doctor and service.','apt-utilization':'How much of the bookable time was used, by doctor and day.',
 'apt-source':'Bookings by where they came from — website, phone, walk-in, social.','apt-daily':'Every appointment day by day, with status counts.','apt-monthly':'Appointments month by month, so you can spot busy and quiet periods.','apt-doctor':'Appointments split by doctor for the period.','apt-service':'Appointments split by service for the period.','doc-appointments':"Each doctor's booked, completed and cancelled appointments.",
 'lead-to-appointment':'Leads that went on to book an appointment, with the time it took.',
 'cus-new':'Clients who joined in the period and where they came from.','cus-vip':'Your highest-value clients and what they buy.','cus-clv':'What each client has spent with the clinic over time.','cus-revenue':'Revenue per client for the period.','cus-retention':'How many clients came back, and how often.','cus-referral':'Clients who came through a referral, and who referred them.',
 'sal-daily':'Sales day by day, so you can spot busy and quiet periods.','sal-monthly':'Sales month by month with totals and growth.','sal-unpaid':'Invoices still waiting for payment, oldest first.','sal-partial':'Invoices that are partly paid and what is still owed.','sal-discount':'Discounts given — how much, on what and by whom.','sal-refund':'Refunds issued, with the reason and method.',
 'fin-payment-method':'Money taken by method — cash, card, bKash, Nagad, bank transfer.','fin-collection':'Payments collected in the period, by day and staff member.','fin-income-monthly':'Income month by month.','fin-doctor-commission':'Commission earned by each doctor for the period.',
 'exec-revenue':'Total revenue for the period, with the split by source.','exec-monthly-growth':'Month-on-month growth in revenue and clients.','exec-top-services':'The services that earn the most.',
 'lead-new':'New leads in the period and where they came from.','lead-source':'Leads by source, with conversion to appointments and sales.','lead-status':'Where every lead stands right now.','lead-pipeline':'Leads at each pipeline stage, with value.','lead-employee':'Leads handled by each team member and how they ended.','lead-followup-overdue':'Follow-ups that are past due, oldest first.','lead-conversion-rate':'The share of leads that became paying clients.','lead-lost':'Leads marked lost, with the reason.',
 'pkg-total-sales':'All package sales for the period.','pkg-wise-sales':'Sales split by package.','pkg-active':'Packages clients are still using.','pkg-expired':'Packages that ran out before all sessions were used.','pkg-session-usage':'Sessions used from each package.','pkg-remaining':'Sessions clients still have left.',
 'aut-membership':'Members, their tier and when they renew.','aut-loyalty':'Loyalty points earned and redeemed.',
 'pat-total':'All patients with their visit count.','pat-new-returning':'New patients compared with returning ones.','pat-sessions':'Treatment sessions done in the period.','pat-completion':'Treatment plans finished and still in progress.','pat-prescriptions':'Prescriptions written, by doctor.','pat-followup':'Patients due for a follow-up.','pat-doctor-treatment':'Treatments split by doctor.',
 'inv-stock':'What is on the shelf right now.','inv-low':'Products at or below their reorder level.','inv-valuation':'What the stock on hand is worth.','inv-movement':'Stock in and out for the period.','inv-expired':'Batches that are past their expiry date.','pur-supplier':'Purchases split by supplier.','pur-pending':'Purchase orders not yet received.','pur-received':'Deliveries received in the period.','pur-outstanding-due':'What is still owed to suppliers.',
 'svc-revenue':'Revenue split by service.','svc-popular':'The services booked most often.','svc-least':'The services booked least often.','svc-profitability':'Revenue against cost for each service.','svc-discount':'Discounts given on each service.','fin-due':'Clients who still owe money, and how much.','doc-performance':"Each doctor's appointments, revenue and completion rate.",'doc-revenue':'Revenue earned by each doctor.'};
const FEATURED=['exec-overall','sal-daily','fin-payment-method','apt-daily','cus-new','pkg-active','sal-unpaid'];
export async function overview(actor:Actor){
 const cats=await catalog(actor.role);const std=new Map(cats.flatMap(c=>c.reports).map(r=>[r.key,r]));
 const reports:{ref:string;key:string;title:string;desc:string;cat:string;catLabel:string;section:string;href?:string;isNew?:boolean}[]=[];const placed=new Set<string>();
 for(const [ck,cl,secs] of HUB)for(const [sec,keys] of secs)for(const k of keys){
  if(k.startsWith('link:')){const l=LINKS[k.slice(5)];if(l&&await can(actor.role,l.perm,'view'))reports.push({ref:`std:${k}`,key:k,title:l.title,desc:l.desc,cat:ck,catLabel:cl,section:sec,href:l.href,isNew:l.isNew});continue;}
  const r=std.get(k);if(!r||placed.has(k))continue;placed.add(k);reports.push({ref:`std:${k}`,key:k,title:r.title,desc:r.desc||DESC[k]||'',cat:ck,catLabel:cl,section:sec});}
 // anything in the catalogue that the hub does not place yet still shows, under Business
 for(const [k,r] of std)if(!placed.has(k))reports.push({ref:`std:${k}`,key:k,title:r.title,desc:r.desc||DESC[k]||'',cat:'business',catLabel:'Business',section:'More reports'});
 const keys=new Set(reports.map(r=>r.key));
 const custom=(await loadAll(CUSTOM,actor)).filter(r=>r.status==='active');
 const view=(r:Row)=>({ref:`custom:${r.id}`,id:r.id,title:r.payload.name,desc:r.payload.description||'',source:r.payload.source,owner:r.payload.ownerName||'',share:r.payload.share,mine:r.payload.owner===me(actor),updatedAt:r.updated_at,spec:{source:r.payload.source,fields:r.payload.fields,filters:r.payload.filters,range:r.payload.range}});
 const mine=custom.filter(r=>r.payload.owner===me(actor)).map(view);
 const srcs=await sources(actor);const canSee=new Set(srcs.map(s=>s.key));
 // a colleague's report only shows if this role may read its source
 const shared=custom.filter(r=>r.payload.owner!==me(actor)&&r.payload.share==='everyone'&&canSee.has(r.payload.source)).map(view);
 const visible=new Set([...reports.map(r=>r.ref),...mine.map(r=>r.ref),...shared.map(r=>r.ref)]);
 const favs=mineOnly(await loadAll(FAV,actor),actor).map(r=>String(r.payload.report)).filter(x=>visible.has(x));
 const folders=mineOnly(await loadAll(FOLDER,actor),actor).sort((a,b)=>a.created_at.localeCompare(b.created_at)).map(r=>({id:r.id,name:r.payload.name,items:(r.payload.items||[]).filter((x:string)=>visible.has(x))}));
 const exports=mineOnly(await loadAll(EXPORT,actor),actor).slice(0,100).map(r=>({id:r.id,report:r.payload.report,title:r.payload.title,format:r.payload.format,rows:r.payload.rows,at:r.created_at}));
 const recent=mineOnly(await loadAll(VIEWS,actor),actor).sort((a,b)=>String(b.payload.at).localeCompare(String(a.payload.at))).map(r=>String(r.payload.report)).filter(x=>visible.has(x)).slice(0,6);
 return {categories:HUB.map(([k,l])=>({key:k,label:l,count:reports.filter(r=>r.cat===k).length})),reports,recent,featured:FEATURED.filter(k=>keys.has(k)).map(k=>`std:${k}`),mine,shared,favourites:favs,folders,exports,sources:srcs};
}

async function checkRef(ref:string,actor:Actor){
 const [t,id]=String(ref||'').split(':');
 if(t==='std'&&id==='link'){const l=LINKS[String(ref).split(':')[2]||''];if(!l||!(await can(actor.role,l.perm,'view')))throw new HttpError(404,'Report not found');return;}
 if(t==='std'){const ok=(await catalog(actor.role)).some(c=>c.reports.some(r=>r.key===id));if(!ok)throw new HttpError(404,'Report not found');return;}
 if(t==='custom'){const r=await loadOne(CUSTOM,id,actor);if(!r||(await folderOnly(actor.role))||r.status!=='active'||(r.payload.owner!==me(actor)&&(r.payload.share!=='everyone'||!(await can(actor.role,r.payload.source,'view')))))throw new HttpError(404,'Report not found');return;}
 throw new HttpError(400,'Unknown report');
}
export async function toggleFavourite(actor:Actor,ref:string){
 await checkRef(ref,actor);
 const hit=mineOnly(await loadAll(FAV,actor),actor).find(r=>r.payload.report===ref);
 if(hit){await removeRow(hit);return {favourite:false};}
 await insertRow(FAV,{owner:me(actor),report:ref},'active',actor);return {favourite:true};
}
async function ownFolder(actor:Actor,id:string){const f=await loadOne(FOLDER,id,actor);if(!f||f.payload.owner!==me(actor))throw new HttpError(404,'Folder not found');return f;}
export async function createFolder(actor:Actor,name:string){
 const nm=clip(name,60);if(!nm)throw new HttpError(400,'Give the folder a name.');
 const all=mineOnly(await loadAll(FOLDER,actor),actor);if(all.some(f=>String(f.payload.name).toLowerCase()===nm.toLowerCase()))throw new HttpError(409,`You already have a folder called “${nm}”.`);
 if(all.length>=50)throw new HttpError(400,'You can have up to 50 folders.');
 const f=await insertRow(FOLDER,{owner:me(actor),name:nm,items:[]},'active',actor);return {id:f.id,name:nm,items:[]};
}
export async function renameFolder(actor:Actor,id:string,name:string){
 const f=await ownFolder(actor,id);const nm=clip(name,60);if(!nm)throw new HttpError(400,'Give the folder a name.');
 f.payload.name=nm;await saveRow(f,actor);return {ok:true};
}
export async function deleteFolder(actor:Actor,id:string){await removeRow(await ownFolder(actor,id));return {ok:true};}
export async function folderItem(actor:Actor,id:string,ref:string,add:boolean){
 const f=await ownFolder(actor,id);const items:string[]=Array.isArray(f.payload.items)?f.payload.items:[];
 if(add){await checkRef(ref,actor);if(!items.includes(ref))items.push(ref);}else{const i=items.indexOf(ref);if(i>=0)items.splice(i,1);}
 f.payload.items=items;await saveRow(f,actor);return {items};
}

type Filter={field:string;op:string;value:string};
type Spec={source:string;fields:string[];filters:Filter[];range:{preset?:string;from?:string;to?:string}};
const OPS=['is','is_not','contains','gt','lt','empty','not_empty'];
const iso=(d:Date)=>d.toISOString().slice(0,10);
function rangeOf(r:Spec['range']):[string,string]{
 const to=clinicToday();const back=(n:number)=>iso(new Date(Date.parse(to+'T00:00:00Z')-n*864e5));
 switch(r?.preset){case 'today':return [to,to];case '7d':return [back(7),to];case '30d':return [back(30),to];case '90d':return [back(90),to];case 'month':return [to.slice(0,8)+'01',to];case 'year':return [to.slice(0,5)+'01-01',to];case 'all':return ['',''];}
 const ok=(s?:string)=>/^\d{4}-\d{2}-\d{2}$/.test(String(s||''));
 if(ok(r?.from)||ok(r?.to)){if(ok(r.from)&&ok(r.to)&&r.from!>r.to!)throw new HttpError(400,'“From” date is after “To” date');return [ok(r.from)?r.from!:'',ok(r.to)?r.to!:''];}
 return [back(90),to];
}
function clean(spec:any):Spec{
 const source=String(spec?.source||'');if(!SOURCES.some(s=>s[0]===source))throw new HttpError(400,'Choose a source.');
 const allowed=new Map(fieldsOf(source).map(f=>[f.key,f]));
 const fields=([...new Set((Array.isArray(spec?.fields)?spec.fields:[]).map(String))] as string[]).filter(k=>allowed.has(k)).slice(0,20);
 if(!fields.length)throw new HttpError(400,'Add at least one field.');
 const filters=(Array.isArray(spec?.filters)?spec.filters:[]).slice(0,10).map((f:any)=>({field:String(f?.field||''),op:String(f?.op||'is'),value:clip(f?.value,200)})).filter((f:Filter)=>allowed.has(f.field)&&OPS.includes(f.op));
 const r=spec?.range||{};return {source,fields,filters,range:{preset:r.preset?String(r.preset):undefined,from:r.from?String(r.from):undefined,to:r.to?String(r.to):undefined}};
}
const valOf=(r:Row,k:string)=>k==='status'?r.status:k==='created_at'?clinicDay(r.created_at):r.payload[k];
const text=(v:any)=>Array.isArray(v)?v.join(', '):typeof v==='boolean'?(v?'Yes':'No'):String(v??'');
function test(r:Row,f:Filter){
 const v=valOf(r,f.field);const s=text(v).trim().toLowerCase();const w=f.value.trim().toLowerCase();
 switch(f.op){case 'is':return s===w;case 'is_not':return s!==w;case 'contains':return s.includes(w);
  case 'gt':{const a=Number(v),b=Number(f.value);return Number.isFinite(a)&&Number.isFinite(b)&&String(v)!==''?a>b:s>w;}
  case 'lt':{const a=Number(v),b=Number(f.value);return Number.isFinite(a)&&Number.isFinite(b)&&String(v)!==''?a<b:s<w;}
  case 'empty':return s==='';case 'not_empty':return s!=='';}
 return true;
}
export async function runCustom(actor:Actor,raw:any){
 const spec=clean(raw);if((await folderOnly(actor.role))||!(await can(actor.role,spec.source,'view')))throw new HttpError(403,'Your role cannot see this source.');
 const [from,to]=rangeOf(spec.range);const day=DATE[spec.source]||((r:Row)=>clinicDay(r.created_at));
 const defs=new Map(fieldsOf(spec.source).map(f=>[f.key,f]));
 const rows=(await loadAll(spec.source,actor)).filter(r=>r.status!=='archived').filter(r=>{const d=day(r);return (!from||d>=from)&&(!to||d<=to);}).filter(r=>spec.filters.every(f=>test(r,f)));
 const columns=spec.fields.map(k=>({key:k,label:defs.get(k)!.label,type:defs.get(k)!.type}));
 const out=rows.slice(0,5000).map(r=>Object.fromEntries(spec.fields.map(k=>{const v=valOf(r,k);return [k,Array.isArray(v)?v.join(', '):v??''];})));
 const summary=[{label:'Rows',value:rows.length,type:'num'},...columns.filter(c=>c.type==='money').map(c=>({label:/^total/i.test(c.label)?c.label:`Total ${c.label.toLowerCase()}`,value:Math.round(rows.reduce((s,r)=>s+(Number(valOf(r,c.key))||0),0)*100)/100,type:'money'}))];
 return {spec,from,to,columns,rows:out,rowCount:rows.length,truncated:rows.length>out.length,summary};
}
export async function saveCustom(actor:Actor,body:any,id?:string){
 const spec=clean(body?.spec);const name=clip(body?.name,80);if(!name)throw new HttpError(400,'Give the report a name.');
 const share=body?.share==='everyone'?'everyone':'me';const description=clip(body?.description,240);
 if(id){const r=await loadOne(CUSTOM,id,actor);if(!r||r.payload.owner!==me(actor)||r.status!=='active')throw new HttpError(404,'Report not found');
  r.payload={...r.payload,name,description,share,...spec};await saveRow(r,actor);return {id:r.id};}
 const r=await insertRow(CUSTOM,{owner:me(actor),ownerName:actor.name||actor.email||'',name,description,share,...spec},'active',actor);return {id:r.id};
}
export async function deleteCustom(actor:Actor,id:string){
 const r=await loadOne(CUSTOM,id,actor);if(!r||r.payload.owner!==me(actor))throw new HttpError(404,'Report not found');
 r.status='archived';await saveRow(r,actor);
 for(const f of mineOnly(await loadAll(FOLDER,actor),actor)){const items=(f.payload.items||[]).filter((x:string)=>x!==`custom:${id}`);if(items.length!==(f.payload.items||[]).length){f.payload.items=items;await saveRow(f,actor);}}
 for(const v of (await loadAll(FAV,actor)).filter(x=>x.payload.report===`custom:${id}`))await removeRow(v);
 return {ok:true};
}
// remember which reports someone opened, newest first, for "Recently viewed"
export async function logView(actor:Actor,ref:string){
 await checkRef(ref,actor);const at=new Date().toISOString();
 const mine=mineOnly(await loadAll(VIEWS,actor),actor);const hit=mine.find(r=>r.payload.report===ref);
 if(hit){hit.payload.at=at;await saveRow(hit,actor);}else await insertRow(VIEWS,{owner:me(actor),report:ref,at},'active',actor);
 // keep only the latest 20 per person
 for(const old of mine.filter(r=>r!==hit).sort((a,b)=>String(b.payload.at).localeCompare(String(a.payload.at))).slice(19))await removeRow(old);
 return {ok:true};
}
export async function logExport(actor:Actor,body:any){
 const ref=String(body?.report||'');await checkRef(ref,actor);
 const format=['csv','excel','pdf','print'].includes(body?.format)?body.format:'csv';
 await insertRow(EXPORT,{owner:me(actor),report:ref,title:clip(body?.title,120),format,rows:Math.max(0,Math.floor(Number(body?.rows)||0))},'active',actor);
 return {ok:true};
}

// Leads list: who leads can be given to, and the services / campaigns used for filtering
import {agentLoads} from './hooks.service';
export async function leadsMeta(actor:Actor){
 if(!(await can(actor.role,'leads','view')))throw new HttpError(403,'Your role cannot see leads.');
 const leads=(await loadAll('leads',actor)).filter(r=>r.status!=='archived');
 // the signed-in user can take leads themself when they may add or assign them, so they are in the list too
 const self=actor.name&&((await can(actor.role,'leads','create'))||(await can(actor.role,'leads','edit')))?[String(actor.name)]:[];
 const owners=[...new Set([...(await agentLoads()).map(a=>a.name),...leads.map(l=>String(l.payload.owner||'')),...self].filter(Boolean))].sort();
 const services=(await loadAll('services',actor)).filter(s=>s.status==='active').map(s=>String(s.payload.name||'')).filter(Boolean).sort();
 const campaigns=[...new Set(leads.map(l=>String(l.payload.campaign||'')).filter(Boolean))].sort();
 return {owners,services,campaigns,canAssign:await can(actor.role,'leads','edit'),canCreate:await can(actor.role,'leads','create'),canExport:await can(actor.role,'leads','export')};
}
