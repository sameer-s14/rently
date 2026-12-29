import { DATE_HOLDING_STATUSES, eachDay, quote } from '@rently/shared';
import { MODELS } from '../src/database/schemas';
import { seedDatabase } from '../src/seed/seed';
import { Harness, startApp } from './harness';

describe('seed data', () => {
  let h: Harness;
  beforeAll(async () => { h = await startApp(); await seedDatabase(h.db); });
  afterAll(() => h.stop());
  const all = (name: string) => h.db.model(name).find().lean<any[]>();

  it('adds nothing on a second run', async () => {
    const counts = () => Promise.all(MODELS.map(({ name }) => h.db.model(name).countDocuments()));
    const before = await counts();
    await seedDatabase(h.db);
    expect(await counts()).toEqual(before);
  });

  it('meets the promised minimums', async () => {
    const [users, products, bookings] = await Promise.all([all('User'), all('Product'), all('Booking')]);
    expect(users.filter((u) => u.roles.includes('OWNER')).length).toBeGreaterThanOrEqual(5);
    expect(users.filter((u) => !u.roles.includes('OWNER') && !u.roles.includes('ADMIN')).length).toBeGreaterThanOrEqual(10);
    expect(products.length).toBeGreaterThanOrEqual(25);
    const statuses = new Set(bookings.map((b) => b.status));
    for (const s of ['REQUESTED', 'ACCEPTED', 'PAYMENT_PENDING', 'PAYMENT_SUCCESS', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'OVERDUE', 'DISPUTED']) expect(statuses).toContain(s);
  });

  it('is consistent: charges add up, dates are held once, reviews belong to completed bookings', async () => {
    const [bookings, products, days, payments, deposits, reviews] = await Promise.all(['Booking', 'Product', 'ProductAvailability', 'Payment', 'SecurityDeposit', 'Review'].map(all));
    const byId = new Map(bookings.map((b) => [String(b._id), b]));
    for (const b of bookings) {
      const p = products.find((x) => String(x._id) === String(b.product));
      const q = quote({ rates: p.rates, deposit: p.deposit, deliveryFee: p.deliveryFee, startDate: b.startDate, endDate: b.endDate, fulfilment: b.fulfilment, serviceFeePercent: 5 });
      expect(b.charges.total).toBe(q.total);
      expect(String(b.owner)).toBe(String(p.owner));
      if (DATE_HOLDING_STATUSES.includes(b.status)) for (const d of eachDay(b.startDate, b.endDate)) expect(days.some((x) => x.date === d && String(x.booking) === String(b._id))).toBe(true);
    }
    for (const p of payments) expect(p.amount).toBe(byId.get(String(p.booking)).charges.total);
    for (const d of deposits) if (d.settledAt) expect(d.deducted + d.released).toBe(d.amount);
    for (const r of reviews) expect(byId.get(String(r.booking)).status).toBe('COMPLETED');
  });

  it('has working demo sign-ins with populated dashboards', async () => {
    for (const [role, path] of [['renter', '/dashboard/renter'], ['owner', '/dashboard/owner'], ['admin', '/admin/overview']]) {
      const password = `${role[0].toUpperCase()}${role.slice(1)}@123`;
      await h.http().post('/api/auth/login').send({ email: `${role}.demo@rentmarket.test`, password }).expect(200);
      const { body } = await h.http().post('/api/auth/demo').send({ role }).expect(200);
      const dash = await h.http().get(`/api${path}`).set('Authorization', `Bearer ${body.accessToken}`).expect(200);
      expect(Object.keys(dash.body.bookings).length).toBeGreaterThan(3);
    }
  });
});
