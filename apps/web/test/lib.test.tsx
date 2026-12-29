import { BookingStatus, eachDay, isDay, quote, rentalAmount, today } from '@rently/shared';
import { mediaUrl } from '@/lib/api';
import { label, safeNext, toneOf } from '@/lib/format';

it('uses the cheapest mix of rates', () => {
  const r = { daily: 1000, weekly: 5000, monthly: 15000 };
  expect(rentalAmount(r, 3)).toBe(3000);
  expect(rentalAmount(r, 6)).toBe(5000); // a week is cheaper than six days
  expect(rentalAmount(r, 9)).toBe(7000);
  expect(rentalAmount(r, 28)).toBe(15000);
});
it('matches the worked example from the brief', () => {
  expect(quote({ rates: { daily: 1000 }, deposit: 5000, startDate: '2026-02-10', endDate: '2026-02-12', fulfilment: 'PICKUP' as any, serviceFeePercent: 5 })).toMatchObject({ rental: 3000, serviceFee: 150, total: 8150 });
});
it('handles calendar days without timezone drift', () => {
  expect(eachDay('2028-02-28', '2028-03-01')).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
  expect(today(new Date('2026-01-01T19:00:00Z'))).toBe('2026-01-02');
  expect([isDay('2026-02-30'), isDay('2026-2-3'), isDay('2026-02-28')]).toEqual([false, false, true]);
});
it('only returns to paths on this site after sign-in', () => {
  expect(safeNext('/book/1?start=2026-01-01')).toBe('/book/1?start=2026-01-01');
  for (const bad of ['https://evil.test', '//evil.test', '/\\evil.test', 'javascript:alert(1)', '', null]) expect(safeNext(bad)).toBeNull();
});
it('asks Cloudinary for resized images', () => {
  expect(mediaUrl('https://res.cloudinary.com/x/image/upload/v1/a.jpg', 400)).toContain('/upload/f_auto,q_auto,c_limit,w_400/v1/a.jpg');
  expect(mediaUrl('/api/media/file/1')).toMatch(/^http.*\/api\/media\/file\/1$/);
});
it('names every booking status', () => { for (const s of Object.values(BookingStatus)) { expect(label(s)).toMatch(/^[A-Z][a-z]/); expect(toneOf(s)).toBeTruthy(); } });
