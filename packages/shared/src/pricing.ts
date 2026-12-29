import { rentalDays } from './dates';
import { Fulfilment, RentalUnit } from './enums';

export interface Rates { hourly?: number | null; daily: number; weekly?: number | null; monthly?: number | null }

export interface QuoteInput {
  rates: Rates; deposit: number; deliveryFee?: number;
  startDate: string; endDate: string; unit?: RentalUnit; hours?: number | null;
  fulfilment: Fulfilment; serviceFeePercent: number;
}
export interface Quote { days: number; rental: number; serviceFee: number; deliveryFee: number; deposit: number; total: number }

/** Cheapest combination of daily, weekly and monthly rates that covers `days`. */
export function rentalAmount(rates: Rates, days: number): number {
  const cost = [0];
  for (let i = 1; i <= days; i++) {
    let c = cost[i - 1] + rates.daily;
    if (rates.weekly) c = Math.min(c, cost[Math.max(0, i - 7)] + rates.weekly);
    if (rates.monthly) c = Math.min(c, cost[Math.max(0, i - 30)] + rates.monthly);
    cost.push(c);
  }
  return cost[Math.max(0, days)] ?? 0;
}

export const serviceFeeFor = (rental: number, percent: number): number => Math.round((rental * percent) / 100);

export function quote(i: QuoteInput): Quote {
  const days = rentalDays(i.startDate, i.endDate);
  const hourly = i.unit === RentalUnit.HOUR && i.rates.hourly && i.hours;
  const rental = hourly ? Math.min(i.rates.hourly! * i.hours!, i.rates.daily) : rentalAmount(i.rates, days);
  const serviceFee = serviceFeeFor(rental, i.serviceFeePercent);
  const deliveryFee = i.fulfilment === Fulfilment.DELIVERY ? i.deliveryFee ?? 0 : 0;
  return { days, rental, serviceFee, deliveryFee, deposit: i.deposit, total: rental + serviceFee + deliveryFee + i.deposit };
}
