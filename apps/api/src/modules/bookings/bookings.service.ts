import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  addDays, AWAITING_PAYMENT_STATUSES, BookingStatus, CANCELLABLE_STATUSES, daysBetween, eachDay, ExtensionStatus, Fulfilment, KycLevel, KycStatus,
  ProductStatus, quote, RentalUnit, rentalAmount, rentalDays, serviceFeeFor, today, sayDay } from '@rently/shared';
import { Model } from 'mongoose';
import { sameId } from '../../common/auth';
import { makeReference } from '../../common/http';
import { Booking, ConditionReport, Dispute, Evidence, Payment, Product, RentalAgreement, Review, SecurityDeposit, UserDocument } from '../../database/schemas';
import { AvailabilityService } from '../catalog/availability.service';
import { NotifyService } from '../core/notify.service';
import { SettingsService } from '../core/settings.service';
import { TxService } from '../core/tx.service';
import { MediaService } from '../media/media.service';
import { DepositsService } from '../payments/deposits.service';
import { PaymentsService } from '../payments/payments.service';
import { effectiveKyc, PUBLIC_USER } from '../users/user.view';
import { BookingFlow, bookingLink } from './booking-flow.service';
import type { CreateBookingDto, QuoteDto } from './bookings.dto';

const S = BookingStatus;
const HOUR = 3_600_000;

@Injectable()
export class BookingsService {
  constructor(
    @InjectModel(Booking.name) private bookings: Model<Booking>, @InjectModel(Product.name) private products: Model<Product>,
    @InjectModel(Payment.name) private paymentModel: Model<Payment>, @InjectModel(SecurityDeposit.name) private depositModel: Model<SecurityDeposit>,
    @InjectModel(RentalAgreement.name) private agreements: Model<RentalAgreement>, @InjectModel(ConditionReport.name) private reports: Model<ConditionReport>,
    @InjectModel(Evidence.name) private evidence: Model<Evidence>, @InjectModel(Dispute.name) private disputes: Model<Dispute>, @InjectModel(Review.name) private reviews: Model<Review>,
    private flow: BookingFlow, private availability: AvailabilityService, private payments: PaymentsService, private deposits: DepositsService,
    private settings: SettingsService, private notify: NotifyService, private tx: TxService, private media: MediaService,
  ) {}

  async quote(dto: QuoteDto) {
    const p = await this.bookable(dto.product);
    return this.price(p, dto);
  }

  async create(user: UserDocument, dto: CreateBookingDto) {
    if (dto.requestKey) {
      const existing = await this.bookings.findOne({ renter: user._id, requestKey: dto.requestKey });
      if (existing) return existing;
    }
    const p = await this.bookable(dto.product);
    if (sameId(p.owner, user)) throw new ForbiddenException('You cannot rent your own product');
    if (effectiveKyc(user) !== KycStatus.VERIFIED) throw new ForbiddenException({ message: 'Verify your identity before booking', code: 'KYC_REQUIRED' });
    if (p.requiresEnhancedKyc && user.kycLevel !== KycLevel.ENHANCED) throw new ForbiddenException({ message: 'This high-value item needs enhanced verification', code: 'KYC_ENHANCED_REQUIRED' });
    if (dto.fulfilment === Fulfilment.DELIVERY && !dto.deliveryAddress?.trim()) throw new BadRequestException('Enter a delivery address');
    const charges = await this.price(p, dto);
    const overlapping = await this.bookings.exists({ product: p._id, renter: user._id, status: S.REQUESTED, startDate: { $lte: dto.endDate }, endDate: { $gte: dto.startDate } });
    if (overlapping) throw new ConflictException('You already have a request for these dates');
    const { lateFeeMultiplier } = await this.settings.get();
    const { days: _days, ...money } = charges;
    let b;
    try {
      b = await this.bookings.create({
        reference: makeReference('RNT'), product: p._id, owner: p.owner, renter: user._id, startDate: dto.startDate, endDate: dto.endDate, unit: dto.unit ?? RentalUnit.DAY,
        hours: dto.unit === RentalUnit.HOUR ? dto.hours : undefined, fulfilment: dto.fulfilment, deliveryAddress: dto.fulfilment === Fulfilment.DELIVERY ? dto.deliveryAddress : undefined,
        note: dto.note, charges: money, dailyRate: p.rates.daily, lateFeePerDay: Math.round(p.rates.daily * lateFeeMultiplier), requestKey: dto.requestKey,
        timeline: [{ status: S.REQUESTED, at: new Date(), by: user._id }],
      });
    } catch (e: any) {
      const existing = e?.code === 11000 && dto.requestKey && (await this.bookings.findOne({ renter: user._id, requestKey: dto.requestKey }));
      if (existing) return existing;
      throw e;
    }
    await this.notify.send(p.owner, 'NEW_BOOKING', 'New booking request', `${user.name} wants ${p.name} from ${sayDay(dto.startDate)} to ${sayDay(dto.endDate)}.`, bookingLink(b._id));
    return b;
  }

