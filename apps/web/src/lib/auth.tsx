'use client';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, post, refreshSession, setToken, whenSignedOut } from './api';

export interface Me {
  _id: string; email: string; name: string; roles: string[]; emailVerified: boolean; phone?: string; bio?: string; city?: string; avatarUrl?: string; kycStatus: string; kycLevel?: string; kycExpiresAt?: string;
  ownerRating: number; ownerRatingCount: number; renterRating: number; renterRatingCount: number; createdAt: string;
}
interface Ctx {
  user: Me | null; ready: boolean; isOwner: boolean; isAdmin: boolean;
  signIn: (path: string, body: object) => Promise<Me & { demoLink?: string }>; signOut: () => Promise<void>; reload: () => Promise<void>;
}
const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const cache = useQueryClient();

  useEffect(() => {
    whenSignedOut(() => { setUser(null); cache.clear(); });
    refreshSession().then((s) => setUser(s?.user ?? null)).catch(() => undefined).finally(() => setReady(true));
  }, [cache]);

  const signIn = useCallback(async (path: string, body: object) => {
    const s = await post(path, body);
    cache.clear();
    setToken(s.accessToken);
    setUser(s.user);
    return { ...s.user, demoLink: s.demoLink };
  }, [cache]);
  const signOut = useCallback(async () => {
    await post('/auth/logout').catch(() => undefined);
    setToken(null);
    setUser(null);
    cache.clear();
  }, [cache]);
  const reload = useCallback(async () => setUser(await api('/auth/me')), []);

  const value = useMemo(() => ({ user, ready, isOwner: !!user?.roles.includes('OWNER'), isAdmin: !!user?.roles.includes('ADMIN'), signIn, signOut, reload }), [user, ready, signIn, signOut, reload]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const c = useContext(AuthContext);
  if (!c) throw new Error('useAuth needs AuthProvider');
  return c;
}

/** Returns a function that sends guests to sign in, then back to exactly where they were. */
export function useLoginRedirect() {
  const router = useRouter();
  return useCallback((next?: string) => router.push(`/login?next=${encodeURIComponent(next ?? window.location.pathname + window.location.search + window.location.hash)}`), [router]);
}

export function RequireAuth({ role, children }: { role?: 'OWNER' | 'ADMIN'; children: React.ReactNode }) {
  const { user, ready } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const go = useLoginRedirect();
  const denied = !!user && !!role && !user.roles.includes(role);
  useEffect(() => {
    if (ready && !user) go();
    else if (denied) router.replace(role === 'OWNER' ? '/become-owner' : '/dashboard');
  }, [ready, user, denied, role, go, router, path]);
  if (!ready || !user || denied) return <div className="wrap py-20" role="status"><span className="sr-only">Loading</span><div className="h-40 animate-pulse rounded-2xl bg-mist" /></div>;
  return children;
}
