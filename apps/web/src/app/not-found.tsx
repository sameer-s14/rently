import Link from 'next/link';
import { PageHero } from '@/components/page-hero';
export default function NotFound() {
  return <div className="flush"><PageHero title="This page is not here" text="The listing may have been taken down, or the link may be wrong." photo="/products/vacuum.jpg"><Link href="/explore" className="btn-sun">Explore products</Link><Link href="/" className="btn-ghost border-white/30 bg-transparent text-white hover:border-white/60 hover:bg-white/10">Go home</Link></PageHero></div>;
}
