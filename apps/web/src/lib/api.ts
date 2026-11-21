const CONFIGURED=process.env.NEXT_PUBLIC_API_URL||'http://localhost:4000/api';
const LOOPBACK=['localhost','127.0.0.1'];
export function apiBase(){
 if(typeof window==='undefined')return CONFIGURED;
 try{const u=new URL(CONFIGURED);if(LOOPBACK.includes(u.hostname)&&LOOPBACK.includes(window.location.hostname)&&u.hostname!==window.location.hostname){u.hostname=window.location.hostname;return u.toString().replace(/\/$/,'');}}catch{}
 return CONFIGURED;
}
export class ApiError extends Error{data:any;status:number;constructor(m:string,status:number,data:any){super(m);this.data=data;this.status=status;}}
export async function api<T=any>(path:string,options:RequestInit={}):Promise<T>{
 const headers:Record<string,string>={'Content-Type':'application/json','X-Requested-With':'revere',...(options.headers as any||{})};
 let response:Response;
 try{response=await fetch(`${apiBase()}${path}`,{...options,headers,credentials:'include',cache:'no-store'});}
 catch{if(typeof window!=='undefined')window.dispatchEvent(new Event('revere:offline'));throw new Error('Cannot reach the server. Please check your connection — we will keep trying.');}
 if(response.status===401&&!path.startsWith('/auth/login')&&!path.startsWith('/auth/me')&&typeof window!=='undefined'&&!location.pathname.startsWith('/login')){
  const still=await fetch(`${apiBase()}/auth/me`,{credentials:'include',headers:{'X-Requested-With':'revere'},cache:'no-store'}).then(r=>r.ok).catch(()=>true);
  if(!still)location.href='/login';
 }
 if(response.status===503&&typeof window!=='undefined')window.dispatchEvent(new Event('revere:offline'));
 if(response.status===204)return undefined as T;
 const body=await response.json().catch(()=>({message:'Unexpected server response'}));
 if(response.status===403&&(body.mustChangePassword||body.mfaSetupRequired)&&typeof window!=='undefined')window.dispatchEvent(new Event('revere:gate'));
 if(!response.ok)throw new ApiError(body.message||`Request failed (${response.status})`,response.status,body);
 return body as T;
}
