import './globals.css';import Providers from '@/components/Providers';import SelectEnhancer from '@/components/SelectEnhancer';import {ZOOM_BOOT} from '@/lib/zoom';
export const metadata={title:'Clinic CRM',description:'Clinic growth and management system'};
// the inline script sets the display size before the first paint (lib/zoom.ts); it adds a style to <html>, hence suppressHydrationWarning
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:ZOOM_BOOT}}/></head><body><Providers>{children}</Providers><SelectEnhancer/></body></html>}
