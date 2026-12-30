'use client';
import { motion } from 'framer-motion';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { addDays, today } from '@rently/shared';
import { inr } from '@/lib/format';
import { PhotoRing } from './photo-ring';
import { cx, Img } from './ui';

export const Reveal = ({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) => (
  <motion.div className={className} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.5, delay, ease: [0.2, 0.7, 0.2, 1] }}>{children}</motion.div>
);

export function Hero({ cities }: { cities: string[] }) {
  return (
    <>
    <section className="on-dark relative overflow-hidden bg-pine">
      <div className="wrap grid items-center gap-x-8 pt-12 pb-24 lg:min-h-[600px] lg:grid-cols-[1.05fr_1fr] lg:pt-14 lg:pb-28">
        <div className="relative z-10">
          <h1 className="text-[clamp(2.6rem,6.2vw,4.75rem)] leading-[1.02] font-bold text-white">Use it this weekend. Give it back on Monday.</h1>
          <p className="mt-5 max-w-lg text-lg text-white/80">Cameras, consoles, cycles and more, rented by the day from verified people in your city.</p>
          <div className="mt-8 flex flex-wrap gap-3"><Link href="/explore" className="btn-sun">Explore products</Link></div>
        </div>
        <div className="pointer-events-none absolute top-1/2 right-0 hidden h-[640px] w-[640px] -translate-y-1/2 rounded-full bg-pine-700/70 lg:block" aria-hidden />
        <PhotoRing className="mt-6 h-[345px] sm:h-[420px] lg:mt-0 lg:h-[520px]" />
      </div>
    </section>
    <div className="wrap relative z-20 -mt-14"><SearchBar cities={cities} /></div>
    </>
  );
}

function SearchBar({ cities }: { cities: string[] }) {
  const router = useRouter();
  const [from, setFrom] = useState('');
  const start = today();
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const q = new URLSearchParams();
    for (const [k, v] of f) if (v) q.set(k, String(v));
    // One date alone means a single day.
    if (q.has('from') !== q.has('to')) { const d = (q.get('from') ?? q.get('to'))!; q.set('from', d); q.set('to', d); }
    router.push(`/explore?${q}`);
  };
  const input = 'w-full bg-transparent text-[15px] text-ink placeholder:text-muted focus:outline-none';
  const cell = 'block rounded-xl px-3.5 py-2 transition focus-within:bg-mist hover:bg-mist';
  return (
    <form onSubmit={submit} role="search" className="grid gap-1 rounded-3xl border border-line bg-white p-3 shadow-pop sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_auto] lg:items-center">
      <label className={cell}><span className="block text-xs font-semibold text-ink">What</span><input name="q" className={input} placeholder="Camera, tent, sofa" /></label>
      <label className={cell}><span className="block text-xs font-semibold text-ink">City</span><select name="city" className={input}><option value="">Anywhere</option>{cities.map((c) => <option key={c}>{c}</option>)}</select></label>
      <label className={cell}><span className="block text-xs font-semibold text-ink">From</span><input name="from" type="date" min={start} max={addDays(start, 365)} value={from} onChange={(e) => setFrom(e.target.value)} className={input} /></label>
      <label className={cell}><span className="block text-xs font-semibold text-ink">To</span><input name="to" type="date" min={from || start} max={addDays(start, 365)} className={input} /></label>
      <button className="btn-sun min-h-14 px-8 text-base sm:col-span-2 lg:col-span-1"><Search size={18} aria-hidden />Search</button>
    </form>
  );
}

