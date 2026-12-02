'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import UserDetails from '@/components/UserDetails';

export default function Page(){return <Shell title='Users & Roles'><Suspense fallback={<div className='h-96 animate-pulse rounded-2xl bg-white'/>}><UserDetails/></Suspense></Shell>;}
