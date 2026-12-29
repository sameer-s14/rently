import { Harness, startApp } from './harness';

describe('Google sign-in when configured', () => {
  let h: Harness;
  beforeAll(async () => { h = await startApp({ GOOGLE_CLIENT_ID: 'test-client' }); });
  afterAll(() => h.stop());
  it('is advertised and refuses a forged token', async () => {
    expect((await h.http().get('/api/auth/config')).body.google).toBe(true);
    await h.http().post('/api/auth/google').send({ credential: 'forged.token.value' }).expect(401);
  });
});
