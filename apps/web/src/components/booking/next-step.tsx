'use client';
import { addDays, BookingStatus as B, CANCELLABLE_STATUSES, DISPUTABLE_STATUSES, ReportPhase, today } from '@rently/shared';
import Link from 'next/link';
import { useState } from 'react';
import { post } from '@/lib/api';
import { fmtDay, fmtTime, inr, plural } from '@/lib/format';
import { Button, Field, Modal, Notice, StarInput, useAction } from '../ui';
import { AgreementCard } from './agreement';
import { DisputeForm } from './dispute';
import { ReportForm } from './reports';


function ReasonModal({ open, onClose, title, text, action, busy, error, optional, onSubmit }: { open: boolean; onClose: () => void; title: string; text?: string; action: string; busy: boolean; error?: string; optional?: boolean; onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  return <Modal open={open} onClose={onClose} title={title}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSubmit(reason.trim()); }}>{text && <p>{text}</p>}<Field label="Reason" optional={optional} hint="The other person will see this.">{(p) => <textarea {...p} required={!optional} minLength={3} maxLength={500} rows={3} className="field" value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>{error && <Notice tone="bad">{error}</Notice>}<Button type="submit" className="btn-danger" busy={busy}>{action}</Button></form></Modal>;
}

/** Says what happens next for this person, with the one main action first. */
export function NextStep({ b, reload }: { b: any; reload: () => void }) {
  const { run, busy, error } = useAction();
  const [modal, setModal] = useState<string | null>(null);
  const [until, setUntil] = useState('');
  const close = () => setModal(null);
  const act = (key: string, path: string, body: object, msg: string) => run(key, () => post(path, body), msg).then((ok) => { close(); reload(); return ok; });
  const s = b.status as B;
  const owner = b.party === 'owner', renter = b.party === 'renter';
  const them = owner ? b.renter.name.split(' ')[0] : b.owner.name.split(' ')[0];
  const base = `/bookings/${b._id}`;
  const x = b.extension;
  const beforeReport = b.reports.find((r: any) => r.phase === 'BEFORE');
  const afterReport = b.reports.find((r: any) => r.phase === 'AFTER');
  const signed = owner ? b.agreement?.ownerSignature?.at : b.agreement?.renterSignature?.at;
  const btn = (key: string, text: string, onClick: () => void, className = 'btn-primary') => <Button key={key} className={className} busy={busy === key} disabled={!!busy} onClick={onClick}>{text}</Button>;

  let title = '', text = '', actions: React.ReactNode = null;
  switch (s) {
    case B.REQUESTED:
      if (owner) { title = `${them} wants to rent this`; text = b.note ? `“${b.note}”` : 'Accept to hold the dates and ask for payment.'; actions = <>{btn('accept', 'Accept request', () => act('accept', `${base}/decision`, { accept: true }, 'Request accepted'))}{btn('reject', 'Decline', () => setModal('reject'), 'btn-ghost')}</>; }
      else { title = `Waiting for ${them}`; text = 'We will let you know as soon as they answer. There is nothing to pay yet.'; }
      break;
    case B.ACCEPTED: case B.PAYMENT_PENDING: case B.PAYMENT_FAILED:
      if (renter) { title = s === B.PAYMENT_FAILED ? 'Your payment did not go through' : 'Pay to confirm your booking'; text = `${inr(b.charges.total)} in total${b.paymentDueAt ? `, by ${fmtTime(b.paymentDueAt)}` : ''}. After that the dates are released.`; actions = <Link href={`${base}/pay`} className="btn-sun">{s === B.PAYMENT_FAILED ? 'Try again' : 'Pay now'}</Link>; }
      else { title = `Waiting for ${them} to pay`; text = `The dates are held${b.paymentDueAt ? ` until ${fmtTime(b.paymentDueAt)}` : ''}.`; }
      break;
    case B.PAYMENT_SUCCESS: title = 'Prepare the agreement'; text = 'The booking is paid. Create the rental agreement so both of you can sign it.'; actions = btn('agr', 'Create agreement', () => act('agr', `/agreements/booking/${b._id}`, {}, 'Agreement ready')); break;
    case B.AGREEMENT_PENDING: title = signed ? `Waiting for ${them} to sign` : 'Sign the rental agreement'; text = signed ? 'You have signed. The handover comes next.' : 'It sets out the charges, late fees and what happens if something is damaged.'; if (b.agreement) actions = <AgreementCard id={b.agreement._id} canSign={!signed} onSigned={reload} />; break;
    case B.READY_FOR_HANDOVER: {
      const early = today() < addDays(b.startDate, -1);
      if (!beforeReport) { title = owner ? 'Record the condition before handover' : `Waiting for ${them}’s condition report`; text = owner ? 'Photograph the item now. This is your proof if it comes back damaged.' : 'You will check the photos before the rental starts.'; if (owner) actions = btn('before', 'Start handover report', () => setModal('before')); }
      else if (renter) { title = 'Check the condition, then start your rental'; text = early ? `The report is ready below. You can confirm from ${fmtDay(addDays(b.startDate, -1))}.` : 'Compare the photos below with the item in front of you. If something is wrong, raise a dispute instead.'; actions = <Button busy={busy === 'ack'} disabled={!!busy || early} onClick={() => act('ack', `/condition-reports/${b._id}/before/acknowledge`, {}, 'Rental started')}>Confirm and start rental</Button>; }
      else { title = `Waiting for ${them} to confirm the handover`; text = 'The rental starts when they agree with your report.'; }
      break;
    }
    case B.ACTIVE: case B.OVERDUE:
      title = s === B.OVERDUE ? `Overdue by ${plural(b.lateDays, 'day')}` : renter ? `Yours until ${fmtDay(b.endDate)}` : `With ${them} until ${fmtDay(b.endDate)}`;
      text = s === B.OVERDUE ? `Late days cost ${inr(b.lateFeePerDay)} each, taken from the deposit. That is ${inr(Math.min(b.charges.deposit, b.lateDays * b.lateFeePerDay))} so far.${owner ? ' If the item does not come back, raise a dispute.' : ''}` : renter ? 'Start the return when you hand the item back.' : 'You can inspect the item once the return starts.';
      if (renter) actions = <>{btn('return', 'Return item', () => setModal('return'))}{(!x || !['REQUESTED', 'APPROVED'].includes(x.status)) && b.unit === 'DAY' && btn('ext', 'Extend rental', () => setModal('extend'), 'btn-ghost')}</>;
      break;
    case B.RETURN_REQUESTED: title = owner ? 'Inspect the returned item' : `Waiting for ${them} to inspect`; text = owner ? 'Photograph it again and note anything new. The renter then accepts or disputes your report.' : 'Your deposit is settled once you accept the inspection.'; if (owner) actions = btn('after', 'Start return report', () => setModal('after')); break;
    case B.UNDER_INSPECTION: {
      const cut = Math.min(b.charges.deposit, (afterReport?.proposedDeduction ?? 0) + (afterReport?.lateFee ?? 0));
      title = renter ? 'Review the inspection' : `Waiting for ${them} to respond`; text = `${cut ? `${inr(cut)} would be deducted and ${inr(b.charges.deposit - cut)} returned.` : `The full ${inr(b.charges.deposit)} deposit would be returned.`}`;
      if (renter) actions = <>{btn('done', cut ? 'Accept deduction' : 'Accept and finish', () => act('done', `/condition-reports/${b._id}/after/acknowledge`, {}, 'Deposit settled'))}{btn('dis', 'Dispute this', () => setModal('dispute'), 'btn-ghost')}</>;
      break;
    }
    case B.DISPUTED: title = 'A dispute is being reviewed'; text = 'The deposit stays held until an administrator decides. Add your side and any photos below.'; break;
    case B.COMPLETED: { const wrote = b.reviews.some((r: any) => (r.subjectRole === 'OWNER') === renter); title = 'This rental is complete'; text = wrote ? 'Thank you for leaving a review.' : `How was it with ${them}?`; if (!wrote && b.party !== 'admin') actions = btn('rev', 'Leave a review', () => setModal('review')); break; }
    case B.REJECTED: title = 'This request was declined'; text = b.cancelReason ?? ''; if (renter) actions = <Link href="/explore" className="btn-primary">Find another</Link>; break;
    case B.CANCELLED: title = 'This booking was cancelled'; text = b.cancelReason ?? ''; if (renter) actions = <Link href={`/products/${b.product._id}`} className="btn-primary">View the item</Link>; break;
  }
  const paid = [B.PAYMENT_SUCCESS, B.AGREEMENT_PENDING, B.READY_FOR_HANDOVER].includes(s);
  const full = today() < addDays(b.startDate, -2);
  const policy = !paid ? 'Nothing has been paid, so nothing is refunded.' : owner ? `The renter gets the full ${inr(b.charges.total)} back.` : `You get back your deposit${b.charges.deliveryFee ? ', the delivery fee' : ''} and ${full ? 'the full rental' : 'half the rental'}. The service fee is not refunded.`;
  const quiet = 'min-h-10 rounded-lg px-2 text-sm font-medium text-muted underline decoration-line underline-offset-4 hover:text-ink';
  const party = owner || renter;
  return (
    <section className="rounded-2xl bg-pine-50 p-6 sm:p-7" aria-labelledby="next">
      <h2 id="next" className="text-2xl font-semibold">{title}</h2>{text && <p className="mt-1.5 max-w-2xl">{text}</p>}
      {error && !modal && <div className="mt-4"><Notice tone="bad">{error.message}</Notice></div>}
      {party && actions && <div className="mt-5 flex flex-wrap gap-3">{actions}</div>}
      {x && ['REQUESTED', 'APPROVED'].includes(x.status) && party && (
        <div className="mt-5 rounded-xl bg-white p-4 text-sm"><p className="font-semibold text-ink">Extension to {fmtDay(x.newEndDate)}, {inr(x.total)}</p>
          {x.status === 'REQUESTED' ? owner ? <div className="mt-3 flex gap-2">{btn('xa', 'Approve', () => act('xa', `${base}/extension/decision`, { accept: true }, 'Extension approved'), 'btn-primary btn-sm')}{btn('xr', 'Decline', () => act('xr', `${base}/extension/decision`, { accept: false }, 'Extension declined'), 'btn-ghost btn-sm')}</div> : <p className="mt-1">Waiting for {them} to approve.</p>
            : renter ? <Link href={`${base}/pay?purpose=EXTENSION`} className="btn-sun btn-sm mt-3">Pay for extension</Link> : <p className="mt-1">Approved. Waiting for {them} to pay.</p>}</div>
      )}
      {party && <div className="mt-4 flex flex-wrap gap-x-5">
        {CANCELLABLE_STATUSES.includes(s) && !(owner && s === B.REQUESTED) && <button type="button" className={quiet} onClick={() => setModal('cancel')}>Cancel booking</button>}
        {s === B.READY_FOR_HANDOVER && today() >= b.startDate && <button type="button" className={quiet} onClick={() => setModal('noshow')}>{them} did not turn up</button>}
        {DISPUTABLE_STATUSES.includes(s) && !(renter && s === B.UNDER_INSPECTION) && <button type="button" className={quiet} onClick={() => setModal('dispute')}>Raise a dispute</button>}
      </div>}

      <ReasonModal open={modal === 'reject'} onClose={close} title="Decline this request" action="Decline" optional busy={busy === 'reject'} onSubmit={(reason) => act('reject', `${base}/decision`, { accept: false, ...(reason && { reason }) }, 'Request declined')} />
      <ReasonModal open={modal === 'cancel'} onClose={close} title="Cancel this booking?" text={policy} action="Cancel booking" busy={busy === 'cancel'} onSubmit={(reason) => act('cancel', `${base}/cancel`, { reason }, 'Booking cancelled')} />
      <Modal open={modal === 'noshow'} onClose={close} title={`${them} did not turn up?`}><p>This cancels the booking. {renter ? 'You get everything back.' : `${them} gets the deposit back${full ? '' : ' and half the rental'}.`}</p><Button className="btn-danger mt-5" busy={busy === 'noshow'} onClick={() => act('noshow', `${base}/no-show`, {}, 'No-show recorded')}>Report no-show</Button></Modal>
      <Modal open={modal === 'return'} onClose={close} title="Return the item"><p>Do this when you hand it back to {them}. Check that every accessory is included. They will inspect it next.</p><Button className="btn-primary mt-5" busy={busy === 'return'} onClick={() => act('return', `${base}/return`, {}, 'Return started')}>I am returning it</Button></Modal>
      <Modal open={modal === 'extend'} onClose={close} title="Extend your rental"><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void act('extend', `${base}/extension`, { newEndDate: until }, 'Extension requested'); }}><p>{them} needs to approve it, then you pay for the extra days.</p><Field label="New end date">{(p) => <input {...p} type="date" required className="field" min={[addDays(b.endDate, 1), today()].sort().at(-1)} max={addDays(b.startDate, (b.product.maxDays ?? 365) - 1)} value={until} onChange={(e) => setUntil(e.target.value)} />}</Field><Button type="submit" busy={busy === 'extend'}>Ask for extension</Button></form></Modal>
      <Modal open={modal === 'before'} onClose={close} title="Handover report" wide><ReportForm booking={b} phase={ReportPhase.BEFORE} done={() => { close(); reload(); }} /></Modal>
      <Modal open={modal === 'after'} onClose={close} title="Return report" wide><ReportForm booking={b} phase={ReportPhase.AFTER} done={() => { close(); reload(); }} /></Modal>
      <Modal open={modal === 'dispute'} onClose={close} title="Raise a dispute" wide><DisputeForm booking={b._id} done={() => { close(); reload(); }} /></Modal>
      <Modal open={modal === 'review'} onClose={close} title={`Review ${them}`}><ReviewForm b={b} renter={renter} done={() => { close(); reload(); }} /></Modal>
    </section>
  );
}

