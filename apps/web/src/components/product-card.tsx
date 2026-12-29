import Link from 'next/link';
import { cx, inr } from '@/lib/format';
import { Img, Rating } from './ui';

export function ProductCard({ p, priority }: { p: any; priority?: boolean }) {
  const free = p.availableToday;
  return (
    <article className="group relative">
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-mist">
        <Img src={p.images?.[0]?.url} alt="" sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" priority={priority} width={700} className="transition duration-500 group-hover:scale-[1.04]" />
        {free !== undefined && <span className={cx('absolute top-3 left-3 rounded-full bg-white px-2.5 py-1 text-xs font-semibold shadow-sm', free ? 'text-pine' : 'text-muted')}>{free ? 'Available today' : 'Booked today'}</span>}
      </div>
      <div className="mt-3.5 flex items-start justify-between gap-3">
        <h3 className="line-clamp-2 text-base leading-snug font-semibold tracking-normal"><Link href={`/products/${p._id}`} className="after:absolute after:inset-0 after:rounded-2xl">{p.name}</Link></h3>
        {!!p.ratingCount && <Rating value={p.ratingAvg} count={p.ratingCount} className="shrink-0" />}
      </div>
      <p className="mt-0.5 text-sm text-muted">{p.category?.name} in {p.city}{p.owner?.name && `, from ${p.owner.name.split(' ')[0]}`}</p>
      <p className="tnum mt-1.5 text-sm"><span className="font-display text-base font-semibold text-ink">{inr(p.rates.daily)}</span> a day{!p.ratingCount && <span className="text-muted">, new listing</span>}</p>
    </article>
  );
}
