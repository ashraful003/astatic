// HTML → PDF with the Chrome or Edge already installed on this computer (the browser's own "print to PDF").
// No PDF package is needed, and the PDF looks exactly like the printed page, Bangla text and ৳ included.
// Set PDF_BROWSER in .env to the browser's full path if it is installed somewhere unusual.
import {execFile} from 'child_process';
import {existsSync,promises as fs} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {pathToFileURL} from 'url';
import {HttpError} from './record.service';

function candidates():string[]{
 if(process.platform==='win32'){
  const pf=process.env.ProgramFiles||'C:\\Program Files',pf86=process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)',local=process.env.LOCALAPPDATA||'';
  return [`${pf}\\Google\\Chrome\\Application\\chrome.exe`,`${pf86}\\Google\\Chrome\\Application\\chrome.exe`,local?`${local}\\Google\\Chrome\\Application\\chrome.exe`:'',
   `${pf86}\\Microsoft\\Edge\\Application\\msedge.exe`,`${pf}\\Microsoft\\Edge\\Application\\msedge.exe`];
 }
 if(process.platform==='darwin')return ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge','/Applications/Chromium.app/Contents/MacOS/Chromium'];
 return ['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser','/snap/bin/chromium','/usr/bin/microsoft-edge'];
}
export function pdfBrowser():string{
 const own=String(process.env.PDF_BROWSER||'').trim();
 if(own)return existsSync(own)?own:'';
 return candidates().find(p=>!!p&&existsSync(p))||'';
}

export async function htmlToPdf(html:string):Promise<Buffer>{
 const bin=pdfBrowser();
 if(!bin)throw new HttpError(503,'Cannot make the PDF: Google Chrome or Microsoft Edge was not found on the server. Install one, or set PDF_BROWSER in apps/api/.env to its path.');
 const dir=await fs.mkdtemp(join(tmpdir(),'revere-pdf-'));
 const src=join(dir,'doc.html'),out=join(dir,'doc.pdf');
 try{
  await fs.writeFile(src,html,'utf8');
  const args=['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-extensions','--disable-sync','--mute-audio',
   // a profile of its own, so a Chrome window the user has open is never touched
   `--user-data-dir=${join(dir,'profile')}`,
   // the page carries everything it shows (the logo is inlined), so nothing may go out to the network
   '--proxy-server=127.0.0.1:9','--proxy-bypass-list=<-loopback>',
   '--no-pdf-header-footer',`--print-to-pdf=${out}`];
  if(process.platform==='linux'&&typeof process.getuid==='function'&&process.getuid()===0)args.push('--no-sandbox');
  args.push(pathToFileURL(src).href);
  await new Promise<void>((ok,fail)=>{execFile(bin,args,{timeout:45000,windowsHide:true},err=>err?fail(err):ok());});
  const pdf=await fs.readFile(out).catch(()=>null);
  if(!pdf||pdf.subarray(0,5).toString('latin1')!=='%PDF-')throw new HttpError(500,'Cannot make the PDF: the browser did not write a file.');
  return pdf;
 }catch(e:any){
  if(e instanceof HttpError)throw e;
  throw new HttpError(500,`Cannot make the PDF: ${e?.killed?'the browser took too long':String(e?.message||e).split('\n')[0]}`);
 }finally{
  // the browser can hold its profile files for a moment after it exits, hence the retries
  await fs.rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:200}).catch(()=>{});
 }
}
