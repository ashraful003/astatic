'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import {SyncPage} from '@/components/pabau/SyncPage';

export default function Page(){return <Shell title='Offline & sync'><Suspense fallback={null}><SyncPage/></Suspense></Shell>;}
