'use client';
import { FileText, ImagePlus, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { api, mediaUrl, upload, type Uploaded } from '@/lib/api';
import { cx, messageOf } from './ui';

interface Pending { key: string; file: File; preview: string; progress: number; error?: string }

/** Uploads as soon as files are chosen. `value` holds only finished uploads. */
export function Uploader({ category, value, onChange, max = 10, accept = 'image/jpeg,image/png,image/webp', label, hint, onBusy }: {
  category: string; value: Uploaded[]; onChange: (v: Uploaded[]) => void; max?: number; accept?: string; label: string; hint?: string; onBusy?: (busy: boolean) => void;
}) {
  const id = useId();
  const [pending, setPending] = useState<Pending[]>([]);
  const [note, setNote] = useState('');
  const latest = useRef(value);
  latest.current = value;
  const uploading = pending.some((p) => !p.error);
  useEffect(() => onBusy?.(uploading), [uploading]); // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (key: string, change: Partial<Pending>) => setPending((x) => x.map((p) => (p.key === key ? { ...p, ...change } : p)));
  const drop = (p: Pending) => { URL.revokeObjectURL(p.preview); setPending((x) => x.filter((y) => y.key !== p.key)); };
  const start = async (p: Pending) => {
    patch(p.key, { error: undefined, progress: 0 });
    try {
      const done = await upload(p.file, category, (progress) => patch(p.key, { progress }));
      latest.current = [...latest.current, done];
      onChange(latest.current);
      drop(p);
    } catch (e) { patch(p.key, { error: messageOf(e) }); }
  };
  const add = (files: FileList | null) => {
    const room = max - value.length - pending.length;
    const chosen = [...(files ?? [])];
    setNote(chosen.length > room ? `You can add up to ${max}. Extra files were skipped.` : '');
    const next = chosen.slice(0, Math.max(0, room)).map((file) => ({ key: `${file.name}-${Math.random()}`, file, preview: URL.createObjectURL(file), progress: 0 }));
    setPending((x) => [...x, ...next]);
    next.forEach((p) => void start(p));
  };
  const remove = (u: Uploaded) => {
    onChange(value.filter((x) => x.id !== u.id));
    // Files already attached to a record are kept by the server.
    if (/^[a-f\d]{24}$/.test(u.id)) api(`/media/${u.id}`, { method: 'DELETE' }).catch(() => undefined);
  };
  const tile = 'relative aspect-square overflow-hidden rounded-xl border border-line bg-mist';
  const full = value.length + pending.length >= max;
  return (
    <div>
      <p className="label" id={`${id}-l`}>{label}</p>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5" aria-labelledby={`${id}-l`}>
        {value.map((u) => (
          <li key={u.id} className={tile}>
            <Preview url={mediaUrl(u.url, 300)} type={u.resourceType} name={u.originalName} />
            <button type="button" onClick={() => remove(u)} className="absolute top-1.5 right-1.5 rounded-lg bg-white/95 p-1.5 text-ink shadow hover:text-rust" aria-label={`Remove ${u.originalName ?? 'file'}`}><Trash2 size={15} /></button>
          </li>
        ))}
        {pending.map((p) => (
          <li key={p.key} className={tile}>
            <Preview url={p.preview} type={p.file.type.split('/')[0]} name={p.file.name} />
            <div className={cx('absolute inset-0 flex flex-col items-center justify-center gap-2 p-2 text-center text-xs font-medium text-white', p.error ? 'bg-rust/90' : 'bg-ink/55')}>
              {p.error ? (
                <><span className="line-clamp-3">{p.error}</span><span className="flex gap-1"><button type="button" onClick={() => start(p)} className="rounded bg-white/20 p-1.5" aria-label={`Retry ${p.file.name}`}><RotateCcw size={14} /></button><button type="button" onClick={() => drop(p)} className="rounded bg-white/20 p-1.5" aria-label={`Discard ${p.file.name}`}><Trash2 size={14} /></button></span></>
              ) : (
                <><span className="tnum">{p.progress}%</span><progress value={p.progress} max={100} className="h-1.5 w-4/5 accent-sun" aria-label={`Uploading ${p.file.name}`} /></>
              )}
            </div>
          </li>
        ))}
        {!full && (
          <li>
            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-pine/40 text-center text-[13px] font-medium text-pine transition hover:bg-pine-50 has-focus-visible:outline-2 has-focus-visible:outline-pine">
              <ImagePlus size={22} aria-hidden />Add {max === 1 ? 'file' : 'files'}
              <input type="file" className="sr-only" accept={accept} multiple={max > 1} aria-label={label} onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
            </label>
          </li>
        )}
      </ul>
      {(note || hint) && <p className="mt-2 text-[13px] text-muted">{note || hint}</p>}
    </div>
  );
}

export function Preview({ url, type, name }: { url: string; type: string; name?: string }) {
  if (type === 'video') return <video src={url} className="h-full w-full object-cover" muted playsInline preload="metadata" />;
  if (type === 'raw' || type === 'application') return <span className="flex h-full flex-col items-center justify-center gap-1 p-2 text-center text-xs break-all"><FileText size={24} aria-hidden />{name ?? 'Document'}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={name ?? 'Uploaded file'} className="h-full w-full object-cover" />;
}
