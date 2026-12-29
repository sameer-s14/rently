'use client';
import { addDays, today } from '@rently/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { fmtDay } from '@/lib/format';
import { cx } from './ui';

const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

/** One month of days. The parent decides what a click means and how a day looks. */
export function Calendar({ onPick, disabled, look, describe, initial }: { onPick: (day: string) => void; disabled: (day: string) => boolean; look: (day: string) => string; describe?: (day: string) => string; initial?: string }) {
  const now = today();
  const [month, setMonth] = useState((initial && initial >= now ? initial : now).slice(0, 7));
  const days = useMemo(() => {
    const first = `${month}-01`;
    const lead = (new Date(first).getUTCDay() + 6) % 7;
    const count = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
    return [...Array<null>(lead).fill(null), ...Array.from({ length: count }, (_, i) => addDays(first, i))];
  }, [month]);
  const shift = (n: number) => setMonth(new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7));
  const last = addDays(now, 365).slice(0, 7);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" className="rounded-lg p-2 hover:bg-mist disabled:opacity-30" onClick={() => shift(-1)} disabled={month <= now.slice(0, 7)} aria-label="Previous month"><ChevronLeft size={18} /></button>
        <p className="font-display font-semibold text-ink" aria-live="polite">{new Date(`${month}-01`).toLocaleDateString('en-IN', { timeZone: 'UTC', month: 'long', year: 'numeric' })}</p>
        <button type="button" className="rounded-lg p-2 hover:bg-mist disabled:opacity-30" onClick={() => shift(1)} disabled={month >= last} aria-label="Next month"><ChevronRight size={18} /></button>
      </div>
      <div className="grid grid-cols-7 text-center">
        {WEEK.map((w) => <span key={w} className="py-1.5 text-xs text-muted" aria-hidden>{w}</span>)}
        {days.map((d, i) => d ? (
          <button key={d} type="button" disabled={disabled(d)} onClick={() => onPick(d)} aria-label={`${fmtDay(d, true)}${describe ? `, ${describe(d)}` : ''}`} className={cx('tnum my-0.5 h-10 text-sm transition', look(d))}>{+d.slice(8)}</button>
        ) : <span key={`x${i}`} />)}
      </div>
    </div>
  );
}
