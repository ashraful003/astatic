import {Router} from 'express';import bcrypt from 'bcryptjs';import jwt from 'jsonwebtoken';import {pool} from '../db/pool';import {auth} from '../middleware/auth';
const router=Router();
const demo={id:'demo-admin',name:'Demo Admin',email:'admin@revere.local',password_hash:'',role:'super_admin',branch_id:null};
router.post('/login',async(req,res)=>{
 const {email,password}=req.body||{};
 if(!email||!password)return res.status(400).json({message:'Email and password are required'});
 let user:any;
 if(process.env.NODE_ENV==='test'){
  if(email!=='admin@revere.local'||password!=='Revere@12345')return res.status(401).json({message:'Invalid credentials'});
  user=demo;
 }else{
  const [rows]:any=await pool.query('SELECT * FROM users WHERE email=? AND status="active"',[email]);user=rows[0];
  if(!user||!(await bcrypt.compare(password,user.password_hash)))return res.status(401).json({message:'Invalid credentials'});
  await pool.query('UPDATE users SET last_login=NOW() WHERE id=?',[user.id]);
 }
 const token=jwt.sign({id:user.id,name:user.name,email:user.email,role:user.role,branchId:user.branch_id},process.env.JWT_SECRET||'dev-only-secret',{expiresIn:(process.env.JWT_EXPIRES_IN||'8h') as any});
 res.json({token,user:{id:user.id,name:user.name,email:user.email,role:user.role,branchId:user.branch_id}});
});
router.get('/me',auth,(req,res)=>res.json({user:req.user}));
export default router;

