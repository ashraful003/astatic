'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import {TeamReport} from '@/components/pabau/AnalyticsReports';

export default function Page(){return <Shell title='Team Report'><Suspense fallback={null}><TeamReport/></Suspense></Shell>;}
