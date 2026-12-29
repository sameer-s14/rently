export default function Loading() {
  return <div className="wrap py-14" role="status"><span className="sr-only">Loading</span><div className="h-9 w-64 animate-pulse rounded-lg bg-mist" /><div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[4/3] animate-pulse rounded-2xl bg-mist" />)}</div></div>;
}
