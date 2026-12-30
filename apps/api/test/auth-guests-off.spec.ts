import { hash } from 'bcryptjs';
import { Harness, startApp } from './harness';

it('DEMO_MODE=false removes guest sign-in and blocks those accounts, leaving a private admin alone', async () => {
  const h: Harness = await startApp({ NODE_ENV: 'production', DEMO_MODE: 'false', JWT_ACCESS_SECRET: 'a'.repeat(40), JWT_REFRESH_SECRET: 'b'.repeat(40) });
  try {
    for (const [role, password] of [['renter', 'Renter@123'], ['admin', 'Private-Check-42']]) await h.db.model('User').create({ name: role, email: `${role}.demo@rentmarket.test`, passwordHash: await hash(password, 4), roles: [role.toUpperCase()], emailVerified: true });
    expect((await h.http().get('/api/auth/config').expect(200)).body.demo).toEqual([]);
    await h.http().post('/api/auth/demo').send({ role: 'renter' }).expect(403);
    await h.http().post('/api/auth/login').send({ email: 'renter.demo@rentmarket.test', password: 'Renter@123' }).expect(403);
    await h.http().post('/api/auth/login').send({ email: 'admin.demo@rentmarket.test', password: 'Private-Check-42' }).expect(200);
  } finally { await h.stop(); }
});
