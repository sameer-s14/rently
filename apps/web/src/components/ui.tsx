'use client';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Loader2, Package, ShieldCheck, Star, X } from 'lucide-react';
import NextImage from 'next/image';
import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { ApiError, mediaUrl } from '@/lib/api';
import { cx, label, type Tone, toneOf } from '@/lib/format';

export { cx };

/** Bundled photos go through Next's optimiser; uploads are already sized by Cloudinary or served as they are. */
export function Img({ src, alt, className, sizes = '(max-width: 640px) 100vw, 33vw', priority, width = 900 }: { src?: string | null; alt: string; className?: string; sizes?: string; priority?: boolean; width?: number }) {
  if (!src) return <span className="absolute inset-0 flex items-center justify-center bg-pine-50 text-pine"><Package size={28} aria-hidden /><span className="sr-only">No photo yet</span></span>;
  const url = mediaUrl(src, width);
  if (url.startsWith('/products/')) return <NextImage src={url} alt={alt} fill sizes={sizes} priority={priority} className={cx('object-cover', className)} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} loading={priority ? 'eager' : 'lazy'} decoding="async" className={cx('absolute inset-0 h-full w-full object-cover', className)} />;
}

export function Avatar({ name, src, size = 40 }: { name?: string; src?: string; size?: number }) {
  const initials = (name ?? '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-pine-100 font-display font-semibold text-pine" style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden>
      {src ? <Img src={src} alt="" sizes={`${size}px`} width={size * 2} /> : initials}
    </span>
  );
}

const TONE: Record<Tone, string> = { good: 'bg-pine-50 text-pine', warn: 'bg-sun-100 text-[#7a4b00]', bad: 'bg-rust-50 text-rust', info: 'bg-sky-50 text-sky', mute: 'bg-mist text-body' };
export const Badge = ({ status, children, tone }: { status?: string; children?: React.ReactNode; tone?: Tone }) => (
  <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap', TONE[tone ?? toneOf(status)])}>{children ?? label(status)}</span>
);
export const VerifiedMark = () => <span className="inline-flex items-center gap-1 text-xs font-medium text-pine"><ShieldCheck size={14} aria-hidden />ID checked (demo)</span>;
export const SimulatedNote = ({ children }: { children?: React.ReactNode }) => <p className="rounded-xl bg-sun-100 px-4 py-3 text-sm text-[#6b4300]">{children ?? 'This is a demo. Payments and deposits are simulated, and no money moves.'}</p>;

