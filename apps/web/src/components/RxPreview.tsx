'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Printer} from 'lucide-react';
import {RxData,RxPaper,rxSheetDocument,rxDocument,printRx} from '@/lib/rxPrint';
import {useAuth} from '@/components/AuthProvider';

const SIZE:Record<RxPaper,[number,number]>={a4:[794,1123],a5:[560,794],slip:[302,600]};
const LABEL:Record<RxPaper,string>={a4:'A4',a5:'A5',slip:'POS slip'};

export function useRxPaper():[RxPaper,(p:RxPaper)=>void]{
 const {user,savePrefs}=useAuth();const pref=user?.preferences?.rxPaper as RxPaper|undefined;
 const [paper,setPaper]=useState<RxPaper>(pref||'a4');
 useEffect(()=>{if(pref)setPaper(pref);},[pref]);
 return [paper,(p:RxPaper)=>{setPaper(p);savePrefs({rxPaper:p});}];
}

export default function RxPreview({data,org,onPrintBlocked,extra}:{data:RxData;org:Record<string,string>;onPrintBlocked?:()=>void;extra?:React.ReactNode}){
 const [paper,setPaper]=useRxPaper();
 const box=useRef<HTMLDivElement>(null);const frame=useRef<HTMLIFrameElement>(null);
 const [w,setW]=useState(0);const [docH,setDocH]=useState(0);
 const html=useMemo(()=>paper==='slip'?rxDocument(data,org,false).replace('<div class="nop">','<div class="nop" style="display:none">'):rxSheetDocument(data,org,{paper,preview:true}),[data,org,paper]);
 useEffect(()=>{setDocH(0);},[paper,html]);
 useEffect(()=>{const el=box.current;if(!el)return;const ro=new ResizeObserver(()=>setW(el.clientWidth));ro.observe(el);setW(el.clientWidth);return()=>ro.disconnect();},[]);
 const [pw,ph0]=SIZE[paper];const ph=Math.max(paper==='slip'?400:ph0,docH);const scale=w?Math.min(1,(w-24)/pw):0.6;
 const print=()=>{if(!printRx(data,org,paper))onPrintBlocked?.();};
 return <div className='space-y-3'>
  <div className='flex flex-wrap items-center justify-between gap-2'>
   <div className='inline-flex rounded-full bg-slate-100 p-1' role='group' aria-label='Paper size'>{(['a4','a5','slip'] as RxPaper[]).map(k=><button key={k} onClick={()=>setPaper(k)} aria-pressed={paper===k} className={`px-3.5 py-1 rounded-full text-[13px] ${paper===k?'bg-white shadow-sm font-semibold':'text-muted'}`}>{LABEL[k]}</button>)}</div>
   <div className='flex flex-wrap gap-2'>{extra}<button className='btn-primary' onClick={print}><Printer size={15}/> Print prescription</button></div></div>
  <div ref={box} className='rounded-2xl bg-slate-200/70 p-3 overflow-hidden'>
   <div style={{width:pw*scale,height:ph*scale,margin:'0 auto'}} className='bg-white shadow-lg'>
    <iframe ref={frame} title='Prescription preview' srcDoc={html} style={{width:pw,height:ph,border:0,transform:`scale(${scale})`,transformOrigin:'0 0',display:'block'}}
     onLoad={()=>{const doc=frame.current?.contentDocument;setDocH(doc?Math.ceil(doc.documentElement.scrollHeight)+(paper==='slip'?16:0):0);}}/></div></div>
 </div>;
}
