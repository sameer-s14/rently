'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { inr } from '@/lib/format';
import { useUnread } from '../header';
import { cx, Img } from '../ui';

export type NavItem = [href: string, text: string, icon: React.ElementType, badge?: 'messages' | 'notifications'];

export function DashShell({ title, items, children }: { title: string; items: NavItem[]; children: React.ReactNode }) {
  const path = usePathname();
  const unread = useUnread();
  const nav = useRef<HTMLElement>(null);
  useEffect(() => { const on = nav.current?.querySelector<HTMLElement>('[aria-current]'); if (on && nav.current) nav.current.scrollLeft = on.offsetLeft - 16; }, [path]);
  const on = (href: string) => (href === items[0][0] ? path === href : path.startsWith(href));
  return (
    <div className="area"><div className="wrap grid gap-x-8 pt-6 lg:grid-cols-[230px_minmax(0,1fr)] lg:pt-10">
      <div className="min-w-0">
        <div className="lg:sticky lg:top-24">
          <p className="mb-3 font-display text-lg font-semibold text-ink">{title}</p>
          <nav ref={nav} aria-label={title} className="-mx-4 mb-7 flex gap-1 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:rounded-2xl lg:border lg:border-line lg:bg-white lg:p-2.5">
            {items.map(([href, text, Icon, badge]) => { const n = badge ? unread?.[badge] : 0; return <Link key={href} href={href} aria-current={on(href) ? 'page' : undefined} className={cx('flex min-h-10 shrink-0 items-center gap-2.5 rounded-lg px-3 text-[15px] font-medium transition', on(href) ? 'bg-pine text-white' : 'hover:bg-mist hover:text-ink')}><Icon size={17} aria-hidden />{text}{!!n && <span className="tnum ml-auto rounded-full bg-rust px-1.5 text-xs font-bold text-white">{n}</span>}</Link>; })}
          </nav>
        </div>
      </div>
      <div className="min-w-0">{children}</div>
    </div></div>
  );
}
export const PageHead = ({ title, text, action }: { title: string; text?: string; action?: React.ReactNode }) => <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-bold">{title}</h1>{text && <p className="mt-1.5 max-w-2xl">{text}</p>}</div>{action}</div>;

/** Greets by name and says what needs doing, in place of a bare title. */
export const Welcome = ({ name, text, photo, action }: { name: string; text: string; photo: string; action: React.ReactNode }) => (
  <section className="on-dark grid overflow-hidden rounded-3xl bg-pine sm:grid-cols-[1fr_38%]">
    <div className="p-7 sm:p-9"><h1 className="text-3xl font-bold text-white sm:text-4xl">Hello, {name.split(' ')[0]}</h1><p className="mt-2 text-lg text-white/85">{text}</p><div className="mt-6">{action}</div></div>
    <div className="relative hidden sm:block"><Img src={photo} alt="" sizes="360px" priority /></div>
  </section>
);

const TINTS = ['bg-sun-100 text-ink', 'bg-pine-100 text-pine', 'bg-sky-50 text-sky', 'bg-rust-50 text-rust'];
export const Figures = ({ items }: { items: [label: string, value: string | number, href?: string, icon?: React.ElementType][] }) => (
  <dl className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{items.map(([k, v, href, Icon], i) => <div key={k} className="card relative flex flex-col p-4 transition has-[a:hover]:-translate-y-0.5 has-[a:hover]:border-pine/30 sm:p-5">{Icon && <span className={cx('mb-4 flex h-10 w-10 items-center justify-center rounded-xl', TINTS[i % TINTS.length])}><Icon size={20} aria-hidden /></span>}<dt className="text-sm">{href ? <Link href={href} className="after:absolute after:inset-0">{k}</Link> : k}</dt><dd className="tnum mt-1 font-display text-2xl font-bold text-ink sm:text-[28px]">{v}</dd></div>)}</dl>
);

export function MonthBars({ data, title }: { data: { month: string; value: number }[]; title: string }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  const name = (m: string) => new Date(`${m}-01`).toLocaleDateString('en-IN', { timeZone: 'UTC', month: 'short' });
  return (
    <figure className="card p-6"><figcaption className="mb-6 font-display text-lg font-semibold text-ink">{title}</figcaption>
      <ol className="flex h-52 items-end gap-3 sm:gap-6">{data.map((d) => <li key={d.month} className="flex h-full flex-1 flex-col items-center justify-end gap-2"><span className="tnum text-xs font-medium text-ink sm:text-sm">{d.value ? inr(d.value) : '₹0'}</span><span className="w-full max-w-16 rounded-t-xl bg-linear-to-t from-pine to-pine-700" style={{ height: `${Math.max(d.value ? 3 : 1, (d.value / max) * 72)}%` }} aria-hidden /><span className="text-[13px] text-muted">{name(d.month)}</span></li>)}</ol></figure>
  );
}
