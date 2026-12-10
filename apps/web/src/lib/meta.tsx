'use client';
import React,{createContext,useCallback,useContext,useEffect,useMemo,useState} from 'react';
import {api} from './api';
import {useAuth} from '@/components/AuthProvider';

export type FieldType='text'|'number'|'currency'|'date'|'datetime'|'time'|'boolean'|'email'|'phone'|'select'|'textarea'|'list'|'file'|'secret';
export type Field={key:string;label:string;type:FieldType;required?:boolean;options?:string[];readOnly?:boolean;hidden?:boolean};
export type Action={key:string;label:string;scope:'row'|'page'|'bulk';inputs?:Field[];confirm?:string;roles?:string[];from?:string[];to?:string;client?:'create'|'export'|'print'|'import'|'link'|'preview'|'detail';link?:string;preset?:Record<string,any>;tone?:'danger'|'primary'|'good'};
export type Resource={key:string;label:string;singular:string;fields:Field[];statuses:string[];titleField:string;columns:string[];immutable?:boolean;archiveOnly?:boolean;formFields?:string[];lockedStatuses?:string[];lockedAllow?:string[];noCreate?:boolean;confirmEdit?:boolean;clinical?:boolean;dateField?:string;actions:Action[]};
export type Sub={roles?:string[];slug:string;label:string;resource:string;view?:string;filter?:{status?:string[];where?:Record<string,any>;whereNot?:Record<string,any>;special?:string};columns?:string[];groupBy?:string;dateField?:string;openCreate?:boolean;help?:string};
export type Mod={key:string;label:string;group:string;icon:string;submodules:Sub[]};
export type Row={id:string;module_key:string;branch_id?:string|null;payload:Record<string,any>;status:string;created_at:string;updated_at:string;hints?:Record<string,any>};
type Meta={lists:Record<string,any>;loaded:boolean;error:string;modules:Mod[];resources:Record<string,Resource>;permissions:Record<string,string[]>;roles:string[];areas:{key:string;label:string;resources:string[]}[];actions:string[];
 optionOverrides:Record<string,string[]>;editableOptions:string[];optionsFor:(resource:string,field:string,base?:string[])=>string[];
 can:(resource:string,action:string)=>boolean;moduleOf:(resource:string)=>{mod:Mod;sub:Sub}|null;reload:()=>void};
const C=createContext<Meta>({lists:{},loaded:false,error:'',modules:[],resources:{},permissions:{},roles:[],areas:[],actions:[],optionOverrides:{},editableOptions:[],optionsFor:(_r,_f,b)=>b||[],can:()=>false,moduleOf:()=>null,reload:()=>{}});
export const useMeta=()=>useContext(C);
export function MetaProvider({children}:{children:React.ReactNode}){
 const {user}=useAuth();const [d,setD]=useState<any>(null);const [error,setError]=useState('');const [n,setN]=useState(0);
 // Always read the setup from the server (MySQL); nothing is kept in browser storage.
 useEffect(()=>{
  if(!user){setD(null);return;}
  let live=true;
  api('/modules').then(x=>{if(live){setD(x);setError('');}}).catch(e=>{if(live)setError(e.message)});
  return()=>{live=false};
 },[user,n]);
 const value=useMemo<Meta>(()=>{
  const resources:Record<string,Resource>={};(d?.resources||[]).forEach((r:Resource)=>{resources[r.key]=r});
  const permissions=d?.permissions||{};
  const modules:Mod[]=d?.modules||[];
  const optionOverrides:Record<string,string[]>=d?.optionOverrides||{};
  return {lists:d?.lists||{},loaded:!!d,error,modules,resources,permissions,roles:d?.roles||[],areas:d?.areas||[],actions:d?.actions||[],optionOverrides,editableOptions:d?.editableOptions||[],optionsFor:(r,f,b)=>optionOverrides[`${r}.${f}`]??b??[],
   can:(res,act)=>(permissions[res]||[]).includes(act),
   moduleOf:(res)=>{for(const m of modules){const s=m.submodules.find(x=>x.resource===res&&!x.filter&&!x.view)||m.submodules.find(x=>x.resource===res);if(s)return {mod:m,sub:s};}return null;},
   reload:()=>setN(x=>x+1)};
 },[d,error]);
 return <C.Provider value={value}>{children}</C.Provider>;
}
export const permissionFor=(a:Action)=>a.client==='export'?'export':a.client==='print'?'print':['approve','reject','approve_closing','finalize','verify','process','confirm'].includes(a.key)?'approve':['invite','assign_role','assign_branch','reset_access','disable','enable'].includes(a.key)?'manage':a.key==='archive'?'archive':a.scope==='page'&&['open','reconcile','create'].includes(a.key)?'create':'edit';
export function useMeta2(){const m=useMeta();const {user}=useAuth();
 const allowed=useCallback((resource:string,a:Action)=>{if(user&&user.role!=='doctor'&&((resource==='prescriptions'&&a.key==='create')||(resource==='encounters'&&a.key==='add_prescription')))return false;if(a.roles&&user&&!a.roles.includes(user.role)&&user.role!=='super_admin')return false;if(a.roles&&user?.role&&a.roles.includes(user.role))return m.can(resource,'view');return m.can(resource,permissionFor(a));},[m,user]);
 return {...m,allowed};
}
