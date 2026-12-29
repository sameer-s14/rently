/**
 * Rentals are booked by calendar day in India time. Days travel as `YYYY-MM-DD`
 * strings, which sort correctly and avoid timezone drift. Ranges are inclusive.
 */
const DAY_MS = 86_400_000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export const isDay = (v: unknown): v is string =>
  typeof v === 'string' && DAY_RE.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;

export const today = (now: Date = new Date()): string => new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);

export const addDays = (day: string, n: number): string => new Date(Date.parse(day) + n * DAY_MS).toISOString().slice(0, 10);

/** Days from a to b (0 when equal, negative when b is earlier). */
export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);

/** Number of rental days, counting both ends. */
export const rentalDays = (start: string, end: string): number => daysBetween(start, end) + 1;

export const eachDay = (start: string, end: string): string[] => {
  const n = rentalDays(start, end);
  return Array.from({ length: Math.max(0, n) }, (_, i) => addDays(start, i));
};

/** A day as people write it, such as 2 Jan 2027. For messages. */
export const sayDay = (day: string): string => new Date(day).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