  async decide(user: UserDocument, id: string, accept: boolean, reason?: string) {
    const { booking: b } = await this.flow.forParty(id, user, 'owner');
    if (!accept) {
      const r = await this.flow.move(id, [S.REQUESTED], S.REJECTED, user, reason, { set: { cancelReason: reason } });
      await this.notify.send(b.renter, 'BOOKING_REJECTED', 'Booking declined', reason || 'The owner could not accept these dates.', bookingLink(id));
      return r;
    }
    if (b.status !== S.REQUESTED) throw new ConflictException('This request has already been answered');
    if (b.startDate < today()) throw new ConflictException('The start date has passed, so this request can no longer be accepted');
    const { paymentWindowHours } = await this.settings.get();
    const accepted = await this.tx.run(async () => {
      await this.availability.lock(b.product, eachDay(b.startDate, b.endDate), b._id);
      try {
        const next = await this.flow.move(id, [S.REQUESTED], S.ACCEPTED, user, undefined, { set: { paymentDueAt: new Date(Date.now() + paymentWindowHours * HOUR) } });
        await this.deposits.create(next);
        return next;
      } catch (e) {
        // Free the days unless a parallel accept of this same booking now owns them.
        const now = await this.bookings.findById(id).catch(() => null);
        if (now && [S.CANCELLED, S.REJECTED, S.REQUESTED].includes(now.status)) await this.availability.release(id).catch(() => undefined);
        throw e;
      }
    });
    await this.notify.send(b.renter, 'BOOKING_ACCEPTED', 'Booking accepted', `Pay within ${paymentWindowHours} hours to keep these dates.`, bookingLink(id));
    return accepted;
  }

  async cancel(user: UserDocument, id: string, reason: string) {
    const { booking: b, party } = await this.flow.forParty(id, user);
    if (party === 'admin') throw new ForbiddenException('Only the owner or renter can cancel');
    if (!CANCELLABLE_STATUSES.includes(b.status)) throw new ConflictException('This booking can no longer be cancelled');
    const refund = party === 'owner' ? b.charges.total : PaymentsService.renterRefund(b);
    return this.unwind(b, user, `Cancelled by ${party}: ${reason}`, refund, { cancelReason: reason, cancelledBy: user._id });
  }

  /** The other side did not turn up for the handover. */
  async noShow(user: UserDocument, id: string) {
    const { booking: b, party } = await this.flow.forParty(id, user);
    if (party === 'admin') throw new ForbiddenException('Only the owner or renter can report this');
    if (b.status !== S.READY_FOR_HANDOVER) throw new ConflictException('A no-show can only be reported while waiting for handover');
    if (today() < b.startDate) throw new ConflictException('You can report a no-show from the start date');
    const absent = party === 'owner' ? b.renter : b.owner;
    const refund = party === 'owner' ? PaymentsService.renterRefund(b) : b.charges.total;
    return this.unwind(b, user, `No-show reported against the ${party === 'owner' ? 'renter' : 'owner'}`, refund, { cancelReason: 'No-show', noShowBy: absent, cancelledBy: user._id });
  }

