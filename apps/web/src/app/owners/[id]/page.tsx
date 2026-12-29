import { notFound } from 'next/navigation';
import { ProductCard } from '@/components/product-card';
import { Avatar, Rating, VerifiedMark } from '@/components/ui';
import { fmtDate } from '@/lib/format';
import { load } from '@/lib/server';

export default async function OwnerPage({ params }: { params: Promise<{ id: string }> }) {
  const data = await load(`/users/${(await params).id}`);
  if (!data) notFound();
  const { user, products, reviews } = data;
  return (
    <div className="wrap pt-12">
      <div className="flex flex-wrap items-center gap-6"><Avatar name={user.name} src={user.avatarUrl} size={92} /><div><h1 className="text-3xl font-bold">{user.name}</h1><div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1"><Rating value={user.ownerRating} count={user.ownerRatingCount} />{user.kycStatus === 'VERIFIED' && <VerifiedMark />}<span className="text-sm">{user.city && `${user.city}. `}Joined {fmtDate(user.createdAt)}</span></div></div></div>
      {user.bio && <p className="mt-6 max-w-2xl text-lg">{user.bio}</p>}
      <h2 className="mt-12 mb-6 text-2xl font-bold">Listings</h2>{products.length ? <div className="grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">{products.map((p: any) => <ProductCard key={p._id} p={p} />)}</div> : <p>No live listings right now.</p>}
      {!!reviews.length && <><h2 className="mt-14 mb-2 text-2xl font-bold">Reviews from renters</h2><ul className="max-w-3xl divide-y divide-line">{reviews.map((r: any) => <li key={r._id} className="py-5"><div className="flex items-center justify-between gap-3"><p><span className="font-semibold text-ink">{r.author?.name}</span> rented {r.product?.name}</p><Rating value={r.overall} count={1} className="[&>span:last-child]:hidden" /></div><p className="mt-2">{r.comment}</p></li>)}</ul></>}
    </div>
  );
}
