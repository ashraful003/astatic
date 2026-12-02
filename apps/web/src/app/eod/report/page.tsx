'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import EodReport from '@/components/reports/EodReport';

export default function Page(){return <Shell title='End of Day'><Suspense fallback={<div className='h-96 animate-pulse rounded-2xl bg-white'/>}><EodReport/></Suspense></Shell>;}
