'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, mediaUrl, post } from '@/lib/api';
import { fmtDate, fmtRange, fmtTime, inr, label } from '@/lib/format';
import { Preview } from '../uploader';
import { Badge, Button, Empty, ErrorNotice, Field, Modal, Notice, Rating, Skeleton, useAction } from '../ui';
import { bookingCell, EvidenceSection } from './common';
import { type Column, PagedTable, Tabs } from './list';
import { PageHead } from './shell';

const tabs = (all: string, ...s: string[]) => [{ text: all, query: '' }, ...s.map((x) => ({ text: label(x), query: `status=${x}` }))];
const strong = (v: React.ReactNode) => <span className="font-semibold text-ink">{v}</span>;

/** One dialog for every action that may need a written reason. */
function useDecision() {
  const cache = useQueryClient();
  const { run, busy, error } = useAction();
  const [ask, setAsk] = useState<{ title: string; action: string; needsReason?: boolean; amount?: number; danger?: boolean; done: string; work: (reason: string, amount: number) => Promise<unknown> } | null>(null);
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('0');
  const go = (work: () => Promise<unknown>, done: string) => run('x', async () => { await work(); await cache.invalidateQueries(); }, done);
  const dialog = (
    <Modal open={!!ask} onClose={() => setAsk(null)} title={ask?.title ?? ''}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (ask && (await go(() => ask.work(reason.trim(), Number(amount)), ask.done))) setAsk(null); }}>
        {ask?.amount != null && <Field label="Deduct for the owner (₹)" hint={`0 to ${inr(ask.amount)}. The rest returns to the renter.`}>{(p) => <input {...p} type="number" min={0} max={ask.amount} step={1} required className="field" value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>}
        {ask?.needsReason && <Field label="Reason" hint="The user will see this">{(p) => <textarea {...p} required minLength={5} maxLength={500} rows={3} className="field" value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>}
        {error && <Notice tone="bad">{error.message}</Notice>}<Button type="submit" className={ask?.danger ? 'btn-danger' : 'btn-primary'} busy={!!busy}>{ask?.action}</Button>
      </form>
    </Modal>
  );
  return { dialog, go, busy, ask: (a: NonNullable<typeof ask>) => { setReason(''); setAmount('0'); setAsk(a); } };
}

function Products() {
  const { dialog, ask, go, busy } = useDecision();
  const decide = (r: any, action: string, reason?: string) => post(`/products/${r._id}/decision`, { action, ...(reason && { reason }) });
  return <><PageHead title="Products" text="A listing is public only after you approve it." /><PagedTable path="/products/admin" caption="Products" search="Search by name" tabs={[{ text: 'To review', query: 'status=PENDING_APPROVAL' }, { text: 'All', query: '' }, ...['APPROVED', 'REJECTED', 'UNAVAILABLE', 'SUSPENDED', 'DRAFT'].map((s) => ({ text: label(s), query: `status=${s}` }))]} empty="Nothing to review" columns={[
    { head: 'Product', wide: true, cell: (r) => <Link href={`/products/${r._id}`} className="link">{r.name}</Link> }, { head: 'Owner', cell: (r) => r.owner?.name }, { head: 'Category', cell: (r) => r.category?.name }, { head: 'Daily rate', right: true, cell: (r) => inr(r.rates.daily) }, { head: 'Status', cell: (r) => <Badge status={r.status} /> },
    { head: '', right: true, cell: (r) => <div className="flex justify-end gap-2">{r.status === 'PENDING_APPROVAL' && <><Button className="btn-primary btn-sm" disabled={!!busy} onClick={() => go(() => decide(r, 'approve'), 'Listing approved')}>Approve</Button><Button className="btn-ghost btn-sm" onClick={() => ask({ title: `Reject ${r.name}?`, action: 'Reject listing', needsReason: true, danger: true, done: 'Listing rejected', work: (x) => decide(r, 'reject', x) })}>Reject</Button></>}{['APPROVED', 'UNAVAILABLE'].includes(r.status) && <Button className="btn-ghost btn-sm" onClick={() => ask({ title: `Suspend ${r.name}?`, action: 'Suspend listing', needsReason: true, danger: true, done: 'Listing suspended', work: (x) => decide(r, 'suspend', x) })}>Suspend</Button>}{r.status === 'SUSPENDED' && <Button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => go(() => decide(r, 'reinstate'), 'Listing restored')}>Restore</Button>}</div> },
  ]} />{dialog}</>;
}

