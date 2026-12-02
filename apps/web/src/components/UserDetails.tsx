'use client';
// One user (login) on a single page: who they are, how they sign in, what they can reach, the work
// tied to them and what changed. Actions are the same server actions the user list offers.
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import {Activity,BadgeCheck,Building2,CalendarCheck,ChevronLeft,Clock,KeyRound,Lock,Mail,Phone,Power,ShieldCheck,ShieldOff,Target,UserCog,X} from 'lucide-react';
import {api} from '@/lib/api';
import {fmtDate} from '@/lib/format';
import {useMeta2,Row} from '@/lib/meta';
import {useToast} from './ui';

const ROLE:Record<string,[string,string]>={super_admin:['Owner','#7B341E'],clinic_admin:['Admin','#17343B'],branch_manager:['Manager','#1F6F8B'],receptionist:['Reception','#B7791F'],call_center_agent:['Call center','#6B46C1'],doctor:['Doctor','#2F855A'],nurse:['Nurse','#2C7A7B'],therapist:['Therapist','#2C7A7B'],accountant:['Accounts','#975A16'],inventory_manager:['Stock','#744210'],marketing_manager:['Marketing lead','#B83280'],marketing_executive:['Marketing exec','#B83280'],management_viewer:['Viewer','#4A5568']};
const roleName=(k:string)=>ROLE[k]?.[0]||String(k||'').replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const STATUS:Record<string,[string,string,string]>={active:['Active','bg-green-50 text-green-700','Can sign in'],invited:['Invited','bg-amber-50 text-amber-800','Has not signed in yet'],disabled:['Disabled','bg-red-50 text-red-700','Access switched off']};
const ACT_LABEL:Record<string,string>={view:'View',create:'Create',edit:'Edit',archive:'Remove',approve:'Approve',export:'Export',print:'Print',manage:'Manage'};
const APPT:Record<string,string>={completed:'bg-green-50 text-green-700',cancelled:'bg-red-50 text-red-700',no_show:'bg-red-50 text-red-700',confirmed:'bg-blue-50 text-blue-700',pending:'bg-slate-100 text-slate-700',checked_in:'bg-indigo-50 text-indigo-700',in_progress:'bg-indigo-50 text-indigo-700'};
const ini=(s:string)=>s.replace(/^(dr|mr|mrs|ms)\.?\s+/i,'').trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase()||'?';
const ago=(v:any)=>{if(!v)return 'Never';const m=Math.floor((Date.now()-new Date(v).getTime())/6e4);if(m<1)return 'Just now';if(m<60)return `${m} min ago`;const h=Math.floor(m/60);if(h<24)return `${h} h ago`;const d=Math.floor(h/24);return d===1?'Yesterday':d<30?`${d} days ago`:fmtDate(v);};
const pretty=(s:string)=>String(s||'').replace(/_/g,' ').replace(/^\w/,c=>c.toUpperCase());

type Team={users:{id:string;email:string;status:string;lastLogin:string}[];matrix:Record<string,Record<string,string[]>>;overrides:Record<string,Record<string,string[]>>;areas:{key:string;label:string}[];canManage:boolean};
type Dlg={kind:'role'}|{kind:'confirm';key:string;title:string;body:string;tone?:'danger'}|{kind:'result';title:string;rows:[string,string][];message:string};

