'use client';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { PriceLines } from '@/components/booking-panel';
import { Button, ErrorNotice, Field, Img, Notice, SimulatedNote, Skeleton, useAction } from '@/components/ui';
import { api, post } from '@/lib/api';
import { RequireAuth, useAuth } from '@/lib/auth';
import { fmtRange } from '@/lib/format';

function Checkout() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const { run, busy, error } = useAction();
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [requestKey] = useState(() => crypto.randomUUID());
  const start = params.get('start') ?? '', end = params.get('end') ?? '', fulfilment = params.get('fulfilment') ?? 'PICKUP', unit = params.get('unit') ?? 'DAY';
  const hours = params.get('hours') ? Number(params.get('hours')) : undefined;
  const terms = { product: id, startDate: start, endDate: end, fulfilment, unit, ...(unit === 'HOUR' && { hours }) };
  const product = useQuery({ queryKey: ['product', id], queryFn: () => api(`/products/${id}`) });
  const quote = useQuery({ queryKey: ['quote', 'checkout', terms], queryFn: () => post('/bookings/quote', terms), retry: false });
  const back = `/products/${id}?${params}#book`;
  if (product.error) return <ErrorNotice error={product.error} retry={() => product.refetch()} />;
  if (!product.data || (!quote.data && !quote.error)) return <Skeleton rows={5} />;
  const p = product.data;
  const here = encodeURIComponent(`/book/${id}?${params}`);
  const needs = user!.kycStatus !== 'VERIFIED' ? 'STANDARD' : p.requiresEnhancedKyc && user!.kycLevel !== 'ENHANCED' ? 'ENHANCED' : null;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void run('book', async () => { const b = await post('/bookings', { ...terms, requestKey, ...(note && { note }), ...(address && { deliveryAddress: address }) }); router.replace(`/bookings/${b._id}`); }, 'Request sent to the owner');
  };
  return (
    <form onSubmit={submit} className="grid gap-10 lg:grid-cols-[1fr_390px]">
      <div className="space-y-7">
        <div className="flex gap-5"><div className="relative h-28 w-36 shrink-0 overflow-hidden rounded-2xl"><Img src={p.images[0]?.url} alt="" sizes="150px" width={300} /></div><div><h2 className="text-xl font-semibold">{p.name}</h2><p className="mt-1">From {p.owner.name}, {p.city}</p><p className="mt-2 font-medium text-ink">{fmtRange(start, end)}{unit === 'HOUR' && `, ${hours} hours`}</p><Link href={back} className="link inline-block py-1 text-sm">Change dates</Link></div></div>
        {needs && <Notice tone="warn" title={needs === 'ENHANCED' ? 'This item needs enhanced verification' : user!.kycStatus === 'PENDING' ? 'Your identity check is in review' : 'Verify your identity first'} action={<Link href={`/dashboard/kyc?${needs === 'ENHANCED' ? 'level=ENHANCED&' : ''}next=${here}`} className="btn-primary btn-sm">{user!.kycStatus === 'PENDING' ? 'See status' : 'Verify now'}</Link>}>You only do this once, and we will keep these dates in the link.</Notice>}
        {fulfilment === 'DELIVERY' ? <Field label="Delivery address" hint="Shared with the owner for this booking only">{(f) => <textarea {...f} required minLength={8} maxLength={300} rows={3} className="field" value={address} onChange={(e) => setAddress(e.target.value)} />}</Field> : <Notice>Pick up in {p.area ? `${p.area}, ` : ''}{p.city}. You can agree the exact spot in messages.</Notice>}
        <Field label="Note to the owner" optional hint="Say what you need it for. Owners accept more often when they know.">{(f) => <textarea {...f} maxLength={500} rows={3} className="field" value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      </div>
      <aside className="card h-fit p-6 shadow-card"><h2 className="mb-4 text-lg font-semibold">Your price</h2>
        {quote.data ? <PriceLines q={quote.data} unit={unit} hours={hours} /> : <Notice tone="bad" action={<Link href={back} className="btn-ghost btn-sm">Choose again</Link>}>{(quote.error as Error).message}</Notice>}
        <div className="mt-5 space-y-3">{error && <Notice tone="bad">{error.message}</Notice>}<Button type="submit" className="btn-sun w-full text-base" busy={!!busy} disabled={!quote.data || !!needs}>Send request</Button><p className="text-center text-[13px] text-muted">Nothing to pay until {p.owner.name.split(' ')[0]} accepts.</p><SimulatedNote /></div>
      </aside>
    </form>
  );
}
export default function BookPage() {
  return <div className="wrap max-w-6xl pt-10"><h1 className="mb-8 text-3xl font-bold sm:text-4xl">Review your request</h1><Suspense><RequireAuth><Checkout /></RequireAuth></Suspense></div>;
}
