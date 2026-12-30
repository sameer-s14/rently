'use client';
import { useState } from 'react';
import { inr } from '@/lib/format';

export function EarnCalculator() {
  const [price, setPrice] = useState(800);
  const [days, setDays] = useState(6);
  const row = 'flex items-baseline justify-between gap-4 font-medium text-ink';
  return (
    <section className="card mt-8 grid overflow-hidden lg:grid-cols-2">
      <div className="space-y-8 p-7 sm:p-10"><h2 className="text-2xl font-bold sm:text-3xl">What could it bring in?</h2>
        <label className="block"><span className={row}>Your price for a day<span className="tnum font-display text-xl font-bold">{inr(price)}</span></span><input type="range" min={100} max={5000} step={50} value={price} onChange={(e) => setPrice(+e.target.value)} className="mt-3 w-full accent-pine" /></label>
        <label className="block"><span className={row}>Days rented each month<span className="tnum font-display text-xl font-bold">{days}</span></span><input type="range" min={1} max={25} value={days} onChange={(e) => setDays(+e.target.value)} className="mt-3 w-full accent-pine" /></label></div>
      <div className="flex flex-col justify-center bg-sun p-7 text-ink sm:p-10" aria-live="polite"><p className="font-medium">In a month</p><p className="tnum font-display text-5xl font-bold sm:text-6xl">{inr(price * days)}</p><p className="mt-3">Or {inr(price * days * 12)} over a year. This is simple arithmetic from your two numbers, not a promise.</p></div>
    </section>
  );
}
