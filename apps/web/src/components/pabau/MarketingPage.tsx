'use client';
// Marketing: reviews, gift cards, loyalty, promotions, referrals, social, campaigns, capture forms and workflows.
// Everything is read from and written to the clinic database through /modules/:resource.
import React,{useMemo,useState} from 'react';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import {Download,Gift,Plus,Star,EyeOff,MessageSquareReply,Mail,MessageSquareText,MessageCircle,Send,Users,Eye,Check,ArrowRight,Lightbulb} from 'lucide-react';
import {api} from '@/lib/api';
import {downloadCsv,fmtDate,money,pretty} from '@/lib/format';
import {useMeta,Row,Action} from '@/lib/meta';
import {useToast,Modal as ModalUi} from '../ui';
import ReferralWizard from './ReferralWizard';
import {Avatar,Badge,Btn,Card,Chips,ConfirmModal,Empty,InputModal,Loading,PageHead,Pick,RecordModal,RowMenu,SearchBox,Stat,Tabs,act,dateOnly,todayStr,addDays,useRows} from './kit';

const TABS=[{key:'ads',label:'Ads'},{key:'reviews',label:'Reviews'},{key:'gift-cards',label:'Gift Cards'},{key:'loyalty',label:'Loyalty'},{key:'promotions',label:'Promotions'},{key:'referral',label:'Referral'},{key:'social',label:'Social'},{key:'campaigns',label:'Campaigns'},{key:'capture-forms',label:'Capture Forms'},{key:'workflows',label:'Workflows'}];
const num=(v:any)=>Number(v)||0;
const tone=(s:string):'good'|'warn'|'bad'|'info'|'neutral'=>['active','published','on_sale','connected','rewarded','paid','posted','qualified'].includes(s)?'good':['paused','draft','pending','scheduled','not_on_sale','disconnected'].includes(s)?'warn':['expired','void','error','hidden','failed'].includes(s)?'bad':'neutral';
const hasText=(r:Row,w:string)=>!w||JSON.stringify(r.payload).toLowerCase().includes(w.toLowerCase());

function Stars({n,size=14}:{n:number;size?:number}){return <span aria-label={`${n} out of 5`} className='inline-flex'>{[1,2,3,4,5].map(i=><Star key={i} size={size} className={i<=n?'fill-amber-400 text-amber-400':'text-slate-300'}/>)}</span>;}

type Modal=null|{k:'create'|'edit';resource:string;row?:Row;preset?:Record<string,any>}|{k:'action';resource:string;row:Row;action:Action}|{k:'delete';resource:string;row:Row;label:string};
function useModal(reload:()=>void){
 const toast=useToast();const [m,setM]=useState<Modal>(null);
 const run=async(resource:string,row:Row,a:Action,v:Record<string,string>={})=>{await act(resource,row.id,a.key,Object.fromEntries(Object.entries(v).filter(([,x])=>x!=='')));toast.push('ok',`${a.label} done`);setM(null);reload();};
 const node=()=><>
  {m?.k==='create'&&<RecordModal resource={m.resource} preset={m.preset} onClose={()=>setM(null)} onSaved={()=>{setM(null);reload();}}/>}
  {m?.k==='edit'&&<RecordModal resource={m.resource} row={m.row} onClose={()=>setM(null)} onSaved={()=>{setM(null);reload();}}/>}
  {m?.k==='action'&&((m.action.inputs||[]).length?<InputModal title={m.action.label} intro={m.action.confirm} fields={(m.action.inputs||[]).map(f=>({key:f.key,label:f.label.replace(/^./,c=>c.toUpperCase()),required:f.required,type:f.type==='textarea'?'textarea':f.type==='date'?'date':f.type==='datetime'?'datetime-local':f.type==='number'?'number':'text'}))} confirm={m.action.label} onClose={()=>setM(null)} onSubmit={v=>run(m.resource,m.row,m.action,v)}/>
   :<ConfirmModal danger={m.action.tone==='danger'} title={m.action.label} message={m.action.confirm||`${m.action.label}?`} confirm={m.action.label} onClose={()=>setM(null)} onYes={()=>run(m.resource,m.row,m.action)}/>)}
  {m?.k==='delete'&&<ConfirmModal danger title={`Delete ${m.label}?`} message='It is hidden from every list. Its history is kept.' confirm='Delete' onClose={()=>setM(null)} onYes={async()=>{await api(`/modules/${m.resource}/${m.row.id}`,{method:'DELETE'});toast.push('ok','Deleted');setM(null);reload();}}/>}
 </>;
 return {open:setM,node};
}
function useMenu(resource:string,open:(m:Modal)=>void,skip:string[]=[]){
 const meta=useMeta();const def=meta.resources[resource];
 return (r:Row)=>{if(!def)return [];const items:{label:string;onClick:()=>void;danger?:boolean}[]=[];
  for(const a of def.actions){if(a.scope!=='row'||a.client||skip.includes(a.key)||!meta.can(resource,a.tone==='danger'||a.key==='archive'?'archive':'edit'))continue;
   if(a.from&&!a.from.includes(r.status))continue;if((a.inputs||[]).some(i=>i.type==='select'||i.type==='list'))continue;
   if(a.key==='archive')continue;items.push({label:a.label,danger:a.tone==='danger',onClick:()=>open({k:'action',resource,row:r,action:a})});}
  if(meta.can(resource,'edit'))items.push({label:'Edit',onClick:()=>open({k:'edit',resource,row:r})});
  if(meta.can(resource,'archive'))items.push({label:'Delete',danger:true,onClick:()=>open({k:'delete',resource,row:r,label:def.singular.toLowerCase()})});
  return items;};
}

type Col={label:string;cell:(r:Row)=>React.ReactNode;right?:boolean};
function ListView({resource,title,sub,cols,statuses,createLabel,preset,hideStatus,top,extra,crumbs}:{resource:string;title:string;sub:string;cols:Col[];statuses:string[];createLabel:string;preset?:Record<string,any>;hideStatus?:string[];top?:React.ReactNode;extra?:React.ReactNode;crumbs?:string}){
 const meta=useMeta();const [st,setSt]=useState('all');const [q,setQ]=useState('');
 const data=useRows(resource,{limit:1000,sort:'created_at'});const modal=useModal(data.reload);const menu=useMenu(resource,modal.open);
 const live=data.rows.filter(r=>r.status!=='archived');
 const shown=live.filter(r=>(st==='all'||r.status===st)&&hasText(r,q));
 return <div>
  <PageHead crumbs={crumbs} title={title} sub={sub}>{extra}{meta.can(resource,'create')&&<Btn kind='primary' onClick={()=>modal.open({k:'create',resource,preset})}><Plus size={16}/>{createLabel}</Btn>}</PageHead>
  {top}
  <div className='mb-4 flex flex-wrap items-center gap-3'><Chips value={st} onChange={setSt} items={[{key:'all',label:'All',count:live.length},...statuses.map(s=>({key:s,label:pretty(s).replace(/^./,c=>c.toUpperCase()),count:live.filter(r=>r.status===s).length}))]}/><span className='flex-1'/><SearchBox className='w-full sm:w-64' value={q} onChange={setQ} placeholder='Search'/></div>
  <Card>{data.loading?<Loading/>:data.err?<p role='alert' className='p-5 text-[13px] text-red-600'>{data.err}</p>:!shown.length?<Empty title={live.length?'Nothing matches':`No ${title.toLowerCase()} yet`} sub={live.length?'Try clearing the search or filter.':`Use “${createLabel}” to add the first one.`}/>:
   <div className='overflow-x-auto'><table className='w-full min-w-[720px]'><thead><tr>{[...cols.map(c=>c.label),...(hideStatus?[]:['Status']),''].map((h,i)=><th key={`${h}${i}`} className='!bg-transparent !px-4 !py-3 !text-left !text-[12px] !normal-case !tracking-normal !font-semibold !text-slate-500'>{h}</th>)}</tr></thead>
    <tbody className='divide-y divide-slate-100'>{shown.map(r=><tr key={r.id} className='hover:bg-slate-50/70'>{cols.map(c=><td key={c.label} className={`!px-4 !py-3 !text-[13.5px] !text-slate-700 ${c.right?'text-right tabular-nums':''}`}>{c.cell(r)}</td>)}
     {!hideStatus&&<td className='!px-4 !py-3'><Badge tone={tone(r.status)}>{pretty(r.status)}</Badge></td>}<td className='!px-4 !py-3 text-right'><RowMenu items={menu(r)}/></td></tr>)}</tbody></table></div>}</Card>
  {modal.node()}</div>;
}

