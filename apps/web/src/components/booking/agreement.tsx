'use client';
import { useQuery } from '@tanstack/react-query';
import { Download, PenLine } from 'lucide-react';
import { useState } from 'react';
import { api, download, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtTime } from '@/lib/format';
import { Badge, Button, ErrorNotice, Field, Modal, Notice, Skeleton, useAction } from '../ui';

export function AgreementCard({ id, canSign, onSigned }: { id: string; canSign?: boolean; onSigned?: () => void }) {
  const { user } = useAuth();
  const { run, busy, error } = useAction();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [accept, setAccept] = useState(false);
  const { data: a, error: failed, refetch } = useQuery({ queryKey: ['agreement', id], queryFn: () => api(`/agreements/${id}`), enabled: open });
  const mine = a && (a.party === 'owner' ? a.ownerSignature : a.party === 'renter' ? a.renterSignature : true);
  const sign = (e: React.FormEvent) => { e.preventDefault(); void run('sign', () => post(`/agreements/${id}/sign`, { name, accept }), 'Agreement signed').then((ok) => { if (ok) { void refetch(); onSigned?.(); } }); };
  return (
    <>
      <div className="flex flex-wrap gap-3"><Button className={canSign ? 'btn-primary' : 'btn-ghost'} onClick={() => setOpen(true)}><PenLine size={16} aria-hidden />{canSign ? 'Read and sign' : 'Read agreement'}</Button><Button className="btn-ghost" busy={busy === 'pdf'} onClick={() => run('pdf', () => download(`/agreements/${id}/pdf`, 'agreement.pdf'))}><Download size={16} aria-hidden />Download PDF</Button></div>
      <Modal open={open} onClose={() => setOpen(false)} title="Rental agreement" wide>
        {failed ? <ErrorNotice error={failed} /> : !a ? <Skeleton /> : <>
          <p className="flex flex-wrap items-center gap-3 text-sm"><span>{a.reference}, version {a.version}</span><Badge status={a.status} /></p>
          <ol className="mt-5 max-h-[38dvh] space-y-4 overflow-y-auto rounded-xl bg-mist p-5" tabIndex={0} aria-label="Agreement text">{a.sections.map((s: any, i: number) => <li key={s.heading}><h3 className="font-semibold">{i + 1}. {s.heading}</h3><p className="mt-1 text-sm">{s.body}</p></li>)}</ol>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">{[['Owner', a.ownerSignature], ['Renter', a.renterSignature]].map(([r, s]: any) => <div key={r} className="rounded-xl border border-line p-4"><p className="text-sm text-muted">{r}</p>{s ? <><p className="font-serif text-xl text-ink italic">{s.name}</p><p className="text-xs text-muted">{fmtTime(s.at)}</p></> : <p className="mt-1 text-sm">Not signed yet</p>}</div>)}</div>
          {canSign && !mine && <form onSubmit={sign} className="mt-6 space-y-4"><label className="flex items-start gap-3 text-sm text-ink"><input type="checkbox" required className="mt-0.5 h-5 w-5 accent-pine" checked={accept} onChange={(e) => setAccept(e.target.checked)} />I have read this agreement and accept its terms.</label><Field label="Type your full name to sign" hint={`Exactly as on your account: ${user?.name}`}>{(p) => <input {...p} required className="field font-serif text-lg italic" value={name} onChange={(e) => setName(e.target.value)} />}</Field>{error && <Notice tone="bad">{error.message}</Notice>}<Button type="submit" busy={busy === 'sign'} disabled={!accept || !name.trim()}>Sign agreement</Button></form>}
          <p className="mt-5 text-[13px] text-muted">This is a demo e-signature. It is not a certified digital signature.</p></>}
      </Modal>
    </>
  );
}
