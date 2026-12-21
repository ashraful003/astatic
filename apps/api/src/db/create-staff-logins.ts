import dotenv from 'dotenv'; dotenv.config();
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import {randomUUID,randomInt} from 'crypto';
import {pool} from './pool';
import {ROLES} from '../modules/registry';
import {ensureSyncTables,loadState,state} from '../sync/state';
import {fromColumn} from '../sync/vault';

const DEMO:Record<string,string>={'nusrat.jahan@revere.local':'Nusrat@2026','dr.tareq.hasan@revere.local':'Doctor@2026'};
const WORDS=['Amber','Cedar','Coral','Delta','Ember','Falcon','Harbor','Indigo','Jasmine','Lotus','Maple','Orchid','Pearl','River','Saffron','Tiger'];
const newPassword=()=>`${WORDS[randomInt(WORDS.length)]}-${WORDS[randomInt(WORDS.length)]}-${randomInt(1000,9999)}`;

// optional: --only <email or role>[,...] makes logins for just those people, e.g.
// npm run db:staff-logins -w apps/api -- --only dr.tareq.hasan@revere.local,call_center_agent
const onlyArg=(()=>{const i=process.argv.indexOf('--only');const v=i>=0?process.argv[i+1]:process.argv.find(a=>a.startsWith('--only='))?.slice(7);return new Set(String(v||'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean));})();

async function main(){
 await ensureSyncTables();await loadState();
 // with a host server, sign-ins go to every computer: that only happens for the ones made in the app
 if(state.role!=='off')throw new Error('This computer syncs. Please add sign-ins in the app, on Users, while the host server is reachable.');
 const [staff]:any=await pool.query("SELECT payload FROM resource_records WHERE module_key='staff' AND status='active'");
 const [branches]:any=await pool.query('SELECT id,name FROM branches');
 const [users]:any=await pool.query('SELECT LOWER(email) email FROM users');
 const have=new Set(users.map((u:any)=>u.email));
 const created:{name:string;email:string;role:string;password:string}[]=[];const skipped:string[]=[];
 for(const r of staff){
  const p=fromColumn(r.payload);
  const email=String(p.email||'').trim().toLowerCase();const role=String(p.role||'');const name=String(p.name||'').trim();
  if(onlyArg.size&&!onlyArg.has(email)&&!onlyArg.has(role.toLowerCase()))continue;
  if(!email||!name){skipped.push(`${name||'(no name)'}: no email`);continue;}
  if(!ROLES.includes(role)){skipped.push(`${name}: unknown role "${role}"`);continue;}
  if(have.has(email)){skipped.push(`${name}: already has a login`);continue;}
  const password=DEMO[email]||newPassword();
  const branchId=branches.find((b:any)=>b.name===p.branch)?.id||null;
  await pool.query('INSERT INTO users(id,name,email,password_hash,role,branch_id,status) VALUES(?,?,?,?,?,?,"active")',[randomUUID(),name,email,await bcrypt.hash(password,12),role,branchId]);
  have.add(email);created.push({name,email,role,password});
 }
 if(created.length){
  const file=path.resolve(__dirname,'../../../../STAFF-LOGINS.local.md');
  const head=fs.existsSync(file)?'':'# Staff logins (local only, git-ignored)\n\nCreated by `npm run db:staff-logins -w apps/api`. Change these passwords before going live.\n';
  const rows=created.map(c=>`| ${c.name} | ${c.role} | ${c.email} | ${c.password} |`).join('\n');
  fs.appendFileSync(file,`${head}\n## ${new Date().toISOString().slice(0,16).replace('T',' ')}\n\n| Name | Role | Email | Password |\n|---|---|---|---|\n${rows}\n`);
  console.log(`Created ${created.length} login(s); passwords saved to ${file}`);
  for(const c of created)console.log(`  + ${c.email} (${c.role})`);
 }else console.log('No new logins needed.');
 for(const s of skipped)console.log(`  - skipped ${s}`);
 await pool.end();
}
main().catch(e=>{console.error(e);process.exit(1);});
