// Stock transfers with several products: draft, send (stock leaves the source), receive in parts, delete (unreceived stock goes back).
import {Actor,Row,loadOne} from './store';
import {HttpError,createRecord,money,nowIso} from './record.service';
import {find,findAll,patchRow,sys} from './hooks.service';
import {stockMove} from './action.service';

type Line={product:string;sku?:string;quantity:number;received:number;unitCost?:number};
const lc=(v:any)=>String(v??'').trim().toLowerCase();
const same=(a:any,b:any)=>lc(a)!==''&&lc(a)===lc(b);
const who=(a:Actor)=>a.email||a.id;
const MAIN='Revere Main Branch';
const atBranch=(p:Row,branch:string)=>same(p.payload.location||MAIN,branch);

export const linesOf=(r:Row):Line[]=>Array.isArray(r.payload.lines)&&r.payload.lines.length?r.payload.lines.map((l:any)=>({product:String(l.product),sku:l.sku,quantity:Number(l.quantity)||0,received:Number(l.received)||0,unitCost:Number(l.unitCost)||0}))
 :[{product:String(r.payload.product||''),quantity:Number(r.payload.quantity)||0,received:Number(r.payload.received)||0}];

async function sourceProduct(name:string,branch:string){
 return await find('products',r=>r.status!=='archived'&&(same(r.payload.name,name)||same(r.payload.sku,name))&&atBranch(r,branch))
  ||await find('products',r=>r.status!=='archived'&&(same(r.payload.name,name)||same(r.payload.sku,name)));
}
async function destProduct(src:Row,branch:string,actor:Actor){
 let dest=await find('products',r=>r.id!==src.id&&r.status!=='archived'&&same(r.payload.sku,src.payload.sku)&&atBranch(r,branch));
 if(!dest&&atBranch(src,branch))dest=src;
 if(!dest){const p:any={...src.payload};delete p.activity;p.quantity=0;p.location=branch;dest=await sys('products',p,'active',actor);}
 return dest;
}
function summary(lines:Line[]){
 const first=lines[0]?.product||'';
 return {product:lines.length>1?`${first} +${lines.length-1} more`:first,quantity:lines.reduce((s,l)=>s+l.quantity,0),received:lines.reduce((s,l)=>s+l.received,0)};
}

async function cleanLines(raw:any,from:string){
 if(!Array.isArray(raw)||!raw.length)throw new HttpError(400,'Add at least one product to the transfer.');
 const out:Line[]=[];
 for(const l of raw){
  const q=Math.floor(Number(l?.quantity));if(!(q>0))continue;
  const prod=await sourceProduct(String(l.product||''),from);if(!prod)throw new HttpError(404,`"${l.product}" is not in your inventory.`);
  const have=Number(prod.payload.quantity||0);if(q>have)throw new HttpError(409,`Only ${have} of ${prod.payload.name} in stock at ${from}.`);
  const dup=out.find(x=>same(x.product,prod.payload.name));if(dup){dup.quantity+=q;continue;}
  out.push({product:String(prod.payload.name),sku:prod.payload.sku,quantity:q,received:0,unitCost:Number(prod.payload.unitCost)||0});
 }
 if(!out.length)throw new HttpError(400,'Enter how many units to send for at least one product.');
 return out;
}

async function send(rec:Row,actor:Actor){
 const lines=linesOf(rec);
 for(const l of lines){const prod=await sourceProduct(l.product,rec.payload.fromBranch);if(!prod)throw new HttpError(404,`"${l.product}" is not in your inventory.`);
  await stockMove(prod,'transfer_out',-l.quantity,`To ${rec.payload.toBranch}`,rec.payload.transferNo,actor);}
 return patchRow(rec,{},actor,['Sent',`${summary(lines).quantity} units to ${rec.payload.toBranch}`],'dispatched');
}

export async function saveTransfer(actor:Actor,id:string|null,body:any){
 const from=String(body.fromBranch||'').trim();const to=String(body.toBranch||'').trim();
 if(!from)throw new HttpError(400,'Choose where the stock is coming from.');
 if(!to)throw new HttpError(400,'Choose where the stock is going.');
 if(same(from,to))throw new HttpError(400,'Choose a different location to send the stock to.');
 const lines=await cleanLines(body.lines,from);
 const value=money(lines.reduce((s,l)=>s+l.quantity*(l.unitCost||0),0));
 const patch={fromBranch:from,toBranch:to,lines,value,estArrival:String(body.estArrival||'').slice(0,10),notes:String(body.notes||'').slice(0,2000),...summary(lines)};
 let rec:Row;
 if(id){
  const old=await loadOne('transfers',id,actor);if(!old)throw new HttpError(404,'Transfer not found');
  if(old.status!=='draft')throw new HttpError(409,'Only a draft transfer can be changed. Receive or delete it instead.');
  rec=await patchRow(old,patch,actor,['Edited','']);
 }else rec=await createRecord('transfers',{...patch,requestedBy:who(actor)},actor,{system:true});
 if(!body.draft)rec=await send(rec,actor);
 return rec;
}

