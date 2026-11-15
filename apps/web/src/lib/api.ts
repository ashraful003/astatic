const API=process.env.NEXT_PUBLIC_API_URL||'http://localhost:4000/api';
export function token(){if(typeof window==='undefined')return '';return localStorage.getItem('revere_token')||'';}
export async function api<T=any>(path:string,options:RequestInit={}):Promise<T>{
 const headers:Record<string,string>={'Content-Type':'application/json',...(options.headers as any||{})};
 const t=token();if(t)headers.Authorization=`Bearer ${t}`;
 let response:Response;
 try{response=await fetch(`${API}${path}`,{...options,headers,cache:'no-store'});}
 catch{if(typeof window!=='undefined')window.dispatchEvent(new Event('revere:offline'));throw new Error('Cannot reach the server. Please check your connection — we will keep trying.');}
 // a switched-off or expired login goes back to the sign-in page instead of showing errors everywhere
 if(response.status===401&&!path.startsWith('/auth/login')&&typeof window!=='undefined'&&!location.pathname.startsWith('/login')){localStorage.removeItem('revere_token');location.href='/login';}
 if(response.status===204)return undefined as T;
 const body=await response.json().catch(()=>({message:'Unexpected server response'}));
 if(!response.ok)throw new Error(body.message||`Request failed (${response.status})`);
 return body as T;
}
