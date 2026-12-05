'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import ClaimDetail from '@/components/resource/ClaimDetail';

export default function Page(){return <Shell title='Claims'><Suspense fallback={<div className='h-96 animate-pulse rounded-2xl bg-white'/>}><ClaimDetail/></Suspense></Shell>;}
