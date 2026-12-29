'use client';
import { Component, type ComponentType, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { cx } from '../ui';

export interface SceneProps { running: boolean; still: boolean; onReady: () => void; model?: any }

class Guard extends Component<{ fallback: React.ReactNode; children: React.ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.warn('3D scene unavailable, showing the image instead', e); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
function hasWebGL() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch { return false; }
}

/**
 * Shows the fallback first and swaps in the 3D scene once it has drawn. The
 * scene only loads near the viewport, pauses out of view, and is skipped for
 * data saver or missing WebGL.
 */
export function SceneFrame({ load, fallback, className, ...rest }: { load: () => Promise<{ default: ComponentType<any> }>; fallback: React.ReactNode; className?: string; model?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [Scene] = useState(() => lazy(load));
  const [want, setWant] = useState(false);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [still, setStill] = useState(false);
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setStill(motion.matches);
    sync();
    motion.addEventListener('change', sync);
    const able = !(navigator as any).connection?.saveData && hasWebGL();
    let idle = 0;
    const io = new IntersectionObserver(([e]) => {
      setVisible(e.isIntersecting);
      // Wait for a quiet moment, so text and search are usable first.
      if (e.isIntersecting && able && !idle) idle = window.setTimeout(() => setWant(true), 300);
    }, { rootMargin: '80px' });
    if (box.current) io.observe(box.current);
    return () => { io.disconnect(); clearTimeout(idle); motion.removeEventListener('change', sync); };
  }, []);
  return (
    <div ref={box} className={cx('relative', className)}>
      <div className={cx('absolute inset-0 transition-opacity duration-700', ready && 'pointer-events-none opacity-0')} aria-hidden={ready}>{fallback}</div>
      {want && <Guard fallback={null}><Suspense fallback={null}><div className={cx('absolute inset-0 transition-opacity duration-700', !ready && 'opacity-0')} aria-hidden><Scene running={visible} still={still} onReady={() => setReady(true)} {...rest} /></div></Suspense></Guard>}
    </div>
  );
}
