'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import LeadDetail from '@/components/LeadDetail';

export default function Page(){return <Shell title='Leads'><Suspense fallback={<div className='h-96 animate-pulse rounded-2xl bg-white'/>}><LeadDetail/></Suspense></Shell>;}
