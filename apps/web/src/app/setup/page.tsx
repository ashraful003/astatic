'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import {SetupPage} from '@/components/pabau/SetupHelp';

export default function Page(){return <Shell title='Setup'><Suspense fallback={null}><SetupPage/></Suspense></Shell>;}
