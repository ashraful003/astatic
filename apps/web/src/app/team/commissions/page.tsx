'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import CommissionsPage from '@/components/pabau/CommissionsPage';

export default function Page(){return <Shell title='Commissions'><Suspense fallback={null}><CommissionsPage/></Suspense></Shell>;}
