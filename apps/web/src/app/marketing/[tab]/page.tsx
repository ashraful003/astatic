'use client';
import {Suspense} from 'react';
import {useParams} from 'next/navigation';
import Shell from '@/components/Shell';
import MarketingPage from '@/components/pabau/MarketingPage';

export default function Page(){const p=useParams<{tab:string}>();return <Shell title='Marketing'><Suspense fallback={null}><MarketingPage tab={decodeURIComponent(p.tab)}/></Suspense></Shell>;}
