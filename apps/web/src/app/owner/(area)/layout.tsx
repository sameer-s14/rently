'use client';
import { Home, MessageSquare, Package, Tag, User, Wallet } from 'lucide-react';
import { Suspense } from 'react';
import { DashShell, type NavItem } from '@/components/dash/shell';
import { RequireAuth } from '@/lib/auth';

const ITEMS: NavItem[] = [['/owner', 'Home', Home], ['/owner/products', 'My items', Tag], ['/owner/bookings', 'Bookings', Package], ['/owner/messages', 'Messages', MessageSquare, 'messages'], ['/owner/earnings', 'Earnings', Wallet], ['/owner/profile', 'Profile', User]];
export default function Layout({ children }: { children: React.ReactNode }) { return <Suspense><RequireAuth role="OWNER"><DashShell title="Your rental business" items={ITEMS}>{children}</DashShell></RequireAuth></Suspense>; }
