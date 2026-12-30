import { Camera, EyeOff, Scale, ShieldCheck, Wallet } from 'lucide-react';
import { Prose } from '@/components/prose';
export const metadata = { title: 'Trust and safety' };
export default function Page() {
  return <Prose title="Trust and safety" photo="/products/canon-dslr.jpg" icons={[ShieldCheck, Camera, Wallet, Scale, EyeOff]} intro="Lending something you own to a stranger takes trust. These are the checks that stand behind every rental." sections={[
    ['Identity checks', 'Owners and renters submit identity details, which an administrator reviews. High-value items ask for an extra proof of address. In this demo the check is not a real identity verification, so please upload sample images only.'],
    ['Condition reports', 'The owner photographs the item before handover, and the rental starts only when the renter agrees with that record. The owner repeats it on return. Submitted photos cannot be edited or deleted by anyone.'],
    ['Deposits', 'The deposit is held from payment until inspection. If the renter accepts the inspection, it is settled at once. If not, it stays held while a dispute is reviewed.'],
    ['Disputes', 'Either side can raise a dispute with photos and an explanation. The other side responds, then an administrator decides how the deposit is split and records the reason.'],
    ['Your private information', 'Identity documents are visible only to you and administrators. Serial numbers are never shown to renters. Contact details are shared only after payment.'],
  ]} />;
}
