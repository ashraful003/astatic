'use client';
import {useEffect,useRef} from 'react';

/** Keeps a screen fresh without anyone pressing Refresh: re-runs `refresh` every `ms` while the tab is visible,
 *  when the tab is opened again, and when the connection to the server comes back. */
export function useLive(refresh:()=>void,ms=30000,enabled=true){
 const fn=useRef(refresh);fn.current=refresh;const last=useRef(Date.now());
 useEffect(()=>{
  if(!enabled)return;
  const run=()=>{if(document.visibilityState==='hidden')return;if(Date.now()-last.current<4000)return;last.current=Date.now();fn.current();};
  const t=setInterval(run,ms);
  document.addEventListener('visibilitychange',run);window.addEventListener('focus',run);window.addEventListener('revere:online',run);
  return()=>{clearInterval(t);document.removeEventListener('visibilitychange',run);window.removeEventListener('focus',run);window.removeEventListener('revere:online',run);};
 },[ms,enabled]);
}
