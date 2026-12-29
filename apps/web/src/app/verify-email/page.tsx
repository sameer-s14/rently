import { Suspense } from 'react';
import { AuthShell, VerifyEmail } from '@/components/auth-forms';
export const metadata = { title: 'Verify email' };
export default function Page() {
  return <AuthShell title="Verify your email"><Suspense><VerifyEmail /></Suspense></AuthShell>;
}
