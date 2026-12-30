'use client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { fmtRange, inr } from '@/lib/format';
import { Badge, cx, Empty, ErrorNotice, Img, Pager, Skeleton } from '../ui';

export interface Column { head: string; cell: (row: any) => React.ReactNode; right?: boolean; wide?: boolean }
export interface Tab { text: string; query: string }

/** Loads any paged endpoint. Tabs and search become query parameters. */
export function usePaged(path: string, tab = '', q = '') {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [path, tab, q]);
  const extra = [tab, q && `q=${encodeURIComponent(q)}`].filter(Boolean).join('&');
  const url = `${path}${path.includes('?') ? '&' : '?'}page=${page}&limit=15${extra && `&${extra}`}`;
  return { ...useQuery({ queryKey: ['list', url], queryFn: () => api(url), placeholderData: keepPreviousData }), setPage };
}
export const Tabs = ({ tabs, value, onChange }: { tabs: Tab[]; value: string; onChange: (q: string) => void }) => <div className="mb-5 flex gap-2 overflow-x-auto p-1" role="group" aria-label="Show">{tabs.map((t) => <button key={t.query} type="button" aria-pressed={t.query === value} onClick={() => onChange(t.query)} className={cx('min-h-9 rounded-full px-4 text-sm font-medium whitespace-nowrap transition', t.query === value ? 'bg-ink text-white' : 'bg-mist hover:text-ink')}>{t.text}</button>)}</div>;

/** A table on wide screens, and labelled rows on phones. */
export function Table({ rows, columns, caption }: { rows: any[]; columns: Column[]; caption: string }) {
  return (
    <div className="card overflow-x-auto"><table className="w-full text-left text-sm max-md:block"><caption className="sr-only">{caption}</caption>
      <thead className="max-md:sr-only"><tr className="border-b border-line">{columns.map((c) => <th key={c.head} scope="col" className={cx('px-4 py-3 font-medium text-muted', c.right && 'text-right')}>{c.head || <span className="sr-only">Actions</span>}</th>)}</tr></thead>
      <tbody className="divide-y divide-line max-md:block">{rows.map((r) => <tr key={r._id} className="align-middle max-md:block max-md:p-4">{columns.map((c) => <td key={c.head} className={cx('tnum px-4 py-3.5 max-md:flex max-md:justify-between max-md:gap-4 max-md:px-0 max-md:py-1.5', c.right && 'md:text-right', c.wide ? 'min-w-52' : 'whitespace-nowrap')}>{c.head && <span className="shrink-0 text-muted md:hidden">{c.head}</span>}<div className="max-md:min-w-0 max-md:text-right">{c.cell(r)}</div></td>)}</tr>)}</tbody></table></div>
  );
}
export function PagedTable({ path, columns, caption, tabs, search, empty = 'Nothing here yet' }: { path: string; columns: Column[]; caption: string; tabs?: Tab[]; search?: string; empty?: string }) {
  const [tab, setTab] = useState(tabs?.[0].query ?? '');
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 300); return () => clearTimeout(t); }, [text]);
  const list = usePaged(path, tab, q);
  return (
    <>
      {search && <input type="search" className="field mb-4 max-w-sm" placeholder={search} aria-label={search} value={text} onChange={(e) => setText(e.target.value)} />}
      {tabs && <Tabs tabs={tabs} value={tab} onChange={setTab} />}
      {list.error ? <ErrorNotice error={list.error} retry={() => list.refetch()} /> : !list.data ? <Skeleton /> : !list.data.items.length ? <Empty title={empty} /> : <div className={cx(list.isPlaceholderData && 'opacity-60')}><Table rows={list.data.items} columns={columns} caption={caption} /><Pager page={list.data.page} pages={list.data.pages} onPage={list.setPage} /></div>}
    </>
  );
}

const TODO: Record<string, Record<string, string>> = {
  renter: { ACCEPTED: 'Pay now', PAYMENT_PENDING: 'Finish payment', PAYMENT_FAILED: 'Retry payment', AGREEMENT_PENDING: 'Sign agreement', READY_FOR_HANDOVER: 'Check handover', OVERDUE: 'Return item', UNDER_INSPECTION: 'Review inspection' },
  owner: { REQUESTED: 'Answer request', PAYMENT_SUCCESS: 'Create agreement', AGREEMENT_PENDING: 'Check agreement', READY_FOR_HANDOVER: 'Prepare handover', RETURN_REQUESTED: 'Inspect return', DISPUTED: 'See dispute' },
};
export function BookingRow({ b, as }: { b: any; as: 'renter' | 'owner' }) {
  const todo = TODO[as][b.status];
  const other = as === 'renter' ? b.owner : b.renter;
  return (
    <li className="relative flex flex-wrap items-center gap-x-5 gap-y-3 py-4 transition hover:bg-mist/60 sm:px-3">
      <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-xl"><Img src={b.product?.images?.[0]?.url} alt="" sizes="80px" width={160} /></div>
      <div className="min-w-0 flex-1 basis-48"><h3 className="truncate text-base font-semibold tracking-normal"><Link href={`${as === 'owner' ? '/owner' : ''}/bookings/${b._id}`} className="after:absolute after:inset-0">{b.product?.name}</Link></h3><p className="tnum text-sm">{fmtRange(b.startDate, b.endDate)}</p><p className="text-sm text-muted">{as === 'renter' ? 'From' : 'To'} {other?.name}</p></div>
      <div className="flex items-center gap-3 sm:w-52 sm:flex-col sm:items-end sm:gap-1.5"><Badge status={b.status} />{todo ? <span className="text-sm font-semibold text-pine">{todo}</span> : <span className="tnum text-sm">{inr(b.charges.total)}</span>}</div>
    </li>
  );
}
export function BookingList({ as, tabs, limit, empty, action }: { as: 'renter' | 'owner'; tabs?: Tab[]; limit?: number; empty: string; action?: React.ReactNode }) {
  const [tab, setTab] = useState(tabs?.[0].query ?? '');
  const list = usePaged(as === 'renter' ? '/bookings/renting' : '/bookings/lending', tab);
  const items = limit ? list.data?.items.slice(0, limit) : list.data?.items;
  return (
    <>
      {tabs && <Tabs tabs={tabs} value={tab} onChange={setTab} />}
      {list.error ? <ErrorNotice error={list.error} retry={() => list.refetch()} /> : !items ? <Skeleton /> : !items.length ? <Empty title={empty} action={action} /> : <><ul className={cx('divide-y divide-line border-y border-line', list.isPlaceholderData && 'opacity-60')}>{items.map((b: any) => <BookingRow key={b._id} b={b} as={as} />)}</ul>{!limit && <Pager page={list.data.page} pages={list.data.pages} onPage={list.setPage} />}</>}
    </>
  );
}
