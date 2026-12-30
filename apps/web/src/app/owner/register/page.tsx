import { Suspense } from 'react';
import { AuthShell, RegisterForm } from '@/components/auth-forms';
export const metadata = { title: 'Create an owner account' };
export default function Page() {
  return <AuthShell side="owner" title="Create your owner account" intro="List your things and approve every request yourself."><Suspense><RegisterForm /></Suspense></AuthShell>;
}
