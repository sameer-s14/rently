'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, today } from '@rently/shared';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Calendar } from '@/components/calendar';
import { ProductForm } from '@/components/dash/product-form';
import { PageHead } from '@/components/dash/shell';
import { Badge, Button, ErrorNotice, Skeleton, useAction } from '@/components/ui';
import { api, post } from '@/lib/api';
import { cx, plural } from '@/lib/format';

function Availability({ p, reload }: { p: any; reload: () => Promise<unknown> }) {
  const { run, busy } = useAction();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const kinds = new Map<string, string>(p.calendar.map((d: any) => [d.date, d.kind]));
  const toggle = (d: string) => setPicked((s) => { const n = new Set(s); if (!n.delete(d)) n.add(d); return n; });
  const set = (blocked: boolean) => run(String(blocked), async () => { await post(`/availability/${p._id}`, { dates: [...picked], blocked }); setPicked(new Set()); await reload(); }, blocked ? 'Days blocked' : 'Days reopened');
  return (
    <section className="card max-w-3xl p-6"><h2 className="text-lg font-semibold">Availability</h2><p className="mt-1 text-sm">Pick days, then block or reopen them. Booked days cannot be changed.</p>
      <div className="mt-5 max-w-sm"><Calendar onPick={toggle} disabled={(d) => d < today() || d > addDays(today(), 365) || kinds.get(d) === 'BOOKED'} describe={(d) => (picked.has(d) ? 'selected' : kinds.get(d) === 'BOOKED' ? 'booked' : kinds.get(d) === 'BLOCKED' ? 'blocked' : 'open')}
        look={(d) => cx('rounded-lg', picked.has(d) ? 'bg-pine font-semibold text-white' : kinds.get(d) === 'BOOKED' ? 'bg-sky-50 text-sky' : kinds.get(d) === 'BLOCKED' ? 'bg-rust-50 text-rust' : d < today() ? 'text-muted/40' : 'text-ink hover:bg-pine-50')} /></div>
      <ul className="mt-3 flex gap-5 text-[13px]"><li className="flex items-center gap-2"><span className="h-3.5 w-3.5 rounded bg-sky-50 ring-1 ring-sky/40" />Booked</li><li className="flex items-center gap-2"><span className="h-3.5 w-3.5 rounded bg-rust-50 ring-1 ring-rust/40" />Blocked by you</li></ul>
      <div className="mt-5 flex flex-wrap items-center gap-3"><Button className="btn-primary btn-sm" disabled={!picked.size || !!busy} busy={busy === 'true'} onClick={() => set(true)}>Block days</Button><Button className="btn-ghost btn-sm" disabled={!picked.size || !!busy} busy={busy === 'false'} onClick={() => set(false)}>Reopen days</Button><span className="text-sm text-muted" aria-live="polite">{picked.size ? `${plural(picked.size, 'day')} selected` : ''}</span></div></section>
  );
}
export default function EditListing() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const cache = useQueryClient();
  const { data: p, error, refetch } = useQuery({ queryKey: ['product-edit', id], queryFn: () => api(`/products/${id}/edit`), refetchOnWindowFocus: false });
  if (error) return <ErrorNotice error={error} />;
  if (!p) return <Skeleton rows={6} />;
  return (
    <div className="space-y-6"><PageHead title={p.name} action={<Badge status={p.status} />} /><Availability p={p} reload={refetch} />
      <ProductForm key={p.updatedAt} product={p} onSaved={async (_, submit) => { if (submit) await post(`/products/${id}/submit`); await cache.invalidateQueries(); if (submit) router.push('/owner/products'); }} /></div>
  );
}
