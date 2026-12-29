import { Suspense } from 'react';
import { AuthShell, LoginForm } from '@/components/auth-forms';
export const metadata = { title: 'Sign in' };
export default function Page() {
  return <AuthShell title="Welcome back"><Suspense><LoginForm /></Suspense></AuthShell>;
}
