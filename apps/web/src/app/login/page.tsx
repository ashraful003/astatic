'use client';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {Eye,EyeOff,LockKeyhole,ShieldCheck,Stethoscope,Headset,Loader2,ArrowRight} from 'lucide-react';
import {useAuth} from '@/components/AuthProvider';
import {api,ApiError} from '@/lib/api';
import {applyTheme} from '@/lib/org';
import {ConnectForm,FillProgress} from '@/components/ConnectForm';

type LoginMode={key:string;label:string;hint:string;icon:string;title:string;text:string;placeholder:string};
type Screen={org:Record<string,string>;loginModes:LoginMode[];demoLogins:Record<string,[string,string]>};
const ICONS:Record<string,any>={ShieldCheck,Stethoscope,Headset};

export default function Login(){
 const {login}=useAuth();const router=useRouter();
 const [scr,setScr]=useState<Screen|null>(null);const [mode,setMode]=useState('');
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[show,setShow]=useState(false);
 const fillFor=(m:string,s=scr):[string,string]=>s?.demoLogins?.[m]||['',''];
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[code,setCode]=useState(''),[needCode,setNeedCode]=useState(false);
 const pick=(m:string)=>{setMode(m);setError('');setNeedCode(false);setCode('');const [e,pw]=fillFor(m);setEmail(e);setPassword(pw);};
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{await login(email,password,mode==='cc',code||undefined);router.replace('/dashboard')}catch(x:any){if(x?.data?.mfaRequired){setNeedCode(true);setError(code?x.message:'')}else setError(x.message)}finally{setBusy(false)}}
 useEffect(()=>{let stop=false,t:any;const load=()=>api<Screen>('/auth/login-screen').then(s=>{if(stop)return;setError('');setScr(s);applyTheme(s.org);const first=s.loginModes[0]?.key||'';setMode(first);const [e,p]=fillFor(first,s);setEmail(e);setPassword(p);})
  .catch(x=>{if(stop)return;const down=!(x instanceof ApiError)||x.status===503;setError(down?'Cannot reach the server right now — retrying automatically…':x.message);if(down)t=setTimeout(load,4000);});
  load();return()=>{stop=true;clearTimeout(t);};},[]);
 // a computer that syncs with a host server: it may still be receiving the data, be locked, or not be connected yet
 const [sync,setSync]=useState<any>(null),[connect,setConnect]=useState(false);
 useEffect(()=>{let stop=false,t:any;const look=()=>api<any>('/sync/public').then(s=>{if(stop)return;setSync((was:any)=>{if(was?.phase==='fill'&&s.phase!=='fill')window.location.reload();return s;});t=setTimeout(look,s.phase==='fill'?1500:s.refused?5000:20000);}).catch(()=>{if(!stop)t=setTimeout(look,5000);});look();return()=>{stop=true;clearTimeout(t);};},[]);
 const special=sync?.phase==='fill'||sync?.refused||connect;
 const c=scr?.loginModes.find(x=>x.key===mode);const org=scr?.org||{};const brandWord=String(org.org_name||'').trim().split(/\s+/)[0]||'';
 return <main className='min-h-screen grid lg:grid-cols-2 bg-white'>
  <section className='hidden lg:block relative overflow-hidden bg-[#9c7c2e]'>{org.org_login_image&&<img src={org.org_login_image} alt={[org.org_name,org.org_tagline].filter(Boolean).join(' — ')} className='absolute inset-0 w-full h-full object-cover'/>}{org.org_name&&<p className='absolute bottom-6 left-0 right-0 text-center text-white/80 text-xs drop-shadow'>Confidential • {org.org_name}</p>}</section>
  <section className='flex items-center justify-center p-6 bg-gradient-to-b from-white to-cream/40'>
   <div className='w-full max-w-[440px]'>
    <div className='flex items-center gap-3 mb-8'>{org.org_logo?<img src={org.org_logo} alt='' className='w-12 h-12 rounded-2xl'/>:<div className='w-12 h-12 rounded-2xl bg-slate-100 animate-pulse'/>}<span className='text-teal text-xl tracking-[.28em] font-semibold uppercase'>{brandWord}</span></div>
    {special&&<div className='bg-white rounded-3xl border border-slate-100 shadow-[0_10px_40px_-12px_rgba(23,52,59,.18)] p-7'>
     {sync?.phase==='fill'?<><h2 className='text-[22px] font-semibold mb-4'>This computer is being set up</h2><FillProgress percent={sync.progress?.percent||0} text={sync.progress?.text||'Receiving the clinic’s data'} detail={sync.online?'':sync.detail}/></>
     :sync?.refused?<><h2 className='text-[22px] font-semibold'>This computer is locked</h2><p className='text-muted text-sm mt-2 leading-relaxed'>{sync.refused}</p></>
     :<><h2 className='text-[22px] font-semibold'>Connect this computer</h2><p className='text-muted text-sm mt-1 mb-5'>It receives the clinic’s data from the host server, and then also works without internet.</p><ConnectForm onDone={()=>{setConnect(false);setSync({...sync,phase:'fill'});}}/><button type='button' className='mt-4 w-full text-center text-[13px] font-semibold text-slate-500 hover:text-slate-800' onClick={()=>setConnect(false)}>Back to sign in</button></>}</div>}
    {!special&&<form onSubmit={submit} className='bg-white rounded-3xl border border-slate-100 shadow-[0_10px_40px_-12px_rgba(23,52,59,.18)] p-7'>
     <p className='text-gold uppercase tracking-[.2em] text-[11px] font-semibold'>Welcome back</p>
     <h2 className='text-[26px] leading-tight font-semibold mt-1.5'>{c?.title}</h2>
     <p className='text-muted text-sm mt-1.5'>{c?.text}</p>

     <div role='radiogroup' aria-label='I am signing in as' className='grid grid-cols-3 gap-2 mt-6'>
      {(scr?.loginModes||[]).map(m=>{const I=ICONS[m.icon]||ShieldCheck;const on=mode===m.key;return <button type='button' role='radio' aria-checked={on} key={m.key} onClick={()=>pick(m.key)} title={m.hint} className={`rounded-xl border px-2 py-3 flex flex-col items-center gap-1.5 text-center transition ${on?'border-gold bg-cream/70 ring-2 ring-gold/25 text-teal':'border-slate-200 text-slate-500 hover:border-slate-300 hover:bg-slate-50'}`}><I size={20}/><span className={`text-[12.5px] leading-tight ${on?'font-semibold':'font-medium'}`}>{m.label}</span></button>;})}
     </div>

     <label className='label mt-6' htmlFor='em'>Email address</label>
     <input id='em' className='field' type='email' autoComplete='username' placeholder={c?.placeholder} value={email} onChange={e=>setEmail(e.target.value)} required/>
     <label className='label mt-4' htmlFor='pw'>Password</label>
     <div className='relative'><input id='pw' className='field !pr-11' type={show?'text':'password'} autoComplete='current-password' value={password} onChange={e=>setPassword(e.target.value)} required/><button type='button' onClick={()=>setShow(!show)} aria-label={show?'Hide password':'Show password'} className='absolute right-2 top-1/2 -translate-y-1/2 icon-btn'>{show?<EyeOff size={17}/>:<Eye size={17}/>}</button></div>
     {needCode&&<div className='mt-4'><label className='label' htmlFor='cd'>Authenticator code</label><input id='cd' className='field tracking-[.4em] text-center' inputMode='numeric' autoComplete='one-time-code' maxLength={7} placeholder='123456' autoFocus value={code} onChange={e=>setCode(e.target.value)} required/><p className='text-[12px] text-muted mt-1'>Open your authenticator app and type the 6-digit code.</p></div>}
     {error&&<p role='alert' className='text-red-700 text-sm bg-red-50 rounded-lg px-3 py-2 mt-4'>{error}</p>}
     <button disabled={busy} className='btn-primary w-full mt-6 !py-3'>{busy?<><Loader2 size={16} className='animate-spin'/> Signing in…</>:<>Sign in <ArrowRight size={16}/></>}</button>
     <p className='text-[12px] text-muted flex items-center justify-center gap-1.5 mt-4'><LockKeyhole size={13}/> Secure staff access · your session is protected</p>
     {sync?.role==='device'&&!sync.online&&<p className='text-[12px] text-center text-amber-800 bg-amber-50 rounded-lg px-3 py-2 mt-3'>Working offline. You can sign in and work as usual.</p>}
     {sync?.fresh&&<button type='button' onClick={()=>setConnect(true)} className='mt-3 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-[13px] font-semibold text-slate-700 hover:bg-slate-50'>New computer? Connect it to the host server</button>}
    </form>}

   </div>
  </section></main>;
}
