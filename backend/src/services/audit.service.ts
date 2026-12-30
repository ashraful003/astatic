import { pool } from '../db/pool';
import { randomUUID } from 'crypto';
import { withTx } from '../db/tx';
import { ready } from '../sync/state';
import { toColumn } from '../sync/vault';
import { trackAudit } from '../sync/capture';
export async function audit(userId:string|null,branchId:string|null,action:string,module:string|null,recordId:string|null,details:any={}){
 if(process.env.NODE_ENV==='test') return;
 await ready();
 await withTx({label:'audit'},async()=>{
  const row={id:randomUUID(),user_id:userId,branch_id:branchId,action,module_key:module,record_id:recordId,details,created_at:new Date().toISOString()};
  await pool.query('INSERT INTO audit_logs(id,user_id,branch_id,action,module_key,record_id,details) VALUES(?,?,?,?,?,?,?)',
   [row.id,userId,branchId,action,module,recordId,toColumn(details)]);
  trackAudit(row);});
}
