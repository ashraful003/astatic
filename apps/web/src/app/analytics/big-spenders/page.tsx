'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import BigSpenders from '@/components/reports/BigSpenders';

export default function Page(){return <Shell title='Big Spender Report'><Suspense fallback={<div className='h-96 animate-pulse rounded-2xl bg-white'/>}><BigSpenders/></Suspense></Shell>;}
