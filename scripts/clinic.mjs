// Starts everything this computer needs and keeps it running: MySQL (when it is not running yet), the API and the web app.
// Nothing here needs the internet. Double-click "Start REVERE.cmd", or: node scripts/clinic.mjs [--no-open] [--db]
// --db starts only MySQL and ends: for putting a backup back while the software is stopped
// Closing the window, or Ctrl+C, stops the API and the web app. MySQL keeps running, so it is never cut off in the middle of a write.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');const api=path.join(root,'apps','api'),web=path.join(root,'apps','web');
const env=(()=>{const out={};try{for(const l of fs.readFileSync(path.join(api,'.env'),'utf8').replace(/^\uFEFF/,'').split(/\r?\n/)){const m=/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l);if(m)out[m[1]]=m[2].replace(/^(["'])(.*)\1$/,'$2');}}catch{}return {...out,...process.env};})();
const API=Number(env.API_PORT||4000),WEB=Number(env.WEB_PORT||3000),DB={host:env.DB_HOST||'127.0.0.1',port:Number(env.DB_PORT||3306)};
const local=['localhost','127.0.0.1','::1'].includes(DB.host);
const say=(who,text)=>console.log(`${new Date().toLocaleTimeString('en-GB')}  ${who.padEnd(6)} ${text}`);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const open=(port,host='127.0.0.1')=>new Promise(r=>{const s=net.connect({port,host});const end=v=>{s.destroy();r(v);};s.setTimeout(1500,()=>end(false));s.on('connect',()=>end(true));s.on('error',()=>end(false));});

// ── MySQL
const mysqld=[env.MYSQLD,'C:/xampp/mysql/bin/mysqld.exe','C:/laragon/bin/mysql/current/bin/mysqld.exe'].find(p=>p&&fs.existsSync(p));
let asked=0;
async function database(){
 if(await open(DB.port,local?'127.0.0.1':DB.host))return true;
 if(!local||!mysqld){if(Date.now()-asked>60_000){asked=Date.now();say('MySQL',local?'is not running, and mysqld.exe was not found. Start MySQL yourself, or set MYSQLD in apps/api/.env.':`at ${DB.host} cannot be reached.`);}return false;}
 if(Date.now()-asked<30_000)return false;asked=Date.now();say('MySQL','is not running: starting it');
 const ini=path.join(path.dirname(mysqld),'my.ini');
 // on its own, not as a child: it goes on when this window is closed
 const p=spawn(mysqld,[...(fs.existsSync(ini)?[`--defaults-file=${ini}`]:[]),'--standalone'],{cwd:path.dirname(mysqld),detached:true,stdio:'ignore',windowsHide:true});p.on('error',e=>say('MySQL',`did not start: ${e.message}`));p.unref();
 for(let i=0;i<60;i++){if(await open(DB.port)){say('MySQL','is running');return true;}await sleep(500);}
 say('MySQL','has not answered yet. Its own error log is in the MySQL data folder.');return false;
}

// ── the API and the web app: started again when they stop, a little later each time they stop at once
const running=new Set();let stopping=false;
function keep(name,args,cwd,port){
 const it={name,port,child:null,wait:1000,note:false};
 it.start=async()=>{if(stopping||it.child)return;
  if(await open(port)){if(!it.note){it.note=true;say(name,`port ${port} is already in use: using what runs there`);}setTimeout(it.start,15_000);return;}
  // Next keeps the pages it has made in .next/server/route-cache, named by route alone, not by build. A page the old web
  // program saved while a new build was being made points at style and script files that build removed, and would come up
  // unstyled on every device: start each time with that cache empty (Next makes the pages again as they are opened).
  if(name==='Web')try{fs.rmSync(path.join(cwd,'.next','server','route-cache'),{recursive:true,force:true});}catch{}
  it.note=false;const at=Date.now();const c=spawn(process.execPath,args,{cwd,stdio:['ignore','pipe','pipe'],windowsHide:true,env:{...process.env,NODE_ENV:name==='Web'?'production':process.env.NODE_ENV||env.NODE_ENV||'production'}});it.child=c;running.add(c);
  for(const s of [c.stdout,c.stderr])s.on('data',b=>{for(const l of String(b).split(/\r?\n/))if(l.trim())say(name,l);});
  c.on('error',e=>say(name,e.message));
  c.on('close',code=>{running.delete(c);it.child=null;if(stopping)return;it.wait=Date.now()-at>60_000?1000:Math.min(30_000,it.wait*2);say(name,`stopped (${code}). Starting it again in ${Math.round(it.wait/1000)} s`);setTimeout(it.start,it.wait);});};
 return it;
}
const stop=()=>{if(stopping)return;stopping=true;say('','stopping');for(const c of running)c.kill();setTimeout(()=>process.exit(0),400);};
process.on('SIGINT',stop);process.on('SIGTERM',stop);process.on('SIGHUP',stop);

if(process.argv.includes('--db'))process.exit(await database()?0:1);
const server=path.join(api,'dist','server.js'),next=[path.join(root,'node_modules','next','dist','bin','next'),path.join(web,'node_modules','next','dist','bin','next')].find(fs.existsSync);
if(!fs.existsSync(server)||!next||!fs.existsSync(path.join(web,'.next','BUILD_ID'))){console.error('The software is not built yet. Run this once in the project folder, with internet:\n  npm install\n  npm run build');process.exit(1);}
const a=keep('API',[server],api,API),w=keep('Web',[next,'start','-p',String(WEB)],web,WEB);
await database();await Promise.all([a.start(),w.start()]);
setInterval(()=>{if(!stopping)void database();},10_000);
for(let i=0;i<120&&!(await open(WEB)&&await open(API));i++)await sleep(500);
const url=`http://localhost:${WEB}`;say('','ready: '+url+'   (leave this window open)');
if(!process.argv.includes('--no-open')&&process.platform==='win32')spawn('cmd',['/c','start','',url],{stdio:'ignore',windowsHide:true}).on('error',()=>{});
