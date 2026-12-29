import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Figtree } from 'next/font/google';
import { Footer } from '@/components/footer';
import { Header } from '@/components/header';
import { Providers } from '@/components/providers';
import './globals.css';

const head = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-head', display: 'swap' });
const body = Figtree({ subsets: ['latin'], variable: '--font-body', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Rently: rent good things nearby', template: '%s | Rently' },
  description: 'Rent cameras, consoles, furniture, tools and more from verified people in your city, or earn from what you own.',
};
export const viewport: Viewport = { themeColor: '#0e3b2e' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en-IN" className={`${head.variable} ${body.variable}`} data-scroll-behavior="smooth"><body><Providers><Header /><main id="main" className="min-h-[70vh]">{children}</main><Footer /></Providers></body></html>;
}
