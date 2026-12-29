'use client';
import { Button } from '@/components/ui';
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <div className="wrap py-28 text-center"><h1 className="text-3xl font-bold">We could not load this page</h1><p className="mx-auto mt-3 max-w-md">The Rently server may be starting up or offline. Wait a moment, then try again.</p><Button className="btn-primary mt-7" onClick={reset}>Try again</Button></div>;
}
