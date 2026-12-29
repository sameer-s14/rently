import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { addDays, AWAITING_PAYMENT_STATUSES, BookingStatus, ExtensionStatus, PaymentPurpose, PaymentStatus } from '@rently/shared';
import { Model } from 'mongoose';
import { sameId } from '../../common/auth';
import { makeReference } from '../../common/http';
import { Booking, BookingDocument, Payment, PaymentDocument, UserDocument } from '../../database/schemas';
import { AgreementsService } from '../agreements/agreements.service';
import { BookingFlow, bookingLink } from '../bookings/booking-flow.service';
import { NotifyService } from '../core/notify.service';
import { TxService } from '../core/tx.service';
import { DepositsService } from './deposits.service';
import { PAYMENT_PROVIDER, type PaymentProvider } from './payment-provider';

@Injectable()
export class PaymentsService {
  private log = new Logger('Payments');
  constructor(
    @InjectModel(Payment.name) private payments: Model<Payment>, @InjectModel(Booking.name) private bookings: Model<Booking>,
    @Inject(PAYMENT_PROVIDER) private provider: PaymentProvider, private flow: BookingFlow, private deposits: DepositsService,
    private agreements: AgreementsService, private notify: NotifyService, private tx: TxService,
  ) {}

  /** Opens a payment, or returns the one already open. Amounts always come from the booking. */
  async initiate(user: UserDocument, bookingId: string, purpose = PaymentPurpose.BOOKING) {
    const { booking: b } = await this.flow.forParty(bookingId, user, 'renter');
    let activeKey: string;
    let breakdown: any;
    if (purpose === PaymentPurpose.EXTENSION) {
      const x = b.extension;
      if (x?.status !== ExtensionStatus.APPROVED) throw new ConflictException('There is no approved extension to pay for');
      activeKey = `${b._id}:EXTENSION:${x.seq}`;
      breakdown = { rental: x.rental, serviceFee: x.serviceFee, deliveryFee: 0, deposit: 0, total: x.total };
    } else {
      activeKey = `${b._id}:BOOKING`;
      breakdown = { ...JSON.parse(JSON.stringify(b.charges)) };
      const existing = await this.payments.findOne({ activeKey });
      if (existing) {
        if (existing.status === PaymentStatus.PENDING) return existing;
        throw new ConflictException({ message: 'This booking is already paid', code: 'ALREADY_PAID' });
      }
      if (!AWAITING_PAYMENT_STATUSES.includes(b.status)) throw new ConflictException('This booking is not ready for payment');
      if (b.paymentDueAt && b.paymentDueAt < new Date()) throw new ConflictException('The time to pay for this booking has passed');
      if (b.status !== BookingStatus.PAYMENT_PENDING) await this.flow.move(b._id, AWAITING_PAYMENT_STATUSES, BookingStatus.PAYMENT_PENDING, user, 'Payment started');
    }
    try {
      return await this.payments.create({
        reference: makeReference('SIM'), booking: b._id, payer: b.renter, payee: b.owner, purpose, amount: breakdown.total, breakdown, provider: this.provider.name, activeKey,
      });
    } catch (e: any) {
      if (e?.code !== 11000) throw e;
      const existing = await this.payments.findOne({ activeKey });
      if (existing?.status === PaymentStatus.PENDING) return existing;
      throw new ConflictException({ message: 'This booking is already paid', code: 'ALREADY_PAID' });
    }
  }

