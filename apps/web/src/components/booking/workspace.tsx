'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookingStatus as B } from '@rently/shared';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { AgreementCard } from '@/components/booking/agreement';
import { Chat } from '@/components/booking/chat';
import { DisputeView } from '@/components/booking/dispute';
import { NextStep } from '@/components/booking/next-step';
import { ReportView } from '@/components/booking/reports';
import { PriceLines } from '@/components/booking-panel';
import { Avatar, Badge, ErrorNotice, Img, Rating, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { useSide } from '@/lib/auth';
import { cx, fmtRange, fmtTime, inr, label } from '@/lib/format';

const STAGES: [string, B[]][] = [['Request', [B.REQUESTED]], ['Payment', [B.ACCEPTED, B.PAYMENT_PENDING, B.PAYMENT_FAILED]], ['Agreement', [B.PAYMENT_SUCCESS, B.AGREEMENT_PENDING]], ['Handover', [B.READY_FOR_HANDOVER]], ['Rental', [B.ACTIVE, B.OVERDUE]], ['Return', [B.RETURN_REQUESTED, B.UNDER_INSPECTION, B.DISPUTED]], ['Complete', [B.COMPLETED]]];
const Panel = ({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) => <section id={id} className="card p-6"><h2 className="mb-4 text-lg font-semibold">{title}</h2>{children}</section>;

/** The same booking, opened from the renter's side or the owner's. */
export function Workspace() {
  const { id } = useParams<{ id: string }>();
  const cache = useQueryClient();
  const { data: b, error, refetch } = useQuery({ queryKey: ['booking', id], queryFn: () => api(`/bookings/${id}`), refetchInterval: 20_000 });
  const router = useRouter();
  const { side } = useSide();
  // Each party has one address for a booking. Anyone arriving at the other one is moved across.
  const wrong = !!b && (b.party === 'owner') !== (side === 'owner');
  useEffect(() => { if (wrong) router.replace(`${b.party === 'owner' ? '/owner' : ''}/bookings/${id}${window.location.hash}`); }, [wrong, b?.party, id, router]);
  if (error && !b) return <ErrorNotice error={error} retry={() => refetch()} />;
  if (!b || wrong) return <Skeleton rows={6} />;
  const reload = () => void cache.invalidateQueries();
  const stage = STAGES.findIndex(([, s]) => s.includes(b.status));
  const other = b.party === 'owner' ? [b.renter] : b.party === 'renter' ? [b.owner] : [b.owner, b.renter];
  const back = b.party === 'admin' ? '/admin/bookings' : b.party === 'owner' ? '/owner/bookings' : '/dashboard/bookings';
  return (
    <>
      <Link href={back} className="link inline-block py-1 text-sm">All bookings</Link>
      <div className="mt-4 flex flex-wrap items-center gap-5"><div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl"><Img src={b.product.images[0]?.url} alt="" sizes="100px" width={200} /></div><div className="min-w-0 flex-1 basis-64"><h1 className="text-2xl font-bold sm:text-3xl">{b.product.name}</h1><p className="mt-1">{fmtRange(b.startDate, b.endDate)}{b.unit === 'HOUR' && `, ${b.hours} hours`}<span className="text-muted">, {b.reference}</span></p></div><Badge status={b.status} /></div>
      {stage >= 0 && <ol className="mt-7 grid grid-cols-7 gap-1.5" aria-label="Progress">{STAGES.map(([name], i) => <li key={name} aria-current={i === stage ? 'step' : undefined} className={cx('border-t-4 pt-2 text-[13px]', i < stage ? 'border-pine text-pine' : i === stage ? 'border-sun font-semibold text-ink' : 'border-line text-muted')}><span className={cx(i !== stage && 'hidden sm:inline')}>{name}</span></li>)}</ol>}
      <div className="mt-7 grid gap-7 lg:grid-cols-[1fr_350px]">
        <div className="min-w-0 space-y-6">
          <NextStep b={b} reload={reload} />
          {b.dispute && <Panel title="Dispute" id="dispute"><DisputeView d={b.dispute} evidence={b.evidence} reload={reload} /></Panel>}
          {!!b.reports.length && <Panel title="Condition reports"><div className="space-y-8 divide-y divide-line [&>*+*]:pt-7">{[...b.reports].sort((x, y) => (x.phase === 'BEFORE' ? -1 : 1)).map((r: any) => <ReportView key={r._id} r={r} evidence={b.evidence} />)}</div></Panel>}
          {b.agreement && b.status !== B.AGREEMENT_PENDING && <Panel title="Rental agreement"><p className="mb-4 flex flex-wrap items-center gap-3 text-sm"><Badge status={b.agreement.status} />{b.agreement.reference}</p><AgreementCard id={b.agreement._id} /></Panel>}
          <Panel title="Messages" id="messages"><Chat booking={b._id} readOnly={b.party === 'admin'} /></Panel>
          {!!b.reviews.length && <Panel title="Reviews"><ul className="space-y-5">{b.reviews.map((r: any) => <li key={r._id}><div className="flex justify-between"><p className="font-semibold text-ink">{r.author.name}</p><Rating value={r.overall} count={1} className="[&>span:last-child]:hidden" /></div><p className="mt-1">{r.comment}</p></li>)}</ul></Panel>}
        </div>
        <aside className="space-y-6">
          {other.map((u: any) => <Panel key={u._id} title={u._id === b.owner._id ? 'Owner' : 'Renter'}><div className="flex items-center gap-3.5"><Avatar name={u.name} src={u.avatarUrl} size={48} /><div className="min-w-0"><p className="font-semibold text-ink">{u._id === b.owner._id ? <Link href={`/owners/${u._id}`} className="hover:underline">{u.name}</Link> : u.name}</p><Rating value={u._id === b.owner._id ? u.ownerRating : u.renterRating} count={u._id === b.owner._id ? u.ownerRatingCount : u.renterRatingCount} /></div></div>{u.email ? <p className="mt-3 text-sm break-all">{u.email}{u.phone && <><br />{u.phone}</>}</p> : <p className="mt-3 text-[13px] text-muted">Contact details are shared after payment.</p>}</Panel>)}
          <Panel title="Charges"><PriceLines q={{ days: Math.round((Date.parse(b.endDate) - Date.parse(b.startDate)) / 864e5) + 1, ...b.charges }} unit={b.unit} hours={b.hours} />
            {b.deposit && <div className="mt-5 border-t border-line pt-4 text-sm"><p className="flex items-center justify-between"><span className="font-medium text-ink">Deposit</span><Badge status={b.deposit.status} /></p>{b.deposit.settledAt && <p className="tnum mt-2">{inr(b.deposit.released)} returned{!!b.deposit.deducted && `, ${inr(b.deposit.deducted)} deducted`}. {b.deposit.reason}</p>}</div>}
            {!!b.payments.length && <ul className="mt-5 space-y-3 border-t border-line pt-4 text-sm">{b.payments.map((p: any) => <li key={p._id}><p className="flex items-center justify-between gap-2"><span className="tnum font-medium text-ink">{inr(p.amount)}</span><Badge status={p.status} /></p><p className="text-[13px] text-muted">{p.reference}{p.purpose === 'EXTENSION' && ', extension'}{!!p.refundedAmount && `, ${inr(p.refundedAmount)} refunded`}</p></li>)}</ul>}
            <p className="mt-4 text-[13px] text-muted">All payments are simulated.</p></Panel>
          <Panel title="Handover">{b.fulfilment === 'DELIVERY' ? <p className="text-[15px]">Delivery to {b.deliveryAddress}</p> : <p className="text-[15px]">Pick up in {[b.product.area, b.product.city].filter(Boolean).join(', ')}</p>}{b.product.terms && <p className="mt-3 text-sm text-muted">{b.product.terms}</p>}</Panel>
          <Panel title="History"><ol className="space-y-3.5 border-l-2 border-line pl-4">{[...b.timeline].reverse().map((t: any, i: number) => <li key={i} className="text-sm"><p className="font-medium text-ink">{label(t.status)}</p>{t.note && <p>{t.note}</p>}<p className="text-[13px] text-muted">{fmtTime(t.at)}</p></li>)}</ol></Panel>
        </aside>
      </div>
    </>
  );
}
