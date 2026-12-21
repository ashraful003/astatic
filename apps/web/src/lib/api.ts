const CONFIGURED=process.env.NEXT_PUBLIC_API_URL||'http://localhost:4000/api';
const LOOPBACK=['localhost','127.0.0.1'];
export function apiBase(){
 if(typeof window==='undefined')return CONFIGURED;
 try{const u=new URL(CONFIGURED);if(LOOPBACK.includes(u.hostname)&&LOOPBACK.includes(window.location.hostname)&&u.hostname!==window.location.hostname){u.hostname=window.location.hostname;return u.toString().replace(/\/$/,'');}}catch{}
 return CONFIGURED;
}
export class ApiError extends Error{data:any;status:number;constructor(m:string,status:number,data:any){super(m);this.data=data;this.status=status;}}
const inflight=new Map<string,Promise<any>>();const recent=new Map<string,{at:number;body:any}>();
/** other data has come in (sync): do not show the last answers again */
export const forgetRecent=()=>recent.clear();
// every change carries its own number. When the answer is lost, the same change is asked for again with the same number,
// and the server gives the first answer instead of doing it twice
const newId=()=>{try{return crypto.randomUUID();}catch{const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;}};
const wait=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const copy=(b:any)=>b===undefined||b===null?b:typeof structuredClone==='function'?structuredClone(b):JSON.parse(JSON.stringify(b));
// pages, the header and the bell ask for the same data at the same moment: send it once
export function api<T=any>(path:string,options:RequestInit={}):Promise<T>{
 const method=String(options.method||'GET').toUpperCase();
 if(method!=='GET')recent.clear();
 if(method!=='GET'||options.signal)return request<T>(path,options);
 const hit=recent.get(path);if(hit&&Date.now()-hit.at<3000)return Promise.resolve(copy(hit.body));
 const live=inflight.get(path);if(live)return live.then(copy);
 const p=request<T>(path,options).then(b=>{recent.set(path,{at:Date.now(),body:b});return b;}).finally(()=>{inflight.delete(path);});
 inflight.set(path,p);return p.then(copy);
}
async function request<T=any>(path:string,options:RequestInit={}):Promise<T>{
 const headers:Record<string,string>={'Content-Type':'application/json','X-Requested-With':'revere',...(options.headers as any||{})};
 const change=!['GET','HEAD'].includes(String(options.method||'GET').toUpperCase());if(change&&!headers['X-Request-Id'])headers['X-Request-Id']=newId();
 const send=()=>fetch(`${apiBase()}${path}`,{...options,headers,credentials:'include',cache:'no-store'});
 let response:Response;
 try{response=await send().catch(async e=>{if(!change||options.signal?.aborted||path.startsWith('/auth/login'))throw e;
  for(const ms of [600,1500,3000]){await wait(ms);try{return await send();}catch{}}throw e;});}
 catch{if(typeof window!=='undefined')window.dispatchEvent(new Event('revere:offline'));throw new Error('Cannot reach the server. Please check your connection — we will keep trying.');}
 if(response.status===401&&!path.startsWith('/auth/login')&&!path.startsWith('/auth/me')&&typeof window!=='undefined'&&!location.pathname.startsWith('/login')){
  const still=await fetch(`${apiBase()}/auth/me`,{credentials:'include',headers:{'X-Requested-With':'revere'},cache:'no-store'}).then(r=>r.ok).catch(()=>true);
  if(!still)location.href='/login';
 }
 if(response.status===503&&typeof window!=='undefined')window.dispatchEvent(new Event('revere:offline'));
 if(response.status===204)return undefined as T;
 const body=await response.json().catch(()=>({message:'Unexpected server response'}));
 if(response.status===403&&(body.mustChangePassword||body.mfaSetupRequired)&&typeof window!=='undefined')window.dispatchEvent(new Event('revere:gate'));
 if(change&&response.ok&&typeof window!=='undefined'&&!path.startsWith('/sync'))window.dispatchEvent(new Event('revere:saved'));
 if(!response.ok)throw new ApiError(body.message||`Request failed (${response.status})`,response.status,body);
 return body as T;
}
