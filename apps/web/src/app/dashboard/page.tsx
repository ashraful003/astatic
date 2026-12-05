'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import HomePage from '@/components/pabau/HomePage';

export default function Dashboard(){return <Shell title='Home'><Suspense fallback={null}><HomePage/></Suspense></Shell>;}
