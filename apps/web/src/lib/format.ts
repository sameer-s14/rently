import { BookingStatus as B } from '@rently/shared';

export const inr = (n?: number | null) => `₹${Math.round(n ?? 0).toLocaleString('en-IN')}`;
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

/** Calendar days are plain YYYY-MM-DD, so format them in UTC to avoid a shift. */
export const fmtDay = (d?: string | null, year = false) => (d ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', ...(year && { year: 'numeric' }) }) : '');
export const fmtRange = (a: string, b: string) => (a === b ? fmtDay(a, true) : `${fmtDay(a)} to ${fmtDay(b, true)}`);
export const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const fmtTime = (d?: string | null) => (d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');
export const ago = (d: string) => {
  const m = Math.floor((Date.now() - Date.parse(d)) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.floor(m / 60)} hr ago`;
  return m < 10_080 ? `${plural(Math.floor(m / 1440), 'day')} ago` : fmtDate(d);
};

const LABELS: Record<string, string> = {
  [B.REQUESTED]: 'Awaiting owner', [B.ACCEPTED]: 'Accepted, pay now', [B.PAYMENT_SUCCESS]: 'Paid', [B.AGREEMENT_PENDING]: 'Awaiting signatures', [B.RETURN_REQUESTED]: 'Being returned',
  HELD_SIMULATED: 'Held (simulated)', PENDING_APPROVAL: 'In review', KYC_APPROVED: 'KYC approved', KYC_REJECTED: 'KYC rejected', NOT_RETURNED: 'Product not returned', LIKE_NEW: 'Like new', DEMO_ID: 'Demo ID',
};
export const label = (s?: string | null) => (s ? LABELS[s] ?? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ') : '');

export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'mute';
const TONES: Record<Tone, string[]> = {
  good: ['ACTIVE', 'COMPLETED', 'APPROVED', 'VERIFIED', 'SUCCESS', 'PAYMENT_SUCCESS', 'RELEASED', 'SIGNED', 'RESOLVED', 'PAID', 'ACCEPTED_REPORT'],
  warn: ['ACCEPTED', 'PAYMENT_PENDING', 'AGREEMENT_PENDING', 'PENDING', 'PENDING_APPROVAL', 'RETURN_REQUESTED', 'UNDER_INSPECTION', 'RELEASE_PENDING', 'PARTIALLY_SIGNED', 'WAITING_FOR_RESPONSE', 'PARTIALLY_DEDUCTED', 'PARTIALLY_REFUNDED'],
  bad: ['REJECTED', 'PAYMENT_FAILED', 'FAILED', 'OVERDUE', 'DISPUTED', 'SUSPENDED', 'OPEN'], info: ['REQUESTED', 'READY_FOR_HANDOVER', 'HELD_SIMULATED', 'UNDER_REVIEW', 'SUBMITTED'], mute: [],
};
export const toneOf = (s?: string): Tone => (Object.keys(TONES) as Tone[]).find((t) => TONES[t].includes(s ?? '')) ?? 'mute';

/** Only same-site paths are allowed, so a crafted link cannot send someone elsewhere after sign-in. */
export const safeNext = (next?: string | null) => (next && /^\/(?![/\\])/.test(next) ? next : null);

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
