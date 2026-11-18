// Which days (and times) a doctor can be booked, read from MySQL `schedules` and `appointments`.
// Uses the same rules as the booking check in hooks.service.ts (checkAppointment), so the calendar never offers
// a day the server would refuse:
//  • weekly "available" rows → the doctor works only on those weekdays, inside those hours (no rows → any day, 10:00–19:00)
//  • "blocked" / "leave" / "holiday" date ranges → not available that day
//  • active appointments of the doctor → those times are already booked
import {findAll,ACTIVE_APPT} from './hooks.service';
import {HttpError} from './record.service';

const DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const same=(a:any,b:any)=>String(a??'').trim()!==''&&String(a).trim().toLowerCase()===String(b??'').trim().toLowerCase();
const ymd=/^\d{4}-\d{2}-\d{2}$/;

export type DayInfo={available:boolean;reason?:string;windows:[string,string][];booked:{start:string;minutes:number}[]};

export async function doctorAvailability(doctor:string,from:string,to:string,exclude?:string){
 if(!doctor.trim())throw new HttpError(400,'Choose a doctor');
 if(!ymd.test(from)||!ymd.test(to)||to<from)throw new HttpError(400,'from and to must be dates (YYYY-MM-DD)');
 const start=Date.parse(from+'T00:00:00Z'),end=Date.parse(to+'T00:00:00Z');
 if((end-start)/864e5>92)throw new HttpError(400,'Ask for at most 3 months at a time');

 const sched=await findAll('schedules',r=>r.status==='active'&&same(r.payload.doctor,doctor));
 const avail=sched.filter(r=>r.payload.type==='available');
 const blocks=sched.filter(r=>['blocked','leave','holiday'].includes(r.payload.type));
 const appts=await findAll('appointments',r=>r.id!==exclude&&ACTIVE_APPT.includes(r.status)&&same(r.payload.doctor,doctor)&&String(r.payload.dateTime).slice(0,10)>=from&&String(r.payload.dateTime).slice(0,10)<=to);
 const slotMinutes=Number(avail.find(r=>Number(r.payload.slotMinutes)>0)?.payload.slotMinutes)||30;

 const days:Record<string,DayInfo>={};
 for(let t=start;t<=end;t+=864e5){
  const d=new Date(t).toISOString().slice(0,10);const dow=DOW[new Date(t).getUTCDay()];
  const booked=appts.filter(a=>String(a.payload.dateTime).slice(0,10)===d).map(a=>({start:String(a.payload.dateTime).slice(11,16),minutes:Number(a.payload.duration)||30}));
  const b=blocks.find(x=>String(x.payload.dateFrom||'')<=d&&d<=String(x.payload.dateTo||x.payload.dateFrom||''));
  if(b){days[d]={available:false,reason:`${b.payload.type==='leave'?'On leave':b.payload.type==='holiday'?'Holiday':'Blocked'}${b.payload.reason?`: ${b.payload.reason}`:''}`,windows:[],booked};continue;}
  const dayRows=avail.filter(r=>!r.payload.day||r.payload.day===dow);
  if(avail.length&&!dayRows.length){days[d]={available:false,reason:`Does not work on ${dow}`,windows:[],booked};continue;}
  const windows:[string,string][]=dayRows.length?dayRows.map(r=>[String(r.payload.startTime||'10:00').slice(0,5),String(r.payload.endTime||'18:00').slice(0,5)]):[['10:00','19:00']];
  days[d]={available:true,windows,booked};
 }
 return {doctor,slotMinutes,hoursSet:avail.length>0,days};
}
