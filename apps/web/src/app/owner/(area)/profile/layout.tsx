'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cx } from '@/components/ui';

const TABS = [['/owner/profile', 'Your details'], ['/owner/profile/kyc', 'Identity check'], ['/owner/profile/reviews', 'Reviews']];
export default function Layout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return <><nav aria-label="Profile" className="mb-7 flex gap-2 overflow-x-auto p-1">{TABS.map(([href, text]) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined} className={cx('flex min-h-9 items-center rounded-full px-4 text-sm font-medium whitespace-nowrap', path === href ? 'bg-ink text-white' : 'border border-line bg-white hover:text-ink')}>{text}</Link>)}</nav>{children}</>;
}
