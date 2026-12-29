'use client';
import { useState } from 'react';
import { mediaUrl } from '@/lib/api';
import { cx, Img } from './ui';

export function Gallery({ images, video, name }: { images: { url: string }[]; video?: { url: string }; name: string }) {
  const [i, setI] = useState(0);
  const count = images.length + (video ? 1 : 0);
  const showVideo = video && i === images.length;
  return (
    <div>
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-mist">{showVideo ? <video src={mediaUrl(video.url)} controls playsInline className="h-full w-full bg-ink object-contain" /> : <Img key={i} src={images[i]?.url} alt={`${name}, photo ${i + 1}`} sizes="(max-width: 1024px) 100vw, 60vw" width={1400} priority />}</div>
      {count > 1 && <div className="mt-3 flex gap-3 overflow-x-auto p-1">{Array.from({ length: count }, (_, n) => <button key={n} type="button" onClick={() => setI(n)} aria-label={n === images.length ? 'Show video' : `Show photo ${n + 1}`} aria-pressed={n === i} className={cx('relative aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-xl', n === i ? 'ring-2 ring-pine ring-offset-2' : 'opacity-75 hover:opacity-100')}>{n === images.length ? <span className="flex h-full items-center justify-center bg-ink text-sm font-semibold text-white">Video</span> : <Img src={images[n].url} alt="" sizes="96px" width={200} />}</button>)}</div>}
    </div>
  );
}
