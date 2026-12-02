'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import ServiceDetails from '@/components/ServiceDetails';

export default function Page(){return <Shell title='Services'><Suspense fallback={<div className='h-96 animate-pulse rounded-2xl bg-white'/>}><ServiceDetails/></Suspense></Shell>;}
