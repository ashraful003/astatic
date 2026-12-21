// Talking to the host server from a device: one place that knows the address, the device's own key, how long to wait, and
// how to tell "this computer has no internet" from "the host server is down".
import os from 'os';
import {gzipSync} from 'zlib';
import {state,getSecret} from './state';

export const PROTOCOL=1;
export type Reason='internet'|'server'|'refused'|'version';
export class LinkError extends Error{constructor(public reason:Reason,message:string,public status=0,public body:any=null){super(message);}}

let token='';
export const forgetToken=()=>{token='';};
const NO_NET=new Set(['ENOTFOUND','EAI_AGAIN','ENETUNREACH','ENETDOWN','EADDRNOTAVAIL','EHOSTUNREACH','ENONET']);
const hasNetwork=()=>Object.values(os.networkInterfaces()).flat().some(i=>i&&!i.internal&&!String(i.address).startsWith('169.254.')&&!String(i.address).startsWith('fe80'));
const localHost=(url:string)=>/^https?:\/\/(localhost|127\.|\[::1\])/i.test(url);

export type CallOptions={method?:string;json?:any;bytes?:Buffer;timeout?:number;raw?:boolean;base?:string;anonymous?:boolean};
export async function call(path:string,o:CallOptions={}):Promise<any>{
 const base=o.base||state.hostUrl;if(!base)throw new LinkError('server','No host server is set.');
 if(!o.anonymous&&!token)token=await getSecret('device_token');
 const headers:Record<string,string>={'X-Sync-Protocol':String(PROTOCOL)};if(!o.anonymous)headers.Authorization=`Device ${state.deviceId}.${token}`;
 let body:any;
 if(o.bytes){body=o.bytes;headers['Content-Type']='application/octet-stream';}
 else if(o.json!==undefined){const s=JSON.stringify(o.json);headers['Content-Type']='application/json';if(s.length>2000){body=gzipSync(s);headers['Content-Encoding']='gzip';}else body=s;}
 let res:Response;
 try{res=await fetch(`${base}/api/sync${path}`,{method:o.method||(body===undefined?'GET':'POST'),headers,body,signal:AbortSignal.timeout(o.timeout||20_000),redirect:'error'});}
 catch(e:any){const code=String(e?.cause?.code||e?.code||e?.cause?.errors?.[0]?.code||'');
  const net=!localHost(base)&&(NO_NET.has(code)||!hasNetwork());
  throw new LinkError(net?'internet':'server',net?'No internet connection.':e?.name==='TimeoutError'?'The host server did not answer in time.':code==='ECONNREFUSED'?'The host server is not running.':`The host server cannot be reached${code?` (${code})`:''}.`);}
 if(res.ok){if(o.raw)return Buffer.from(await res.arrayBuffer().catch(()=>{throw new LinkError('server','The connection to the host server was cut.');}));
  return res.json().catch(()=>{throw new LinkError('server','The connection to the host server was cut, or something else is running at its address.');});}
 const b:any=await res.json().catch(()=>null);const msg=String(b?.message||`The host server answered ${res.status}.`);
 if(res.status===401||b?.removed)throw new LinkError('refused',msg,res.status,b);
 if(res.status===426)throw new LinkError('version',msg,res.status,b);
 throw new LinkError('server',msg,res.status,b);
}

const PRIVATE=/^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[::1\]|[a-z0-9-]+|[a-z0-9-]+\.(local|lan|home|test))$/i;
/** the host's address as typed, made complete. Plain http is only for this computer and the clinic's own network */
export function hostAddress(v:any):string{
 let s=String(v||'').trim().replace(/\/+$/,'').replace(/\/api$/,'');if(!s)throw Object.assign(new Error('Enter the address of the host server.'),{status:400});
 const bare=s.replace(/^https?:\/\//i,'').split(/[/:]/)[0];
 if(!/^https?:\/\//i.test(s))s=`${PRIVATE.test(bare)?'http':'https'}://${s}`;
 let u:URL;try{u=new URL(s);}catch{throw Object.assign(new Error('That is not a valid address.'),{status:400});}
 if(u.username||u.password)throw Object.assign(new Error('Leave the user name and password out of the address.'),{status:400});
 if(u.protocol!=='https:'&&!PRIVATE.test(u.hostname))throw Object.assign(new Error('The host server must use https:// (patient data may not travel unprotected over the internet).'),{status:400});
 return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/,'')}`;
}
