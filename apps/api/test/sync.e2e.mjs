// npm run test:sync -w apps/api
// The whole sync, for real: its own MariaDB (never the clinic's), a host server and two clinic computers, with a line
// between them that this test cuts, slows and breaks. It checks what must hold afterwards: every copy the same, stock
// equal to its movements, invoices equal to their payments, and nothing lost or counted twice.
//   MARIADB_BIN   folder with mysqld and mariadb-install-db (default C:\xampp\mysql\bin)
//   PART=1/3      only a third of the steps, so three runs (each with its own PORT_BASE) can go side by side
//   DIST          a finished build to use (default: makes its own)
//   HOLD=1        stay up afterwards, to look at it in a browser: computer A is on PORT_BASE+2, B on +3, the host on PORT_BASE,
//                 and http://127.0.0.1:(PORT_BASE+8)/cut, /join, /new (an empty third computer) and /end work the test
//   KEEP=1        leave the test folder for a look afterwards     ONLY=text   run only steps with this text (setup always runs)
import {spawn,execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import mysql from 'mysql2/promise';

const API=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BIN=process.env.MARIADB_BIN||'C:/xampp/mysql/bin',WIN=process.platform==='win32',exe=n=>path.join(BIN,WIN?`${n}.exe`:n);
const DIR=fs.mkdtempSync(path.join(process.env.SYNC_TEST_DIR||os.tmpdir(),'revere-sync-'));
const BASE=Number(process.env.PORT_BASE)||4100;const P={db:BASE+9,host:BASE,line:BASE+1,a:BASE+2,b:BASE+3,c:BASE+4};
const LOGIN={email:'admin@revere.local',password:'Revere@12345'};   // the demo login of the seed script
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(what,f,ms=60_000,every=250)=>{const t=Date.now();let last;for(;;){try{const v=await f();if(v)return v;}catch(e){last=e;}if(Date.now()-t>ms)throw new Error(`Timed out waiting for: ${what}${last?` (${last.message})`:''}`);await sleep(every);}};
const same=(a,b,what)=>{if(a!==b)throw new Error(`${what}: expected ${b}, got ${a}`);};
const ok=(v,what)=>{if(!v)throw new Error(what);};
const children=new Set();

// ── MariaDB of its own
let db;
async function startDb(){
 const p=spawn(exe('mysqld'),['--no-defaults',`--datadir=${path.join(DIR,'data')}`,`--port=${P.db}`,'--bind-address=127.0.0.1','--max_allowed_packet=1M','--innodb_buffer_pool_size=64M','--console'],{stdio:['ignore','ignore',fs.openSync(path.join(DIR,'mysqld.log'),'a')],windowsHide:true});
 children.add(p);p.on('exit',()=>children.delete(p));db=p;
 await until('MariaDB',async()=>{const c=await mysql.createConnection({host:'127.0.0.1',port:P.db,user:'root',connectTimeout:1500});await c.end();return true;},60_000);
}
const sql=async(name,q,p)=>{const c=await mysql.createConnection({host:'127.0.0.1',port:P.db,user:'root',database:`t_${name}`,timezone:'+00:00'});try{return (await c.query(q,p))[0];}finally{await c.end();}};

// ── the programs
const envOf=n=>({...Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(path|systemroot|temp|tmp|windir|comspec|pathext|userprofile|appdata|localappdata|home|programfiles.*)$/i.test(k))),
 NODE_ENV:'development',DB_HOST:'127.0.0.1',DB_PORT:String(P.db),DB_USER:'root',DB_PASSWORD:'',DB_NAME:`t_${n}`,API_PORT:String(P[n]),JWT_SECRET:`test-only-${n}-${randomUUID()}`.slice(0,60),
 APP_STORAGE_DIR:path.join(DIR,n),PATIENT_PHOTOS_DIR:path.join(DIR,n,'photos'),DATA_KEY_PLAIN:'on',RATE_LIMIT_MAX:'1000000',LOGIN_FAIL_LIMIT:'1000',SYNC_EVERY_MS:'1500',BACKUP_EVERY_HOURS:'9999',...(n==='host'?{SYNC_ROLE:'host'}:{})});
const envs={};const env=n=>envs[n]||(envs[n]=envOf(n));
const cwd=path.join(DIR,'cwd');fs.mkdirSync(cwd,{recursive:true});   // no .env here, so nothing of the real installation is read
const DIST=path.resolve(process.env.DIST||path.join(API,'node_modules','.sync-test')); // inside the project, so it finds its packages
const run=(n,script,args=[],extra={})=>execFileSync(process.execPath,[path.join(DIST,`${script}.js`),...args],{cwd,env:{...env(n),...extra},encoding:'utf8',stdio:['ignore','pipe','pipe']});
const api={};
async function start(n){
 const log=fs.openSync(path.join(DIR,`${n}.log`),'a');
 const p=spawn(process.execPath,[path.join(DIST,'server.js')],{cwd,env:env(n),stdio:['ignore',log,log],windowsHide:true});children.add(p);p.on('exit',()=>children.delete(p));api[n]=p;
 await until(`${n} to start`,async()=>(await fetch(`http://127.0.0.1:${P[n]}/api/system/health`)).ok,60_000);
}
const kill=async p=>{if(!p||p.exitCode!==null||p.signalCode)return;const gone=new Promise(r=>p.once('exit',r));p.kill('SIGKILL');await gone;}; // like pulling the plug

