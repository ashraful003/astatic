'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import {MedicalDataReport} from '@/components/pabau/AnalyticsReports';

export default function Page(){return <Shell title='Medical Data Report'><Suspense fallback={null}><MedicalDataReport/></Suspense></Shell>;}
