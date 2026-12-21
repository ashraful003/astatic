'use client';import {useLayoutEffect} from 'react';import {AuthProvider,useAuth} from './AuthProvider';import {MetaProvider} from '@/lib/meta';import {ToastProvider} from './ui';import {SyncProvider} from './SyncStatus';import {applyZoom,isTouch,zoomFor,type UiScale} from '@/lib/zoom';
// keeps the display size (lib/zoom.ts) in step with the screen (width, touch or mouse) and the user's choice;
// turning a phone or tablet fires resize too; a 2-in-1 switching between tablet and laptop mode fires the
// pointer media query
function DisplaySize(){
 const {user}=useAuth();const pref:UiScale=user?.preferences?.uiScale==='100'?'100':'auto';
 useLayoutEffect(()=>{
  const fit=()=>applyZoom(zoomFor(window.innerWidth,pref,isTouch()));const mq=window.matchMedia?.('(pointer: coarse)');
  fit();window.addEventListener('resize',fit);mq?.addEventListener?.('change',fit);
  return()=>{window.removeEventListener('resize',fit);mq?.removeEventListener?.('change',fit);};
 },[pref]);
 return null;
}
export default function Providers({children}:{children:React.ReactNode}){return <AuthProvider><DisplaySize/><MetaProvider><ToastProvider><SyncProvider>{children}</SyncProvider></ToastProvider></MetaProvider></AuthProvider>}