export async function receiveTransfer(actor:Actor,id:string,body:any){
 let rec=await loadOne('transfers',id,actor);if(!rec)throw new HttpError(404,'Transfer not found');
 if(['draft','received','cancelled','archived'].includes(rec.status))throw new HttpError(409,`This transfer is ${rec.status} and cannot be received.`);
 if(['requested','approved'].includes(rec.status))rec=await send(rec,actor);
 const lines=linesOf(rec);const input:any[]=Array.isArray(body.lines)?body.lines:[];
 let got=0;
 for(const l of lines){
  const want=input.find(x=>same(x.product,l.product));const q=Math.floor(Number(want?.received??(l.quantity-l.received)));
  if(!(q>0))continue;
  if(q>l.quantity-l.received)throw new HttpError(400,`Only ${l.quantity-l.received} of ${l.product} are still on the way.`);
  const src=await sourceProduct(l.product,rec.payload.fromBranch);if(!src)throw new HttpError(404,`"${l.product}" is not in your inventory.`);
  const dest=await destProduct(src,rec.payload.toBranch,actor);
  await stockMove(dest,'transfer_in',q,`From ${rec.payload.fromBranch}`,rec.payload.transferNo,actor);
  l.received+=q;got+=q;
 }
 if(!got)throw new HttpError(400,'Enter how many units arrived.');
 const done=lines.every(l=>l.received>=l.quantity);
 return patchRow(rec,{lines,...summary(lines),receivedBy:who(actor),receivedAt:nowIso()},actor,['Received',`${got} units at ${rec.payload.toBranch}`],done?'received':'variance');
}

export async function deleteTransfer(actor:Actor,id:string){
 const rec=await loadOne('transfers',id,actor);if(!rec)throw new HttpError(404,'Transfer not found');
 if(rec.status==='received')throw new HttpError(409,'A received transfer cannot be deleted.');
 if(['dispatched','variance'].includes(rec.status)){
  for(const l of linesOf(rec)){const left=l.quantity-l.received;if(left<=0)continue;
   const src=await sourceProduct(l.product,rec.payload.fromBranch);if(src)await stockMove(src,'transfer_in',left,'Transfer deleted, stock returned',rec.payload.transferNo,actor);}
 }
 return patchRow(rec,{},actor,['Deleted','Unreceived stock returned to the source'],'archived');
}

export async function branchStock(){
 const prods=await findAll('products',r=>r.status!=='archived');
 const by:Record<string,number>={};
 for(const p of prods){const b=String(p.payload.location||MAIN);if(Number(p.payload.quantity)>0)by[b]=(by[b]||0)+1;}
 return by;
}

// New order screen: one purchase order per supplier from a single cart.
export async function createOrders(actor:Actor,body:any){
 const orders:any[]=Array.isArray(body.orders)?body.orders:[];
 if(!orders.length)throw new HttpError(400,'Add at least one product to the order.');
 const made:Row[]=[];
 for(const o of orders){
  const lines=(Array.isArray(o.lines)?o.lines:[]).map((l:any)=>({product:String(l.product||'').trim(),quantity:Math.floor(Number(l.quantity)),unitCost:money(Math.max(0,Number(l.unitCost)||0)),received:0})).filter((l:any)=>l.product&&l.quantity>0);
  if(!lines.length)continue;
  for(const l of lines)if(!(await find('products',r=>same(r.payload.name,l.product)||same(r.payload.sku,l.product))))throw new HttpError(404,`"${l.product}" is not in your inventory.`);
  let po=await createRecord('purchaseorders',{supplier:String(o.supplier||'No supplier').trim()||'No supplier',expectedDate:String(o.expectedDate||'').slice(0,10),notes:String(o.notes||'').slice(0,2000)},actor,{system:true});
  po=await patchRow(po,{lines,total:money(lines.reduce((s:number,l:any)=>s+l.quantity*l.unitCost,0))},actor,['Items added',`${lines.length} products`],body.submit?'submitted':undefined);
  made.push(po);
 }
 if(!made.length)throw new HttpError(400,'Enter a quantity for at least one product.');
 return made;
}
