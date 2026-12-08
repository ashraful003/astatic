'use client';
// Users & Roles → Users, laid out like Pabau's client list: a header with count, role filter, search,
// more-menu and the create button; status tabs; sort and column choices; a selectable table.
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ArrowDownUp,Calendar,CheckSquare,ChevronDown,ChevronLeft,ChevronRight,ChevronsUpDown,Download,Mail,MapPin,MoreHorizontal,Search,ShieldCheck,Smartphone,User,X} from 'lucide-react';
import {useAuth} from '../AuthProvider';
import {fmtDate} from '@/lib/format';
import {Row} from '@/lib/meta';
import {useToast} from '../ui';

type Act={key:string;label:string};
const ROLE:Record<string,[string,string]>={super_admin:['Owner','#7B341E'],clinic_admin:['Admin','#17343B'],branch_manager:['Manager','#1F6F8B'],receptionist:['Reception','#B7791F'],call_center_agent:['Call center','#6B46C1'],doctor:['Doctor','#2F855A'],nurse:['Nurse','#2C7A7B'],therapist:['Therapist','#2C7A7B'],accountant:['Accounts','#975A16'],inventory_manager:['Stock','#744210'],marketing_manager:['Marketing lead','#B83280'],marketing_executive:['Marketing exec','#B83280'],management_viewer:['Viewer','#4A5568']};
const roleName=(k:string)=>ROLE[k]?.[0]||String(k||'').replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const STATUS:Record<string,[string,string]>={active:['Active','bg-green-50 text-green-700'],invited:['Invited','bg-amber-50 text-amber-800'],disabled:['Disabled','bg-red-50 text-red-700']};
const COLS:{key:string;label:string;icon:any;sort?:(r:Row)=>string}[]=[
 {key:'email',label:'Email',icon:Mail,sort:r=>String(r.payload.email||'').toLowerCase()},
 {key:'role',label:'Role',icon:ShieldCheck,sort:r=>roleName(String(r.payload.role))},
 {key:'branch',label:'Branch',icon:MapPin,sort:r=>String(r.payload.branch||'')},
 {key:'phone',label:'Mobile',icon:Smartphone,sort:r=>String(r.payload.phone||'')},
 {key:'lastLogin',label:'Last login',icon:Calendar,sort:r=>String(r.payload.lastLogin||'')},
 {key:'status',label:'Status',icon:CheckSquare,sort:r=>r.status},
 {key:'created',label:'Added',icon:Calendar,sort:r=>String(r.created_at||'')}];
const DEFAULT=['email','role','phone','lastLogin','status'];
const SORTS:[string,string][]=[['name','Name'],['email','Email'],['role','Role'],['phone','Mobile'],['lastLogin','Last login'],['created','Date added']];
const ini=(s:string)=>s.replace(/^(dr|mr|mrs|ms)\.?\s+/i,'').trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase()||'?';
const PAGE=25;

