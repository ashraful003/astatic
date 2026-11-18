'use client';
import {useMeta} from '@/lib/meta';
import {useEffect,useMemo,useState} from 'react';
import {Download,Search,ArrowDownLeft,ArrowUpRight,Wallet,TrendingUp,Receipt} from 'lucide-react';
import {api} from '@/lib/api';
import {money,fmtDate,downloadCsv,pretty} from '@/lib/format';
import {BarChart} from '../reports/charts';
import {useLive} from '@/lib/live';

type Entry={ts:string;id:string;date:string;type:'sale'|'refund'|'expense';ref:string;party:string;method:string;note:string;inn:number;out:number;state:string};
const pad=(n:number)=>String(n).padStart(2,'0');
const ymd=(d:Date)=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const PRESETS:[string,string][]=[['today','Today'],['week','This week'],['month','This month'],['last','Last month'],['year','This year'],['all','All time'],['custom','Custom']];
const range=(p:string,f:string,t:string):[string,string]=>{const n=new Date();switch(p){case 'today':return [ymd(n),ymd(n)];case 'week':{const s=new Date(n);s.setDate(n.getDate()-((n.getDay()+6)%7));return [ymd(s),ymd(n)];}case 'month':return [ymd(new Date(n.getFullYear(),n.getMonth(),1)),ymd(n)];case 'last':return [ymd(new Date(n.getFullYear(),n.getMonth()-1,1)),ymd(new Date(n.getFullYear(),n.getMonth(),0))];case 'year':return [ymd(new Date(n.getFullYear(),0,1)),ymd(n)];case 'all':return ['2000-01-01',ymd(n)];default:return [f||ymd(n),t||ymd(n)];}};
const TYPE:Record<string,[string,string,string]>={sale:['Sale payment','#2F855A','#E4F4EA'],refund:['Refund','#B7791F','#FDF3DC'],expense:['Expense','#C53030','#FCE8E8']};