export default function UserDetails(){
 const router=useRouter();const sp=useSearchParams();const id=sp.get('id')||'';const meta=useMeta2();const toast=useToast();
 const [u,setU]=useState<Row|null>(null);const [err,setErr]=useState('');const [team,setTeam]=useState<Team|null>(null);const [appts,setAppts]=useState<Row[]>([]);const [leads,setLeads]=useState<Row[]>([]);
 const [dlg,setDlg]=useState<Dlg|null>(null);const [busy,setBusy]=useState(false);const [newRole,setNewRole]=useState('');
 const load=useCallback(async()=>{if(!id){setErr('No user chosen.');return;}try{
  const r:any=await api(`/modules/users/${id}`);const row:Row=r.data||r;setU(row);setErr('');const name=String(row.payload.name||'');
  api<Team>('/modules/team').then(setTeam).catch(()=>setTeam(null));
  const w=(o:any)=>encodeURIComponent(JSON.stringify(o));
  if(row.payload.role==='doctor'&&meta.can('appointments','view'))api<any>(`/modules/appointments?limit=1000&where=${w({doctor:name})}`).then(x=>setAppts(x.data||[])).catch(()=>setAppts([]));else setAppts([]);
  if(['call_center_agent','receptionist','marketing_executive','marketing_manager'].includes(row.payload.role)&&meta.can('leads','view'))api<any>(`/modules/leads?limit=1000&q=${encodeURIComponent(name)}`).then(x=>setLeads((x.data||[]).filter((l:Row)=>[l.payload.assignedTo,l.payload.owner,l.payload.agent].some(v=>String(v||'').toLowerCase()===name.toLowerCase())))).catch(()=>setLeads([]));else setLeads([]);
 }catch(e:any){setErr(e.message);}},[id,meta]);
 useEffect(()=>{if(meta.loaded)load();},[load,meta.loaded]);

 const p=u?.payload||{};const name=String(p.name||p.email||'');const role=String(p.role||'');const rc=ROLE[role]?.[1]||'#17343B';
 const login=team?.users.find(x=>String(x.email).toLowerCase()===String(p.email||'').toLowerCase());
 const custom=!!(login&&team?.overrides[login.id]);const perms:Record<string,string[]>=(login&&team?.overrides[login.id])||team?.matrix[role]||{};
 const areas=(team?.areas||[]).map(a=>({...a,acts:(perms[a.key]||[]) as string[]}));const reach=areas.filter(a=>a.acts.length);
 const totalActs=areas.reduce((s,a)=>s+a.acts.length,0),maxActs=areas.length*8;
 const lastLogin=login?.lastLogin||p.lastLogin||'';
 const today=new Date().toISOString().slice(0,10);
 const work=useMemo(()=>{if(role==='doctor'){const up=appts.filter(a=>String(a.payload.dateTime||'')>=today&&!['cancelled','no_show','completed'].includes(a.status)).sort((a,b)=>String(a.payload.dateTime).localeCompare(String(b.payload.dateTime)));
   const m30=new Date(Date.now()-30*864e5).toISOString().slice(0,10);const last=appts.filter(a=>{const d=String(a.payload.dateTime||'').slice(0,10);return d>=m30&&d<=today;});
   return {kind:'doctor' as const,up,stat:[[String(up.length),'Upcoming'],[String(last.filter(a=>a.status==='completed').length),'Completed · 30 days'],[String(last.filter(a=>['cancelled','no_show'].includes(a.status)).length),'Cancelled / no-show · 30 days']] as [string,string][]};}
  if(leads.length||['call_center_agent'].includes(role)){const open=leads.filter(l=>!['won','lost','converted','closed'].includes(l.status));return {kind:'leads' as const,up:open.slice(0,6),stat:[[String(leads.length),'Leads assigned'],[String(open.length),'Still open'],[String(leads.filter(l=>['won','converted'].includes(l.status)).length),'Won']] as [string,string][]};}
  return null;},[role,appts,leads,today]);
 const activity=Array.isArray(p.activity)?p.activity.slice(0,10):[];

 const isOwner=role==='super_admin';
 const can=(k:string)=>!!u&&!!meta.resources.users?.actions.find((a:any)=>a.key===k)&&meta.allowed('users',meta.resources.users.actions.find((a:any)=>a.key===k)!)&&(()=>{const a:any=meta.resources.users.actions.find((x:any)=>x.key===k);return !a.from||a.from.includes(u.status);})();
 const run=async(key:string,input:any={})=>{if(!u)return;setBusy(true);try{const r:any=await api(`/modules/users/${u.id}/actions/${key}`,{method:'POST',body:JSON.stringify(input)});
   if(r?.data?.rows?.length)setDlg({kind:'result',title:r.data.title||'Done',rows:r.data.rows,message:r.message||''});else{setDlg(null);toast.push('ok',r?.message||'Done');}await load();}
  catch(e:any){toast.push('err',e.message);}finally{setBusy(false);}};

 const card='rounded-2xl border border-slate-200 bg-white p-6';
 const H=({icon,title,action}:{icon:React.ReactNode;title:string;action?:React.ReactNode})=><div className='mb-4 flex items-center gap-2.5'><span className='grid h-8 w-8 place-items-center rounded-lg bg-[#EEF3F8] text-[#3D5A80]'>{icon}</span><h2 className='text-[16.5px] font-semibold text-slate-900'>{title}</h2>{action&&<span className='ml-auto'>{action}</span>}</div>;
 const KV=({icon,k,v}:{icon:React.ReactNode;k:string;v:React.ReactNode})=><div className='flex items-start gap-3 py-3'><span className='mt-0.5 text-slate-400'>{icon}</span><div className='min-w-0 flex-1'><dt className='text-[12.5px] text-slate-500'>{k}</dt><dd className='mt-0.5 break-words text-[14.5px] text-slate-800'>{v}</dd></div></div>;

 if(err)return <div className='rounded-2xl border border-red-100 bg-red-50 px-5 py-4 text-[14.5px] text-red-700'>{err} <Link href='/module/users/user-list' className='ml-2 font-medium underline'>Back to users</Link></div>;
 if(!u)return <div className='space-y-4'><div className='h-44 animate-pulse rounded-2xl bg-white'/><div className='grid gap-4 lg:grid-cols-3'>{[0,1,2].map(i=><div key={i} className='h-64 animate-pulse rounded-2xl bg-white'/>)}</div></div>;
 const st=STATUS[u.status]||[pretty(u.status),'bg-slate-100 text-slate-700',''];

 return <div className='space-y-5'>
  <Link href='/module/users/user-list' className='inline-flex items-center gap-1 text-[14px] font-medium text-slate-600 hover:text-slate-900'><ChevronLeft size={16}/> Users</Link>
  <section className='overflow-hidden rounded-2xl border border-slate-200 bg-white'>
   <div className='h-24' style={{background:`linear-gradient(120deg, ${rc}, ${rc}aa 60%, #1976D2)`}}/>
   <div className='flex flex-wrap items-end gap-5 px-6 pb-6'>
    <span className='-mt-12 grid h-24 w-24 shrink-0 place-items-center rounded-2xl border-4 border-white text-[30px] font-semibold text-white shadow-md' style={{background:rc}}>{ini(name)}</span>
    <div className='min-w-0 flex-1 pt-3'>
     <h1 className='truncate text-[26px] font-semibold leading-tight text-slate-900'>{name}</h1>
     <div className='mt-2 flex flex-wrap items-center gap-2'><span className='rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold' style={{background:`${rc}14`,color:rc}}>{roleName(role)}</span>
      <span className={`rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold ${st[1]}`}>{st[0]}</span>
      {custom&&<span className='rounded-full bg-[#FFF6D6] px-2.5 py-0.5 text-[12.5px] font-medium text-[#8A6A00]'>Custom permissions</span>}
      {p.mfaEnabled&&<span className='inline-flex items-center gap-1 rounded-full bg-[#E3EEF9] px-2.5 py-0.5 text-[12.5px] font-medium text-[#1565C0]'><BadgeCheck size={13}/> Two-step on</span>}</div>
     <p className='mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-slate-600'><span className='inline-flex items-center gap-1.5'><Mail size={14}/>{p.email}</span>{p.phone&&<span className='inline-flex items-center gap-1.5'><Phone size={14}/>{p.phone}</span>}<span className='inline-flex items-center gap-1.5'><Building2 size={14}/>{p.branch||'All branches'}</span></p></div>
    <div className='flex flex-wrap gap-2'>
     {can('assign_role')&&<button type='button' onClick={()=>{setNewRole(role);setDlg({kind:'role'});}} className='inline-flex h-10 items-center gap-2 rounded-xl bg-[#1976D2] px-4 text-[14px] font-semibold text-white hover:brightness-110'><UserCog size={16}/> Change role</button>}
     {login&&team?.canManage&&<Link href={`/team?user=${login.id}`} className='inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[14px] font-semibold text-slate-800 hover:bg-slate-50'><ShieldCheck size={16}/> Permissions</Link>}
     {can('disable')&&<button type='button' onClick={()=>setDlg({kind:'confirm',key:'disable',title:`Disable ${name}?`,body:'They are signed out everywhere and cannot sign in until reactivated. Their history stays.',tone:'danger'})} className='inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[14px] font-medium text-slate-700 hover:border-red-200 hover:text-red-600'><Power size={15}/> Disable</button>}
     {can('enable')&&<button type='button' onClick={()=>setDlg({kind:'confirm',key:'enable',title:`Reactivate ${name}?`,body:'They can sign in again with their existing password.'})} className='inline-flex h-10 items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 text-[14px] font-semibold text-green-700'><Power size={15}/> Reactivate</button>}</div></div></section>

  <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>{([[<Clock key='a' size={18}/>,ago(lastLogin),'Last sign-in',lastLogin?fmtDate(lastLogin):'Has never signed in'],[<CalendarCheck key='b' size={18}/>,fmtDate(String(u.created_at).slice(0,10)),'Added',`${Math.max(0,Math.floor((Date.now()-new Date(u.created_at).getTime())/864e5))} days ago`],
   [<Lock key='c' size={18}/>,p.mfaEnabled?'On':'Off','Two-step sign-in',p.mfaEnabled?'Code needed at sign-in':'Password only'],[<ShieldCheck key='d' size={18}/>,team?`${reach.length}/${areas.length}`:'—','Areas they can open',custom?'Own permissions':`Follows the ${roleName(role)} role`]] as [React.ReactNode,string,string,string][]).map(([ic,v,l,s])=>
   <div key={l} className='rounded-2xl border border-slate-200 bg-white px-5 py-4'><div className='flex items-center gap-3'><span className='grid h-10 w-10 place-items-center rounded-full bg-[#EEF3F8] text-[#3D5A80]'>{ic}</span><p className='truncate text-[20px] font-semibold'>{v}</p></div><p className='mt-2 text-[14px] font-medium text-slate-700'>{l}</p><p className='text-[13px] text-slate-500'>{s}</p></div>)}</div>

  <div className='grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]'>
   <div className='space-y-5'>
    <section className={card}><H icon={<ShieldCheck size={16}/>} title='What they can do' action={login&&team?.canManage?<Link href={`/team?user=${login.id}`} className='text-[13.5px] font-medium text-[#1976D2] hover:underline'>Manage permissions</Link>:undefined}/>
     {!team?<p className='text-[14px] text-slate-500'>Your role cannot see permissions.</p>:<>
      <div className='mb-4 flex items-center gap-3'><span className='h-2 flex-1 overflow-hidden rounded-full bg-[#E3ECF5]'><span className='block h-full rounded-full bg-[#1976D2]' style={{width:`${maxActs?totalActs/maxActs*100:0}%`}}/></span><span className='text-[13.5px] tabular-nums text-slate-600'>{totalActs} of {maxActs} permissions</span></div>
      <ul className='divide-y divide-slate-100'>{areas.map(a=><li key={a.key} className='flex flex-wrap items-center gap-3 py-3'><span className={`h-2 w-2 shrink-0 rounded-full ${a.acts.length?'bg-[#1976D2]':'bg-slate-300'}`}/><span className={`w-56 min-w-[160px] text-[14.5px] ${a.acts.length?'font-medium text-slate-800':'text-slate-400'}`}>{a.label}</span>
       <span className='flex flex-1 flex-wrap gap-1.5'>{a.acts.length?a.acts.map(x=><span key={x} className='rounded-md bg-[#F3F8FE] px-2 py-0.5 text-[12px] font-medium text-[#1E6FB8]'>{ACT_LABEL[x]||x}</span>):<span className='text-[13px] text-slate-400'>No access</span>}</span></li>)}</ul></>}</section>

    {work&&<section className={card}><H icon={work.kind==='doctor'?<CalendarCheck size={16}/>:<Target size={16}/>} title={work.kind==='doctor'?'Their appointments':'Their leads'}/>
     <div className='grid grid-cols-3 gap-3'>{work.stat.map(([v,l])=><div key={l} className='rounded-xl bg-[#F8FAFC] px-4 py-3'><p className='text-[20px] font-semibold tabular-nums'>{v}</p><p className='text-[13px] text-slate-600'>{l}</p></div>)}</div>
     {work.up.length?<ul className='mt-4 divide-y divide-slate-100'>{work.up.slice(0,6).map(r=>{const x=r.payload;const dt=String(x.dateTime||x.nextFollowUp||x.created_at||'');return <li key={r.id} className='flex items-center gap-3 py-3'>
      <div className='min-w-0 flex-1'><p className='truncate text-[14.5px] font-semibold'>{x.customer||x.name||x.fullName||'—'}</p><p className='truncate text-[13px] text-slate-500'>{work.kind==='doctor'?`${dt?new Date(dt).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):''} · ${x.service||''}`:`${x.phone||''}${x.source?` · ${x.source}`:''}`}</p></div>
      <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${APPT[r.status]||'bg-slate-100 text-slate-700'}`}>{pretty(r.status)}</span></li>;})}</ul>:<p className='mt-4 text-[14px] text-slate-500'>{work.kind==='doctor'?'No upcoming appointments.':'No open leads.'}</p>}
     <Link href={work.kind==='doctor'?`/module/appointments/appointment-list?q=${encodeURIComponent(name)}`:'/leads'} className='mt-3 inline-block text-[13.5px] font-medium text-[#1976D2] hover:underline'>{work.kind==='doctor'?'Open appointments':'Open leads'}</Link></section>}

    <section className={card}><H icon={<Activity size={16}/>} title='Account activity'/>
     {!activity.length?<p className='text-[14px] text-slate-500'>No changes recorded yet.</p>:<ol className='relative space-y-4 border-l border-slate-200 pl-5'>{activity.map((a:any,i:number)=><li key={i} className='relative'><span className={`absolute -left-[26px] top-1 h-3 w-3 rounded-full border-2 border-white ${i?'bg-slate-300':'bg-[#1976D2]'}`}/>
      <p className='text-[14.5px] font-medium'>{a.action}{a.note?<span className='font-normal text-slate-600'> — {pretty(a.note)}</span>:''}</p><p className='text-[13px] text-slate-500'>{fmtDate(a.at)}{a.by?` · ${String(a.by).replace(/@.*/,'')}`:''}</p></li>)}</ol>}</section>
   </div>

   <aside className='space-y-5'>
    <section className={card}><H icon={<UserCog size={16}/>} title='Account'/>
     <dl className='divide-y divide-slate-100'><KV icon={<Mail size={15}/>} k='Email (sign-in)' v={p.email}/><KV icon={<Phone size={15}/>} k='Mobile' v={p.phone||'Not set'}/><KV icon={<UserCog size={15}/>} k='Role' v={roleName(role)}/><KV icon={<Building2 size={15}/>} k='Branch' v={p.branch||'All branches'}/><KV icon={<BadgeCheck size={15}/>} k='Status' v={<span>{st[0]} <span className='text-slate-500'>· {st[2]}</span></span>}/></dl></section>
    <section className={card}><H icon={<KeyRound size={16}/>} title='Sign-in & security'/>
     <dl className='divide-y divide-slate-100'><KV icon={<Clock size={15}/>} k='Last sign-in' v={lastLogin?`${fmtDate(lastLogin)} (${ago(lastLogin)})`:'Never'}/><KV icon={<Lock size={15}/>} k='Two-step sign-in' v={p.mfaEnabled?'On':'Off'}/></dl>
     <div className='mt-3 grid gap-2'>
      {can('reset_access')&&<button type='button' onClick={()=>setDlg({kind:'confirm',key:'reset_access',title:'Reset password?',body:`A new temporary password is made for ${name}. Their current password stops working. You will see the new one once.`})} className='flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-left hover:bg-slate-50'><KeyRound size={17} className='text-slate-500'/><span><span className='block text-[14.5px] font-medium'>Reset password</span><span className='block text-[12.5px] text-slate-500'>Make a new temporary password</span></span></button>}
      {can('reset_mfa')&&<button type='button' onClick={()=>setDlg({kind:'confirm',key:'reset_mfa',title:'Reset two-step sign-in?',body:`${name} will set up two-step sign-in again the next time they sign in.`})} className='flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-left hover:bg-slate-50'><ShieldOff size={17} className='text-slate-500'/><span><span className='block text-[14.5px] font-medium'>Reset two-step</span><span className='block text-[12.5px] text-slate-500'>Clear their authenticator</span></span></button>}
      {!can('reset_access')&&!can('reset_mfa')&&<p className='text-[13.5px] text-slate-500'>Only an admin can reset sign-in details.</p>}</div>
     {isOwner&&<p className='mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800'>This is the clinic owner. Only another owner can change this account.</p>}</section>
   </aside>
  </div>

  {dlg&&<div className='fixed inset-0 z-[60] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget&&!busy&&dlg.kind!=='result')setDlg(null);}}>
   <div role={dlg.kind==='confirm'?'alertdialog':'dialog'} aria-modal='true' aria-labelledby='ud-t' className='w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl'>
    <div className='flex items-start justify-between gap-3'><h3 id='ud-t' className='text-[18px] font-semibold'>{dlg.kind==='role'?`Change role for ${name}`:dlg.title}</h3>{dlg.kind!=='confirm'&&<button type='button' aria-label='Close' onClick={()=>setDlg(null)} className='grid h-8 w-8 place-items-center rounded-full hover:bg-slate-100'><X size={16}/></button>}</div>
    {dlg.kind==='role'&&<><p className='mt-1 text-[13.5px] text-slate-500'>Their permissions change to the new role’s straight away.</p>
     <ul className='mt-4 max-h-[360px] space-y-1.5 overflow-y-auto'>{(meta.resources.users?.fields.find((f:any)=>f.key==='role')?.options||Object.keys(ROLE)).map((k:string)=><li key={k}><label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-2.5 ${newRole===k?'border-[#1976D2] bg-[#F3F8FD]':'border-slate-200'}`}><input type='radio' name='role' className='accent-[#1976D2]' checked={newRole===k} onChange={()=>setNewRole(k)}/><span className='h-2.5 w-2.5 rounded-full' style={{background:ROLE[k]?.[1]||'#17343B'}}/><span className='text-[14.5px]'>{roleName(k)}</span>{k===role&&<span className='ml-auto text-[12px] text-slate-500'>Current</span>}</label></li>)}</ul>
     <div className='mt-5 flex justify-end gap-2'><button type='button' onClick={()=>setDlg(null)} className='btn-outline'>Cancel</button><button type='button' disabled={busy||newRole===role} onClick={()=>run('assign_role',{role:newRole})} className='rounded-xl bg-[#1976D2] px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-50'>{busy?'Saving…':'Change role'}</button></div></>}
    {dlg.kind==='confirm'&&<><p className='mt-2 text-[14px] text-slate-600'>{dlg.body}</p><div className='mt-5 flex justify-end gap-2'><button type='button' autoFocus onClick={()=>setDlg(null)} className='btn-outline'>No</button><button type='button' disabled={busy} onClick={()=>run(dlg.key)} className={`rounded-xl px-4 py-2 text-[14px] font-semibold text-white disabled:opacity-50 ${dlg.tone==='danger'?'bg-red-600':'bg-[#1976D2]'}`}>{busy?'Working…':'Yes, continue'}</button></div></>}
    {dlg.kind==='result'&&<>{dlg.message&&<p className='mt-2 text-[14px] text-slate-600'>{dlg.message}</p>}<dl className='mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200'>{dlg.rows.map(([k,v])=><div key={k} className='flex justify-between gap-4 px-4 py-2.5 text-[14px]'><dt className='text-slate-500'>{k}</dt><dd className='select-all break-all text-right font-medium'>{String(v)}</dd></div>)}</dl>
     <div className='mt-5 flex justify-end'><button type='button' onClick={()=>setDlg(null)} className='rounded-xl bg-[#1976D2] px-4 py-2 text-[14px] font-semibold text-white'>Done</button></div></>}
   </div></div>}
 </div>;
}
