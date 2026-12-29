'use client';
import { Flag } from 'lucide-react';
import { useState } from 'react';
import { post } from '@/lib/api';
import { useAuth, useLoginRedirect } from '@/lib/auth';
import { Button, Field, Modal, useAction } from './ui';

export function ReportButton({ path, what }: { path: string; what: string }) {
  const { user } = useAuth();
  const login = useLoginRedirect();
  const { run, busy, error } = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  return (
    <>
      <button type="button" className="rounded-lg p-2 text-muted hover:bg-mist hover:text-rust" aria-label={`Report this ${what}`} title={`Report this ${what}`} onClick={() => (user ? setOpen(true) : login())}><Flag size={15} /></button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Report this ${what}`}>
        <form onSubmit={async (e) => { e.preventDefault(); if (await run('r', () => post(path, { reason }), 'Thanks. An administrator will look at it.')) setOpen(false); }}>
          <Field label="What is wrong with it?" error={error?.message}>{(p) => <textarea {...p} required minLength={3} maxLength={500} rows={3} className="field" value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
          <Button type="submit" busy={!!busy} className="btn-primary mt-5">Send report</Button>
        </form>
      </Modal>
    </>
  );
}
