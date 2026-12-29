'use client';
import { DisputeType } from '@rently/shared';
import { useState } from 'react';
import { post, type Uploaded } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtTime, inr, label } from '@/lib/format';
import { Uploader } from '../uploader';
import { Badge, Button, Field, Notice, useAction } from '../ui';
import { EvidenceGrid } from './reports';

const FILES = 'image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime';
const asEvidence = (files: Uploaded[]) => files.map((f) => ({ media: f.id, category: 'DISPUTE' }));

export function DisputeForm({ booking, done }: { booking: string; done: () => void }) {
  const { run, busy, error } = useAction();
  const [type, setType] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<Uploaded[]>([]);
  const [uploading, setUploading] = useState(false);
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void run('d', () => post('/disputes', { booking, type, description, evidence: asEvidence(files) }), 'Dispute raised').then((ok) => ok && done()); }}>
      <p className="text-sm">Try a message first if you can. A dispute pauses the booking and the deposit until an administrator decides.</p>
      <Field label="What is this about?">{(p) => <select {...p} required className="field" value={type} onChange={(e) => setType(e.target.value)}><option value="">Choose one</option>{Object.values(DisputeType).map((t) => <option key={t} value={t}>{label(t)}</option>)}</select>}</Field>
      <Field label="What happened?" hint="At least 20 characters. Dates and details help.">{(p) => <textarea {...p} required minLength={20} maxLength={3000} rows={5} className="field" value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
      <Uploader category="CONDITION_AFTER" accept={FILES} value={files} onChange={setFiles} onBusy={setUploading} label="Supporting photos or video (optional)" />
      {error && <Notice tone="bad">{error.message}</Notice>}<Button type="submit" busy={!!busy} disabled={uploading}>Raise dispute</Button>
    </form>
  );
}
export function DisputeView({ d, evidence, reload }: { d: any; evidence: any[]; reload: () => void }) {
  const { user } = useAuth();
  const { run, busy, error } = useAction();
  const [response, setResponse] = useState('');
  const [files, setFiles] = useState<Uploaded[]>([]);
  const [uploading, setUploading] = useState(false);
  const open = ['OPEN', 'UNDER_REVIEW', 'WAITING_FOR_RESPONSE'].includes(d.status);
  const raised = d.raisedBy === user?._id;
  const involved = raised || d.against === user?._id;
  const act = (key: string, path: string, body: object, msg: string) => run(key, () => post(`/disputes/${d._id}/${path}`, body), msg).then((ok) => { if (ok) reload(); return ok; });
  return (
    <div className="space-y-5">
      <p className="flex flex-wrap items-center gap-3 text-sm"><Badge status={d.status} /><span className="font-medium text-ink">{label(d.type)}</span><span className="text-muted">{d.reference}, {fmtTime(d.createdAt)}</span></p>
      <div><p className="text-sm text-muted">{raised ? 'You said' : 'They said'}</p><p className="mt-1 text-ink">{d.description}</p></div>
      {d.response && <div><p className="text-sm text-muted">{raised ? 'They replied' : 'You replied'}</p><p className="mt-1 text-ink">{d.response}</p></div>}
      <EvidenceGrid items={evidence.filter((e) => e.dispute === d._id)} />
      {d.decision && <Notice tone={d.status === 'REJECTED' ? 'mute' : 'good'} title={d.deduction != null ? `Decision: ${inr(d.deduction)} deducted from the deposit` : 'Decision: not upheld'}>{d.decision}</Notice>}
      {open && involved && <>
        {!raised && !d.response && <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void act('respond', 'respond', { response }, 'Response sent'); }}><Field label="Your side of it">{(p) => <textarea {...p} required minLength={10} maxLength={3000} rows={4} className="field" value={response} onChange={(e) => setResponse(e.target.value)} />}</Field><Button type="submit" busy={busy === 'respond'}>Send response</Button></form>}
        <div className="space-y-3"><Uploader category="CONDITION_AFTER" accept={FILES} value={files} onChange={setFiles} onBusy={setUploading} label="Add evidence" />{!!files.length && <Button className="btn-ghost" busy={busy === 'evidence'} disabled={uploading} onClick={() => act('evidence', 'evidence', { evidence: asEvidence(files) }, 'Evidence added').then((ok) => ok && setFiles([]))}>Submit evidence</Button>}</div>
        {error && <Notice tone="bad">{error.message}</Notice>}
        {raised && <Button className="btn-danger" busy={busy === 'close'} onClick={() => act('close', 'close', {}, 'Dispute withdrawn')}>Withdraw dispute</Button>}
      </>}
    </div>
  );
}
