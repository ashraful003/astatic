const API=process.env.NEXT_PUBLIC_API_URL||'http://localhost:4000/api';
// The session lives in an httpOnly cookie set by the server: scripts on the page (and so any injected script) cannot read or steal it.
export class ApiError extends Error{data:any;status:number;constructor(m:string,status:number,data:any){super(m);this.data=data;this.status=status;}}
export async function api<T=any>(path:string,options:RequestInit={}):Promise<T>{
 const headers:Record<string,string>={'Content-Type':'application/json','X-Requested-With':'revere',...(options.headers as any||{})};
 let response:Response;
 try{response=await fetch(`${API}${path}`,{...options,headers,credentials:'include',cache:'no-store'});}
 catch{if(typeof window!=='undefined')window.dispatchEvent(new Event('revere:offline'));throw new Error('Cannot reach the server. Please check your connection — we will keep trying.');}
 // a switched-off, expired or signed-out login goes back to the sign-in page instead of showing errors everywhere
 // (a request that was already in flight when the password changed also gets a 401: only leave the page if the session is really gone)
 if(response.status===401&&!path.startsWith('/auth/login')&&!path.startsWith('/auth/me')&&typeof window!=='undefined'&&!location.pathname.startsWith('/login')){
  const still=await fetch(`${API}/auth/me`,{credentials:'include',headers:{'X-Requested-With':'revere'},cache:'no-store'}).then(r=>r.ok).catch(()=>true);
  if(!still)location.href='/login';
 }
 if(response.status===204)return undefined as T;
 const body=await response.json().catch(()=>({message:'Unexpected server response'}));
 if(response.status===403&&(body.mustChangePassword||body.mfaSetupRequired)&&typeof window!=='undefined')window.dispatchEvent(new Event('revere:gate'));
 if(!response.ok)throw new ApiError(body.message||`Request failed (${response.status})`,response.status,body);
 return body as T;
}
