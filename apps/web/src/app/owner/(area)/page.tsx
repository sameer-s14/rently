'use client';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { BookingList } from '@/components/dash/list';
import { Figures, PageHead } from '@/components/dash/shell';
import { ErrorNotice, Notice, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { inr } from '@/lib/format';

const TODO = 'status=REQUESTED,PAYMENT_SUCCESS,AGREEMENT_PENDING,READY_FOR_HANDOVER,RETURN_REQUESTED,DISPUTED';
export default function OwnerOverview() {
  const { user } = useAuth();
  const { data: d, error } = useQuery({ queryKey: ['dash', 'owner'], queryFn: () => api('/dashboard/owner') });
  if (error) return <ErrorNotice error={error} />;
  if (!d) return <Skeleton />;
  const n = (...s: string[]) => s.reduce((a, k) => a + (d.bookings[k] ?? 0), 0);
  return (
    <div className="space-y-10">
      <PageHead title={`Hello, ${user!.name.split(' ')[0]}`} action={<Link href="/owner/products/new" className="btn-primary">Add an item</Link>} />
      {user!.kycStatus !== 'VERIFIED' && <Notice tone="warn" title="Verify your identity to publish your items" action={<Link href="/owner/profile/kyc" className="btn-ghost btn-sm">Go to identity check</Link>} />}
      <Figures items={[['New requests', n('REQUESTED'), '/owner/bookings'], ['Out on rent', n('ACTIVE', 'OVERDUE'), '/owner/bookings'], ['Live items', d.products.APPROVED ?? 0, '/owner/products'], ['Earned (simulated)', inr(d.earnings), '/owner/earnings']]} />
      <section><div className="mb-3 flex items-end justify-between"><h2 className="text-xl font-semibold">Needs your attention</h2><Link href="/owner/bookings" className="link py-1 text-sm">All bookings</Link></div><BookingList as="owner" tabs={[{ text: 'To do', query: TODO }, { text: 'Out on rent', query: 'status=ACTIVE,OVERDUE' }]} limit={6} empty="Nothing needs you right now" /></section>
    </div>
  );
}
