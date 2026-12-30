'use client';
import { useQuery } from '@tanstack/react-query';
import { Inbox, PackageOpen, Tag, Wallet } from 'lucide-react';
import Link from 'next/link';
import { BookingList } from '@/components/dash/list';
import { Figures, Welcome } from '@/components/dash/shell';
import { ErrorNotice, Notice, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { inr, plural } from '@/lib/format';

const TODO = 'status=REQUESTED,PAYMENT_SUCCESS,AGREEMENT_PENDING,READY_FOR_HANDOVER,RETURN_REQUESTED,DISPUTED';
export default function OwnerOverview() {
  const { user } = useAuth();
  const { data: d, error } = useQuery({ queryKey: ['dash', 'owner'], queryFn: () => api('/dashboard/owner') });
  if (error) return <ErrorNotice error={error} />;
  if (!d) return <Skeleton />;
  const n = (...s: string[]) => s.reduce((a, k) => a + (d.bookings[k] ?? 0), 0);
  return (
    <div className="space-y-8">
      <Welcome name={user!.name} photo="/products/nikon-d750.jpg" text={n('REQUESTED') ? `${plural(n('REQUESTED'), 'request')} waiting for your answer.` : 'No requests are waiting. You are all caught up.'} action={<Link href="/owner/products/new" className="btn-sun">Add an item</Link>} />
      {user!.kycStatus !== 'VERIFIED' && <Notice tone="warn" title="Verify your identity to publish your items" action={<Link href="/owner/profile/kyc" className="btn-ghost btn-sm">Go to identity check</Link>} />}
      <Figures items={[['New requests', n('REQUESTED'), '/owner/bookings', Inbox], ['Out on rent', n('ACTIVE', 'OVERDUE'), '/owner/bookings', PackageOpen], ['Live items', d.products.APPROVED ?? 0, '/owner/products', Tag], ['Earned (simulated)', inr(d.earnings), '/owner/earnings', Wallet]]} />
      <section><div className="mb-3 flex items-end justify-between"><h2 className="text-xl font-semibold">Needs your attention</h2><Link href="/owner/bookings" className="link py-1 text-sm">All bookings</Link></div><BookingList as="owner" tabs={[{ text: 'To do', query: TODO }, { text: 'Out on rent', query: 'status=ACTIVE,OVERDUE' }]} limit={6} empty="Nothing needs you right now" /></section>
    </div>
  );
}
