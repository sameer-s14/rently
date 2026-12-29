import { Suspense } from 'react';
import { AuthShell, RegisterForm } from '@/components/auth-forms';
export const metadata = { title: 'Create an account' };
export default function Page() {
  return <AuthShell title="Create your account"><Suspense><RegisterForm /></Suspense></AuthShell>;
}
