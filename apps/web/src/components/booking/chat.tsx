'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtTime } from '@/lib/format';
import { ReportButton } from '../report-review';
import { Button, cx, ErrorNotice, Skeleton, useAction } from '../ui';

/** With `fill`, the chat takes its parent's height: messages scroll and the input stays at the bottom. */
export function Chat({ booking, readOnly, fill }: { booking: string; readOnly?: boolean; fill?: boolean }) {
  const { user } = useAuth();
  const cache = useQueryClient();
  const { run, busy } = useAction();
  const [body, setBody] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const { data, error, refetch } = useQuery({ queryKey: ['thread', booking], queryFn: () => api<any[]>(`/messages/${booking}`), refetchInterval: 8000 });
  const count = data?.length ?? 0;
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; if (count) void cache.invalidateQueries({ queryKey: ['unread'] }); }, [count, cache]);
  if (error) return <ErrorNotice error={error} retry={() => refetch()} />;
  if (!data) return <Skeleton rows={2} />;
  return (
    <div className={cx(fill && 'flex min-h-0 flex-1 flex-col')}>
      <div ref={box} className={cx('space-y-3 overflow-y-auto pr-1', fill ? 'flex min-h-0 flex-1 flex-col [&>:first-child]:mt-auto' : 'max-h-96')} role="log" aria-label="Messages" tabIndex={0}>
        {!count && <p className="py-4 text-sm text-muted">No messages yet. {!readOnly && 'Say hello or ask a question.'}</p>}
        {data.map((m) => { const mine = m.sender === user?._id; return (
          <div key={m._id} className={cx('flex items-end gap-1', mine && 'justify-end')}><div className={cx('max-w-[80%] rounded-2xl px-4 py-2.5 text-[15px]', mine ? 'rounded-br-md bg-pine text-white' : 'rounded-bl-md bg-mist text-ink')}><p className="break-words whitespace-pre-line">{m.body}</p><p className={cx('mt-1 text-xs', mine ? 'text-white/70' : 'text-muted')}>{fmtTime(m.createdAt)}{mine && (m.readAt ? ', read' : ', sent')}</p></div>{!mine && !readOnly && <ReportButton path={`/messages/${m._id}/report`} what="message" />}</div>
        ); })}
      </div>
      {!readOnly && <form className="mt-4 flex shrink-0 gap-2" onSubmit={(e) => { e.preventDefault(); if (body.trim()) void run('send', () => post(`/messages/${booking}`, { body: body.trim() })).then((ok) => { if (ok) { setBody(''); void refetch(); } }); }}><input className="field" aria-label="Write a message" placeholder="Write a message" maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} /><Button type="submit" busy={!!busy} disabled={!body.trim()} aria-label="Send" className="btn-primary px-4">{!busy && <Send size={18} aria-hidden />}</Button></form>}
    </div>
  );
}
