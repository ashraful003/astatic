'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {Eye,EyeOff,LockKeyhole,ShieldCheck,Stethoscope,Headset,Loader2,ArrowRight} from 'lucide-react';
import {useAuth} from '@/components/AuthProvider';

type Mode='staff'|'doctor'|'cc';
const MODES:{key:Mode;label:string;hint:string;icon:any}[]=[
 {key:'staff',label:'Admin & staff',hint:'Owner, admin, reception, accounts',icon:ShieldCheck},
 {key:'doctor',label:'Doctor',hint:'Your patients and prescriptions',icon:Stethoscope},
 {key:'cc',label:'Call center',hint:'Leads, calls and follow-ups',icon:Headset}];
const COPY:Record<Mode,{title:string;text:string;ph:string}>={
 staff:{title:'Sign in to Revere',text:'Use your authorized clinic account.',ph:'name@revere.local'},
 doctor:{title:'Doctor sign in',text:'Use the email and password your clinic admin gave you. You will see your own patients.',ph:'dr.name@revere.local'},
 cc:{title:'Call center sign in',text:'Use the email and password your admin gave you.',ph:'your.name@revere.local'}};
const DEMO=['admin@revere.local','Revere@12345'];
// Demo shortcuts: click a card to sign in. Switch off for a real launch with NEXT_PUBLIC_DEMO_LOGINS=off.
const QUICK:{label:string;role:string;email:string;pw:string;mode:Mode}[]=[
 {label:'Admin',role:'Owner · full access',email:'admin@revere.local',pw:'Revere@12345',mode:'staff'},
 {label:'Nusrat Jahan',role:'Call center agent',email:'nusrat@revere.local',pw:'Nusrat@2026',mode:'cc'}];
const showQuick=process.env.NEXT_PUBLIC_DEMO_LOGINS==='on'||(process.env.NEXT_PUBLIC_DEMO_LOGINS!=='off'&&process.env.NODE_ENV!=='production');
const prefill=process.env.NODE_ENV==='production'&&process.env.NEXT_PUBLIC_DEMO_LOGINS!=='on'?['','']:DEMO;

