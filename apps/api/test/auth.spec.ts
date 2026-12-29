import { Role } from '@rently/shared';
import { Harness, startApp } from './harness';

describe('authentication and access', () => {
  let h: Harness;
  beforeAll(async () => { h = await startApp(); });
  afterAll(() => h.stop());
  const cookieOf = (res: any) => res.headers['set-cookie'][0].split(';')[0];

  it('registers, signs in and never returns or stores the plain password', async () => {
    const reg = await h.http().post('/api/auth/register').send({ name: 'Asha', email: 'ASHA@example.test ', password: 'Passw0rd1' }).expect(201);
    expect(reg.body.user).toMatchObject({ email: 'asha@example.test', roles: ['RENTER'] });
    expect(JSON.stringify(reg.body)).not.toMatch(/password/i);
    const stored = await h.db.model('User').findOne({ email: 'asha@example.test' }).select('+passwordHash');
    expect(stored.passwordHash).toMatch(/^\$2/);
    const login = await h.http().post('/api/auth/login').send({ email: 'asha@example.test', password: 'Passw0rd1' }).expect(200);
    expect(login.headers['set-cookie'][0]).toMatch(/HttpOnly/);
    expect(login.body.refreshToken).toBeUndefined();
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const u = await h.user();
    const a = await h.http().post('/api/auth/login').send({ email: u.email, password: 'Wrong1234' }).expect(401);
    const b = await h.http().post('/api/auth/login').send({ email: 'nobody@example.test', password: 'Wrong1234' }).expect(401);
    expect(a.body.message).toBe(b.body.message);
  });

  it('rejects weak passwords, duplicate emails and self-assigned roles', async () => {
    await h.http().post('/api/auth/register').send({ name: 'Bo', email: 'bo@example.test', password: 'short' }).expect(400);
    const res = await h.http().post('/api/auth/register').send({ name: 'Bo', email: 'bo@example.test', password: 'Passw0rd1', roles: ['ADMIN'] }).expect(201);
    expect(res.body.user.roles).toEqual(['RENTER']);
    await h.http().post('/api/auth/register').send({ name: 'Bo', email: 'bo@example.test', password: 'Passw0rd1' }).expect(409);
  });

  it('rotates refresh tokens and ends the session when an old one is replayed', async () => {
    const reg = await h.http().post('/api/auth/register').send({ name: 'Cy', email: 'cy@example.test', password: 'Passw0rd1' });
    const first = cookieOf(reg);
    const second = cookieOf(await h.http().post('/api/auth/refresh').set('Cookie', first).expect(200));
    expect(second).not.toBe(first);
    await h.db.model('AuthToken').updateMany({ usedAt: { $ne: null } }, { usedAt: new Date(Date.now() - 120_000) });
    await h.http().post('/api/auth/refresh').set('Cookie', first).expect(401);
    await h.http().post('/api/auth/refresh').set('Cookie', second).expect(401);
  });

  it('resets a password once and signs out existing sessions', async () => {
    const reg = await h.http().post('/api/auth/register').send({ name: 'Di', email: 'di@example.test', password: 'Passw0rd1' });
    const { body } = await h.http().post('/api/auth/forgot-password').send({ email: 'di@example.test' }).expect(200);
    const token = body.demoLink.split('token=')[1];
    await h.http().post('/api/auth/reset-password').send({ token, password: 'NewPassw0rd' }).expect(200);
    await h.http().post('/api/auth/reset-password').send({ token, password: 'Another1234' }).expect(400);
    await h.http().post('/api/auth/refresh').set('Cookie', cookieOf(reg)).expect(401);
    await h.http().post('/api/auth/login').send({ email: 'di@example.test', password: 'NewPassw0rd' }).expect(200);
  });

  it('protects private routes and enforces roles', async () => {
    await h.http().get('/api/bookings/renting').expect(401);
    await h.http().get('/api/bookings/renting').set('Authorization', 'Bearer nonsense').expect(401);
    const renter = await h.user();
    await renter.get('/admin/overview').expect(403);
    await renter.get('/products/mine').expect(403);
    const admin = await h.user([Role.ADMIN]);
    await admin.get('/admin/overview').expect(200);
  });

  it('cuts off a suspended user straight away', async () => {
    const [admin, renter] = [await h.user([Role.ADMIN]), await h.user()];
    await renter.get('/auth/me').expect(200);
    await admin.post(`/admin/users/${renter.id}/suspend`, { suspended: true, reason: 'Testing' }).expect(200);
    await renter.get('/auth/me').expect(401);
    expect(await h.db.model('AuditLog').exists({ action: 'USER_SUSPENDED', entityId: renter.id })).toBeTruthy();
  });

  it('reports Google sign-in as off when it is not configured', async () => {
    expect((await h.http().get('/api/auth/config').expect(200)).body).toEqual({ demo: true, google: false });
    await h.http().post('/api/auth/google').send({ credential: 'x' }).expect(503);
  });

  it('reviews identity details, needs a reason to reject and lets the user try again', async () => {
    const [admin, renter] = [await h.user([Role.ADMIN]), await h.user([Role.RENTER], { kycStatus: 'NOT_STARTED' })];
    const form = async () => ({ fullName: 'Person X', dateOfBirth: '1995-01-01', address: '12 Sample Street, Pune', documentType: 'DEMO_ID', document: (await h.upload(renter, 'KYC')).id, selfie: (await h.upload(renter, 'KYC')).id });
    const first = await renter.post('/verification', await form()).expect(201);
    await renter.post('/verification', await form()).expect(409);
    await renter.get('/verification').expect(403);
    await admin.post(`/verification/${first.body.id}/review`, { approve: false }).expect(400);
    await admin.post(`/verification/${first.body.id}/review`, { approve: false, reason: 'Blurred' }).expect(200);
    const second = await renter.post('/verification', await form()).expect(201);
    await admin.post(`/verification/${second.body.id}/review`, { approve: true }).expect(200);
    expect((await renter.get('/verification/me')).body).toMatchObject({ status: 'VERIFIED' });
  });
});

describe('Google sign-in when configured', () => {
  let h: Harness;
  beforeAll(async () => { h = await startApp({ GOOGLE_CLIENT_ID: 'test-client' }); });
  afterAll(() => h.stop());
  it('is advertised and refuses a forged token', async () => {
    expect((await h.http().get('/api/auth/config')).body.google).toBe(true);
    await h.http().post('/api/auth/google').send({ credential: 'forged.token.value' }).expect(401);
  });
});

describe('production safety', () => {
  let h: Harness;
  beforeAll(async () => { h = await startApp({ NODE_ENV: 'production', DEMO_MODE: 'true', JWT_ACCESS_SECRET: 'a'.repeat(40), JWT_REFRESH_SECRET: 'b'.repeat(40) }); });
  afterAll(async () => { await h.stop(); process.env.NODE_ENV = 'test'; });
  it('turns demo sign-in off even if DEMO_MODE is left on, and never returns reset links', async () => {
    await h.http().post('/api/auth/demo').send({ role: 'admin' }).expect(403);
    await h.http().post('/api/auth/register').send({ name: 'Eve', email: 'eve@example.test', password: 'Passw0rd1' }).expect(201);
    expect((await h.http().post('/api/auth/forgot-password').send({ email: 'eve@example.test' }).expect(200)).body.demoLink).toBeUndefined();
  });
  it('throttles repeated sign-in attempts', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) codes.push((await h.http().post('/api/auth/login').send({ email: 'eve@example.test', password: 'Wrong1234' })).status);
    expect(codes).toContain(429);
  });
});
