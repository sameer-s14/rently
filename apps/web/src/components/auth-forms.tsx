'use client';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, Camera, Hand, ShieldCheck, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import Script from 'next/script';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, post } from '@/lib/api';
import { type Me, useAuth, useSide } from '@/lib/auth';
import { safeNext } from '@/lib/format';
import { Button, Field, Img, Notice, useAction } from './ui';

const POINTS = { renter: [CalendarCheck, 'Plans change', 'Cancel 48 hours ahead and get the full rental back.', ShieldCheck, 'Checked owners', 'Everyone is verified before they can list.', Wallet, 'Deposits come back', 'Released once the return is inspected.'], owner: [Hand, 'You approve every request', 'Nothing is booked until you say yes.', Wallet, 'Deposits on every rental', 'Held until you have inspected the item.', Camera, 'Photos before and after', 'Locked once submitted, so nobody can argue.'] } as const;
export const AuthShell = ({ title, intro, side = 'renter', children }: { title: string; intro?: React.ReactNode; side?: 'renter' | 'owner'; children: React.ReactNode }) => {
  const p = POINTS[side];
  return (
  <div className="grid lg:min-h-[calc(100dvh-72px)] lg:grid-cols-[1fr_46%] flush">
    <div className="mx-auto w-full max-w-lg px-4 py-12 sm:px-8 lg:py-16"><h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>{intro && <div className="mt-2">{intro}</div>}<div className="mt-8">{children}</div></div>
    <div className="relative hidden lg:block"><div className="sticky top-[72px] h-[calc(100dvh-72px)] overflow-hidden"><Img src={side === 'owner' ? '/products/nikon-d750.jpg' : '/products/gravel-bike.jpg'} alt="" sizes="46vw" priority /><div className="absolute inset-0 bg-linear-to-t from-pine via-pine/60 to-transparent" />
      <ul className="absolute inset-x-12 bottom-12 space-y-5 text-white">{[0, 3, 6].map((i) => { const Icon = p[i] as React.ElementType; return <li key={i} className="flex gap-4"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sun text-ink"><Icon size={21} aria-hidden /></span><div><p className="font-display text-lg font-semibold">{p[i + 1] as string}</p><p className="text-white/85">{p[i + 2] as string}</p></div></li>; })}</ul></div></div>
  </div>
  );
};
const home = (u: Me) => (u.roles.includes('ADMIN') ? '/admin' : u.roles.includes('OWNER') ? '/owner' : '/dashboard');
const DEMO = [['renter', 'Renter', 'renter.demo@rentmarket.test', 'Renter@123'], ['owner', 'Owner', 'owner.demo@rentmarket.test', 'Owner@123'], ['admin', 'Admin', 'admin.demo@rentmarket.test', 'Admin@123']] as const;

function useNext() {
  const next = safeNext(useSearchParams().get('next'));
  const router = useRouter();
  const { side } = useSide();
  // Someone without an owner account who signs in at the owner door is offered one by /owner.
  const go = useCallback((u: Me) => router.replace(next ?? (side === 'owner' ? '/owner' : home(u))), [router, next, side]);
  return { next, go, lending: side === 'owner', door: side === 'owner' ? '/owner' : '', suffix: next ? `?next=${encodeURIComponent(next)}` : '' };
}
const useMethods = () => useQuery({ queryKey: ['auth-config'], queryFn: () => api<{ demo: string[]; google: boolean }>('/auth/config'), staleTime: Infinity });

function GoogleButton() {
  const id = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const { data } = useMethods();
  const { signIn } = useAuth();
  const { go } = useNext();
  const { run } = useAction();
  const box = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [why, setWhy] = useState(false);
  const on = !!id && !!data?.google;
  useEffect(() => {
    const g = (window as any).google?.accounts?.id;
    if (!on || !g || !box.current) return;
    g.initialize({ client_id: id, callback: (r: { credential: string }) => run('google', async () => go(await signIn('/auth/google', { credential: r.credential }))) });
    g.renderButton(box.current, { theme: 'outline', size: 'large', width: Math.min(400, box.current.clientWidth), text: 'continue_with' });
  }, [on, loaded, id, go, run, signIn]);
  if (on) return <><Script src="https://accounts.google.com/gsi/client" onReady={() => setLoaded(true)} /><div ref={box} className="flex min-h-11 justify-center" /></>;
  return (
    <><Button className="btn-ghost w-full" onClick={() => setWhy(true)}>
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.4 38 47 32 47 24.6z" /><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z" /></svg>Continue with Google</Button>
      {why && <p className="mt-2 text-sm text-rust" role="alert">Google sign-in needs a client ID, which this server does not have yet. Use your email or a demo account.</p>}</>
  );
}
const Or = () => <div className="my-6 flex items-center gap-4 text-sm text-muted"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>;

export function LoginForm() {
  const { signIn, user, ready } = useAuth();
  const { next, go, suffix, lending, door } = useNext();
  const { run, busy, error } = useAction();
  const { data } = useMethods();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const demos = DEMO.filter(([role]) => data?.demo.includes(role) && (role === 'owner') === lending);
  const came = useRef(false);
  useEffect(() => { if (ready && user && !came.current) { came.current = true; go(user); } }, [ready, user, go]);
  const enter = (key: string, path: string, body: object) => run(key, () => signIn(path, body));
  return (
    <>
      {next && <div className="mb-6"><Notice>Sign in to continue. We will take you straight back.</Notice></div>}
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void enter('form', '/auth/login', { email, password }); }}>
        <Field label="Email">{(p) => <input {...p} type="email" autoComplete="email" required className="field" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        <Field label="Password">{(p) => <input {...p} type="password" autoComplete="current-password" required className="field" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        <div className="text-right"><Link href="/forgot-password" className="link inline-block py-1 text-sm">Forgot password?</Link></div>
        {error && <Notice tone="bad">{error.message}</Notice>}
        <Button type="submit" className="btn-primary w-full" busy={busy === 'form'} disabled={!!busy}>Sign in</Button>
      </form>
      <Or /><GoogleButton />
      <p className="mt-6 text-center text-[15px]">New here? <Link href={`${door}/register${suffix}`} className="link">{lending ? 'Create an owner account' : 'Create an account'}</Link></p>
      <p className="mt-2 text-center text-[15px]">{lending ? <>Looking to rent something? <Link href="/login" className="link">Renter sign in</Link></> : <>Renting out your things? <Link href="/owner/login" className="link">Owner sign in</Link></>}</p>
      {!!demos.length && (
        <section className="mt-9 rounded-2xl bg-sun-100 p-5 sm:p-6" aria-labelledby="demo"><h2 id="demo" className="text-lg font-semibold">Try it as a guest</h2><p className="mt-1 text-sm text-ink/80">No sign-up needed. Sample accounts come with bookings already in progress. Other visitors share them, so do not enter anything personal.</p>
          <ul className="mt-4 space-y-2.5">{demos.map(([role, name, mail, pass]) => <li key={role} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-white p-3"><div className="min-w-0 text-[13px]"><p className="break-all text-ink">{mail}</p><p>Password: <code className="font-mono text-ink">{pass}</code></p></div><Button className="btn-primary btn-sm" busy={busy === role} disabled={!!busy} onClick={() => enter(role, '/auth/demo', { role })}>Continue as Demo {name}</Button></li>)}</ul></section>
      )}
    </>
  );
}

const RULE = { minLength: 8, maxLength: 72, pattern: '(?=.*[A-Za-z])(?=.*\\d).{8,}', title: 'At least 8 characters, with a letter and a number' };
export function RegisterForm() {
  const { signIn, reload } = useAuth();
  const { go, suffix, lending, door } = useNext();
  const { run, busy, error } = useAction();
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [made, setMade] = useState<(Me & { demoLink?: string }) | null>(null);
  if (made) return <div className="space-y-5"><Notice tone="good" title="Your account is ready">Verify your email before you {lending ? 'list an item' : 'book'}. {made.demoLink ? 'This demo does not send mail, so the link is here instead.' : 'Check your inbox for the link.'}</Notice><div className="flex flex-wrap gap-3">{made.demoLink && <Link href={made.demoLink} className="btn-primary">Verify my email</Link>}<Button className="btn-ghost" onClick={() => go(made)}>Skip for now</Button></div></div>;
  return (
    <>
      <GoogleButton /><Or />
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run('form', async () => {
        const u = await signIn('/auth/register', f);
        // If this step fails the account still exists, and the owner area offers it again.
        if (lending) await post('/users/me/become-owner').then(reload).catch(() => undefined);
        setMade(u);
      }); }}>
        <Field label="Full name">{(p) => <input {...p} autoComplete="name" required minLength={2} maxLength={80} className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
        <Field label="Email">{(p) => <input {...p} type="email" autoComplete="email" required className="field" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Field>
        <Field label="Password" hint="At least 8 characters, with a letter and a number">{(p) => <input {...p} type="password" autoComplete="new-password" required {...RULE} className="field" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />}</Field>
        {error && <Notice tone="bad">{error.message}</Notice>}<Button type="submit" className="btn-primary w-full" busy={!!busy}>Create account</Button>
      </form>
      <p className="mt-6 text-center text-[15px]">Already have an account? <Link href={`${door}/login${suffix}`} className="link">Sign in</Link></p>
    </>
  );
}
export function ForgotForm() {
  const { run, busy, error } = useAction();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<{ message: string; demoLink?: string } | null>(null);
  if (sent) return <div className="space-y-5"><Notice tone="good">{sent.message}</Notice>{sent.demoLink && <><p className="text-sm">This demo does not send mail, so the link is here instead.</p><Link href={sent.demoLink} className="btn-primary">Reset my password</Link></>}</div>;
  return <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run('f', async () => setSent(await post('/auth/forgot-password', { email }))); }}><Field label="Email">{(p) => <input {...p} type="email" required autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>{error && <Notice tone="bad">{error.message}</Notice>}<Button type="submit" className="btn-primary w-full" busy={!!busy}>Send reset link</Button><p className="text-center"><Link href="/login" className="link">Back to sign in</Link></p></form>;
}
export function ResetForm() {
  const token = useSearchParams().get('token');
  const { run, busy, error } = useAction();
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  if (!token) return <Notice tone="bad" action={<Link href="/forgot-password" className="btn-ghost btn-sm">Request a link</Link>}>This link is incomplete.</Notice>;
  if (done) return <Notice tone="good" title="Password changed" action={<Link href="/login" className="btn-primary btn-sm">Sign in</Link>}>You were signed out on other devices.</Notice>;
  return <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run('f', async () => { await post('/auth/reset-password', { token, password }); setDone(true); }); }}><Field label="New password" hint="At least 8 characters, with a letter and a number">{(p) => <input {...p} type="password" required autoComplete="new-password" {...RULE} className="field" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>{error && <Notice tone="bad">{error.message}</Notice>}<Button type="submit" className="btn-primary w-full" busy={!!busy}>Save password</Button></form>;
}
export function VerifyEmail() {
  const token = useSearchParams().get('token');
  const { ready, user, isOwner, reload } = useAuth();
  const { run, busy, error } = useAction();
  const [done, setDone] = useState(false);
  // A button press, not page load, so mail scanners cannot use up the link.
  if (done) return <Notice tone="good" title="Email verified" action={<Link href={!user ? '/login' : isOwner ? '/owner/profile/kyc' : '/dashboard/kyc'} className="btn-primary btn-sm">{user ? 'Verify identity next' : 'Sign in'}</Link>} />;
  return <div className="space-y-4">{error && <Notice tone="bad">{error.message}</Notice>}<Button className="btn-primary" disabled={!token || !ready} busy={!!busy} onClick={() => run('v', async () => { await post('/auth/verify-email', { token }); setDone(true); if (user) await reload(); })}>Confirm my email</Button>{!token && <p>This link is incomplete. You can request a new one from your profile.</p>}</div>;
}
