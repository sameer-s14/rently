import { Harness, startApp } from './harness';

describe('production safety', () => {
  let h: Harness;
  beforeAll(async () => { h = await startApp({ NODE_ENV: 'production', DEMO_MODE: 'true', JWT_ACCESS_SECRET: 'a'.repeat(40), JWT_REFRESH_SECRET: 'b'.repeat(40) }); });
  afterAll(() => h.stop());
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