function Kyc() {
  const { data, error } = useQuery({ queryKey: ['admin', 'kyc'], queryFn: () => api<any[]>('/verification') });
  const { dialog, ask, go, busy } = useDecision();
  const [tab, setTab] = useState('PENDING');
  const rows = data?.filter((v) => !tab || v.status === tab);
  const review = (v: any, approve: boolean, reason?: string) => post(`/verification/${v._id}/review`, { approve, ...(reason && { reason }) });
  return <><PageHead title="Identity checks" text="Demo verification. These files are private, and the links expire after ten minutes." /><Tabs tabs={[{ text: 'To review', query: 'PENDING' }, { text: 'Verified', query: 'VERIFIED' }, { text: 'Rejected', query: 'REJECTED' }, { text: 'All', query: '' }]} value={tab} onChange={setTab} />
    {error ? <ErrorNotice error={error} /> : !rows ? <Skeleton /> : !rows.length ? <Empty title="Nothing to review" /> : <ul className="space-y-5">{rows.map((v) => <li key={v._id} className="card p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="font-semibold text-ink">{v.fullName}</p><p className="text-sm">{v.user?.email}. Born {fmtDate(v.dateOfBirth)}.</p><p className="text-sm">{v.address}</p><p className="mt-1 text-[13px] text-muted">{label(v.level)}, {label(v.documentType)}, sent {fmtTime(v.createdAt)}</p>{v.rejectionReason && <p className="mt-1 text-sm text-rust">{v.rejectionReason}</p>}</div><Badge status={v.status} /></div>
      <ul className="mt-4 flex flex-wrap gap-3">{[['Document', v.document], ['Selfie', v.selfie], ['Address proof', v.addressProof]].filter(([, m]) => m).map(([t, m]: any) => <li key={t}><a href={mediaUrl(m.url)} target="_blank" rel="noreferrer" className="block"><span className="block h-24 w-36 overflow-hidden rounded-xl bg-mist"><Preview url={mediaUrl(m.url)} type={m.resourceType} name={t} /></span><span className="link mt-1 inline-block text-[13px]">{t}</span></a></li>)}</ul>
      {v.status === 'PENDING' && <div className="mt-5 flex gap-2"><Button className="btn-primary btn-sm" disabled={!!busy} onClick={() => go(() => review(v, true), 'User verified')}>Approve</Button><Button className="btn-ghost btn-sm" onClick={() => ask({ title: `Reject ${v.fullName}?`, action: 'Reject', needsReason: true, danger: true, done: 'Verification rejected', work: (x) => review(v, false, x) })}>Reject</Button></div>}</li>)}</ul>}{dialog}</>;
}

function UsersSection() {
  const { dialog, ask, go, busy } = useDecision();
  const set = (r: any, suspended: boolean, reason?: string) => post(`/admin/users/${r._id}/suspend`, { suspended, ...(reason && { reason }) });
  return <><PageHead title="Users" text="Suspending someone signs them out everywhere and takes their listings offline." /><PagedTable path="/admin/users" caption="Users" search="Search by name or email" tabs={[{ text: 'Everyone', query: '' }, { text: 'Owners', query: 'role=OWNER' }, { text: 'Renters', query: 'role=RENTER' }, { text: 'Admins', query: 'role=ADMIN' }]} columns={[
    { head: 'User', wide: true, cell: (r) => <>{strong(r.name)}<span className="block text-[13px] break-all text-muted">{r.email}</span></> }, { head: 'Roles', cell: (r) => r.roles.map((x: string) => label(x)).join(', ') }, { head: 'City', cell: (r) => r.city ?? 'Not set' }, { head: 'Joined', cell: (r) => fmtDate(r.createdAt) }, { head: 'Identity', cell: (r) => <Badge status={r.kycStatus} /> }, { head: 'Account', cell: (r) => (r.suspended ? <Badge status="SUSPENDED" /> : <Badge tone="good">Active</Badge>) },
    { head: '', right: true, cell: (r) => !r.roles.includes('ADMIN') && (r.suspended ? <Button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => go(() => set(r, false), 'User restored')}>Restore</Button> : <Button className="btn-ghost btn-sm" onClick={() => ask({ title: `Suspend ${r.name}?`, action: 'Suspend user', needsReason: true, danger: true, done: 'User suspended', work: (x) => set(r, true, x) })}>Suspend</Button>) },
  ]} />{dialog}</>;
}

