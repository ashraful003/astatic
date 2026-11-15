import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';import {pool} from '../db/pool';

export const SECRET=()=>process.env.JWT_SECRET||'dev-only-secret';
export const COOKIE='revere_session';
const MAX_AGE_H=8;
export const parseCookies=(h?:string)=>Object.fromEntries(String(h||'').split(';').map(x=>x.trim()).filter(Boolean).map(x=>{const i=x.indexOf('=');return [x.slice(0,i),decodeURIComponent(x.slice(i+1))];}));
// The browser keeps the session in an httpOnly cookie (JavaScript — and so any injected script — cannot read it).
export const sessionCookie=(token:string)=>`${COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${MAX_AGE_H*3600}${process.env.NODE_ENV==='production'||process.env.COOKIE_SECURE==='true'?'; Secure':''}`;
export const clearCookie=()=>`${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${process.env.NODE_ENV==='production'||process.env.COOKIE_SECURE==='true'?'; Secure':''}`;

// Tokens that were signed out of: remembered until they would have expired anyway.
const revoked=new Map<string,number>();
export const revokeToken=(jti:string,expSec:number)=>{if(jti)revoked.set(jti,expSec*1000);for(const [k,v] of revoked)if(v<Date.now())revoked.delete(k);};

// A switched-off, re-roled or signed-out-everywhere user is honoured within seconds, not when the 8-hour token expires.
type Seen={at:number;ok:boolean;role:string;epoch:number;must:boolean;mfaNeeded:boolean};
// Roles that must use two-step sign-in (REQUIRE_MFA_ROLES=super_admin,clinic_admin)
const mfaRoles=()=>String(process.env.REQUIRE_MFA_ROLES||'').split(',').map(x=>x.trim()).filter(Boolean);
const seen=new Map<string,Seen>();
export const forgetUser=(id:string)=>seen.delete(id);
const MUST_CHANGE_OK=['/auth/me','/auth/change-password','/auth/logout','/auth/mfa'];

export function auth(req:Request,res:Response,next:NextFunction){
 const header=req.headers.authorization;
 const bearer=header?.startsWith('Bearer ')?header.slice(7):null;
 const cookie=parseCookies(req.headers.cookie)[COOKIE]||null;
 const token=bearer||cookie;
 if(!token) return res.status(401).json({message:'Authentication required'});
 let u:any;try{u=jwt.verify(token,SECRET()) as any;}catch{return res.status(401).json({message:'Invalid or expired session'});}
 if(u.jti&&revoked.has(u.jti))return res.status(401).json({message:'You have been signed out. Please sign in again.'});
 // cookie sessions must prove the request came from our own pages: a hidden form on another site cannot add this header
 if(!bearer&&cookie&&!['GET','HEAD','OPTIONS'].includes(req.method)&&req.get('x-requested-with')!=='revere')return res.status(403).json({message:'Request blocked (missing browser check).'});
 if(process.env.NODE_ENV==='test'){req.user=u;return next();}
 const apply=(s:Seen)=>{
  if(!s.ok)return res.status(401).json({message:'Your access has been switched off. Please contact the clinic admin.'});
  if(Number(u.v||0)!==s.epoch)return res.status(401).json({message:'Your password was changed or you were signed out everywhere. Please sign in again.'});
  const allowed=MUST_CHANGE_OK.some(p=>req.originalUrl.replace('/api','').startsWith(p));
  if(s.must&&!allowed)return res.status(403).json({message:'Please choose a new password before you continue.',mustChangePassword:true});
  if(s.mfaNeeded&&!allowed)return res.status(403).json({message:'Please turn on two-step sign-in before you continue.',mfaSetupRequired:true});
  req.user={...u,role:s.role,jti:u.jti,exp:u.exp};return next();
 };
 const c=seen.get(u.id);
 if(c&&Date.now()-c.at<10000)return apply(c);
 pool.query('SELECT status,role,token_epoch,must_change_password,mfa_enabled FROM users WHERE id=?',[u.id]).then(([rows]:any)=>{const r=rows[0];
  const s:Seen={at:Date.now(),ok:!!r&&r.status==='active',role:r?.role||u.role,epoch:Number(r?.token_epoch||0),must:!!r?.must_change_password,mfaNeeded:mfaRoles().includes(r?.role||u.role)&&!r?.mfa_enabled};seen.set(u.id,s);apply(s);
 }).catch(()=>{req.user=u;next();});
}
export function allowRoles(...roles:string[]){
 return (req:Request,res:Response,next:NextFunction)=>{
  if(!req.user || (!roles.includes(req.user.role) && req.user.role!=='super_admin')) return res.status(403).json({message:'You do not have permission for this action'});
  next();
 };
}
