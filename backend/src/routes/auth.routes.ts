import {errorStatus} from '../db/errors';
import {Router,Request} from 'express';import bcrypt from 'bcryptjs';import jwt from 'jsonwebtoken';import {randomUUID} from 'crypto';
import {pool} from '../db/pool';import {auth,SECRET,sessionCookie,clearCookie,revokeToken,forgetUser,parseCookies,COOKIE} from '../middleware/auth';
import {newSecret,verifyTotp,otpauthUrl} from '../services/totp';import {audit} from '../services/audit.service';
import {trackUser} from '../sync/capture';import {fromColumn,lockText,openText} from '../sync/vault';import {deviceRefusal} from '../sync/policy';import {state as node} from '../sync/state';
const router=Router();
const DUMMY_HASH=bcrypt.hashSync('not-a-real-password',12);
const KNOWN_DEMO=['Revere@12345','Nusrat@2026','Doctor@2026'];
const demo={id:'demo-admin',name:'Demo Admin',email:'admin@revere.local',password_hash:'',role:'super_admin',branch_id:null,token_epoch:0,must_change_password:0,mfa_enabled:0};
const ip=(req:Request)=>req.ip||req.socket.remoteAddress||'';
const log=(userId:string|null,action:string,email:string,req:Request,extra:any={})=>audit(userId&&userId.length===36?userId:null,null,action,'auth',null,{email,ip:ip(req),...extra}).catch(()=>{});
const issue=(u:any)=>jwt.sign({id:u.id,name:u.name,email:u.email,role:u.role,branchId:u.branch_id,jti:randomUUID(),v:Number(u.token_epoch||0)},SECRET(),{expiresIn:(process.env.JWT_EXPIRES_IN||'8h') as any});
const prefs=(v:any)=>{if(!v)return {};try{return typeof v==='string'?JSON.parse(v):v;}catch{return {};}};
const shape=(u:any)=>({preferences:prefs(u.preferences),id:u.id,name:u.name,email:u.email,role:u.role,branchId:u.branch_id,mustChangePassword:!!u.must_change_password,mfaEnabled:!!u.mfa_enabled,mfaSetupRequired:String(process.env.REQUIRE_MFA_ROLES||'').split(',').map(x=>x.trim()).includes(u.role)&&!u.mfa_enabled});

router.post('/login',async(req,res)=>{
 const {email,password,code}=req.body||{};
 if(!email||!password)return res.status(400).json({message:'Email and password are required'});
 if(node.phase==='fill')return res.status(503).json({message:'This computer is still receiving the clinic’s data from the host server. Please wait a moment.',filling:true});
 const no=deviceRefusal();if(no)return res.status(403).json({message:no,deviceLocked:true});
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
   if(!verifyTotp(openText(user.mfa_secret),String(code))){await log(user.id,'LOGIN_FAIL',user.email,req,{why:'wrong two-step code'});return res.status(401).json({message:'That code is not correct. Wait for the next one and try again.',mfaRequired:true});}
  }
  await pool.query('UPDATE users SET last_login=NOW() WHERE id=?',[user.id]);
  await log(user.id,'LOGIN_OK',user.email,req);
 }
 const token=issue(user);
 res.setHeader('Set-Cookie',sessionCookie(token));
 res.json({token,user:shape(user)});
});

const STAFF_FIELDS=['phone','designation','specialty','gender','qualifications','licenseNo','experienceYears','consultationFee','languages','bio','services','consultationMinutes'];
router.get('/profile',auth,async(req,res)=>{try{
 if(process.env.NODE_ENV==='test')return res.json({account:req.user,staff:null});
 const [rows]:any=await pool.query('SELECT u.id,u.name,u.email,u.role,u.status,u.last_login,u.created_at,u.mfa_enabled,b.name branch FROM users u LEFT JOIN branches b ON b.id=u.branch_id WHERE u.id=?',[req.user!.id]);
 const u=rows[0];if(!u)return res.status(404).json({message:'Account not found'});
 const [all]:any=await pool.query("SELECT payload,status FROM resource_records WHERE module_key='staff'");
 const st=all.map((r:any)=>({status:r.status,payload:fromColumn(r.payload)})).filter((r:any)=>String(r.payload.email||'').toLowerCase()===String(u.email).toLowerCase());
 let staff:any=null;if(st[0]){const p=st[0].payload;staff={status:st[0].status,branch:p.branch||null};for(const k of STAFF_FIELDS)if(p[k]!==undefined&&p[k]!=='')staff[k]=p[k];}
 res.json({account:{id:u.id,name:u.name,email:u.email,role:u.role,status:u.status,branch:u.branch,lastLogin:u.last_login,createdAt:u.created_at,mfaEnabled:!!u.mfa_enabled},staff});
}catch(e:any){console.error(e);res.status(errorStatus(e)).json({message:'Could not load your profile'});}});