  private async unwind(b: any, by: UserDocument | null, note: string, refund: number, set: object) {
    const done = await this.tx.run(async () => {
      const r = await this.flow.move(b._id, [b.status], S.CANCELLED, by, note, { set, unset: { paymentDueAt: 1 } });
      await this.availability.release(b._id);
      await this.payments.cancelPending(b._id);
      await this.payments.refund(b._id, refund, note);
      await this.deposits.refund(b._id, note);
      return r;
    });
    for (const u of [b.owner, b.renter]) if (!by || !sameId(u, by)) await this.notify.send(u, 'BOOKING_CANCELLED', 'Booking cancelled', note, bookingLink(b._id));
    return done;
  }

  async requestReturn(user: UserDocument, id: string) {
    const { booking: b } = await this.flow.forParty(id, user, 'renter');
    const open = b.extension && [ExtensionStatus.REQUESTED, ExtensionStatus.APPROVED].includes(b.extension.status);
    const r = await this.flow.move(id, [S.ACTIVE, S.OVERDUE], S.RETURN_REQUESTED, user, undefined, { set: { returnedAt: new Date(), ...(open && { 'extension.status': ExtensionStatus.EXPIRED }) } });
    if (open) await this.availability.release(id, addDays(b.endDate, 1));
    await this.notify.send(b.owner, 'RETURN_REQUESTED', 'Item is being returned', `${user.name} has started the return. Inspect the item and record its condition.`, bookingLink(id));
    return r;
  }

  async requestExtension(user: UserDocument, id: string, newEndDate: string) {
    const { booking: b } = await this.flow.forParty(id, user, 'renter');
    if (![S.ACTIVE, S.OVERDUE].includes(b.status)) throw new ConflictException('Only an active rental can be extended');
    if (b.unit === RentalUnit.HOUR) throw new BadRequestException('Hourly rentals cannot be extended');
    if (newEndDate <= b.endDate || newEndDate < today()) throw new BadRequestException('Choose a date after the current end date');
    const p = await this.products.findById(b.product);
    if (p && rentalDays(b.startDate, newEndDate) > p.maxDays) throw new BadRequestException(`This item can be rented for up to ${p.maxDays} days`);
    const extra = eachDay(addDays(b.endDate, 1), newEndDate);
    const taken = (await this.availability.calendar(b.product)).some((d) => extra.includes(d.date) && !sameId(d.booking, b));
    if (taken) throw new ConflictException({ message: 'The item is not free for those extra days', code: 'DATES_TAKEN' });
    const { serviceFeePercent } = await this.settings.get();
    const rental = rentalAmount({ ...(p?.rates ?? {}), daily: b.dailyRate }, extra.length);
    const serviceFee = serviceFeeFor(rental, serviceFeePercent);
    const r = await this.bookings.findOneAndUpdate(
      { _id: id, status: { $in: [S.ACTIVE, S.OVERDUE] }, 'extension.status': { $nin: [ExtensionStatus.REQUESTED, ExtensionStatus.APPROVED] } },
      { $set: { extension: { status: ExtensionStatus.REQUESTED, newEndDate, days: extra.length, rental, serviceFee, total: rental + serviceFee, seq: (b.extension?.seq ?? 0) + 1, requestedAt: new Date() } } },
      { new: true },
    );
    if (!r) throw new ConflictException('There is already an extension in progress');
    await this.notify.send(b.owner, 'EXTENSION_REQUESTED', 'Extension requested', `${user.name} wants to keep the item until ${sayDay(newEndDate)}.`, bookingLink(id));
    return r;
  }

