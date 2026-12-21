import {createInterface} from 'readline';
/** one question in the terminal; hidden: what is typed is not shown */
export function ask(question:string,hidden=false):Promise<string>{
 const r=createInterface({input:process.stdin,output:process.stdout,terminal:!!process.stdin.isTTY});
 return new Promise(done=>{r.question(question,a=>{r.close();if(hidden)process.stdout.write('\n');done(a);});
  if(hidden)(r as any)._writeToOutput=()=>{};});
}
