'use client';
import Link from 'next/link';
import { useSide } from '@/lib/auth';
import { Logo } from './header';

const COLUMNS = [
  ['Rent', [['/explore', 'Explore products'], ['/categories', 'Categories'], ['/how-it-works', 'How it works'], ['/dashboard', 'My rentals']]],
  ['For owners', [['/become-owner', 'Rent out your things'], ['/owner/login', 'Owner sign in']]],
  ['Help', [['/trust', 'Trust and safety'], ['/terms', 'Rental terms'], ['/privacy', 'Privacy']]],
] as const;
const DEMO_NOTE = 'Rently is a demonstration. Payments, deposits, identity checks and signatures are simulated.';
export const Footer = () => useSide().side === 'owner' ? <footer className="mt-20 border-t border-line"><p className="wrap py-5 text-sm text-muted">{DEMO_NOTE}</p></footer> : (
  <footer className="on-dark mt-24 bg-pine text-white/75">
    <div className="wrap grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
      <div><Logo light /><p className="mt-4 max-w-xs text-[15px]">Rent good things from people nearby, or earn from the ones you already own.</p></div>
      {COLUMNS.map(([title, links]) => (
        <nav key={title} aria-label={title}><p className="font-display font-semibold text-white">{title}</p><ul className="mt-3 space-y-1">{links.map(([href, text]) => <li key={href}><Link href={href} className="inline-block py-1 text-[15px] hover:text-white hover:underline">{text}</Link></li>)}</ul></nav>
      ))}
    </div>
    <div className="border-t border-white/15"><p className="wrap py-5 text-sm">{DEMO_NOTE}</p></div>
  </footer>
);
