'use client';
import { Home, MessageSquare, Package, ShieldCheck, Star, Tag, User, Vault, Wallet } from 'lucide-react';
import { DashShell, type NavItem } from '@/components/dash/shell';
import { RequireAuth } from '@/lib/auth';

const ITEMS: NavItem[] = [['/owner', 'Overview', Home], ['/owner/products', 'Listings', Tag], ['/owner/bookings', 'Bookings', Package], ['/owner/earnings', 'Earnings', Wallet], ['/owner/deposits', 'Deposits', Vault], ['/owner/reviews', 'Reviews', Star], ['/dashboard/messages', 'Messages', MessageSquare, 'messages'], ['/dashboard/kyc', 'Identity check', ShieldCheck], ['/dashboard/profile', 'Profile', User]];
export default function Layout({ children }: { children: React.ReactNode }) { return <RequireAuth role="OWNER"><DashShell title="Owner dashboard" items={ITEMS}>{children}</DashShell></RequireAuth>; }