router.get('/me',auth,async(req,res)=>{
 if(process.env.NODE_ENV==='test')return res.json({user:req.user});
 const [rows]:any=await pool.query('SELECT id,name,email,role,branch_id,must_change_password,mfa_enabled,preferences FROM users WHERE id=?',[req.user!.id]);
 res.json({user:rows[0]?shape(rows[0]):req.user});
});

const PREF_KEYS:Record<string,(v:any)=>boolean>={bellSound:v=>typeof v==='boolean',rxPaper:v=>['a4','a5','slip'].includes(v),
 // display size: 'auto' scales the app down on laptop-size windows, '100' keeps it at full size
 uiScale:v=>v==='auto'||v==='100',navClosed:v=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length<50&&Object.values(v).every(x=>typeof x==='boolean'),
 // Leads list: chosen columns and saved views
 userColumns:v=>Array.isArray(v)&&v.length<=20&&v.every((x:any)=>typeof x==='string'&&x.length<40),
 leadColumns:v=>Array.isArray(v)&&v.length<=20&&v.every((x:any)=>typeof x==='string'&&x.length<40),
 leadViews:v=>Array.isArray(v)&&v.length<=20&&v.every((x:any)=>x&&typeof x==='object'&&typeof x.name==='string'&&x.name.length<=60&&typeof x.state==='object'&&JSON.stringify(x).length<2000),
 // Leads: which quick filters show above the table
 leadQuickFilters:v=>Array.isArray(v)&&v.length<=10&&v.every((x:any)=>['stage','owner','source','priority','service','campaign','follow'].includes(x)),
 // More menu items pinned into the sidebar
 sidebarPins:v=>Array.isArray(v)&&v.length<=20&&v.every((x:any)=>typeof x==='string'&&x.startsWith('/')&&x.length<120),
 // the demo-mode notice across the top: false once the user hides it
 demoBanner:v=>typeof v==='boolean',
 // Home: sections switched on or off with Customize
 homeSections:v=>{const S=['greeting','activity','drafts','resources','renew','review','quarter','today','tasks'];return !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.entries(v).every(([k,x])=>S.includes(k)&&typeof x==='boolean');},
 // patient card Summary: widget order and the widgets switched off
 cardWidgets:v=>{const W=['aan','stats','upcoming','rx','services','invoices'];const ok=(a:any)=>a===undefined||(Array.isArray(a)&&a.length<=W.length&&a.every((x:any)=>W.includes(x)));return !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>['order','hidden'].includes(k))&&ok(v.order)&&ok(v.hidden);}};
router.put('/preferences',auth,async(req,res)=>{try{
 const body=req.body||{};const patch:Record<string,any>={};
 for(const [k,v] of Object.entries(body)){if(!PREF_KEYS[k]||!PREF_KEYS[k](v))return res.status(400).json({message:`Invalid preference: ${k}`});patch[k]=v;}
 if(process.env.NODE_ENV==='test')return res.json({preferences:patch});
 const [rows]:any=await pool.query('SELECT preferences FROM users WHERE id=?',[req.user!.id]);if(!rows[0])return res.status(404).json({message:'User not found'});
 const next={...prefs(rows[0].preferences),...patch};await trackUser({id:req.user!.id});await pool.query('UPDATE users SET preferences=? WHERE id=?',[JSON.stringify(next),req.user!.id]);
 res.json({preferences:next});
}catch(e:any){console.error(e);res.status(errorStatus(e)).json({message:'Could not save your preferences'});}});

router.get('/login-screen',async(_req,res)=>{try{
 const {getOrg}=await import('../services/orgsettings');const {publicLists}=await import('../services/applists.service');
 const o=await getOrg();const demoOn=process.env.NODE_ENV!=='production'&&process.env.DEMO_LOGINS!=='off';
 res.json({org:{org_name:o.org_name,org_tagline:o.org_tagline,org_logo:o.org_logo,org_login_image:o.org_login_image,org_primary_color:o.org_primary_color,org_accent_color:o.org_accent_color},
  ...(await publicLists()),demoLogins:demoOn?{staff:['admin@revere.local',KNOWN_DEMO[0]],cc:['nusrat.jahan@revere.local',KNOWN_DEMO[1]],doctor:['dr.tareq.hasan@revere.local',KNOWN_DEMO[2]]}:{}});
}catch(e:any){console.error(e);res.status(errorStatus(e)).json({message:'Could not load the sign-in page'});}});

