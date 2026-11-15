import './globals.css';import Providers from '@/components/Providers';import SelectEnhancer from '@/components/SelectEnhancer';
export const metadata={title:'Revere Aesthetic & Wellness Clinic',description:'Revere Aesthetic & Wellness Clinic — The Art of Luxurious Aesthetics'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><Providers>{children}</Providers><SelectEnhancer/></body></html>}