// ── the line between the computers and the host
const line={mode:'up',swallowed:0};
const lineServer=http.createServer((req,res)=>{
 if(line.mode==='hang')return;
 const go=()=>{const up=http.request({host:'127.0.0.1',port:P.host,path:req.url,method:req.method,headers:req.headers},r=>{
   if(line.mode==='no-reply'&&req.url.includes('/sync/push')){line.swallowed++;r.resume();r.on('end',()=>req.socket.destroy());return;} // the host did it, but nobody hears so
   res.writeHead(r.statusCode,r.headers);r.pipe(res);});up.on('error',()=>req.socket.destroy());req.pipe(up);};
 line.mode==='slow'?setTimeout(go,400):go();});
const sockets=new Set();lineServer.on('connection',s=>{sockets.add(s);s.on('close',()=>sockets.delete(s));});
const cut=async()=>{line.mode='down';await new Promise(r=>{lineServer.close(r);sockets.forEach(s=>s.destroy());});};
const join=(mode='up')=>new Promise((r,no)=>{line.mode=mode;if(lineServer.listening)return r();lineServer.once('error',no);lineServer.listen(P.line,'127.0.0.1',r);});

// ── using the software the way the pages do
const tokens={};
async function call(n,method,url,body,o={}){
 const r=await fetch(`http://127.0.0.1:${P[n]}/api${url}`,{method,headers:{...(o.raw?{'Content-Type':o.type}:body===undefined?{}:{'Content-Type':'application/json'}),...(o.token===null?{}:{Authorization:`Bearer ${o.token||tokens[n]}`}),...(o.id?{'X-Request-Id':o.id}:{}),...(o.headers||{})},body:o.raw||(body===undefined?undefined:JSON.stringify(body))});
 const b=o.bytes?Buffer.from(await r.arrayBuffer()):await r.json().catch(()=>null);
 if(!r.ok&&!o.any)throw Object.assign(new Error(`${n} ${method} ${url} → ${r.status} ${b?.message||''}`),{status:r.status,body:b});
 return o.any?{status:r.status,body:b,headers:r.headers}:b;
}
const signIn=async n=>{tokens[n]=(await call(n,'POST','/auth/login',LOGIN,{token:null})).token;};
const make=(n,key,p)=>call(n,'POST',`/modules/${key}`,p).then(r=>r.data||r);
const act=(n,key,id,a,p={},o)=>call(n,'POST',`/modules/${key}/${id}/actions/${a}`,p,o);
const get=(n,key,id)=>call(n,'GET',`/modules/${key}/${id}`).then(r=>r.data||r);
const status=n=>call(n,'GET','/sync/status');
const syncNow=n=>call(n,'POST','/sync/now',{});
const records=async(n,key)=>(await sql(n,'SELECT id,payload,status FROM resource_records WHERE module_key=?',[key])).map(r=>({id:r.id,status:r.status,p:open(n,r.payload)}));
let vault;const keys={};
function open(n,v){if(typeof v==='string'&&(v.startsWith('"enc')||v.startsWith('enc'))){keys[n]??=Buffer.from(JSON.parse(fs.readFileSync(path.join(DIR,n,'keys','data.key'),'utf8')).data,'base64');return JSON.parse(vault.unseal(v.startsWith('"')?JSON.parse(v):v,keys[n]));}return typeof v==='string'?JSON.parse(v):v;}
const canon=v=>v===null||typeof v!=='object'?JSON.stringify(v)??'null':Array.isArray(v)?`[${v.map(canon).join(',')}]`:`{${Object.keys(v).sort().map(k=>`${k}:${canon(v[k])}`).join(',')}}`;
/** everything the clinic knows, as one fingerprint per record */
async function picture(n){const m=new Map();for(const r of await sql(n,'SELECT id,module_key,payload,status FROM resource_records'))m.set(r.id,`${r.module_key}|${r.status}|${createHash('sha1').update(canon(open(n,r.payload))).digest('hex')}`);
 for(const u of await sql(n,'SELECT id,name,email,role,status,password_hash,token_epoch FROM users'))m.set(`user:${u.id}`,canon(u));for(const a of await sql(n,'SELECT id FROM audit_logs'))m.set(`audit:${a.id}`,'x');return m;}
