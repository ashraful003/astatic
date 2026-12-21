import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';import {pool} from '../db/pool';import {REVOKED_TOKENS_SQL} from '../db/migrate';import {permCtx} from '../services/permissions';
import {txStore} from '../db/tx';import {deviceRefusal,sessionTooOld} from '../sync/policy';import {state as node} from '../sync/state';

export const SECRET=()=>process.env.JWT_SECRET||'dev-only-secret';
export const COOKIE='revere_session';
const MAX_AGE_H=8;
export const parseCookies=(h?:string)=>Object.fromEntries(String(h||'').split(';').map(x=>x.trim()).filter(Boolean).map(x=>{const i=x.indexOf('=');return [x.slice(0,i),decodeURIComponent(x.slice(i+1))];}));
export const sessionCookie=(token:string)=>`${COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${MAX_AGE_H*3600}${process.env.NODE_ENV==='production'||process.env.COOKIE_SECURE==='true'?'; Secure':''}`;
export const clearCookie=()=>`${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${process.env.NODE_ENV==='production'||process.env.COOKIE_SECURE==='true'?'; Secure':''}`;

// Signed-out sessions (token id → when the token would have expired, in ms). MySQL (revoked_tokens) holds the list, so a
// sign-out survives an API restart and reaches every API process; this map is the copy each request is checked against.
const revoked=new Map<string,number>();
const remember=(jti:string,expMs:number)=>{if(jti&&expMs>Date.now())revoked.set(jti,expMs);};
const prune=()=>{const now=Date.now();for(const [k,v] of revoked)if(v<now)revoked.delete(k);};
export const revokeToken=async(jti:string,expSec:number,userId?:string)=>{
 if(!jti)return;const expMs=Number(expSec)*1000;remember(jti,expMs);prune();
 if(process.env.NODE_ENV==='test')return;
 // this process refuses the token at once; the saved row makes the others (and this one after a restart) refuse it too
 try{await pool.query('INSERT INTO revoked_tokens (jti,user_id,expires_at) VALUES (?,?,?) ON DUPLICATE KEY UPDATE expires_at=VALUES(expires_at)',[jti,userId||null,new Date(expMs)]);}
 catch(e:any){console.error('[auth] could not save the sign-out:',e?.code||e?.message);}
};
// read the saved sign-outs into memory and drop the rows whose tokens have expired anyway
export const loadRevoked=async()=>{
 // the table is made at start-up; if MySQL was down then, make it on the first check that finds it missing
 try{await pool.query('DELETE FROM revoked_tokens WHERE expires_at<UTC_TIMESTAMP()');}
 catch(e:any){if(e?.code!=='ER_NO_SUCH_TABLE')throw e;await pool.query(REVOKED_TOKENS_SQL);}
 const [rows]:any=await pool.query('SELECT jti,expires_at FROM revoked_tokens');
 for(const r of rows)remember(String(r.jti),new Date(r.expires_at).getTime());prune();
 return revoked.size;
};

type Seen={at:number;ok:boolean;role:string;epoch:number;must:boolean;mfaNeeded:boolean};
const mfaRoles=()=>String(process.env.REQUIRE_MFA_ROLES||'').split(',').map(x=>x.trim()).filter(Boolean);
const seen=new Map<string,Seen>();
export const forgetUser=(id:string)=>seen.delete(id);
export const forgetAll=()=>seen.clear();
const MUST_CHANGE_OK=['/auth/me','/auth/change-password','/auth/logout','/auth/mfa'];

export function auth(req:Request,res:Response,next:NextFunction){
 const header=req.headers.authorization;
 const bearer=header?.startsWith('Bearer ')?header.slice(7):null;
 const cookie=parseCookies(req.headers.cookie)[COOKIE]||null;
 const token=bearer||cookie;
 if(!token) return res.status(401).json({message:'Authentication required'});
 let u:any;try{u=jwt.verify(token,SECRET()) as any;}catch{return res.status(401).json({message:'Invalid or expired session'});}
 if(u.jti&&revoked.has(u.jti))return res.status(401).json({message:'You have been signed out. Please sign in again.'});
 if(!bearer&&cookie&&!['GET','HEAD','OPTIONS'].includes(req.method)&&req.get('x-requested-with')!=='revere')return res.status(403).json({message:'Request blocked (missing browser check).'});
 if(process.env.NODE_ENV==='test'){req.user=u;return permCtx.run({userId:String(u.id)},next);}
 // a clinic computer that syncs: removed by an admin, too long without the host, or the clinic's data still arriving
 const no=deviceRefusal();if(no)return res.status(401).json({message:no,deviceLocked:true});
 if(node.phase==='fill')return res.status(401).json({message:'This computer is still receiving the clinic’s data from the host server.',filling:true});
 if(sessionTooOld(Number(u.iat)||0))return res.status(401).json({message:'Your session has ended because this computer is offline. Please sign in again.'});
 const apply=(s:Seen)=>{
  if(!s.ok)return res.status(401).json({message:'Your access has been switched off. Please contact the clinic admin.'});
  if(Number(u.v||0)!==s.epoch)return res.status(401).json({message:'Your password was changed or you were signed out everywhere. Please sign in again.'});
  const allowed=MUST_CHANGE_OK.some(p=>req.originalUrl.replace('/api','').startsWith(p));
  if(s.must&&!allowed)return res.status(403).json({message:'Please choose a new password before you continue.',mustChangePassword:true});
  if(s.mfaNeeded&&!allowed)return res.status(403).json({message:'Please turn on two-step sign-in before you continue.',mfaSetupRequired:true});
  req.user={...u,role:s.role,jti:u.jti,exp:u.exp};
  const tx=txStore.getStore();if(tx&&!tx.done)tx.actor={id:String(u.id),name:u.name,email:u.email,role:s.role};return permCtx.run({userId:String(u.id)},next);
 };
 const c=seen.get(u.id);
 if(c&&Date.now()-c.at<10000)return apply(c);
 pool.query('SELECT status,role,token_epoch,must_change_password,mfa_enabled FROM users WHERE id=?',[u.id]).then(([rows]:any)=>{const r=rows[0];
  const s:Seen={at:Date.now(),ok:!!r&&r.status==='active',role:r?.role||u.role,epoch:Number(r?.token_epoch||0),must:!!r?.must_change_password,mfaNeeded:mfaRoles().includes(r?.role||u.role)&&!r?.mfa_enabled};seen.set(u.id,s);apply(s);
 }).catch((e:any)=>{console.error('[auth] could not check the user:',e?.code||e?.message);if(!res.headersSent)res.status(503).json({message:'The database is not reachable right now. Please try again in a moment.',database:'unavailable'});});
}
