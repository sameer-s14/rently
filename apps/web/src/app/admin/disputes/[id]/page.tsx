'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { EvidenceGrid, ReportView } from '@/components/booking/reports';
import { PageHead } from '@/components/dash/shell';
import { Badge, Button, ErrorNotice, Field, Notice, Skeleton, useAction } from '@/components/ui';
import { api, post } from '@/lib/api';
import { fmtTime, inr, label } from '@/lib/format';

export default function DisputeReview() {
  const { id } = useParams<{ id: string }>();
  const cache = useQueryClient();
  const { data: d, error: failed } = useQuery({ queryKey: ['dispute', id], queryFn: () => api(`/disputes/${id}`) });
  const booking = useQuery({ queryKey: ['booking', d?.booking._id], queryFn: () => api(`/bookings/${d.booking._id}`), enabled: !!d });
  const { run, busy, error } = useAction();
  const [decision, setDecision] = useState('');
  const [deduction, setDeduction] = useState('0');
  if (failed) return <ErrorNotice error={failed} />;
  if (!d) return <Skeleton />;
  const open = ['OPEN', 'UNDER_REVIEW', 'WAITING_FOR_RESPONSE'].includes(d.status);
  const deposit = d.booking.charges.deposit;
  const act = (key: string, path: string, body: object, msg: string) => run(key, async () => { await post(`/disputes/${id}/${path}`, body); await cache.invalidateQueries(); }, msg);
  const resolve = (outcome: string) => act(outcome, 'resolve', { outcome, decision, ...(outcome === 'resolve' && { deduction: Number(deduction) }) }, 'Decision recorded');
  return (
    <div className="space-y-7">
      <Link href="/admin/disputes" className="link text-sm">All disputes</Link><PageHead title={label(d.type)} text={`${d.reference}, ${d.booking.product.name}`} action={<Badge status={d.status} />} />
      <div className="grid gap-5 md:grid-cols-2"><section className="card p-6"><h2 className="font-semibold">{d.raisedBy.name} says</h2><p className="mt-2 text-ink">{d.description}</p><p className="mt-3 text-[13px] text-muted">{fmtTime(d.createdAt)}</p></section><section className="card p-6"><h2 className="font-semibold">{d.against.name} says</h2><p className="mt-2 text-ink">{d.response ?? 'No response yet.'}</p>{d.respondedAt && <p className="mt-3 text-[13px] text-muted">{fmtTime(d.respondedAt)}</p>}</section></div>
      {[...(booking.data?.reports ?? [])].sort((x: any) => (x.phase === 'BEFORE' ? -1 : 1)).map((r: any) => <section key={r._id} className="card p-6"><ReportView r={r} evidence={d.evidence} /></section>)}
      <section className="card p-6"><h2 className="mb-4 text-lg font-semibold">Dispute evidence</h2>{d.evidence.some((e: any) => e.dispute) ? <EvidenceGrid items={d.evidence.filter((e: any) => e.dispute)} /> : <p>No extra files were added.</p>}</section>
      {open ? <section className="rounded-2xl bg-pine-50 p-6"><h2 className="text-lg font-semibold">Your decision</h2><p className="mt-1 text-sm">Deposit held: {inr(deposit)}. Resolving settles it and completes the booking. Rejecting sends the booking back to where it was.</p>
        <form className="mt-5 max-w-xl space-y-4" onSubmit={(e) => { e.preventDefault(); void resolve((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ?? 'resolve'); }}><Field label="Deduct for the owner (₹)" hint={`${inr(deposit - (Number(deduction) || 0))} goes back to the renter`}>{(p) => <input {...p} type="number" min={0} max={deposit} step={1} required className="field" value={deduction} onChange={(e) => setDeduction(e.target.value)} />}</Field><Field label="Explanation" hint="Both people will see this. At least 10 characters.">{(p) => <textarea {...p} required minLength={10} maxLength={2000} rows={4} className="field" value={decision} onChange={(e) => setDecision(e.target.value)} />}</Field>{error && <Notice tone="bad">{error.message}</Notice>}<div className="flex flex-wrap gap-3"><Button type="submit" value="resolve" busy={busy === 'resolve'} disabled={!!busy}>Resolve and settle</Button><Button type="submit" value="reject" className="btn-danger" busy={busy === 'reject'} disabled={!!busy}>Reject dispute</Button>{!d.response && d.status !== 'WAITING_FOR_RESPONSE' && <Button className="btn-ghost" busy={busy === 'wait'} disabled={!!busy} onClick={() => act('wait', 'status', { status: 'WAITING_FOR_RESPONSE' }, 'Response requested')}>Ask for a response</Button>}{d.status === 'OPEN' && <Button className="btn-ghost" busy={busy === 'rev'} disabled={!!busy} onClick={() => act('rev', 'status', { status: 'UNDER_REVIEW' }, 'Marked as under review')}>Mark under review</Button>}</div></form></section>
        : <Notice tone="good" title={d.deduction != null ? `${inr(d.deduction)} deducted, ${inr(deposit - d.deduction)} returned` : 'Closed without a deduction'} action={['RESOLVED', 'REJECTED'].includes(d.status) && <Button className="btn-ghost btn-sm" busy={busy === 'close'} onClick={() => act('close', 'close', {}, 'Dispute closed')}>Close dispute</Button>}>{d.decision}</Notice>}
      <section className="card p-6"><h2 className="mb-4 text-lg font-semibold">History</h2><ol className="space-y-3 border-l-2 border-line pl-4 text-sm">{d.history.map((h: any, i: number) => <li key={i}><p className="font-medium text-ink">{label(h.action)}{h.by && `, ${h.by.name}`}</p>{h.note && <p>{h.note}</p>}<p className="text-[13px] text-muted">{fmtTime(h.at)}</p></li>)}</ol><Link href={`/bookings/${d.booking._id}`} className="link mt-5 inline-block text-sm">Open the booking and messages</Link></section>
    </div>
  );
}
