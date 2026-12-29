'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useAuth } from '@/lib/auth';
import { inr } from '@/lib/format';
import { useUnread } from '../header';
import { cx } from '../ui';

export type NavItem = [href: string, text: string, icon: React.ElementType, badge?: 'messages' | 'notifications'];

export function DashShell({ title, items, children }: { title: string; items: NavItem[]; children: React.ReactNode }) {
  const path = usePathname();
  const { isOwner, isAdmin } = useAuth();
  const unread = useUnread();
  const nav = useRef<HTMLElement>(null);
  useEffect(() => { const on = nav.current?.querySelector<HTMLElement>('[aria-current]'); if (on && nav.current) nav.current.scrollLeft = on.offsetLeft - 16; }, [path]);
  const on = (href: string) => (href === items[0][0] ? path === href : path.startsWith(href));
  return (
    <div className="wrap grid gap-x-10 pt-6 lg:grid-cols-[230px_minmax(0,1fr)] lg:pt-10">
      <div className="min-w-0">
        <div className="lg:sticky lg:top-24">
          <p className="mb-3 font-display text-lg font-semibold text-ink">{title}</p>
          {isOwner && !isAdmin && <div className="mb-4 flex rounded-xl bg-mist p-1 text-sm font-semibold">{[['/dashboard', 'Renting'], ['/owner', 'Lending']].map(([h, t]) => <Link key={h} href={h} aria-current={path.startsWith(h) ? 'true' : undefined} className={cx('flex-1 rounded-lg py-2 text-center', path.startsWith(h) ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink')}>{t}</Link>)}</div>}
          <nav ref={nav} aria-label={title} className="-mx-4 mb-7 flex gap-1 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:px-0">
            {items.map(([href, text, Icon, badge]) => { const n = badge ? unread?.[badge] : 0; return <Link key={href} href={href} aria-current={on(href) ? 'page' : undefined} className={cx('flex min-h-10 shrink-0 items-center gap-2.5 rounded-lg px-3 text-[15px] font-medium transition', on(href) ? 'bg-pine-50 text-pine' : 'hover:bg-mist hover:text-ink')}><Icon size={17} aria-hidden />{text}{!!n && <span className="tnum ml-auto rounded-full bg-rust px-1.5 text-xs font-bold text-white">{n}</span>}</Link>; })}
          </nav>
        </div>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
export const PageHead = ({ title, text, action }: { title: string; text?: string; action?: React.ReactNode }) => <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-bold">{title}</h1>{text && <p className="mt-1.5 max-w-2xl">{text}</p>}</div>{action}</div>;

/** A row of figures divided by rules, not a wall of boxes. */
export const Figures = ({ items }: { items: [label: string, value: string | number, href?: string][] }) => (
  <dl className="card grid grid-cols-2 overflow-hidden lg:grid-cols-4">{items.map(([k, v, href]) => <div key={k} className="relative -mr-px -mb-px border-r border-b border-line p-5 transition has-[a:hover]:bg-mist"><dt className="text-sm">{href ? <Link href={href} className="after:absolute after:inset-0">{k}</Link> : k}</dt><dd className="tnum mt-1 font-display text-2xl font-bold text-ink sm:text-[28px]">{v}</dd></div>)}</dl>
);

export function MonthBars({ data, title }: { data: { month: string; value: number }[]; title: string }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  const name = (m: string) => new Date(`${m}-01`).toLocaleDateString('en-IN', { timeZone: 'UTC', month: 'short' });
  return (
    <figure className="card p-6"><figcaption className="mb-6 font-display text-lg font-semibold text-ink">{title}</figcaption>
      <ol className="flex h-52 items-end gap-3 sm:gap-6">{data.map((d) => <li key={d.month} className="flex h-full flex-1 flex-col items-center justify-end gap-2"><span className="tnum text-xs font-medium text-ink sm:text-sm">{d.value ? inr(d.value) : '₹0'}</span><span className="w-full max-w-16 rounded-t-md bg-pine" style={{ height: `${Math.max(d.value ? 3 : 1, (d.value / max) * 72)}%` }} aria-hidden /><span className="text-[13px] text-muted">{name(d.month)}</span></li>)}</ol></figure>
  );
}
