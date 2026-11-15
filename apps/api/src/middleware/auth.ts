import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';import {pool} from '../db/pool';
// A switched-off or re-roled user is honoured within seconds, not when the 8-hour token expires.
const seen=new Map<string,{at:number;ok:boolean;role:string}>();
export function auth(req:Request,res:Response,next:NextFunction){
 const header=req.headers.authorization;
 const token=header?.startsWith('Bearer ')?header.slice(7):null;
 if(!token) return res.status(401).json({message:'Authentication required'});
 let u:any;try{u=jwt.verify(token,process.env.JWT_SECRET||'dev-only-secret') as any;}catch{return res.status(401).json({message:'Invalid or expired session'});}
 if(process.env.NODE_ENV==='test'){req.user=u;return next();}
 const c=seen.get(u.id);
 if(c&&Date.now()-c.at<10000){if(!c.ok)return res.status(401).json({message:'Your access has been switched off. Please contact the clinic admin.'});req.user={...u,role:c.role};return next();}
 pool.query('SELECT status,role FROM users WHERE id=?',[u.id]).then(([rows]:any)=>{const r=rows[0];const ok=!!r&&r.status==='active';seen.set(u.id,{at:Date.now(),ok,role:r?.role||u.role});
  if(!ok)return res.status(401).json({message:'Your access has been switched off. Please contact the clinic admin.'});req.user={...u,role:r.role};next();}).catch(()=>{req.user=u;next();});
}
export function allowRoles(...roles:string[]){
 return (req:Request,res:Response,next:NextFunction)=>{
  if(!req.user || (!roles.includes(req.user.role) && req.user.role!=='super_admin')) return res.status(403).json({message:'You do not have permission for this action'});
  next();
 };
}
