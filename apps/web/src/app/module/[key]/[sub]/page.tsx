'use client';
import {useParams} from 'next/navigation';import ModulePage from '@/components/ModulePage';
export default function SubModuleRoute(){const p=useParams<{key:string;sub:string}>();return <ModulePage moduleKey={p.key} slug={decodeURIComponent(p.sub)}/>}
