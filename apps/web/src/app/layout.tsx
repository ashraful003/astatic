import './globals.css';import Providers from '@/components/Providers';import SelectEnhancer from '@/components/SelectEnhancer';
export const metadata={title:'Clinic CRM',description:'Clinic growth and management system'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><Providers>{children}</Providers><SelectEnhancer/></body></html>}
