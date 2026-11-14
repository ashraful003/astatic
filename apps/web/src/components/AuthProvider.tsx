'use client';
import React,{createContext,useContext,useEffect,useState} from 'react';
import {api,token} from '@/lib/api';
type User={id:string;name:string;email:string;role:string;branchId:string|null};
const C=createContext<{user:User|null;loading:boolean;login:(e:string,p:string,callCenter?:boolean)=>Promise<void>;logout:()=>void}>({user:null,loading:true,login:async()=>{},logout:()=>{}});
export const useAuth=()=>useContext(C);
export function AuthProvider({children}:{children:React.ReactNode}){
 const [user,setUser]=useState<User|null>(null);const [loading,setLoading]=useState(true);
 useEffect(()=>{if(token())api<{user:User}>('/auth/me').then(r=>setUser(r.user)).catch(()=>localStorage.removeItem('revere_token')).finally(()=>setLoading(false));else setLoading(false)},[]);
 async function login(email:string,password:string,callCenter=false){const r=await api<{token:string;user:User}>('/auth/login',{method:'POST',body:JSON.stringify({email,password,callCenter})});localStorage.setItem('revere_token',r.token);setUser(r.user);}
 function logout(){localStorage.removeItem('revere_token');setUser(null);window.location.href='/login';}
 return <C.Provider value={{user,loading,login,logout}}>{children}</C.Provider>;
}
