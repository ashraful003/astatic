// npm run test:sync -w apps/api      builds once, then runs the steps of sync.e2e.mjs in three parts side by side
import {spawn,execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const HERE=path.dirname(fileURLToPath(import.meta.url)),API=path.resolve(HERE,'..'),DIST=path.join(API,'node_modules','.sync-test');const PARTS=Number(process.env.PARTS)||3;
execFileSync(process.execPath,[path.join(API,'..','..','node_modules','typescript','bin','tsc'),'-p',path.join(API,'tsconfig.json'),'--outDir',DIST],{stdio:'inherit'});
const part=k=>new Promise(done=>{let out='';const p=spawn(process.execPath,[path.join(HERE,'sync.e2e.mjs')],{env:{...process.env,DIST,PART:`${k}/${PARTS}`,PORT_BASE:String((Number(process.env.PORT_BASE)||4100)+(k-1)*20)},stdio:['ignore','pipe','pipe']});
 p.stdout.on('data',d=>{out+=d;});p.stderr.on('data',d=>{out+=d;});p.on('exit',c=>{console.log(`── part ${k}\n${out}`);done(c||0);});});
const codes=await Promise.all(Array.from({length:PARTS},(_,i)=>part(i+1)));process.exit(codes.some(Boolean)?1:0);
