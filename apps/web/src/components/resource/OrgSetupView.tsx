'use client';
import {useMeta} from '@/lib/meta';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Crown,Building2,Palette,Phone,Receipt,Upload,Trash2,Save,RotateCcw,Landmark} from 'lucide-react';
import {api} from '@/lib/api';
import {useToast} from '../ui';
import {useAuth} from '../AuthProvider';
import {Org,setOrg,applyTheme} from '@/lib/org';
import SmsSettings from './SmsSettings';
import EmailSettings from './EmailSettings';
import HospitalLocations from './HospitalLocations';


const Card=({icon:I,title,hint,children}:{icon:any;title:string;hint:string;children:React.ReactNode})=>
 <section className='bg-white rounded-3xl border border-slate-100 p-6'>
  <div className='flex items-start gap-3 mb-5'><span className='w-10 h-10 rounded-xl bg-cream text-teal grid place-items-center shrink-0'><I size={18}/></span><div><h3 className='font-semibold leading-tight'>{title}</h3><p className='text-[12.5px] text-muted mt-0.5'>{hint}</p></div></div>
  {children}</section>;
const Field=({label,hint,children,wide}:{label:string;hint?:string;children:React.ReactNode;wide?:boolean})=>
 <div className={wide?'md:col-span-2':''}><label className='label'>{label}</label>{children}{hint&&<p className='text-[11.5px] text-muted mt-1'>{hint}</p>}</div>;

