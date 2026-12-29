import { BookingStatus as B, Role } from '@rently/shared';
import { Harness, startApp } from './harness';

describe('payments', () => {
  let h: Harness;
  let owner: Awaited<ReturnType<Harness['user']>>;
  let renter: typeof owner;
  let other: typeof owner;
  let admin: typeof owner;
  beforeAll(async () => {
    h = await startApp();
    [owner, renter, other, admin] = [await h.user([Role.RENTER, Role.OWNER]), await h.user(), await h.user(), await h.user([Role.ADMIN])];
  });
  afterAll(() => h.stop());

  it('holds the deposit and prepares the agreement after success', async () => {
    const { id } = await h.bookingAt(owner, renter, B.ACCEPTED);
    const p = await h.pay(renter, id);
    expect(p).toMatchObject({ status: 'SUCCESS', amount: 8150, simulated: true });
    expect(await h.status(id)).toBe(B.AGREEMENT_PENDING);
    expect((await h.db.model('SecurityDeposit').findOne({ booking: id })).status).toBe('HELD_SIMULATED');
  });

  it('can be retried after a failure', async () => {
    const { id } = await h.bookingAt(owner, renter, B.ACCEPTED);
    expect((await h.pay(renter, id, 'failure')).status).toBe('FAILED');
    expect(await h.status(id)).toBe(B.PAYMENT_FAILED);
    expect((await h.pay(renter, id)).status).toBe('SUCCESS');
    expect(await h.db.model('Payment').countDocuments({ booking: id })).toBe(2);
  });

  it('never charges twice, whether started or confirmed in parallel', async () => {
    const { id } = await h.bookingAt(owner, renter, B.ACCEPTED);
    const started = await Promise.all([1, 2, 3].map(() => renter.post('/payments', { booking: id })));
    const ids = new Set(started.filter((r) => r.status === 201).map((r) => r.body._id));
    expect(ids.size).toBe(1);
    const [pid] = [...ids];
    await Promise.all([1, 2, 3].map(() => renter.post(`/payments/${pid}/simulate`, { outcome: 'success' }).expect(200)));
    await renter.post('/payments', { booking: id }).expect(409);
    expect(await h.db.model('Payment').countDocuments({ booking: id, status: 'SUCCESS' })).toBe(1);
    expect(await h.db.model('RentalAgreement').countDocuments({ booking: id })).toBe(1);
  });

  it('belongs to the renter alone and needs an accepted booking', async () => {
    const requested = await h.bookingAt(owner, renter, B.REQUESTED);
    await renter.post('/payments', { booking: requested.id }).expect(409);
    const { id } = await h.bookingAt(owner, renter, B.ACCEPTED);
    await owner.post('/payments', { booking: id }).expect(403);
    const p = await renter.post('/payments', { booking: id }).expect(201);
    await other.post(`/payments/${p.body._id}/simulate`, { outcome: 'success' }).expect(403);
  });

  it('blocks handover until the booking is paid and signed', async () => {
    const { id } = await h.bookingAt(owner, renter, B.ACCEPTED);
    await owner.post(`/condition-reports/${id}`, { phase: 'BEFORE', notes: 'Ready', evidence: await h.evidence(owner) }).expect(409);
    await renter.post(`/condition-reports/${id}/before/acknowledge`).expect(404);
    await h.pay(renter, id);
    await owner.post(`/condition-reports/${id}`, { phase: 'BEFORE', notes: 'Ready', evidence: await h.evidence(owner) }).expect(409);
  });

  describe('disputes', () => {
    const description = 'The scratch was there before I collected it.';
    const raise = async (booking: string, who = renter, extra: object = {}) => who.post('/disputes', { booking, type: 'DEPOSIT_DISAGREEMENT', description, ...extra });

    it('freezes the booking, allows one at a time, and hears the other side', async () => {
      const { id } = await h.bookingAt(owner, renter, B.UNDER_INSPECTION, { deduction: 3000 });
      const d = (await raise(id, renter, { evidence: await h.evidence(renter, 'CONDITION_AFTER', 'DISPUTE') })).body;
      expect(await h.status(id)).toBe(B.DISPUTED);
      expect((await h.db.model('SecurityDeposit').findOne({ booking: id })).status).toBe('DISPUTED');
      expect((await raise(id, owner)).status).toBe(409);
      await renter.post(`/condition-reports/${id}/after/acknowledge`).expect(409);
      await renter.post(`/disputes/${d._id}/respond`, { response: 'Replying to myself' }).expect(403);
      expect((await owner.post(`/disputes/${d._id}/respond`, { response: 'It was not in the photos.' }).expect(200)).body.status).toBe('UNDER_REVIEW');
      expect(await h.db.model('Notification').exists({ user: owner.id, type: 'DISPUTE_OPENED' })).toBeTruthy();
    });

    it('accepts evidence from the two parties only, and never lets it change', async () => {
      const { id } = await h.bookingAt(owner, renter, B.UNDER_INSPECTION);
      const d = (await raise(id)).body;
      await other.post(`/disputes/${d._id}/evidence`, { evidence: await h.evidence(other, 'CONDITION_AFTER', 'DISPUTE') }).expect(403);
      await other.get(`/disputes/${d._id}`).expect(403);
      const [item] = await h.evidence(renter, 'CONDITION_AFTER', 'DISPUTE');
      await owner.post(`/disputes/${d._id}/evidence`, { evidence: [item] }).expect(400); // uploaded by the renter
      await renter.post(`/disputes/${d._id}/evidence`, { evidence: [item] }).expect(201);
      await renter.del(`/media/${item.media}`).expect(409);
      await expect(h.db.model('Evidence').updateOne({ media: item.media }, { description: 'edited' })).rejects.toThrow(/cannot be changed/);
      await expect(h.db.model('Evidence').deleteOne({ media: item.media })).rejects.toThrow(/cannot be changed/);
    });

    it('settles the deposit by the decision, once', async () => {
      const { id } = await h.bookingAt(owner, renter, B.UNDER_INSPECTION, { deduction: 3000 });
      const d = (await raise(id)).body;
      const decide = (deduction: number, who = admin) => who.post(`/disputes/${d._id}/resolve`, { outcome: 'resolve', decision: 'Shared responsibility for the mark.', deduction });
      await decide(100, renter).expect(403);
      await decide(99999).expect(400);
      const codes = (await Promise.all([decide(1000), decide(2000)])).map((r) => r.status).sort();
      expect(codes).toEqual([200, 409]);
      const deposit = await h.db.model('SecurityDeposit').findOne({ booking: id });
      expect(deposit.deducted + deposit.released).toBe(5000);
      expect(deposit.status).toBe('PARTIALLY_DEDUCTED');
      expect(await h.status(id)).toBe(B.COMPLETED);
      expect(await h.db.model('AuditLog').countDocuments({ action: 'DISPUTE_RESOLVED', entityId: d._id })).toBe(1);
    });

    it('puts the booking back when a dispute is rejected or withdrawn', async () => {
      const a = await h.bookingAt(owner, renter, B.ACTIVE);
      const d1 = (await raise(a.id)).body;
      await admin.post(`/disputes/${d1._id}/resolve`, { outcome: 'reject', decision: 'No evidence was provided.' }).expect(200);
      expect(await h.status(a.id)).toBe(B.ACTIVE);
      const d2 = (await raise(a.id)).body;
      await renter.post(`/disputes/${d2._id}/close`).expect(200);
      expect(await h.status(a.id)).toBe(B.ACTIVE);
      expect((await h.db.model('SecurityDeposit').findOne({ booking: a.id })).status).toBe('HELD_SIMULATED');
    });

    it('cannot be raised before handover is due or by outsiders', async () => {
      const { id } = await h.bookingAt(owner, renter, B.ACCEPTED);
      expect((await raise(id)).status).toBe(409);
      expect((await raise(id, other)).status).toBe(403);
    });
  });
});
