'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import CashRegister from '@/components/reports/CashRegister';

export default function Page(){return <Shell title='Cash Register'><Suspense fallback={<div className='h-96 animate-pulse rounded-2xl bg-white'/>}><CashRegister/></Suspense></Shell>;}
