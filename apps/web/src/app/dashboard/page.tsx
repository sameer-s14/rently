'use client';
import { useQuery } from '@tanstack/react-query';
import { Clock, PackageOpen, Vault, Wallet } from 'lucide-react';
import Link from 'next/link';
import { BookingList } from '@/components/dash/list';
import { Figures, Welcome } from '@/components/dash/shell';
import { ErrorNotice, Notice, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { inr, plural } from '@/lib/format';

export default function Overview() {
  const { user } = useAuth();
  const { data: d, error } = useQuery({ queryKey: ['dash', 'renter'], queryFn: () => api('/dashboard/renter') });
  if (error) return <ErrorNotice error={error} />;
  if (!d) return <Skeleton />;
  const n = (...s: string[]) => s.reduce((a, k) => a + (d.bookings[k] ?? 0), 0);
  const to = '/dashboard/bookings';
  const yours = n('ACCEPTED', 'PAYMENT_PENDING', 'PAYMENT_FAILED', 'AGREEMENT_PENDING', 'READY_FOR_HANDOVER', 'OVERDUE', 'UNDER_INSPECTION');
  return (
    <div className="space-y-8">
      <Welcome name={user!.name} photo="/products/tent.jpg" text={yours ? `${plural(yours, 'booking')} waiting for you.` : 'Nothing is waiting for you. Time to plan the next one?'} action={<Link href="/explore" className="btn-sun">Find something to rent</Link>} />
      {user!.kycStatus !== 'VERIFIED' && <Notice tone="warn" title={user!.kycStatus === 'PENDING' ? 'Your identity check is in review' : 'Verify your identity to start booking'} action={<Link href="/dashboard/kyc" className="btn-ghost btn-sm">{user!.kycStatus === 'PENDING' ? 'See status' : 'Verify now'}</Link>} />}
      <Figures items={[['Waiting on owners', n('REQUESTED'), to, Clock], ['Active rentals', n('ACTIVE', 'OVERDUE'), to, PackageOpen], ['Spent on rentals', inr(d.spent), '/dashboard/payments', Wallet], ['Deposits held', inr(d.held), '/dashboard/payments', Vault]]} />
      <section><div className="mb-3 flex items-end justify-between"><h2 className="text-xl font-semibold">Recent bookings</h2><Link href={to} className="link py-1 text-sm">See all</Link></div><BookingList as="renter" limit={6} empty="No bookings yet" action={<Link href="/explore" className="btn-primary">Explore products</Link>} /></section>
      <p className="flex flex-wrap gap-x-6 gap-y-1 text-[15px]"><span className="py-1">Your records:</span>{[['agreements', 'Agreements'], ['evidence', 'Condition photos'], ['reviews', 'Reviews']].map(([k, t]) => <Link key={k} href={`/dashboard/${k}`} className="link py-1">{t}</Link>)}</p>
    </div>
  );
}
