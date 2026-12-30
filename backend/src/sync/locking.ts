// Locking (encrypting) what is already in the database and on disk, when a computer is connected to a host or an admin
// turns protection on. Runs in small steps between other work and can be stopped and started again at any point: reading
// understands both locked and unlocked records.
import {promises as fsp} from 'fs';
import path from 'path';
import {pool,rawPool} from '../db/pool';
import {withTx} from '../db/tx';
import {setMeta} from './state';
import {dataKey,keyPrint,setLocking,fromColumn,toColumn,lockText,openText,isSealedBytes,sealBytes,unsealBytes} from './vault';

const SEALED=`'"enc%'`;
export async function countUnlocked(){
 const [[r]]:any=await rawPool.query(`SELECT (SELECT COUNT(*) FROM resource_records WHERE payload NOT LIKE ${SEALED})+(SELECT COUNT(*) FROM audit_logs WHERE details IS NOT NULL AND details NOT LIKE ${SEALED}) n`);return Number(r.n);
}
let going:Promise<number>|null=null;
export function lockAll(on=true):Promise<number>{if(!going)going=work(on).finally(()=>{going=null;});return going;}
async function work(on:boolean){
 if(on)dataKey();await setMeta('key_print',keyPrint());await setMeta('encrypt',on?'on':'');setLocking(on);let n=0;
 const todo=on?`NOT LIKE ${SEALED}`:`LIKE ${SEALED}`;
 for(const [table,col] of [['resource_records','payload'],['audit_logs','details']] as const){let after='';
  for(;;){const got=await withTx({label:'lock',mode:'pull'},async()=>{
    const [rows]:any=await pool.query(`SELECT id,${col} v FROM ${table} WHERE id>? AND ${col} IS NOT NULL AND ${col} ${todo} ORDER BY id LIMIT 100`,[after]);
    for(const r of rows)await pool.query(`UPDATE ${table} SET ${col}=?${table==='resource_records'?',updated_at=updated_at':''} WHERE id=?`,[toColumn(fromColumn(r.v)),r.id]);
    if(rows.length)after=rows[rows.length-1].id;return rows.length;});
   n+=got;if(!got)break;await new Promise(r=>setTimeout(r,5));}}
 const [us]:any=await rawPool.query('SELECT id,mfa_secret FROM users WHERE mfa_secret IS NOT NULL');
 for(const u of us){const plain=openText(u.mfa_secret);await rawPool.query('UPDATE users SET mfa_secret=? WHERE id=? AND mfa_secret=?',[on?lockText(plain):plain,u.id,u.mfa_secret]);}
 const {photoRoot}=await import('../services/patientphotos.service');const root=photoRoot();
 for(const d of await fsp.readdir(root,{withFileTypes:true}).catch(()=>[]))if(d.isDirectory())for(const f of await fsp.readdir(path.join(root,d.name))){if(f.endsWith('.part'))continue;
  const full=path.join(root,d.name,f);const b=await fsp.readFile(full);if(isSealedBytes(b)===on)continue;await fsp.writeFile(`${full}.lock.part`,on?sealBytes(b):unsealBytes(b));await fsp.rename(`${full}.lock.part`,full);n++;}
 return n;
}
