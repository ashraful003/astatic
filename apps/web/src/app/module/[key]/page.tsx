'use client';
import {useParams} from 'next/navigation';import ModulePage from '@/components/ModulePage';
export default function ModuleRoute(){const p=useParams<{key:string}>();return <ModulePage moduleKey={p.key}/>}
