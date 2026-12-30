import {pool} from './pool';
export async function ensureIndexes(){
 const [r]:any=await pool.query("SELECT COUNT(*) n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='resource_records' AND INDEX_NAME='idx_module_branch_created'");
 if(!r[0].n)await pool.query('CREATE INDEX idx_module_branch_created ON resource_records(module_key,branch_id,created_at)');
}
// sessions that were signed out before they expired (see middleware/auth.ts). Kept in MySQL so a sign-out still
// holds after the API restarts, and on every API process.
export const REVOKED_TOKENS_SQL='CREATE TABLE IF NOT EXISTS revoked_tokens (jti VARCHAR(64) PRIMARY KEY, user_id CHAR(36) NULL, expires_at DATETIME NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX idx_revoked_expires(expires_at)) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
export async function ensureRevokedTokens(){await pool.query(REVOKED_TOKENS_SQL);}
export async function ensureAuthColumns(){
 const want:[string,string][]=[['token_epoch','INT NOT NULL DEFAULT 0'],['mfa_secret','VARCHAR(80) NULL'],['mfa_enabled','TINYINT(1) NOT NULL DEFAULT 0'],['must_change_password','TINYINT(1) NOT NULL DEFAULT 0'],['preferences','JSON NULL']];
 const [cols]:any=await pool.query("SELECT COLUMN_NAME c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users'");
 const have=new Set(cols.map((x:any)=>x.c));
 for(const [name,def] of want)if(!have.has(name))await pool.query(`ALTER TABLE users ADD COLUMN ${name} ${def}`);
 // a locked two-step secret is longer than the plain one
 const [w]:any=await pool.query("SELECT CHARACTER_MAXIMUM_LENGTH n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='mfa_secret'");
 if(Number(w[0]?.n)<200)await pool.query('ALTER TABLE users MODIFY mfa_secret VARCHAR(200) NULL');
 if(process.env.NODE_ENV==='production'){
  const bcrypt=(await import('bcryptjs')).default;const [rows]:any=await pool.query("SELECT id,email,password_hash FROM users WHERE email IN ('admin@revere.local','nusrat.jahan@revere.local','dr.tareq.hasan@revere.local')");
  for(const r of rows)if(await bcrypt.compare('Revere@12345',r.password_hash)||await bcrypt.compare('Nusrat@2026',r.password_hash)||await bcrypt.compare('Doctor@2026',r.password_hash)){await pool.query('UPDATE users SET must_change_password=1 WHERE id=?',[r.id]);console.warn(`[security] ${r.email} still has the published demo password — it must be changed at next sign-in.`);}
 }
}