const PICKS: { name: string; photos: [string, string, string]; text: string; href: string; link: string }[] = [
  { name: 'Audio', photos: ['headphones', 'wood-headphones', 'speaker'], text: 'For the long flight, the house party, or a week of testing before you buy.', href: '/explore?category=electronics', link: 'See electronics' },
  { name: 'Cameras', photos: ['sony-a7', 'nikon-d750', 'lens'], text: 'For the wedding, the trip or the first paid shoot. Bodies, lenses and drones.', href: '/explore?category=cameras', link: 'See cameras' },
  { name: 'Laptops', photos: ['macbook', 'laptop-slim', 'gaming-laptop'], text: 'For the week yours is being repaired, or a month of heavy editing.', href: '/explore?category=laptops', link: 'See laptops' },
  { name: 'Cycles', photos: ['city-bike', 'gravel-bike', 'road-bike-black'], text: 'For one long ride or a season of short ones.', href: '/explore?category=sports', link: 'See sports gear' },
  { name: 'Consoles', photos: ['ps5', 'xbox', 'ps4'], text: 'For birthdays, rainy weekends and finding out if you would really use one.', href: '/explore?category=electronics', link: 'See electronics' },
];
export function Showcase() {
  const [i, setI] = useState(0);
  const pick = PICKS[i];
  return (
    <section className="wrap mt-24">
      <div className="grid overflow-hidden rounded-3xl bg-sun-100 lg:grid-cols-[1fr_1.25fr]">
        <div className="order-2 p-7 sm:p-12 lg:order-1">
          <h2 className="text-3xl font-bold sm:text-4xl">Have a good look around</h2>
          <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Choose a kind of item">
            {PICKS.map((p, n) => <button key={p.name} type="button" aria-pressed={n === i} onClick={() => setI(n)} className={cx('min-h-10 rounded-full px-4 text-sm font-semibold transition', n === i ? 'bg-ink text-white' : 'bg-white text-ink hover:bg-white/70')}>{p.name}</button>)}
          </div>
          <motion.div key={pick.name} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="mt-7 min-h-28"><p className="max-w-md text-lg text-ink">{pick.text}</p><Link href={pick.href} className="link mt-4 inline-block py-1">{pick.link}</Link></motion.div>
        </div>
        <motion.div key={pick.name} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.45 }} className="order-1 grid h-72 grid-cols-[1.7fr_1fr] grid-rows-2 gap-1.5 sm:h-96 lg:order-2 lg:h-[440px]">
          {pick.photos.map((k, n) => <div key={k} className={cx('relative overflow-hidden', n === 0 && 'row-span-2')}><Img src={`/products/${k}.jpg`} alt="" sizes={n ? '(max-width: 1024px) 38vw, 25vw' : '(max-width: 1024px) 62vw, 40vw'} /></div>)}
        </motion.div>
      </div>
    </section>
  );
}

export function RentOrBuy({ product }: { product?: { name: string; rates: { daily: number }; _id: string } }) {
  const daily = product?.rates.daily ?? 1500;
  const [price, setPrice] = useState(120_000);
  const [days, setDays] = useState(10);
  const yearly = daily * days;
  const breakEven = Math.ceil(price / daily);
  const cheaper = yearly < price;
  const slider = 'mt-3 h-6 w-full cursor-pointer accent-pine';
  return (
    <div className="card grid shadow-card md:grid-cols-2">
      <div className="space-y-7 p-7 sm:p-9">
        <label className="block"><span className="flex justify-between gap-3 text-sm font-medium text-ink">Price to buy one<span className="tnum font-display text-base font-semibold">{inr(price)}</span></span><input type="range" min={10_000} max={300_000} step={5000} value={price} onChange={(e) => setPrice(+e.target.value)} className={slider} /></label>
        <label className="block"><span className="flex justify-between gap-3 text-sm font-medium text-ink">Days you would use it each year<span className="tnum font-display text-base font-semibold">{days}</span></span><input type="range" min={1} max={150} value={days} onChange={(e) => setDays(+e.target.value)} className={slider} /></label>
        <p className="text-sm text-muted">Uses {inr(daily)} a day{product && <>, the rate for <Link href={`/products/${product._id}`} className="link">{product.name}</Link></>}. Deposits come back, so they are left out.</p>
      </div>
      <div className="flex flex-col justify-center rounded-b-2xl bg-pine-50 p-7 sm:p-9 md:rounded-r-2xl md:rounded-bl-none" aria-live="polite">
        <p className="text-sm font-medium text-ink">Renting for a year</p><p className="tnum mt-1 font-display text-5xl font-bold text-pine">{inr(yearly)}</p>
        <p className="mt-4 text-[15px]">{cheaper ? `That is ${inr(price - yearly)} less than buying. Owning pays off only after ${breakEven.toLocaleString('en-IN')} days of use.` : `At that rate you would use it enough to buy. Owning pays off after ${breakEven.toLocaleString('en-IN')} days.`}</p>
      </div>
    </div>
  );
}
