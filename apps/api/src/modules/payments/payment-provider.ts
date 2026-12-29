/**
 * Seam for a real gateway. Today the caller picks the outcome. A live provider
 * would create an order here and confirm it from a signed webhook instead.
 */
export interface PaymentProvider {
  readonly name: string;
  charge(input: { reference: string; amount: number; outcome: 'success' | 'failure' }): Promise<{ ok: true } | { ok: false; reason: string }>;
}
export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

export class SimulatedPaymentProvider implements PaymentProvider {
  readonly name = 'SIMULATED';
  async charge({ outcome }: { outcome: 'success' | 'failure' }) {
    return outcome === 'success' ? ({ ok: true } as const) : ({ ok: false, reason: 'Declined by the simulated bank' } as const);
  }
}
