'use client';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Search,Check} from 'lucide-react';

// Every drop-down in the app gets a search box on top — one place, no page changes.
// It takes over native <select> elements when they are opened and writes the chosen value back,
// so existing forms and filters keep working exactly as before.
type Opt={value:string;label:string;disabled:boolean;group:string};
type State={el:HTMLSelectElement;rect:DOMRect;seed:string}|null;

const readOptions=(el:HTMLSelectElement):Opt[]=>{
 const out:Opt[]=[];
 Array.from(el.children).forEach(c=>{
  if(c instanceof HTMLOptGroupElement)Array.from(c.children).forEach(o=>out.push({value:(o as HTMLOptionElement).value,label:(o as HTMLOptionElement).text,disabled:(o as HTMLOptionElement).disabled||c.disabled,group:c.label}));
  else if(c instanceof HTMLOptionElement)out.push({value:c.value,label:c.text,disabled:c.disabled,group:''});
 });
 return out;
};
const eligible=(t:EventTarget|null):HTMLSelectElement|null=>{
 const el=(t as HTMLElement|null)?.closest?.('select') as HTMLSelectElement|null;
 if(!el||el.disabled||el.multiple||el.size>1||el.dataset.native!==undefined)return null;
 return el;
};

export default function SelectEnhancer(){
 const [st,setSt]=useState<State>(null);const [q,setQ]=useState('');const [cur,setCur]=useState(0);
 const box=useRef<HTMLDivElement>(null);const inp=useRef<HTMLInputElement>(null);const list=useRef<HTMLUListElement>(null);

 const open=useCallback((el:HTMLSelectElement,seed='')=>{setQ(seed);setSt({el,rect:el.getBoundingClientRect(),seed});},[]);
 const close=useCallback((refocus=true)=>{setSt(s=>{if(s&&refocus)s.el.focus({preventScroll:true});return null;});},[]);

 // take over the native menu
 useEffect(()=>{
  const down=(e:MouseEvent)=>{if(e.button!==0)return;const el=eligible(e.target);if(!el)return;e.preventDefault();e.stopPropagation();el.focus({preventScroll:true});open(el);};
  const key=(e:KeyboardEvent)=>{
   const el=eligible(e.target);if(!el||e.ctrlKey||e.metaKey||e.altKey)return;
   if(e.key==='Enter'||e.key===' '||e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();open(el);}
   else if(e.key.length===1){e.preventDefault();open(el,e.key);}
  };
  document.addEventListener('mousedown',down,true);document.addEventListener('keydown',key,true);
  return()=>{document.removeEventListener('mousedown',down,true);document.removeEventListener('keydown',key,true);};
 },[open]);

 const opts=useMemo(()=>st?readOptions(st.el):[],[st]);
 const shown=useMemo(()=>{const n=q.trim().toLowerCase();return opts.filter(o=>!n||o.label.toLowerCase().includes(n));},[opts,q]);
 useEffect(()=>{setCur(()=>{if(!st)return 0;const i=shown.findIndex(o=>o.value===st.el.value&&!q);return i>=0?i:0;});},[st,q,shown.length]); // eslint-disable-line
 useEffect(()=>{if(st){inp.current?.focus();if(st.seed)inp.current?.setSelectionRange(st.seed.length,st.seed.length);}},[st]);
 useEffect(()=>{list.current?.querySelector('[data-cur="1"]')?.scrollIntoView({block:'nearest'});},[cur,st]);

 // close on outside click / scroll / resize
 useEffect(()=>{
  if(!st)return;
  const out=(e:MouseEvent)=>{if(box.current&&!box.current.contains(e.target as Node)&&e.target!==st.el)close(false);};
  const scr=(e:Event)=>{if(box.current&&box.current.contains(e.target as Node))return;close(false);};
  document.addEventListener('mousedown',out,true);window.addEventListener('scroll',scr,true);window.addEventListener('resize',scr);
  return()=>{document.removeEventListener('mousedown',out,true);window.removeEventListener('scroll',scr,true);window.removeEventListener('resize',scr);};
 },[st,close]);

 const choose=(o:Opt)=>{
  if(!st||o.disabled)return;const el=st.el;
  const setter=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value')?.set;
  if(el.value!==o.value){setter?.call(el,o.value);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}
  close();
 };
 const onKey=(e:React.KeyboardEvent)=>{
  if(e.key==='Escape'){e.preventDefault();close();}
  else if(e.key==='ArrowDown'){e.preventDefault();setCur(c=>Math.min(shown.length-1,c+1));}
  else if(e.key==='ArrowUp'){e.preventDefault();setCur(c=>Math.max(0,c-1));}
  else if(e.key==='Enter'){e.preventDefault();if(shown[cur])choose(shown[cur]);}
  else if(e.key==='Tab')close(false);
 };

 if(!st||typeof document==='undefined')return null;
 const {rect}=st;const w=Math.max(rect.width,240);const below=window.innerHeight-rect.bottom;const up=below<300&&rect.top>below;
 const left=Math.min(Math.max(8,rect.left),window.innerWidth-w-8);
 const style:React.CSSProperties={position:'fixed',left,width:w,zIndex:1000,...(up?{bottom:window.innerHeight-rect.top+6}:{top:rect.bottom+6})};
 const maxH=Math.max(160,Math.min(320,(up?rect.top:below)-80));
 let lastGroup='';
 return createPortal(
  <div ref={box} style={style} className='bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden' onKeyDown={onKey} role='dialog' aria-label='Choose an option'>
   <div className='p-2 border-b border-slate-100'><div className='relative'><Search size={14} className='absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none'/>
    <input ref={inp} value={q} onChange={e=>setQ(e.target.value)} placeholder='Search…' aria-label='Search options' autoComplete='off' className='w-full rounded-xl bg-slate-50 border border-slate-200 pl-9 pr-3 py-2 text-[13px] outline-none focus:border-[rgb(var(--c-gold))] focus:bg-white'/></div></div>
   <ul ref={list} role='listbox' className='overflow-y-auto py-1' style={{maxHeight:maxH}}>
    {shown.length===0?<li className='px-4 py-6 text-center text-[13px] text-slate-400'>No match for “{q}”</li>
    :shown.map((o,i)=>{const g=o.group&&o.group!==lastGroup?o.group:'';if(o.group)lastGroup=o.group;const sel=o.value===st.el.value;
     return <li key={o.value+'|'+i} role='none'>{g&&<p className='px-4 pt-2 pb-1 text-[11px] font-semibold tracking-[.12em] text-slate-400 uppercase'>{g}</p>}
      <button type='button' role='option' aria-selected={sel} data-cur={i===cur?'1':undefined} disabled={o.disabled} onMouseEnter={()=>setCur(i)} onClick={()=>choose(o)}
       className={`w-full flex items-center gap-2 text-left px-4 py-2 text-[13.5px] ${i===cur?'bg-cream/70':''} ${o.disabled?'text-slate-300 cursor-not-allowed':''} ${sel?'font-semibold text-teal':''}`}>
       <span className='flex-1 truncate'>{o.label||'—'}</span>{sel&&<Check size={14} className='text-teal shrink-0'/>}</button></li>;})}
   </ul></div>,document.body);
}