export function Rating({ value, count, className }: { value?: number; count?: number; className?: string }) {
  if (!count) return <span className={cx('text-sm text-muted', className)}>No reviews yet</span>;
  return (
    <span className={cx('tnum inline-flex items-center gap-1 text-sm font-medium text-ink', className)}>
      <Star size={14} className="fill-sun text-sun" aria-hidden /><span className="sr-only">Rated</span>{(value ?? 0).toFixed(1)}<span className="font-normal text-muted">({count})</span>
    </span>
  );
}
export function StarInput({ label: text, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <fieldset className="flex items-center justify-between gap-4">
      <legend className="float-left text-sm font-medium text-ink">{text}</legend>
      <div className="flex">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer rounded p-1.5 has-focus-visible:outline-2 has-focus-visible:outline-pine">
            <input type="radio" name={text} value={n} checked={value === n} onChange={() => onChange(n)} className="sr-only" />
            <span className="sr-only">{n} out of 5</span><Star size={24} aria-hidden className={n <= value ? 'fill-sun text-sun' : 'text-line'} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const Spinner = ({ size = 16 }: { size?: number }) => <Loader2 size={size} className="animate-spin" aria-hidden />;
export function Button({ busy, className = 'btn-primary', children, disabled, type = 'button', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  return <button type={type} className={className} disabled={disabled || busy} aria-busy={busy || undefined} {...p}>{busy && <Spinner />}{children}</button>;
}

export function Field({ label: text, hint, error, children, className, optional }: { label: string; hint?: string; error?: string; optional?: boolean; className?: string; children: (p: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => React.ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{text}{optional && <span className="font-normal text-muted"> (optional)</span>}</label>
      {children({ id, ...(note && { 'aria-describedby': `${id}-n` }), ...(error && { 'aria-invalid': true }) })}
      {note && <p id={`${id}-n`} className={cx('mt-1.5 text-[13px]', error ? 'text-rust' : 'text-muted')}>{note}</p>}
    </div>
  );
}

export function Notice({ tone = 'info', title, children, action }: { tone?: Tone; title?: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className={cx('flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl px-4 py-3.5 text-sm', TONE[tone])} role={tone === 'bad' ? 'alert' : undefined}>
      <div className="min-w-0 flex-1 basis-60">{title && <p className="font-semibold">{title}</p>}{children && <div className={cx(title && 'mt-0.5 opacity-90')}>{children}</div>}</div>{action}
    </div>
  );
}
export const ErrorNotice = ({ error, retry }: { error: unknown; retry?: () => void }) => (
  <Notice tone="bad" title="This did not load" action={retry && <Button className="btn-ghost btn-sm" onClick={retry}>Try again</Button>}>{messageOf(error)}</Notice>
);
export const messageOf = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');

export function Empty({ icon: Icon, title, children, action }: { icon?: React.ElementType; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-14 text-center">
      {Icon && <Icon size={28} className="mb-3 text-pine" aria-hidden />}<p className="font-display text-lg font-semibold text-ink">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-muted">{children}</p>}{action && <div className="mt-5">{action}</div>}
    </div>
  );
}
export const Skeleton = ({ rows = 4 }: { rows?: number }) => <div className="space-y-3" role="status"><span className="sr-only">Loading</span>{Array.from({ length: rows }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-mist" />)}</div>;

export function Pager({ page, pages, onPage, base }: { page: number; pages: number; onPage?: (p: number) => void; base?: string }) {
  if (pages <= 1) return null;
  const item = (to: number, text: string, icon: React.ReactNode) => {
    const off = to < 1 || to > pages;
    if (base && !off) return <Link href={`${base}${base.includes("?") ? "&" : "?"}page=${to}`} className="btn-ghost btn-sm">{icon}<span>{text}</span></Link>;
    return <Button className="btn-ghost btn-sm" disabled={off} onClick={() => onPage?.(to)}>{icon}<span>{text}</span></Button>;
  };
  return (
    <nav className="mt-6 flex items-center justify-center gap-3" aria-label="Pages">
      {item(page - 1, 'Previous', <ChevronLeft size={16} aria-hidden />)}<span className="tnum text-sm text-muted">Page {page} of {pages}</span>{item(page + 1, 'Next', <ChevronRight size={16} aria-hidden />)}
    </nav>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-label={title}
      className={cx('m-auto max-h-[90dvh] w-[calc(100%-2rem)] overflow-auto rounded-2xl bg-white p-0 text-body shadow-pop backdrop:bg-ink/50', wide ? 'max-w-3xl' : 'max-w-lg')}>
      {open && (
        <div className="p-6">
          <div className="mb-5 flex items-start justify-between gap-4"><h2 className="text-xl font-semibold">{title}</h2><button type="button" onClick={onClose} className="-m-2 rounded-lg p-2 hover:bg-mist" aria-label="Close"><X size={20} /></button></div>
          {children}
        </div>
      )}
    </dialog>
  );
}

type Toast = { id: number; text: string; bad?: boolean };
const ToastContext = createContext<(text: string, bad?: boolean) => void>(() => undefined);
export const useToast = () => useContext(ToastContext);
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const show = useCallback((text: string, bad?: boolean) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x.slice(-2), { id, text, bad }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), bad ? 7000 : 4000);
  }, []);
  return (
    <MotionConfig reducedMotion="user">
      <ToastContext.Provider value={show}>
        {children}

        <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[100] flex flex-col items-center gap-2 sm:right-6 sm:left-auto sm:items-end" role="status" aria-live="polite">
          <AnimatePresence>
            {items.map((t) => (
              <motion.div key={t.id} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} className="pointer-events-auto flex max-w-md items-start gap-3 rounded-xl bg-ink px-4 py-3 text-sm text-white shadow-pop">
                {t.bad ? <AlertCircle size={18} className="mt-0.5 shrink-0 text-[#ff9c87]" aria-hidden /> : <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-sun" aria-hidden />}{t.text}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </ToastContext.Provider>
    </MotionConfig>
  );
}

/** Runs an action once at a time, reports the outcome, and returns whether it worked. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const lock = useRef(false);
  const run = useCallback(async (key: string, work: () => Promise<unknown>, done?: string): Promise<boolean> => {
    if (lock.current) return false;
    lock.current = true;
    setBusy(key);
    setError(null);
    try {
      await work();
      if (done) toast(done);
      return true;
    } catch (e) {
      if (!(e instanceof ApiError)) console.error(e);
      setError(e instanceof ApiError ? e : new ApiError(messageOf(e), 0));
      toast(messageOf(e), true);
      return false;
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }, [toast]);
  return { run, busy, error };
}
