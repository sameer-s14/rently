'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api, post, type Uploaded } from '@/lib/api';
import { useAuth, useSide } from '@/lib/auth';
import { ago, cx, fmtDate, fmtRange, inr, label, safeNext } from '@/lib/format';
import { Chat } from '../booking/chat';
import { EvidenceGrid } from '../booking/reports';
import { Uploader } from '../uploader';
import { Avatar, Badge, Button, Empty, ErrorNotice, Field, Notice, Pager, Rating, Skeleton, useAction } from '../ui';
import { type Column, PagedTable, Tabs, usePaged } from './list';
import { PageHead } from './shell';

function BookingLink({ booking }: { booking: any }) {
  const { bookings } = useSide();
  return <Link href={`${bookings}/${booking?._id}`} className="link">{booking?.product?.name ?? booking?.reference}</Link>;
}
export const bookingCell: Column = { head: 'Booking', wide: true, cell: (r) => <BookingLink booking={r.booking} /> };

export function PaymentsSection() {
  const [tab, setTab] = useState('p');
  return (
    <><PageHead title="Payments" text="Every payment and deposit here is simulated. No money has moved." /><Tabs tabs={[{ text: 'Payments', query: 'p' }, { text: 'Security deposits', query: 'd' }]} value={tab} onChange={setTab} />
      {tab === 'p' ? <PagedTable key="p" path="/payments/mine" caption="Payments you made" empty="No payments yet" columns={[bookingCell, { head: 'Reference', cell: (r) => r.reference }, { head: 'Date', cell: (r) => fmtDate(r.paidAt ?? r.createdAt) }, { head: 'Status', cell: (r) => <Badge status={r.status} /> }, { head: 'Refunded', right: true, cell: (r) => (r.refundedAmount ? inr(r.refundedAmount) : 'None') }, { head: 'Amount', right: true, cell: (r) => <span className="font-semibold text-ink">{inr(r.amount)}</span> }]} /> : <DepositTable as="renter" />}</>
  );
}
export const DepositTable = ({ as }: { as: 'renter' | 'owner' }) => <PagedTable key="d" path={`/deposits/mine?as=${as}`} caption="Security deposits" empty="No deposits yet" columns={[bookingCell, { head: 'Dates', cell: (r) => r.booking && fmtRange(r.booking.startDate, r.booking.endDate) }, { head: 'Status', cell: (r) => <Badge status={r.status} /> }, { head: 'Deposit', right: true, cell: (r) => inr(r.amount) }, { head: 'Deducted', right: true, cell: (r) => inr(r.deducted) }, { head: 'Returned', right: true, cell: (r) => inr(r.released) }]} />;
export const AgreementsSection = () => <><PageHead title="Agreements" text="Read, sign and download from each booking." /><PagedTable path="/agreements/mine" caption="Agreements" empty="No agreements yet" columns={[bookingCell, { head: 'Reference', cell: (r) => r.reference }, { head: 'Owner', cell: (r) => r.owner?.name }, { head: 'Renter', cell: (r) => r.renter?.name }, { head: 'Created', cell: (r) => fmtDate(r.createdAt) }, { head: 'Status', cell: (r) => <Badge status={r.status} /> }]} /></>;

export function EvidenceSection({ path = '/evidence/mine', title = 'Evidence' }: { path?: string; title?: string }) {
  const list = usePaged(path);
  const groups = new Map<string, any[]>();
  for (const e of list.data?.items ?? []) groups.set(e.booking?._id, [...(groups.get(e.booking?._id) ?? []), e]);
  return <><PageHead title={title} text="Photos and videos from handovers, returns and disputes. They are locked once submitted." />{list.error ? <ErrorNotice error={list.error} /> : !list.data ? <Skeleton /> : !groups.size ? <Empty title="No evidence yet">It appears here after your first handover.</Empty> : <><div className="space-y-8">{[...groups].map(([id, items]) => <section key={id}><h2 className="mb-3 flex flex-wrap items-center gap-3 text-base font-semibold tracking-normal"><Link href={`/bookings/${id}`} className="hover:underline">{items[0].booking?.product?.name}</Link><Badge status={items[0].booking?.status} /></h2><EvidenceGrid items={items} /></section>)}</div><Pager page={list.data.page} pages={list.data.pages} onPage={list.setPage} /></>}</>;
}
export function ReviewsSection() {
  const [tab, setTab] = useState('received');
  const { data, error } = useQuery({ queryKey: ['reviews', 'mine'], queryFn: () => api('/reviews/mine') });
  const { side, bookings } = useSide();
  // An account can both rent and lend. Show only what belongs to this side.
  const about = (side === 'owner') === (tab === 'received') ? 'OWNER' : 'RENTER';
  const rows = data?.[tab].filter((r: any) => r.subjectRole === about);
  return <><PageHead title="Reviews" /><Tabs tabs={[{ text: 'About you', query: 'received' }, { text: 'Written by you', query: 'written' }]} value={tab} onChange={setTab} />{error ? <ErrorNotice error={error} /> : !rows ? <Skeleton /> : !rows.length ? <Empty title="No reviews yet">You can review someone after a booking is completed.</Empty> : <ul className="divide-y divide-line border-y border-line">{rows.map((r: any) => <li key={r._id} className="py-5"><div className="flex flex-wrap items-center justify-between gap-3"><p><span className="font-semibold text-ink">{tab === 'received' ? r.author?.name : r.subject?.name}</span>, <Link className="link" href={`${bookings}/${r.booking}`}>{r.product?.name}</Link></p><Rating value={r.overall} count={1} className="[&>span:last-child]:hidden" /></div><p className="mt-2">{r.comment}</p><p className="mt-1.5 text-[13px] text-muted">{fmtDate(r.createdAt)}</p></li>)}</ul>}</>;
}