export default function UserList({rows,loading,pageActions,bulkActions,onPage,onBulk,onOpen,menu}:{rows:Row[];loading:boolean;pageActions:Act[];bulkActions:Act[];onPage:(a:Act)=>void;onBulk:(a:Act,ids:string[])=>void;onOpen:(r:Row)=>void;menu:(r:Row)=>React.ReactNode}){
 const {user,savePrefs}=useAuth() as any;const toast=useToast();
 const prefs=(user?.preferences||{}) as any;const cols:string[]=(Array.isArray(prefs.userColumns)&&prefs.userColumns.length?prefs.userColumns:DEFAULT).filter((k:string)=>COLS.some(c=>c.key===k));
 const [tab,setTab]=useState('all');const [role,setRole]=useState('');const [q,setQ]=useState('');const [seen,setSeen]=useState('');
 const [sort,setSort]=useState<{key:string;dir:1|-1}>({key:'name',dir:1});const [page,setPage]=useState(1);const [sel,setSel]=useState<Set<string>>(new Set());
 const [drop,setDrop]=useState('');const [colDlg,setColDlg]=useState<string[]|null>(null);const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{const c=(e:MouseEvent)=>{if(ref.current&&!(ref.current as any).contains(e.target))setDrop('');};const k=(e:KeyboardEvent)=>{if(e.key==='Escape')setDrop('');};document.addEventListener('mousedown',c);document.addEventListener('keydown',k);return()=>{document.removeEventListener('mousedown',c);document.removeEventListener('keydown',k);};},[]);
 useEffect(()=>{setPage(1);},[tab,role,q,seen,sort]);
 const month=new Date().toISOString().slice(0,7);
 const cut=(d:number)=>new Date(Date.now()-d*864e5).toISOString().slice(0,10);
 const base=useMemo(()=>rows.filter(r=>(!role||r.payload.role===role)&&(!seen||(seen==='never'?!r.payload.lastLogin:!!r.payload.lastLogin&&String(r.payload.lastLogin).slice(0,10)>=cut(Number(seen))))
  &&(!q.trim()||`${r.payload.name} ${r.payload.email} ${r.payload.phone||''}`.toLowerCase().includes(q.trim().toLowerCase()))),[rows,role,seen,q]);// eslint-disable-line react-hooks/exhaustive-deps
 const inTab=(r:Row,t:string)=>t==='all'||(t==='new'?String(r.created_at).slice(0,7)===month:r.status===t);
 const list=useMemo(()=>{const key=sort.key==='name'?(r:Row)=>String(r.payload.name||r.payload.email||'').toLowerCase():COLS.find(c=>c.key===sort.key)?.sort||((r:Row)=>'');
  return base.filter(r=>inTab(r,tab)).sort((a,b)=>{const x=key(a),y=key(b);if(!x&&y)return 1;if(x&&!y)return -1;return x.localeCompare(y)*sort.dir;});},[base,tab,sort]);// eslint-disable-line react-hooks/exhaustive-deps
 const pages=Math.max(1,Math.ceil(list.length/PAGE));const shown=list.slice((page-1)*PAGE,page*PAGE);
 const roles=[...new Set(rows.map(r=>String(r.payload.role||'')).filter(Boolean))].sort((a,b)=>roleName(a).localeCompare(roleName(b)));
 const allOn=shown.length>0&&shown.every(r=>sel.has(r.id));
 const toggleAll=()=>setSel(s=>{const n=new Set(s);if(allOn)shown.forEach(r=>n.delete(r.id));else shown.forEach(r=>n.add(r.id));return n;});
 const toggle=(id:string)=>setSel(s=>{const n=new Set(s);n.has(id)?n.delete(id):n.add(id);return n;});
 const head=(k:string)=>setSort(s=>s.key===k?{key:k,dir:s.dir===1?-1:1}:{key:k,dir:k==='lastLogin'||k==='created'?-1:1});
 const invite=pageActions.find(a=>a.key==='invite');const exp=pageActions.filter(a=>a.key!=='invite');
 const exportSel=()=>{const pick=rows.filter(r=>sel.has(r.id));const esc=(v:any)=>`"${String(v??'').replace(/"/g,'""')}"`;
  const csv=[['Name','Email','Role','Branch','Mobile','Last login','Status'].join(','),...pick.map(r=>[r.payload.name,r.payload.email,roleName(r.payload.role),r.payload.branch,r.payload.phone,r.payload.lastLogin,r.status].map(esc).join(','))].join('\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=`users-selected-${pick.length}.csv`;a.click();URL.revokeObjectURL(a.href);toast.push('ok',`${pick.length} users exported`);};
 const saveCols=async()=>{if(!colDlg)return;if(!colDlg.length){toast.push('err','Keep at least one column.');return;}try{await savePrefs({userColumns:colDlg});toast.push('ok','Columns saved');setColDlg(null);}catch(e:any){toast.push('err',e.message);}};
 const TABS:[string,string][]=[['all','All'],['active','Active'],['invited','Invited'],['disabled','Disabled'],['new','New this month']];
 const cell=(r:Row,k:string)=>{const p=r.payload;
  if(k==='email')return p.email?<span className='text-slate-700'>{p.email}</span>:<span className='text-slate-400'>—</span>;
  if(k==='role'){const c=ROLE[String(p.role)]?.[1]||'#17343B';return <span className='whitespace-nowrap rounded-full px-2.5 py-1 text-[12.5px] font-medium' style={{background:`${c}14`,color:c}}>{roleName(String(p.role))}</span>;}
  if(k==='branch')return p.branch||<span className='text-slate-400'>—</span>;
  if(k==='phone')return p.phone?<a href={`tel:${p.phone}`} className='inline-block rounded-full bg-[#EEF3F8] px-3.5 py-1.5 text-[13.5px] tabular-nums text-slate-800 hover:bg-[#E3EEF9]'>{p.phone}</a>:<span className='text-slate-400'>—</span>;
  if(k==='lastLogin')return p.lastLogin?<span className='tabular-nums text-slate-700'>{fmtDate(p.lastLogin)}</span>:<span className='text-slate-400'>Never</span>;
  if(k==='status'){const s=STATUS[r.status]||[r.status,'bg-slate-100 text-slate-700'];return <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${s[1]}`}>{s[0]}</span>;}
  if(k==='created')return <span className='tabular-nums text-slate-700'>{fmtDate(String(r.created_at).slice(0,10))}</span>;return null;};
 const btn='inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[14.5px] font-medium text-slate-800 hover:bg-slate-50';

 return <div ref={ref} className='rounded-2xl border border-slate-200 bg-white'>
  <div className='flex flex-wrap items-center gap-3 px-6 pt-6'>
   <h2 className='mr-auto text-[22px] font-semibold text-slate-900'>Users</h2>
   <span className='text-[15px] font-medium text-slate-600'>{list.length} User{list.length===1?'':'s'}</span>
   <div className='relative'><button type='button' aria-haspopup='listbox' aria-expanded={drop==='role'} onClick={()=>setDrop(d=>d==='role'?'':'role')} className={btn}>{role?roleName(role):'All users'} <ChevronDown size={16}/></button>
    {drop==='role'&&<ul role='listbox' aria-label='Role' className='absolute right-0 top-full z-30 mt-1 max-h-80 w-56 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl'>{[['','All users'],...roles.map(k=>[k,roleName(k)])].map(([k,l])=><li key={k||'all'}><button type='button' role='option' aria-selected={role===k} onClick={()=>{setRole(k);setDrop('');}} className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-[14px] hover:bg-slate-50 ${role===k?'font-semibold text-[#1565C0]':'text-slate-700'}`}>{l}<span className='text-[12.5px] text-slate-400'>{k?rows.filter(r=>r.payload.role===k).length:rows.length}</span></button></li>)}</ul>}</div>
   <label className='relative block w-full sm:w-[290px]'><Search size={16} className='pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500'/><input aria-label='Search by name' placeholder='Search by name, email or mobile' value={q} onChange={e=>setQ(e.target.value)} className='h-11 w-full rounded-xl bg-[#F4F7FA] pl-11 pr-9 text-[14.5px] outline-none focus:bg-white focus:ring-2 focus:ring-[#1976D2]/20'/>{q&&<button type='button' aria-label='Clear search' onClick={()=>setQ('')} className='absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-slate-500 hover:bg-slate-200'><X size={14}/></button>}</label>
   <div className='relative'><button type='button' aria-label='More options' aria-haspopup='menu' aria-expanded={drop==='more'} onClick={()=>setDrop(d=>d==='more'?'':'more')} className='grid h-11 w-11 place-items-center rounded-xl text-slate-600 hover:bg-slate-100'><MoreHorizontal size={20}/></button>
    {drop==='more'&&<div role='menu' className='absolute right-0 top-full z-30 mt-1 w-64 rounded-xl border border-slate-200 bg-white py-1 text-[14px] shadow-xl'>
     {exp.map(a=><button key={a.key} type='button' role='menuitem' onClick={()=>{setDrop('');onPage(a);}} className='flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-slate-50'><Download size={15}/> {a.label}</button>)}
     <p className='border-t border-slate-100 px-4 pb-1 pt-2.5 text-[11.5px] font-semibold uppercase tracking-wider text-slate-400'>Last login</p>
     {[['','Any time'],['7','In the last 7 days'],['30','In the last 30 days'],['never','Never logged in']].map(([k,l])=><button key={k||'any'} type='button' role='menuitemradio' aria-checked={seen===k} onClick={()=>{setSeen(k);setDrop('');}} className={`flex w-full items-center justify-between px-4 py-2 text-left hover:bg-slate-50 ${seen===k?'font-semibold text-[#1565C0]':''}`}>{l}{seen===k&&<span>✓</span>}</button>)}
     {(role||q||seen||tab!=='all')&&<button type='button' role='menuitem' onClick={()=>{setRole('');setQ('');setSeen('');setTab('all');setDrop('');}} className='mt-1 flex w-full items-center gap-2 border-t border-slate-100 px-4 py-2.5 text-left text-red-600 hover:bg-red-50'><X size={15}/> Clear all filters</button>}</div>}</div>
   {invite&&<button type='button' onClick={()=>onPage(invite)} className='h-12 rounded-xl bg-[#1976D2] px-6 text-[15.5px] font-semibold text-white shadow-sm hover:brightness-110'>Create login</button>}
  </div>

  <div className='flex flex-wrap items-center gap-3 px-6 pt-5'>
   <div className='inline-flex flex-wrap rounded-xl bg-[#F4F7FA] p-1' role='tablist' aria-label='Status'>{TABS.map(([k,l])=><button key={k} type='button' role='tab' aria-selected={tab===k} onClick={()=>setTab(k)} className={`rounded-lg px-4 py-2 text-[14.5px] ${tab===k?'bg-white font-semibold text-slate-900 shadow-sm':'text-slate-600 hover:text-slate-900'}`}>{l}<span className='ml-1.5 text-[12px] text-slate-400'>{base.filter(r=>inTab(r,k)).length}</span></button>)}</div>
   {seen&&<span className='inline-flex items-center gap-1.5 rounded-full bg-[#E3EEF9] px-3 py-1.5 text-[13px] text-[#1565C0]'>Last login: {seen==='never'?'never':`last ${seen} days`}<button type='button' aria-label='Remove last login filter' onClick={()=>setSeen('')}><X size={13}/></button></span>}
  </div>

  <div className='flex flex-wrap items-center justify-end gap-2 px-6 pb-3 pt-5'>
   {sel.size>0&&<div className='mr-auto flex flex-wrap items-center gap-2 rounded-xl bg-[#EEF5FD] px-3 py-1.5 text-[14px]'><b className='text-[#1565C0]'>{sel.size} selected</b>
    {bulkActions.map(a=><button key={a.key} type='button' onClick={()=>onBulk(a,[...sel])} className={`rounded-lg px-3 py-1.5 font-medium hover:bg-white ${a.key==='disable'?'text-red-600':'text-slate-800'}`}>{a.label}</button>)}
    <button type='button' onClick={exportSel} className='rounded-lg px-3 py-1.5 font-medium text-slate-800 hover:bg-white'>Export</button>
    <button type='button' aria-label='Clear selection' onClick={()=>setSel(new Set())} className='grid h-7 w-7 place-items-center rounded-full text-slate-500 hover:bg-white'><X size={14}/></button></div>}
   <div className='relative'><button type='button' aria-haspopup='listbox' aria-expanded={drop==='sort'} onClick={()=>setDrop(d=>d==='sort'?'':'sort')} className={btn}><ArrowDownUp size={16}/> Sort: {SORTS.find(s=>s[0]===sort.key)?.[1]||'Name'}</button>
    {drop==='sort'&&<ul role='listbox' aria-label='Sort by' className='absolute right-0 top-full z-30 mt-1 w-56 rounded-xl border border-slate-200 bg-white py-1 shadow-xl'>{SORTS.map(([k,l])=><li key={k}><button type='button' role='option' aria-selected={sort.key===k} onClick={()=>{setSort(s=>s.key===k?{key:k,dir:s.dir===1?-1:1}:{key:k,dir:k==='lastLogin'||k==='created'?-1:1});setDrop('');}} className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-[14px] hover:bg-slate-50 ${sort.key===k?'font-semibold text-[#1565C0]':'text-slate-700'}`}>{l}{sort.key===k&&<span className='text-[12px]'>{sort.dir===1?'A → Z':'Z → A'}</span>}</button></li>)}</ul>}</div>
   <button type='button' onClick={()=>setColDlg(cols)} className={btn}>Edit Columns</button>
  </div>

  {loading&&!rows.length?<div className='mx-6 mb-6 h-72 animate-pulse rounded-xl bg-slate-50'/>:
  <div className='overflow-x-auto'><table className='plain w-full min-w-[860px] text-left text-[14.5px]'>
   <thead><tr className='border-y border-slate-100'>
    <th className='w-14 py-4 !pl-6'><input type='checkbox' aria-label='Select all on this page' checked={allOn} onChange={toggleAll} className='h-5 w-5 accent-[#1976D2]'/></th>
    <th className='py-4'><button type='button' onClick={()=>head('name')} className='inline-flex items-center gap-2 font-semibold text-slate-700'><User size={16} className='text-slate-500'/> Name <ChevronsUpDown size={14} className={sort.key==='name'?'text-[#1976D2]':'text-slate-400'}/></button></th>
    {cols.map(k=>{const c=COLS.find(x=>x.key===k)!;const I=c.icon;return <th key={k} className={`py-4 ${k==='phone'?'bg-[#F4F7FA]':''}`}><button type='button' onClick={()=>head(k)} aria-label={`Sort by ${c.label}`} className='inline-flex items-center gap-2 px-2 font-semibold text-slate-700'><I size={16} className='text-slate-500'/> {c.label} <ChevronsUpDown size={14} className={sort.key===k?'text-[#1976D2]':'text-slate-400'}/></button></th>;})}
    <th className='w-14 pr-4'><span className='sr-only'>Actions</span></th></tr></thead>
   <tbody>{shown.map(r=>{const p=r.payload;const nm=String(p.name||p.email||'?');const c=ROLE[String(p.role)]?.[1]||'#17343B';return <tr key={r.id} className={`border-b border-slate-100 hover:bg-[#F8FBFE] ${sel.has(r.id)?'bg-[#F3F8FD]':''}`}>
    <td className='py-4 pl-6'><input type='checkbox' aria-label={`Select ${nm}`} checked={sel.has(r.id)} onChange={()=>toggle(r.id)} className='h-5 w-5 accent-[#1976D2]'/></td>
    <td className='py-4'><span className='flex items-center gap-3'><span className='grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12px] font-semibold' style={{background:`${c}1a`,color:c}}>{ini(nm)}</span><button type='button' onClick={()=>onOpen(r)} className='truncate border-b border-dashed border-slate-400 text-left font-semibold text-slate-900 hover:border-[#1976D2] hover:text-[#1976D2]'>{nm}</button></span></td>
    {cols.map(k=><td key={k} className={`px-2 py-4 ${k==='phone'?'bg-[#F8FAFC]':''}`}>{cell(r,k)}</td>)}
    <td className='pr-4'>{menu(r)}</td></tr>;})}
    {!shown.length&&<tr><td colSpan={cols.length+3} className='py-14 text-center text-[14.5px] text-slate-500'>{rows.length?'No users match these filters.':'No users yet. Use “Create login” to add the first one.'}</td></tr>}</tbody></table></div>}

  {list.length>PAGE&&<div className='flex flex-wrap items-center justify-between gap-3 px-6 py-4 text-[14px] text-slate-600'><span>Showing {(page-1)*PAGE+1}–{Math.min(page*PAGE,list.length)} of {list.length}</span>
   <div className='flex items-center gap-1'><button type='button' aria-label='Previous page' disabled={page<=1} onClick={()=>setPage(p=>p-1)} className='grid h-9 w-9 place-items-center rounded-lg border border-slate-200 disabled:opacity-40'><ChevronLeft size={16}/></button><span className='px-3'>Page {page} of {pages}</span><button type='button' aria-label='Next page' disabled={page>=pages} onClick={()=>setPage(p=>p+1)} className='grid h-9 w-9 place-items-center rounded-lg border border-slate-200 disabled:opacity-40'><ChevronRight size={16}/></button></div></div>}

  {colDlg&&<div className='fixed inset-0 z-[60] grid place-items-center bg-slate-900/40 p-4' onMouseDown={e=>{if(e.target===e.currentTarget)setColDlg(null);}}><div role='dialog' aria-modal='true' aria-labelledby='uc-t' className='w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl'>
   <h3 id='uc-t' className='text-[18px] font-semibold'>Edit columns</h3><p className='mt-1 text-[13.5px] text-slate-500'>Name is always shown. Your choice is saved to your account.</p>
   <ul className='mt-4 space-y-1'>{COLS.map(c=>{const on=colDlg.includes(c.key);const I=c.icon;return <li key={c.key}><label className='flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-50'><input type='checkbox' className='h-5 w-5 accent-[#1976D2]' checked={on} onChange={()=>setColDlg(on?colDlg.filter(x=>x!==c.key):COLS.map(x=>x.key).filter(x=>x===c.key||colDlg.includes(x)))}/><I size={16} className='text-slate-500'/><span className='text-[14.5px]'>{c.label}</span></label></li>;})}</ul>
   <div className='mt-5 flex justify-between gap-2'><button type='button' onClick={()=>setColDlg(DEFAULT)} className='text-[14px] font-medium text-slate-600 hover:underline'>Reset</button><div className='flex gap-2'><button type='button' onClick={()=>setColDlg(null)} className='btn-outline'>Cancel</button><button type='button' onClick={saveCols} className='rounded-xl bg-[#1976D2] px-4 py-2 text-[14px] font-semibold text-white'>Save</button></div></div></div></div>}
 </div>;
}
