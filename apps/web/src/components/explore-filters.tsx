'use client';
import { addDays, today } from '@rently/shared';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { label } from '@/lib/format';
import { Button, cx, Modal } from './ui';

const CONDITIONS = ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR'];

function useFilters() {
  const router = useRouter();
  const params = useSearchParams();
  const [busy, go] = useTransition();
  const set = (change: Record<string, string>) => {
    const q = new URLSearchParams(params);
    for (const [k, v] of Object.entries(change)) if (v) q.set(k, v); else q.delete(k);
    q.delete('page');
    go(() => router.push(`/explore?${q}`, { scroll: false }));
  };
  return { params, set, busy, clear: () => go(() => router.push('/explore', { scroll: false })) };
}

function Fields({ categories, cities }: { categories: any[]; cities: string[] }) {
  const { params, set } = useFilters();
  const get = (k: string) => params.get(k) ?? '';
  const [dates, setDates] = useState({ from: get('from'), to: get('to') });
  const [price, setPrice] = useState({ minPrice: get('minPrice'), maxPrice: get('maxPrice') });
  const key = params.toString();
  useEffect(() => { setDates({ from: get('from'), to: get('to') }); setPrice({ minPrice: get('minPrice'), maxPrice: get('maxPrice') }); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = get('condition').split(',').filter(Boolean);
  const changeDate = (k: 'from' | 'to', v: string) => {
    const next = { ...dates, [k]: v };
    if (next.from && next.to && next.to < next.from) next[k === 'from' ? 'to' : 'from'] = v;
    setDates(next);
    if (!!next.from === !!next.to) set(next);
  };
  const legend = 'mb-2 font-display text-sm font-semibold text-ink';
  return (
    <div className="space-y-6">
      <fieldset><legend className={legend}>Category</legend><div className="space-y-0.5">{[{ slug: '', name: 'All categories' }, ...categories].map((c) => <button key={c.slug} type="button" aria-pressed={get('category') === c.slug} onClick={() => set({ category: c.slug })} className={cx('flex w-full justify-between rounded-lg px-3 py-2 text-left text-sm transition', get('category') === c.slug ? 'bg-pine-50 font-semibold text-pine' : 'hover:bg-mist')}>{c.name}{c.productCount != null && <span className="tnum font-normal text-muted">{c.productCount}</span>}</button>)}</div></fieldset>
      <fieldset><legend className={legend}>Available between</legend><div className="grid gap-2"><input type="date" aria-label="From" className="field" min={today()} max={addDays(today(), 365)} value={dates.from} onChange={(e) => changeDate('from', e.target.value)} /><input type="date" aria-label="To" className="field" min={dates.from || today()} max={addDays(today(), 365)} value={dates.to} onChange={(e) => changeDate('to', e.target.value)} /></div></fieldset>
      <label className="block"><span className={cx(legend, 'block')}>City</span><select className="field" value={get('city')} onChange={(e) => set({ city: e.target.value })}><option value="">Anywhere</option>{cities.map((c) => <option key={c}>{c}</option>)}</select></label>
      <form onSubmit={(e) => { e.preventDefault(); set(price); }}><fieldset><legend className={legend}>Price a day (₹)</legend><div className="flex items-center gap-2"><input type="number" min={0} inputMode="numeric" aria-label="Lowest price" placeholder="Min" className="field px-3" value={price.minPrice} onChange={(e) => setPrice({ ...price, minPrice: e.target.value })} /><input type="number" min={0} inputMode="numeric" aria-label="Highest price" placeholder="Max" className="field px-3" value={price.maxPrice} onChange={(e) => setPrice({ ...price, maxPrice: e.target.value })} /><button className="btn-ghost px-3">Set</button></div></fieldset></form>
      <fieldset><legend className={legend}>Condition</legend>{CONDITIONS.map((c) => <label key={c} className="flex min-h-9 cursor-pointer items-center gap-3 text-sm"><input type="checkbox" className="h-4.5 w-4.5 accent-pine" checked={chosen.includes(c)} onChange={(e) => set({ condition: (e.target.checked ? [...chosen, c] : chosen.filter((x) => x !== c)).join(',') })} />{label(c)}</label>)}</fieldset>
      <label className="block"><span className={cx(legend, 'block')}>Rating</span><select className="field" value={get('minRating')} onChange={(e) => set({ minRating: e.target.value })}><option value="">Any rating</option><option value="3">3 and up</option><option value="4">4 and up</option><option value="4.5">4.5 and up</option></select></label>
    </div>
  );
}

export function ExploreBar({ categories, cities, total }: { categories: any[]; cities: string[]; total: number }) {
  const { params, set, busy, clear } = useFilters();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(params.get('q') ?? '');
  useEffect(() => setText(params.get('q') ?? ''), [params]);
  const active = [...params.keys()].filter((k) => !['page', 'sort'].includes(k)).length;
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <form role="search" className="relative min-w-60 flex-1" onSubmit={(e) => { e.preventDefault(); set({ q: text.trim() }); }}><Search size={18} className="absolute top-3.5 left-3.5 text-muted" aria-hidden /><input className="field pr-10 pl-10.5" placeholder="Search products, brands or cities" aria-label="Search" value={text} onChange={(e) => setText(e.target.value)} />{text && <button type="button" aria-label="Clear search" className="absolute top-1.5 right-1.5 rounded-lg p-2 hover:bg-mist" onClick={() => { setText(''); set({ q: '' }); }}><X size={16} /></button>}</form>
        <Button className="btn-ghost lg:hidden" onClick={() => setOpen(true)}><SlidersHorizontal size={17} aria-hidden />Filters</Button>
        <select aria-label="Sort by" className="field w-auto" value={params.get('sort') ?? 'newest'} onChange={(e) => set({ sort: e.target.value })}><option value="newest">Newest</option><option value="popular">Most rented</option><option value="rating">Highest rated</option><option value="price_asc">Price, low to high</option><option value="price_desc">Price, high to low</option></select>
      </div>
      <div className={cx('mt-4 flex min-h-9 items-center gap-4 text-sm', busy && 'opacity-60')} aria-live="polite"><p><span className="tnum font-semibold text-ink">{total}</span> {total === 1 ? 'product' : 'products'}</p>{active > 0 && <button type="button" className="link py-1" onClick={clear}>Clear filters</button>}</div>
      <Modal open={open} onClose={() => setOpen(false)} title="Filters"><Fields categories={categories} cities={cities} /><Button className="btn-primary mt-7 w-full" onClick={() => setOpen(false)}>Show {total} {total === 1 ? 'product' : 'products'}</Button></Modal>
    </>
  );
}
export const ExploreSidebar = (p: { categories: any[]; cities: string[] }) => <aside className="hidden lg:block" aria-label="Filters"><Fields {...p} /></aside>;
