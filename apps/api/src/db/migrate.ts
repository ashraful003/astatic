import {pool} from './pool';
// A list query filters by module and branch and sorts by date. Without this index MySQL sorts whole rows (with their JSON), which fails ("Out of sort memory") as soon as one record is large.
export async function ensureIndexes(){
 const [r]:any=await pool.query("SELECT COUNT(*) n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='resource_records' AND INDEX_NAME='idx_module_branch_created'");
 if(!r[0].n)await pool.query('CREATE INDEX idx_module_branch_created ON resource_records(module_key,branch_id,created_at)');
}
// Adds the sign-in columns to an existing database (safe to run on every start).
export async function ensureAuthColumns(){
 const want:[string,string][]=[['token_epoch','INT NOT NULL DEFAULT 0'],['mfa_secret','VARCHAR(80) NULL'],['mfa_enabled','TINYINT(1) NOT NULL DEFAULT 0'],['must_change_password','TINYINT(1) NOT NULL DEFAULT 0'],['preferences','JSON NULL']];
 const [cols]:any=await pool.query("SELECT COLUMN_NAME c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users'");
 const have=new Set(cols.map((x:any)=>x.c));
 for(const [name,def] of want)if(!have.has(name))await pool.query(`ALTER TABLE users ADD COLUMN ${name} ${def}`);
 // a live system must not keep the published demo passwords
 if(process.env.NODE_ENV==='production'){
  const bcrypt=(await import('bcryptjs')).default;const [rows]:any=await pool.query("SELECT id,email,password_hash FROM users WHERE email IN ('admin@revere.local','nusrat.jahan@revere.local')");
  for(const r of rows)if(await bcrypt.compare('Revere@12345',r.password_hash)||await bcrypt.compare('Nusrat@2026',r.password_hash)){await pool.query('UPDATE users SET must_change_password=1 WHERE id=?',[r.id]);console.warn(`[security] ${r.email} still has the published demo password — it must be changed at next sign-in.`);}
 }
}
