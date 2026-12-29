'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { PageHead } from '@/components/dash/shell';
import { Badge, Button, Empty, ErrorNotice, Img, Modal, Rating, Skeleton, useAction } from '@/components/ui';
import { api, post } from '@/lib/api';
import { inr, plural } from '@/lib/format';

export default function Listings() {
  const cache = useQueryClient();
  const { data, error } = useQuery({ queryKey: ['products', 'mine'], queryFn: () => api<any[]>('/products/mine') });
  const { run, busy } = useAction();
  const [gone, setGone] = useState<any>(null);
  const act = (p: any, verb: string, msg: string) => run(p._id + verb, async () => { await post(`/products/${p._id}/${verb}`); await cache.invalidateQueries(); }, msg);
  const add = <Link href="/owner/products/new" className="btn-primary">Add a listing</Link>;
  return (
    <><PageHead title="Listings" action={add} />
      {error ? <ErrorNotice error={error} /> : !data ? <Skeleton /> : !data.length ? <Empty title="List your first item" action={add}>Add photos and a price. We review each listing before it goes live.</Empty> : (
        <ul className="divide-y divide-line border-y border-line">{data.map((p) => (
          <li key={p._id} className="flex flex-wrap items-center gap-x-5 gap-y-3 py-5">
            <div className="relative h-20 w-26 shrink-0 overflow-hidden rounded-xl"><Img src={p.images[0]?.url} alt="" sizes="110px" width={220} /></div>
            <div className="min-w-0 flex-1 basis-56"><div className="flex flex-wrap items-center gap-3"><h2 className="text-base font-semibold tracking-normal">{p.name}</h2><Badge status={p.status} /></div><p className="tnum mt-0.5 text-sm">{inr(p.rates.daily)} a day, {p.city}. {p.openBookings ? `${plural(p.openBookings, 'open booking')}.` : ''}</p><Rating value={p.ratingAvg} count={p.ratingCount} />{p.rejectionReason && <p className="mt-1 text-sm text-rust">{p.rejectionReason}</p>}</div>
            <div className="flex flex-wrap gap-2">
              {['DRAFT', 'REJECTED'].includes(p.status) && <><Button className="btn-primary btn-sm" busy={busy === `${p._id}submit`} onClick={() => act(p, 'submit', 'Sent for approval')}>Send for approval</Button><Button className="btn-danger btn-sm" onClick={() => setGone(p)}>Delete</Button></>}
              {p.status === 'APPROVED' && <><Link href={`/products/${p._id}`} className="btn-ghost btn-sm">View</Link><Button className="btn-ghost btn-sm" busy={busy === `${p._id}pause`} onClick={() => act(p, 'pause', 'Listing paused')}>Pause</Button></>}
              {p.status === 'UNAVAILABLE' && <Button className="btn-ghost btn-sm" busy={busy === `${p._id}resume`} onClick={() => act(p, 'resume', 'Listing is live')}>Resume</Button>}
              {p.status !== 'SUSPENDED' && <Link href={`/owner/products/${p._id}`} className="btn-ghost btn-sm">Edit</Link>}
            </div>
          </li>
        ))}</ul>)}
      <Modal open={!!gone} onClose={() => setGone(null)} title="Delete this listing?"><p>{gone?.name} will be removed. You cannot undo this.</p><Button className="btn-danger mt-5" busy={busy === 'delete'} onClick={async () => { if (await run('delete', async () => { await api(`/products/${gone._id}`, { method: 'DELETE' }); await cache.invalidateQueries(); }, 'Listing deleted')) setGone(null); }}>Delete listing</Button></Modal></>
  );
}
