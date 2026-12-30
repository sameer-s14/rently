import { Camera, FileSignature, Quote, ShieldCheck, Wallet } from 'lucide-react';
import Link from 'next/link';
import { Hero, RentOrBuy, Reveal, Showcase } from '@/components/home';
import { ProductCard } from '@/components/product-card';
import { Img, Rating } from '@/components/ui';
import { plural } from '@/lib/format';
import { load } from '@/lib/server';

export const dynamic = 'force-dynamic';

const STEPS = [['tent', 'Pick your dates', 'Search by city and date. The calendar shows what is free, and the full price appears before you ask.'], ['desk', 'Pay and sign', 'Once the owner accepts, pay the rental and deposit, then sign one short agreement together.'], ['canon-dslr', 'Collect and return', 'Check the condition photos at handover. Bring it back on time and your deposit is released.']];
const SAFETY = [
  [ShieldCheck, 'Identity checks on both sides', 'Owners and renters are verified before they can deal with each other.'], [Camera, 'Condition photos, twice', 'Photos before and after are locked once submitted, so nobody can change them later.'],
  [Wallet, 'Deposits held in the middle', 'The deposit is released after inspection, not at anyone’s discretion.'], [FileSignature, 'A clear agreement', 'Late fees, damage and cancellation are written down and signed before handover.'],
] as const;
const Band = ({ className, children }: { className: string; children: React.ReactNode }) => <div className={`mt-24 pb-24 [&>section]:mt-0 [&>section]:pt-20 ${className}`}>{children}</div>;
const Section = ({ title, link, children }: { title: string; link?: [string, string]; children: React.ReactNode }) => (
  <section className="wrap mt-24"><div className="mb-8 flex items-end justify-between gap-4"><h2 className="text-3xl font-bold sm:text-4xl">{title}</h2>{link && <Link href={link[0]} className="link shrink-0 py-1">{link[1]}</Link>}</div>{children}</section>
);