// The clinic's day book: every taka that came in or went out, in one list, with profit and what is still owed.
export default function DayBookView({refreshKey}:{refreshKey:number}){
 const METHOD:Record<string,string>=Object.fromEntries(((useMeta().lists.paymentMethods||[]) as string[][]).map(x=>[x[0],x[1]]));
 const [pay,setPay]=useState<any[]|null>(null);const [exp,setExp]=useState<any[]|null>(null);const [inv,setInv]=useState<any[]|null>(null);const [err,setErr]=useState('');
 const [preset,setPreset]=useState('month');const [cf,setCf]=useState('');const [ct,setCt]=useState('');const [kind,setKind]=useState<'all'|'in'|'out'>('all');const [method,setMethod]=useState('');const [q,setQ]=useState('');const [show,setShow]=useState(60);
 const [liveTick,setLiveTick]=useState(0);useLive(()=>setLiveTick(x=>x+1),60000);
 useEffect(()=>{setErr('');Promise.all([api<any>('/modules/payments?limit=2000&sort=created_at&dir=DESC'),api<any>('/modules/expenses?limit=1000&sort=created_at&dir=DESC'),api<any>('/modules/invoices?limit=2000')]).then(([a,b,c])=>{setPay(a.data);setExp(b.data);setInv(c.data);}).catch(e=>setErr(e.message));},[refreshKey,liveTick]);
 const [from,to]=useMemo(()=>range(preset,cf,ct),[preset,cf,ct]);

 const all:Entry[]=useMemo(()=>{
  if(!pay||!exp)return [];const out:Entry[]=[];
  for(const r of pay){const p=r.payload;const a=Number(p.amount)||0;const d=String(p.paidAt||r.created_at).slice(0,10);
   if(r.status==='verified'&&a>0)out.push({ts:String(p.paidAt||r.created_at),id:r.id,date:d,type:'sale',ref:p.receiptNo||'',party:p.customer||'—',method:p.method,note:p.invoiceNo?`Invoice ${p.invoiceNo}${p.reference?` · ${p.reference}`:''}`:p.reference||'',inn:a,out:0,state:'verified'});
   else if(r.status==='refunded'&&a<0)out.push({ts:String(p.paidAt||r.created_at),id:r.id,date:d,type:'refund',ref:p.reference||p.receiptNo||'',party:p.customer||'—',method:p.method,note:p.invoiceNo?`Invoice ${p.invoiceNo}`:'',inn:0,out:-a,state:'paid'});}
  for(const r of exp){if(!['approved','paid'].includes(r.status))continue;const p=r.payload;out.push({ts:String(r.created_at),id:r.id,date:String(p.date||r.created_at).slice(0,10),type:'expense',ref:p.category||'',party:p.payee||p.title,method:p.method||'',note:p.title,inn:0,out:Number(p.amount)||0,state:r.status});}
  return out;},[pay,exp]);
 const methods=useMemo(()=>[...new Set(all.map(e=>e.method).filter(Boolean))].sort(),[all]);
 const inRange=useMemo(()=>all.filter(e=>e.date>=from&&e.date<=to),[all,from,to]);
 const rows=useMemo(()=>inRange.filter(e=>(kind==='all'||(kind==='in'?e.inn>0:e.out>0))&&(!method||e.method===method)&&(!q||`${e.party} ${e.ref} ${e.note}`.toLowerCase().includes(q.toLowerCase()))),[inRange,kind,method,q]);
 // running balance over the period, oldest first, shown newest first
 const ledger=useMemo(()=>{const asc=[...rows].sort((a,b)=>a.date.localeCompare(b.date)||a.ts.localeCompare(b.ts)||a.id.localeCompare(b.id));let bal=0;const withBal=asc.map(e=>{bal+=e.inn-e.out;return {...e,bal};});return withBal.reverse();},[rows]);
 const sumIn=inRange.filter(e=>e.type==='sale').reduce((s,e)=>s+e.inn,0),sumRef=inRange.filter(e=>e.type==='refund').reduce((s,e)=>s+e.out,0),sumExp=inRange.filter(e=>e.type==='expense').reduce((s,e)=>s+e.out,0);
 const net=sumIn-sumRef-sumExp;
 const pending=(exp||[]).filter(r=>r.status==='pending'&&String(r.payload.date||r.created_at).slice(0,10)>=from&&String(r.payload.date||r.created_at).slice(0,10)<=to).reduce((s,r)=>s+(Number(r.payload.amount)||0),0);
 const owed=(inv||[]).filter(r=>!['draft','cancelled'].includes(r.status)).reduce((s,r)=>s+(Number(r.payload.balance)||0),0);const owedN=(inv||[]).filter(r=>!['draft','cancelled'].includes(r.status)&&Number(r.payload.balance)>0.005).length;
 const byMethod=useMemo(()=>{const m=new Map<string,number>();for(const e of inRange)if(e.type!=='expense')m.set(e.method||'other',(m.get(e.method||'other')||0)+e.inn-e.out);return [...m.entries()].sort((a,b)=>b[1]-a[1]);},[inRange]);
 const byCat=useMemo(()=>{const m=new Map<string,number>();for(const e of inRange)if(e.type==='expense')m.set(e.ref||'Other',(m.get(e.ref||'Other')||0)+e.out);return [...m.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6);},[inRange]);
 const daily=useMemo(()=>{const m=new Map<string,{day:string;in:number;out:number}>();for(const e of inRange){const x=m.get(e.date)||{day:e.date.slice(5),in:0,out:0};x.in+=e.inn;x.out+=e.out;m.set(e.date,x);}return [...m.entries()].sort((a,b)=>a[0].localeCompare(b[0])).slice(-31).map(x=>x[1]);},[inRange]);
 const card=([I,l,v,h,c]:any)=><div key={l} className='bg-white rounded-2xl border border-slate-100 px-4 py-3.5 flex items-center gap-3'><span className='w-10 h-10 rounded-xl grid place-items-center shrink-0' style={{background:`${c}1a`,color:c}}><I size={18}/></span><div className='min-w-0'><p className='text-[12px] text-muted'>{l}</p><p className='text-xl font-semibold leading-tight tabular-nums' style={l==='Profit'&&net<0?{color:'#C53030'}:undefined}>{v}</p><p className='text-[11.5px] text-muted truncate'>{h}</p></div></div>;

 if(err)return <div className='panel text-red-600 text-sm'>{err}</div>;
 if(!pay||!exp)return <div className='h-64 rounded-2xl bg-white border border-slate-100 animate-pulse'/>;
 return <div className='space-y-5'>
  <div className='bg-white rounded-2xl border border-slate-100 p-3 flex flex-wrap items-center gap-2 no-print'>
   <div className='inline-flex bg-slate-100 rounded-xl p-1' role='group' aria-label='Period'>{PRESETS.map(([k,l])=><button key={k} onClick={()=>setPreset(k)} aria-pressed={preset===k} className={`px-3 py-1.5 text-[12.5px] rounded-lg transition ${preset===k?'bg-white shadow-sm text-teal font-semibold':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
   {preset==='custom'&&<div className='flex items-center gap-2'><input type='date' aria-label='From' className='field !py-1.5 !text-[13px] !w-[140px]' value={cf||from} onChange={e=>setCf(e.target.value)}/><span className='text-muted'>→</span><input type='date' aria-label='To' className='field !py-1.5 !text-[13px] !w-[140px]' value={ct||to} onChange={e=>setCt(e.target.value)}/></div>}
   <span className='ml-auto text-[12.5px] text-muted'>{fmtDate(from)} – {fmtDate(to)}</span></div>

  <div className='grid grid-cols-2 xl:grid-cols-4 gap-3'>{([[ArrowDownLeft,'Money in',money(sumIn),`${inRange.filter(e=>e.type==='sale').length} payments received`,'#2F855A'],[ArrowUpRight,'Money out',money(sumRef+sumExp),`Expenses ${money(sumExp)} · refunds ${money(sumRef)}`,'#C53030'],[TrendingUp,'Profit',money(net),net>=0?'Money in minus money out':'Spent more than received','#17343B'],[Receipt,'Still to collect',money(owed),`${owedN} unpaid invoice${owedN===1?'':'s'} (all time)`,'#B7791F']] as any[]).map(card)}</div>
  {pending>0&&<p className='text-[12.5px] text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-4 py-2'>{money(pending)} of expenses in this period are still waiting for approval, so they are not counted yet.</p>}

  <div className='grid xl:grid-cols-3 gap-4'>
   <section className='xl:col-span-2 bg-white rounded-2xl border border-slate-100 p-5'><h3 className='font-semibold mb-3'>Money in and out, day by day</h3>
    {daily.length===0?<p className='text-sm text-muted py-10 text-center'>Nothing recorded in this period.</p>:<BarChart rows={daily} x='day' series={[{key:'in',label:'In',money:true},{key:'out',label:'Out',money:true}]}/>}</section>
   <div className='space-y-4'>
    <section className='bg-white rounded-2xl border border-slate-100 p-5'><h3 className='font-semibold mb-3 inline-flex items-center gap-2'><Wallet size={15}/> Received by method</h3>{byMethod.length===0?<p className='text-sm text-muted'>—</p>:<ul className='space-y-2 text-[13px]'>{byMethod.map(([m,v])=><li key={m} className='flex justify-between'><span className='text-muted'>{METHOD[m]||pretty(m)}</span><b className='tabular-nums'>{money(v)}</b></li>)}</ul>}</section>
    <section className='bg-white rounded-2xl border border-slate-100 p-5'><h3 className='font-semibold mb-3'>Where the money went</h3>{byCat.length===0?<p className='text-sm text-muted'>No expenses in this period.</p>:<ul className='space-y-2 text-[13px]'>{byCat.map(([c,v])=><li key={c} className='flex justify-between'><span className='text-muted truncate pr-2'>{c}</span><b className='tabular-nums'>{money(v)}</b></li>)}</ul>}</section></div></div>

  <section className='bg-white rounded-2xl border border-slate-100 p-5'>
   <div className='flex flex-wrap items-center gap-2 mb-4 no-print'>
    <h3 className='font-semibold mr-2'>Day book</h3>
    <div className='inline-flex rounded-full bg-slate-50 border border-slate-200 p-1' role='group' aria-label='Direction'>{([['all','All'],['in','Money in'],['out','Money out']] as const).map(([k,l])=><button key={k} onClick={()=>setKind(k)} aria-pressed={kind===k} className={`px-3.5 py-1 rounded-full text-[12.5px] transition ${kind===k?'bg-teal text-white shadow-sm':'text-muted hover:text-ink'}`}>{l}</button>)}</div>
    <select aria-label='Method' className='rounded-full bg-white border border-slate-200 px-3.5 py-2 text-[13px] outline-none' value={method} onChange={e=>setMethod(e.target.value)}><option value=''>All methods</option>{methods.map(m=><option key={m} value={m}>{METHOD[m]||pretty(m)}</option>)}</select>
    <div className='relative flex-1 min-w-[180px] max-w-xs'><Search size={14} className='absolute left-3 top-3 text-muted'/><input aria-label='Search day book' placeholder='Search customer, receipt, expense…' value={q} onChange={e=>setQ(e.target.value)}/></div>
    <button className='btn-outline ml-auto' onClick={()=>downloadCsv(`day-book-${from}-to-${to}.csv`,[{key:'date',label:'Date'},{key:'type',label:'Type'},{key:'ref',label:'Reference'},{key:'party',label:'Party'},{key:'method',label:'Method'},{key:'note',label:'Details'},{key:'inn',label:'In'},{key:'out',label:'Out'},{key:'bal',label:'Balance'}],ledger.map(e=>({...e,type:TYPE[e.type][0]})))}><Download size={14}/> CSV</button></div>
   {ledger.length===0?<p className='py-12 text-center text-sm text-muted'>No entries match.</p>
   :<div className='overflow-x-auto'><table className='w-full min-w-[760px] text-[13px]'><thead><tr className='text-left text-[11.5px] text-muted'><th className='py-2 pr-3'>Date</th><th className='pr-3'>Type</th><th className='pr-3'>Who / what</th><th className='pr-3'>Method</th><th className='pr-3 text-right'>In</th><th className='pr-3 text-right'>Out</th><th className='text-right'>Balance</th></tr></thead>
    <tbody>{ledger.slice(0,show).map(e=>{const [tl,tc,tb]=TYPE[e.type];return <tr key={e.id+e.type} className='border-t border-slate-100'>
     <td className='py-2.5 pr-3 whitespace-nowrap'>{fmtDate(e.date)}</td>
     <td className='pr-3'><span className='text-[11.5px] font-medium rounded-full px-2.5 py-0.5' style={{background:tb,color:tc}}>{tl}</span></td>
     <td className='pr-3 max-w-[300px]'><p className='font-medium truncate'>{e.party}</p><p className='text-[11.5px] text-muted truncate'>{[e.ref,e.note].filter(Boolean).join(' · ')}</p></td>
     <td className='pr-3 text-muted'>{METHOD[e.method]||pretty(e.method||'—')}</td>
     <td className='pr-3 text-right tabular-nums text-green-700'>{e.inn?money(e.inn):''}</td><td className='pr-3 text-right tabular-nums text-red-600'>{e.out?money(e.out):''}</td>
     <td className='text-right tabular-nums font-medium'>{money(e.bal)}</td></tr>;})}</tbody>
    <tfoot><tr className='border-t-2 border-slate-200 font-semibold'><td colSpan={4} className='py-2.5'>Total of {rows.length} entr{rows.length===1?'y':'ies'}</td><td className='pr-3 text-right tabular-nums text-green-700'>{money(rows.reduce((s,e)=>s+e.inn,0))}</td><td className='pr-3 text-right tabular-nums text-red-600'>{money(rows.reduce((s,e)=>s+e.out,0))}</td><td className='text-right tabular-nums'>{money(rows.reduce((s,e)=>s+e.inn-e.out,0))}</td></tr></tfoot></table>
    {ledger.length>show&&<div className='text-center mt-4'><button className='btn-outline !rounded-full' onClick={()=>setShow(n=>n+60)}>Show more ({ledger.length-show} left)</button></div>}</div>}
  </section>
 </div>;
}
