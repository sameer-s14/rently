'use client';
import { DepositTable } from '@/components/dash/common';
import { PageHead } from '@/components/dash/shell';
export default function Page() { return <><PageHead title="Deposits" text="Held for each rental and settled after inspection. All amounts are simulated." /><DepositTable as="owner" /></>; }
