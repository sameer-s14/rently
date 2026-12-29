'use client';
import { Bell, FileText, Home, Images, MessageSquare, Package, ShieldCheck, Star, User, Wallet } from 'lucide-react';
import { Suspense } from 'react';
import { DashShell, type NavItem } from '@/components/dash/shell';
import { RequireAuth, useAuth } from '@/lib/auth';

const SHARED: NavItem[] = [['/dashboard/messages', 'Messages', MessageSquare, 'messages'], ['/dashboard/notifications', 'Notifications', Bell, 'notifications']];
const ITEMS: NavItem[] = [['/dashboard', 'Overview', Home], ['/dashboard/bookings', 'My bookings', Package], ['/dashboard/payments', 'Payments', Wallet], ['/dashboard/agreements', 'Agreements', FileText], ['/dashboard/evidence', 'Evidence', Images], ['/dashboard/reviews', 'Reviews', Star], ...SHARED, ['/dashboard/kyc', 'Identity check', ShieldCheck], ['/dashboard/profile', 'Profile', User]];
function Shell({ children }: { children: React.ReactNode }) {
  const { isAdmin } = useAuth();
  return <DashShell title={isAdmin ? 'Your account' : 'My rentals'} items={isAdmin ? [['/admin', 'Admin dashboard', Home], ...SHARED, ['/dashboard/profile', 'Profile', User]] : ITEMS}>{children}</DashShell>;
}
export default function Layout({ children }: { children: React.ReactNode }) { return <Suspense><RequireAuth><Shell>{children}</Shell></RequireAuth></Suspense>; }
