// Stock → Warehouse: which branch holds the stock and which branches it supplies. Stored in settings under "stock.warehouse".
import {Actor} from './store';
import {HttpError} from './record.service';
import {sys,find,findAll,patchRow} from './hooks.service';
import {can} from './permissions';

export type Warehouse={location:string;supplies:string[]};
const KEY='stock.warehouse';
const row=()=>find('settings',r=>r.payload.key===KEY&&r.status!=='archived');
const branchNames=async()=>(await findAll('branches',r=>r.status!=='archived')).map(r=>String(r.payload.name));

export async function getWarehouse(actor:Actor){
 const r=await row();let v:Warehouse={location:'',supplies:[]};
 if(r)try{const x=JSON.parse(String(r.payload.value||'{}'));v={location:String(x.location||''),supplies:Array.isArray(x.supplies)?x.supplies.map(String):[]};}catch{}
 return {...v,branches:await branchNames(),canEdit:await can(actor.role,'settings','edit')};
}
export async function saveWarehouse(input:any,actor:Actor){
 if(!(await can(actor.role,'settings','edit')))throw new HttpError(403,'Only people who can change settings can set the warehouse.');
 const names=await branchNames();const location=String(input.location||'').trim();
 if(location&&!names.includes(location))throw new HttpError(400,'Pick a warehouse location from your branches.');
 const supplies=[...new Set<string>((Array.isArray(input.supplies)?input.supplies:[]).map(String))].filter(n=>names.includes(n)&&n!==location);
 if(location&&!supplies.length)throw new HttpError(400,'Pick at least one location the warehouse supplies.');
 const value=JSON.stringify({location,supplies});const r=await row();
 if(r)await patchRow(r,{value},actor,['Warehouse changed',location||'none']);
 else await sys('settings',{key:KEY,value,group:'lists',description:'Stock warehouse: the location that holds stock and the locations it supplies'},'active',actor);
 return getWarehouse(actor);
}
