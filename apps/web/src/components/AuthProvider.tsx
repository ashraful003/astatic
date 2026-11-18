'use client';
import React,{createContext,useCallback,useContext,useEffect,useState} from 'react';
import {api} from '@/lib/api';
export type User={id:string;name:string;email:string;role:string;branchId:string|null;mustChangePassword?:boolean;mfaEnabled?:boolean;mfaSetupRequired?:boolean;preferences?:Record<string,any>};
const C=createContext<{user:User|null;loading:boolean;login:(e:string,p:string,callCenter?:boolean,code?:string)=>Promise<void>;logout:()=>void;refresh:()=>Promise<void>;savePrefs:(p:Record<string,any>)=>void}>({user:null,loading:true,login:async()=>{},logout:()=>{},refresh:async()=>{},savePrefs:()=>{}});
export const useAuth=()=>useContext(C);
export function AuthProvider({children}:{children:React.ReactNode}){
 const [user,setUser]=useState<User|null>(null);const [loading,setLoading]=useState(true);
 const refresh=useCallback(async()=>{try{const r=await api<{user:User}>('/auth/me');setUser(r.user);}catch{setUser(null);}},[]);
 useEffect(()=>{refresh().finally(()=>setLoading(false));const g=()=>{refresh();};window.addEventListener('revere:gate',g);return()=>window.removeEventListener('revere:gate',g);},[refresh]);
 async function login(email:string,password:string,callCenter=false,code?:string){const r=await api<{user:User}>('/auth/login',{method:'POST',body:JSON.stringify({email,password,callCenter,code})});setUser(r.user);}
 // personal screen settings live in the users table: update the screen at once, then save
 const savePrefs=useCallback((p:Record<string,any>)=>{setUser(u=>u?{...u,preferences:{...(u.preferences||{}),...p}}:u);api('/auth/preferences',{method:'PUT',body:JSON.stringify(p)}).catch(()=>{refresh();});},[refresh]);
 async function logout(){try{await api('/auth/logout',{method:'POST'});}catch{/* already out */}setUser(null);window.location.href='/login';}
 return <C.Provider value={{user,loading,login,logout,refresh,savePrefs}}>{children}</C.Provider>;
}