// ---------- Campaigns (PDF p159, p166-172): email, SMS and WhatsApp broadcasts from bulk messages, delivery from the delivery log ----------
const CH=[{key:'overview',label:'Overview'},{key:'email',label:'Newsletter',ch:'Email'},{key:'sms',label:'SMS',ch:'SMS'},{key:'whatsapp',label:'WhatsApp',ch:'WhatsApp'}];
const within=(v:any,from:number,to:number)=>{const t=new Date(v).getTime();return !isNaN(t)&&t>=from&&t<to;};
const sentAt=(r:Row)=>r.payload.sentAt||r.updated_at;
function ChannelIcon({ch,size=18}:{ch:string;size?:number}){return ch==='Email'?<Mail size={size}/>:ch==='SMS'?<MessageSquareText size={size}/>:<MessageCircle size={size}/>;}
function Pct({v}:{v:number|null}){return <>{v===null?'—':`${v.toFixed(1)}%`}</>;}
function useDeliveries(){const d=useRows('deliverylog',{limit:5000});return d;}
function deliveredOf(rows:Row[],names:Set<string>){const m=rows.filter(r=>names.has(String(r.payload.subject||'')));const ok=m.filter(r=>r.status==='delivered').length;const bad=m.filter(r=>r.status==='failed').length;return {total:m.length,ok,bad,rate:m.length?ok/m.length*100:null};}
function CampaignReport({row,deliveries,onClose}:{row:Row;deliveries:Row[];onClose:()=>void}){
 const p=row.payload;const mine=deliveries.filter(d=>d.payload.subject===p.name);const ok=mine.filter(d=>d.status==='delivered').length,bad=mine.filter(d=>d.status==='failed').length;
 return <ModalUi title={p.name} eyebrow={`${p.channel==='Email'?'Newsletter':p.channel} campaign report`} onClose={onClose}><div className='space-y-5 p-6'>
  <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>{[['Audience',num(p.audience)],['Sent',num(p.sent)],['Skipped',num(p.skipped)],['Delivered',mine.length?`${ok} of ${mine.length}`:'—']].map(([l,v])=><div key={String(l)} className='rounded-xl border border-slate-200 p-3'><p className='text-[12px] text-slate-500'>{l}</p><p className='mt-1 text-[20px] font-semibold text-slate-900'>{v}</p></div>)}</div>
  <p className='text-[13.5px] text-slate-600'>Template: <b>{p.template||'—'}</b> · Audience: <b>{p.segment||'All consented clients'}</b>{p.scheduledAt?<> · Scheduled for <b>{fmtDate(p.scheduledAt)}</b></>:null}. Skipped means no consent, opted out or no contact details.</p>
  {bad>0&&<p className='rounded-lg bg-red-50 p-3 text-[13px] text-red-700'>{bad} message{bad===1?'':'s'} failed. Open Delivery log to retry them.</p>}
  {!mine.length?<p className='rounded-xl bg-slate-50 p-4 text-center text-[13.5px] text-slate-500'>{row.status==='sent'?'No delivery records for this campaign.':'Not sent yet.'}</p>:
  <div className='max-h-[300px] overflow-auto rounded-xl border border-slate-100'><table className='plain w-full text-[13.5px]'><thead><tr className='bg-slate-50'>{['Recipient','Status','Error'].map(h=><th key={h} className='px-4 py-2 text-left text-[11.5px] font-semibold uppercase text-slate-500'>{h}</th>)}</tr></thead><tbody>{mine.slice(0,200).map(d=><tr key={d.id} className='border-t border-slate-100'><td className='px-4 py-2'>{d.payload.recipient}</td><td className='px-4 py-2'><Badge tone={d.status==='delivered'?'good':d.status==='failed'?'bad':'warn'}>{pretty(d.status)}</Badge></td><td className='px-4 py-2 text-slate-500'>{d.payload.error||'—'}</td></tr>)}</tbody></table></div>}</div></ModalUi>;
}
function ChannelCampaigns({ch,label}:{ch:string;label:string}){
 const meta=useMeta();const data=useRows('bulkmessages',{limit:1000,sort:'created_at'});const dl=useDeliveries();const modal=useModal(data.reload);const menu=useMenu('bulkmessages',modal.open,['duplicate']);const toast=useToast();
 const [st,setSt]=useState('all');const [q,setQ]=useState('');const [rep,setRep]=useState<Row|null>(null);
 const live=data.rows.filter(r=>r.status!=='archived'&&(r.payload.channel||'WhatsApp')===ch);
 const now=Date.now(),D=90*864e5;const cur=live.filter(r=>r.status==='sent'&&within(sentAt(r),now-D,now+1)),prev=live.filter(r=>r.status==='sent'&&within(sentAt(r),now-2*D,now-D));
 const reach=(xs:Row[])=>xs.reduce((a,r)=>a+num(r.payload.sent),0);const dc=deliveredOf(dl.rows,new Set(cur.map(r=>String(r.payload.name))));const dp=deliveredOf(dl.rows,new Set(prev.map(r=>String(r.payload.name))));
 const skippedC=cur.reduce((a,r)=>a+num(r.payload.skipped),0),audC=cur.reduce((a,r)=>a+num(r.payload.audience),0);
 const delta=(a:number,b:number,pct?:boolean)=>{const d=pct?a-b:b?((a-b)/b*100):a?100:0;if(!a&&!b)return null;return <span className={`mt-1 block text-[12px] ${d>=0?'text-emerald-700':'text-red-600'}`}>{d>=0?'↑':'↓'} {pct?`${Math.abs(d).toFixed(1)} pts`:`${Math.abs(d).toFixed(1)}%`} vs previous 90 days</span>;};
 const shown=live.filter(r=>(st==='all'||(st==='draft'?r.status==='draft':r.status===st))&&hasText(r,q));
 const dup=async(r:Row)=>{try{await api('/modules/bulkmessages',{method:'POST',body:JSON.stringify({name:`${r.payload.name} (copy)`,channel:r.payload.channel,template:r.payload.template||'',segment:r.payload.segment||''})});toast.push('ok','Campaign duplicated');data.reload();}catch(e:any){toast.push('err',e.message);}};
 const kpis:[string,React.ReactNode,React.ReactNode][]=[[`Campaigns sent (90 days)`,cur.length,delta(cur.length,prev.length)],['Total reach (90 days)',reach(cur).toLocaleString(),delta(reach(cur),reach(prev))],['Delivered rate',<Pct key='d' v={dc.rate}/>,dc.rate!==null&&dp.rate!==null?delta(dc.rate,dp.rate,true):null],['Failed (90 days)',dc.bad,null],['Skipped, no consent',skippedC,audC?<span className='mt-1 block text-[12px] text-slate-500'>{(skippedC/audC*100).toFixed(1)}% of audience</span>:null],['Scheduled',live.filter(r=>r.status==='scheduled').length,null]];
 return <div>
  <div className='mb-5 flex flex-wrap items-end justify-between gap-3'><div><h2 className='text-[24px] font-semibold text-slate-900'>{label} campaigns</h2><p className='mt-1 text-[14px] text-slate-600'>{ch==='Email'?'Send newsletters and offers to your client base.':ch==='SMS'?'Short text messages for reminders, offers and news.':'WhatsApp broadcasts to clients who opted in.'}</p></div>
   {meta.can('bulkmessages','create')&&<button type='button' onClick={()=>modal.open({k:'create',resource:'bulkmessages',preset:{channel:ch}})} className='inline-flex h-10 items-center gap-2 rounded-full bg-[#1976D2] px-4 text-[14px] font-semibold text-white hover:bg-[#1565C0]'><Plus size={16}/>Create campaign</button>}</div>
  <div className='mb-5 grid grid-cols-2 overflow-hidden rounded-2xl border border-slate-200 bg-white md:grid-cols-3 xl:grid-cols-6'>{kpis.map(([l,v,s],i)=><div key={l} className={`p-4 ${i?'border-l border-slate-100':''}`}><p className='text-[11.5px] font-semibold uppercase tracking-wide text-slate-500'>{l}</p><p className='mt-1.5 text-[22px] font-semibold text-slate-900'>{dl.loading&&i===2?'…':v}</p>{s}</div>)}</div>
  <Card><div className='flex flex-wrap items-center gap-2 border-b border-slate-100 p-4'><SearchBox className='w-full sm:w-72' value={q} onChange={setQ} placeholder='Search campaigns by name or template…'/>
    {[['all','All',live.length],['sent','Sent',live.filter(r=>r.status==='sent').length],['scheduled','Scheduled',live.filter(r=>r.status==='scheduled').length],['draft','Drafts',live.filter(r=>r.status==='draft').length]].map(([k,l,n])=><button key={String(k)} type='button' onClick={()=>setSt(String(k))} className={`h-9 rounded-full border px-3.5 text-[13.5px] font-semibold ${st===k?'border-[#1976D2] bg-[#EEF5FD] text-[#1565C0]':'border-slate-200 text-slate-700'}`}>{l} <span className='ml-1 text-[11.5px] font-normal text-slate-500'>{n}</span></button>)}</div>
   {data.loading?<Loading/>:!shown.length?<Empty title={live.length?'Nothing matches':`No ${label.toLowerCase()} campaigns yet`} sub={live.length?'Try clearing the search or filter.':'Use “Create campaign” to write the first one.'}/>:
   <div className='overflow-x-auto'><table className='plain w-full min-w-[860px] text-[14px]'><thead><tr>{['Campaign','Status','Audience','Performance','Delivered',''].map(h=><th key={h} className='px-4 py-3 text-left text-[11.5px] font-semibold uppercase tracking-wide text-slate-500'>{h}</th>)}</tr></thead>
    <tbody>{shown.map(r=>{const p=r.payload;const d=deliveredOf(dl.rows,new Set([String(p.name)]));const aud=num(p.audience),sent=num(p.sent);return <tr key={r.id} className='border-t border-slate-100 hover:bg-slate-50/60'>
     <td className='px-4 py-3'><span className='flex items-center gap-3'><span className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg ${ch==='Email'?'bg-[#EEF5FD] text-[#1565C0]':ch==='SMS'?'bg-violet-50 text-violet-700':'bg-emerald-50 text-emerald-700'}`}><ChannelIcon ch={ch}/></span><span className='min-w-0'><b className='block truncate font-semibold text-slate-900'>{p.name}</b><i className='block truncate text-[12.5px] text-slate-500'>{p.template||'No template set'}</i></span></span></td>
     <td className='px-4 py-3'><Badge tone={tone(r.status)}>{pretty(r.status)}</Badge></td>
     <td className='px-4 py-3'>{aud?<><b className='font-semibold'>{aud.toLocaleString()}</b><span className='block text-[12.5px] text-slate-500'>{p.segment||'All consented clients'}</span></>:<><span>—</span><span className='block text-[12.5px] text-slate-500'>{p.segment||'Not configured'}</span></>}</td>
     <td className='px-4 py-3'>{aud?<div className='w-44'><div className='flex h-2 overflow-hidden rounded-full bg-slate-100'><span className='bg-[#1976D2]' style={{width:`${sent/aud*100}%`}}/></div><span className='mt-1 block text-[12px] text-slate-500'>{sent} sent · {num(p.skipped)} skipped</span></div>:<span className='flex w-44 items-center gap-2 text-[12.5px] text-slate-400'><span className='flex-1 border-t border-dashed border-slate-300'/>no data</span>}</td>
     <td className='px-4 py-3'>{d.total?<><b className='font-semibold'>{d.ok}</b><span className='text-slate-500'> / {d.total}</span>{d.bad?<span className='block text-[12px] text-red-600'>{d.bad} failed</span>:null}</>:'—'}</td>
     <td className='px-4 py-3 text-right'><RowMenu items={[{label:'View report',onClick:()=>setRep(r)},...(meta.can('bulkmessages','create')?[{label:'Duplicate',onClick:()=>dup(r)}]:[]),...menu(r)]}/></td></tr>;})}</tbody></table></div>}</Card>
  {rep&&<CampaignReport row={rep} deliveries={dl.rows} onClose={()=>setRep(null)}/>}
  {modal.node()}</div>;
}
function CampaignsOverview({go}:{go:(k:string)=>void}){
 const meta=useMeta();const data=useRows('bulkmessages',{limit:1000});const dl=useDeliveries();const promos=useRows(meta.can('promotions','view')?'promotions':'',{limit:500});const inv=useRows(meta.can('invoices','view')?'invoices':'',{limit:1000});
 const [span,setSpan]=useState('90');const D=Number(span)*864e5;const now=Date.now();
 const live=data.rows.filter(r=>r.status!=='archived');const sent=live.filter(r=>r.status==='sent'&&within(sentAt(r),now-D,now+1));
 const recips=sent.reduce((a,r)=>a+num(r.payload.sent),0);const byCh=(c:string)=>sent.filter(r=>(r.payload.channel||'WhatsApp')===c);
 const rate=(c?:string)=>deliveredOf(dl.rows,new Set((c?byCh(c):sent).map(r=>String(r.payload.name))));
 const activePromos=promos.rows.filter(r=>r.status==='active');const redemptions=promos.rows.reduce((a,r)=>a+num(r.payload.used),0);
 const discount=inv.rows.filter(r=>!['void','archived','cancelled'].includes(r.status)&&within(r.payload.issueDate||r.created_at,now-D,now+1)).reduce((a,r)=>a+num(r.payload.discount),0);
 const cards:[string,React.ReactNode,string,React.ReactNode][]=[['Campaigns sent',sent.length,'Email, SMS and WhatsApp',<Send key='a' size={17}/>],['Total recipients',recips.toLocaleString(),'People the campaigns reached',<Users key='b' size={17}/>],['Email delivered',<Pct key='c' v={rate('Email').rate}/>,'Delivered of emails sent',<Eye key='d' size={17}/>],['WhatsApp delivered',<Pct key='e' v={rate('WhatsApp').rate}/>,'Delivered of WhatsApp sent',<Check key='f' size={17}/>]];
 return <div className='space-y-5'>
  <div className='relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-[#EAF6F1] p-8'><div className='relative z-10 max-w-[520px]'><p className='text-[12px] font-semibold uppercase tracking-[.14em] text-[#1565C0]'>Your marketing, at a glance</p><h2 className='mt-3 text-[34px] font-semibold tracking-tight text-slate-900'>Campaigns</h2><p className='mt-2 text-[15px] leading-relaxed text-slate-700'>See how your email, SMS, WhatsApp campaigns and promotions are connecting with clients.</p>
   {meta.can('bulkmessages','create')&&<button type='button' onClick={()=>go('email')} className='mt-6 h-11 rounded-full bg-[#1565C0] px-5 text-[14.5px] font-semibold text-white hover:bg-[#0D47A1]'>Create campaign</button>}</div>
   <div aria-hidden className='pointer-events-none absolute right-16 top-1/2 hidden h-[200px] w-[260px] -translate-y-1/2 lg:block'><span className='absolute inset-4 rounded-full border border-emerald-200/70'/><span className='absolute inset-12 rounded-full border border-emerald-200/70'/>
    <span className='absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-2xl bg-white text-[#1565C0] shadow-lg'><Send size={24}/></span><span className='absolute left-6 top-2 grid h-11 w-11 place-items-center rounded-xl bg-white text-[#1565C0] shadow'><Mail size={18}/></span><span className='absolute right-0 top-10 grid h-11 w-11 place-items-center rounded-xl bg-white text-slate-700 shadow'><MessageSquareText size={18}/></span><span className='absolute bottom-0 left-12 grid h-11 w-11 place-items-center rounded-xl bg-white text-emerald-600 shadow'><MessageCircle size={18}/></span></div></div>
  <div className='flex justify-end'><select data-native aria-label='Period' value={span} onChange={e=>setSpan(e.target.value)} className='h-10 rounded-full border border-slate-200 bg-white px-4 text-[14px] font-semibold'><option value='30'>Last 30 days</option><option value='90'>Last 90 days</option><option value='365'>Last 12 months</option></select></div>
  <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>{cards.map(([l,v,s,ic])=><div key={l} className='rounded-2xl border border-slate-200 bg-white p-5'><div className='flex items-start justify-between'><p className='text-[14px] font-semibold text-slate-700'>{l}</p><span className='grid h-9 w-9 place-items-center rounded-lg bg-[#EEF5FD] text-[#1565C0]'>{ic}</span></div><p className='mt-3 text-[30px] font-semibold text-slate-900'>{data.loading?'…':v}</p><p className='mt-1 text-[12.5px] text-slate-500'>{s}</p></div>)}</div>
  <div className='grid gap-4 lg:grid-cols-2'>
   <Card className='p-5'><h3 className='text-[17px] font-semibold text-slate-900'>How your campaigns performed</h3><p className='text-[13px] text-slate-500'>Latest sends and how many people each reached.</p>
    {!sent.length?<p className='mt-6 rounded-xl bg-slate-50 p-5 text-center text-[13.5px] text-slate-500'>No campaigns sent in this period. Create a campaign to reconnect with clients.</p>:<ul className='mt-4 space-y-3'>{sent.slice().sort((a,b)=>String(sentAt(b)).localeCompare(String(sentAt(a)))).slice(0,5).map(r=>{const a=num(r.payload.audience)||1;return <li key={r.id}><div className='flex justify-between text-[13.5px]'><span className='flex items-center gap-2 font-semibold text-slate-800'><ChannelIcon ch={r.payload.channel} size={15}/>{r.payload.name}</span><span className='text-slate-500'>{num(r.payload.sent)} recipients</span></div><div className='mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100'><span className='block h-full bg-[#1976D2]' style={{width:`${num(r.payload.sent)/a*100}%`}}/></div></li>;})}</ul>}</Card>
   <Card className='p-5'><p className='text-[12px] font-semibold uppercase tracking-[.14em] text-slate-500'>Offers that drive bookings</p><h3 className='mt-1 text-[17px] font-semibold text-slate-900'>Promotions, in the same picture</h3><p className='text-[13px] text-slate-500'>Keep an eye on your offers and how often clients use them.</p>
    <div className='mt-4 grid grid-cols-3 gap-3'>{[['Active promotions',activePromos.length,'Running right now'],['Redemptions',redemptions,'All time'],['Discount applied',money(discount),`On invoices, last ${span} days`]].map(([l,v,s])=><div key={String(l)} className='rounded-xl border border-slate-200 p-3'><p className='text-[12px] text-slate-500'>{l}</p><p className='mt-1 text-[22px] font-semibold text-slate-900'>{v}</p><p className='text-[11.5px] text-slate-400'>{s}</p></div>)}</div>
    <Link href='/marketing/promotions' className='mt-4 inline-flex items-center gap-1 text-[14px] font-semibold text-[#1565C0]'>View promotions <ArrowRight size={15}/></Link></Card></div>
  <Card className='p-5'><p className='text-[12px] font-semibold uppercase tracking-[.14em] text-slate-500'>Ready for your next campaign</p><h3 className='mt-1 text-[17px] font-semibold text-slate-900'>Sending health</h3><p className='text-[13px] text-slate-500'>Check your email, SMS and WhatsApp delivery before the next send.</p>
   <div className='mt-4 grid gap-3 md:grid-cols-3'>{(['Email','SMS','WhatsApp'] as const).map(c=>{const r=rate(c);const warn=r.total>0&&(r.bad/r.total)>0.1;return <div key={c} className='rounded-xl border border-slate-200 p-4'><div className='flex items-center justify-between'><span className='flex items-center gap-2 font-semibold text-slate-900'><ChannelIcon ch={c} size={16}/>{c==='Email'?'Email health':c}</span><Badge tone={!r.total?'neutral':warn?'warn':'good'}>{!r.total?'No sends yet':warn?'Needs attention':'Healthy'}</Badge></div>
    <p className='mt-2 text-[13px] text-slate-600'>{!r.total?`No ${c} campaigns sent in the last ${span} days.`:`${r.ok} delivered, ${r.bad} failed of ${r.total} in the last ${span} days.`}</p><button type='button' onClick={()=>go(c==='Email'?'email':c.toLowerCase())} className='mt-3 text-[13.5px] font-semibold text-[#1565C0]'>Show campaigns</button></div>;})}</div></Card></div>;
}
function Campaigns(){
 const router=useRouter();const sp=useSearchParams();const k=CH.some(c=>c.key===sp.get('ch'))?String(sp.get('ch')):'overview';
 const data=useRows('bulkmessages',{limit:1000});const count=(c:string)=>data.rows.filter(r=>r.status!=='archived'&&(r.payload.channel||'WhatsApp')===c).length;
 const go=(x:string)=>router.replace(`/marketing/campaigns${x==='overview'?'':`?ch=${x}`}`);
 return <Card className='p-5'><div className='mb-5 flex gap-1 overflow-x-auto border-b border-slate-100' role='tablist'>{CH.map(c=><button key={c.key} role='tab' aria-selected={k===c.key} type='button' onClick={()=>go(c.key)} className={`-mb-px flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 pb-3 text-[14.5px] ${k===c.key?'border-[#1976D2] font-semibold text-[#1565C0]':'border-transparent text-slate-700'}`}>{c.ch&&<ChannelIcon ch={c.ch} size={15}/>}{c.label}{c.ch&&<span className='rounded-full bg-slate-100 px-1.5 text-[11px] text-slate-500'>{count(c.ch)}</span>}</button>)}</div>
  {k==='overview'?<CampaignsOverview go={go}/>:<ChannelCampaigns key={k} ch={CH.find(c=>c.key===k)!.ch!} label={CH.find(c=>c.key===k)!.label}/>}</Card>;
}

// ---------- Ads (PDF p158-165, p168): Manage (ad campaigns, drafts, ads, recommendations), Audiences, Events, Analyze ----------
const AD_TABS=[{key:'manage',label:'Manage'},{key:'audiences',label:'Audiences'},{key:'events',label:'Events'},{key:'analyze',label:'Analyze'}];
function Recommendations({rows}:{rows:Row[]}){
 const live=rows.filter(r=>!['archived','completed'].includes(r.status));const tips:{t:string;why:string;r:Row}[]=[];
 const cpls=live.filter(r=>num(r.payload.leads)>0).map(r=>num(r.payload.spent)/num(r.payload.leads));const avg=cpls.length?cpls.reduce((a,b)=>a+b,0)/cpls.length:0;
 for(const r of live){const p=r.payload;const sp=num(p.spent),b=num(p.budget),l=num(p.leads);
  if(sp>0&&!l)tips.push({r,t:'Spending with no leads',why:`${money(sp)} spent and no leads yet. Check the targeting and the form, or pause it.`});
  else if(l&&avg&&sp/l>avg*1.5)tips.push({r,t:'Cost per lead is high',why:`${money(sp/l)} per lead against ${money(avg)} on average across your campaigns.`});
  if(b&&sp>b)tips.push({r,t:'Over budget',why:`${money(sp)} spent of a ${money(b)} budget.`});
  if(l>=5&&!num(p.appointments))tips.push({r,t:'Leads are not booking',why:`${l} leads and no appointments. Follow them up from Leads.`});
  if(r.status==='active'&&p.endDate&&String(p.endDate)<todayStr())tips.push({r,t:'Past its end date',why:`Ended on ${fmtDate(p.endDate)} but still marked active.`});}
 return !tips.length?<Empty title='No recommendations right now' sub='Campaigns are on budget and bringing leads at a normal cost.'/>:<ul className='divide-y divide-slate-100'>{tips.map((x,i)=><li key={i} className='flex items-start gap-3 p-4'><span className='grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-600'><Lightbulb size={17}/></span><div><p className='font-semibold text-slate-900'>{x.t} · <span className='font-normal text-slate-600'>{x.r.payload.name}</span></p><p className='text-[13.5px] text-slate-600'>{x.why}</p></div></li>)}</ul>;
}
function AdsAnalyze(){
 const camp=useRows('campaigns',{limit:1000});const ads=useRows('ads',{limit:1000});const [chan,setChan]=useState('');
 const cs=camp.rows.filter(r=>r.status!=='archived'&&(!chan||r.payload.channel===chan));const as=ads.rows.filter(r=>r.status!=='archived'&&(!chan||r.payload.platform===chan||(chan==='Google Ads'&&r.payload.platform==='Google')));
 const sum=(xs:Row[],k:string)=>xs.reduce((a,r)=>a+num(r.payload[k]),0);const spend=sum(cs,'spent')+sum(as,'spent');const leads=sum(cs,'leads')+sum(as,'leads');const rev=sum(cs,'revenue');
 const chans=[...new Set(camp.rows.map(r=>String(r.payload.channel||'')).filter(Boolean))];
 const by=chans.map(c=>({c,s:camp.rows.filter(r=>r.status!=='archived'&&r.payload.channel===c).reduce((a,r)=>a+num(r.payload.spent),0)})).sort((a,b)=>b.s-a.s);const max=Math.max(1,...by.map(x=>x.s));
 return <div className='space-y-4'><div className='flex flex-wrap gap-2'><select data-native aria-label='Network' value={chan} onChange={e=>setChan(e.target.value)} className='h-10 rounded-full border border-slate-200 bg-white px-4 text-[14px]'><option value=''>All networks</option>{chans.map(c=><option key={c}>{c}</option>)}</select></div>
  <div className='grid gap-4 lg:grid-cols-2'><Card className='p-5'><h3 className='font-semibold text-slate-900'>Ad performance</h3><div className='mt-3 grid grid-cols-3 gap-3'>{[['Impressions',sum(as,'impressions').toLocaleString()],['Clicks',sum(as,'clicks').toLocaleString()],['Amount spent',money(spend)]].map(([l,v])=><div key={l}><p className='text-[11.5px] font-semibold uppercase text-slate-500'>{l}</p><p className='mt-1 text-[22px] font-semibold text-slate-900'>{v}</p></div>)}</div></Card>
   <Card className='p-5'><h3 className='font-semibold text-slate-900'>Ad interactions</h3><div className='mt-3 grid grid-cols-3 gap-3'>{[['Leads',leads.toLocaleString()],['Conversions',sum(cs,'conversions').toLocaleString()],['Return on spend',spend?`${(rev/spend).toFixed(2)}×`:'—']].map(([l,v])=><div key={String(l)}><p className='text-[11.5px] font-semibold uppercase text-slate-500'>{l}</p><p className='mt-1 text-[22px] font-semibold text-slate-900'>{v}</p></div>)}</div></Card></div>
  <Card className='p-5'><h3 className='font-semibold text-slate-900'>Ad spend by network</h3>{!by.length?<p className='mt-3 text-[13.5px] text-slate-500'>No ad campaigns yet.</p>:<ul className='mt-4 space-y-3'>{by.map(x=><li key={x.c} className='grid grid-cols-[140px_1fr_110px] items-center gap-3 text-[13.5px]'><span className='text-slate-700'>{x.c}</span><span className='h-3 overflow-hidden rounded-full bg-slate-100'><span className='block h-full rounded-full bg-[#1976D2]' style={{width:`${x.s/max*100}%`}}/></span><span className='text-right font-semibold'>{money(x.s)}</span></li>)}</ul>}</Card></div>;
}
function AdsPage(){
 const meta=useMeta();const router=useRouter();const sp=useSearchParams();const tab=AD_TABS.some(t=>t.key===sp.get('tab'))?String(sp.get('tab')):'manage';const [side,setSide]=useState('campaigns');
 const camp=useRows('campaigns',{limit:1000,sort:'created_at'});const modal=useModal(camp.reload);const menu=useMenu('campaigns',modal.open);
 const segs=useRows(tab==='audiences'&&meta.can('segments','view')?'segments':'',{limit:500});const segModal=useModal(segs.reload);const segMenu=useMenu('segments',segModal.open);
 const live=camp.rows.filter(r=>r.status!=='archived');const rows=side==='drafts'?live.filter(r=>r.status==='draft'):live;
 const nav=(t:string)=>router.replace(`/marketing/ads${t==='manage'?'':`?tab=${t}`}`);
 const th='px-4 py-3 text-left text-[11.5px] font-semibold uppercase tracking-wide text-slate-500';
 return <Card className='p-6'><h2 className='text-[26px] font-semibold text-slate-900'>Ads</h2><p className='mt-1 text-[14px] text-slate-600'>Track and optimise your Google Ads and Meta performance alongside your CRM.</p>
  <div className='mt-4 flex flex-wrap items-end justify-between gap-3 border-b border-slate-100'><div className='flex gap-1' role='tablist'>{AD_TABS.map(t=><button key={t.key} role='tab' aria-selected={tab===t.key} type='button' onClick={()=>nav(t.key)} className={`-mb-px border-b-2 px-3 pb-3 text-[14.5px] ${tab===t.key?'border-[#1976D2] font-semibold text-[#1565C0]':'border-transparent text-slate-700'}`}>{t.label}</button>)}</div>
   <div className='flex gap-2 pb-2'>{meta.can('integrations','view')&&<button type='button' onClick={()=>router.push('/data-hub?tab=sync')} className='h-10 rounded-full border border-slate-200 px-4 text-[14px] font-semibold text-slate-800 hover:bg-slate-50'>Configure</button>}
    {tab==='audiences'?meta.can('segments','create')&&<button type='button' onClick={()=>segModal.open({k:'create',resource:'segments'})} className='h-10 rounded-full bg-[#1565C0] px-4 text-[14px] font-semibold text-white'>Create audience</button>
    :meta.can('campaigns','create')&&<button type='button' onClick={()=>modal.open({k:'create',resource:'campaigns',preset:{channel:'Facebook',objective:'Lead generation'}})} className='h-10 rounded-full bg-[#1565C0] px-4 text-[14px] font-semibold text-white'>Create ad campaign</button>}</div></div>
  <div className='mt-5'>{tab==='manage'?<div className='grid gap-5 lg:grid-cols-[190px_1fr]'>
    <nav className='h-fit rounded-2xl border border-slate-200 p-2'>{[['campaigns','Ad Campaigns'],['drafts','Drafts'],['ads','Ads'],['recommendations','Recommendations']].map(([k,l])=><button key={k} type='button' onClick={()=>setSide(k)} className={`block w-full rounded-lg px-3 py-2.5 text-left text-[14px] ${side===k?'bg-[#EEF5FD] font-semibold text-slate-900':'text-slate-700 hover:bg-slate-50'}`}>{l}</button>)}</nav>
    <div className='min-w-0'>{side==='ads'?<Ads/>:side==='recommendations'?<Card>{camp.loading?<Loading/>:<Recommendations rows={camp.rows}/>}</Card>:
     <Card>{camp.loading?<Loading/>:!rows.length?<Empty title={side==='drafts'?'No drafts':'No ad campaigns yet'} sub='Use “Create ad campaign” to add one.'/>:<div className='overflow-x-auto'><table className='plain w-full min-w-[780px] text-[14px]'><thead><tr>{['Campaign','Network','Status','Budget','Spent','Leads','Cost / lead','Revenue',''].map(h=><th key={h} className={th}>{h}</th>)}</tr></thead>
      <tbody>{rows.map(r=>{const p=r.payload;return <tr key={r.id} className='border-t border-slate-100'><td className='px-4 py-3'><b className='font-semibold text-slate-900'>{p.name}</b><span className='block text-[12.5px] text-slate-500'>{p.objective||'—'}</span></td><td className='px-4 py-3'>{p.channel||'—'}</td><td className='px-4 py-3'><Badge tone={tone(r.status)}>{pretty(r.status)}</Badge></td><td className='px-4 py-3'>{money(p.budget)}</td><td className='px-4 py-3'>{money(p.spent)}</td><td className='px-4 py-3'>{num(p.leads)}</td><td className='px-4 py-3'>{num(p.leads)?money(num(p.spent)/num(p.leads)):'—'}</td><td className='px-4 py-3'>{money(p.revenue)}</td><td className='px-4 py-3 text-right'><RowMenu items={menu(r)}/></td></tr>;})}</tbody></table></div>}</Card>}</div></div>
   :tab==='audiences'?<div><h3 className='text-[17px] font-semibold text-slate-900'>Share audiences from Revere with Google Ads and Meta to reach the right people</h3><p className='mt-1 max-w-3xl text-[13.5px] text-slate-600'>Audiences are built from your client list using saved rules. Use them to target ads at the people most likely to book, or to leave out clients who already have.</p>
    <Card className='mt-4'>{!meta.can('segments','view')?<Empty title='No access' sub='Ask an admin for access to audiences.'/>:segs.loading?<Loading/>:!segs.rows.filter(r=>r.status!=='archived').length?<Empty title='No audiences yet' sub='Create an audience from your clients or leads to use it in your ad campaigns.'/>:
     <div className='overflow-x-auto'><table className='plain w-full text-[14px]'><thead><tr>{['Audience','Rule','Status',''].map(h=><th key={h} className={th}>{h}</th>)}</tr></thead><tbody>{segs.rows.filter(r=>r.status!=='archived').map(r=><tr key={r.id} className='border-t border-slate-100'><td className='px-4 py-3 font-semibold text-slate-900'>{r.payload.name}</td><td className='px-4 py-3 text-slate-600'>{String(r.payload.rule||'—')}<span className='block text-[12px] text-slate-400'>{r.payload.type||''}{r.payload.members!==undefined?` · ${num(r.payload.members)} people`:''}</span></td><td className='px-4 py-3'><Badge tone={tone(r.status)}>{pretty(r.status)}</Badge></td><td className='px-4 py-3 text-right'><RowMenu items={segMenu(r)}/></td></tr>)}</tbody></table></div>}</Card>{segModal.node()}</div>
   :tab==='events'?<div><h3 className='text-[17px] font-semibold text-slate-900'>Share conversion data with your ad networks</h3><p className='mt-1 max-w-3xl text-[13.5px] text-slate-600'>What each campaign turned into inside the clinic: leads, qualified leads, appointments, paying clients and revenue. These are the numbers to send back to Google and Meta once a connector is set up.</p>
    <Card className='mt-4'>{camp.loading?<Loading/>:!live.length?<Empty title='No events yet' sub='Events appear once ad campaigns bring in leads.'/>:<div className='overflow-x-auto'><table className='plain w-full min-w-[720px] text-[14px]'><thead><tr>{['Campaign','Leads','Qualified','Appointments','Converted','Revenue','Source'].map(h=><th key={h} className={th}>{h}</th>)}</tr></thead>
     <tbody>{live.map(r=>{const p=r.payload;return <tr key={r.id} className='border-t border-slate-100'><td className='px-4 py-3 font-semibold text-slate-900'>{p.name}</td><td className='px-4 py-3'>{num(p.leads)}</td><td className='px-4 py-3'>{num(p.qualifiedLeads)}</td><td className='px-4 py-3'>{num(p.appointments)}</td><td className='px-4 py-3'>{num(p.conversions)}</td><td className='px-4 py-3'>{money(p.revenue)}</td><td className='px-4 py-3 text-[12.5px] text-slate-500'>{p.metricsSource||'—'}</td></tr>;})}</tbody></table></div>}</Card></div>
   :<AdsAnalyze/>}</div>
  {modal.node()}</Card>;
}

function PromotionsPage(){
 const meta=useMeta();const p=useRows('promotions',{limit:1000});const inv=useRows(meta.can('invoices','view')?'invoices':'',{limit:1000});
 const live=p.rows.filter(r=>r.status!=='archived');const act=live.filter(r=>r.status==='active');const pct=act.filter(r=>r.payload.discountType==='percent');
 const disc=inv.rows.filter(r=>!['void','archived','cancelled'].includes(r.status)).reduce((a,r)=>a+num(r.payload.discount),0);
 const top=<div className='mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4'>{[['Active deals',act.length],['Total redemptions',live.reduce((a,r)=>a+num(r.payload.used),0)],['Discount given',meta.can('invoices','view')?money(disc):'—'],['Avg. discount',pct.length?`${Math.round(pct.reduce((a,r)=>a+num(r.payload.discountValue),0)/pct.length)}%`:'—']].map(([l,v])=><div key={String(l)} className='rounded-2xl border border-slate-200 bg-white px-5 py-4'><p className='text-[11.5px] font-semibold uppercase tracking-wide text-slate-500'>{l}</p><p className='mt-1.5 text-[24px] font-semibold text-slate-900'>{p.loading?'…':v}</p></div>)}</div>;
 return <ListView resource='promotions' crumbs='Marketing' title='Promotions' sub='Create discount codes, flash sales and last-minute offers to keep your calendar full and reward loyal clients.' top={top} createLabel='Create promotion' statuses={['active','draft','paused','expired']} preset={{discountType:'percent'}}
     cols={[{label:'Promotion',cell:r=><><b className='font-semibold text-slate-900'>{r.payload.name}</b><span className='block text-[12px] text-slate-400'>{r.payload.description}</span></>},{label:'Code',cell:r=><code className='rounded bg-slate-100 px-2 py-0.5 text-[12.5px]'>{r.payload.code}</code>},{label:'Discount',cell:r=>r.payload.discountType==='percent'?`${r.payload.discountValue}%`:money(r.payload.discountValue)},{label:'Runs',cell:r=>`${fmtDate(r.payload.startDate)} – ${fmtDate(r.payload.endDate)}`},{label:'Used',right:true,cell:r=>`${num(r.payload.used)}${r.payload.usageLimit?` / ${r.payload.usageLimit}`:''}`}]}/>;
}
function WorkflowsPage(){
 const meta=useMeta();const a=useRows('automations',{limit:1000});const runs=useRows(meta.can('automationruns','view')?'automationruns':'',{limit:1000,sort:'created_at'});const [hist,setHist]=useState(false);
 const live=a.rows.filter(r=>r.status!=='archived');const since=addDays(todayStr(),-30);const recent=runs.rows.filter(r=>String(r.payload.ranAt||r.created_at).slice(0,10)>=since);
 const ok=recent.filter(r=>r.payload.outcome==='success'||r.status==='success').length,bad=recent.filter(r=>r.payload.outcome==='failed'||r.status==='failed').length;
 const top=<div className='mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5'>{[['Total workflows',live.length],['Active',live.filter(r=>r.status==='active').length],['Paused or draft',live.filter(r=>r.status!=='active').length],['Runs, last 30 days',meta.can('automationruns','view')?recent.length:'—'],['Failed runs',meta.can('automationruns','view')?bad:'—']].map(([l,v],i)=><div key={String(l)} className={`rounded-2xl border bg-white px-5 py-4 ${i===4&&Number(v)>0?'border-red-200':'border-slate-200'}`}><p className='text-[12.5px] text-slate-500'>{l}</p><p className={`mt-1 text-[24px] font-semibold ${i===4&&Number(v)>0?'text-red-600':'text-slate-900'}`}>{a.loading?'…':v}</p>{i===3&&recent.length?<p className='text-[12px] text-slate-500'>{Math.round(ok/recent.length*100)}% succeeded</p>:null}</div>)}</div>;
 const extra=meta.can('automationruns','view')?<Btn onClick={()=>setHist(true)}>Run history</Btn>:null;
 return <><WorkflowsList top={top} extra={extra}/>
  {hist&&<ModalUi title='Run history' eyebrow='Last 200 workflow runs' wide onClose={()=>setHist(false)}><div className='p-6'>{runs.loading?<Loading/>:!runs.rows.length?<Empty title='No runs yet' sub='Runs appear here each time a workflow fires.'/>:
   <div className='max-h-[calc(60vh/var(--z))] overflow-auto rounded-xl border border-slate-100'><table className='plain w-full text-[13.5px]'><thead><tr className='bg-slate-50'>{['When','Workflow','Event','Record','Outcome','Detail'].map(h=><th key={h} className='px-4 py-2 text-left text-[11.5px] font-semibold uppercase text-slate-500'>{h}</th>)}</tr></thead>
    <tbody>{runs.rows.slice(0,200).map(r=>{const o=String(r.payload.outcome||r.status);return <tr key={r.id} className='border-t border-slate-100'><td className='whitespace-nowrap px-4 py-2 text-slate-600'>{fmtDate(r.payload.ranAt||r.created_at)}</td><td className='px-4 py-2 font-semibold text-slate-900'>{r.payload.rule}</td><td className='px-4 py-2'>{pretty(r.payload.event||'—')}</td><td className='px-4 py-2 text-slate-600'>{r.payload.recordRef||'—'}</td><td className='px-4 py-2'><Badge tone={o==='success'?'good':o==='failed'?'bad':'neutral'}>{pretty(o)}</Badge></td><td className='max-w-xs px-4 py-2 text-slate-500'>{r.payload.detail||'—'}</td></tr>;})}</tbody></table></div>}</div></ModalUi>}</>;
}

function Reviews(){
 const meta=useMeta();const data=useRows('feedback',{limit:1000,sort:'created_at'});const modal=useModal(data.reload);const toast=useToast();
 const [f,setF]=useState('all');const [source,setSource]=useState('all');const [sort,setSort]=useState('latest');const [q,setQ]=useState('');
 const live=data.rows.filter(r=>r.status!=='archived');const visible=live.filter(r=>r.status!=='hidden');
 const rating=(r:Row)=>num(r.payload.rating);const needs=(r:Row)=>['new','reviewed'].includes(r.status)&&!r.payload.reply;
 const avg=visible.length?visible.reduce((a,r)=>a+rating(r),0)/visible.length:0;
 const dist=[5,4,3,2,1].map(n=>({n,c:visible.filter(r=>rating(r)===n).length}));
 const week=addDays(todayStr(),-7);const newWeek=live.filter(r=>dateOnly(r.created_at)>=week).length;
 const answered=visible.filter(r=>r.payload.reply||['replied','resolved'].includes(r.status)).length;
 const sources=[...new Set(live.map(r=>String(r.payload.source||'')).filter(Boolean))];
 const shown=live.filter(r=>(f==='hidden'?r.status==='hidden':r.status!=='hidden')&&(f==='all'||f==='hidden'||(f==='needs'&&needs(r))||(f==='critical'&&rating(r)<=2)||(f==='5'&&rating(r)===5)||(f==='3'&&rating(r)<=3))&&(source==='all'||r.payload.source===source)&&hasText(r,q))
  .sort((a,b)=>sort==='oldest'?a.created_at.localeCompare(b.created_at):sort==='low'?rating(a)-rating(b):sort==='high'?rating(b)-rating(a):b.created_at.localeCompare(a.created_at));
 const setStatus=async(r:Row,a:string)=>{try{await act('feedback',r.id,a);toast.push('ok','Updated');data.reload();}catch(e:any){toast.push('err',e.message);}};
 const reply=(r:Row)=>modal.open({k:'action',resource:'feedback',row:r,action:meta.resources.feedback.actions.find(a=>a.key==='reply')!});
 return <div>
  <PageHead crumbs='Marketing / Reviews' title='Reviews' sub='What clients say about your clinic. Reply, hide or follow up from here.'>{meta.can('feedback','create')&&<Btn onClick={()=>modal.open({k:'create',resource:'feedback'})}><Plus size={16}/>Add review</Btn>}{meta.can('feedback','export')&&<Btn onClick={()=>downloadCsv('reviews',[{key:'customer',label:'Reviewer'},{key:'rating',label:'Rating'},{key:'source',label:'Source'},{key:'comment',label:'Review'},{key:'reply',label:'Reply'}],shown.map(r=>({...r.payload})))}><Download size={15}/>Export</Btn>}</PageHead>
  <section className='mb-5 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B1F3A] via-[#12305A] to-[#1B4B7A] p-6 text-white md:p-10'>
   <div className='grid gap-8 lg:grid-cols-5'>
    <div className='lg:col-span-3'><span className='inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[13px] font-semibold'><span className='grid h-5 w-5 place-items-center rounded-full bg-amber-300 text-[#0B1F3A]'><Check size={13}/></span>{newWeek} new reviews <span className='text-white/50'>·</span> {live.filter(needs).length} awaiting your reply</span>
     <h3 className='mt-5 text-[44px] font-bold leading-[1.02] tracking-tight md:text-[64px]'>Your patients<br/>are<br/><span className='bg-gradient-to-r from-sky-300 via-teal-200 to-amber-200 bg-clip-text italic text-transparent'>loving you.</span></h3>
     <p className='mt-4 text-[15px] text-white/75'>{live.filter(x=>dateOnly(x.created_at)>=addDays(todayStr(),-90)).length} reviews in the last 90 days.</p>
     <button type='button' onClick={()=>{setF('needs');document.getElementById('review-list')?.scrollIntoView({behavior:'smooth'});}} className='mt-5 inline-flex h-12 items-center gap-2 rounded-full bg-amber-300 px-6 text-[15px] font-semibold text-[#0B1F3A] hover:bg-amber-200'><MessageSquareReply size={17}/>Reply to {live.filter(needs).length} reviews</button>
     <div className='mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4'>{[['New this week',newWeek],['Response rate',`${visible.length?Math.round(answered/visible.length*100):0}%`],['Needs reply',live.filter(needs).length],['5-star',dist[0].c]].map(([l,v])=><div key={String(l)} className='rounded-xl border border-white/10 bg-white/5 px-4 py-3'><p className='text-[11px] uppercase tracking-wider text-white/60'>{l}</p><p className='mt-1 text-[22px] font-semibold'>{v}</p></div>)}</div></div>
    <div className='space-y-4 lg:col-span-2'><div className='rounded-2xl border border-white/10 bg-white/5 p-6'><div className='flex items-end gap-4'><span className='text-[72px] font-bold leading-none'>{avg.toFixed(1)}<span className='text-[22px] font-normal text-white/50'>/5</span></span><span className='pb-2 text-white/70'><Stars n={Math.round(avg)} size={16}/><span className='mt-1 block text-[11.5px] font-semibold uppercase tracking-wider'>Overall rating</span><span className='block text-[12.5px]'>{visible.length} reviews · {sources.length} sources</span></span></div>
     <ul className='mt-5 space-y-2'>{dist.map(d=><li key={d.n} className='flex items-center gap-3 text-[12.5px]'><span className='w-4 text-white/70'>{d.n}</span><span className='h-1.5 flex-1 rounded-full bg-white/15'><span className='block h-1.5 rounded-full bg-amber-300' style={{width:`${visible.length?d.c/visible.length*100:0}%`}}/></span><span className='w-6 text-right text-white/70'>{d.c}</span></li>)}</ul></div>
     <div className='rounded-2xl border border-white/10 bg-white/5 p-5'><p className='text-[11.5px] font-semibold uppercase tracking-wider text-white/60'>By platform</p><ul className='mt-3 divide-y divide-white/10'>{sources.length?sources.map(src=>{const xs=visible.filter(x=>x.payload.source===src);const av=xs.length?xs.reduce((a,x)=>a+rating(x),0)/xs.length:0;return <li key={src} className='flex items-center justify-between py-2.5 text-[14px]'><span className='font-semibold'>{src}</span><span className='flex items-center gap-1.5'><Star size={13} className='fill-amber-300 text-amber-300'/>{av.toFixed(1)}<span className='text-white/50'>/{xs.length}</span></span></li>;}):<li className='py-2 text-[13px] text-white/60'>No reviews yet.</li>}</ul></div></div>
   </div></section>
  <div className='mb-4 flex flex-wrap items-center gap-3'>
   <Chips value={f} onChange={setF} items={[{key:'all',label:'All',count:visible.length},{key:'needs',label:'Needs reply',count:live.filter(needs).length},{key:'critical',label:'Critical',count:visible.filter(r=>rating(r)<=2).length},{key:'5',label:'5 ★',count:dist[0].c},{key:'3',label:'3 ★ or less',count:visible.filter(r=>rating(r)<=3).length},{key:'hidden',label:'Hidden',count:live.length-visible.length}]}/>
   <span className='flex-1'/><Pick label='Source' value={source} onChange={setSource} options={[{key:'all',label:'All sources'},...sources.map(s=>({key:s,label:s}))]}/>
   <Pick label='Sort' value={sort} onChange={setSort} options={[{key:'latest',label:'Latest'},{key:'oldest',label:'Oldest'},{key:'low',label:'Lowest rating'},{key:'high',label:'Highest rating'}]}/>
   <SearchBox className='w-full sm:w-60' value={q} onChange={setQ} placeholder='Search patient, clinician, source…'/></div>
  <div id='review-list'/><Card>{data.loading?<Loading/>:data.err?<p role='alert' className='p-5 text-[13px] text-red-600'>{data.err}</p>:!shown.length?<Empty title='No reviews match these filters' sub='Try another filter, or clear the search.'/>:
   <div className='overflow-x-auto'><table className='w-full min-w-[860px]'><thead><tr>{['Reviewer','Rating','Source','Review','Assigned to',''].map(h=><th key={h} className='!bg-transparent !px-4 !py-3 !text-left !text-[12px] !normal-case !tracking-normal !font-semibold !text-slate-500'>{h}</th>)}</tr></thead>
    <tbody className='divide-y divide-slate-100'>{shown.map(r=><tr key={r.id} className='align-top hover:bg-slate-50/70'>
     <td className='!px-4 !py-3'><span className='flex items-center gap-3'><Avatar name={r.payload.customer}/><span><b className='block text-[13.5px] font-semibold text-slate-900'>{r.payload.customer}</b><span className='text-[12px] text-slate-500'>{fmtDate(r.created_at)}</span></span></span></td>
     <td className='!px-4 !py-3 whitespace-nowrap'><Stars n={rating(r)}/><span className='ml-1 text-[12px] text-slate-500'>{rating(r).toFixed(1)}</span></td>
     <td className='!px-4 !py-3 !text-[13px] !text-slate-600'>{r.payload.source||'—'}</td>
     <td className='!px-4 !py-3 !text-[13.5px] !text-slate-700 max-w-md'>{r.payload.comment}{r.payload.reply&&<span className='mt-2 block rounded-lg bg-[#E8F1FC] px-3 py-2 text-[12.5px] text-slate-700'><b className='text-[#1565C0]'>Your reply · </b>{r.payload.reply}</span>}{r.payload.service&&<span className='mt-1 block text-[12px] text-slate-400'>{r.payload.service}</span>}</td>
     <td className='!px-4 !py-3 !text-[13px]'>{r.payload.assignedTo||<span className='text-slate-400'>Unassigned</span>}</td>
     <td className='!px-4 !py-3 whitespace-nowrap text-right'>{meta.can('feedback','edit')&&r.status!=='hidden'&&<Btn kind={needs(r)?'primary':'outline'} className='!px-3 !py-1.5' onClick={()=>reply(r)}><MessageSquareReply size={14}/>{r.payload.reply?'Edit reply':'Reply'}</Btn>}
      <RowMenu items={[...(meta.can('feedback','edit')?[r.status==='hidden'?{label:'Show again',onClick:()=>setStatus(r,'unhide')}:{label:'Hide review',onClick:()=>setStatus(r,'hide')}]:[]),...(meta.can('feedback','edit')&&!['resolved','hidden'].includes(r.status)?[{label:'Mark resolved',onClick:()=>setStatus(r,'resolve')}]:[]),...(meta.can('feedback','edit')?[{label:'Edit',onClick:()=>modal.open({k:'edit',resource:'feedback',row:r})}]:[])]}/></td></tr>)}</tbody></table></div>}</Card>
  {modal.node()}</div>;
}

const THEME:Record<string,string>={orange:'from-amber-400 to-orange-600',purple:'from-violet-500 to-indigo-700',blue:'from-sky-400 to-blue-700',green:'from-emerald-400 to-teal-700',pink:'from-pink-400 to-rose-600'};
function GiftCards(){
 const meta=useMeta();const data=useRows('giftcards',{limit:500,sort:'created_at'});const modal=useModal(data.reload);const menu=useMenu('giftcards',modal.open);
 const [f,setF]=useState('all');const [q,setQ]=useState('');
 const live=data.rows.filter(r=>r.status!=='archived');const shown=live.filter(r=>(f==='all'||r.status===f)&&hasText(r,q));
 return <div>
  <PageHead title={`Gift cards`} crumbs={`${data.rows.filter(x=>x.status!=='archived').length} vouchers`} sub='Sell pre-paid vouchers clients can spend on services. Great for occasions, gifting and retention.'>{meta.can('giftcards','create')&&<Btn kind='primary' onClick={()=>modal.open({k:'create',resource:'giftcards',preset:{theme:'blue',validityMonths:12}})}><Plus size={16}/>Create voucher</Btn>}</PageHead>
  <div className='mb-4 flex flex-wrap items-center gap-3'><SearchBox className='w-full sm:w-72' value={q} onChange={setQ} placeholder='Search vouchers by name, value or theme…'/><span className='flex-1'/>
   <Chips value={f} onChange={setF} items={[{key:'all',label:'All',count:live.length},{key:'on_sale',label:'On sale',count:live.filter(r=>r.status==='on_sale').length},{key:'not_on_sale',label:'Not on sale',count:live.filter(r=>r.status==='not_on_sale').length}]}/></div>
  {data.loading?<Card><Loading/></Card>:!shown.length?<Card><Empty title={live.length?'No vouchers match':'No gift cards yet'} sub='Create a voucher and put it on sale.'/></Card>:
   <div className='grid gap-5 sm:grid-cols-2 xl:grid-cols-3'>{shown.map(r=><article key={r.id} className='group'>
    <button onClick={()=>meta.can('giftcards','edit')&&modal.open({k:'edit',resource:'giftcards',row:r})} className={`relative block aspect-[16/9] w-full overflow-hidden rounded-2xl bg-gradient-to-br ${THEME[r.payload.theme]||THEME.blue} p-5 text-left text-white shadow-md transition group-hover:-translate-y-0.5 group-hover:shadow-xl`}>
     <span className='flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[.2em] text-white/80'><Gift size={13}/>Gift card</span>
     <span className='absolute inset-0 grid place-items-center text-[40px] font-semibold drop-shadow'>{money(r.payload.amount)}</span>
     <span className='absolute bottom-4 left-5 text-[12px] text-white/85'>Valid for {r.payload.validityMonths||12} months</span><span className='absolute bottom-4 right-5 font-mono text-[11px] text-white/70'>{r.payload.code}</span></button>
    <div className='mt-2.5 flex items-start justify-between gap-2'><div className='min-w-0'><h3 className='truncate text-[14.5px] font-semibold text-slate-900'>{r.payload.name}</h3><p className='mt-0.5 flex items-center gap-2 text-[12px] text-slate-500'><Badge tone={tone(r.status)}>{pretty(r.status)}</Badge>{num(r.payload.sold)} sold</p></div><RowMenu items={menu(r)}/></div></article>)}</div>}
  {modal.node()}</div>;
}

function LineChart({series,labels}:{series:{name:string;color:string;v:number[]}[];labels:string[]}){
 const W=640,H=200,P=28;const max=Math.max(10,...series.flatMap(s=>s.v));const x=(i:number)=>P+i*(W-2*P)/Math.max(1,labels.length-1);const y=(v:number)=>H-P-v/max*(H-2*P);
 return <svg viewBox={`0 0 ${W} ${H}`} role='img' aria-label='Points earned and redeemed by month' className='w-full'>
  {[0,.5,1].map(t=><g key={t}><line x1={P} x2={W-P} y1={y(max*t)} y2={y(max*t)} stroke='#E5E7EB'/><text x={4} y={y(max*t)+4} fontSize='10' fill='#94A3B8'>{Math.round(max*t)}</text></g>)}
  {series.map(s=><g key={s.name}><polyline fill='none' stroke={s.color} strokeWidth='2.5' strokeLinejoin='round' points={s.v.map((v,i)=>`${x(i)},${y(v)}`).join(' ')}/>{s.v.map((v,i)=><circle key={i} cx={x(i)} cy={y(v)} r='3' fill={s.color}><title>{`${s.name} ${labels[i]}: ${v}`}</title></circle>)}</g>)}
  {labels.map((l,i)=><text key={l} x={x(i)} y={H-8} fontSize='10' textAnchor='middle' fill='#94A3B8'>{l}</text>)}</svg>;
}
type Prog={name:string;active:boolean;earnsOn:string[];pointsPer100:number;canEdit?:boolean};
const EARN=[['service','Purchasing a Service'],['product','Purchasing a Product'],['package','Purchasing a Package']];
function LoyaltySettings({p,onClose,onSaved}:{p:Prog;onClose:()=>void;onSaved:(p:Prog)=>void}){
 const toast=useToast();const [v,setV]=useState<Prog>(p);const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 const save=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setErr('');try{const n=await api<Prog>('/system/loyalty',{method:'PUT',body:JSON.stringify(v)});toast.push('ok','Loyalty programme saved');onSaved({...n,canEdit:p.canEdit});}catch(x:any){setErr(x.message);setBusy(false);}};
 return <ModalUi title='Loyalty settings' onClose={onClose}><form onSubmit={save} className='space-y-4 p-6'>
  <label className='block text-[13px] font-semibold text-slate-700'>Programme name<input value={v.name} onChange={e=>setV({...v,name:e.target.value})} className='mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 text-[14px] font-normal'/></label>
  <label className='flex items-center justify-between rounded-xl border border-slate-200 p-3 text-[14px]'><span><b className='block'>Programme is active</b><span className='text-[12.5px] text-slate-500'>When off, paid invoices stop earning points. Balances stay.</span></span><input type='checkbox' checked={v.active} onChange={e=>setV({...v,active:e.target.checked})} className='h-5 w-5'/></label>
  <fieldset><legend className='text-[13px] font-semibold text-slate-700'>Earns points on</legend><div className='mt-2 space-y-2'>{EARN.map(([k,l])=><label key={k} className='flex items-center gap-2 text-[14px]'><input type='checkbox' checked={v.earnsOn.includes(k)} onChange={e=>setV({...v,earnsOn:e.target.checked?[...v.earnsOn,k]:v.earnsOn.filter(x=>x!==k)})}/>{l}</label>)}</div></fieldset>
  <label className='block text-[13px] font-semibold text-slate-700'>Points for every ৳100 spent<input type='number' min={0} max={1000} step='0.5' value={v.pointsPer100} onChange={e=>setV({...v,pointsPer100:Number(e.target.value)})} className='mt-1 h-11 w-40 rounded-xl border border-slate-200 px-3 text-[14px] font-normal'/></label>
  <p className='text-[12.5px] text-slate-500'>Points are posted automatically when an invoice is fully paid, once per invoice.</p>
  {err&&<p role='alert' className='rounded-lg bg-red-50 p-2.5 text-[13px] text-red-600'>{err}</p>}
  <div className='flex justify-end gap-2'><Btn type='button' onClick={onClose}>Cancel</Btn><Btn kind='primary' disabled={busy}>{busy?'Saving…':'Save settings'}</Btn></div></form></ModalUi>;
}
function Loyalty(){
 const [prog,setProg]=useState<Prog|null>(null);const [cfg,setCfg]=useState(false);
 React.useEffect(()=>{api<Prog>('/system/loyalty').then(setProg).catch(()=>{});},[]);
 const meta=useMeta();const data=useRows('loyaltyevents',{limit:1000,sort:'created_at'});const modal=useModal(data.reload);const menu=useMenu('loyaltyevents',modal.open);
 const [f,setF]=useState('all');const [q,setQ]=useState('');
 const live=data.rows.filter(r=>r.status==='posted');
 const signed=(r:Row)=>(r.payload.type==='redeemed'?-1:1)*num(r.payload.points);
 const balances=useMemo(()=>{const m=new Map<string,number>();for(const r of live)m.set(r.payload.customer,(m.get(r.payload.customer)||0)+signed(r));return [...m.entries()].sort((a,b)=>b[1]-a[1]);},[live]);
 const since=addDays(todayStr(),-90);const recent=live.filter(r=>String(r.payload.eventDate||'')>=since);
 const earned90=recent.filter(r=>r.payload.type!=='redeemed').reduce((a,r)=>a+num(r.payload.points),0);const redeemed90=recent.filter(r=>r.payload.type==='redeemed').reduce((a,r)=>a+num(r.payload.points),0);
 const months=Array.from({length:12},(_,i)=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-(11-i));return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;});
 const series=[{name:'Earned',color:'#1976D2',v:months.map(m=>live.filter(r=>r.payload.type!=='redeemed'&&String(r.payload.eventDate||'').startsWith(m)).reduce((a,r)=>a+num(r.payload.points),0))},{name:'Redeemed',color:'#F59E0B',v:months.map(m=>live.filter(r=>r.payload.type==='redeemed'&&String(r.payload.eventDate||'').startsWith(m)).reduce((a,r)=>a+num(r.payload.points),0))}];
 const list=data.rows.filter(r=>r.status!=='void'&&(f==='all'||r.payload.type===f)&&hasText(r,q)).sort((a,b)=>String(b.payload.eventDate).localeCompare(String(a.payload.eventDate)));
 return <div>
  <div className='mb-5 flex flex-wrap items-end justify-between gap-4'><div><p className='text-[12px] font-semibold uppercase tracking-[.14em] text-[#1565C0]'>Loyalty programme</p><h2 className='mt-1 text-[30px] font-semibold tracking-tight text-slate-900'>{prog?.name||'Loyalty points'}</h2><p className='mt-1 max-w-xl text-[14px] text-slate-600'>The heart-beat of your loyalty programme: points earned, spent and what’s driving rebookings.</p></div>
   <div className='flex flex-wrap items-center gap-2'>{prog&&<span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold ${prog.active?'bg-emerald-50 text-emerald-700':'bg-slate-100 text-slate-600'}`}><span className='h-2 w-2 rounded-full bg-current'/>{prog.active?'Active':'Paused'}</span>}
    {meta.can('loyaltyevents','create')&&<Btn onClick={()=>modal.open({k:'create',resource:'loyaltyevents',preset:{type:'earned',eventDate:todayStr()}})}><Plus size={16}/>Add points</Btn>}
    {prog?.canEdit&&<Btn kind='primary' onClick={()=>setCfg(true)}>Configure campaign</Btn>}</div></div>
  {prog&&<div className='mb-5 flex flex-wrap items-center gap-5 rounded-2xl border border-slate-200 bg-gradient-to-r from-[#F4F9FF] to-white p-5'><span className='grid h-12 w-12 place-items-center rounded-xl bg-[#E8F1FC] text-[#1565C0]'><Gift size={22}/></span>
   <div className='min-w-0 flex-1'><p className='text-[11.5px] font-semibold uppercase tracking-[.14em] text-[#1565C0]'>Your campaign type</p><p className='mt-0.5 flex items-center gap-2 text-[19px] font-semibold text-slate-900'>Earning campaign <Badge tone={prog.active?'good':'warn'}>{prog.active?'Live':'Paused'}</Badge></p><p className='text-[13.5px] text-slate-600'>Clients earn {prog.pointsPer100} point{prog.pointsPer100===1?'':'s'} for every ৳100 they spend, posted when the invoice is paid.</p>
    <div className='mt-2 flex flex-wrap items-center gap-2 text-[12px] font-semibold uppercase text-slate-500'>Earns on {prog.earnsOn.length?EARN.filter(([k])=>prog.earnsOn.includes(k)).map(([k,l])=><span key={k} className='rounded-full border border-slate-200 bg-white px-3 py-1 text-[12.5px] font-semibold normal-case text-slate-800'>{l}</span>):<span className='normal-case text-slate-400'>nothing yet</span>}</div></div></div>}
  {cfg&&prog&&<LoyaltySettings p={prog} onClose={()=>setCfg(false)} onSaved={n=>{setProg(n);setCfg(false);}}/>}
  {data.loading?<Card><Loading/></Card>:<>
   <div className='mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4'>
    <Stat label='Outstanding points' value={balances.reduce((a,[,v])=>a+Math.max(0,v),0).toLocaleString()} hint='Liability on the books'/>
    <Stat label='Active members' value={new Set(recent.map(r=>r.payload.customer)).size} hint='Earned or spent in 90 days'/>
    <Stat label='Redemption rate' value={`${earned90?Math.round(redeemed90/earned90*100):0}%`} hint='Redeemed vs earned, 90 days'/>
    <Stat label='Members with points' value={balances.filter(([,v])=>v>0).length}/></div>
   <div className='mb-5 grid gap-5 lg:grid-cols-3'>
    <Card className='p-5 lg:col-span-2'><div className='mb-2 flex items-center justify-between'><h3 className='text-[15px] font-semibold'>Points activity</h3><span className='flex gap-4 text-[12px] text-slate-500'>{series.map(s=><span key={s.name} className='flex items-center gap-1.5'><i className='h-2.5 w-2.5 rounded-full' style={{background:s.color}}/>{s.name}</span>)}</span></div><LineChart series={series} labels={months.map(m=>new Date(`${m}-01T00:00:00`).toLocaleString('en-GB',{month:'short'}))}/></Card>
    <Card className='p-5'><h3 className='mb-3 text-[15px] font-semibold'>Highest balances</h3>{!balances.length?<p className='text-[13px] text-slate-500'>No points yet.</p>:<ol className='space-y-3'>{balances.slice(0,6).map(([n,v],i)=><li key={n} className='flex items-center gap-3 text-[13.5px]'><span className='w-4 text-[12px] text-slate-400'>{i+1}</span><Avatar name={n} size={30}/><span className='flex-1 truncate font-medium'>{n}</span><b className='tabular-nums text-[#1976D2]'>{v} pts</b></li>)}</ol>}</Card></div>
   <div className='mb-3 flex flex-wrap items-center gap-3'><h3 className='text-[16px] font-semibold'>Activity</h3><Chips value={f} onChange={setF} items={[{key:'all',label:'All'},{key:'earned',label:'Earned'},{key:'redeemed',label:'Redeemed'},{key:'adjusted',label:'Adjusted'}]}/><span className='flex-1'/><SearchBox className='w-full sm:w-60' value={q} onChange={setQ} placeholder='Search client or reason'/>
    {meta.can('loyaltyevents','export')&&<Btn onClick={()=>downloadCsv('loyalty-activity',[{key:'eventDate',label:'Date'},{key:'customer',label:'Client'},{key:'type',label:'Type'},{key:'points',label:'Points'},{key:'reason',label:'Reason'}],list.map(r=>r.payload))}><Download size={15}/>Export</Btn>}</div>
   <Card>{!list.length?<Empty title='No activity matches' sub='Try another filter.'/>:<div className='overflow-x-auto'><table className='w-full min-w-[640px]'><thead><tr>{['Date','Client','Type','Points','Reason',''].map(h=><th key={h} className='!bg-transparent !px-4 !py-3 !text-left !text-[12px] !normal-case !tracking-normal !font-semibold !text-slate-500'>{h}</th>)}</tr></thead>
    <tbody className='divide-y divide-slate-100'>{list.slice(0,100).map(r=><tr key={r.id} className='hover:bg-slate-50/70'><td className='!px-4 !py-3 !text-[13px]'>{fmtDate(r.payload.eventDate)}</td><td className='!px-4 !py-3 !text-[13.5px] font-medium'><span className='flex items-center gap-2'><Avatar name={r.payload.customer} size={26}/>{r.payload.customer}</span></td><td className='!px-4 !py-3'><Badge tone={r.payload.type==='redeemed'?'warn':'good'}>{r.payload.type}</Badge></td><td className={`!px-4 !py-3 !text-[13.5px] font-semibold tabular-nums ${r.payload.type==='redeemed'?'text-amber-600':'text-emerald-600'}`}>{r.payload.type==='redeemed'?'−':'+'}{r.payload.points}</td><td className='!px-4 !py-3 !text-[13px] !text-slate-600'>{r.payload.reason||'—'}</td><td className='!px-4 !py-3 text-right'><RowMenu items={menu(r)}/></td></tr>)}</tbody></table></div>}</Card></>}
  {modal.node()}</div>;
}

function Referral(){
 const meta=useMeta();const prog=useRows('referralprograms',{limit:20,sort:'created_at'});const [wiz,setWiz]=useState(false);const program=prog.rows.find(r=>r.status==='active');
 const data=useRows('referrals',{limit:500});const GOALS:[string,string,string][]=[['client_created','Client created','A friend becomes a client'],['first_booking','First booking','The friend books their first visit'],['first_purchase','First purchase','The friend pays for their first treatment']];
 const live=data.rows.filter(r=>r.status!=='archived');
 return <div>
  <Card className='mb-5 flex flex-wrap items-center justify-between gap-4 p-5'><div><p className='text-[11px] font-semibold uppercase tracking-wider text-[#1976D2]'>{program?'Program live':'Referral program'}</p><h3 className='mt-1 text-[18px] font-semibold text-slate-900'>{program?program.payload.name:'Turn happy clients into your best growth channel'}</h3><p className='mt-1 text-[13px] text-slate-500'>{program?`Goal: ${pretty(program.payload.goal)} · referrer gets ${money(program.payload.referrerReward)}, friend gets ${money(program.payload.friendReward)} · ${program.payload.shareLink}`:'Set a goal and a reward, then clients can share a link with friends.'}</p></div>{meta.can('referralprograms','create')&&<Btn kind='primary' onClick={()=>setWiz(true)}>{program?'Set up a new program':'Set up referral program'}</Btn>}</Card>
  {wiz&&<ReferralWizard onClose={()=>setWiz(false)} onSaved={()=>{setWiz(false);prog.reload();}}/>}
  <div className='mb-5 grid gap-3 sm:grid-cols-3'>{GOALS.map(([k,l,d])=>{const rows=live.filter(r=>r.payload.goal===k);return <Card key={k} className='p-4'><p className='text-[11px] font-semibold uppercase tracking-wider text-[#1976D2]'>{l}</p><p className='mt-1 text-[13px] text-slate-500'>{d}</p><p className='mt-3 text-[22px] font-semibold'>{rows.length}<span className='ml-1 text-[12px] font-normal text-slate-400'>referrals</span></p><p className='text-[12px] text-slate-500'>{money(rows.filter(r=>r.payload.rewardStatus==='paid').reduce((a,r)=>a+num(r.payload.reward),0))} rewards paid</p></Card>;})}</div>
  <ListView resource='referrals' title='Referrals' sub='Clients who bring friends. Mark a referral qualified when the goal is met, then pay the reward.' createLabel='Add referral' statuses={['pending','qualified','rewarded','void']}
   cols={[{label:'Referred by',cell:r=><span className='flex items-center gap-2'><Avatar name={r.payload.referrer} size={26}/>{r.payload.referrer}</span>},{label:'Friend',cell:r=><>{r.payload.referred}<span className='block text-[12px] text-slate-400'>{r.payload.referredPhone}</span></>},{label:'Goal',cell:r=>pretty(r.payload.goal||'—')},{label:'Reward',right:true,cell:r=>money(r.payload.reward)},{label:'Reward status',cell:r=><Badge tone={r.payload.rewardStatus==='paid'?'good':'warn'}>{r.payload.rewardStatus||'pending'}</Badge>}]}/></div>;
}

function Social(){
 const router=useRouter();const data=useRows('socialaccounts',{limit:200});const meta=useMeta();
 const live=data.rows.filter(r=>r.status!=='archived');
 return <div><PageHead title='Social' sub='Facebook, Instagram and WhatsApp accounts that bring leads and messages into the CRM.'>{meta.can('socialaccounts','view')&&<Btn kind='primary' onClick={()=>router.push('/module/integrations/social-channels')}>Manage channels</Btn>}</PageHead>
  {data.loading?<Card><Loading/></Card>:!live.length?<Card><Empty title='No accounts connected' sub='Connect an account from Settings → Social channels.'><Btn kind='primary' onClick={()=>router.push('/module/integrations/social-channels')}>Connect an account</Btn></Empty></Card>:
   <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>{live.map(r=><Card key={r.id} className='p-5'><div className='flex items-start justify-between'><span className='grid h-10 w-10 place-items-center rounded-xl bg-[#E8F1FC] text-[13px] font-bold text-[#1976D2]'>{String(r.payload.platform||'?').slice(0,2).toUpperCase()}</span><Badge tone={tone(r.status)}>{r.status}</Badge></div>
    <h3 className='mt-3 text-[15px] font-semibold'>{r.payload.accountName}</h3><p className='text-[12.5px] text-slate-500'>{r.payload.platform}{r.payload.accountId?` · ${r.payload.accountId}`:''}</p>
    <dl className='mt-4 grid grid-cols-2 gap-2 text-[12px]'><div><dt className='text-slate-400'>Webhook</dt><dd className='font-medium capitalize'>{r.payload.webhookStatus||'—'}</dd></div><div><dt className='text-slate-400'>Last sync</dt><dd className='font-medium'>{r.payload.lastSync?fmtDate(r.payload.lastSync):'—'}</dd></div></dl></Card>)}</div>}</div>;
}

function Ads(){
 const data=useRows('ads',{limit:500});const live=data.rows.filter(r=>r.status!=='archived');
 const running=live.filter(r=>r.status==='active');const spent=live.reduce((a,r)=>a+num(r.payload.spent),0);const leads=live.reduce((a,r)=>a+num(r.payload.leads),0);
 return <div>
  <div className='mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4'><Stat label='Running ads' value={running.length}/><Stat label='Total spend' value={money(spent)}/><Stat label='Leads from ads' value={leads}/><Stat label='Cost per lead' value={leads?money(spent/leads):'—'}/></div>
  <ListView resource='ads' title='Ads' sub='Facebook, Instagram, Google and video ads, with what each one cost and how many leads it brought.' createLabel='Create ad' statuses={['active','draft','paused','ended']} preset={{platform:'Facebook',objective:'Leads'}}
   cols={[{label:'Ad',cell:r=><><b className='font-semibold text-slate-900'>{r.payload.name}</b><span className='block text-[12px] text-slate-400'>{r.payload.objective}</span></>},{label:'Platform',cell:r=>r.payload.platform||'—'},{label:'Budget',right:true,cell:r=>money(r.payload.budget)},{label:'Spent',right:true,cell:r=>money(r.payload.spent)},{label:'Clicks',right:true,cell:r=>num(r.payload.clicks).toLocaleString()},{label:'Leads',right:true,cell:r=>num(r.payload.leads)},{label:'Cost / lead',right:true,cell:r=>num(r.payload.leads)?money(num(r.payload.spent)/num(r.payload.leads)):'—'}]}/></div>;
}

export default function MarketingPage({tab}:{tab:string}){
 const router=useRouter();
 const t=TABS.some(x=>x.key===tab)?tab:'ads';
 return <div>
  <p className='mb-4 text-[13px] text-slate-500'>Marketing <span className='mx-1 text-slate-300'>›</span> <span className='font-medium text-slate-800'>{TABS.find(x=>x.key===t)?.label}</span></p>
  <div>
   {t==='ads'?<AdsPage/>:t==='reviews'?<Reviews/>:t==='gift-cards'?<GiftCards/>:t==='loyalty'?<Loyalty/>:t==='referral'?<Referral/>:t==='social'?<Social/>
   :t==='promotions'?<PromotionsPage/>
   :t==='campaigns'?<Campaigns/>
   :t==='capture-forms'?<ListView resource='captureforms' title='Capture forms' sub='Forms that collect leads, consent and feedback from your website, QR codes and chats.' createLabel='Create form' statuses={['published','draft']}
     cols={[{label:'Form',cell:r=><><b className='font-semibold text-slate-900'>{r.payload.name}</b><span className='block text-[12px] text-slate-400'>{r.payload.publicUrl}</span></>},{label:'Type',cell:r=>r.payload.type||'—'},{label:'Channel',cell:r=>r.payload.channel||'—'},{label:'Fields',right:true,cell:r=>num(r.payload.fields)},{label:'Submissions',right:true,cell:r=>num(r.payload.submissions)}]}/>
   :<WorkflowsPage/>}
  </div>
 </div>;
}
function WorkflowsList({top,extra}:{top:React.ReactNode;extra:React.ReactNode}){return <ListView resource='automations' title='Workflows' sub='Automate the repetitive parts of your clinic: when something happens, Revere does the next step.' top={top} extra={extra} createLabel='Create workflow' statuses={['active','draft','paused']}
     cols={[{label:'Workflow',cell:r=><b className='font-semibold text-slate-900'>{r.payload.name}</b>},{label:'When',cell:r=>pretty(r.payload.trigger||'—')},{label:'Then',cell:r=>`${pretty(r.payload.actionType||'—')}${r.payload.actionTarget?` · ${r.payload.actionTarget}`:''}`},{label:'Last run',cell:r=>r.payload.lastRunAt?fmtDate(r.payload.lastRunAt):'Never'}]}/>;}
