'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import PackageEditor from '@/components/PackageEditor';

export default function Page(){return <Shell title='Packages'><Suspense fallback={<div className='h-96 animate-pulse rounded-2xl bg-white'/>}><PackageEditor/></Suspense></Shell>;}
