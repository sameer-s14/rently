import { Check, MapPin, Package, Truck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BookingPanel } from '@/components/booking-panel';
import { Gallery } from '@/components/gallery';
import { ProductCard } from '@/components/product-card';
import { ReportButton } from '@/components/report-review';
import { Avatar, Badge, Notice, Rating, VerifiedMark } from '@/components/ui';
import { fmtDate, inr, label, plural } from '@/lib/format';
import { load } from '@/lib/server';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load(`/products/${(await params).id}`);
  return p ? { title: p.name, description: p.description.slice(0, 160) } : { title: 'Product not found' };
}
export default async function ProductPage({ params, searchParams }: Props) {
  const { id } = await params;
  const [p, reviews, initial] = await Promise.all([load(`/products/${id}`), load(`/reviews/product/${id}?limit=10`), searchParams]);
  if (!p) notFound();
  const facts = [['Brand', p.brand], ['Model', p.model], ['Condition', label(p.condition)], ['Shortest rental', plural(p.minDays, 'day')], ['Longest rental', plural(p.maxDays, 'day')], ['Deposit', inr(p.deposit)]].filter(([, v]) => v);
  return (
    <div className="area"><div className="wrap pt-6 pb-10 lg:pb-0">
      <nav className="mb-5 flex gap-2 text-sm text-muted" aria-label="Breadcrumb"><Link href="/explore" className="py-1 hover:text-ink">Explore</Link><span className="py-1" aria-hidden>/</span><Link href={`/explore?category=${p.category.slug}`} className="py-1 hover:text-ink">{p.category.name}</Link></nav>
      <div className="grid gap-10 lg:grid-cols-[1fr_390px] xl:gap-14">
        <div className="min-w-0">
          <Gallery images={p.images} video={p.video} name={p.name} />
          <div className="card mt-6 p-6 sm:p-7"><h1 className="text-3xl font-bold sm:text-4xl">{p.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px]"><Rating value={p.ratingAvg} count={p.ratingCount} /><span className="inline-flex items-center gap-1.5"><MapPin size={16} aria-hidden />{[p.area, p.city].filter(Boolean).join(', ')}</span>{!!p.rentalCount && <span>Rented {plural(p.rentalCount, 'time')}</span>}</div>
          <p className="mt-6 text-[17px] leading-relaxed whitespace-pre-line">{p.description}</p></div>
          {p.requiresEnhancedKyc && <div className="mt-6"><Notice tone="warn" title="High-value item">Renters need enhanced verification, which adds a proof of address.</Notice></div>}
          <section className="card mt-5 p-6 sm:p-7"><h2 className="text-xl font-semibold">Details</h2><dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">{facts.map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="tnum mt-0.5 font-medium text-ink">{v}</dd></div>)}</dl></section>
          {!!p.accessories?.length && <section className="card mt-5 p-6 sm:p-7"><h2 className="text-xl font-semibold">Included</h2><ul className="mt-4 grid gap-2.5 sm:grid-cols-2">{p.accessories.map((a: string) => <li key={a} className="flex items-center gap-2.5"><Check size={17} className="text-pine" aria-hidden />{a}</li>)}</ul></section>}
          <section className="card mt-5 p-6 sm:p-7"><h2 className="text-xl font-semibold">Handover</h2><ul className="mt-4 space-y-2.5">{p.pickup && <li className="flex items-center gap-2.5"><Package size={18} className="text-pine" aria-hidden />Pick up in {p.area ?? p.city}. The exact spot is agreed in messages.</li>}{p.delivery && <li className="flex items-center gap-2.5"><Truck size={18} className="text-pine" aria-hidden />Delivery {p.deliveryFee ? `for ${inr(p.deliveryFee)}` : 'at no charge'}</li>}</ul></section>
          {p.terms && <section className="card mt-5 p-6 sm:p-7"><h2 className="text-xl font-semibold">Owner’s terms</h2><p className="mt-3 whitespace-pre-line">{p.terms}</p></section>}
          <section className="card mt-5 flex flex-wrap items-center gap-5 p-6 sm:p-7"><Avatar name={p.owner.name} src={p.owner.avatarUrl} size={60} /><div className="min-w-0 flex-1 basis-56"><h2 className="text-lg font-semibold">{p.owner.name}</h2><div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1"><Rating value={p.owner.ownerRating} count={p.owner.ownerRatingCount} />{p.owner.kycStatus === 'VERIFIED' && <VerifiedMark />}</div>{p.owner.bio && <p className="mt-2 text-[15px]">{p.owner.bio}</p>}</div><Link href={`/owners/${p.owner._id}`} className="btn-ghost">View profile</Link></section>
          <section className="card mt-5 p-6 sm:p-7" id="reviews"><h2 className="text-xl font-semibold">Reviews</h2>
            {reviews?.items.length ? <ul className="mt-2 divide-y divide-line">{reviews.items.map((r: any) => <li key={r._id} className="py-5"><div className="flex items-center gap-3"><Avatar name={r.author?.name} src={r.author?.avatarUrl} size={38} /><div className="flex-1"><p className="font-semibold text-ink">{r.author?.name}</p><p className="text-[13px] text-muted">{fmtDate(r.createdAt)}</p></div><Badge tone="mute">Product {r.productRating}/5</Badge><ReportButton path={`/reviews/${r._id}/report`} what="review" /></div><p className="mt-3">{r.comment}</p></li>)}</ul> : <p className="mt-3">No reviews yet. They appear after a rental is completed.</p>}</section>
        </div>
        <div><div className="lg:sticky lg:top-24"><BookingPanel product={p} initial={initial} /></div></div>
      </div>
      {!!p.related.length && <section className="mt-20"><h2 className="mb-7 text-2xl font-bold">More in {p.category.name.toLowerCase()}</h2><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{p.related.map((r: any) => <ProductCard key={r._id} p={r} />)}</div></section>}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between border-t border-line bg-white px-4 py-3 lg:hidden"><p><span className="tnum font-display text-xl font-bold text-ink">{inr(p.rates.daily)}</span> a day</p><a href="#book" className="btn-sun">Rent now</a></div>
    </div></div>
  );
}
