// The browser calls /api on this site, and next.config.ts passes it on to the API server. One address
// for both keeps the sign-in cookie first-party, so it works when the two are hosted on different domains.

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message); }
}

/** Kept in memory only. The refresh cookie restores it after a reload. */
let accessToken: string | null = null;
let refreshing: Promise<any | null> | null = null;
let onSignedOut: () => void = () => undefined;
export const setToken = (t: string | null) => { accessToken = t; remember(!!t); };

/** Notes that a refresh cookie probably exists, so guests skip a call that can only fail. It holds no secret. */
const HINT = 'rently_session';
function remember(on: boolean) { try { if (on) localStorage.setItem(HINT, '1'); else localStorage.removeItem(HINT); } catch { /* storage is blocked */ } }
export function mayHaveSession() { try { return localStorage.getItem(HINT) === '1'; } catch { return true; } }
export const whenSignedOut = (fn: () => void) => { onSignedOut = fn; };

/** Several requests can fail at once. They all wait for a single refresh. */
export function refreshSession(): Promise<any | null> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
    .catch(() => { throw new ApiError('We could not reach the server. Check your connection and try again.', 0); })
    .then(async (r) => {
      if (r.status === 401 || r.status === 403) { setToken(null); return null; }
      if (!r.ok) throw new ApiError('The server is not responding. Please try again.', r.status);
      const s = await r.json();
      setToken(s.accessToken);
      return s;
    })
    .finally(() => { refreshing = null; });
  return refreshing;
}

async function send(path: string, init: RequestInit, retry = true): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...init, credentials: 'include', headers: { ...init.headers, ...(accessToken && { Authorization: `Bearer ${accessToken}` }) } });
  } catch {
    throw new ApiError('We could not reach the server. Check your connection and try again.', 0);
  }
  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    // A refresh that fails for another reason throws here, and the person stays signed in.
    if (await refreshSession()) return send(path, init, false);
    onSignedOut();
  }
  if (!res.ok) {
    const b = await res.json().catch(() => ({}));
    throw new ApiError(Array.isArray(b.message) ? b.message.map(sentence).join('. ') : b.message ?? 'Something went wrong. Please try again.', res.status, b.code);
  }
  return res;
}
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await send(path, { method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'), ...(opts.body !== undefined && { body: JSON.stringify(opts.body), headers: { 'Content-Type': 'application/json' } }) });
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}
export const post = <T = any>(path: string, body: unknown = {}) => api<T>(path, { method: 'POST', body });

export async function download(path: string, fallback: string) {
  const res = await send(path, {});
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? fallback;
  const url = URL.createObjectURL(await res.blob());
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export interface Uploaded { id: string; url: string; resourceType: string; originalName?: string }

/** XMLHttpRequest because fetch cannot report upload progress. */
export async function upload(file: File, category: string, onProgress: (percent: number) => void, retry = true): Promise<Uploaded> {
  const { status, body } = await new Promise<{ status: number; body: any }>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', '/api/media');
    x.withCredentials = true;
    if (accessToken) x.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    x.onerror = () => reject(new ApiError('The upload was interrupted.', 0));
    x.onload = () => { let b: any = {}; try { b = JSON.parse(x.responseText); } catch { /* not JSON */ } resolve({ status: x.status, body: b }); };
    const form = new FormData();
    form.append('category', category);
    form.append('file', file);
    x.send(form);
  });
  if (status === 401 && retry && (await refreshSession().catch(() => null))) return upload(file, category, onProgress, false);
  if (status === 413) throw new ApiError('The file is too large. The limit is 50 MB.', status);
  if (status >= 400) throw new ApiError([body.message].flat()[0] ?? 'The upload failed.', status);
  return body;
}

/** Turns a stored media address into one the browser can load, resized when Cloudinary hosts it. */
export function mediaUrl(url?: string | null, width?: number): string {
  if (!url) return '';
  if (width && url.includes('res.cloudinary.com') && url.includes('/image/upload/')) return url.replace('/image/upload/', `/image/upload/f_auto,q_auto,c_limit,w_${width}/`);
  if (url.includes('res.cloudinary.com') && url.includes('/video/upload/')) return url.replace('/video/upload/', '/video/upload/q_auto,c_limit,w_1280/');
  return url;
}
