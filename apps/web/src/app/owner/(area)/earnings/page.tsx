'use client';
import { useQuery } from '@tanstack/react-query';
import { bookingCell, DepositTable } from '@/components/dash/common';
import { PagedTable } from '@/components/dash/list';
import { Figures, MonthBars, PageHead } from '@/components/dash/shell';
import { Badge, ErrorNotice, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate, inr } from '@/lib/format';

export default function Earnings() {
  const { data: d, error } = useQuery({ queryKey: ['dash', 'owner'], queryFn: () => api('/dashboard/owner') });
  return (
    <div className="space-y-9"><PageHead title="Earnings" text="Simulated figures. No money has been received or paid out." />
      {error ? <ErrorNotice error={error} /> : !d ? <Skeleton /> : <><Figures items={[['Total earned', inr(d.earnings)], ['From rentals', inr(d.rentals)], ['From deductions', inr(d.deductions)], ['In progress', inr(d.upcoming)]]} /><MonthBars data={d.trend} title="Completed rentals by month" /></>}
      <section><h2 className="mb-4 text-xl font-semibold">Payments from renters</h2><PagedTable path="/payments/received" caption="Payments received" empty="No payments yet" columns={[bookingCell, { head: 'Reference', cell: (r) => r.reference }, { head: 'Date', cell: (r) => fmtDate(r.paidAt) }, { head: 'Status', cell: (r) => <Badge status={r.status} /> }, { head: 'Your rental income', right: true, cell: (r) => <span className="font-semibold text-ink">{inr(r.breakdown?.rental)}</span> }, { head: 'Renter paid', right: true, cell: (r) => inr(r.amount) }]} /></section>
      <section><h2 className="mb-4 text-xl font-semibold">Security deposits</h2><DepositTable as="owner" /></section></div>
  );
}