export function MessagesSection() {
  const { side, bookings } = useSide();
  const { data, error } = useQuery({ queryKey: ['conversations', side], queryFn: () => api<any[]>(`/messages?as=${side}`), refetchInterval: 15_000 });
  const [picked, setPicked] = useState<string | null>(null);
  const active = data?.find((c) => c.booking._id === picked);
  const panel = useRef<HTMLDivElement>(null);
  // On a phone the conversation replaces the list, so bring all of it into view, input included.
  useEffect(() => { if (picked && window.matchMedia('(max-width: 767px)').matches) panel.current?.scrollIntoView({ block: 'start' }); }, [picked]);
  return (
    <><PageHead title="Messages" />{error ? <ErrorNotice error={error} /> : !data ? <Skeleton /> : !data.length ? <Empty title="No conversations yet">Messages open up once a booking is requested.</Empty> : (
      <div ref={panel} className={cx('card grid -scroll-mt-5 grid-cols-1 grid-rows-[minmax(0,1fr)] overflow-hidden md:h-[clamp(420px,calc(100dvh-13rem),760px)] md:grid-cols-[290px_minmax(0,1fr)]', active && 'max-md:h-[calc(100dvh-6rem)] max-md:min-h-80')}>
        <ul className={cx('min-w-0 divide-y divide-line border-line md:overflow-y-auto md:border-r', active && 'max-md:hidden')}>{data.map((c) => <li key={c.booking._id}><button type="button" onClick={() => setPicked(c.booking._id)} aria-pressed={picked === c.booking._id} className={cx('flex w-full gap-3 p-4 text-left', picked === c.booking._id ? 'bg-pine-50' : 'hover:bg-mist')}><Avatar name={c.with.name} src={c.with.avatarUrl} /><span className="min-w-0 flex-1"><span className="flex justify-between gap-2"><span className="truncate font-semibold text-ink">{c.with.name}</span><span className="shrink-0 text-xs text-muted">{ago(c.at)}</span></span><span className="block truncate text-[13px] text-muted">{c.booking.product?.name}</span><span className={cx('block truncate text-sm', c.unread && 'font-semibold text-ink')}>{c.last}</span></span>{!!c.unread && <span className="tnum h-5 self-center rounded-full bg-rust px-1.5 text-xs leading-5 font-bold text-white"><span className="sr-only">Unread: </span>{c.unread}</span>}</button></li>)}</ul>
        <div className={cx('flex min-h-0 min-w-0 flex-col p-5', !active && 'max-md:hidden')}>{active ? <><div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line pb-4"><div><button type="button" className="link mb-1 text-sm md:hidden" onClick={() => setPicked(null)}>All messages</button><p className="font-semibold text-ink">{active.with.name}</p><Link href={`${bookings}/${active.booking._id}`} className="link text-sm">{active.booking.product?.name}</Link></div><Badge status={active.booking.status} /></div><Chat key={active.booking._id} booking={active.booking._id} fill /></> : <p className="flex h-full min-h-64 items-center justify-center text-muted">Choose a conversation</p>}</div>
      </div>)}</>
  );
}
export function NotificationsSection() {
  const { side } = useSide();
  const list = usePaged(`/notifications?as=${side}`);
  const cache = useQueryClient();
  const router = useRouter();
  const { run, busy } = useAction();
  const open = async (n: any) => { if (!n.readAt) { await post(`/notifications/${n._id}/read`).catch(() => undefined); void cache.invalidateQueries({ queryKey: ['unread'] }); void list.refetch(); } if (n.link) router.push(n.link); };
  const any = list.data?.items.some((n: any) => !n.readAt);
  return <><PageHead title="Notifications" action={any && <Button className="btn-ghost btn-sm" busy={!!busy} onClick={() => run('all', async () => { await post(`/notifications/read-all?as=${side}`); await cache.invalidateQueries(); })}>Mark all as read</Button>} />{list.error ? <ErrorNotice error={list.error} /> : !list.data ? <Skeleton /> : !list.data.items.length ? <Empty title="You are all caught up" /> : <><ul className="divide-y divide-line border-y border-line">{list.data.items.map((n: any) => <li key={n._id}><button type="button" onClick={() => open(n)} className="flex w-full items-start gap-4 px-2 py-4 text-left hover:bg-mist"><span className={cx('mt-2 h-2 w-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-rust')} aria-hidden /><span className="flex-1"><span className={cx('block text-ink', !n.readAt && 'font-semibold')}>{!n.readAt && <span className="sr-only">Unread: </span>}{n.title}</span><span className="block text-sm">{n.body}</span></span><span className="shrink-0 text-[13px] text-muted">{ago(n.createdAt)}</span></button></li>)}</ul><Pager page={list.data.page} pages={list.data.pages} onPage={list.setPage} /></>}</>;
}

export function KycSection() {
  const { base } = useSide();
  const { user, reload } = useAuth();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const { data, refetch, error: failed } = useQuery({ queryKey: ['kyc'], queryFn: () => api('/verification/me') });
  const { run, busy, error } = useAction();
  const [upgrade, setUpgrade] = useState(params.get('level') === 'ENHANCED');
  const [f, setF] = useState({ fullName: user?.name ?? '', dateOfBirth: '', address: '', documentType: 'DEMO_ID' });
  const [doc, setDoc] = useState<Uploaded[]>([]), [selfie, setSelfie] = useState<Uploaded[]>([]), [proof, setProof] = useState<Uploaded[]>([]);
  // The review happens elsewhere, so pick up the latest status on arrival.
  useEffect(() => { void reload().catch(() => undefined); }, [reload]);
  if (failed) return <ErrorNotice error={failed} />;
  if (!data) return <Skeleton />;
  const pending = data.history.some((h: any) => h.status === 'PENDING');
  const verified = data.status === 'VERIFIED';
  const enhanced = data.level === 'ENHANCED';
  const last = data.history[0];
  const form = !pending && (!verified || (upgrade && !enhanced));
  const submit = (e: React.FormEvent) => { e.preventDefault(); void run('kyc', async () => { await post('/verification', { ...f, level: upgrade ? 'ENHANCED' : 'STANDARD', document: doc[0]?.id, selfie: selfie[0]?.id, ...(proof[0] && { addressProof: proof[0].id }) }); setDoc([]); setSelfie([]); setProof([]); await Promise.all([refetch(), reload()]); }, 'Sent for review'); };
  return (
    <><PageHead title="Identity check" text="Do this once, and it lasts for a year." />
      <div className="max-w-2xl space-y-6">
        <Notice tone="warn" title="Demo verification">This is not a real identity check. Upload any sample picture, never a real identity document.</Notice>
        {verified && <Notice tone="good" title={enhanced ? 'You are verified for all items' : 'You are verified'} action={next ? <Link href={next} className="btn-primary btn-sm">Continue booking</Link> : !enhanced && !upgrade && !pending && <Button className="btn-ghost btn-sm" onClick={() => setUpgrade(true)}>Get enhanced</Button>}>Valid until {fmtDate(data.expiresAt)}.{!enhanced && ' Some high-value items also ask for a proof of address.'}</Notice>}
        {pending && <Notice tone="info" title="In review">An administrator is checking your details. In this demo, sign in as the demo admin to approve them.</Notice>}
        {data.status === 'REJECTED' && last?.rejectionReason && !pending && <Notice tone="bad" title="Please try again">{last.rejectionReason}</Notice>}
        {!user?.emailVerified && <Notice tone="warn" title="Verify your email first" action={<Link href={`${base}/profile`} className="btn-ghost btn-sm">Go to profile</Link>} />}
        {form && <form onSubmit={submit} className="card space-y-5 p-6">
          <h2 className="text-lg font-semibold">{upgrade ? 'Enhanced verification' : 'Your details'}</h2>
          <Field label="Full name">{(p) => <input {...p} required minLength={2} maxLength={80} className="field" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} />}</Field>
          <div className="grid gap-5 sm:grid-cols-2"><Field label="Date of birth" hint="You must be 18 or older">{(p) => <input {...p} type="date" required className="field" value={f.dateOfBirth} onChange={(e) => setF({ ...f, dateOfBirth: e.target.value })} />}</Field><Field label="Document type">{(p) => <select {...p} className="field" value={f.documentType} onChange={(e) => setF({ ...f, documentType: e.target.value })}>{['DEMO_ID', 'PASSPORT', 'DRIVING_LICENCE', 'VOTER_ID'].map((d) => <option key={d} value={d}>{label(d)}</option>)}</select>}</Field></div>
          <Field label="Address">{(p) => <textarea {...p} required minLength={10} maxLength={300} rows={2} className="field" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />}</Field>
          <Uploader category="KYC" max={1} accept="image/jpeg,image/png,image/webp,application/pdf" label="Sample document" value={doc} onChange={setDoc} /><Uploader category="KYC" max={1} label="Sample selfie" value={selfie} onChange={setSelfie} />{upgrade && <Uploader category="KYC" max={1} accept="image/jpeg,image/png,image/webp,application/pdf" label="Sample proof of address" value={proof} onChange={setProof} />}
          {error && <Notice tone="bad">{error.message}</Notice>}<Button type="submit" busy={!!busy} disabled={!doc.length || !selfie.length || (upgrade && !proof.length) || !user?.emailVerified}>Send for review</Button></form>}
        {!!data.history.length && <section><h2 className="mb-2 text-lg font-semibold">History</h2><ul className="divide-y divide-line border-y border-line">{data.history.map((h: any) => <li key={h._id} className="flex items-center justify-between gap-4 py-3 text-sm"><span>{label(h.level)}, sent {fmtDate(h.createdAt)}{h.rejectionReason && <span className="block text-muted">{h.rejectionReason}</span>}</span><Badge status={h.status} /></li>)}</ul></section>}
      </div></>
  );
}
export function ProfileSection() {
  const { user, reload } = useAuth();
  const { run, busy, error } = useAction();
  const [f, setF] = useState({ name: user!.name, phone: user!.phone ?? '', city: user!.city ?? '', bio: user!.bio ?? '' });
  const [photo, setPhoto] = useState<Uploaded[]>([]);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [link, setLink] = useState('');
  const { signOut } = useAuth();
  const router = useRouter();
  return (
    <><PageHead title="Profile" /><div className="max-w-2xl space-y-7">
      {!user!.emailVerified && <Notice tone="warn" title="Your email is not verified" action={link ? <Link href={link} className="btn-primary btn-sm">Open link</Link> : <Button className="btn-ghost btn-sm" busy={busy === 'mail'} onClick={() => run('mail', async () => { const r = await post('/auth/resend-verification'); setLink(r.demoLink ?? ''); }, 'Verification link created')}>Send link</Button>}>You need this before booking or listing.</Notice>}
      <form className="card space-y-5 p-6" onSubmit={(e) => { e.preventDefault(); void run('save', async () => { await api('/users/me', { method: 'PATCH', body: { ...f, ...(photo[0] && { avatar: photo[0].id }) } }); setPhoto([]); await reload(); }, 'Profile saved'); }}>
        <div className="flex items-center gap-4"><Avatar name={user!.name} src={user!.avatarUrl} size={64} /><div><p className="font-semibold text-ink">{user!.email}</p><p className="text-sm">Joined {fmtDate(user!.createdAt)}</p></div></div>
        <Uploader category="PROFILE" max={1} label="New photo (optional)" value={photo} onChange={setPhoto} />
        <Field label="Name">{(p) => <input {...p} required minLength={2} maxLength={80} className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
        <div className="grid gap-5 sm:grid-cols-2"><Field label="Phone" optional hint="Shared only after a booking is paid">{(p) => <input {...p} type="tel" autoComplete="tel" className="field" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />}</Field><Field label="City" optional>{(p) => <input {...p} maxLength={60} className="field" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />}</Field></div>
        <Field label="About you" optional>{(p) => <textarea {...p} rows={3} maxLength={500} className="field" value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} />}</Field>
        {error && busy === null && <Notice tone="bad">{error.message}</Notice>}<Button type="submit" busy={busy === 'save'}>Save profile</Button>
      </form>
      <form className="card space-y-5 p-6" onSubmit={(e) => { e.preventDefault(); void run('pw', async () => { await post('/users/me/password', { newPassword: pw.newPassword, ...(pw.currentPassword && { currentPassword: pw.currentPassword }) }); await signOut(); router.push('/login'); }, 'Password changed. Sign in again.'); }}>
        <h2 className="text-lg font-semibold">Change password</h2><Field label="Current password" hint="Leave blank if you have only used Google to sign in">{(p) => <input {...p} type="password" autoComplete="current-password" className="field" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />}</Field><Field label="New password" hint="At least 8 characters, with a letter and a number">{(p) => <input {...p} type="password" required minLength={8} autoComplete="new-password" className="field" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />}</Field><Button type="submit" className="btn-ghost" busy={busy === 'pw'}>Change password</Button>
      </form></div></>
  );
}
