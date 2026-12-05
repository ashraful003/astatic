'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import ActivitiesPage from '@/components/pabau/ActivitiesPage';

export default function Page(){return <Shell title='Activities'><Suspense fallback={null}><ActivitiesPage/></Suspense></Shell>;}
