import { BookingStatus as B, Role } from '@rently/shared';
import { Harness, startApp } from './harness';

it('keeps messages and notifications of someone who both rents and lends on their own side', async () => {
  const h: Harness = await startApp();
  try {
    const [both, other] = [await h.user([Role.RENTER, Role.OWNER]), await h.user([Role.RENTER, Role.OWNER])];
    const lent = await h.bookingAt(both, other, B.REQUESTED);
    const rented = await h.bookingAt(other, both, B.ACCEPTED);
    await other.post(`/messages/${lent.id}`, { body: 'about your item' }).expect(201);
    await other.post(`/messages/${rented.id}`, { body: 'about my item' }).expect(201);
    const get = async (path: string) => (await both.get(path).expect(200)).body;

    for (const [side, mine, theirs, prefix] of [['owner', lent.id, rented.id, '/owner/bookings/'], ['renter', rented.id, lent.id, '/bookings/']]) {
      expect((await get(`/messages?as=${side}`)).map((c: any) => c.booking._id)).toEqual([mine]);
      const news = (await get(`/notifications?as=${side}`)).items.map((n: any) => n.link);
      expect(news.length).toBeGreaterThan(0);
      expect(news.every((l: string) => l.startsWith(prefix + mine))).toBe(true);
      expect(news.join()).not.toContain(theirs);
      expect(await get(`/notifications/unread?as=${side}`)).toEqual({ notifications: news.length, messages: 1 });
    }
    await both.post('/notifications/read-all?as=owner').expect(200);
    expect((await get('/notifications/unread?as=owner')).notifications).toBe(0);
    expect((await get('/notifications/unread?as=renter')).notifications).toBeGreaterThan(0);
  } finally { await h.stop(); }
});
