// Weather for the Home greeting: the clinic's town, taken from its address (or else its time zone), looked up on Open-Meteo.
// Answers are kept for a while, so opening Home again does not ask again. WEATHER=off stops all outside calls.
// Open-Meteo's free service is for non-commercial use: OPEN_METEO_API_KEY switches to its paid service.
import {getOrg} from './orgsettings';

type Spot={name:string;country:string;latitude:number;longitude:number};
export type Weather={place:string;temperature:number;code:number;isDay:boolean;at:string};

const PLACE_TTL=24*3600e3,WEATHER_TTL=15*60e3,FAIL_TTL=5*60e3;
const spots=new Map<string,{at:number;spot:Spot|null}>();
let last:{key:string;at:number;w:Weather|null}|null=null;
let pending:Promise<Weather|null>|null=null;

const apiKey=()=>String(process.env.OPEN_METEO_API_KEY||'').trim();
const base=(free:string,paid:string)=>apiKey()?paid:free;
async function getJson(url:string):Promise<any>{
 const k=apiKey();
 const r=await fetch(k?`${url}&apikey=${encodeURIComponent(k)}`:url,{signal:AbortSignal.timeout(6000)});
 if(!r.ok)throw new Error(`weather service answered ${r.status}`);
 return r.json();
}

// "House 12, Road 5, Gulshan-1, Dhaka 1212, Bangladesh" → Bangladesh, Dhaka, Gulshan, Road, House; then the time zone's city
// (Asia/Dhaka → Dhaka). Words with digits in them (house numbers, post codes such as LE1 1AA) are left out.
export function placeNames(address:string,timezone:string):string[]{
 const parts=String(address||'').split(/\n|,/).map(s=>s.split(/[\s-]+/).filter(w=>w&&!/\d/.test(w)).map(w=>w.replace(/[^\p{L}']/gu,'')).filter(Boolean).join(' ')).filter(s=>s.length>=3);
 const tz=String(timezone||'').includes('/')?String(timezone).split('/').pop()!.replace(/_/g,' ').trim():'';
 return [...new Set([...parts.reverse(),...(tz?[tz]:[])])].slice(0,6);
}

// only a town (or part of one) in the clinic's own time zone counts, so a country or region in the address,
// or a word like "Road" that is also a town somewhere else in the world, is passed over
async function findSpot(name:string,timezone:string):Promise<Spot|null>{
 const id=`${name.toLowerCase()}|${timezone}`;const hit=spots.get(id);if(hit&&Date.now()-hit.at<(hit.spot?PLACE_TTL:FAIL_TTL))return hit.spot;
 const d=await getJson(`${base('https://geocoding-api.open-meteo.com','https://customer-geocoding-api.open-meteo.com')}/v1/search?name=${encodeURIComponent(name)}&count=10&language=en&format=json`);
 const r=(d?.results||[]).find((x:any)=>/^PPL/.test(String(x.feature_code||''))&&(!timezone.includes('/')||x.timezone===timezone));
 const spot=r?{name:String(r.name),country:String(r.country||''),latitude:Number(r.latitude),longitude:Number(r.longitude)}:null;
 spots.set(id,{at:Date.now(),spot});return spot;
}

async function load(key:string,names:string[],timezone:string):Promise<Weather|null>{
 let w:Weather|null=null;
 try{
  let spot:Spot|null=null;for(const n of names){spot=await findSpot(n,timezone);if(spot)break;}
  if(spot){
   const d=await getJson(`${base('https://api.open-meteo.com','https://customer-api.open-meteo.com')}/v1/forecast?latitude=${spot.latitude}&longitude=${spot.longitude}&current=temperature_2m,weather_code,is_day&timezone=auto`);
   const c=d?.current||{};
   if(Number.isFinite(Number(c.temperature_2m)))w={place:[spot.name,spot.country].filter(Boolean).join(', '),temperature:Number(c.temperature_2m),code:Number(c.weather_code)||0,isDay:Number(c.is_day)!==0,at:String(c.time||'')};
  }
 }catch(e:any){console.warn('weather:',e?.message||e);}
 last={key,at:Date.now(),w};return w;
}

export async function clinicWeather():Promise<Weather|null>{
 if(String(process.env.WEATHER||'').trim().toLowerCase()==='off')return null;
 const o=await getOrg();const tz=String(o.timezone||'').trim();const names=placeNames(o.org_address,tz);if(!names.length)return null;
 const key=`${names.join('|')}|${tz}`;
 if(last&&last.key===key&&Date.now()-last.at<(last.w?WEATHER_TTL:FAIL_TTL))return last.w;
 // several Home pages opening at once share one lookup
 if(!pending)pending=load(key,names,tz).finally(()=>{pending=null;});
 return pending;
}
