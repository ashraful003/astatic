const TZ=process.env.CLINIC_TZ||'Asia/Dhaka';
const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const parts=(ms:number)=>fmt.format(ms);
export const clinicToday=(ms:number=Date.now())=>parts(ms).slice(0,10);
export const clinicNow=(ms:number=Date.now())=>{const p=parts(ms);return `${p.slice(0,10)}T${p.slice(11,16)}`;};
export const clinicDay=(v:any)=>{const s=String(v||'');if(!s)return '';return s.endsWith('Z')&&!isNaN(Date.parse(s))?clinicToday(Date.parse(s)):s.slice(0,10);};
