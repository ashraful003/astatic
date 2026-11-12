import './globals.css';import Providers from '@/components/Providers';
export const metadata={title:'Revere | Clinic Growth & Management',description:'Revere Aesthetic & Wellness Clinic management'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><Providers>{children}</Providers></body></html>}