  async decideExtension(user: UserDocument, id: string, accept: boolean) {
    const { booking: b } = await this.flow.forParty(id, user, 'owner');
    const x = b.extension;
    if (x?.status !== ExtensionStatus.REQUESTED) throw new ConflictException('There is no extension request to answer');
    const extra = eachDay(addDays(b.endDate, 1), x.newEndDate);
    if (accept) await this.availability.lock(b.product, extra, b._id);
    const r = await this.bookings.findOneAndUpdate(
      { _id: id, status: { $in: [S.ACTIVE, S.OVERDUE] }, 'extension.status': ExtensionStatus.REQUESTED, 'extension.seq': x.seq },
      { $set: { 'extension.status': accept ? ExtensionStatus.APPROVED : ExtensionStatus.REJECTED, 'extension.requestedAt': new Date() } }, { new: true },
    );
    if (!r) {
      const now = await this.bookings.findById(id);
      if (accept && now?.extension?.status !== ExtensionStatus.APPROVED) await this.availability.release(id, addDays(b.endDate, 1));
      throw new ConflictException('This request has already been answered');
    }
    await this.notify.send(b.renter, 'EXTENSION_ANSWERED', accept ? 'Extension approved' : 'Extension declined',
      accept ? `Pay for the extra days to keep the item until ${sayDay(x.newEndDate)}.` : `Please return the item by ${sayDay(b.endDate)}.`, bookingLink(id));
    return r;
  }

  /** Everything the booking page needs, trimmed to what this person may see. */
  async detail(id: string, user: UserDocument) {
    const { party } = await this.flow.forParty(id, user);
    const contact = `${PUBLIC_USER} email phone`;
    const [b, payments, deposit, agreement, reports, evidence, dispute, reviews] = await Promise.all([
      this.bookings.findById(id).populate('product', 'name images city area accessories maxDays rates terms brand model condition').populate('owner', contact).populate('renter', contact).select('-requestKey').lean<any>(),
      this.paymentModel.find({ booking: id }).sort({ createdAt: -1 }).select('-activeKey').lean(),
      this.depositModel.findOne({ booking: id }).lean(),
      this.agreements.findOne({ booking: id }).select('reference status version ownerSignature.at ownerSignature.name renterSignature.at renterSignature.name pdf').lean(),
      this.reports.find({ booking: id }).select(party === 'renter' ? '' : '+serialNumber').lean(),
      this.evidence.find({ booking: id }).sort({ createdAt: 1 }).populate('media').populate('uploadedBy', 'name').lean<any[]>(),
      this.disputes.findOne({ booking: id }).sort({ createdAt: -1 }).select('-openKey').lean(),
      this.reviews.find({ booking: id, hidden: false }).populate('author', 'name').lean(),
    ]);
    // Contact details are shared once a booking is paid for, and not before.
    const paid = payments.some((x) => ['SUCCESS', 'PARTIALLY_REFUNDED'].includes(x.status));
    if (!paid && party !== 'admin') for (const who of [b.owner, b.renter]) if (!sameId(who, user)) { delete who.email; delete who.phone; }
    if (b.fulfilment === Fulfilment.PICKUP) delete b.deliveryAddress;
    const lateDays = [S.ACTIVE, S.OVERDUE].includes(b.status) ? Math.max(0, daysBetween(b.endDate, today())) : 0;
    return { ...b, party, lateDays, payments, deposit, agreement, reports, dispute, reviews, evidence: evidence.map((e) => ({ ...e, media: this.media.view(e.media) })) };
  }

