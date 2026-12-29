import Link from 'next/link';
export default function NotFound() {
  return <div className="wrap py-28 text-center"><h1 className="text-3xl font-bold">This page is not here</h1><p className="mx-auto mt-3 max-w-md">The listing may have been taken down, or the link may be wrong.</p><Link href="/explore" className="btn-primary mt-7">Explore products</Link></div>;
}
