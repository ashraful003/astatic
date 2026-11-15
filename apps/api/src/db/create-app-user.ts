// Creates a MySQL login that can only touch the clinic database (instead of running the app as "root").
//   ROOT_USER=root ROOT_PASSWORD=... npm run db:app-user -w apps/api
// It prints nothing secret: the new password is written into apps/api/.env (DB_USER / DB_PASSWORD).
import mysql from 'mysql2/promise';import dotenv from 'dotenv';import {randomBytes} from 'crypto';import fs from 'fs';import path from 'path';
dotenv.config();
(async()=>{
 const host=process.env.DB_HOST||'127.0.0.1',port=Number(process.env.DB_PORT||3306),db=(process.env.DB_NAME||'revere_clinic').replace(/[^A-Za-z0-9_]/g,'');
 const user=(process.env.APP_DB_USER||'revere_app').replace(/[^A-Za-z0-9_]/g,'');
 const conn=await mysql.createConnection({host,port,user:process.env.ROOT_USER||'root',password:process.env.ROOT_PASSWORD||''});
 const pw=randomBytes(18).toString('base64url');
 for(const h of ['localhost','127.0.0.1','%'].slice(0,2)){
  await conn.query(`CREATE USER IF NOT EXISTS ?@? IDENTIFIED BY ?`,[user,h,pw]);
  await conn.query(`ALTER USER ?@? IDENTIFIED BY ?`,[user,h,pw]);
  await conn.query(`GRANT ALL PRIVILEGES ON \`${db}\`.* TO ?@?`,[user,h]);
 }
 await conn.query('FLUSH PRIVILEGES');await conn.end();
 const envFile=path.resolve(__dirname,'../../.env');let env=fs.existsSync(envFile)?fs.readFileSync(envFile,'utf8'):'';
 const set=(k:string,v:string)=>{env=new RegExp(`^${k}=.*$`,'m').test(env)?env.replace(new RegExp(`^${k}=.*$`,'m'),`${k}=${v}`):env+`${env.endsWith('\n')||!env?'':'\n'}${k}=${v}\n`;};
 set('DB_USER',user);set('DB_PASSWORD',pw);fs.writeFileSync(envFile,env);
 console.log(`MySQL user "${user}" can now use only the "${db}" database. DB_USER and DB_PASSWORD were saved in apps/api/.env. Restart the API.`);
})().catch(e=>{console.error('Could not create the database user:',e.message);process.exit(1);});
