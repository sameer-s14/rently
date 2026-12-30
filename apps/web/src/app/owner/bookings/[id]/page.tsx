'use client';
import { Workspace } from '@/components/booking/workspace';
import { RequireAuth } from '@/lib/auth';

export default function BookingPage() { return <div className="area"><div className="wrap pt-8"><RequireAuth role="OWNER"><Workspace /></RequireAuth></div></div>; }
