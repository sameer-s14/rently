'use client';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ProductForm } from '@/components/dash/product-form';
import { PageHead } from '@/components/dash/shell';
import { Notice, useToast } from '@/components/ui';
import { post } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function NewListing() {
  const { user } = useAuth();
  const router = useRouter();
  const cache = useQueryClient();
  const toast = useToast();
  return (
    <><PageHead title="Add an item" text="An administrator reviews it before renters can see it." />
      {user!.kycStatus !== 'VERIFIED' && <div className="mb-6 max-w-3xl"><Notice tone="warn" title="You can save a draft now" action={<Link href="/owner/profile/kyc" className="btn-ghost btn-sm">Verify identity</Link>}>Publishing needs a completed identity check.</Notice></div>}
      <ProductForm onSaved={async (saved, submit) => {
        // The draft exists by now. If sending it fails, continue on its own page so a retry cannot create a copy.
        if (submit) await post(`/products/${saved._id}/submit`).catch((e) => { toast(e.message, true); submit = false; });
        await cache.invalidateQueries();
        router.push(submit ? '/owner/products' : `/owner/products/${saved._id}`);
      }} /></>
  );
}