export default function OrgSetupView({refreshKey}:{refreshKey:number}){
 const L_=useMeta().lists;const SWATCHES:[string,string,string][]=L_.brandSwatches||[];const CURRENCIES:[string,string][]=L_.currencies||[];const ZONES:string[]=L_.timezones||[];
 const toast=useToast();const {user}=useAuth();const canEdit=!!user&&['super_admin','clinic_admin'].includes(user.role);
 const [saved,setSaved]=useState<Org|null>(null);const [v,setV]=useState<Org>({});const [err,setErr]=useState('');const [busy,setBusy]=useState(false);
 const file=useRef<HTMLInputElement>(null); const vipRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{api<Org>('/system/org').then(r=>{const o={...r};setSaved(o);setV(o);}).catch(e=>setErr(e.message));},[refreshKey]);
 const dirty=useMemo(()=>!!saved&&Object.keys(v).some(k=>v[k]!==saved[k]),[v,saved]);
 const set=(k:string,val:string)=>setV(o=>({...o,[k]:val}));
 // Setup → VIP clients jumps straight to its card
 useEffect(()=>{if(saved&&location.hash==='#vip')vipRef.current?.scrollIntoView({block:'center'});},[!!saved]);
 // Setup → Clinic email (linked from Send and Restock): its card loads on its own, so wait for it
 useEffect(()=>{if(!saved||location.hash!=='#email')return;let n=0;const t=setInterval(()=>{const el=document.getElementById('email');if(el||++n>20){clearInterval(t);el?.scrollIntoView({block:'start'});}},150);return ()=>clearInterval(t);},[!!saved]);
 useEffect(()=>{if(saved)applyTheme(v);},[v.org_primary_color,v.org_accent_color]);
 useEffect(()=>()=>{if(saved)applyTheme(saved);},[saved]);

 const pickLogo=(f?:File)=>{if(!f)return;if(f.size>250*1024){toast.push('err','Please choose an image under 250 KB');return;}
  const r=new FileReader();r.onload=()=>set('org_logo',String(r.result));r.readAsDataURL(f);};
 const save=async()=>{setBusy(true);
  try{const r:any=await api('/system/org',{method:'PUT',body:JSON.stringify(v)});const o={...r.settings};setSaved(o);setV(o);setOrg(o);toast.push('ok',r.changed.length?'Saved. Your changes are live.':'Nothing changed');}
  catch(e:any){toast.push('err',e.message)}finally{setBusy(false)}};
 const reset=()=>{if(saved){setV(saved);applyTheme(saved);}};

 if(err)return <div className='panel text-red-600 text-sm'>{err}</div>;
 if(!saved)return <div className='space-y-4'>{[0,1,2].map(i=><div key={i} className='h-48 rounded-3xl bg-white border border-slate-100 animate-pulse'/>)}</div>;
 const dis=!canEdit;
 const [first,...rest]=String(v.org_name||'Clinic').trim().split(/\s+/);
 return <div className='space-y-6 pb-24'>
  {!canEdit&&<div role='note' className='rounded-2xl bg-amber-50 text-amber-800 text-sm px-4 py-3'>Only an admin can add or change the hospital information. You can look, but not edit.</div>}

  <Card icon={Building2} title='Your organization' hint='Shown in the sidebar, on invoices and on printed pages'>
   <div className='grid md:grid-cols-2 gap-4'>
    <Field label='Organization name *'><input className='field' disabled={dis} value={v.org_name} onChange={e=>set('org_name',e.target.value)} maxLength={120}/></Field>
    <Field label='Tagline' hint='A short line under the name (optional)'><input className='field' disabled={dis} value={v.org_tagline} onChange={e=>set('org_tagline',e.target.value)} maxLength={160} placeholder='e.g. Skin, hair and wellness care'/></Field>
    <Field label='Logo' hint='PNG, JPG, WebP or SVG, under 250 KB. A square image looks best.' wide>
     <div className='flex items-center gap-4'>
      <span className='w-16 h-16 rounded-2xl border border-slate-200 bg-slate-50 grid place-items-center overflow-hidden shrink-0'>{v.org_logo?<img src={v.org_logo} alt='Logo preview' className='w-full h-full object-contain'/>:<span className='text-xl font-semibold text-muted'>{(first||'R')[0]}</span>}</span>
      <div className='flex gap-2'><input ref={file} type='file' accept='image/png,image/jpeg,image/webp,image/svg+xml' className='hidden' onChange={e=>{pickLogo(e.target.files?.[0]);e.target.value='';}}/>
       <button type='button' className='btn-outline' disabled={dis} onClick={()=>file.current?.click()}><Upload size={14}/> {v.org_logo?'Change logo':'Upload logo'}</button>
       {v.org_logo&&<button type='button' className='btn-outline !text-red-600' disabled={dis} onClick={()=>set('org_logo','')}><Trash2 size={14}/> Remove</button>}</div></div></Field>
   </div></Card>

  <Card icon={Palette} title='Colours' hint='Pick your brand colours. The whole app changes to match as soon as you save.'>
   <div className='grid md:grid-cols-2 gap-4'>
    {([['org_primary_color','Main colour','Sidebar, buttons and headings'],['org_accent_color','Accent colour','Highlights and small details']] as const).map(([k,l,h])=><Field key={k} label={l} hint={h}>
     <div className='flex items-center gap-3'><input type='color' aria-label={l} disabled={dis} value={v[k]} onChange={e=>set(k,e.target.value.toUpperCase())} className='w-12 h-11 rounded-xl border border-slate-200 bg-white p-1 cursor-pointer'/>
      <input className='field !w-32 font-mono uppercase' disabled={dis} value={v[k]} maxLength={7} onChange={e=>set(k,e.target.value.startsWith('#')?e.target.value:'#'+e.target.value)}/></div></Field>)}
   </div>
   <div className='mt-5'><p className='text-[12.5px] text-muted mb-2'>Quick picks</p>
    <div className='flex flex-wrap gap-2'>{SWATCHES.map(([n,p,a])=>{const on=v.org_primary_color.toUpperCase()===p&&v.org_accent_color.toUpperCase()===a;return <button key={n} type='button' disabled={dis} onClick={()=>{set('org_primary_color',p);set('org_accent_color',a);}} aria-pressed={on} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12.5px] transition ${on?'border-teal ring-2 ring-teal/15':'border-slate-200 hover:border-slate-300'}`}><span className='flex'><i className='w-4 h-4 rounded-full' style={{background:p}}/><i className='w-4 h-4 rounded-full -ml-1.5' style={{background:a}}/></span>{n}</button>;})}</div></div>
   <div className='mt-5 rounded-2xl overflow-hidden border border-slate-100'>
    <div className='flex items-center gap-3 px-4 py-3' style={{background:v.org_primary_color,color:'#fff'}}>
     {v.org_logo?<img src={v.org_logo} alt='' className='w-8 h-8 rounded-lg object-contain bg-white/90'/>:<span className='w-8 h-8 rounded-lg grid place-items-center font-bold' style={{background:v.org_accent_color,color:v.org_primary_color}}>{(first||'R')[0]}</span>}
     <div><p className='font-semibold tracking-[.18em] text-sm leading-tight uppercase'>{first}</p><p className='text-[10px] tracking-[.16em] opacity-60 uppercase'>{rest.join(' ')||v.org_tagline}</p></div>
     <span className='ml-auto text-[12px] rounded-full px-3 py-1 font-medium' style={{background:v.org_accent_color,color:v.org_primary_color}}>Preview</span></div></div>
  </Card>

  <Card icon={Phone} title='Contact details' hint='How patients and suppliers can reach you. Printed on invoices and emails.'>
   <div className='grid md:grid-cols-2 gap-4'>
    <Field label='Phone'><input className='field' type='tel' disabled={dis} value={v.org_phone} onChange={e=>set('org_phone',e.target.value)} placeholder='+880 1X XX XXX XXX'/></Field>
    <Field label='Email'><input className='field' type='email' disabled={dis} value={v.org_email} onChange={e=>set('org_email',e.target.value)} placeholder='hello@yourclinic.com'/></Field>
    <Field label='Website'><input className='field' disabled={dis} value={v.org_website} onChange={e=>set('org_website',e.target.value)} placeholder='www.yourclinic.com'/></Field>
    <Field label='Opening hours'><input className='field' disabled={dis} value={v.org_hours} onChange={e=>set('org_hours',e.target.value)} placeholder='Sat–Thu 10:00–20:00'/></Field>
    <Field label='Address' wide><textarea className='field' rows={2} disabled={dis} value={v.org_address} onChange={e=>set('org_address',e.target.value)} maxLength={300}/></Field></div></Card>

  <Card icon={Receipt} title='Money and billing' hint='Used for prices, invoices and tax'>
   <div className='grid md:grid-cols-2 gap-4'>
    <Field label='Currency'><select className='field' disabled={dis} value={v.currency} onChange={e=>set('currency',e.target.value)}>{CURRENCIES.map(([c,l])=><option key={c} value={c}>{l}</option>)}{!CURRENCIES.some(c=>c[0]===v.currency)&&<option>{v.currency}</option>}</select></Field>
    <Field label='Time zone'><select className='field' disabled={dis} value={v.timezone} onChange={e=>set('timezone',e.target.value)}>{ZONES.map(z=><option key={z}>{z}</option>)}{!ZONES.includes(v.timezone)&&<option>{v.timezone}</option>}</select></Field>
    <Field label='VAT / tax %' hint='Added to every new invoice. Use 0 for no tax.'><input className='field' type='number' min={0} max={100} step='0.01' disabled={dis} value={v.vat_rate} onChange={e=>set('vat_rate',e.target.value)}/></Field>
    <Field label='Invoice prefix' hint='Starts every invoice number, e.g. INV-0001'><input className='field' disabled={dis} value={v.invoice_prefix} onChange={e=>set('invoice_prefix',e.target.value.toUpperCase())} maxLength={10}/></Field>
    <Field label='Receipt footer note' hint='A thank-you or policy line at the bottom of receipts' wide><textarea className='field' rows={2} disabled={dis} value={v.receipt_footer} onChange={e=>set('receipt_footer',e.target.value)} maxLength={300} placeholder='Thank you for choosing us!'/></Field></div></Card>

  <div id='vip' ref={vipRef}><Card icon={Crown} title='VIP clients' hint='Clients become VIP by themselves when they meet either limit. Set a limit to 0 to switch it off.'><div className='grid md:grid-cols-2 gap-4'>
    <Field label='Spend limit (৳)' hint='VIP when a client has paid this much, even in one visit.'><input className='field' type='number' min={0} step={1} disabled={dis} value={v.vip_spend??''} onChange={e=>set('vip_spend',e.target.value)}/></Field>
    <Field label='Count over the last (months)' hint='Only payments and visits in this period count. 0 counts everything.'><input className='field' type='number' min={0} step={1} disabled={dis} value={v.vip_months??''} onChange={e=>set('vip_months',e.target.value)}/></Field>
    <Field label='Visit limit' hint='VIP after this many visits (one per day).'><input className='field' type='number' min={0} step={1} disabled={dis} value={v.vip_visits??''} onChange={e=>set('vip_visits',e.target.value)}/></Field>
    <Field label='Minimum spend for the visit limit (৳)' hint='Frequent visitors must also have paid at least this. 0 means visits alone are enough.'><input className='field' type='number' min={0} step={1} disabled={dis} value={v.vip_visit_spend??''} onChange={e=>set('vip_visit_spend',e.target.value)}/></Field></div></Card></div>

  <Card icon={Landmark} title='Bank details' hint='Printed at the bottom of every invoice so clients can pay by bank transfer.'><div className='grid md:grid-cols-2 gap-4'>
    <Field label='Account name'><input className='field' disabled={dis} value={v.bank_account_name||''} onChange={e=>set('bank_account_name',e.target.value)} maxLength={120}/></Field>
    <Field label='Account number'><input className='field' disabled={dis} value={v.bank_account_no||''} onChange={e=>set('bank_account_no',e.target.value)} maxLength={120}/></Field>
    <Field label='Bank name'><input className='field' disabled={dis} value={v.bank_name||''} onChange={e=>set('bank_name',e.target.value)} maxLength={120}/></Field>
    <Field label='Branch'><input className='field' disabled={dis} value={v.bank_branch||''} onChange={e=>set('bank_branch',e.target.value)} maxLength={120}/></Field>
    <Field label='Routing number'><input className='field' disabled={dis} value={v.bank_routing||''} onChange={e=>set('bank_routing',e.target.value)} maxLength={120}/></Field></div></Card>

  {canEdit&&<EmailSettings/>}
  {canEdit&&<SmsSettings/>}

  {/* the hospital's locations: always the last section */}
  <HospitalLocations canEdit={canEdit}/>

  {canEdit&&<div className={`fixed bottom-0 left-0 right-0 z-30 transition-transform ${dirty?'translate-y-0':'translate-y-full'} no-print`}>
   <div className='mx-auto max-w-[1100px] px-4 md:px-9 pb-4'><div className='bg-white border border-slate-200 shadow-xl rounded-2xl px-5 py-3 flex items-center gap-3'>
    <span className='w-2 h-2 rounded-full bg-amber-500'/><p className='text-sm flex-1'>You have unsaved changes</p>
    <button className='btn-outline' onClick={reset}><RotateCcw size={14}/> Undo</button><button className='btn-primary' disabled={busy} onClick={save}><Save size={14}/> {busy?'Saving…':'Save changes'}</button></div></div></div>}
 </div>;
}
