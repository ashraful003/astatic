'use client';
import React,{createContext,useCallback,useContext,useEffect,useState} from 'react';
import {api,ApiError} from '@/lib/api';
export type User={id:string;name:string;email:string;role:string;branchId:string|null;mustChangePassword?:boolean;mfaEnabled?:boolean;mfaSetupRequired?:boolean;preferences?:Record<string,any>};
const C=createContext<{user:User|null;loading:boolean;login:(e:string,p:string,callCenter?:boolean,code?:string)=>Promise<void>;logout:()=>void;refresh:()=>Promise<boolean>;savePrefs:(p:Record<string,any>)=>void}>({user:null,loading:true,login:async()=>{},logout:()=>{},refresh:async()=>true,savePrefs:()=>{}});
export const useAuth=()=>useContext(C);
export function AuthProvider({children}:{children:React.ReactNode}){
 const [user,setUser]=useState<User|null>(null);const [loading,setLoading]=useState(true);
 const refresh=useCallback(async():Promise<boolean>=>{try{const r=await api<{user:User}>('/auth/me');setUser(prev=>JSON.stringify(prev)===JSON.stringify(r.user)?prev:r.user);return true;} // same data = same object, so nothing downstream reloads (a must-change-password user used to loop /modules ↔ /auth/me)
  catch(e){if(e instanceof ApiError&&e.status===401){setUser(null);return true;}return false;}},[]);
 useEffect(()=>{let stop=false,t:any;
  const first=async()=>{if(stop)return;if(await refresh())setLoading(false);else t=setTimeout(first,4000);};first();
  const g=()=>{refresh();};window.addEventListener('revere:gate',g);window.addEventListener('revere:online',g);
  return()=>{stop=true;clearTimeout(t);window.removeEventListener('revere:gate',g);window.removeEventListener('revere:online',g);};},[refresh]);
 async function login(email:string,password:string,callCenter=false,code?:string){const r=await api<{user:User}>('/auth/login',{method:'POST',body:JSON.stringify({email,password,callCenter,code})});setUser(r.user);}
 const savePrefs=useCallback((p:Record<string,any>)=>{setUser(u=>u?{...u,preferences:{...(u.preferences||{}),...p}}:u);api('/auth/preferences',{method:'PUT',body:JSON.stringify(p)}).catch(()=>{refresh();});},[refresh]);
 async function logout(){try{await api('/auth/logout',{method:'POST'});}catch{}setUser(null);window.location.href='/login';}
 return <C.Provider value={{user,loading,login,logout,refresh,savePrefs}}>{children}</C.Provider>;
}
