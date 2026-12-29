import { BookingStatus as B, Role } from '@rently/shared';
import { BookingsService } from '../src/modules/bookings/bookings.service';
import { day, Harness, startApp } from './harness';

describe('bookings', () => {
  let h: Harness;
  let owner: Awaited<ReturnType<Harness['user']>>;
  let renter: typeof owner;
  let other: typeof owner;
  beforeAll(async () => {
    h = await startApp();
    [owner, renter, other] = [await h.user([Role.RENTER, Role.OWNER]), await h.user(), await h.user()];
  });
  afterAll(() => h.stop());
  const lockedDays = (booking: string) => h.db.model('ProductAvailability').countDocuments({ booking });

  it('prices on the server and ignores amounts sent by the client', async () => {
    const product = await h.product(owner);
    const res = await h.request(renter, product, 1, 3, { charges: { total: 1 }, total: 1 }).expect(201);
    expect(res.body.charges).toMatchObject({ rental: 3000, serviceFee: 150, deposit: 5000, total: 8150 });
  });

  it('refuses invalid requests', async () => {
    const product = await h.product(owner, { minDays: 2, maxDays: 5 });
    await h.request(renter, product, 1, 1).expect(400);
    await h.request(renter, product, 1, 9).expect(400);
    await h.request(renter, product, -2, 1).expect(400);
    await h.request(renter, product, 4, 2).expect(400);
    await h.request(renter, product, 1, 2, { fulfilment: 'DELIVERY', deliveryAddress: 'Somewhere' }).expect(400);
    await h.request(owner, product, 1, 2).expect(403);
    expect((await h.request(await h.user([Role.RENTER], { kycStatus: 'REJECTED' }), product, 1, 2).expect(403)).body.code).toBe('KYC_REQUIRED');
    expect((await h.request(await h.user([Role.RENTER], { kycExpiresAt: new Date(0) }), product, 1, 2).expect(403)).body.code).toBe('KYC_REQUIRED');
  });

  it('asks for enhanced verification on high-value items', async () => {
    const product = await h.product(owner, { requiresEnhancedKyc: true });
    expect((await h.request(renter, product, 1, 2).expect(403)).body.code).toBe('KYC_ENHANCED_REQUIRED');
    await h.request(await h.user([Role.RENTER], { kycLevel: 'ENHANCED' }), product, 1, 2).expect(201);
  });

  it('returns the same booking when a form is submitted twice', async () => {
    const product = await h.product(owner);
    const send = () => h.request(renter, product, 1, 2, { requestKey: 'same-form' });
    const [a, b] = await Promise.all([send(), send()]);
    expect(a.body._id).toBe(b.body._id);
  });

  it('lets only one of two overlapping requests through, even when accepted together', async () => {
    const product = await h.product(owner);
    const a = (await h.request(renter, product, 1, 5).expect(201)).body._id;
    const b = (await h.request(other, product, 4, 8).expect(201)).body._id;
    const codes = (await Promise.all([a, b].map((id) => owner.post(`/bookings/${id}/decision`, { accept: true })))).map((r) => r.status).sort();
    expect(codes).toEqual([200, 409]);
    const [won, lost] = (await h.status(a)) === B.ACCEPTED ? [a, b] : [b, a];
    expect(await h.status(lost)).toBe(B.REQUESTED);
    expect(await lockedDays(won)).toBe(5);
    expect(await lockedDays(lost)).toBe(0);
    expect((await h.request(other, product, 4, 5).expect(409)).body.code).toBe('DATES_TAKEN');
  });

  it('keeps the dates when the same booking is accepted twice at once', async () => {
    const { id } = await h.bookingAt(owner, renter, B.REQUESTED, { from: 1, to: 3 });
    await Promise.all([1, 2, 3].map(() => owner.post(`/bookings/${id}/decision`, { accept: true })));
    expect(await h.status(id)).toBe(B.ACCEPTED);
    expect(await lockedDays(id)).toBe(3);
  });

  it('only lets the owner decide and only the two parties look', async () => {
    const { id } = await h.bookingAt(owner, renter, B.REQUESTED);
    await renter.post(`/bookings/${id}/decision`, { accept: true }).expect(403);
    await other.get(`/bookings/${id}`).expect(403);
    await other.get(`/messages/${id}`).expect(403);
  });

  it('shares contact details only after payment', async () => {
    const { id } = await h.bookingAt(owner, renter, B.ACCEPTED);
    expect((await renter.get(`/bookings/${id}`)).body.owner.email).toBeUndefined();
    await h.pay(renter, id);
    expect((await renter.get(`/bookings/${id}`)).body.owner.email).toBe(owner.email);
  });

  it('frees the dates on cancellation and refunds by the policy', async () => {
    const early = await h.bookingAt(owner, renter, B.AGREEMENT_PENDING, { from: 10, to: 12 });
    await renter.post(`/bookings/${early.id}/cancel`, { reason: 'Plans changed' }).expect(200);
    expect(await lockedDays(early.id)).toBe(0);
    expect(await h.db.model('Payment').findOne({ booking: early.id })).toMatchObject({ status: 'PARTIALLY_REFUNDED', refundedAmount: 8000 });
    expect(await h.db.model('SecurityDeposit').findOne({ booking: early.id })).toMatchObject({ status: 'REFUNDED', released: 5000 });

    const late = await h.bookingAt(owner, renter, B.AGREEMENT_PENDING, { from: 1, to: 3 });
    await renter.post(`/bookings/${late.id}/cancel`, { reason: 'Plans changed' }).expect(200);
    expect((await h.db.model('Payment').findOne({ booking: late.id })).refundedAmount).toBe(6500);

    const byOwner = await h.bookingAt(owner, renter, B.AGREEMENT_PENDING, { from: 1, to: 3 });
    await owner.post(`/bookings/${byOwner.id}/cancel`, { reason: 'It broke' }).expect(200);
    expect(await h.db.model('Payment').findOne({ booking: byOwner.id })).toMatchObject({ status: 'REFUNDED', refundedAmount: 8150 });
  });

  it('cannot be cancelled once the rental is active', async () => {
    const { id } = await h.bookingAt(owner, renter, B.ACTIVE);
    await renter.post(`/bookings/${id}/cancel`, { reason: 'Too late' }).expect(409);
  });

  it('runs the whole journey and settles the deposit once', async () => {
    const { id } = await h.bookingAt(owner, renter, B.COMPLETED, { deduction: 1200 });
    expect(await h.db.model('SecurityDeposit').findOne({ booking: id })).toMatchObject({ status: 'PARTIALLY_DEDUCTED', deducted: 1200, released: 3800 });
    await renter.post(`/condition-reports/${id}/after/acknowledge`).expect(409);
    const a = await h.db.model('RentalAgreement').findOne({ booking: id });
    expect(a.status).toBe('SIGNED');
    const pdf = await renter.get(`/agreements/${a._id}/pdf`).buffer(true).parse((res, done) => { const c: Buffer[] = []; res.on('data', (d) => c.push(d)); res.on('end', () => done(null, Buffer.concat(c))); }).expect(200);
    expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');
    await other.get(`/agreements/${a._id}/pdf`).expect(403);
  });

  it('allows one review per person, and only after completion', async () => {
    const review = { communicationRating: 5, timelinessRating: 4, productRating: 3, comment: 'Worked well for our shoot.' };
    const active = await h.bookingAt(owner, renter, B.ACTIVE);
    await renter.post('/reviews', { booking: active.id, ...review }).expect(409);
    const { id, productId } = await h.bookingAt(owner, renter, B.COMPLETED);
    await renter.post('/reviews', { booking: id, ...review }).expect(201);
    await renter.post('/reviews', { booking: id, ...review }).expect(409);
    await owner.post('/reviews', { booking: id, ...review }).expect(201);
    expect((await h.http().get(`/api/products/${productId}`)).body).toMatchObject({ ratingAvg: 3, ratingCount: 1 });
  });

  it('extends a rental after approval and payment, and not over another booking', async () => {
    const { id, productId } = await h.bookingAt(owner, renter, B.ACTIVE, { from: 0, to: 2 });
    await h.bookingAt(owner, other, B.ACCEPTED, { from: 6, to: 7, product: productId });
    await renter.post(`/bookings/${id}/extension`, { newEndDate: day(6) }).expect(409);
    await renter.post(`/bookings/${id}/extension`, { newEndDate: day(4) }).expect(200);
    await renter.post('/payments', { booking: id, purpose: 'EXTENSION' }).expect(409);
    await owner.post(`/bookings/${id}/extension/decision`, { accept: true }).expect(200);
    await h.pay(renter, id, 'failure', 'EXTENSION');
    await h.pay(renter, id, 'success', 'EXTENSION');
    const b = (await renter.get(`/bookings/${id}`)).body;
    expect(b).toMatchObject({ status: B.ACTIVE, endDate: day(4), extension: { status: 'PAID', total: 2100 }, charges: { rental: 5000, total: 10250 } });
    expect(await lockedDays(id)).toBe(5);
  });

  it('marks late rentals overdue and charges the late fee from the deposit', async () => {
    const { id } = await h.bookingAt(owner, renter, B.ACTIVE);
    await h.db.model('Booking').updateOne({ _id: id }, { startDate: day(-5), endDate: day(-2) });
    const sweep = h.app.get(BookingsService);
    await Promise.all([sweep.sweep(), sweep.sweep()]);
    expect(await h.status(id)).toBe(B.OVERDUE);
    expect(await h.db.model('Notification').countDocuments({ user: renter.id, type: 'OVERDUE', link: `/bookings/${id}` })).toBe(1);
    await renter.post(`/bookings/${id}/return`).expect(200);
    await owner.post(`/condition-reports/${id}`, { phase: 'AFTER', notes: 'Fine but late', evidence: await h.evidence(owner, 'CONDITION_AFTER') }).expect(201);
    await renter.post(`/condition-reports/${id}/after/acknowledge`).expect(200);
    expect(await h.db.model('SecurityDeposit').findOne({ booking: id })).toMatchObject({ deducted: 3000, released: 2000 });
  });

  it('expires unpaid bookings and frees their dates', async () => {
    const { id } = await h.bookingAt(owner, renter, B.ACCEPTED, { from: 3, to: 4 });
    await renter.post('/payments', { booking: id }).expect(201);
    await h.db.model('Booking').updateOne({ _id: id }, { paymentDueAt: new Date(0) });
    await h.app.get(BookingsService).sweep();
    expect(await h.status(id)).toBe(B.CANCELLED);
    expect(await lockedDays(id)).toBe(0);
    expect((await h.db.model('Payment').findOne({ booking: id })).status).toBe('CANCELLED');
  });

  it('refunds the renter in full when the owner does not show up', async () => {
    const { id } = await h.bookingAt(owner, renter, B.READY_FOR_HANDOVER);
    await renter.post(`/bookings/${id}/no-show`).expect(200);
    expect((await h.db.model('Payment').findOne({ booking: id })).status).toBe('REFUNDED');
  });
});
