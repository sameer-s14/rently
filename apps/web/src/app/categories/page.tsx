import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHero } from '@/components/page-hero';
import { Img } from '@/components/ui';
import { plural } from '@/lib/format';
import { load } from '@/lib/server';

export const metadata: Metadata = { title: 'Categories' };
export const dynamic = 'force-dynamic';
export default async function Categories() {
  const categories = (await load<any[]>('/categories')) ?? [];
  return (
    <div className="area"><PageHero title="Find it by category" text="From a drill for one afternoon to a sofa for six months." photo="/products/living.jpg" />
      <ul className="wrap grid gap-5 pt-12 sm:grid-cols-2 lg:grid-cols-4">{categories.map((c) => (
        <li key={c._id} className="group card relative overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-pop"><div className="relative aspect-[4/3] overflow-hidden bg-mist"><Img src={c.imageUrl} alt="" className="transition duration-500 group-hover:scale-105" /></div>
          <div className="p-5"><h2 className="text-xl font-semibold"><Link href={`/explore?category=${c.slug}`} className="after:absolute after:inset-0 after:rounded-2xl">{c.name}</Link></h2><p className="mt-1 text-sm">{c.description}</p><p className="mt-3 text-sm font-medium text-pine">{plural(c.productCount, 'listing')}</p></div></li>
      ))}</ul></div>
  );
}
