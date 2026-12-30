'use client';
import { useAnimationFrame, useMotionValue, useReducedMotion, useTransform, motion } from 'framer-motion';
import { Pause, Play } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState } from 'react';

const ITEMS = [
  ['sony-a7', 'Cameras', '/explore?category=cameras'], ['city-bike', 'Cycles', '/explore?q=bike'], ['ps5', 'Consoles', '/explore?q=playstation'], ['tent', 'Camping', '/explore?q=tent'],
  ['headphones', 'Headphones', '/explore?q=headphones'], ['drone', 'Drones', '/explore?q=drone'], ['acoustic-guitar', 'Guitars', '/explore?q=guitar'], ['macbook', 'Laptops', '/explore?category=laptops'],
] as const;
const STEP = 360 / ITEMS.length;

/** Product photos on a slow turntable. Drag to turn it. It rests on hover, on focus, and for reduced motion. */
export function PhotoRing({ className = '' }: { className?: string }) {
  const still = useReducedMotion();
  const angle = useMotionValue(0);
  const transform = useTransform(angle, (a) => `translateZ(calc(var(--r) * -1)) rotateY(${a}deg)`);
  const [paused, setPaused] = useState(false);
  const resting = useRef(false);
  const drag = useRef<{ x: number; from: number; moved: boolean } | null>(null);
  const speed = useRef(0);
  useAnimationFrame((_, ms) => {
    if (drag.current) return;
    const dt = Math.min(ms, 50) / 1000;
    speed.current *= Math.exp(-3 * dt);
    const drift = still || paused || resting.current ? 0 : -9;
    if (drift || Math.abs(speed.current) > 0.5) angle.set(angle.get() + (drift + speed.current) * dt);
  });
  return (
    <div className={`relative ${className}`} role="group" aria-label="Things you can rent">
      <div className="absolute inset-0 flex cursor-grab touch-pan-y items-center justify-center select-none [--h:250px] [--r:235px] [--w:180px] [perspective:1100px] active:cursor-grabbing sm:[--h:340px] sm:[--r:325px] sm:[--w:250px]"
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') resting.current = true; }} onPointerLeave={() => { resting.current = false; drag.current = null; }}
        onFocus={() => { resting.current = true; }} onBlur={() => { resting.current = false; }}
        onPointerDown={(e) => { drag.current = { x: e.clientX, from: angle.get(), moved: false }; speed.current = 0; }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          if (Math.abs(dx) > 5) d.moved = true;
          const next = d.from + dx * 0.25;
          speed.current = Math.max(-120, Math.min(120, (next - angle.get()) * 40));
          angle.set(next);
        }}
        onPointerUp={() => { const d = drag.current; setTimeout(() => { if (drag.current === d) drag.current = null; }); }} onPointerCancel={() => { drag.current = null; }}
        onClickCapture={(e) => { if (drag.current?.moved) { e.preventDefault(); e.stopPropagation(); } }}>
        <motion.ul className="relative h-(--h) w-(--w) [transform-style:preserve-3d]" style={{ transform }}>
          {ITEMS.map(([key, name, href], i) => (
            <li key={key} className="absolute inset-0 overflow-hidden rounded-3xl bg-pine-700 [backface-visibility:hidden]" style={{ transform: `rotateY(${i * STEP}deg) translateZ(var(--r))` }}>
              <Link href={href} draggable={false} className="block h-full" onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) angle.set(-i * STEP); }}>
                <Image src={`/products/${key}.jpg`} alt="" fill sizes="(max-width: 640px) 380px, 520px" priority={i < 2 || i === ITEMS.length - 1} draggable={false} className="object-cover" />
                <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-ink/85 to-transparent px-5 pt-14 pb-4 font-display text-lg font-semibold text-white">{name}</span>
              </Link>
            </li>
          ))}
        </motion.ul>
      </div>
      <button type="button" onClick={() => setPaused(!paused)} className="motion-reduce:hidden absolute right-0 bottom-0 rounded-full border border-white/25 p-2.5 text-white hover:bg-white/10" aria-label={paused ? 'Play the carousel' : 'Pause the carousel'}>{paused ? <Play size={16} /> : <Pause size={16} />}</button>
    </div>
  );
}
