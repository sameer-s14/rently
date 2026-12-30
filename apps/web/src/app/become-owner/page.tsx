'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button, Img, useAction } from '@/components/ui';

const POINTS = [['You stay in control', 'Set your prices, deposit and calendar. Nothing is booked until you accept.'], ['Your item is covered', 'A deposit is held on every rental, and photos before and after settle any doubt.'], ['A dashboard just for owners', 'Items, bookings, messages and earnings in one place, separate from the rental site.']];
export default function BecomeOwner() {
  const { user, isOwner, isAdmin, reload } = useAuth();
  const router = useRouter();
  const { run, busy } = useAction();
  useEffect(() => { if (isOwner) router.replace('/owner'); }, [isOwner, router]);
  const start = async () => {
    if (await run('o', async () => { await post('/users/me/become-owner'); await reload(); })) router.push('/owner/products/new');
  };
  return (
    <div className="wrap grid items-center gap-12 pt-14 lg:grid-cols-2">
      <div><h1 className="text-4xl font-bold sm:text-5xl">Earn from the things you rarely use</h1><ul className="mt-9 space-y-6">{POINTS.map(([t, d]) => <li key={t}><h2 className="text-lg font-semibold">{t}</h2><p className="mt-1 max-w-md">{d}</p></li>)}</ul>
        <div className="mt-10 flex flex-wrap items-center gap-4">{isAdmin ? <p>Administrator accounts cannot list products.</p> : user ? <Button className="btn-sun" busy={!!busy} onClick={start}>Open my owner dashboard</Button> : <><Link href="/owner/register" className="btn-sun">Create an owner account</Link><Link href="/owner/login" className="btn-ghost">Owner sign in</Link></>}<Link href="/how-it-works#owners" className="link py-1">See how lending works</Link></div></div>
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl"><Img src="/products/sofa.jpg" alt="A green velvet sofa in a bright room" sizes="50vw" priority /></div>
    </div>
  );
}
