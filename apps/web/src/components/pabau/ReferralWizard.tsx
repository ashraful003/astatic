'use client';
// Full-screen referral set-up: Goals → Rewards → Referred user → Communications → Installation.
// "Launch" saves the program to the clinic database (resource "referralprograms").
import React,{useState} from 'react';
import {Check,X} from 'lucide-react';
import {api} from '@/lib/api';
import {useToast} from '../ui';
import {Btn} from './kit';

const GOALS:[string,string,string,string[]][]=[
 ['client_created','Client created','A single key action: fast, simple, focused.',['Friend clicks referral link','Friend completes the sign-up form','Referrer is rewarded']],
 ['first_booking','First booking','Two-stage validation for high-value campaigns.',['Friend clicks referral link','Friend creates an account','Friend books a first visit','Referrer is rewarded']],
 ['first_purchase','First purchase','Reward only when real revenue lands.',['Friend clicks referral link','Friend creates an account','Friend pays for a first treatment','Referrer is rewarded']]];
const STEPS=['Goals','Rewards','Referred user','Communications','Installation'];

export default function ReferralWizard({onClose,onSaved}:{onClose:()=>void;onSaved:()=>void}){
 const toast=useToast();const [step,setStep]=useState(0);const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 const [v,setV]=useState({name:'Refer a friend',goal:'first_booking',rewardType:'credit',referrerReward:500,friendReward:300,channel:'Link',message:'Hi! I love my treatments at our clinic and thought you would too. Book through my link and you get a welcome reward.'});
 const set=(k:string,x:any)=>setV(s=>({...s,[k]:x}));
 const link=`https://refer.revere.local/${v.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'program'}`;
 const launch=async()=>{setErr('');setBusy(true);try{const row:any=await api('/modules/referralprograms',{method:'POST',body:JSON.stringify({...v,shareLink:link})});
   await api(`/modules/referralprograms/${row.id}/actions/activate`,{method:'POST',body:'{}'});toast.push('ok','Referral program is live');onSaved();}catch(e:any){setErr(e.message);setBusy(false);}};
 const next=()=>{if(step===0&&!v.name.trim()){setErr('Give the program a name');return;}setErr('');if(step<STEPS.length-1)setStep(step+1);else launch();};
 const inp='w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[14px] outline-none focus:border-[#1976D2] focus:ring-2 focus:ring-[#1976D2]/15';
 return <div role='dialog' aria-modal='true' aria-label='Referral set-up' className='fixed inset-0 z-[80] overflow-y-auto bg-slate-50'>
  <div className='sticky top-0 z-10 flex items-center gap-4 border-b border-slate-200 bg-white px-5 py-3'>
   <button onClick={onClose} className='text-[13.5px] text-slate-600 hover:text-slate-900'>← Back to dashboard</button>
   <ol className='mx-auto flex items-center gap-1 text-[13.5px]'>{STEPS.map((s,i)=><li key={s} className='flex items-center gap-1'><button onClick={()=>i<=step&&setStep(i)} className={`rounded-full px-3 py-1 ${i===step?'bg-[#E8F1FC] font-semibold text-[#1976D2]':i<step?'text-slate-700':'text-slate-400'}`}>{i<step&&<Check size={13} className='mr-1 inline'/>}{s}</button>{i<STEPS.length-1&&<span className='text-slate-300'>›</span>}</li>)}</ol>
   <Btn kind='primary' onClick={next} disabled={busy}>{step===STEPS.length-1?(busy?'Launching…':'Launch program'):'Next →'}</Btn>
   <button onClick={onClose} aria-label='Close' className='rounded-lg p-1.5 text-slate-500 hover:bg-slate-100'><X size={18}/></button></div>
  <div className='mx-auto max-w-5xl px-5 py-10'>
   {err&&<p role='alert' className='mb-4 rounded-lg bg-red-50 p-3 text-[13px] text-red-600'>{err}</p>}
   {step===0&&<><h2 className='text-[30px] font-semibold text-slate-900'>Goals</h2><p className='mt-1 text-[14px] text-slate-500'>Choose when a referral counts as successful.</p>
    <label className='mt-5 block max-w-md text-[13px] text-slate-600'>Program name<input className={`${inp} mt-1`} value={v.name} onChange={e=>set('name',e.target.value)}/></label>
    <div className='mt-6 grid gap-4 md:grid-cols-3'>{GOALS.map(([k,l,d,steps])=>{const on=v.goal===k;return <button key={k} onClick={()=>set('goal',k)} aria-pressed={on} className={`rounded-2xl border bg-white p-5 text-left transition ${on?'border-[#1976D2] ring-2 ring-[#1976D2]/20':'border-slate-200 hover:border-slate-300'}`}>
     <span className='text-[11px] font-semibold uppercase tracking-wider text-[#1976D2]'>{k==='client_created'?'Recommended':k==='first_booking'?'High intent':'Revenue'}</span>
     <h3 className='mt-2 text-[18px] font-semibold text-slate-900'>{l}</h3><p className='mt-1 text-[13px] text-slate-500'>{d}</p>
     <ul className='mt-4 space-y-2 text-[13px] text-slate-700'>{steps.map((s,i)=><li key={s} className='flex items-start gap-2'><span className={`mt-0.5 grid h-4 w-4 place-items-center rounded-full text-[10px] ${on?'bg-[#1976D2] text-white':'bg-slate-200 text-slate-500'}`}>{i+1}</span>{s}</li>)}</ul></button>;})}</div></>}
   {step===1&&<><h2 className='text-[30px] font-semibold text-slate-900'>Rewards</h2><p className='mt-1 text-[14px] text-slate-500'>What the referrer and their friend each receive.</p>
    <div className='mt-6 grid max-w-2xl gap-4 sm:grid-cols-3'><label className='text-[13px] text-slate-600'>Reward type<select data-native className={`${inp} mt-1`} value={v.rewardType} onChange={e=>set('rewardType',e.target.value)}><option value='credit'>Account credit</option><option value='discount'>Discount</option><option value='gift'>Gift</option></select></label>
     <label className='text-[13px] text-slate-600'>Referrer gets (৳)<input type='number' min={0} className={`${inp} mt-1`} value={v.referrerReward} onChange={e=>set('referrerReward',Number(e.target.value)||0)}/></label>
     <label className='text-[13px] text-slate-600'>Friend gets (৳)<input type='number' min={0} className={`${inp} mt-1`} value={v.friendReward} onChange={e=>set('friendReward',Number(e.target.value)||0)}/></label></div></>}
   {step===2&&<><h2 className='text-[30px] font-semibold text-slate-900'>Referred user</h2><p className='mt-1 text-[14px] text-slate-500'>What the friend sees after clicking the link.</p>
    <div className='mt-6 max-w-xl rounded-2xl border border-slate-200 bg-white p-6'><p className='text-[18px] font-semibold text-slate-900'>You have been invited by a friend</p><p className='mt-1 text-[14px] text-slate-600'>Join {v.name} and get ৳{v.friendReward} {v.rewardType==='discount'?'off':v.rewardType==='gift'?'in gifts':'credit'} on your {v.goal==='first_purchase'?'first purchase':'first visit'}.</p><div className='mt-4 inline-flex rounded-lg bg-[#1976D2] px-4 py-2 text-[14px] font-medium text-white'>Claim my reward</div></div></>}
   {step===3&&<><h2 className='text-[30px] font-semibold text-slate-900'>Communications</h2><p className='mt-1 text-[14px] text-slate-500'>How clients share the link, and the message that goes with it.</p>
    <div className='mt-6 grid max-w-2xl gap-4'><label className='text-[13px] text-slate-600'>Channel<select data-native className={`${inp} mt-1`} value={v.channel} onChange={e=>set('channel',e.target.value)}>{['Link','WhatsApp','Email','SMS'].map(c=><option key={c}>{c}</option>)}</select></label>
     <label className='text-[13px] text-slate-600'>Message<textarea rows={4} className={`${inp} mt-1`} value={v.message} onChange={e=>set('message',e.target.value)}/></label></div></>}
   {step===4&&<><h2 className='text-[30px] font-semibold text-slate-900'>Installation</h2><p className='mt-1 text-[14px] text-slate-500'>Review and launch. Clients can share this link straight away.</p>
    <dl className='mt-6 grid max-w-2xl gap-3 rounded-2xl border border-slate-200 bg-white p-6 text-[14px] sm:grid-cols-2'>{[['Program',v.name],['Goal',GOALS.find(g=>g[0]===v.goal)?.[1]],['Referrer reward',`৳${v.referrerReward}`],['Friend reward',`৳${v.friendReward}`],['Channel',v.channel],['Share link',link]].map(([k,x])=><div key={String(k)}><dt className='text-[12px] text-slate-400'>{k}</dt><dd className='break-all font-medium text-slate-900'>{x}</dd></div>)}</dl></>}
   <div className='mt-8 flex gap-2'>{step>0&&<Btn onClick={()=>setStep(step-1)}>Back</Btn>}</div></div></div>;
}
