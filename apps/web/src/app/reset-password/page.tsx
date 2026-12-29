import { Suspense } from 'react';
import { AuthShell, ResetForm } from '@/components/auth-forms';
export const metadata = { title: 'Choose a new password' };
export default function Page() {
  return <AuthShell title="Choose a new password"><Suspense><ResetForm /></Suspense></AuthShell>;
}
