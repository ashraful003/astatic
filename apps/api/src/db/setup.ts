import dotenv from 'dotenv'; dotenv.config();
import mysql from 'mysql2/promise';
import {REVOKED_TOKENS_SQL} from './migrate';
async function main(){
 const db = process.env.DB_NAME || 'revere_clinic';
 const conn = await mysql.createConnection({host:process.env.DB_HOST||'127.0.0.1',port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER||'root',password:process.env.DB_PASSWORD||''});
 await conn.query(`CREATE DATABASE IF NOT EXISTS \`${db.replace(/`/g,'')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
 await conn.query(`USE \`${db.replace(/`/g,'')}\``);
 await conn.query(`CREATE TABLE IF NOT EXISTS branches (id CHAR(36) PRIMARY KEY, name VARCHAR(150) NOT NULL, code VARCHAR(30) NOT NULL UNIQUE, address TEXT, timezone VARCHAR(80) DEFAULT 'Asia/Dhaka', status VARCHAR(30) DEFAULT 'active', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`);
 await conn.query(`CREATE TABLE IF NOT EXISTS users (id CHAR(36) PRIMARY KEY, name VARCHAR(150) NOT NULL, email VARCHAR(190) NOT NULL UNIQUE, password_hash VARCHAR(255) NOT NULL, role VARCHAR(50) NOT NULL DEFAULT 'receptionist', branch_id CHAR(36) NULL, status VARCHAR(30) DEFAULT 'active', last_login DATETIME NULL, token_epoch INT NOT NULL DEFAULT 0, mfa_secret VARCHAR(80) NULL, mfa_enabled TINYINT(1) NOT NULL DEFAULT 0, must_change_password TINYINT(1) NOT NULL DEFAULT 0, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (branch_id) REFERENCES branches(id))`);
 await conn.query(`CREATE TABLE IF NOT EXISTS resource_records (id CHAR(36) PRIMARY KEY, module_key VARCHAR(60) NOT NULL, branch_id CHAR(36) NULL, payload JSON NOT NULL, status VARCHAR(40) DEFAULT 'active', created_by CHAR(36) NULL, updated_by CHAR(36) NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, INDEX idx_module_branch(module_key,branch_id), INDEX idx_created(created_at), INDEX idx_module_created(module_key,created_at), INDEX idx_module_branch_created(module_key,branch_id,created_at), FOREIGN KEY (branch_id) REFERENCES branches(id), FOREIGN KEY (created_by) REFERENCES users(id), FOREIGN KEY (updated_by) REFERENCES users(id))`);
 await conn.query(`CREATE TABLE IF NOT EXISTS audit_logs (id CHAR(36) PRIMARY KEY, user_id CHAR(36) NULL, branch_id CHAR(36) NULL, action VARCHAR(80) NOT NULL, module_key VARCHAR(60), record_id CHAR(36), details JSON, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX idx_audit_module(module_key,created_at))`);
 await conn.query(REVOKED_TOKENS_SQL);
 await conn.end(); console.log('Database schema ready.');
}
main().catch(e=>{console.error(e);process.exit(1)});
