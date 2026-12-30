import { Suspense } from 'react';
import { AuthShell, LoginForm } from '@/components/auth-forms';
export const metadata = { title: 'Owner sign in' };
export default function Page() {
  return <AuthShell side="owner" title="Owner sign in" intro="Manage your items, bookings and earnings."><Suspense><LoginForm /></Suspense></AuthShell>;
}
