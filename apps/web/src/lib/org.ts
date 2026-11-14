'use client';
import {useEffect,useState} from 'react';
import {api} from './api';

export type Org=Record<string,string>;
export const ORG_DEFAULTS:Org={org_name:'Revere Aesthetic & Wellness Clinic',org_tagline:'The Art of Luxurious Aesthetics',org_logo:'/brand/revere-mark.png',org_primary_color:'#17343B',org_accent_color:'#B89A63',org_phone:'',org_email:'',org_website:'',org_address:'',org_hours:'',currency:'BDT',timezone:'Asia/Dhaka',vat_rate:'0',invoice_prefix:'INV',receipt_footer:''};

let cache:Org|null=null;const listeners=new Set<(o:Org)=>void>();
const rgb=(hex:string)=>{const m=/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex||'');return m?`${parseInt(m[1],16)} ${parseInt(m[2],16)} ${parseInt(m[3],16)}`:null;};

// Brand colours are CSS variables, so every "teal" / "gold" element in the app follows the chosen colours.
export function applyTheme(o:Org){
 if(typeof document==='undefined')return;
 const p=rgb(o.org_primary_color),a=rgb(o.org_accent_color);const st=document.documentElement.style;
 if(p)st.setProperty('--c-teal',p);if(a)st.setProperty('--c-gold',a);
 if(o.org_name)document.title=`${o.org_name} | CRM`;
}
export function setOrg(o:Org){cache={...ORG_DEFAULTS,...o,org_logo:o.org_logo||ORG_DEFAULTS.org_logo,org_tagline:o.org_tagline||ORG_DEFAULTS.org_tagline};applyTheme(cache);listeners.forEach(l=>l(cache!));try{sessionStorage.setItem('revere_org',JSON.stringify(cache));}catch{/* optional */}}

export function useOrg(enabled=true):Org{
 // start from the defaults so the server and browser render the same HTML; real values arrive right after
 const [o,setO]=useState<Org>(ORG_DEFAULTS);
 useEffect(()=>{if(!enabled)return;
  if(!cache){try{const s=sessionStorage.getItem('revere_org');if(s)cache={...ORG_DEFAULTS,...JSON.parse(s)};}catch{/* ignore */}}
  if(cache){setO(cache);applyTheme(cache);}
  const l=(x:Org)=>setO(x);listeners.add(l);
  api<Org>('/system/org').then(r=>setOrg(r)).catch(()=>{});return()=>{listeners.delete(l);};},[enabled]);
 return o;
}
