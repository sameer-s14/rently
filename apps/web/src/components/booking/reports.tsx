'use client';
import { ReportPhase } from '@rently/shared';
import { useState } from 'react';
import { mediaUrl, post, type Uploaded } from '@/lib/api';
import { fmtTime, inr, label } from '@/lib/format';
import { Preview, Uploader } from '../uploader';
import { Badge, Button, Field, Modal, Notice, useAction } from '../ui';

const FILES = 'image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime';
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 30);

export function EvidenceGrid({ items }: { items: any[] }) {
  const [open, setOpen] = useState<any>(null);
  if (!items.length) return null;
  return (
    <>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">{items.map((e) => <li key={e._id}><button type="button" onClick={() => setOpen(e)} className="block w-full text-left"><span className="block aspect-square overflow-hidden rounded-xl bg-mist"><Preview url={mediaUrl(e.media.url)} type={e.media.resourceType} name={e.description ?? label(e.category)} /></span><span className="mt-1.5 block truncate text-xs">{e.description || label(e.category)}</span></button></li>)}</ul>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? label(open.category) : ''} wide>
        {open && <><div className="overflow-hidden rounded-xl bg-mist">{open.media.resourceType === 'video' ? <video src={mediaUrl(open.media.url)} controls className="max-h-[60dvh] w-full" /> :
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaUrl(open.media.url)} alt={open.description ?? label(open.category)} className="mx-auto max-h-[60dvh] object-contain" />}</div>
          {open.description && <p className="mt-4 text-ink">{open.description}</p>}<p className="mt-2 text-sm text-muted">Added by {open.uploadedBy?.name}, {fmtTime(open.createdAt)}</p><p className="mt-1 text-xs break-all text-muted">Original file {open.original?.originalName}, SHA-256 {open.original?.sha256}</p></>}
      </Modal>
    </>
  );
}