async function differences(x,y){const a=await picture(x),b=await picture(y);const out=[];for(const [k,v] of a)if(b.get(k)!==v)out.push([k,v,b.get(k)||'-']);for(const k of b.keys())if(!a.has(k))out.push([k,'-',b.get(k)]);return out;}
/** wait until nothing is left to send and all copies are the same */
async function settled(names=['a','b'],ms=30_000){
 let d=[];
 await until('all copies to be the same',async()=>{for(const n of names)await syncNow(n);for(const n of names)await syncNow(n);for(const n of names){const s=await status(n);if(!s.online||s.pending)return false;}
  d=[];for(const n of names)d.push(...(await differences('host',n)).map(x=>[n,...x]));return !d.length;},ms,300).catch(async e=>{for(const x of d.slice(0,8)){console.error('   ',x.join('  '));if(x[1].length===36){for(const n of ['host',x[0]]){const [r]=await sql(n,'SELECT payload FROM resource_records WHERE id=?',[x[1]]);console.error('     ',n,r?JSON.stringify(open(n,r.payload)).slice(0,900):'none');}}}throw new Error(`${e.message}; ${d.length} differences`);});
}
/** the books: stock against its movements, invoices against their payments, packages against their ledger */
const opening=new Map();
async function books(n){
 const near=(a,b)=>Math.abs(Number(a||0)-Number(b||0))<0.011;const bad=[];
 const pays=(await records(n,'payments')).filter(p=>!['failed','voided'].includes(p.status)),refunds=(await records(n,'refunds')).filter(r=>r.status==='processed');
 for(const i of await records(n,'invoices')){if(!i.p.test)continue;const paid=pays.filter(p=>p.p.invoiceNo===i.p.invoiceNo).reduce((s,p)=>s+Number(p.p.amount),0)-refunds.filter(r=>r.p.invoiceNo===i.p.invoiceNo).reduce((s,r)=>s+Number(r.p.amount),0);
  if(!near(paid,i.p.paid))bad.push(`${i.p.invoiceNo}: payments ${paid}, invoice says ${i.p.paid}`);if(!near(i.p.balance,i.p.total-i.p.paid))bad.push(`${i.p.invoiceNo}: balance ${i.p.balance} of ${i.p.total}-${i.p.paid}`);
  if(['finalized','partially_paid','paid'].includes(i.status)){const want=i.p.balance<=0.005?'paid':i.p.paid>0.005?'partially_paid':'finalized';if(i.status!==want)bad.push(`${i.p.invoiceNo}: status ${i.status}, should be ${want}`);}}
 const moves=await records(n,'stockmovements');
 for(const p of await records(n,'products')){if(!opening.has(p.id))continue;const m=moves.filter(x=>x.p.product===p.p.name).reduce((s,x)=>s+Number(x.p.quantity),0);if(!near(p.p.quantity,opening.get(p.id)+m))bad.push(`${p.p.name}: stock ${p.p.quantity}, movements say ${opening.get(p.id)+m}`);}
 const led=await records(n,'packageledger');
 for(const c of await records(n,'customerpackages')){if(!c.p.test)continue;const left=led.filter(l=>l.p.customerPackage===c.id).reduce((s,l)=>s+Number(l.p.sessions),0);if(!near(left,c.p.available))bad.push(`${c.p.customer}: ${c.p.available} sessions left, ledger says ${left}`);}
 const nos=(await records(n,'invoices')).map(i=>i.p.invoiceNo);if(new Set(nos).size!==nos.length)bad.push('two invoices share a number');
 if(bad.length)throw new Error(`${n}: ${bad.slice(0,6).join('; ')}`);
}
const allBooks=async()=>{for(const n of ['host','a','b'])await books(n);};
const mark=async(n,key,id)=>{await call(n,'PATCH',`/modules/${key}/${id}`,{test:true}).catch(()=>{});};
let count=0;
async function product(n,quantity){const p=await make(n,'products',{name:`Test product ${++count}`,sku:`TP-${count}-${Date.now()%1e5}`,quantity:0,reorderLevel:0,sellingPrice:100,location:'Revere Main Branch'});opening.set(p.id,0);await act(n,'products',p.id,'stock_in',{quantity,batchNo:`TB-${count}`,expiryDate:'2031-01-01'});return p;}
async function sale(n,customer,items,pay=0,method='cash',extra={}){
 const i=await make(n,'invoices',{customer});for(const [description,quantity,itemType='product',unitPrice] of items)await act(n,'invoices',i.id,'add_item',{description,itemType,quantity,...(unitPrice?{unitPrice}:{})});
 await act(n,'invoices',i.id,'finalize');if(pay)await act(n,'invoices',i.id,'collect_payment',{amount:pay,method,...extra});return get(n,'invoices',i.id);}
const conflicts=async kind=>(await records('host','syncconflicts')).filter(c=>!kind||c.p.kind===kind);

// ── the steps
// steps with the same group build on each other and stay together
const steps=[];let group=0;const step=(name,f,o={})=>{if(!o.follows)group++;steps.push({name,f,always:o===true||!!o.always,group});};
let shop={};