  /**
   * Time-based housekeeping. Runs every few minutes, and every step is
   * conditional, so overlapping runs or several servers do no harm.
   */
  async sweep(now = new Date()) {
    const day = today(now);
    const n = { expired: 0, overdue: 0, reminders: 0, extensionsExpired: 0 };
    const attempt = async (work: () => Promise<unknown>) => work().then(() => true, () => false);

    for (const b of await this.bookings.find({ status: { $in: AWAITING_PAYMENT_STATUSES }, paymentDueAt: { $lt: now } }))
      if (await attempt(() => this.unwind(b, null, 'Payment was not completed in time', 0, { cancelReason: 'Payment window expired' }))) n.expired++;
    for (const b of await this.bookings.find({ status: S.REQUESTED, startDate: { $lt: day } }))
      if (await attempt(() => this.unwind(b, null, 'The owner did not respond before the start date', 0, { cancelReason: 'No response from owner' }))) n.expired++;

    const { paymentWindowHours } = await this.settings.get();
    const stale = new Date(now.getTime() - paymentWindowHours * HOUR);
    for (const b of await this.bookings.find({ 'extension.status': ExtensionStatus.APPROVED, 'extension.requestedAt': { $lt: stale } })) {
      const r = await this.bookings.updateOne({ _id: b._id, 'extension.status': ExtensionStatus.APPROVED, 'extension.seq': b.extension!.seq }, { $set: { 'extension.status': ExtensionStatus.EXPIRED } });
      if (!r.modifiedCount) continue;
      await this.availability.release(b._id, addDays(b.endDate, 1));
      await this.payments.cancelPending(b._id);
      n.extensionsExpired++;
    }

    for (const b of await this.bookings.find({ status: S.ACTIVE, endDate: { $lt: day } })) {
      if (!(await attempt(() => this.flow.move(b._id, [S.ACTIVE], S.OVERDUE, null, 'Not returned by the end date', { where: { endDate: b.endDate } })))) continue;
      n.overdue++;
      await this.notify.send(b.renter, 'OVERDUE', 'Your rental is overdue', `It was due on ${sayDay(b.endDate)}. Late days cost ₹${b.lateFeePerDay} each.`, bookingLink(b._id));
      await this.notify.send(b.owner, 'OVERDUE', 'Rental overdue', `The item was due back on ${sayDay(b.endDate)}. If it does not come back, raise a dispute.`, bookingLink(b._id));
    }
    for (const b of await this.bookings.find({ status: S.OVERDUE })) await this.availability.holdIfFree(b.product, day, b._id);

    for (const b of await this.bookings.find({ status: S.ACTIVE, endDate: { $in: [day, addDays(day, 1)] } })) {
      const r = await this.bookings.updateOne({ _id: b._id, reminderSentFor: { $ne: b.endDate } }, { reminderSentFor: b.endDate });
      if (!r.modifiedCount) continue;
      n.reminders++;
      await this.notify.send(b.renter, 'RETURN_REMINDER', 'Return coming up', `Please return the item by ${sayDay(b.endDate)}, or ask for an extension.`, bookingLink(b._id));
    }
    return n;
  }

  private async bookable(id: string) {
    const p = await this.products.findOne({ _id: id, status: ProductStatus.APPROVED, deletedAt: null });
    if (!p) throw new NotFoundException('This product is not available for rent');
    return p;
  }

  private async price(p: any, d: QuoteDto) {
    const hourly = d.unit === RentalUnit.HOUR;
    const start = today();
    if (d.startDate < start) throw new BadRequestException('Choose a start date from today onwards');
    if (d.endDate < d.startDate) throw new BadRequestException('The end date must be on or after the start date');
    if (d.endDate > addDays(start, 365)) throw new BadRequestException('Bookings open up to one year ahead');
    const days = rentalDays(d.startDate, d.endDate);
    if (hourly) {
      if (!p.rates.hourly) throw new BadRequestException('This item is not rented by the hour');
      if (d.startDate !== d.endDate || !d.hours) throw new BadRequestException('Hourly rentals are for a single day. Choose the number of hours.');
    } else {
      if (days < p.minDays) throw new BadRequestException(`The shortest rental is ${p.minDays} days`);
      if (days > p.maxDays) throw new BadRequestException(`The longest rental is ${p.maxDays} days`);
    }
    if (d.fulfilment === Fulfilment.PICKUP && !p.pickup) throw new BadRequestException('This item is delivery only');
    if (d.fulfilment === Fulfilment.DELIVERY && !p.delivery) throw new BadRequestException('This item is pickup only');
    if (!(await this.availability.isFree(p._id, eachDay(d.startDate, d.endDate)))) throw new ConflictException({ message: 'Some of these dates are not available', code: 'DATES_TAKEN' });
    const { serviceFeePercent } = await this.settings.get();
    return quote({ rates: p.rates, deposit: p.deposit, deliveryFee: p.deliveryFee, startDate: d.startDate, endDate: d.endDate, unit: d.unit, hours: d.hours, fulfilment: d.fulfilment, serviceFeePercent });
  }
}