export function ReportForm({ booking: b, phase, done }: { booking: any; phase: ReportPhase; done: () => void }) {
  const before = phase === ReportPhase.BEFORE;
  const { run, busy, error } = useAction();
  const [files, setFiles] = useState<Uploaded[]>([]);
  const [damage, setDamage] = useState<Uploaded[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploading2, setUploading2] = useState(false);
  const [f, setF] = useState({ notes: '', existingDefects: '', accessories: (b.product.accessories ?? []).join('\n'), missing: [] as string[], serialNumber: '', damageNotes: '', deduction: '' });
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void run('report', () => post(`/condition-reports/${b._id}`, {
      phase, notes: f.notes, accessories: before ? lines(f.accessories) : (b.product.accessories ?? []).filter((a: string) => !f.missing.includes(a)),
      ...(before ? { existingDefects: lines(f.existingDefects), ...(f.serialNumber && { serialNumber: f.serialNumber }) } : { missingAccessories: f.missing, damageNotes: f.damageNotes, proposedDeduction: Number(f.deduction) || 0 }),
      evidence: [...files.map((x) => ({ media: x.id, category: x.resourceType === 'video' ? 'PRODUCT_VIDEO' : 'PRODUCT_PHOTO' })), ...damage.map((x) => ({ media: x.id, category: before ? 'DEFECT' : 'DAMAGE' }))],
    }), 'Report submitted').then((ok) => ok && done());
  };
  const category = before ? 'CONDITION_BEFORE' : 'CONDITION_AFTER';
  return (
    <form onSubmit={submit} className="space-y-5">
      <Uploader category={category} accept={FILES} value={files} onChange={setFiles} onBusy={setUploading} label="Photos and video of the whole item" hint="Show every side. A short video of it working helps." />
      <Uploader category={category} accept={FILES} value={damage} onChange={setDamage} onBusy={setUploading2} label={before ? 'Close-ups of existing marks (optional)' : 'Close-ups of new damage (optional)'} />
      <Field label={before ? 'Condition notes' : 'Inspection notes'}>{(p) => <textarea {...p} required minLength={5} maxLength={2000} rows={3} className="field" value={f.notes} onChange={set('notes')} />}</Field>
      {before ? <>
        <Field label="Existing scratches or defects" optional hint="One on each line">{(p) => <textarea {...p} rows={2} className="field" value={f.existingDefects} onChange={set('existingDefects')} />}</Field>
        <Field label="Accessories handed over" hint="One on each line">{(p) => <textarea {...p} rows={3} className="field" value={f.accessories} onChange={set('accessories')} />}</Field>
        <Field label="Serial number" optional hint="Private. The renter will not see it. Left blank, we use the one on your listing.">{(p) => <input {...p} maxLength={80} className="field" value={f.serialNumber} onChange={set('serialNumber')} />}</Field>
      </> : <>
        {!!b.product.accessories?.length && <fieldset><legend className="label">Tick anything that is missing</legend>{b.product.accessories.map((a: string) => <label key={a} className="flex min-h-9 items-center gap-3 text-sm"><input type="checkbox" className="h-4.5 w-4.5 accent-pine" checked={f.missing.includes(a)} onChange={(e) => setF({ ...f, missing: e.target.checked ? [...f.missing, a] : f.missing.filter((x) => x !== a) })} />{a}</label>)}</fieldset>}
        <Field label="New damage" optional>{(p) => <textarea {...p} rows={2} maxLength={2000} className="field" value={f.damageNotes} onChange={set('damageNotes')} />}</Field>
        <Field label="Deduct from the deposit (₹)" optional hint={`Up to ${inr(b.charges.deposit)}. Describe the damage or missing item if you deduct anything. Late fees are added for you.`}>{(p) => <input {...p} type="number" min={0} max={b.charges.deposit} step={1} inputMode="numeric" className="field" value={f.deduction} onChange={set('deduction')} />}</Field>
      </>}
      <Notice tone="warn">Once you submit, these files are locked. Nobody can edit or delete them.</Notice>
      {error && <Notice tone="bad">{error.message}</Notice>}
      <Button type="submit" busy={!!busy} disabled={uploading || uploading2 || files.length + damage.length === 0}>{uploading || uploading2 ? 'Waiting for uploads' : 'Submit report'}</Button>
    </form>
  );
}

export function ReportView({ r, evidence }: { r: any; evidence: any[] }) {
  const facts = [['Notes', r.notes], ['Existing marks', r.existingDefects?.join(', ')], ['Accessories', r.accessories?.join(', ')], ['Missing', r.missingAccessories?.join(', ')], ['Damage', r.damageNotes], ['Serial number (private)', r.serialNumber], ['Proposed deduction', r.proposedDeduction ? inr(r.proposedDeduction) : ''], ['Late fee', r.lateFee ? inr(r.lateFee) : ''], ['Renter’s note', r.responseNote]].filter(([, v]) => v);
  return (
    <div><div className="mb-3 flex flex-wrap items-center gap-3"><h3 className="font-semibold">{r.phase === 'BEFORE' ? 'Before handover' : 'After return'}</h3><Badge tone={r.status === 'ACCEPTED' ? 'good' : r.status === 'DISPUTED' ? 'bad' : 'warn'}>{({ SUBMITTED: 'Waiting for renter', ACCEPTED: 'Agreed by renter', DISPUTED: 'Disputed by renter' } as Record<string, string>)[r.status] ?? label(r.status)}</Badge><span className="text-[13px] text-muted">{fmtTime(r.createdAt)}</span></div>
      <dl className="mb-4 space-y-1.5 text-sm">{facts.map(([k, v]) => <div key={k} className="sm:flex sm:gap-3"><dt className="w-44 shrink-0 text-muted">{k}</dt><dd className="text-ink">{v}</dd></div>)}</dl><EvidenceGrid items={evidence.filter((e) => e.report === r._id)} /></div>
  );
}
