import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
export function auth(req:Request,res:Response,next:NextFunction){
 const header=req.headers.authorization;
 const token=header?.startsWith('Bearer ')?header.slice(7):null;
 if(!token) return res.status(401).json({message:'Authentication required'});
 try { req.user=jwt.verify(token,process.env.JWT_SECRET||'dev-only-secret') as any; next(); }
 catch { return res.status(401).json({message:'Invalid or expired session'}); }
}
export function allowRoles(...roles:string[]){
 return (req:Request,res:Response,next:NextFunction)=>{
  if(!req.user || (!roles.includes(req.user.role) && req.user.role!=='super_admin')) return res.status(403).json({message:'You do not have permission for this action'});
  next();
 };
}
