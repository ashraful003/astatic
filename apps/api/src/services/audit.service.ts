import { pool } from '../db/pool';
import { randomUUID } from 'crypto';
export async function audit(userId:string|null,branchId:string|null,action:string,module:string|null,recordId:string|null,details:any={}){
 if(process.env.NODE_ENV==='test') return;
 await pool.query('INSERT INTO audit_logs(id,user_id,branch_id,action,module_key,record_id,details) VALUES(?,?,?,?,?,?,?)',
 [randomUUID(),userId,branchId,action,module,recordId,JSON.stringify(details)]);
}
