import type { Metadata } from 'next';
import Link from 'next/link';
import { ExploreBar, ExploreSidebar } from '@/components/explore-filters';
import { ProductCard } from '@/components/product-card';
import { Empty, Pager } from '@/components/ui';
import { load } from '@/lib/server';

export const metadata: Metadata = { title: 'Explore products' };
const KEYS = ['q', 'category', 'city', 'minPrice', 'maxPrice', 'condition', 'minRating', 'from', 'to', 'sort', 'page'];

export default async function Explore({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const q = new URLSearchParams();
  for (const k of KEYS) { const v = [raw[k]].flat()[0]; if (v) q.set(k, v); }
  const base = new URLSearchParams(q);
  base.delete('page');
  const [list, categories, facets] = await Promise.all([load(`/products?limit=12&${q}`), load<any[]>('/categories'), load('/products/facets')]);
  const data = list ?? { items: [], total: 0, page: 1, pages: 1 };
  const filters = { categories: categories ?? [], cities: facets?.cities ?? [] };
  const category = categories?.find((c) => c.slug === q.get('category'));
  return (
    <div className="wrap pt-10">
      <h1 className="mb-7 text-3xl font-bold sm:text-4xl">{category ? category.name : 'Explore products'}</h1>
      <div className="grid gap-10 lg:grid-cols-[240px_1fr]">
        <ExploreSidebar {...filters} />
        <div>
          <ExploreBar {...filters} total={data.total} />
          {data.items.length ? <div className="mt-4 grid gap-x-5 gap-y-9 sm:grid-cols-2 xl:grid-cols-3">{data.items.map((p: any, i: number) => <ProductCard key={p._id} p={p} priority={i < 3} />)}</div>
            : <div className="mt-6"><Empty title="Nothing matches yet" action={<Link href="/explore" className="btn-primary">Show all products</Link>}>Try fewer filters, other dates or a nearby city.</Empty></div>}
          <Pager page={data.page} pages={data.pages} base={`/explore?${base}`} />
        </div>
      </div>
    </div>
  );
}