step('set up: the clinic’s computer has data, the host is empty',async()=>{
 execFileSync(exe('mariadb-install-db'),[`--datadir=${path.join(DIR,'data')}`],{stdio:'ignore',windowsHide:true});await startDb();
 if(!process.env.DIST)execFileSync(process.execPath,[path.join(API,'..','..','node_modules','typescript','bin','tsc'),'-p',path.join(API,'tsconfig.json'),'--outDir',DIST],{stdio:'inherit'});
 vault=await import(`file://${path.join(DIST,'sync','vault.js').replace(/\\/g,'/')}`);vault=vault.default||vault;
 for(const n of ['host','a','b'])run(n,'db/setup');run('a','db/seed');
 shop.code=/code: (\S+)/.exec(run('host','db/host-init'))[1];
 await join();await start('host');await start('a');await signIn('a');
},true);
step('the first computer brings its data to the new host',async()=>{
 const bad=await call('a','POST','/sync/connect',{url:`127.0.0.1:${P.line}`,code:'WRONG-CODE1',name:'Reception'},{any:true});same(bad.status,403,'a wrong code');
 const r=await call('a','POST','/sync/connect',{url:`127.0.0.1:${P.line}`,code:shop.code,name:'Reception'});same(r.mode,'upload','mode');same(r.code,'A','device letter');
 await until('the upload',async()=>!(await status('a')).phase,120_000);await settled(['a']);
 const n=(await picture('host')).size;ok(n>300,`the host has only ${n} records`);console.log(`    ${n} records, users and history lines on both`);
},true);
step('a new, empty computer connects without a sign-in and receives everything',async()=>{
 await signIn('host');const {code}=await call('host','POST','/sync/devices/code',{});
 await start('b');same((await call('b','GET','/sync/public',undefined,{token:null})).fresh,true,'fresh');
 const r=await call('b','POST','/sync/connect',{url:`http://127.0.0.1:${P.line}`,code,name:'Doctor room'},{token:null});same(r.mode,'fill','mode');same(r.code,'B','device letter');
 await until('the data',async()=>!(await call('b','GET','/sync/public',undefined,{token:null})).phase,120_000);
 await signIn('b');await settled();
},true);
step('what is in the database of a connected computer cannot be read without the key',async()=>{
 await until('locking to finish',async()=>{for(const n of ['a','b']){const [r]=await sql(n,"SELECT COUNT(*) n FROM resource_records WHERE payload NOT LIKE '\"enc%'");if(Number(r.n))return false;}return true;},30_000);
 const [r]=await sql('b',"SELECT COUNT(*) n FROM audit_logs WHERE details NOT LIKE '\"enc%'");same(Number(r.n),0,'readable audit lines');
 const [t]=await sql('b',"SELECT v FROM sync_meta WHERE k='device_token'");ok(/^enc/.test(t.v),'the device key is readable');
});
step('online: a sale on one computer reaches the other by itself',async()=>{
 shop.p=await product('a',50);const i=await sale('a','Online Client',[[shop.p.payload?.name||shop.p.name,2]],200);same(i.status,'paid','status');shop.name=i.payload.lines[0].description;ok(/^INV-A-\d{5}$/.test(i.payload.invoiceNo),`number ${i.payload.invoiceNo}`);
 await until('the sale on the other computer',async()=>(await get('b','invoices',i.id)).status==='paid',20_000);
 same((await get('b','products',shop.p.id)).payload.quantity,48,'stock on the other computer');
 shop.pt=await make('a','patients',{name:'Photo Client',phone:'01711000009'});shop.x=(await call('b','GET','/modules/patients?limit=5')).data.at(-1);await settled();
},true);
step('internet gone: sales, purchase, stock, client, payment, invoice, search and reports go on',async()=>{
 await cut();await until('both to notice',async()=>!(await status('a')).online&&!(await status('b')).online,20_000);
 const s=await status('a');ok(s.reason,'no reason given');ok(s.daysLeft>=29,'days left');
 const pt=await make('a','patients',{name:'Offline Client',phone:'01711000001'});ok(/^\d{6}A\d{3}$/.test(pt.payload.patientCode),`client id ${pt.payload.patientCode}`);
 const i=await sale('a','Offline Client',[[shop.name,3]],100);same(i.status,'partially_paid','status');
 const found=await call('a','GET','/modules/patients?search=Offline%20Client');ok(JSON.stringify(found).includes(pt.id),'search does not find the new client');
 const po=await make('a','purchaseorders',{supplier:'DermaCare Distributors'});ok(po.id,'purchase order');
 const pdf=await call('a','GET',`/modules/invoices/${i.id}/preview`);ok(JSON.stringify(pdf).includes(i.payload.invoiceNo),'invoice to print');
 ok((await call('a','GET','/system/dashboard',undefined,{any:true})).status<500,'dashboard');
 const no=await call('a','POST','/modules/users/actions/invite',{name:'X',email:'x@x.test',role:'receptionist'},{any:true});same(no.status,409,'new sign-in while offline');
 await signIn('a');   // signing in works without the host
 const st=await status('a');ok(st.pending>=5,`only ${st.pending} waiting`);shop.sold=3;
});
step('meanwhile the other computer sells the same product and works on the same records',async()=>{
 const before=(await get('b','products',shop.p.id)).payload.quantity;ok(before>=48,'the old stock is still shown here');
 await sale('b','Second Client',[[shop.name,5]],500);await make('b','patients',{name:'Offline Client',phone:'01711000001'});
 await call('a','PATCH',`/modules/patients/${shop.x.id}`,{address:'Address from A'});await sleep(1100);await call('b','PATCH',`/modules/patients/${shop.x.id}`,{address:'Address from B',email:'fromb@mail.demo'});
},{follows:true});
step('internet back: everything goes up by itself, stock is right, conflicts are written down',async()=>{
 await join();await until('both online',async()=>(await status('a')).online&&(await status('b')).online,70_000);await settled();
 same((await get('host','products',shop.p.id)).payload.quantity,50-2-3-5,'stock');await allBooks();
 const x=await get('host','patients',shop.x.id);same(x.payload.address,'Address from B','the later change stays');same(x.payload.email,'fromb@mail.demo','the other field');
 const c=(await conflicts('field')).find(c=>c.p.recordId===shop.x.id);ok(c,'the address conflict is not written down');same(c.p.other,'Address from A','the other value');
 ok((await conflicts('client_twice')).length,'the client registered twice is not noticed');
 // choose the other value from the Sync page
 const r=await call('a','POST',`/sync/conflicts/${c.id}`,{use:'other'});same(r.status,'resolved','conflict');await settled();same((await get('b','patients',shop.x.id)).payload.address,'Address from A','chosen value');
},{follows:true});
step('two devices take payment for the same invoice while apart',async()=>{
 const i=await sale('a','Twice Paid',[[shop.name,1]]);await settled();await cut();
 await act('a','invoices',i.id,'collect_payment',{amount:100,method:'cash'});await act('b','invoices',i.id,'collect_payment',{amount:60,method:'cash'});
 await join();await until('online',async()=>(await status('a')).online&&(await status('b')).online,70_000);await settled();
 const h=await get('host','invoices',i.id);same(h.payload.paid,160,'paid');same(h.payload.balance,-60,'balance');ok((await conflicts('overpaid')).some(c=>c.p.recordId===i.id),'overpaid is not reported');await allBooks();
 const j=await sale('a','Half Half',[[shop.name,1]]);await settled();await cut();
 await act('a','invoices',j.id,'collect_payment',{amount:50,method:'cash'});await act('b','invoices',j.id,'collect_payment',{amount:50,method:'cash'});
 await join();await until('online',async()=>(await status('a')).online&&(await status('b')).online,70_000);await settled();same((await get('b','invoices',j.id)).status,'paid','two halves make it paid');await allBooks();
});
step('a one-time step done on both devices counts once (refund, finalize, package session)',async()=>{
 const i=await sale('a','Refund Client',[[shop.name,2]],200);const r=(await act('a','invoices',i.id,'request_refund',{amount:50,reason:'test'})).created[0];await act('a','refunds',r.id,'approve');
 const d=await make('a','invoices',{customer:'Draft Client'});await act('a','invoices',d.id,'add_item',{description:shop.name,itemType:'product',quantity:4});await settled();
 const stock=(await get('host','products',shop.p.id)).payload.quantity;await cut();
 for(const n of ['a','b']){await act(n,'refunds',r.id,'process');await act(n,'invoices',d.id,'finalize');}
 await act('b','invoices',d.id,'collect_payment',{amount:400,method:'cash'});
 await join();await until('online',async()=>(await status('a')).online&&(await status('b')).online,70_000);await settled();
 same((await get('host','invoices',i.id)).payload.paid,150,'refunded once');same((await get('host','products',shop.p.id)).payload.quantity,stock-4,'taken from stock once');same((await get('a','invoices',d.id)).status,'paid','the payment still counts');await allBooks();
});
step('selling more than there is, on two devices',async()=>{
 const p=await product('a',5);await settled();await cut();await sale('a','Oversell A',[[p.payload.name,4]],400);await sale('b','Oversell B',[[p.payload.name,4]],400);
 await join();await until('online',async()=>(await status('a')).online&&(await status('b')).online,70_000);await settled();same((await get('b','products',p.id)).payload.quantity,-3,'stock');ok((await conflicts('stock_negative')).some(c=>c.p.recordId===p.id),'not reported');await allBooks();
});
step('the answer from the host is lost: sent again, counted once',async()=>{
 const before=(await get('host','products',shop.p.id)).payload.quantity;await join('no-reply');const i=await sale('a','Lost Answer',[[shop.name,1]],100);
 await until('some answers to be lost',()=>line.swallowed>=2,30_000);await join('up');await settled();
 same((await get('host','products',shop.p.id)).payload.quantity,before-1,'stock');same((await records('host','payments')).filter(p=>p.p.invoiceNo===i.payload.invoiceNo).length,1,'payments');await allBooks();
});
step('the browser sends the same request twice: done once',async()=>{
 const i=await sale('a','Same Request',[[shop.name,2]]);const id=randomUUID();
 const [x,y]=await Promise.all([act('a','invoices',i.id,'collect_payment',{amount:30,method:'cash'},{id,any:true}),act('a','invoices',i.id,'collect_payment',{amount:30,method:'cash'},{id,any:true})]);
 same(x.status,200,'first');same(y.status,200,'second');ok(x.headers.get('x-replayed')||y.headers.get('x-replayed'),'not answered from the first');same((await get('a','invoices',i.id)).payload.paid,30,'paid');
 const n=randomUUID();const p1=await call('a','POST','/modules/patients',{name:'Double Click',phone:'01711000077'},{id:n}),p2=await call('a','POST','/modules/patients',{name:'Double Click',phone:'01711000077'},{id:n});same((p1.data||p1).id,(p2.data||p2).id,'client');
});
step('the software is killed and started again while offline: nothing is lost',async()=>{
 await cut();const i=await sale('a','Restart Client',[[shop.name,1]],100);const waiting=(await sql('a',"SELECT COUNT(*) n FROM sync_outbox WHERE state='pending'"))[0].n;
 await kill(api.a);await start('a');await signIn('a');const s=await status('a');same(s.pending,Number(waiting)+1,'waiting after the restart (and the sign-in)');same(s.online,false,'online');same((await get('a','invoices',i.id)).status,'paid','the sale');
 await join();await until('online',async()=>(await status('a')).online,70_000);await settled();same((await get('host','invoices',i.id)).status,'paid','on the host');
});
step('the host server goes down and comes back',async()=>{
 await kill(api.host);await until('a to notice',async()=>!(await status('a')).online,20_000);const t=Date.now();const i=await sale('a','Host Down',[[shop.name,1]],100);ok(Date.now()-t<5000,`saving took ${Date.now()-t} ms while the host was down`);
 await start('host');await signIn('host');await until('online',async()=>(await status('a')).online&&(await status('b')).online,70_000);await settled();same((await get('b','invoices',i.id)).status,'paid','on the other computer');await allBooks();
});
step('a slow or hanging host does not hold up the work',async()=>{
 await join('hang');await sleep(1800);const times=[];for(let k=0;k<4;k++){const t=Date.now();await make('a','patients',{name:`Slow ${k}`,phone:`0171200000${k}`});times.push(Date.now()-t);}
 ok(Math.max(...times)<1500,`saving took ${times} ms`);sockets.forEach(s=>s.destroy());await join('slow');await sleep(500);const t=Date.now();await make('a','patients',{name:'Slow 9',phone:'01712000009'});ok(Date.now()-t<1500,'saving waits for the slow host');await join('up');await until('online',async()=>(await status('a')).online,70_000);await settled();
});
step('MySQL is killed in the middle of saving: whole or not at all',async()=>{
 const work=Array.from({length:6},(_,k)=>sale(k%2?'a':'b',`Power ${k}`,[[shop.name,1]],100).catch(()=>null));await sleep(350);await kill(db);await Promise.all(work);
 same((await call('a','GET','/system/health',undefined,{any:true})).status>=500,true,'health while MySQL is off');await startDb();
 await until('the programs to work again',async()=>{for(const n of ['host','a','b'])await call(n,'GET','/modules/invoices?limit=1');return true;},60_000);
 await until('online',async()=>(await status('a')).online&&(await status('b')).online,70_000);await settled();await allBooks();
});
step('one entry the host cannot take does not stop the others, and is shown with a way to try again',async()=>{
 const p=await make('a','patients',{name:'Stuck Client',phone:'01713000001'});await settled();
 await sql('host',"CREATE TRIGGER stuck BEFORE UPDATE ON resource_records FOR EACH ROW IF NEW.id='"+p.id+"' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='test: disk trouble'; END IF");
 await call('a','PATCH',`/modules/patients/${p.id}`,{address:'Will not go'});const q=await make('a','patients',{name:'After Stuck',phone:'01713000002'});
 await until('it to be put aside',async()=>{await syncNow('a');return (await status('a')).failed===1;},60_000,100);
 await until('the next one to arrive',async()=>(await get('host','patients',q.id)).id,20_000);const log=await call('a','GET','/sync/log');ok(log.failed.length===1&&log.failed[0].error,'error log');
 await sql('host','DROP TRIGGER stuck');await call('a','POST','/sync/retry',{});await settled();same((await status('a')).failed,0,'failed');same((await get('b','patients',p.id)).payload.address,'Will not go','after the retry');
});
step('photos: taken offline on one computer, seen on the other',async()=>{
 const jpg=Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0]),Buffer.from(randomUUID().repeat(400))]);await cut();
 await call('a','POST',`/patient-photos/consent?patientId=${shop.pt.id}`,{agreed:true});const {photo}=await call('a','POST',`/patient-photos?patientId=${shop.pt.id}`,undefined,{raw:jpg,type:'image/jpeg'});
 const own=await call('a','GET',`/patient-photos/${photo.id}`,undefined,{bytes:true});ok(own.equals(jpg),'the picture here');
 const dir=path.join(DIR,'a','photos',shop.pt.id);ok(!fs.readFileSync(path.join(dir,fs.readdirSync(dir)[0])).includes(jpg.subarray(4,60)),'the picture on disk is readable');
 await join();await until('online',async()=>(await status('a')).online&&(await status('b')).online,70_000);await settled();
 await until('the picture on the other computer',async()=>(await call('b','GET',`/patient-photos/${photo.id}`,undefined,{bytes:true})).equals(jpg),30_000);
});
step('a change to who may do what is not possible offline, and reaches everyone online',async()=>{
 const all=(await call('host','GET','/modules/roles?limit=100')).data;ok(all.length,'roles');
 const p=await call('a','PUT','/sync/policy',{maxOfflineDays:10,warnDays:3,sessionHours:6});same(p.maxOfflineDays,10,'policy');await settled();same((await call('b','GET','/sync/policy')).maxOfflineDays,10,'policy on the other computer');
 await cut();await until('offline',async()=>!(await status('a')).online,20_000);same((await call('a','PUT','/sync/policy',{maxOfflineDays:90},{any:true})).status,409,'policy offline');await join();await until('online',async()=>(await status('a')).online,70_000);
});
step('too long without the host: locked until it is reached once',async()=>{
 await cut();await kill(api.b);await sql('b',"UPDATE sync_meta SET v=? WHERE k='last_ok_at'",[String(Date.now()-31*864e5)]);await start('b');
 const r=await call('b','POST','/auth/login',LOGIN,{token:null,any:true});same(r.status,403,'sign-in');ok(/host server/.test(r.body.message),r.body.message);same((await call('b','GET','/modules/patients?limit=1',undefined,{any:true})).status,401,'a session from before');
 await join();await until('it to open again',async()=>{await signIn('b');return true;},70_000);await settled();
});
step('a backup, a disaster, and the backup put back on the host: later work comes back from the computers',async()=>{
 const b=await call('host','POST','/sync/safety/backup',{});ok(b.rows>300,'rows in the backup');
 const late=await sale('a','After Backup',[[shop.name,2]],200),edited=shop.x.id;await call('b','PATCH',`/modules/patients/${edited}`,{address:'After the backup'});await settled();const stock=(await get('host','products',shop.p.id)).payload.quantity;
 await kill(api.host);await sql('host',"DELETE FROM resource_records WHERE module_key IN ('patients','invoices','payments')");
 const out=run('host','db/restore',[b.file,'--yes']);ok(/rows are back/.test(out),out);
 await start('host');await signIn('host');await until('online',async()=>(await status('a')).online&&(await status('b')).online,70_000);await settled(['a','b'],120_000);
 same((await get('host','invoices',late.id)).status,'paid','the sale made after the backup');same((await get('host','patients',edited)).payload.address,'After the backup','the change made after the backup');same((await get('host','products',shop.p.id)).payload.quantity,stock,'stock');await allBooks();
});
step('a damaged backup is refused and changes nothing',async()=>{
 const b=await call('a','POST','/sync/safety/backup',{});const f=path.join(DIR,'a','backups',b.file);const x=fs.readFileSync(f);x[Math.floor(x.length/2)]^=1;fs.writeFileSync(`${f}.bad.rvbk`,x);
 await cut();await kill(api.a);const before=(await picture('a')).size;let said='';try{run('a','db/restore',[`${b.file}.bad.rvbk`,'--yes']);}catch(e){said=String(e.stderr);}
 ok(/damaged/.test(said),said||'it was accepted');same((await picture('a')).size,before,'records');shop.back=b.file;
});
step('one computer’s own backup is put back: the newer work comes from the host, no number is used twice',async()=>{
 await start('a');await signIn('a');await join();await until('online',async()=>(await status('a')).online,70_000);const i=await sale('a','Before Rollback',[[shop.name,1]],100);await settled();
 await kill(api.a);run('a','db/restore',[shop.back,'--yes']);await start('a');await signIn('a');await until('online',async()=>(await status('a')).online,70_000);await settled();
 same((await get('a','invoices',i.id)).status,'paid','the newer sale');const j=await sale('a','After Rollback',[[shop.name,1]],100);ok(j.payload.invoiceNo>i.payload.invoiceNo,`${j.payload.invoiceNo} after ${i.payload.invoiceNo}`);await settled();await allBooks();
},{follows:true});
step('many things at once, with the line going up and down',async()=>{
 const p1=await product('a',400),p2=await product('b',400);const pk=(await call('a','GET','/modules/customerpackages?limit=50')).data.find(x=>x.status==='active'&&Number(x.payload.available)>2);const shared=[];for(let k=0;k<4;k++)shared.push(await sale('a',`Shared ${k}`,[[p1.payload.name,1],['Facial',1,'service',900]]));await settled();
 let on=true;const flip=(async()=>{for(let k=0;k<6;k++){await sleep(1500+Math.random()*1500);if(on){await cut();on=false;}else{await join(Math.random()<.4?'slow':'up');on=true;}}await join('up');})();
 const user=async(n,seed)=>{for(let k=0;k<22;k++){const r=Math.random();try{
   if(r<.4)await sale(n,`Rush ${seed}`,[[Math.random()<.5?p1.payload.name:p2.payload.name,1+Math.floor(Math.random()*3)]],Math.random()<.6?100:0);
   else if(r<.6)await act(n,'invoices',shared[k%4].id,'collect_payment',{amount:10+k,method:'cash'});
   else if(r<.75)await call(n,'PATCH',`/modules/patients/${shop.x.id}`,{[k%2?'address':'occupation']:`${seed} ${k}`});
   else if(r<.85&&pk)await act(n,'customerpackages',pk.id,'redeem',{reference:`${seed}-${k}`,service:pk.payload.package});
   else if(r<.93)await act(n,'products',p1.id,'stock_in',{quantity:5,batchNo:`R${seed}${k}`,expiryDate:'2031-01-01'});
   else await make(n,'patients',{name:`Rush ${seed} ${k}`,phone:`0171${seed.charCodeAt(0)}${String(k).padStart(5,'0')}`});
  }catch(e){if(!e.status||e.status>=500)throw e;}}};
 await Promise.all([user('a','A1'),user('a','A2'),user('b','B1'),user('b','B2'),user('host','H1')]);await flip;
 await until('online',async()=>(await status('a')).online&&(await status('b')).online,70_000);await settled(['a','b'],180_000);await allBooks();console.log(`    ${(await records('host','invoices')).length} invoices, ${(await conflicts()).length} conflicts written down`);
});
step('a computer that was removed cannot be used any more',async()=>{
 const {devices}=await call('host','GET','/sync/devices');const b=devices.find(d=>d.code==='B');await call('host','PATCH',`/sync/devices/${b.id}`,{status:'removed'});
 await until('it to lock',async()=>(await call('b','GET','/modules/patients?limit=1',undefined,{any:true})).status===401,30_000);same((await call('b','POST','/auth/login',LOGIN,{token:null,any:true})).status,403,'sign-in');
 await call('host','PATCH',`/sync/devices/${b.id}`,{status:'active'});await until('it to open again',async()=>{await signIn('b');return true;},70_000);
});

