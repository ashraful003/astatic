import {Router,Request} from 'express';import bcrypt from 'bcryptjs';import jwt from 'jsonwebtoken';import {randomUUID} from 'crypto';
import {pool} from '../db/pool';import {auth,SECRET,sessionCookie,clearCookie,revokeToken,forgetUser,parseCookies,COOKIE} from '../middleware/auth';
import {newSecret,verifyTotp,otpauthUrl} from '../services/totp';import {audit} from '../services/audit.service';
const router=Router();
// a throw-away hash: unknown emails still cost one bcrypt check, so response time does not reveal which emails exist
const DUMMY_HASH=bcrypt.hashSync('not-a-real-password',12);
const KNOWN_DEMO=['Revere@12345','Nusrat@2026'];
const demo={id:'demo-admin',name:'Demo Admin',email:'admin@revere.local',password_hash:'',role:'super_admin',branch_id:null,token_epoch:0,must_change_password:0,mfa_enabled:0};
const ip=(req:Request)=>req.ip||req.socket.remoteAddress||'';
const log=(userId:string|null,action:string,email:string,req:Request,extra:any={})=>audit(userId&&userId.length===36?userId:null,null,action,'auth',null,{email,ip:ip(req),...extra}).catch(()=>{});
const issue=(u:any)=>jwt.sign({id:u.id,name:u.name,email:u.email,role:u.role,branchId:u.branch_id,jti:randomUUID(),v:Number(u.token_epoch||0)},SECRET(),{expiresIn:(process.env.JWT_EXPIRES_IN||'8h') as any});
const shape=(u:any)=>({id:u.id,name:u.name,email:u.email,role:u.role,branchId:u.branch_id,mustChangePassword:!!u.must_change_password,mfaEnabled:!!u.mfa_enabled,mfaSetupRequired:String(process.env.REQUIRE_MFA_ROLES||'').split(',').map(x=>x.trim()).includes(u.role)&&!u.mfa_enabled});

router.post('/login',async(req,res)=>{
 const {email,password,code}=req.body||{};
 if(!email||!password)return res.status(400).json({message:'Email and password are required'});
 let user:any;
 if(process.env.NODE_ENV==='test'){
  if(email!=='admin@revere.local'||password!=='Revere@12345')return res.status(401).json({message:'Invalid credentials'});
  user=demo;
 }else{
  const [rows]:any=await pool.query('SELECT * FROM users WHERE email=? AND status="active"',[String(email).trim()]);user=rows[0];
  if(!user){await bcrypt.compare(String(password),DUMMY_HASH);await log(null,'LOGIN_FAIL',String(email),req,{why:'unknown email'});return res.status(401).json({message:'Invalid credentials'});}
  if(!(await bcrypt.compare(String(password),user.password_hash))){await log(user.id,'LOGIN_FAIL',user.email,req,{why:'wrong password'});return res.status(401).json({message:'Invalid credentials'});}
  if(user.mfa_enabled){
   if(!code)return res.status(401).json({message:'Enter the 6-digit code from your authenticator app.',mfaRequired:true});
   if(!verifyTotp(user.mfa_secret,String(code))){await log(user.id,'LOGIN_FAIL',user.email,req,{why:'wrong two-step code'});return res.status(401).json({message:'That code is not correct. Wait for the next one and try again.',mfaRequired:true});}
  }
  await pool.query('UPDATE users SET last_login=NOW() WHERE id=?',[user.id]);
  await log(user.id,'LOGIN_OK',user.email,req);
 }
 const token=issue(user);
 res.setHeader('Set-Cookie',sessionCookie(token));
 res.json({token,user:shape(user)}); // the browser app ignores `token` and relies on the httpOnly cookie; it is for scripts and apps
});

router.get('/me',auth,async(req,res)=>{
 if(process.env.NODE_ENV==='test')return res.json({user:req.user});
 const [rows]:any=await pool.query('SELECT id,name,email,role,branch_id,must_change_password,mfa_enabled FROM users WHERE id=?',[req.user!.id]);
 res.json({user:rows[0]?shape(rows[0]):req.user});
});

router.post('/logout',async(req,res)=>{
 const t=(req.headers.authorization?.startsWith('Bearer ')?req.headers.authorization.slice(7):null)||parseCookies(req.headers.cookie)[COOKIE];
 try{const u:any=jwt.verify(String(t),SECRET());revokeToken(u.jti,u.exp);await log(u.id,'LOGOUT',u.email,req);}catch{/* already signed out */}
 res.setHeader('Set-Cookie',clearCookie());res.json({ok:true});
});

