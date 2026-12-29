'use client';
import { useQuery } from '@tanstack/react-query';
import { addDays, eachDay, Fulfilment, rentalDays, RentalUnit, today } from '@rently/shared';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { useAuth, useLoginRedirect } from '@/lib/auth';
import { fmtRange, inr, plural } from '@/lib/format';
import { Calendar } from './calendar';
import { Button, cx, Notice, Spinner } from './ui';

export const PriceLines = ({ q, unit, hours }: { q: any; unit?: string; hours?: number }) => (
  <dl className="tnum space-y-2 text-sm">
    {[[`Rental, ${unit === RentalUnit.HOUR ? plural(hours ?? 1, 'hour') : plural(q.days, 'day')}`, q.rental], ['Service fee', q.serviceFee], ...(q.deliveryFee ? [['Delivery', q.deliveryFee]] : []), ['Refundable deposit', q.deposit]].map(([k, v]) => <div key={k as string} className="flex justify-between gap-3"><dt>{k}</dt><dd className="text-ink">{inr(v as number)}</dd></div>)}
    <div className="flex justify-between gap-3 border-t border-line pt-3 font-display text-base font-semibold text-ink"><dt>Total to pay</dt><dd>{inr(q.total)}</dd></div>
  </dl>
);

export function BookingPanel({ product, initial }: { product: any; initial: Record<string, string | undefined> }) {
  const { user } = useAuth();
  const router = useRouter();
  const login = useLoginRedirect();
  const now = today();
  const busy = useMemo(() => new Set<string>(product.unavailableDates), [product.unavailableDates]);
  const clean = (d?: string) => (d && d >= now && !busy.has(d) ? d : '');
  const [start, setStart] = useState(clean(initial.start));
  const [end, setEnd] = useState(clean(initial.end));
  const [mode, setMode] = useState<string>(initial.fulfilment === 'DELIVERY' && product.delivery ? 'DELIVERY' : product.pickup ? 'PICKUP' : 'DELIVERY');
  const [unit, setUnit] = useState<string>(initial.unit === 'HOUR' && product.rates.hourly ? 'HOUR' : 'DAY');
  const [hours, setHours] = useState(Number(initial.hours) || 3);
  const [hint, setHint] = useState('');
  const hourly = unit === RentalUnit.HOUR;
  const own = !!user && user._id === product.owner._id;

  const pick = (d: string) => {
    setHint('');
    if (hourly) { setStart(d); setEnd(d); return; }
    if (!start || end || d < start) { setStart(d); setEnd(''); return; }
    if (eachDay(start, d).some((x) => busy.has(x))) { setHint('Those dates cross a booked day, so we started again from your last pick.'); setStart(d); setEnd(''); return; }
    const n = rentalDays(start, d);
    if (n < product.minDays) { setHint(`The shortest rental is ${product.minDays} days.`); setEnd(addDays(start, product.minDays - 1) <= addDays(now, 365) && !eachDay(start, addDays(start, product.minDays - 1)).some((x) => busy.has(x)) ? addDays(start, product.minDays - 1) : ''); return; }
    if (n > product.maxDays) { setHint(`The longest rental is ${product.maxDays} days.`); return; }
    setEnd(d);
  };
  const q = useQuery({
    queryKey: ['quote', product._id, start, end, mode, unit, hourly && hours], enabled: !!start && !!end, placeholderData: (p: any) => p,
    queryFn: () => api('/bookings/quote', { body: { product: product._id, startDate: start, endDate: end, fulfilment: mode, unit, ...(hourly && { hours }) } }),
  });
  const rent = () => {
    if (!start || !end) { setHint(hourly ? 'Choose a day first.' : start ? 'Choose the last day of your rental.' : 'Choose your dates first.'); document.getElementById('dates')?.scrollIntoView({ block: 'center' }); return; }
    const next = `/book/${product._id}?${new URLSearchParams({ start, end, fulfilment: mode, unit, ...(hourly && { hours: String(hours) }) })}`;
    if (user) router.push(next); else login(next);
  };
  const look = (d: string) => {
    if (busy.has(d)) return 'text-muted/50 line-through';
    if (d < now) return 'text-muted/40';
    const edge = d === start || d === end;
    const inside = start && end && d > start && d < end;
    return cx(edge ? 'rounded-lg bg-pine font-semibold text-white' : inside ? 'bg-pine-100 text-pine' : 'rounded-lg text-ink hover:bg-pine-50');
  };
  const choice = (on: boolean) => cx('min-h-10 flex-1 rounded-lg px-3 text-sm font-semibold transition', on ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink');
  return (
    <div id="book" className="card scroll-mt-28 p-5 shadow-card sm:p-6">
      <p><span className="tnum font-display text-3xl font-bold text-ink">{inr(hourly ? product.rates.hourly : product.rates.daily)}</span> {hourly ? 'an hour' : 'a day'}</p>
      {!!(product.rates.weekly || product.rates.monthly) && !hourly && <p className="tnum mt-1 text-sm text-muted">{[product.rates.weekly && `${inr(product.rates.weekly)} a week`, product.rates.monthly && `${inr(product.rates.monthly)} a month`].filter(Boolean).join(', ')}</p>}
      {product.rates.hourly && <div className="mt-4 flex rounded-xl bg-mist p-1" role="group" aria-label="Rent by">{[['DAY', 'By the day'], ['HOUR', 'By the hour']].map(([v, t]) => <button key={v} type="button" aria-pressed={unit === v} className={choice(unit === v)} onClick={() => { setUnit(v); setHint(''); if (v === 'HOUR' && start) setEnd(start); else setEnd(''); }}>{t}</button>)}</div>}
      <div className="mt-4" id="dates"><Calendar onPick={pick} disabled={(d) => d < now || busy.has(d) || d > addDays(now, 365)} look={look} initial={start} describe={(d) => (busy.has(d) ? 'not available' : d === start ? 'first day' : d === end ? 'last day' : 'available')} /></div>
      <p className="mt-2 min-h-5 text-sm" aria-live="polite">{hint ? <span className="text-rust">{hint}</span> : start && end ? <span className="font-medium text-ink">{fmtRange(start, end)}</span> : start ? 'Now choose the last day.' : <span className="text-muted">Choose {hourly ? 'a day' : 'your first and last day'}. {product.minDays > 1 && !hourly && `At least ${product.minDays} days.`}</span>}</p>
      {hourly && <label className="mt-3 flex items-center justify-between gap-3 text-sm font-medium text-ink">Hours<select value={hours} onChange={(e) => setHours(+e.target.value)} className="field w-28">{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label>}
      {product.pickup && product.delivery && <div className="mt-3 flex rounded-xl bg-mist p-1" role="group" aria-label="Handover">{[[Fulfilment.PICKUP, 'Pick up'], [Fulfilment.DELIVERY, `Delivery${product.deliveryFee ? `, ${inr(product.deliveryFee)}` : ''}`]].map(([v, t]) => <button key={v} type="button" aria-pressed={mode === v} className={choice(mode === v)} onClick={() => setMode(v)}>{t}</button>)}</div>}
      <div className="my-5 border-t border-line pt-5">
        {q.error ? <Notice tone="bad">{q.error instanceof ApiError ? q.error.message : 'The price could not be worked out.'}</Notice> : q.data && start && end ? <div className={cx(q.isFetching && 'opacity-60')}><PriceLines q={q.data} unit={unit} hours={hours} /></div>
          : q.isFetching ? <Spinner /> : <p className="flex justify-between text-sm"><span>Refundable deposit</span><span className="tnum text-ink">{inr(product.deposit)}</span></p>}
      </div>
      {own ? <Notice>This is your own listing.</Notice> : <><Button className="btn-sun w-full text-base" onClick={rent} disabled={!!q.error}>Rent now</Button><p className="mt-3 text-center text-[13px] text-muted">You pay only after the owner accepts.</p></>}
    </div>
  );
}
