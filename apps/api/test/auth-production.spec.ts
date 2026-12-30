import { hash } from 'bcryptjs';
import { Harness, startApp } from './harness';

describe('production safety', () => {
  let h: Harness;
  const secrets = { NODE_ENV: 'production', JWT_ACCESS_SECRET: 'a'.repeat(40), JWT_REFRESH_SECRET: 'b'.repeat(40) };
  const login = (email: string, password: string) => h.http().post('/api/auth/login').send({ email, password });
  beforeAll(async () => {
    h = await startApp({ ...secrets, DEMO_MODE: '' });
    for (const [role, password] of [['renter', 'Renter@123'], ['owner', 'Owner@123'], ['admin', 'Admin@123']]) await h.db.model('User').create({ name: role, email: `${role}.demo@rentmarket.test`, passwordHash: await hash(password, 4), roles: [role.toUpperCase()], emailVerified: true });
  });
  afterAll(() => h.stop());

  it('offers the renter and owner to guests by default, but never the admin', async () => {
    expect((await h.http().get('/api/auth/config').expect(200)).body.demo).toEqual(['renter', 'owner']);
    const { body } = await h.http().post('/api/auth/demo').send({ role: 'renter' }).expect(200);
    await h.http().post('/api/auth/demo').send({ role: 'admin' }).expect(403);
    await login('admin.demo@rentmarket.test', 'Admin@123').expect(401);
    await h.http().post('/api/users/me/password').set({ Authorization: `Bearer ${body.accessToken}` }).send({ currentPassword: 'Renter@123', newPassword: 'Hijack123' }).expect(403);
  });
  it('never returns reset links', async () => {
    await h.http().post('/api/auth/register').send({ name: 'Eve', email: 'eve@example.test', password: 'Passw0rd1' }).expect(201);
    expect((await h.http().post('/api/auth/forgot-password').send({ email: 'eve@example.test' }).expect(200)).body.demoLink).toBeUndefined();
  });
  it('throttles repeated sign-in attempts', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) codes.push((await login('eve@example.test', 'Wrong1234')).status);
    expect(codes).toContain(429);
  });
});
