'use client';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, mayHaveSession, post, refreshSession, setToken, whenSignedOut } from './api';

export interface Me {
  _id: string; email: string; name: string; roles: string[]; emailVerified: boolean; phone?: string; bio?: string; city?: string; avatarUrl?: string; kycStatus: string; kycLevel?: string; kycExpiresAt?: string;
  ownerRating: number; ownerRatingCount: number; renterRating: number; renterRatingCount: number; createdAt: string;
}
interface Ctx {
  user: Me | null; ready: boolean; failed: boolean; retry: () => void; isOwner: boolean; isAdmin: boolean;
  signIn: (path: string, body: object) => Promise<Me & { demoLink?: string }>; signOut: () => Promise<void>; reload: () => Promise<void>;
}
const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  // True when the server could not say who this is, which is not the same as signed out.
  const [failed, setFailed] = useState(false);
  const cache = useQueryClient();

  const restore = useCallback(() => {
    setFailed(false);
    if (!mayHaveSession()) return setReady(true);
    void refreshSession().then((s) => setUser(s?.user ?? null)).catch(() => setFailed(true)).finally(() => setReady(true));
  }, []);
  useEffect(() => {
    whenSignedOut(() => { setUser(null); cache.clear(); });
    restore();
  }, [cache, restore]);

  const signIn = useCallback(async (path: string, body: object) => {
    const s = await post(path, body);
    cache.clear();
    setToken(s.accessToken);
    setUser(s.user);
    setFailed(false);
    return { ...s.user, demoLink: s.demoLink };
  }, [cache]);
  const signOut = useCallback(async () => {
    await post('/auth/logout').catch(() => undefined);
    setToken(null);
    setUser(null);
    cache.clear();
  }, [cache]);
  const reload = useCallback(async () => setUser(await api('/auth/me')), []);

  const value = useMemo(() => ({ user, ready, failed, retry: restore, isOwner: !!user?.roles.includes('OWNER'), isAdmin: !!user?.roles.includes('ADMIN'), signIn, signOut, reload }), [user, ready, failed, restore, signIn, signOut, reload]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const c = useContext(AuthContext);
  if (!c) throw new Error('useAuth needs AuthProvider');
  return c;
}

/** Renting and lending are separate areas of the site. This says which one the visitor is in. */
export function useSide() {
  const path = usePathname();
  const owner = path === '/owner' || path.startsWith('/owner/');
  return { side: owner ? ('owner' as const) : ('renter' as const), base: owner ? '/owner' : '/dashboard', bookings: owner ? '/owner/bookings' : '/bookings' };
}

/** Returns a function that sends guests to sign in, then back to exactly where they were. */
export function useLoginRedirect() {
  const router = useRouter();
  const door = useSide().side === 'owner' ? '/owner/login' : '/login';
  return useCallback((next?: string) => router.push(`${door}?next=${encodeURIComponent(next ?? window.location.pathname + window.location.search + window.location.hash)}`), [router, door]);
}

export function RequireAuth({ role, children }: { role?: 'OWNER' | 'ADMIN'; children: React.ReactNode }) {
  const { user, ready, failed, retry } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const go = useLoginRedirect();
  const denied = !!user && !!role && !user.roles.includes(role);
  useEffect(() => {
    if (ready && !user && !failed) go();
    else if (denied) router.replace(role === 'OWNER' ? '/become-owner' : '/dashboard');
  }, [ready, user, failed, denied, role, go, router, path]);
  if (ready && failed && !user) return <div className="wrap py-20" role="alert"><p className="text-lg font-semibold text-ink">We could not reach the server</p><p className="mt-1">You are still signed in. Please try again in a moment.</p><button type="button" className="btn-primary mt-5" onClick={retry}>Try again</button></div>;
  if (!ready || !user || denied) return <div className="wrap py-20" role="status"><span className="sr-only">Loading</span><div className="h-40 animate-pulse rounded-2xl bg-mist" /></div>;
  return children;
}
