import { Prose } from '@/components/prose';
export const metadata = { title: 'Rental terms' };
export default function Page() {
  return <Prose title="Rental terms" photo="/products/desk.jpg" intro="A plain summary of the rules that apply to every booking. The agreement you sign for each rental has the exact amounts." sections={[
    ['Booking and payment', 'A request does not hold the dates. The dates are held once the owner accepts, and released if payment is not completed within the payment window, which is normally 24 hours.'],
    ['Cancelling as a renter', 'Cancel at least 48 hours before the start date and the full rental is refunded. After that, half is refunded. The deposit and any delivery fee always come back. The service fee does not.'],
    ['Cancelling as an owner', 'If the owner cancels, or does not turn up for the handover, the renter is refunded in full.'],
    ['Late returns', 'Each day after the end date is charged at one and a half times the daily rate and taken from the deposit. Ask for an extension before the end date to avoid this.'],
    ['Damage and loss', 'Agreed repair costs are deducted from the deposit. If an item is not returned, the full deposit may go to the owner.'],
    ['This is a demonstration', 'Payments, deposits, identity checks and signatures on this site are simulated. No money moves, and signatures are not certified digital signatures. These terms are sample text and not legal advice.'],
  ]} />;
}
