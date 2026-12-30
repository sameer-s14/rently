'use client';
import { useQuery } from '@tanstack/react-query';
import { Bell, ChevronDown, LayoutDashboard, LogOut, Menu, MessageSquare, Shield, User, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth, useSide } from '@/lib/auth';
import { Avatar, cx } from './ui';

export const Logo = ({ light }: { light?: boolean }) => (
  <span className={cx('inline-flex items-center gap-2 font-display text-[22px] font-bold tracking-tight', light ? 'text-white' : 'text-ink')}>
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden><rect width="28" height="28" rx="8" fill={light ? '#ffb930' : '#0e3b2e'} /><path d="M9 20V9.5h5.6a3.7 3.7 0 0 1 0 7.4H12l6 3.1" fill="none" stroke={light ? '#0e3b2e' : '#ffb930'} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>Rently
  </span>
);
const NAV = [['/', 'Home'], ['/explore', 'Explore'], ['/categories', 'Categories'], ['/how-it-works', 'How it works']] as const;

export function useUnread() {
  const { user } = useAuth();
  const { side } = useSide();
  return useQuery({ queryKey: ['unread', side], queryFn: () => api<{ notifications: number; messages: number }>(`/notifications/unread?as=${side}`), enabled: !!user, refetchInterval: 30_000 }).data;
}

export function Header() {
  const { user, ready, isOwner, isAdmin, signOut } = useAuth();
  const { side, base } = useSide();
  const lending = side === 'owner';
  const path = usePathname();
  const router = useRouter();
  const unread = useUnread();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setOpen(false); setMenu(false); }, [path]);
  useEffect(() => {
    const away = (e: Event) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenu(false); setOpen(false); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, []);

  const personal: [string, string, React.ElementType][] = isAdmin ? [['/admin', 'Admin dashboard', Shield]] : [[base, lending ? 'Dashboard' : 'My rentals', LayoutDashboard]];
  personal.push([`${base}/messages`, 'Messages', MessageSquare], [`${base}/profile`, 'Profile', User]);
  // One quiet link leads across. Nothing else from the other side appears here.
  const across: [string, string] | null = lending ? ['/', 'Go to rental site'] : isAdmin ? null : [isOwner ? '/owner' : '/become-owner', isOwner ? 'Owner dashboard' : 'For owners'];
  const nav = lending ? [] : NAV;
  const leave = async () => { await signOut(); router.push(lending ? '/owner/login' : '/'); };
  const here = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur-sm">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-lg focus:bg-pine focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
      <div className="wrap flex h-16 items-center gap-6 lg:h-[72px]">
        <Link href={lending ? '/owner' : '/'} aria-label={lending ? 'Owner home' : 'Rently home'} className="flex items-center gap-2.5"><Logo />{lending && <span className="rounded-full bg-sun px-2.5 py-0.5 text-[13px] font-semibold text-ink">Owners</span>}</Link>
        {!!nav.length && <nav className="hidden gap-1 lg:flex" aria-label="Main">
          {nav.map(([href, text]) => <Link key={href} href={href} aria-current={here(href) ? 'page' : undefined} className={cx('rounded-lg px-3 py-2 text-[15px] font-medium transition hover:bg-mist hover:text-ink', here(href) && 'text-pine')}>{text}</Link>)}
        </nav>}
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          {across && <Link href={across[0]} className={cx('hidden rounded-lg px-3 py-2 text-[15px] font-medium hover:bg-mist hover:text-ink', lending ? 'sm:block' : 'lg:block')}>{across[1]}</Link>}
          {user ? (
            <>
              <Link href={`${base}/notifications`} className="relative rounded-xl p-2.5 hover:bg-mist" aria-label={`Notifications${unread?.notifications ? `, ${unread.notifications} unread` : ''}`}>
                <Bell size={20} className="text-ink" />{!!unread?.notifications && <span className="tnum absolute top-1 right-0.5 min-w-4.5 rounded-full bg-rust px-1 text-center text-[11px] leading-4.5 font-bold text-white">{Math.min(99, unread.notifications)}</span>}
              </Link>
              <div className="relative" ref={menuRef}>
                <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-haspopup="true" className="flex items-center gap-1.5 rounded-xl p-1 hover:bg-mist"><Avatar name={user.name} src={user.avatarUrl} size={34} /><span className="sr-only">Account menu for {user.name}</span><ChevronDown size={16} aria-hidden /></button>
                {menu && (
                  <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-line bg-white p-2 shadow-pop">
                    <p className="truncate px-3 pt-2 font-semibold text-ink">{user.name}</p><p className="truncate border-b border-line px-3 pb-3 text-[13px] text-muted">{user.email}</p>
                    <div className="pt-2">{personal.map(([href, text, Icon]) => <Link key={href} href={href} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-mist"><Icon size={17} aria-hidden />{text}</Link>)}
                      <button type="button" onClick={leave} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-mist"><LogOut size={17} aria-hidden />Sign out</button></div>
                  </div>
                )}
              </div>
            </>
          ) : !lending && <Link href="/login" className={cx('btn-primary', !ready && 'invisible')}>Sign in</Link>}
          <button type="button" className="rounded-xl p-2.5 hover:bg-mist lg:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="mobile-nav" aria-label="Menu">{open ? <X size={22} /> : <Menu size={22} />}</button>
        </div>
      </div>
      {open && (
        <nav id="mobile-nav" className="border-t border-line bg-white px-4 py-3 lg:hidden" aria-label="Mobile">
          {[...nav, ...(across ? [across] : [])].map(([href, text]) => <Link key={href} href={href} className="block rounded-lg px-3 py-3 font-medium text-ink hover:bg-mist">{text}</Link>)}
        </nav>
      )}
    </header>
  );
}
