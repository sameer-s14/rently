'use client';
import Link from 'next/link';
import { BookingList } from '@/components/dash/list';
import { PageHead } from '@/components/dash/shell';

const TABS = [{ text: 'All', query: '' }, { text: 'Requested', query: 'status=REQUESTED' }, { text: 'Upcoming', query: 'status=ACCEPTED,PAYMENT_PENDING,PAYMENT_FAILED,PAYMENT_SUCCESS,AGREEMENT_PENDING,READY_FOR_HANDOVER' }, { text: 'Active', query: 'status=ACTIVE,OVERDUE' }, { text: 'Returning', query: 'status=RETURN_REQUESTED,UNDER_INSPECTION,DISPUTED' }, { text: 'Completed', query: 'status=COMPLETED' }, { text: 'Cancelled', query: 'status=CANCELLED,REJECTED' }];
export default function Page() { return <><PageHead title="My bookings" /><BookingList as="renter" tabs={TABS} empty="No bookings here" action={<Link href="/explore" className="btn-primary">Explore products</Link>} /></>; }