  /** Repeating a successful confirmation returns the same payment and charges nothing more. */
  async confirm(user: UserDocument, id: string, outcome: 'success' | 'failure') {
    const p = await this.payments.findById(id);
    if (!p) throw new NotFoundException('Payment not found');
    if (!sameId(p.payer, user)) throw new ForbiddenException('This is not your payment');
    if (p.status === PaymentStatus.SUCCESS && outcome === 'success') return p;
    if (p.status !== PaymentStatus.PENDING) throw new ConflictException('This payment is already finished');

    const result = await this.provider.charge({ reference: p.reference, amount: p.amount, outcome });
    if (!result.ok) return this.fail(p, result.reason);

    const paid = await this.tx.run(async () => {
      const done = await this.payments.findOneAndUpdate({ _id: id, status: PaymentStatus.PENDING }, { status: PaymentStatus.SUCCESS, paidAt: new Date() }, { new: true });
      if (!done) {
        const now = await this.payments.findById(id);
        if (now?.status === PaymentStatus.SUCCESS) return null;
        throw new ConflictException('This payment is already finished');
      }
      try {
        if (p.purpose === PaymentPurpose.EXTENSION) await this.applyExtension(p);
        else {
          await this.flow.move(p.booking, [BookingStatus.PAYMENT_PENDING], BookingStatus.PAYMENT_SUCCESS, user, `Simulated payment ${p.reference}`, { unset: { paymentDueAt: 1 } });
          await this.deposits.hold(p.booking);
        }
      } catch (e) {
        // The booking lapsed while paying. Undo the charge rather than keep money for nothing.
        await this.payments.updateOne({ _id: id }, { $set: { status: PaymentStatus.CANCELLED, failureReason: 'The booking was no longer payable' }, $unset: { activeKey: 1, paidAt: 1 } }).catch(() => undefined);
        throw e;
      }
      return done;
    });
    if (!paid) return this.payments.findById(id);

    const link = bookingLink(p.booking);
    await this.notify.send(p.payer, 'PAYMENT_SUCCESS', 'Payment successful (simulated)', `Reference ${p.reference}`, link);
    await this.notify.send(p.payee, 'PAYMENT_SUCCESS', 'Renter has paid (simulated)', `Reference ${p.reference}`, link);
    if (p.purpose === PaymentPurpose.BOOKING) {
      // Payment stands even if this fails. The booking page offers to create the agreement again.
      await this.agreements.generate(p.booking, user).catch((e) => this.log.error(`Agreement for ${p.booking} failed`, e?.stack));
    }
    return paid;
  }

  private async fail(p: PaymentDocument, reason: string) {
    const failed = await this.payments.findOneAndUpdate({ _id: p._id, status: PaymentStatus.PENDING }, { $set: { status: PaymentStatus.FAILED, failureReason: reason }, $unset: { activeKey: 1 } }, { new: true });
    if (!failed) throw new ConflictException('This payment is already finished');
    if (p.purpose === PaymentPurpose.BOOKING) await this.flow.move(p.booking, [BookingStatus.PAYMENT_PENDING], BookingStatus.PAYMENT_FAILED, p.payer, reason);
    await this.notify.send(p.payer, 'PAYMENT_FAILED', 'Payment failed (simulated)', `${reason}. You can try again.`, bookingLink(p.booking));
    return failed;
  }

  private async applyExtension(p: PaymentDocument) {
    const b = await this.bookings.findById(p.booking);
    const x = b?.extension;
    if (!b || x?.status !== ExtensionStatus.APPROVED || p.activeKey !== `${b._id}:EXTENSION:${x.seq}`) throw new ConflictException('This extension is no longer available');
    await this.flow.move(b._id, [BookingStatus.ACTIVE, BookingStatus.OVERDUE], BookingStatus.ACTIVE, p.payer, `Extended to ${x.newEndDate}`, {
      where: { 'extension.status': ExtensionStatus.APPROVED, 'extension.seq': x.seq },
      set: { endDate: x.newEndDate, 'extension.status': ExtensionStatus.PAID },
      unset: { reminderSentFor: 1 },
      inc: { 'charges.rental': x.rental, 'charges.serviceFee': x.serviceFee, 'charges.total': x.total },
    });
  }

  /** Refunds part or all of the booking payment. Never more than was paid. */
  async refund(booking: any, amount: number, reason: string) {
    const p = await this.payments.findOne({ booking, purpose: PaymentPurpose.BOOKING, status: { $in: [PaymentStatus.SUCCESS, PaymentStatus.PARTIALLY_REFUNDED] } });
    if (!p || amount <= 0) return null;
    if (amount > p.amount - p.refundedAmount) throw new BadRequestException('The refund is larger than the amount left on this payment');
    const total = p.refundedAmount + amount;
    const updated = await this.payments.findOneAndUpdate(
      { _id: p._id, refundedAmount: p.refundedAmount },
      { $set: { refundedAmount: total, status: total >= p.amount ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED }, $push: { refunds: { reference: makeReference('REF'), amount, reason, at: new Date() } } },
      { new: true },
    );
    if (!updated) throw new ConflictException('This payment just changed. Try again.');
    return updated;
  }

  async cancelPending(booking: any) {
    await this.payments.updateMany({ booking, status: PaymentStatus.PENDING }, { $set: { status: PaymentStatus.CANCELLED }, $unset: { activeKey: 1 } });
  }

  /** Renter-side cancellation: full rental back 48 hours or more ahead, half after that. */
  static renterRefund(b: BookingDocument, now = new Date()): number {
    const full = now.getTime() < Date.parse(`${addDays(b.startDate, -2)}T00:00:00+05:30`);
    return b.charges.deposit + b.charges.deliveryFee + (full ? b.charges.rental : Math.round(b.charges.rental / 2));
  }
}