function ReviewForm({ b, renter, done }: { b: any; renter: boolean; done: () => void }) {
  const { run, busy, error } = useAction();
  const [r, setR] = useState({ productRating: 0, communicationRating: 0, timelinessRating: 0, comment: '' });
  const ready = r.communicationRating && r.timelinessRating && (!renter || r.productRating);
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const { productRating, ...rest } = r; void run('r', () => post('/reviews', { booking: b._id, ...rest, ...(renter && { productRating }) }), 'Review published').then((ok) => ok && done()); }}>
      {renter && <StarInput label="The product" value={r.productRating} onChange={(n) => setR({ ...r, productRating: n })} />}<StarInput label="Communication" value={r.communicationRating} onChange={(n) => setR({ ...r, communicationRating: n })} /><StarInput label="Timeliness" value={r.timelinessRating} onChange={(n) => setR({ ...r, timelinessRating: n })} />
      <Field label="Your review" hint="At least 10 characters. Everyone can read it.">{(p) => <textarea {...p} required minLength={10} maxLength={2000} rows={4} className="field" value={r.comment} onChange={(e) => setR({ ...r, comment: e.target.value })} />}</Field>
      {error && <Notice tone="bad">{error.message}</Notice>}<Button type="submit" busy={!!busy} disabled={!ready}>Publish review</Button>
    </form>
  );
}
