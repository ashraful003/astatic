'use client';import {AuthProvider} from './AuthProvider';import {MetaProvider} from '@/lib/meta';import {ToastProvider} from './ui';
export default function Providers({children}:{children:React.ReactNode}){return <AuthProvider><MetaProvider><ToastProvider>{children}</ToastProvider></MetaProvider></AuthProvider>}
