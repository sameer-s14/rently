'use client';
import { BookingList } from '@/components/dash/list';
import { PageHead } from '@/components/dash/shell';

const TABS = [{ text: 'Requests', query: 'status=REQUESTED' }, { text: 'Upcoming', query: 'status=ACCEPTED,PAYMENT_PENDING,PAYMENT_FAILED,PAYMENT_SUCCESS,AGREEMENT_PENDING,READY_FOR_HANDOVER' }, { text: 'Out on rent', query: 'status=ACTIVE,OVERDUE,RETURN_REQUESTED,UNDER_INSPECTION,DISPUTED' }, { text: 'Past', query: 'status=COMPLETED,CANCELLED,REJECTED' }, { text: 'All', query: '' }];
export default function Page() { return <><PageHead title="Bookings" text="Open a booking to accept it, record its condition or send a message." /><BookingList as="owner" tabs={TABS} empty="No bookings here" /></>; }