// ── go
const only=(process.env.ONLY||'').toLowerCase();let failed=0,passed=0;const began=Date.now();
const portFree=p=>new Promise(r=>{const s=net.createServer();s.once('error',()=>r(false));s.listen(p,'127.0.0.1',()=>s.close(()=>r(true)));});
for(const p of Object.values(P))if(!(await portFree(p))){console.error(`Port ${p} is in use, so the test cannot run.`);process.exit(1);}
try{
 const [part,parts]=(process.env.PART||'1/1').split('/').map(Number);
 for(const s of steps){if(!s.always&&(only&&!s.name.toLowerCase().includes(only)||s.group%parts!==part-1))continue;const t=Date.now();
  try{await s.f();passed++;console.log(`✔ ${s.name} (${((Date.now()-t)/1000).toFixed(1)}s)`);}
  catch(e){failed++;console.log(`✘ ${s.name}\n    ${e.message}`);if(process.env.STACK)console.log(e.stack);if(s.always)break;
   // leave things in order for the next step
   for(const n of ['host','a','b'])if(api[n]&&(api[n].exitCode!==null||api[n].signalCode))await start(n).catch(()=>{});await join('up').catch(()=>{});for(const n of ['host','a','b'])await signIn(n).catch(()=>{});}}
 if(process.env.HOLD)await new Promise(end=>{const does={cut,join:()=>join('up'),new:async()=>{run('c','db/setup');await start('c');return {code:(await call('host','POST','/sync/devices/code',{})).code,address:`127.0.0.1:${P.line}`};},end};
  http.createServer(async(q,r)=>{const f=does[q.url.slice(1)];try{const v=f&&await f();r.writeHead(f?200:404,{'Content-Type':'application/json'}).end(JSON.stringify(v??{ok:!!f}));}catch(e){r.writeHead(500).end(e.message);}}).listen(BASE+8,'127.0.0.1',()=>console.log(`Holding. A: ${P.a}, B: ${P.b}, host: ${P.host}, control: ${BASE+8}`));});
}finally{
 for(const p of [...children])await kill(p).catch(()=>{});lineServer.close();sockets.forEach(s=>s.destroy());
 if(process.env.KEEP||failed)console.log(`Test folder: ${DIR}`);else{fs.rmSync(DIR,{recursive:true,force:true,maxRetries:5,retryDelay:500});}
}
console.log(`\n${passed} passed, ${failed} failed, ${Math.round((Date.now()-began)/1000)}s`);process.exit(failed?1:0);
