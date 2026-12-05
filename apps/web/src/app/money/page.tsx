'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import MoneyPage from '@/components/pabau/MoneyPage';

export default function Page(){return <Shell title='Money'><Suspense fallback={null}><MoneyPage/></Suspense></Shell>;}