// everyone can change their own password; this also signs out every other device
router.post('/change-password',auth,async(req,res)=>{
 const {current,next}=req.body||{};
 if(process.env.NODE_ENV==='test')return res.status(400).json({message:'Not available in demo mode'});
 if(typeof current!=='string'||typeof next!=='string')return res.status(400).json({message:'Enter your current and your new password'});
 if(next.length<10||!/[A-Za-z]/.test(next)||!/\d/.test(next))return res.status(400).json({message:'The new password needs at least 10 characters, with letters and numbers'});
 if(next===current)return res.status(400).json({message:'The new password must be different from the current one'});
 if(KNOWN_DEMO.includes(next))return res.status(400).json({message:'That password is published in the project files. Choose your own.'});
 const [rows]:any=await pool.query('SELECT * FROM users WHERE id=? AND status="active"',[req.user!.id]);const u=rows[0];
 if(!u||!(await bcrypt.compare(current,u.password_hash)))return res.status(403).json({message:'Your current password is not correct'});
 if(next.toLowerCase().includes(String(u.email).split('@')[0].toLowerCase()))return res.status(400).json({message:'Do not use your email name inside the password'});
 await pool.query('UPDATE users SET password_hash=?,token_epoch=token_epoch+1,must_change_password=0 WHERE id=?',[await bcrypt.hash(next,12),u.id]);
 forgetUser(u.id);await log(u.id,'PASSWORD_CHANGE',u.email,req);
 const [fresh]:any=await pool.query('SELECT * FROM users WHERE id=?',[u.id]);res.setHeader('Set-Cookie',sessionCookie(issue(fresh[0])));
 res.json({ok:true,message:'Password changed. Other devices were signed out.',token:undefined});
});

// ── two-step sign-in (authenticator app)
router.post('/mfa/setup',auth,async(req,res)=>{
 if(process.env.NODE_ENV==='test')return res.status(400).json({message:'Not available in demo mode'});
 const [rows]:any=await pool.query('SELECT email,mfa_enabled FROM users WHERE id=?',[req.user!.id]);const u=rows[0];if(!u)return res.status(404).json({message:'Account not found'});
 if(u.mfa_enabled)return res.status(409).json({message:'Two-step sign-in is already on. Turn it off first to set it up again.'});
 const secret=newSecret();await pool.query('UPDATE users SET mfa_secret=?,mfa_enabled=0 WHERE id=?',[secret,req.user!.id]);
 res.json({secret,otpauth:otpauthUrl(secret,u.email)});
});
router.post('/mfa/enable',auth,async(req,res)=>{
 const [rows]:any=await pool.query('SELECT email,mfa_secret,mfa_enabled FROM users WHERE id=?',[req.user!.id]);const u=rows[0];
 if(!u?.mfa_secret)return res.status(400).json({message:'Start the setup first.'});
 if(!verifyTotp(u.mfa_secret,String(req.body?.code||'')))return res.status(400).json({message:'That code is not correct. Check the code in your app and try again.'});
 await pool.query('UPDATE users SET mfa_enabled=1,token_epoch=token_epoch+1 WHERE id=?',[req.user!.id]);forgetUser(req.user!.id);
 await log(req.user!.id,'MFA_ENABLED',u.email,req);
 const [fresh]:any=await pool.query('SELECT * FROM users WHERE id=?',[req.user!.id]);res.setHeader('Set-Cookie',sessionCookie(issue(fresh[0])));
 res.json({ok:true,message:'Two-step sign-in is on.'});
});
router.post('/mfa/disable',auth,async(req,res)=>{
 const [rows]:any=await pool.query('SELECT * FROM users WHERE id=?',[req.user!.id]);const u=rows[0];
 if(!u?.mfa_enabled)return res.status(400).json({message:'Two-step sign-in is not on.'});
 if(String(process.env.REQUIRE_MFA_ROLES||'').split(',').map(x=>x.trim()).includes(u.role))return res.status(403).json({message:'Your role must keep two-step sign-in on.'});
 if(!(await bcrypt.compare(String(req.body?.password||''),u.password_hash))||!verifyTotp(u.mfa_secret,String(req.body?.code||'')))return res.status(403).json({message:'Your password or code is not correct.'});
 await pool.query('UPDATE users SET mfa_enabled=0,mfa_secret=NULL WHERE id=?',[u.id]);forgetUser(u.id);await log(u.id,'MFA_DISABLED',u.email,req);
 res.json({ok:true,message:'Two-step sign-in is off.'});
});
export default router;
