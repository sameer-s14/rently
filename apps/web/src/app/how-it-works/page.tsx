import Link from 'next/link';
import { PageHero } from '@/components/page-hero';
import { Img } from '@/components/ui';

export const metadata = { title: 'How it works' };
const RENTERS = [['Find it', 'Search by item, city and dates. No account is needed to browse.'], ['Ask for it', 'Verify your identity once, then send a request with your dates. You see every charge first.'], ['Pay and sign', 'When the owner accepts, pay the rental and deposit, then sign the agreement.'], ['Collect it', 'Check the condition photos with the item in front of you. Confirming them starts the rental.'], ['Bring it back', 'Tell the owner you are returning it. They inspect it, and your deposit is settled.']];
const OWNERS = [['List it', 'Add photos, prices, a deposit and your terms. An administrator reviews each new listing.'], ['Choose who rents', 'You see the renter’s rating and verification before you accept.'], ['Record the condition', 'Take photos before handover. They protect you if something comes back damaged.'], ['Hand it over', 'The renter confirms the photos, and the rental begins.'], ['Inspect and settle', 'Photograph it on return. If there is damage, propose a deduction with the reason.']];
const Steps = ({ items }: { items: string[][] }) => <ol className="mt-8">{items.map(([t, d], i) => <li key={t} className="relative flex gap-5 pb-7 last:pb-0">{i < items.length - 1 && <span className="absolute top-10 bottom-0 left-5 w-0.5 -translate-x-1/2 bg-sun/50" aria-hidden />}<span className="tnum flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sun font-display font-bold text-ink">{i + 1}</span><div className="pt-1"><h3 className="text-lg font-semibold">{t}</h3><p className="mt-0.5">{d}</p></div></li>)}</ol>;
export default function HowItWorks() {
  return (
    <div className="area"><PageHero title="From request to return, step by step" text="Both sides know what happens next, and neither has to take the other’s word for it." photo="/products/city-bike.jpg" />
    <div className="wrap">
      <section className="card mt-12 grid overflow-hidden lg:grid-cols-2" id="renters"><div className="p-7 sm:p-10"><h2 className="text-3xl font-bold">For renters</h2><Steps items={RENTERS} /><Link href="/explore" className="btn-primary mt-9">Explore products</Link></div><div className="relative hidden min-h-full lg:block"><Img src="/products/tent.jpg" alt="View of a forest from inside a camping tent" sizes="50vw" /></div></section>
      <section className="card mt-8 grid overflow-hidden lg:grid-cols-2" id="owners"><div className="relative hidden min-h-full lg:block"><Img src="/products/nikon-d750.jpg" alt="A Nikon camera on a white table" sizes="50vw" /></div><div className="p-7 sm:p-10"><h2 className="text-3xl font-bold">For owners</h2><Steps items={OWNERS} /><Link href="/become-owner" className="btn-primary mt-9">List your product</Link></div></section>
    </div></div>
  );
}
