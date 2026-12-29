import 'server-only';
import { cache } from 'react';

const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');

/** Public data for server-rendered pages. Null means not found; anything else throws to the error page. */
export const load = cache(async <T = any>(path: string): Promise<T | null> => {
  const res = await fetch(`${API_URL}/api${path}`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`API answered ${res.status} for ${path}`);
  return res.json();
});