export default function Login(){
 const {login}=useAuth();const router=useRouter();
 const [mode,setMode]=useState<Mode>('staff');
 const [email,setEmail]=useState(prefill[0]),[password,setPassword]=useState(prefill[1]),[show,setShow]=useState(false);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[code,setCode]=useState(''),[needCode,setNeedCode]=useState(false);
 const pick=(m:Mode)=>{setMode(m);setError('');
  const isDemo=email===DEMO[0]&&password===DEMO[1];
  if(m!=='staff'&&isDemo){setEmail('');setPassword('');}
  if(m==='staff'&&!email&&!password){setEmail(prefill[0]);setPassword(prefill[1]);}};
 async function quick(q:typeof QUICK[number]){setBusy(true);setError('');setMode(q.mode);setEmail(q.email);setPassword(q.pw);try{await login(q.email,q.pw,q.mode==='cc');router.replace('/dashboard')}catch(x:any){setError(x.message)}finally{setBusy(false)}}
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{await login(email,password,mode==='cc',code||undefined);router.replace('/dashboard')}catch(x:any){if(x?.data?.mfaRequired){setNeedCode(true);setError(code?x.message:'')}else setError(x.message)}finally{setBusy(false)}}
 const c=COPY[mode];
 return <main className='min-h-screen grid lg:grid-cols-2 bg-white'>
  <section className='hidden lg:block relative overflow-hidden bg-[#9c7c2e]'><img src='/brand/revere-logo.webp' alt='Revere Aesthetic & Wellness Clinic — The Art of Luxurious Aesthetics' className='absolute inset-0 w-full h-full object-cover'/><p className='absolute bottom-6 left-0 right-0 text-center text-white/80 text-xs drop-shadow'>Confidential • Revere Clinic Management</p></section>
  <section className='flex items-center justify-center p-6 bg-gradient-to-b from-white to-cream/40'>
   <div className='w-full max-w-[440px]'>
    <div className='flex items-center gap-3 mb-8'><img src='/brand/revere-mark.png' alt='' className='w-12 h-12 rounded-2xl'/><span className='text-teal text-xl tracking-[.28em] font-semibold'>REVERE</span></div>
    <form onSubmit={submit} className='bg-white rounded-3xl border border-slate-100 shadow-[0_10px_40px_-12px_rgba(23,52,59,.18)] p-7'>
     <p className='text-gold uppercase tracking-[.2em] text-[11px] font-semibold'>Welcome back</p>
     <h2 className='text-[26px] leading-tight font-semibold mt-1.5'>{c.title}</h2>
     <p className='text-muted text-sm mt-1.5'>{c.text}</p>

     <div role='radiogroup' aria-label='I am signing in as' className='grid grid-cols-3 gap-2 mt-6'>
      {MODES.map(m=>{const I=m.icon;const on=mode===m.key;return <button type='button' role='radio' aria-checked={on} key={m.key} onClick={()=>pick(m.key)} title={m.hint} className={`rounded-xl border px-2 py-3 flex flex-col items-center gap-1.5 text-center transition ${on?'border-gold bg-cream/70 ring-2 ring-gold/25 text-teal':'border-slate-200 text-slate-500 hover:border-slate-300 hover:bg-slate-50'}`}><I size={20}/><span className={`text-[12.5px] leading-tight ${on?'font-semibold':'font-medium'}`}>{m.label}</span></button>;})}
     </div>

     <label className='label mt-6' htmlFor='em'>Email address</label>
     <input id='em' className='field' type='email' autoComplete='username' placeholder={c.ph} value={email} onChange={e=>setEmail(e.target.value)} required/>
     <label className='label mt-4' htmlFor='pw'>Password</label>
     <div className='relative'><input id='pw' className='field !pr-11' type={show?'text':'password'} autoComplete='current-password' value={password} onChange={e=>setPassword(e.target.value)} required/><button type='button' onClick={()=>setShow(!show)} aria-label={show?'Hide password':'Show password'} className='absolute right-2 top-1/2 -translate-y-1/2 icon-btn'>{show?<EyeOff size={17}/>:<Eye size={17}/>}</button></div>
     {needCode&&<div className='mt-4'><label className='label' htmlFor='cd'>Authenticator code</label><input id='cd' className='field tracking-[.4em] text-center' inputMode='numeric' autoComplete='one-time-code' maxLength={7} placeholder='123456' autoFocus value={code} onChange={e=>setCode(e.target.value)} required/><p className='text-[12px] text-muted mt-1'>Open your authenticator app and type the 6-digit code.</p></div>}
     {error&&<p role='alert' className='text-red-700 text-sm bg-red-50 rounded-lg px-3 py-2 mt-4'>{error}</p>}
     <button disabled={busy} className='btn-primary w-full mt-6 !py-3'>{busy?<><Loader2 size={16} className='animate-spin'/> Signing in…</>:<>Sign in <ArrowRight size={16}/></>}</button>
     <p className='text-[12px] text-muted flex items-center justify-center gap-1.5 mt-4'><LockKeyhole size={13}/> Secure staff access · your session is protected</p>
    </form>

    {showQuick&&<div className='mt-6'><p className='text-[11px] tracking-[.14em] font-semibold text-gold mb-2 text-center'>QUICK SIGN IN (DEMO)</p>
     <div className='grid sm:grid-cols-2 gap-2'>{QUICK.map(q=><button type='button' key={q.email} disabled={busy} onClick={()=>quick(q)} className='text-left rounded-xl border border-slate-200 bg-white px-4 py-3 hover:border-gold hover:bg-cream/50 transition disabled:opacity-60'><span className='flex items-center gap-3'><span className='w-9 h-9 rounded-full bg-teal text-white grid place-items-center text-sm font-semibold'>{q.label[0]}</span><span className='min-w-0'><span className='block text-sm font-semibold truncate'>{q.label}</span><span className='block text-[12px] text-muted truncate'>{q.role}</span></span></span></button>)}</div>
     <p className='text-[11px] text-muted mt-2 text-center'>Remove these cards before going live.</p></div>}
   </div>
  </section></main>;
}
