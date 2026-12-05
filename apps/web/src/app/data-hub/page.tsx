'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import DataHubPage from '@/components/pabau/DataHubPage';

export default function Page(){return <Shell title='Data Hub'><Suspense fallback={null}><DataHubPage/></Suspense></Shell>;}
