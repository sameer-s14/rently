'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { CheckCircle2, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { Button, ErrorNotice, Notice, SimulatedNote, Skeleton, useAction } from '@/components/ui';
import { api, post } from '@/lib/api';
import { RequireAuth } from '@/lib/auth';
import { fmtTime, inr } from '@/lib/format';

function Pay() {
  const { id } = useParams<{ id: string }>();
  const purpose = useSearchParams().get('purpose') === 'EXTENSION' ? 'EXTENSION' : 'BOOKING';
  const cache = useQueryClient();
  const { run, busy, error } = useAction();
  const [result, setResult] = useState<any>(null);
  const { data: b, error: failed, refetch } = useQuery({ queryKey: ['booking', id], queryFn: () => api(`/bookings/${id}`) });
  if (failed) return <ErrorNotice error={failed} retry={() => refetch()} />;
  if (!b) return <Skeleton />;
  const extending = purpose === 'EXTENSION';
  const amount = extending ? b.extension?.total : b.charges.total;
  const payable = extending ? b.extension?.status === 'APPROVED' : ['ACCEPTED', 'PAYMENT_PENDING', 'PAYMENT_FAILED'].includes(b.status);
  const pay = (outcome: 'success' | 'failure') => run(outcome, async () => {
    const p = await post('/payments', { booking: id, purpose });
    setResult(await post(`/payments/${p._id}/simulate`, { outcome }));
    await cache.invalidateQueries();
  });
  const home = <Link href={`/bookings/${id}`} className="btn-ghost">Back to booking</Link>;

  if (result) {
    const ok = result.status === 'SUCCESS';
    return (
      <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="card p-8 text-center shadow-card" role="status">
        {ok ? <CheckCircle2 size={56} className="mx-auto text-pine" aria-hidden /> : <XCircle size={56} className="mx-auto text-rust" aria-hidden />}
        <h1 className="mt-4 text-3xl font-bold">{ok ? 'Payment successful' : 'Payment failed'}</h1>
        <p className="mt-2">{ok ? (extending ? 'Your rental is extended.' : 'Next, sign the rental agreement with the owner.') : `${result.failureReason}. Nothing was charged, and your dates are still held.`}</p>
        <dl className="tnum mx-auto mt-6 max-w-sm space-y-2 rounded-xl bg-mist p-4 text-sm">{[['Reference', result.reference], ['Amount', inr(result.amount)], ['Time', fmtTime(result.paidAt ?? result.updatedAt)], ['Type', 'Simulated']].map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt>{k}</dt><dd className="font-medium text-ink">{v}</dd></div>)}</dl>
        <div className="mt-7 flex flex-wrap justify-center gap-3">{ok ? <Link href={`/bookings/${id}`} className="btn-primary">{extending ? 'Back to booking' : 'Sign the agreement'}</Link> : <><Button onClick={() => setResult(null)}>Try again</Button>{home}</>}</div>
      </motion.div>
    );
  }
  if (b.party !== 'renter' || !payable) return <div className="space-y-5"><Notice title="Nothing to pay here">{b.party !== 'renter' ? 'Only the renter can pay for this booking.' : 'This booking is already paid or no longer open for payment.'}</Notice>{home}</div>;
  return (
    <div className="card p-7 shadow-card sm:p-9">
      <h1 className="text-3xl font-bold">{extending ? 'Pay for your extension' : 'Pay for your booking'}</h1><p className="mt-1">{b.product.name}</p>
      <p className="tnum mt-7 font-display text-5xl font-bold text-ink">{inr(amount)}</p>
      {!extending && <p className="mt-2 text-sm">Includes a refundable deposit of {inr(b.charges.deposit)}.{b.paymentDueAt && ` Pay by ${fmtTime(b.paymentDueAt)}.`}</p>}
      <div className="mt-7 space-y-4"><SimulatedNote>This is a simulated payment. Choose how it should end. No card is needed and no money moves.</SimulatedNote>{error && <Notice tone="bad">{error.message}</Notice>}
        <div className="grid gap-3 sm:grid-cols-2"><Button className="btn-primary" busy={busy === 'success'} disabled={!!busy} onClick={() => pay('success')}>Simulate success</Button><Button className="btn-danger" busy={busy === 'failure'} disabled={!!busy} onClick={() => pay('failure')}>Simulate failure</Button></div>{home}</div>
    </div>
  );
}
export default function PayPage() { return <div className="wrap max-w-2xl pt-12"><Suspense><RequireAuth><Pay /></RequireAuth></Suspense></div>; }
