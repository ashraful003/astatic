const API=process.env.NEXT_PUBLIC_API_URL||'http://localhost:4000/api';
export function token(){if(typeof window==='undefined')return '';return localStorage.getItem('revere_token')||'';}
export async function api<T=any>(path:string,options:RequestInit={}):Promise<T>{
 const headers:Record<string,string>={'Content-Type':'application/json',...(options.headers as any||{})};
 const t=token();if(t)headers.Authorization=`Bearer ${t}`;
 const response=await fetch(`${API}${path}`,{...options,headers,cache:'no-store'});
 if(response.status===204)return undefined as T;
 const body=await response.json().catch(()=>({message:'Unexpected server response'}));
 if(!response.ok)throw new Error(body.message||`Request failed (${response.status})`);
 return body as T;
}
