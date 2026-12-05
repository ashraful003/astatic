'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import {HelpPage} from '@/components/pabau/SetupHelp';

export default function Page(){return <Shell title='Help'><Suspense fallback={null}><HelpPage/></Suspense></Shell>;}
