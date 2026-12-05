'use client';
import {Suspense} from 'react';
import Shell from '@/components/Shell';
import StockTabs from '@/components/pabau/StockTabs';
import ProductionPage from '@/components/pabau/ProductionPage';

export default function Page(){return <Shell title='Stock'><StockTabs current='stock/production'/><Suspense fallback={null}><ProductionPage/></Suspense></Shell>;}
