'use client';
// Stock → Production: recipes and production runs. Finishing a run adds the made quantity to stock.
// Recipes and runs are saved in the clinic database (resources "recipes" and "productionruns").
import React,{useState} from 'react';
import {Plus} from 'lucide-react';
import {fmtDate,pretty} from '@/lib/format';
import {useMeta,Row} from '@/lib/meta';
import {useToast} from '../ui';
import {Badge,Btn,Card,ConfirmModal,Empty,Loading,PageHead,RecordModal,RowMenu,Tabs,act,useRows} from './kit';

const tone=(s:string):'good'|'warn'|'bad'|'info'|'neutral'=>s==='done'||s==='active'?'good':s==='planned'?'info':s==='cancelled'?'bad':'neutral';
const th='!bg-transparent !px-4 !py-3 !text-left !text-[12px] !normal-case !tracking-normal !font-semibold !text-slate-500';

export default function ProductionPage(){
 const meta=useMeta();const toast=useToast();
 const [tab,setTab]=useState<'runs'|'recipes'>('runs');
 const runs=useRows('productionruns',{limit:500,sort:'created_at'});const recipes=useRows('recipes',{limit:500,sort:'created_at'});
 const [modal,setModal]=useState<null|{k:'run'|'recipe';row?:Row}|{k:'act';row:Row;action:'complete'|'cancel'}|{k:'del';row:Row}>(null);
 const liveRuns=runs.rows.filter(r=>r.status!=='archived');const liveRec=recipes.rows.filter(r=>r.status!=='archived');
 const doAct=async(r:Row,a:string)=>{try{const out:any=await act('productionruns',r.id,a);toast.push('ok',out?.message||'Done');}catch(e:any){toast.push('err',e.message);throw e;}setModal(null);runs.reload();};
 return <div>
  <PageHead title='Production' sub='Turn ingredients into stock items with recipes. Plan a run, then complete it to add the made quantity to stock.'>
   {meta.can('recipes','create')&&<Btn onClick={()=>setModal({k:'recipe'})}>Manage recipes</Btn>}
   {meta.can('productionruns','create')&&<Btn kind='primary' onClick={()=>setModal({k:'run'})}><Plus size={16}/>Plan production</Btn>}
  </PageHead>
  <Tabs items={[{key:'runs',label:'Production runs',count:liveRuns.length},{key:'recipes',label:'Recipes',count:liveRec.length}]} value={tab} onChange={k=>setTab(k as any)}/>
  <Card className='mt-5'>
   {tab==='runs'?(runs.loading?<Loading/>:!liveRuns.length?<Empty title='No production runs yet' sub='Choose a recipe and plan a run to make a batch of stock.'>{meta.can('productionruns','create')&&<Btn kind='primary' onClick={()=>setModal({k:'run'})}>Plan production</Btn>}</Empty>:
    <div className='overflow-x-auto'><table className='w-full min-w-[640px]'><thead><tr>{['Recipe','Makes','Quantity','Date','Location','Status',''].map(h=><th key={h} className={th}>{h}</th>)}</tr></thead>
     <tbody className='divide-y divide-slate-100'>{liveRuns.map(r=><tr key={r.id} className='hover:bg-slate-50/70'><td className='!px-4 !py-3 !text-[13.5px] font-medium'>{r.payload.recipe}</td><td className='!px-4 !py-3 !text-[13px] !text-slate-600'>{r.payload.outputProduct||'—'}</td><td className='!px-4 !py-3 !text-[13.5px] tabular-nums'>{r.payload.quantity}</td><td className='!px-4 !py-3 !text-[13px]'>{r.payload.runDate?fmtDate(r.payload.runDate):'—'}</td><td className='!px-4 !py-3 !text-[13px] !text-slate-600'>{r.payload.location||'—'}</td><td className='!px-4 !py-3'><Badge tone={tone(r.status)}>{pretty(r.status)}</Badge></td>
      <td className='!px-4 !py-3 text-right'><RowMenu items={r.status==='planned'&&meta.can('productionruns','edit')?[{label:'Complete run',onClick:()=>setModal({k:'act',row:r,action:'complete'})},{label:'Edit',onClick:()=>setModal({k:'run',row:r})},{label:'Cancel run',danger:true,onClick:()=>setModal({k:'act',row:r,action:'cancel'})}]:[]}/></td></tr>)}</tbody></table></div>)
   :(recipes.loading?<Loading/>:!liveRec.length?<Empty title='No recipes yet' sub='A recipe lists what goes in and the product that comes out.'>{meta.can('recipes','create')&&<Btn kind='primary' onClick={()=>setModal({k:'recipe'})}>New recipe</Btn>}</Empty>:
    <div className='overflow-x-auto'><table className='w-full min-w-[640px]'><thead><tr>{['Recipe','Makes','Ingredients','Status',''].map(h=><th key={h} className={th}>{h}</th>)}</tr></thead>
     <tbody className='divide-y divide-slate-100'>{liveRec.map(r=><tr key={r.id} className='hover:bg-slate-50/70'><td className='!px-4 !py-3 !text-[13.5px] font-medium'>{r.payload.name}</td><td className='!px-4 !py-3 !text-[13px] !text-slate-600'>{r.payload.outputQty} × {r.payload.outputProduct}</td><td className='!px-4 !py-3 !text-[13px] !text-slate-600'>{(r.payload.ingredients||[]).join(', ')||'—'}</td><td className='!px-4 !py-3'><Badge tone={tone(r.status)}>{pretty(r.status)}</Badge></td>
      <td className='!px-4 !py-3 text-right'><RowMenu items={[...(meta.can('recipes','edit')?[{label:'Edit',onClick:()=>setModal({k:'recipe',row:r})},{label:r.status==='active'?'Deactivate':'Activate',onClick:async()=>{try{await act('recipes',r.id,r.status==='active'?'deactivate':'activate');recipes.reload();}catch(e:any){toast.push('err',e.message);}}}]:[]),...(meta.can('recipes','archive')?[{label:'Delete',danger:true,onClick:()=>setModal({k:'del',row:r})}]:[])]}/></td></tr>)}</tbody></table></div>)}
  </Card>
  {modal?.k==='run'&&<RecordModal resource='productionruns' row={modal.row} title={modal.row?'Edit production run':'Plan production'} preset={{quantity:1}} onClose={()=>setModal(null)} onSaved={()=>{setModal(null);runs.reload();}}/>}
  {modal?.k==='recipe'&&<RecordModal resource='recipes' row={modal.row} title={modal.row?'Edit recipe':'New recipe'} onClose={()=>setModal(null)} onSaved={()=>{setModal(null);recipes.reload();}}/>}
  {modal?.k==='act'&&<ConfirmModal danger={modal.action==='cancel'} title={modal.action==='complete'?'Complete this run?':'Cancel this run?'} message={modal.action==='complete'?`${modal.row.payload.quantity} × ${modal.row.payload.outputProduct||modal.row.payload.recipe} is added to stock.`:'The run is marked cancelled and no stock changes.'} confirm={modal.action==='complete'?'Complete run':'Cancel run'} onClose={()=>setModal(null)} onYes={()=>doAct(modal.row,modal.action)}/>}
  {modal?.k==='del'&&<ConfirmModal danger title='Delete this recipe?' message='Past production runs are kept.' confirm='Delete' onClose={()=>setModal(null)} onYes={async()=>{const {api}=await import('@/lib/api');await api(`/modules/recipes/${(modal as any).row.id}`,{method:'DELETE'});toast.push('ok','Deleted');setModal(null);recipes.reload();}}/>}
 </div>;
}
