// Minimal RFC-4180 CSV parser (quotes, commas, newlines inside quotes).
export function parseCsv(text:string):string[][]{
 const rows:string[][]=[];let row:string[]=[];let cur='';let q=false;const s=text.replace(/^﻿/,'');
 for(let i=0;i<s.length;i++){const c=s[i];
  if(q){if(c==='"'){if(s[i+1]==='"'){cur+='"';i++;}else q=false;}else cur+=c;}
  else if(c==='"')q=true;else if(c===','){row.push(cur);cur='';}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(cur);cur='';if(row.some(x=>x!==''))rows.push(row);row=[];}
  else cur+=c;}
 row.push(cur);if(row.some(x=>x!==''))rows.push(row);return rows;
}
