import {pool} from './pool';
// Adds the sign-in columns to an existing database (safe to run on every start).
export async function ensureAuthColumns(){
 const want:[string,string][]=[['token_epoch','INT NOT NULL DEFAULT 0'],['mfa_secret','VARCHAR(80) NULL'],['mfa_enabled','TINYINT(1) NOT NULL DEFAULT 0'],['must_change_password','TINYINT(1) NOT NULL DEFAULT 0']];
 const [cols]:any=await pool.query("SELECT COLUMN_NAME c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users'");
 const have=new Set(cols.map((x:any)=>x.c));
 for(const [name,def] of want)if(!have.has(name))await pool.query(`ALTER TABLE users ADD COLUMN ${name} ${def}`);
 // a live system must not keep the published demo passwords
 if(process.env.NODE_ENV==='production'){
  const bcrypt=(await import('bcryptjs')).default;const [rows]:any=await pool.query("SELECT id,email,password_hash FROM users WHERE email IN ('admin@revere.local','nusrat@revere.local')");
  for(const r of rows)if(await bcrypt.compare('Revere@12345',r.password_hash)||await bcrypt.compare('Nusrat@2026',r.password_hash)){await pool.query('UPDATE users SET must_change_password=1 WHERE id=?',[r.id]);console.warn(`[security] ${r.email} still has the published demo password — it must be changed at next sign-in.`);}
 }
}