export default async function Home() {
  const [categories, popular, recent, facets, reviews, cameras] = await Promise.all([load<any[]>('/categories'), load('/products?sort=popular&limit=4'), load('/products?sort=newest&limit=8'), load('/products/facets'), load<any[]>('/reviews/featured'), load('/products?category=cameras&sort=popular&limit=1')]);
  const shown = new Set(popular?.items.map((p: any) => p._id));
  const fresh = recent?.items.filter((p: any) => !shown.has(p._id)).slice(0, 4) ?? [];
  // Different reviewers and different words, so the row does not repeat itself.
  const quotes = (reviews ?? []).filter((r, i, all) => all.findIndex((x) => x.author?._id === r.author?._id || x.comment === r.comment) === i).slice(0, 3);
  return (
    <>
      <Hero cities={facets?.cities ?? []} />
      {!!categories?.length && <Section title="Browse by category" link={['/categories', 'All categories']}>
        <ul className="grid auto-rows-[150px] grid-cols-2 gap-3 sm:auto-rows-[190px] sm:gap-4 lg:grid-cols-4">
          {categories?.map((c, i) => (
            <li key={c._id} className={`group relative overflow-hidden rounded-3xl bg-mist ${i === 0 ? 'col-span-2 row-span-2' : i === 5 ? 'lg:col-span-2' : ''} ${i === categories.length - 1 && categories.length % 2 === 0 ? 'max-lg:col-span-2' : ''}`}>
              <Img src={c.imageUrl} alt="" sizes={i === 0 ? '(max-width: 1024px) 100vw, 50vw' : '(max-width: 1024px) 50vw, 25vw'} className="transition duration-500 group-hover:scale-105" /><div className="absolute inset-0 bg-linear-to-t from-ink/80 via-ink/15 to-transparent" />
              <div className="absolute inset-x-4 bottom-3.5 text-white"><Link href={`/explore?category=${c.slug}`} className="font-display text-lg font-semibold after:absolute after:-inset-x-4 after:-inset-y-96 sm:text-xl">{c.name}</Link><p className="text-sm text-white/80">{plural(c.productCount, 'listing')}</p></div>
            </li>
          ))}
        </ul>
      </Section>}
      {!!popular?.items.length && <Section title="Popular right now" link={['/explore?sort=popular', 'See more']}><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{popular?.items.map((p: any) => <ProductCard key={p._id} p={p} />)}</div></Section>}
      <Showcase />
      {!!fresh.length && <Section title="Recently listed" link={['/explore', 'See more']}><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{fresh.map((p: any) => <ProductCard key={p._id} p={p} />)}</div></Section>}
      <Band className="bg-sun-100">
      <Section title="How it works" link={['/how-it-works', 'Read the full guide']}>
        <ol className="grid gap-6 md:grid-cols-3">{STEPS.map(([photo, t, d], i) => <li key={t}><Reveal delay={i * 0.08} className="h-full overflow-hidden rounded-3xl bg-white"><div className="relative aspect-[16/10]"><Img src={`/products/${photo}.jpg`} alt="" sizes="(max-width: 768px) 100vw, 33vw" /><span className="tnum absolute bottom-0 left-6 flex h-12 w-12 translate-y-1/2 items-center justify-center rounded-full bg-sun font-display text-lg font-bold text-ink ring-4 ring-white">{i + 1}</span></div><div className="p-6 pt-10"><h3 className="text-xl font-semibold">{t}</h3><p className="mt-2">{d}</p></div></Reveal></li>)}</ol>
      </Section>
      </Band>
      <Section title="Is it worth buying?"><RentOrBuy product={cameras?.items[0] ?? popular?.items[0]} /></Section>
      <section className="wrap mt-24">
        <div className="on-dark grid items-stretch overflow-hidden rounded-3xl bg-pine md:grid-cols-2">
          <div className="p-8 sm:p-14"><h2 className="text-3xl font-bold text-white sm:text-4xl">Your cupboard could be earning</h2><p className="mt-4 max-w-md text-lg text-white/80">List something you rarely use. You set the price, the deposit and the dates, and you approve every request.</p><Link href="/become-owner" className="btn-sun mt-8">Become an owner</Link></div>
          <div className="relative min-h-64"><Img src="/products/seafoam-guitar.jpg" alt="An electric guitar resting on its amplifier" sizes="(max-width: 768px) 100vw, 50vw" /></div>
        </div>
      </section>
      <Band className="bg-pine-50">
      <Section title="Built so strangers can trust each other" link={['/trust', 'Trust and safety']}>
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{SAFETY.map(([Icon, t, d]) => <li key={t} className="rounded-3xl bg-white p-6"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-pine text-sun"><Icon size={24} aria-hidden /></span><h3 className="mt-5 text-lg font-semibold">{t}</h3><p className="mt-1.5 text-[15px]">{d}</p></li>)}</ul>
      </Section>
      </Band>
      {!!quotes.length && (
        <Section title="From recent renters">
          <ul className={`grid gap-5 ${quotes.length === 2 ? 'md:grid-cols-2' : quotes.length > 2 ? 'md:grid-cols-3' : ''}`}>{quotes.map((r) => (
            <li key={r._id} className="flex flex-col overflow-hidden rounded-3xl border border-line bg-white">{r.product?.images?.[0]?.url && <div className="relative h-44"><Img src={r.product.images[0].url} alt="" sizes="(max-width: 768px) 100vw, 50vw" /></div>}<div className="flex flex-1 flex-col p-7"><Quote size={24} className="fill-sun text-sun" aria-hidden /><p className="mt-4 flex-1 text-[17px] text-ink">{r.comment}</p>
              <div className="mt-6 flex items-end justify-between gap-3 text-sm"><p><span className="block font-semibold text-ink">{r.author?.name}</span>rented <Link href={`/products/${r.product?._id}`} className="link">{r.product?.name}</Link></p><Rating value={r.overall} count={1} className="[&>span:last-child]:hidden" /></div></div></li>
          ))}</ul>
          <p className="mt-4 text-[13px] text-muted">Reviews come from the sample data in this demo.</p>
        </Section>
      )}
    </>
  );
}
