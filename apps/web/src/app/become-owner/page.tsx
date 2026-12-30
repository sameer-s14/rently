'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { LayoutDashboard, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { EarnCalculator } from '@/components/earn-calculator';
import { PageHero } from '@/components/page-hero';
import { Button, useAction } from '@/components/ui';

const POINTS = [['You stay in control', 'Set your prices, deposit and calendar. Nothing is booked until you accept.'], ['Your item is covered', 'A deposit is held on every rental, and photos before and after settle any doubt.'], ['A dashboard just for owners', 'Items, bookings, messages and earnings in one place, separate from the rental site.']];
const ICONS = [SlidersHorizontal, ShieldCheck, LayoutDashboard];
export default function BecomeOwner() {
  const { user, isOwner, isAdmin, reload } = useAuth();
  const router = useRouter();
  const { run, busy } = useAction();
  useEffect(() => { if (isOwner) router.replace('/owner'); }, [isOwner, router]);
  const start = async () => {
    if (await run('o', async () => { await post('/users/me/become-owner'); await reload(); })) router.push('/owner/products/new');
  };
  return (
    <div className="area"><PageHero title="Earn from the things you rarely use" text="A camera between trips, a drill between jobs. Set your price, approve who borrows it, and get it back checked." photo="/products/sofa.jpg">
      {isAdmin ? <p className="text-white">Administrator accounts cannot list products.</p> : user ? <Button className="btn-sun" busy={!!busy} onClick={start}>Open my owner dashboard</Button> : <><Link href="/owner/register" className="btn-sun">Create an owner account</Link><Link href="/owner/login" className="btn-ghost border-white/30 bg-transparent text-white hover:border-white/60 hover:bg-white/10">Owner sign in</Link></>}</PageHero>
      <div className="wrap pt-12"><ul className="grid gap-5 md:grid-cols-3">{POINTS.map(([t, d], i) => { const Icon = ICONS[i]; return <li key={t} className="card p-7"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-pine text-sun"><Icon size={23} aria-hidden /></span><h2 className="mt-5 text-xl font-semibold">{t}</h2><p className="mt-1.5">{d}</p></li>; })}</ul>
        <EarnCalculator /><p className="mt-8"><Link href="/how-it-works#owners" className="link py-1">See how lending works</Link></p></div>
    </div>
  );
}
