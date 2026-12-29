'use client';
import { Bell, Boxes, FileText, Flag, Home, Images, LayoutGrid, Package, ScrollText, Settings, ShieldCheck, Star, Users, Vault, Wallet } from 'lucide-react';
import { DashShell, type NavItem } from '@/components/dash/shell';
import { RequireAuth } from '@/lib/auth';

const ITEMS: NavItem[] = [['/admin', 'Overview', Home], ['/admin/products', 'Products', Boxes], ['/admin/kyc', 'Identity checks', ShieldCheck], ['/admin/disputes', 'Disputes', Flag], ['/admin/users', 'Users', Users], ['/admin/bookings', 'Bookings', Package], ['/admin/payments', 'Payments', Wallet], ['/admin/deposits', 'Deposits', Vault], ['/admin/agreements', 'Agreements', FileText], ['/admin/evidence', 'Evidence', Images], ['/admin/reviews', 'Reviews', Star], ['/admin/categories', 'Categories', LayoutGrid], ['/admin/notifications', 'Notifications', Bell], ['/admin/audit', 'Audit log', ScrollText], ['/admin/settings', 'Settings', Settings]];
export default function Layout({ children }: { children: React.ReactNode }) { return <RequireAuth role="ADMIN"><DashShell title="Administration" items={ITEMS}>{children}</DashShell></RequireAuth>; }
