import { Suspense } from 'react';
import { AuthShell, ForgotForm } from '@/components/auth-forms';
export const metadata = { title: 'Forgot password' };
export default function Page() {
  return <AuthShell title="Reset your password"><Suspense><ForgotForm /></Suspense></AuthShell>;
}
