// This computer's own key, and everything that is locked with it: client records in the local database, client photos on
// the disk, backups, and the pass this device shows to the host server.
//
// The key is made once and kept in storage/keys/data.key. On Windows the file is locked to the Windows account the
// software runs under (DPAPI), so a copied disk or a copied folder is no use without that account. The recovery key is
// the same key written out for a person to keep somewhere safe: it is what opens a backup on another computer.
import fs from 'fs';
import path from 'path';
import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'crypto';
import {deflateRawSync,inflateRawSync} from 'zlib';
import {execFileSync} from 'child_process';

export const storageDir=()=>path.resolve(process.env.APP_STORAGE_DIR||path.join(__dirname,'..','..','storage'));
const keyFile=()=>path.join(storageDir(),'keys','data.key');

const dpapi=(way:'Protect'|'Unprotect',b64:string)=>execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
 `Add-Type -AssemblyName System.Security;$b=[Convert]::FromBase64String([Console]::In.ReadToEnd().Trim());$o=[Security.Cryptography.ProtectedData]::${way}($b,$null,'CurrentUser');[Console]::Out.Write([Convert]::ToBase64String($o))`],
 {input:b64,encoding:'utf8',windowsHide:true,timeout:30000,stdio:['pipe','pipe','ignore']}).trim();

let key:Buffer|null=null;let kind='';
/** use another key for this process only (opening a backup that was made on another computer) */
export const useKey=(k:Buffer)=>{key=k;kind='given';};
export function dataKey():Buffer{
 if(key)return key;
 const file=keyFile();
 if(fs.existsSync(file)){
  const j=JSON.parse(fs.readFileSync(file,'utf8'));
  let raw:string;try{raw=j.kind==='dpapi'?dpapi('Unprotect',j.data):String(j.data);}
  catch{throw new Error('This computer’s data key could not be opened. It only opens under the Windows account that made it. Start the software with that account, or restore a backup with the recovery key.');}
  key=Buffer.from(raw,'base64');kind=j.kind;
  if(key.length!==32){key=null;throw new Error('This computer’s data key file is damaged.');}
  return key;
 }
 const k=randomBytes(32);writeKey(k);return dataKey();
}
export function writeKey(k:Buffer){
 const file=keyFile();fs.mkdirSync(path.dirname(file),{recursive:true});
 let j={v:1,kind:'plain',data:k.toString('base64')};
 if(process.platform==='win32'&&process.env.DATA_KEY_PLAIN!=='on'){try{j={v:1,kind:'dpapi',data:dpapi('Protect',k.toString('base64'))};}catch{console.warn('[vault] Windows could not lock the key file; it is kept readable by this Windows account only.');}}
 // never write over a key: whatever it locked would be lost
 fs.writeFileSync(file,JSON.stringify(j),{flag:'wx',mode:0o600});key=null;
}
export const keyExists=()=>fs.existsSync(keyFile());
export const keyKind=()=>{dataKey();return kind;};
export const keyPrint=(k=dataKey())=>createHash('sha256').update('print').update(k).digest('hex').slice(0,12);

const A32='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function recoveryKey(){
 let bits='';for(const b of dataKey())bits+=b.toString(2).padStart(8,'0');bits=bits.padEnd(Math.ceil(bits.length/5)*5,'0');
 return bits.match(/.{5}/g)!.map(x=>A32[parseInt(x,2)]).join('').match(/.{1,4}/g)!.join('-');
}
export function keyFromRecovery(text:string):Buffer{
 let bits='';for(const c of text.toUpperCase().replace(/[^A-Z0-9]/g,'')){const i=A32.indexOf(c);if(i<0)throw new Error('That is not a recovery key.');bits+=i.toString(2).padStart(5,'0');}
 const b=(bits.match(/.{8}/g)||[]).slice(0,32).map(x=>parseInt(x,2));
 if(b.length!==32)throw new Error('The recovery key is not complete.');
 return Buffer.from(b);
}

// ── text (AES-256-GCM: unreadable without the key, and any change to it is noticed)
export function seal(text:string,k=dataKey()):string{
 const iv=randomBytes(12);const zip=text.length>2048;const c=createCipheriv('aes-256-gcm',k,iv);
 const body=Buffer.concat([c.update(zip?deflateRawSync(text):Buffer.from(text,'utf8')),c.final()]);
 return (zip?'enc2:':'enc1:')+Buffer.concat([iv,c.getAuthTag(),body]).toString('base64');
}
export const isSealed=(s:unknown):s is string=>typeof s==='string'&&/^enc[12]:/.test(s);
export function unseal(s:string,k=dataKey()):string{
 const b=Buffer.from(s.slice(5),'base64');const d=createDecipheriv('aes-256-gcm',k,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));
 const out=Buffer.concat([d.update(b.subarray(28)),d.final()]);
 return (s.startsWith('enc2:')?inflateRawSync(out):out).toString('utf8');
}

/** a short secret kept in a column of its own (two-step sign-in) */
export const lockText=(v:string)=>lock&&v?seal(v):v;
export const openText=(v:any)=>isSealed(v)?unseal(v):v;

// ── files (client photos)
const FILE_MARK=Buffer.from('RVF1');
export const isSealedBytes=(b:Buffer)=>b.length>=32&&b.subarray(0,4).equals(FILE_MARK);
export function sealBytes(b:Buffer,k=dataKey()){const iv=randomBytes(12);const c=createCipheriv('aes-256-gcm',k,iv);const body=Buffer.concat([c.update(b),c.final()]);return Buffer.concat([FILE_MARK,iv,c.getAuthTag(),body]);}
export function unsealBytes(b:Buffer,k=dataKey()){
 if(!isSealedBytes(b))return b;
 const d=createDecipheriv('aes-256-gcm',k,b.subarray(4,16));d.setAuthTag(b.subarray(16,32));return Buffer.concat([d.update(b.subarray(32)),d.final()]);
}

// ── a record's payload (and audit details) as it is kept in the database
let lock=false;
/** whether new records are locked. Reading always understands both kinds, so it can be switched on with data already there */
export const setLocking=(on:boolean)=>{lock=on;if(on)dataKey();};
export const locking=()=>lock;
export const toColumn=(v:any):string=>{const j=JSON.stringify(v??{});return lock?JSON.stringify(seal(j)):j;};
export function fromColumn(v:any):any{
 if(typeof v==='string'){if(v.startsWith('"enc'))v=JSON.parse(v);if(isSealed(v))return JSON.parse(unseal(v));return JSON.parse(v||'{}');}
 return v??{};
}
