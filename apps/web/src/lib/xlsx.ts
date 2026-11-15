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

// ───────── writing a real .xlsx (no library): a "stored" zip of the few XML parts Excel needs
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
const crc32=(d:Uint8Array)=>{let c=0xFFFFFFFF;for(let i=0;i<d.length;i++)c=CRC[(c^d[i])&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0;};
const enc=new TextEncoder();
function zipStore(files:{name:string;data:Uint8Array}[]):Uint8Array{
 const chunks:Uint8Array[]=[];const central:Uint8Array[]=[];let offset=0;
 const u16=(n:number)=>[n&255,(n>>>8)&255],u32=(n:number)=>[n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255];
 for(const f of files){
  const name=enc.encode(f.name);const crc=crc32(f.data);
  const local=new Uint8Array([0x50,0x4b,3,4,...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),...u32(crc),...u32(f.data.length),...u32(f.data.length),...u16(name.length),...u16(0)]);
  chunks.push(local,name,f.data);
  central.push(new Uint8Array([0x50,0x4b,1,2,...u16(20),...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),...u32(crc),...u32(f.data.length),...u32(f.data.length),...u16(name.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(offset)]),name);
  offset+=local.length+name.length+f.data.length;
 }
 const cdSize=central.reduce((s,c)=>s+c.length,0);
 const end=new Uint8Array([0x50,0x4b,5,6,...u16(0),...u16(0),...u16(files.length),...u16(files.length),...u32(cdSize),...u32(offset),...u16(0)]);
 const all=[...chunks,...central,end];const out=new Uint8Array(all.reduce((s,c)=>s+c.length,0));let p=0;for(const c of all){out.set(c,p);p+=c.length;}return out;
}
const esc=(s:any)=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const colName=(i:number)=>{let s='';for(i++;i>0;i=Math.floor((i-1)/26))s=String.fromCharCode(65+((i-1)%26))+s;return s;};
export type XSheet={name:string;rows:string[][];widths?:number[];headerRows?:number;note?:boolean};
// Every value is written as text, so phone numbers keep their leading 0 and nothing turns into a date by accident.
export function buildXlsx(sheets:XSheet[]):Blob{
 const sheetXml=(s:XSheet)=>{
  const hdr=s.headerRows??1;
  const cols=s.widths?`<cols>${s.widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols>`:'';
  const rows=s.rows.map((r,ri)=>`<row r="${ri+1}"${ri<hdr?' ht="24" customHeight="1"':''}>${r.map((v,ci)=>`<c r="${colName(ci)}${ri+1}" t="inlineStr" s="${ri<hdr?1:s.note?3:0}"><is><t xml:space="preserve">${esc(v)}</t></is></c>`).join('')}</row>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"${''}><pane ySplit="${hdr}" topLeftCell="A${hdr+1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${rows}</sheetData></worksheet>`;
 };
 const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF475569"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF17343B"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="49" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
 const files=[
  {name:'[Content_Types].xml',data:enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`)},
  {name:'_rels/.rels',data:enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`)},
  {name:'xl/workbook.xml',data:enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s,i)=>`<sheet name="${esc(s.name.slice(0,31))}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`)},
  {name:'xl/_rels/workbook.xml.rels',data:enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`)},
  {name:'xl/styles.xml',data:enc.encode(styles)},
  ...sheets.map((s,i)=>({name:`xl/worksheets/sheet${i+1}.xml`,data:enc.encode(sheetXml(s))}))];
 return new Blob([zipStore(files) as BlobPart],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
export function downloadXlsx(filename:string,sheets:XSheet[]){const a=document.createElement('a');a.href=URL.createObjectURL(buildXlsx(sheets));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);}
