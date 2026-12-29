import { getConnectionToken } from '@nestjs/mongoose';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { addDays, BookingStatus, KycLevel, KycStatus, ProductStatus, Role, today } from '@rently/shared';
import { randomBytes } from 'crypto';
import { mkdtempSync, rmSync } from 'fs';
import type { Connection } from 'mongoose';
import { tmpdir } from 'os';
import { join } from 'path';
import request from 'supertest';

export { addDays, today };
export const day = (n: number) => addDays(today(), n);

/** A real app on its own throwaway database, driven over HTTP. */
export async function startApp(env: Record<string, string> = {}) {
  const name = `rently_test_${process.pid}_${randomBytes(4).toString('hex')}`;
  const storage = mkdtempSync(join(tmpdir(), 'rently-'));
  Object.assign(process.env, {
    NODE_ENV: 'test', DEMO_MODE: 'true', MONGODB_URI: `${process.env.TEST_MONGODB_SERVER ?? 'mongodb://127.0.0.1:27017'}/${name}`, LOCAL_STORAGE_DIR: storage,
    CLOUDINARY_CLOUD_NAME: '', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: '', GOOGLE_CLIENT_ID: '', ...env,
  });
  const { AppModule } = await import('../src/app.module');
  const { configureApp } = await import('../src/setup');
  const ref = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = configureApp(ref.createNestApplication<NestExpressApplication>({ logger: ['error'] }));
  await app.init();
  const db = app.get<Connection>(getConnectionToken());
  await Promise.all(Object.values(db.models).map((m) => m.createIndexes()));
  const http = () => request(app.getHttpServer());
  let n = 0;

  const user = async (roles: Role[] = [Role.RENTER], extra: object = {}) => {
    const email = `user${++n}@example.test`;
    const res = await http().post('/api/auth/register').send({ name: `Person ${n}`, email, password: 'Passw0rd1' }).expect(201);
    await db.model('User').updateOne({ email }, { roles, emailVerified: true, kycStatus: KycStatus.VERIFIED, kycLevel: KycLevel.STANDARD, kycExpiresAt: new Date(Date.now() + 1e9), ...extra });
    const auth = { Authorization: `Bearer ${res.body.accessToken}` };
    return {
      id: res.body.user._id as string, name: `Person ${n}`, email, auth,
      get: (path: string) => http().get(`/api${path}`).set(auth),
      post: (path: string, body: object = {}) => http().post(`/api${path}`).set(auth).send(body),
      patch: (path: string, body: object = {}) => http().patch(`/api${path}`).set(auth).send(body),
      del: (path: string) => http().delete(`/api${path}`).set(auth),
    };
  };
  type Actor = Awaited<ReturnType<typeof user>>;

  const upload = async (who: Actor, category: string) => {
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(64)]);
    const res = await http().post('/api/media').set(who.auth).field('category', category).attach('file', jpeg, { filename: 'photo.jpg', contentType: 'image/jpeg' }).expect(201);
    return res.body as { id: string; url: string };
  };
  const productBody = async (owner: Actor, extra: object = {}) => {
    const category = await db.model('Category').findOneAndUpdate({ slug: 'cameras' }, { $setOnInsert: { name: 'Cameras' } }, { upsert: true, new: true });
    return {
      name: 'Test camera kit', description: 'A dependable camera for testing rentals.', category: String(category._id), condition: 'GOOD', images: [(await upload(owner, 'PRODUCT_IMAGE')).id], serialNumber: 'SECRET-123',
      city: 'Pune', rates: { hourly: 100, daily: 1000, weekly: 6000 }, deposit: 5000, minDays: 1, maxDays: 30, pickup: true, delivery: false, ...extra,
    };
  };
  const product = async (owner: Actor, extra: object = {}) => {
    const res = await owner.post('/products', await productBody(owner, extra)).expect(201);
    await db.model('Product').updateOne({ _id: res.body._id }, { status: ProductStatus.APPROVED });
    return res.body._id as string;
  };

  const status = async (id: string) => (await db.model('Booking').findById(id).lean<any>()).status as BookingStatus;
  const request_ = (renter: Actor, productId: string, from: number, to: number, extra: object = {}) =>
    renter.post('/bookings', { product: productId, startDate: day(from), endDate: day(to), fulfilment: 'PICKUP', ...extra });
  const evidence = async (who: Actor, category = 'CONDITION_BEFORE', kind = 'PRODUCT_PHOTO') => [{ media: (await upload(who, category)).id, category: kind }];

  /** Drives a booking through the public API until it reaches `target`. */
  const bookingAt = async (owner: Actor, renter: Actor, target: BookingStatus, opts: { from?: number; to?: number; deduction?: number; product?: string } = {}) => {
    const productId = opts.product ?? (await product(owner));
    const id = (await request_(renter, productId, opts.from ?? 0, opts.to ?? 2).expect(201)).body._id as string;
    const steps: [BookingStatus, () => Promise<unknown>][] = [
      [BookingStatus.ACCEPTED, async () => owner.post(`/bookings/${id}/decision`, { accept: true }).expect(200)],
      [BookingStatus.AGREEMENT_PENDING, async () => pay(renter, id)],
      [BookingStatus.READY_FOR_HANDOVER, async () => {
        const a = await db.model('RentalAgreement').findOne({ booking: id });
        await owner.post(`/agreements/${a._id}/sign`, { name: owner.name, accept: true }).expect(200);
        await renter.post(`/agreements/${a._id}/sign`, { name: renter.name, accept: true }).expect(200);
      }],
      [BookingStatus.ACTIVE, async () => {
        await owner.post(`/condition-reports/${id}`, { phase: 'BEFORE', notes: 'All good', evidence: await evidence(owner) }).expect(201);
        await renter.post(`/condition-reports/${id}/before/acknowledge`).expect(200);
      }],
      [BookingStatus.RETURN_REQUESTED, async () => renter.post(`/bookings/${id}/return`).expect(200)],
      [BookingStatus.UNDER_INSPECTION, async () => owner.post(`/condition-reports/${id}`, {
        phase: 'AFTER', notes: 'Inspected', evidence: await evidence(owner, 'CONDITION_AFTER'), ...(opts.deduction && { proposedDeduction: opts.deduction, damageNotes: 'Cracked' }),
      }).expect(201)],
      [BookingStatus.COMPLETED, async () => renter.post(`/condition-reports/${id}/after/acknowledge`).expect(200)],
    ];
    if (target !== BookingStatus.REQUESTED) for (const [to, step] of steps) {
      await step();
      if (to === target) break;
    }
    expect(await status(id)).toBe(target);
    return { id, productId };
  };
  const pay = async (renter: Actor, booking: string, outcome = 'success', purpose = 'BOOKING') => {
    const p = await renter.post('/payments', { booking, purpose }).expect(201);
    const r = await renter.post(`/payments/${p.body._id}/simulate`, { outcome }).expect(200);
    return r.body;
  };
  const stop = async () => {
    await db.dropDatabase();
    await app.close();
    rmSync(storage, { recursive: true, force: true });
  };
  return { app, db, http, user, upload, product, productBody, bookingAt, request: request_, pay, status, evidence, stop };
}
export type Harness = Awaited<ReturnType<typeof startApp>>;
