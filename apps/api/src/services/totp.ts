import {createHmac,randomBytes,timingSafeEqual} from 'crypto';
// Time-based one-time codes (RFC 6238) — works with Google Authenticator, Microsoft Authenticator, Authy, 1Password…
const ALPHA='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret=()=>{const b=randomBytes(20);let bits='',out='';for(const x of b)bits+=x.toString(2).padStart(8,'0');for(let i=0;i+5<=bits.length;i+=5)out+=ALPHA[parseInt(bits.slice(i,i+5),2)];return out;};
const decode=(s:string)=>{let bits='';for(const c of s.toUpperCase().replace(/[^A-Z2-7]/g,''))bits+=ALPHA.indexOf(c).toString(2).padStart(5,'0');const out:number[]=[];for(let i=0;i+8<=bits.length;i+=8)out.push(parseInt(bits.slice(i,i+8),2));return Buffer.from(out);};
const code=(secret:string,step:number)=>{const buf=Buffer.alloc(8);buf.writeBigUInt64BE(BigInt(step));const h=createHmac('sha1',decode(secret)).update(buf).digest();const o=h[h.length-1]&15;const n=((h[o]&0x7f)<<24)|(h[o+1]<<16)|(h[o+2]<<8)|h[o+3];return String(n%1000000).padStart(6,'0');};
/** Accepts the current code and one step either side (clock drift). */
export function verifyTotp(secret:string,given:string,now=Date.now()){
 const g=String(given||'').replace(/\s/g,'');if(!/^\d{6}$/.test(g))return false;const step=Math.floor(now/30000);
 return [-1,0,1].some(d=>{const a=Buffer.from(code(secret,step+d)),b=Buffer.from(g);return a.length===b.length&&timingSafeEqual(a,b);});
}
export const otpauthUrl=(secret:string,account:string,issuer='Revere Clinic')=>`otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