router.post('/logout',async(req,res)=>{
 const t=(req.headers.authorization?.startsWith('Bearer ')?req.headers.authorization.slice(7):null)||parseCookies(req.headers.cookie)[COOKIE];
 try{const u:any=jwt.verify(String(t),SECRET());await revokeToken(u.jti,u.exp,u.id);await log(u.id,'LOGOUT',u.email,req);}catch{}
 res.setHeader('Set-Cookie',clearCookie());res.json({ok:true});
});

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
 await trackUser({id:u.id});
 await pool.query('UPDATE users SET password_hash=?,token_epoch=token_epoch+1,must_change_password=0 WHERE id=?',[await bcrypt.hash(next,12),u.id]);
 forgetUser(u.id);await log(u.id,'PASSWORD_CHANGE',u.email,req);
 const [fresh]:any=await pool.query('SELECT * FROM users WHERE id=?',[u.id]);res.setHeader('Set-Cookie',sessionCookie(issue(fresh[0])));
 res.json({ok:true,message:'Password changed. Other devices were signed out.',token:undefined});
});

router.post('/mfa/setup',auth,async(req,res)=>{
 if(process.env.NODE_ENV==='test')return res.status(400).json({message:'Not available in demo mode'});
 const [rows]:any=await pool.query('SELECT email,mfa_enabled FROM users WHERE id=?',[req.user!.id]);const u=rows[0];if(!u)return res.status(404).json({message:'Account not found'});
 if(u.mfa_enabled)return res.status(409).json({message:'Two-step sign-in is already on. Turn it off first to set it up again.'});
 const secret=newSecret();await trackUser({id:req.user!.id});await pool.query('UPDATE users SET mfa_secret=?,mfa_enabled=0 WHERE id=?',[lockText(secret),req.user!.id]);
 res.json({secret,otpauth:otpauthUrl(secret,u.email)});
});
router.post('/mfa/enable',auth,async(req,res)=>{
 const [rows]:any=await pool.query('SELECT email,mfa_secret,mfa_enabled FROM users WHERE id=?',[req.user!.id]);const u=rows[0];
 if(!u?.mfa_secret)return res.status(400).json({message:'Start the setup first.'});
 if(!verifyTotp(openText(u.mfa_secret),String(req.body?.code||'')))return res.status(400).json({message:'That code is not correct. Check the code in your app and try again.'});
 await trackUser({id:req.user!.id});await pool.query('UPDATE users SET mfa_enabled=1,token_epoch=token_epoch+1 WHERE id=?',[req.user!.id]);forgetUser(req.user!.id);
 await log(req.user!.id,'MFA_ENABLED',u.email,req);
 const [fresh]:any=await pool.query('SELECT * FROM users WHERE id=?',[req.user!.id]);res.setHeader('Set-Cookie',sessionCookie(issue(fresh[0])));
 res.json({ok:true,message:'Two-step sign-in is on.'});
});
router.post('/mfa/disable',auth,async(req,res)=>{
 const [rows]:any=await pool.query('SELECT * FROM users WHERE id=?',[req.user!.id]);const u=rows[0];
 if(!u?.mfa_enabled)return res.status(400).json({message:'Two-step sign-in is not on.'});
 if(String(process.env.REQUIRE_MFA_ROLES||'').split(',').map(x=>x.trim()).includes(u.role))return res.status(403).json({message:'Your role must keep two-step sign-in on.'});
 if(!(await bcrypt.compare(String(req.body?.password||''),u.password_hash))||!verifyTotp(openText(u.mfa_secret),String(req.body?.code||'')))return res.status(403).json({message:'Your password or code is not correct.'});
 await trackUser({id:u.id});await pool.query('UPDATE users SET mfa_enabled=0,mfa_secret=NULL WHERE id=?',[u.id]);forgetUser(u.id);await log(u.id,'MFA_DISABLED',u.email,req);
 res.json({ok:true,message:'Two-step sign-in is off.'});
});
export default router;
