'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import TeamPage from '@/components/TeamPage';

export default function Page(){return <Shell title='Team'><Suspense fallback={<div className='h-96 animate-pulse rounded-2xl bg-white'/>}><TeamPage/></Suspense></Shell>;}
