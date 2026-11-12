// Minimal .xlsx reader (no dependencies): unzips the workbook in the browser and returns the first sheet as rows of text.
const u16=(d:DataView,o:number)=>d.getUint16(o,true);
const u32=(d:DataView,o:number)=>d.getUint32(o,true);

async function inflate(raw:Uint8Array):Promise<Uint8Array>{
 const ds=new (globalThis as any).DecompressionStream('deflate-raw');
 const stream=new Blob([raw as BlobPart]).stream().pipeThrough(ds);
 return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unzip(buf:ArrayBuffer):Promise<Record<string,Uint8Array>>{
 const d=new DataView(buf);const bytes=new Uint8Array(buf);
 let eocd=-1;for(let i=buf.byteLength-22;i>=Math.max(0,buf.byteLength-66000);i--){if(u32(d,i)===0x06054b50){eocd=i;break;}}
 if(eocd<0)throw new Error('Not a valid .xlsx file');
 const count=u16(d,eocd+10);let p=u32(d,eocd+16);const out:Record<string,Uint8Array>={};
 for(let n=0;n<count;n++){
  if(u32(d,p)!==0x02014b50)break;
  const method=u16(d,p+10),csize=u32(d,p+20),nlen=u16(d,p+28),elen=u16(d,p+30),clen=u16(d,p+32),loff=u32(d,p+42);
  const name=new TextDecoder().decode(bytes.subarray(p+46,p+46+nlen));
  p+=46+nlen+elen+clen;
  if(!/^xl\/(sharedStrings\.xml|workbook\.xml|worksheets\/sheet\d+\.xml)$/.test(name))continue;
  const lnlen=u16(d,loff+26),lelen=u16(d,loff+28);const start=loff+30+lnlen+lelen;
  const data=bytes.subarray(start,start+csize);
  out[name]=method===0?data:await inflate(data);
 }
 return out;
}

const text=(b:Uint8Array)=>new TextDecoder().decode(b);
const colIndex=(ref:string)=>{const m=/^([A-Z]+)/.exec(ref);if(!m)return 0;let n=0;for(const ch of m[1])n=n*26+(ch.charCodeAt(0)-64);return n-1;};

export async function parseXlsx(buf:ArrayBuffer):Promise<string[][]>{
 const files=await unzip(buf);
 const sheetName=Object.keys(files).filter(k=>k.startsWith('xl/worksheets/')).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))[0];
 if(!sheetName)throw new Error('No worksheet found in this file');
 const parser=new DOMParser();
 const shared:string[]=[];
 if(files['xl/sharedStrings.xml']){
  const doc=parser.parseFromString(text(files['xl/sharedStrings.xml']),'application/xml');
  doc.querySelectorAll('si').forEach(si=>{shared.push(Array.from(si.querySelectorAll('t')).map(t=>t.textContent||'').join(''));});
 }
 const sheet=parser.parseFromString(text(files[sheetName]),'application/xml');
 const rows:string[][]=[];
 sheet.querySelectorAll('sheetData > row').forEach(r=>{
  const row:string[]=[];
  r.querySelectorAll(':scope > c').forEach(c=>{
   const idx=colIndex(c.getAttribute('r')||'A1');const t=c.getAttribute('t');let v='';
   if(t==='s')v=shared[Number(c.querySelector('v')?.textContent)]??'';
   else if(t==='inlineStr')v=Array.from(c.querySelectorAll('t')).map(x=>x.textContent||'').join('');
   else v=c.querySelector('v')?.textContent??'';
   while(row.length<idx)row.push('');row[idx]=v.trim();
  });
  rows.push(row);
 });
 const width=Math.max(0,...rows.map(r=>r.length));
 return rows.filter(r=>r.some(x=>x!=='')).map(r=>Array.from({length:width},(_,i)=>r[i]??''));
}
