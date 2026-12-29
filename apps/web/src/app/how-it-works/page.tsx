import Link from 'next/link';
import { Img } from '@/components/ui';

export const metadata = { title: 'How it works' };
const RENTERS = [['Find it', 'Search by item, city and dates. No account is needed to browse.'], ['Ask for it', 'Verify your identity once, then send a request with your dates. You see every charge first.'], ['Pay and sign', 'When the owner accepts, pay the rental and deposit, then sign the agreement.'], ['Collect it', 'Check the condition photos with the item in front of you. Confirming them starts the rental.'], ['Bring it back', 'Tell the owner you are returning it. They inspect it, and your deposit is settled.']];
const OWNERS = [['List it', 'Add photos, prices, a deposit and your terms. An administrator reviews each new listing.'], ['Choose who rents', 'You see the renter’s rating and verification before you accept.'], ['Record the condition', 'Take photos before handover. They protect you if something comes back damaged.'], ['Hand it over', 'The renter confirms the photos, and the rental begins.'], ['Inspect and settle', 'Photograph it on return. If there is damage, propose a deduction with the reason.']];
const Steps = ({ items }: { items: string[][] }) => <ol className="mt-8 space-y-7">{items.map(([t, d], i) => <li key={t} className="flex gap-5"><span className="tnum flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sun font-display font-bold text-ink">{i + 1}</span><div><h3 className="text-lg font-semibold">{t}</h3><p className="mt-0.5">{d}</p></div></li>)}</ol>;
export default function HowItWorks() {
  return (
    <div className="wrap pt-14">
      <h1 className="max-w-3xl text-4xl font-bold sm:text-5xl">From request to return, step by step</h1><p className="mt-4 max-w-2xl text-lg">Both sides know what happens next, and neither has to take the other’s word for it.</p>
      <section className="mt-16 grid items-center gap-12 lg:grid-cols-2" id="renters"><div><h2 className="text-3xl font-bold">For renters</h2><Steps items={RENTERS} /><Link href="/explore" className="btn-primary mt-9">Explore products</Link></div><div className="relative hidden aspect-[4/5] overflow-hidden rounded-3xl lg:block"><Img src="/products/tent.jpg" alt="View of a forest from inside a camping tent" sizes="50vw" /></div></section>
      <section className="mt-24 grid items-center gap-12 lg:grid-cols-2" id="owners"><div className="relative hidden aspect-[4/5] overflow-hidden rounded-3xl lg:block"><Img src="/products/nikon-d750.jpg" alt="A Nikon camera on a white table" sizes="50vw" /></div><div><h2 className="text-3xl font-bold">For owners</h2><Steps items={OWNERS} /><Link href="/become-owner" className="btn-primary mt-9">List your product</Link></div></section>
    </div>
  );
}
