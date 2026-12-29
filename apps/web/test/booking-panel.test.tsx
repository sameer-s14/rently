import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { addDays, today } from '@rently/shared';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BookingPanel } from '@/components/booking-panel';
import { fmtDay } from '@/lib/format';

const push = jest.fn();
const login = jest.fn();
let user: any = null;
jest.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
jest.mock('@/lib/auth', () => ({ useAuth: () => ({ user }), useLoginRedirect: () => login }));
jest.mock('@/lib/api', () => ({ ...jest.requireActual('@/lib/api'), api: jest.fn(async () => ({ days: 3, rental: 3000, serviceFee: 150, deliveryFee: 0, deposit: 5000, total: 8150 })) }));

const start = addDays(today(), 1), end = addDays(today(), 3);
const product = { _id: 'p1', owner: { _id: 'o1' }, rates: { daily: 1000 }, deposit: 5000, minDays: 1, maxDays: 30, pickup: true, delivery: false, unavailableDates: [addDays(today(), 2)] };
const show = (p = {}, initial = {}) => render(<QueryClientProvider client={new QueryClient()}><BookingPanel product={{ ...product, ...p }} initial={initial} /></QueryClientProvider>);

beforeEach(() => { push.mockClear(); login.mockClear(); user = null; });

it('asks for dates before anything else', () => {
  Element.prototype.scrollIntoView = jest.fn();
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Rent now' }));
  expect(screen.getByText('Choose your dates first.')).toBeInTheDocument();
  expect(login).not.toHaveBeenCalled();
});
it('sends a guest to sign in and keeps the product and dates', async () => {
  show({ unavailableDates: [] }, { start, end });
  expect(await screen.findByText('₹8,150')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Rent now' }));
  expect(login).toHaveBeenCalledWith(expect.stringContaining(`/book/p1?start=${start}&end=${end}`));
});
it('takes a signed-in renter straight to checkout', async () => {
  user = { _id: 'r1' };
  show({ unavailableDates: [] }, { start, end });
  await screen.findByText('₹8,150');
  fireEvent.click(screen.getByRole('button', { name: 'Rent now' }));
  expect(push).toHaveBeenCalledWith(expect.stringContaining('/book/p1'));
});
it('ignores booked days carried in from a link', async () => {
  show({}, { start: addDays(today(), 2), end });
  await waitFor(() => expect(screen.queryByText('₹8,150')).not.toBeInTheDocument());
});
it('disables booked days in the calendar', () => {
  const busy = addDays(today(), 2);
  show();
  const day = screen.queryByRole('button', { name: new RegExp(`^${fmtDay(busy, true)}, not available`) });
  if (busy.slice(0, 7) === today().slice(0, 7)) expect(day).toBeDisabled();
});
