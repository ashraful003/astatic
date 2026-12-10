'use client';
// Activities: every follow-up and to-do in one list, plus boards. Reads and writes the clinic database
// (the same records as Follow-ups & Tasks), so completing something here completes it everywhere.
import React,{useEffect,useMemo,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {Calendar,Check,ChevronLeft,ChevronRight,Mail,MessageCircle,Phone,PhoneIncoming,Plus,RotateCcw,Users,ClipboardList} from 'lucide-react';
import {api} from '@/lib/api';
import {fmtDate,pretty} from '@/lib/format';
import {useMeta,Row} from '@/lib/meta';
import {useAuth} from '../AuthProvider';
import {useToast} from '../ui';
import {Avatar,Badge,Btn,Card,Chips,ConfirmModal,Empty,InputModal,Loading,PageHead,Pick,RecordModal,RowMenu,SearchBox,Tabs,act,addDays,todayStr,useRows} from './kit';

const TYPE_ICON:Record<string,React.ComponentType<{size?:number;className?:string}>>={Email:Mail,Call:Phone,'First Lead Call':PhoneIncoming,Recall:RotateCcw,WhatsApp:MessageCircle,Visit:Users,Meeting:Users};
const TYPE_LABEL:Record<string,string>={WhatsApp:'Message',Visit:'Meeting'};
const TYPES=['Email','Recall','Call','First Lead Call','WhatsApp','Meeting','Visit','Other'];
const TABS=['todo','overdue','today','tomorrow','week','nextweek','done'];
const TAB_LABEL:Record<string,string>={todo:'To do',overdue:'Overdue',today:'Today',tomorrow:'Tomorrow',week:'This week',nextweek:'Next week',done:'Completed'};
const OPEN=['pending','escalated'];
const dueDay=(r:Row)=>String(r.payload.dueDate||'').slice(0,10);
const weekEnd=(t:string)=>{const d=new Date(`${t}T00:00:00`);const w=(d.getDay()+6)%7;return addDays(t,6-w);};
const statusTone=(s:string,over:boolean):'good'|'warn'|'bad'|'info'|'neutral'=>s==='completed'?'good':over||s==='escalated'?'bad':s==='unreachable'?'warn':'info';

export default function ActivitiesPage(){
 const router=useRouter();const sp=useSearchParams();const toast=useToast();const meta=useMeta();const {user}=useAuth();
 const view=sp.get('view')==='boards'?'boards':'table';
 React.useEffect(()=>{if(sp.get('create')==='1'){setModal({kind:'new'});router.replace('/activities');}},[]); // eslint-disable-line
 const [tab,setTab]=useState('todo');const [type,setType]=useState('all');const [who,setWho]=useState('all');const [q,setQ]=useState('');
 const [page,setPage]=useState(1);const [per,setPer]=useState(25);
 const [modal,setModal]=useState<null|{kind:'new'}|{kind:'edit';row:Row}|{kind:'done'|'move'|'assign'|'del';row:Row}|{kind:'board';row?:Row}|{kind:'archive';row:Row}>(null);
 const tasks=useRows('tasks',{limit:1000,sort:'created_at'});const boards=useRows('activityboards',{limit:100,statuses:['active']});const staff=useRows(meta.can('staff','view')?'staff':'',{limit:200}); // names to suggest when assigning; a role that cannot see staff just types one
 useEffect(()=>setPage(1),[tab,type,who,q,per]);
 const now=new Date();const t0=todayStr();const nowKey=`${t0}T${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
 const isOver=(r:Row)=>OPEN.includes(r.status)&&String(r.payload.dueDate||'')<nowKey;
 const canEdit=meta.can('tasks','edit');const canCreate=meta.can('tasks','create');

 const inTab=(r:Row,k:string)=>{const d=dueDay(r);const open=OPEN.includes(r.status);
  switch(k){case 'todo':return open;case 'overdue':return isOver(r);case 'today':return open&&d===t0;case 'tomorrow':return open&&d===addDays(t0,1);
   case 'week':return open&&d>=t0&&d<=weekEnd(t0);case 'nextweek':return open&&d>weekEnd(t0)&&d<=addDays(weekEnd(t0),7);default:return r.status==='completed';}};
 const base=useMemo(()=>tasks.rows.filter(r=>(who==='all'||String(r.payload.assignee||'')===user?.name)&&(type==='all'||r.payload.type===type)&&(!q.trim()||`${r.payload.title} ${r.payload.relatedTo} ${r.payload.assignee}`.toLowerCase().includes(q.trim().toLowerCase()))),[tasks.rows,who,type,q,user?.name]);
 const counts=useMemo(()=>Object.fromEntries(TABS.map(k=>[k,base.filter(r=>inTab(r,k)).length])),[base,nowKey]);
 const list=useMemo(()=>base.filter(r=>inTab(r,tab)).sort((a,b)=>tab==='done'?String(b.payload.completedAt||b.updated_at).localeCompare(String(a.payload.completedAt||a.updated_at)):String(a.payload.dueDate).localeCompare(String(b.payload.dueDate))),[base,tab,nowKey]);
 const pages=Math.max(1,Math.ceil(list.length/per));const shown=list.slice((page-1)*per,page*per);
 const typeCounts=useMemo(()=>{const m:Record<string,number>={};for(const r of tasks.rows)m[r.payload.type]=(m[r.payload.type]||0)+1;return m;},[tasks.rows]);
 const staffNames=useMemo(()=>[...new Set(staff.rows.map(r=>String(r.payload.name||'')).filter(Boolean))],[staff.rows]);

 const done=async(r:Row,v:Record<string,string>)=>{await act('tasks',r.id,'complete',{outcome:v.outcome,nextAction:v.nextAction});toast.push('ok','Marked as done');setModal(null);tasks.reload();};
 const quickDone=async(r:Row)=>{if(!canEdit||!OPEN.includes(r.status))return;try{await act('tasks',r.id,'complete',{outcome:'Done'});toast.push('ok','Marked as done');tasks.reload();}catch(e:any){toast.push('err',e.message);}};
 const move=async(r:Row,v:Record<string,string>)=>{await act('tasks',r.id,'reschedule',{dueDate:v.dueDate,reason:v.reason});toast.push('ok','Rescheduled');setModal(null);tasks.reload();};
 const assign=async(r:Row,v:Record<string,string>)=>{await act('tasks',r.id,'assign',{assignee:v.assignee});toast.push('ok','Assigned');setModal(null);tasks.reload();};
 const remove=async(key:string,r:Row)=>{await api(`/modules/${key}/${r.id}`,{method:'DELETE'});toast.push('ok','Deleted');setModal(null);key==='tasks'?tasks.reload():boards.reload();};

 const menuFor=(r:Row)=>{const open=OPEN.includes(r.status);const m:{label:string;onClick:()=>void;danger?:boolean}[]=[];
  if(canEdit&&open){m.push({label:'Mark as done',onClick:()=>setModal({kind:'done',row:r})},{label:'Reschedule',onClick:()=>setModal({kind:'move',row:r})},{label:'Assign to…',onClick:()=>setModal({kind:'assign',row:r})});}
  if(canEdit)m.push({label:'Edit',onClick:()=>setModal({kind:'edit',row:r})});
  if(meta.can('tasks','archive'))m.push({label:'Delete',danger:true,onClick:()=>setModal({kind:'del',row:r})});return m;};

 return <div>
  <PageHead crumbs='Activities' title='Activities' sub={view==='boards'?'Boards keep a team’s to-dos together.':`${list.length} ${TAB_LABEL[tab].toLowerCase()} · ${tasks.total} in total`}>
   <div className='inline-flex rounded-lg border border-slate-200 bg-white p-0.5'>{(['table','boards'] as const).map(v=><button key={v} onClick={()=>router.replace(v==='boards'?'/activities?view=boards':'/activities')} className={`rounded-md px-3.5 py-1.5 text-[13px] ${view===v?'bg-[#E8F1FC] font-semibold text-[#1976D2]':'text-slate-600'}`}>{v==='table'?'Table view':'Boards'}</button>)}</div>
   {view==='boards'?meta.can('activityboards','create')&&<Btn kind='primary' onClick={()=>setModal({kind:'board'})}><Plus size={16}/>Create board</Btn>:canCreate&&<Btn kind='primary' onClick={()=>setModal({kind:'new'})}><Plus size={16}/>Create activity</Btn>}
  </PageHead>

  {view==='boards'?<div>{boards.loading?<Card><Loading/></Card>:<div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
    {boards.rows.map(b=><Card key={b.id} className='p-5 transition hover:shadow-md'><div className='flex items-start justify-between'><span className='grid h-10 w-10 place-items-center rounded-xl bg-[#E8F1FC] text-[#1976D2]'><ClipboardList size={20}/></span>
     <RowMenu items={[{label:'Edit board',onClick:()=>setModal({kind:'board',row:b})},{label:'Archive',danger:true,onClick:()=>setModal({kind:'archive',row:b})}]}/></div>
     <button className='mt-3 block text-left' onClick={()=>router.replace('/activities')}><h3 className='text-[16px] font-semibold text-slate-900'>{b.payload.name}</h3><p className='mt-1 line-clamp-2 text-[13px] text-slate-500'>{b.payload.description||'No description yet.'}</p></button>
     <p className='mt-4 text-[12px] text-slate-400'>{b.payload.groups||0} groups · {tasks.rows.filter(r=>OPEN.includes(r.status)).length} open activities</p></Card>)}
    {meta.can('activityboards','create')&&<button onClick={()=>setModal({kind:'board'})} className='grid min-h-[170px] place-items-center rounded-2xl border-2 border-dashed border-slate-200 text-slate-500 hover:border-[#1976D2] hover:text-[#1976D2]'><span className='text-center'><Plus className='mx-auto mb-2' size={22}/><b className='block text-[14px]'>Create board</b><span className='text-[12.5px]'>Start a new workflow for your team</span></span></button>}
    {!boards.rows.length&&!meta.can('activityboards','create')&&<Card><Empty title='No boards yet' sub='Ask an admin to create one.'/></Card>}
   </div>}</div>
  :<>
   <Tabs items={TABS.map(k=>({key:k,label:TAB_LABEL[k],count:counts[k]}))} value={tab} onChange={setTab}/>
   <div className='mt-4 flex flex-wrap items-center gap-3'>
    <Chips value={type} onChange={setType} items={[{key:'all',label:'All'},...TYPES.filter(t=>typeCounts[t]||['Email','Recall','Call','First Lead Call'].includes(t)).map(t=>({key:t,label:TYPE_LABEL[t]||t}))]}/>
    <span className='flex-1'/>
    <Pick label='Show' value={who} onChange={setWho} options={[{key:'all',label:'All activities'},{key:'mine',label:'My activities'}]}/>
    <SearchBox className='w-full sm:w-64' value={q} onChange={setQ} placeholder='Search by activity name'/>
   </div>
   <Card className='mt-4'>{tasks.loading?<Loading/>:tasks.err?<p role='alert' className='p-5 text-[13px] text-red-600'>{tasks.err}</p>:!shown.length?<Empty title={q||type!=='all'||who!=='all'?'No activities match':'You’re all caught up'} sub={q||type!=='all'||who!=='all'?'Try clearing the search or filters.':`Nothing here for “${TAB_LABEL[tab]}”.`}>{canCreate&&<Btn kind='primary' onClick={()=>setModal({kind:'new'})}><Plus size={15}/>Create activity</Btn>}</Empty>:
    <div className='overflow-x-auto'><table className='w-full min-w-[820px]'><thead><tr>{['Done','Due date','Activity','Related to','Assigned to','Status',''].map(h=><th key={h} className='!bg-transparent !px-4 !py-3 !text-left !text-[12px] !normal-case !tracking-normal !font-semibold !text-slate-500'>{h}</th>)}</tr></thead>
     <tbody className='divide-y divide-slate-100'>{shown.map(r=>{const over=isOver(r);const Icon=TYPE_ICON[r.payload.type]||Calendar;const open=OPEN.includes(r.status);
      return <tr key={r.id} className='hover:bg-slate-50/70'>
       <td className='!px-4 !py-3'><button aria-label={open?'Mark as done':'Completed'} disabled={!open||!canEdit} onClick={()=>quickDone(r)} className={`grid h-6 w-6 place-items-center rounded-full border transition ${open?'border-slate-300 text-transparent hover:border-emerald-500 hover:text-emerald-500':'border-emerald-500 bg-emerald-500 text-white'}`}><Check size={14}/></button></td>
       <td className={`!px-4 !py-3 !text-[13px] whitespace-nowrap ${over?'!font-semibold !text-red-600':'!text-slate-700'}`}>{fmtDate(r.payload.dueDate)}</td>
       <td className='!px-4 !py-3 !text-[13.5px] !text-slate-900'><span className='flex items-center gap-2'><Icon size={15} className='shrink-0 text-[#1976D2]'/><span className='line-clamp-2 font-medium'>{r.payload.title}</span></span></td>
       <td className='!px-4 !py-3 !text-[13px] !text-slate-600'>{r.payload.relatedTo?<>{r.payload.relatedTo}<span className='block text-[11.5px] text-slate-400'>{r.payload.relatedType}</span></>:'—'}</td>
       <td className='!px-4 !py-3 !text-[13px]'>{r.payload.assignee?<span className='flex items-center gap-2'><Avatar name={r.payload.assignee} size={26}/>{r.payload.assignee}</span>:<span className='text-slate-400'>Unassigned</span>}</td>
       <td className='!px-4 !py-3'><Badge tone={statusTone(r.status,over)}>{over?'overdue':pretty(r.status)}</Badge></td>
       <td className='!px-4 !py-3 text-right'><RowMenu items={menuFor(r)}/></td></tr>;})}</tbody></table></div>}
    {!tasks.loading&&list.length>0&&<div className='flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-[13px] text-slate-500'>
     <span>Showing {(page-1)*per+1}–{Math.min(page*per,list.length)} of {list.length}</span>
     <span className='flex items-center gap-3'><Pick label='Rows per page' value={String(per)} onChange={v=>setPer(Number(v))} options={[10,25,50,100].map(n=>({key:String(n),label:String(n)}))}/>
      <button aria-label='Previous page' disabled={page<=1} onClick={()=>setPage(p=>p-1)} className='grid h-8 w-8 place-items-center rounded-lg border border-slate-200 disabled:opacity-40'><ChevronLeft size={16}/></button>
      <span>{page} / {pages}</span>
      <button aria-label='Next page' disabled={page>=pages} onClick={()=>setPage(p=>p+1)} className='grid h-8 w-8 place-items-center rounded-lg border border-slate-200 disabled:opacity-40'><ChevronRight size={16}/></button></span></div>}
   </Card></>}

  {modal?.kind==='new'&&<RecordModal resource='tasks' title='Create activity' preset={{assignee:user?.name,priority:'medium',type:'Call'}} onClose={()=>setModal(null)} onSaved={()=>{setModal(null);tasks.reload();}}/>}
  {modal?.kind==='edit'&&<RecordModal resource='tasks' row={modal.row} title='Edit activity' onClose={()=>setModal(null)} onSaved={()=>{setModal(null);tasks.reload();}}/>}
  {modal?.kind==='board'&&<RecordModal resource='activityboards' row={modal.row} title={modal.row?'Edit board':'Create board'} onClose={()=>setModal(null)} onSaved={()=>{setModal(null);boards.reload();}}/>}
  {modal?.kind==='done'&&<InputModal title='Mark as done' intro={modal.row.payload.title} confirm='Mark as done' fields={[{key:'outcome',label:'What happened?',type:'textarea',required:true},{key:'nextAction',label:'Next step (optional)'}]} onClose={()=>setModal(null)} onSubmit={v=>done((modal as any).row,v)}/>}
  {modal?.kind==='move'&&<InputModal title='Reschedule' intro={modal.row.payload.title} fields={[{key:'dueDate',label:'New date and time',type:'datetime-local',required:true,value:String(modal.row.payload.dueDate||'').slice(0,16)},{key:'reason',label:'Reason',required:true}]} onClose={()=>setModal(null)} onSubmit={v=>move((modal as any).row,v)}/>}
  {modal?.kind==='assign'&&<><datalist id='staff-names'>{staffNames.map(n=><option key={n} value={n}/>)}</datalist><InputModal title='Assign to' intro={modal.row.payload.title} fields={[{key:'assignee',label:'Team member',required:true,list:'staff-names',value:String(modal.row.payload.assignee||'')}]} onClose={()=>setModal(null)} onSubmit={v=>assign((modal as any).row,v)}/></>}
  {modal?.kind==='del'&&<ConfirmModal danger title='Delete this activity?' message={`“${modal.row.payload.title}” will be removed from every list. Its history is kept.`} confirm='Delete' onClose={()=>setModal(null)} onYes={()=>remove('tasks',(modal as any).row)}/>}
  {modal?.kind==='archive'&&<ConfirmModal danger title='Archive this board?' message={`“${modal.row.payload.name}” will be hidden. The activities themselves are not deleted.`} confirm='Archive' onClose={()=>setModal(null)} onYes={()=>remove('activityboards',(modal as any).row)}/>}
 </div>;
}
