'use client';
import {useEffect,useState} from 'react';
import {Mail,Phone,Building2,ShieldCheck,KeyRound,Clock,BadgeCheck,Stethoscope,LogOut} from 'lucide-react';
import Shell,{ChangePassword,TwoStep} from '@/components/Shell';
import {useAuth} from '@/components/AuthProvider';
import {api} from '@/lib/api';
import {money,pretty} from '@/lib/format';

// "My profile": the signed-in person's own account and staff record, read from MySQL (GET /api/auth/profile).
type Profile={account:{id:string;name:string;email:string;role:string;status:string;branch:string|null;lastLogin:string|null;createdAt:string|null;mfaEnabled:boolean};
 staff:null|Record<string,any>};
const when=(iso?:string|null)=>iso?new Date(iso).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'—';
const LABELS:[string,string,(v:any)=>string][]=[
 ['designation','Designation',String],['specialty','Specialty',String],['qualifications','Qualifications',String],['licenseNo','License no.',String],
 ['experienceYears','Experience',v=>`${v} years`],['consultationFee','Consultation fee',v=>money(Number(v))],['consultationMinutes','Visit length',v=>`${v} min`],
 ['languages','Languages',String],['gender','Gender',String]];

function Row({icon:I,label,value}:{icon:any;label:string;value:React.ReactNode}){
 return <div className='flex items-start gap-3 py-3 border-b border-slate-100 last:border-0'><span className='w-9 h-9 rounded-xl bg-cream/70 text-teal grid place-items-center shrink-0'><I size={16}/></span>
  <div className='min-w-0'><p className='text-[12px] text-muted'>{label}</p><p className='text-sm font-medium break-words'>{value}</p></div></div>;
}

function ProfileView(){
 const {logout}=useAuth();const [d,setD]=useState<Profile|null>(null);const [err,setErr]=useState('');const [pw,setPw]=useState(false);const [tfa,setTfa]=useState(false);
 const load=()=>{setErr('');api<Profile>('/auth/profile').then(setD).catch(e=>setErr(e.message));};
 useEffect(load,[]);
 if(err)return <div className='panel text-red-600 text-sm'>{err}</div>;
 if(!d)return <div className='grid lg:grid-cols-[360px_1fr] gap-5'>{[0,1].map(i=><div key={i} className='h-72 rounded-3xl bg-white border border-slate-100 animate-pulse'/>)}</div>;
 const a=d.account,s=d.staff;const details=s?LABELS.filter(([k])=>s[k]!==undefined&&s[k]!==null&&s[k]!==''):[];
 return <div className='grid lg:grid-cols-[360px_1fr] gap-5 items-start'>
  <section className='bg-white rounded-3xl border border-slate-100 p-6'>
   <div className='flex flex-col items-center text-center'>
    <div className='w-20 h-20 rounded-full bg-teal text-white grid place-items-center text-3xl font-semibold'>{a.name.charAt(0)}</div>
    <h2 className='text-lg font-semibold mt-3'>{a.name}</h2>
    <p className='text-sm text-muted capitalize'>{pretty(a.role)}</p>
    <span className={`mt-2 text-[12px] rounded-full px-2.5 py-0.5 ${a.status==='active'?'bg-green-50 text-green-700':'bg-slate-100 text-slate-600'}`}>{pretty(a.status)}</span>
   </div>
   <div className='mt-5'>
    <Row icon={Mail} label='Email' value={a.email}/>
    {s?.phone&&<Row icon={Phone} label='Phone' value={s.phone}/>}
    <Row icon={Building2} label='Branch' value={a.branch||s?.branch||'All branches'}/>
    <Row icon={Clock} label='Last sign-in' value={when(a.lastLogin)}/>
   </div>
   <button className='btn-outline w-full mt-4 !text-red-600' onClick={logout}><LogOut size={15}/> Logout</button>
  </section>

  <div className='space-y-5'>
   {s&&<section className='bg-white rounded-3xl border border-slate-100 p-6'>
    <h3 className='font-semibold flex items-center gap-2'><Stethoscope size={17} className='text-gold'/> Work details</h3>
    {details.length?<div className='grid sm:grid-cols-2 gap-x-6 mt-2'>{details.map(([k,l,f])=><Row key={k} icon={BadgeCheck} label={l} value={f(s[k])}/>)}</div>:<p className='text-sm text-muted mt-3'>No work details on your staff record yet.</p>}
    {Array.isArray(s.services)&&s.services.length>0&&<div className='mt-4'><p className='text-[12px] text-muted mb-2'>Services</p><div className='flex flex-wrap gap-2'>{s.services.map((x:string)=><span key={x} className='text-[13px] rounded-full bg-cream/70 px-3 py-1'>{x}</span>)}</div></div>}
    {s.bio&&<div className='mt-4'><p className='text-[12px] text-muted mb-1'>About</p><p className='text-sm'>{s.bio}</p></div>}
    <p className='text-[12px] text-muted mt-4'>To change these details, ask your clinic admin to edit your staff record.</p>
   </section>}

   <section className='bg-white rounded-3xl border border-slate-100 p-6'>
    <h3 className='font-semibold flex items-center gap-2'><ShieldCheck size={17} className='text-gold'/> Sign-in and security</h3>
    <div className='grid sm:grid-cols-2 gap-3 mt-4'>
     <button className='text-left rounded-2xl border border-slate-200 p-4 hover:border-gold transition' onClick={()=>setPw(true)}><KeyRound size={18} className='text-teal'/><p className='font-medium text-sm mt-2'>Change password</p><p className='text-[12px] text-muted'>Signs you out on your other devices.</p></button>
     <button className='text-left rounded-2xl border border-slate-200 p-4 hover:border-gold transition' onClick={()=>setTfa(true)}><ShieldCheck size={18} className='text-teal'/><p className='font-medium text-sm mt-2'>Two-step sign-in</p><p className={`text-[12px] ${a.mfaEnabled?'text-green-700':'text-muted'}`}>{a.mfaEnabled?'On':'Off'} · code from an authenticator app</p></button>
    </div>
    <p className='text-[12px] text-muted mt-4'>Account created {when(a.createdAt)}</p>
   </section>
  </div>
  {pw&&<ChangePassword onClose={()=>setPw(false)}/>}
  {tfa&&<TwoStep onClose={()=>{setTfa(false);load();}}/>}
 </div>;
}

export default function Page(){return <Shell title='My Profile'><ProfileView/></Shell>;}
