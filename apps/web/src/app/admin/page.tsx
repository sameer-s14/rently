'use client';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Figures, MonthBars, PageHead } from '@/components/dash/shell';
import { ErrorNotice, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { inr, label, plural } from '@/lib/format';

export default function AdminOverview() {
  const { data: d, error } = useQuery({ queryKey: ['admin', 'overview'], queryFn: () => api('/admin/overview') });
  if (error) return <ErrorNotice error={error} />;
  if (!d) return <Skeleton />;
  const total = Object.values<number>(d.bookings).reduce((a, b) => a + b, 0);
  const queue = [[d.products.PENDING_APPROVAL ?? 0, 'listing', 'to review', '/admin/products'], [d.pendingKyc, 'identity check', 'to review', '/admin/kyc'], [d.openDisputes, 'dispute', 'open', '/admin/disputes'], [d.reportedReviews, 'reported review', 'to moderate', '/admin/reviews']].filter(([n]) => n) as [number, string, string, string][];
  return (
    <div className="space-y-10"><PageHead title="Overview" />
      <section><h2 className="mb-3 text-xl font-semibold">Waiting for you</h2>{queue.length ? <ul className="divide-y divide-line border-y border-line">{queue.map(([n, what, state, href]) => <li key={href}><Link href={href} className="flex min-h-14 items-center justify-between gap-4 px-2 hover:bg-mist"><span className="text-ink"><span className="tnum font-semibold">{plural(n, what)}</span> {state}</span><span className="font-medium text-pine">Review</span></Link></li>)}</ul> : <p>Everything is reviewed.</p>}</section>
      <Figures items={[['Users', d.users, '/admin/users'], ['Live listings', d.products.APPROVED ?? 0, '/admin/products'], ['Bookings', total, '/admin/bookings'], ['Out on rent', (d.bookings.ACTIVE ?? 0) + (d.bookings.OVERDUE ?? 0), '/admin/bookings'], ['Payments, less refunds', inr(d.volume), '/admin/payments'], ['Service fees', inr(d.fees), '/admin/payments'], ['Deposits held', inr(d.held), '/admin/deposits'], ['Overdue', d.bookings.OVERDUE ?? 0, '/admin/bookings']]} />
      <p className="!mt-3 text-[13px] text-muted">All money figures are simulated.</p>
      <MonthBars data={d.trend} title="Paid rental value by month" />
      <section className="card p-6"><h2 className="mb-4 text-lg font-semibold">Bookings by status</h2><ul className="space-y-2.5">{Object.entries<number>(d.bookings).sort((a, b) => b[1] - a[1]).map(([s, n]) => <li key={s} className="grid grid-cols-[150px_1fr_34px] items-center gap-3 text-sm"><span>{label(s)}</span><span className="h-2.5 rounded-full bg-mist"><span className="block h-full rounded-full bg-pine" style={{ width: `${Math.max(2, (n / total) * 100)}%` }} /></span><span className="tnum text-right font-medium text-ink">{n}</span></li>)}</ul></section></div>
  );
}