const BOOKING_COLUMNS: Column[] = [{ head: 'Booking', wide: true, cell: (r) => <><Link href={`/bookings/${r._id}`} className="link">{r.product?.name}</Link><span className="block text-[13px] text-muted">{r.reference}</span></> }, { head: 'Dates', cell: (r) => fmtRange(r.startDate, r.endDate) }, { head: 'Owner', cell: (r) => r.owner?.name }, { head: 'Renter', cell: (r) => r.renter?.name }, { head: 'Status', cell: (r) => <Badge status={r.status} /> }, { head: 'Total', right: true, cell: (r) => strong(inr(r.charges.total)) }];
function BookingsSection() {
  const cache = useQueryClient();
  const { run, busy } = useAction();
  const [result, setResult] = useState('');
  return <><PageHead title="Bookings" text="Unpaid and overdue bookings are checked every five minutes. You can also run the check now." action={<Button className="btn-ghost" busy={!!busy} onClick={() => run('s', async () => { const r = await post('/bookings/sweep'); setResult(`${r.expired} expired, ${r.overdue} newly overdue, ${r.reminders} reminders sent.`); await cache.invalidateQueries(); })}>Run checks now</Button>} />{result && <div className="mb-5"><Notice tone="good" title="Checks finished">{result}</Notice></div>}<PagedTable path="/bookings/admin" caption="Bookings" search="Search by reference" tabs={[{ text: 'All', query: '' }, { text: 'Requested', query: 'status=REQUESTED' }, { text: 'Awaiting payment', query: 'status=ACCEPTED,PAYMENT_PENDING,PAYMENT_FAILED' }, { text: 'Out on rent', query: 'status=ACTIVE,OVERDUE' }, { text: 'Inspection', query: 'status=RETURN_REQUESTED,UNDER_INSPECTION' }, { text: 'Disputed', query: 'status=DISPUTED' }, { text: 'Completed', query: 'status=COMPLETED' }, { text: 'Cancelled', query: 'status=CANCELLED,REJECTED' }]} columns={BOOKING_COLUMNS} /></>;
}
const Payments = () => <><PageHead title="Payments" text="All transactions are simulated. No money has been received." /><PagedTable path="/payments" caption="Payments" tabs={tabs('All', 'SUCCESS', 'PENDING', 'FAILED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'CANCELLED')} columns={[bookingCell, { head: 'Reference', cell: (r) => r.reference }, { head: 'Renter', cell: (r) => r.payer?.name }, { head: 'Date', cell: (r) => fmtDate(r.paidAt ?? r.createdAt) }, { head: 'Status', cell: (r) => <Badge status={r.status} /> }, { head: 'Refunded', right: true, cell: (r) => inr(r.refundedAmount) }, { head: 'Amount', right: true, cell: (r) => strong(inr(r.amount)) }]} /></>;
function Deposits() {
  const { dialog, ask } = useDecision();
  return <><PageHead title="Security deposits" text="Settle a deposit here only when both sides have stalled after an inspection. Disputed deposits are settled in the dispute." /><PagedTable path="/deposits" caption="Deposits" tabs={tabs('All', 'HELD_SIMULATED', 'RELEASE_PENDING', 'DISPUTED', 'RELEASED', 'PARTIALLY_DEDUCTED', 'REFUNDED')} columns={[bookingCell, { head: 'Renter', cell: (r) => r.renter?.name }, { head: 'Status', cell: (r) => <Badge status={r.status} /> }, { head: 'Deposit', right: true, cell: (r) => strong(inr(r.amount)) }, { head: 'Deducted', right: true, cell: (r) => inr(r.deducted) }, { head: 'Returned', right: true, cell: (r) => inr(r.released) },
    { head: '', right: true, cell: (r) => r.booking?.status === 'UNDER_INSPECTION' && <Button className="btn-ghost btn-sm" onClick={() => ask({ title: 'Settle this deposit', action: 'Settle deposit', needsReason: true, amount: r.amount, done: 'Deposit settled', work: (reason, deduction) => post(`/deposits/${r._id}/settle`, { deduction, reason }) })}>Settle</Button> }]} />{dialog}</>;
}
const Agreements = () => <><PageHead title="Rental agreements" /><PagedTable path="/agreements" caption="Agreements" columns={[bookingCell, { head: 'Reference', cell: (r) => r.reference }, { head: 'Owner', cell: (r) => r.owner?.name }, { head: 'Renter', cell: (r) => r.renter?.name }, { head: 'Created', cell: (r) => fmtDate(r.createdAt) }, { head: 'Status', cell: (r) => <Badge status={r.status} /> }]} /></>;
const Disputes = () => <><PageHead title="Disputes" /><PagedTable path="/disputes" caption="Disputes" tabs={tabs('All', 'OPEN', 'UNDER_REVIEW', 'WAITING_FOR_RESPONSE', 'RESOLVED', 'REJECTED', 'CLOSED')} empty="No disputes here" columns={[{ head: 'Dispute', wide: true, cell: (r) => <><Link href={`/admin/disputes/${r._id}`} className="link">{label(r.type)}</Link><span className="block text-[13px] text-muted">{r.reference}</span></> }, { head: 'Product', cell: (r) => r.booking?.product?.name }, { head: 'Raised by', cell: (r) => r.raisedBy?.name }, { head: 'Against', cell: (r) => r.against?.name }, { head: 'Raised', cell: (r) => fmtDate(r.createdAt) }, { head: 'Status', cell: (r) => <Badge status={r.status} /> }]} /></>;
function Reviews() {
  const { go, busy } = useDecision();
  const set = (r: any, hidden: boolean) => go(() => post(`/reviews/${r._id}/moderate`, { hidden }), hidden ? 'Review hidden' : 'Review kept');
  return <><PageHead title="Reviews" text="Hidden reviews stop counting towards ratings." /><PagedTable path="/reviews" caption="Reviews" tabs={[{ text: 'Reported', query: 'reported=true' }, { text: 'All', query: '' }]} empty="No reported reviews" columns={[{ head: 'Review', wide: true, cell: (r) => <><p className="max-w-md text-ink">{r.comment}</p>{r.reported && <p className="mt-1 text-[13px] text-rust">Reported: {r.reportReason}</p>}</> }, { head: 'Author', cell: (r) => r.author?.name }, { head: 'About', cell: (r) => r.subject?.name }, { head: 'Rating', cell: (r) => <Rating value={r.overall} count={1} className="[&>span:last-child]:hidden" /> }, { head: '', right: true, cell: (r) => <div className="flex justify-end gap-2">{r.reported && !r.hidden && <Button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => set(r, false)}>Keep</Button>}<Button className={r.hidden ? 'btn-ghost btn-sm' : 'btn-danger btn-sm'} disabled={!!busy} onClick={() => set(r, !r.hidden)}>{r.hidden ? 'Show' : 'Hide'}</Button></div> }]} /></>;
}
function Categories() {
  const { data, error } = useQuery({ queryKey: ['admin', 'categories'], queryFn: () => api<any[]>('/categories/all') });
  const { go, busy } = useDecision();
  const [edit, setEdit] = useState<any>(null);
  const save = async (e: React.FormEvent) => { e.preventDefault(); const body = { name: edit.name, description: edit.description ?? '' }; if (await go(() => api(edit._id ? `/categories/${edit._id}` : '/categories', { method: edit._id ? 'PATCH' : 'POST', body }), 'Category saved')) setEdit(null); };
  return <><PageHead title="Categories" action={<Button onClick={() => setEdit({ name: '', description: '' })}>Add category</Button>} />{error ? <ErrorNotice error={error} /> : !data ? <Skeleton /> : <ul className="divide-y divide-line border-y border-line">{data.map((c) => <li key={c._id} className="flex flex-wrap items-center gap-4 py-4"><div className="min-w-0 flex-1 basis-48"><p className="font-semibold text-ink">{c.name}</p><p className="text-sm">{c.description}</p></div><span className="tnum text-sm">{c.productCount} live</span>{!c.active && <Badge tone="mute">Hidden</Badge>}<div className="flex gap-2"><Button className="btn-ghost btn-sm" onClick={() => setEdit(c)}>Edit</Button><Button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => go(() => api(`/categories/${c._id}`, { method: 'PATCH', body: { active: !c.active } }), c.active ? 'Category hidden' : 'Category shown')}>{c.active ? 'Hide' : 'Show'}</Button>{!c.productCount && <Button className="btn-danger btn-sm" disabled={!!busy} onClick={() => go(() => api(`/categories/${c._id}`, { method: 'DELETE' }), 'Category deleted')}>Delete</Button>}</div></li>)}</ul>}
    <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?._id ? 'Edit category' : 'Add category'}>{edit && <form className="space-y-4" onSubmit={save}><Field label="Name">{(p) => <input {...p} required minLength={2} maxLength={50} className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />}</Field><Field label="Description" optional>{(p) => <input {...p} maxLength={200} className="field" value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />}</Field><Button type="submit" busy={!!busy}>Save category</Button></form>}</Modal></>;
}
function Notifications() {
  const cache = useQueryClient();
  const { run, busy, error } = useAction();
  const [f, setF] = useState({ title: '', body: '', audience: 'ALL' });
  return <><PageHead title="Notifications" /><form className="card mb-9 max-w-2xl space-y-4 p-6" onSubmit={(e) => { e.preventDefault(); void run('n', async () => { await post('/admin/notifications', f); setF({ title: '', body: '', audience: 'ALL' }); await cache.invalidateQueries(); }, 'Announcement sent'); }}><h2 className="text-lg font-semibold">Send an announcement</h2><Field label="To">{(p) => <select {...p} className="field" value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })}><option value="ALL">Everyone</option><option value="OWNER">Owners</option><option value="RENTER">Renters</option></select>}</Field><Field label="Title">{(p) => <input {...p} required minLength={3} maxLength={100} className="field" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />}</Field><Field label="Message">{(p) => <textarea {...p} required minLength={3} maxLength={500} rows={3} className="field" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />}</Field>{error && <Notice tone="bad">{error.message}</Notice>}<Button type="submit" busy={!!busy}>Send announcement</Button></form>
    <h2 className="mb-4 text-xl font-semibold">Sent</h2><PagedTable path="/admin/notifications" caption="Notifications sent" columns={[{ head: 'Notification', wide: true, cell: (r) => <>{strong(r.title)}<span className="block text-[13px]">{r.body}</span></> }, { head: 'To', cell: (r) => r.user?.name }, { head: 'Sent', cell: (r) => fmtTime(r.createdAt) }, { head: 'Read', cell: (r) => (r.readAt ? 'Yes' : 'No') }]} /></>;
}
const Audit = () => <><PageHead title="Audit log" text="Every administrator action, newest first." /><PagedTable path="/admin/audit-logs" caption="Audit log" columns={[{ head: 'Action', cell: (r) => strong(label(r.action)) }, { head: 'By', cell: (r) => r.actor?.name ?? 'System' }, { head: 'Record', cell: (r) => r.entity }, { head: 'Details', wide: true, cell: (r) => <span className="break-words">{Object.entries(r.details ?? {}).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${label(k.replace(/([A-Z])/g, '_$1').toUpperCase())}: ${v}`).join('. ')}</span> }, { head: 'When', cell: (r) => fmtTime(r.createdAt) }]} /></>;
function SettingsSection() {
  const { data, error: failed } = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api('/admin/settings') });
  const { run, busy, error } = useAction();
  const cache = useQueryClient();
  const [f, setF] = useState<any>(null);
  useEffect(() => { if (data) setF(data); }, [data]);
  if (failed) return <ErrorNotice error={failed} />;
  if (!f) return <Skeleton />;
  const input = (k: string, l: string, hint: string, min: number, max: number, step: number) => <Field label={l} hint={hint}>{(p) => <input {...p} type="number" required min={min} max={max} step={step} className="field" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}</Field>;
  return <><PageHead title="Platform settings" text="Changes apply to new bookings. Existing ones keep the terms they were made with." /><form className="card max-w-xl space-y-5 p-6" onSubmit={(e) => { e.preventDefault(); void run('s', async () => { await api('/admin/settings', { method: 'PATCH', body: { serviceFeePercent: +f.serviceFeePercent, lateFeeMultiplier: +f.lateFeeMultiplier, paymentWindowHours: +f.paymentWindowHours } }); await cache.invalidateQueries(); }, 'Settings saved'); }}>{input('serviceFeePercent', 'Service fee (%)', 'Added to the rental amount', 0, 50, 0.5)}{input('lateFeeMultiplier', 'Late fee', 'Times the daily rate, for each late day', 1, 5, 0.1)}{input('paymentWindowHours', 'Payment window (hours)', 'How long an accepted booking waits for payment', 1, 168, 1)}{error && <Notice tone="bad">{error.message}</Notice>}<Button type="submit" busy={!!busy}>Save settings</Button></form></>;
}
const EvidenceAdmin = () => <EvidenceSection path="/evidence" title="Evidence review" />;
export const SECTIONS: Record<string, React.ComponentType> = { products: Products, kyc: Kyc, users: UsersSection, bookings: BookingsSection, payments: Payments, deposits: Deposits, agreements: Agreements, disputes: Disputes, evidence: EvidenceAdmin, reviews: Reviews, categories: Categories, notifications: Notifications, audit: Audit, settings: SettingsSection };
