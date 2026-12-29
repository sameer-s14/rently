import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { BookingStatus, MediaCategory, rentalDays, RentalUnit, sayDay } from '@rently/shared';
import { createHash } from 'crypto';
import { Model } from 'mongoose';
import { makeReference } from '../../common/http';
import { Booking, RentalAgreement, UserDocument } from '../../database/schemas';
import { BookingFlow, bookingLink } from '../bookings/booking-flow.service';
import { NotifyService } from '../core/notify.service';
import { MediaService } from '../media/media.service';
import { renderAgreementPdf } from './agreement-pdf';

export const AGREEMENT_VERSION = '1.0';
const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
const rs = (n: number) => `INR ${n.toLocaleString('en-IN')}`;

export function agreementSections(b: any): { heading: string; body: string }[] {
  const p = b.product;
  const c = b.charges;
  const time = b.unit === RentalUnit.HOUR ? `${count(b.hours, 'hour')} on ${sayDay(b.startDate)}` : `${sayDay(b.startDate)} to ${sayDay(b.endDate)}, both days included (${count(rentalDays(b.startDate, b.endDate), 'day')})`;
  return [
    { heading: 'Parties', body: `Owner: ${b.owner.name}. Renter: ${b.renter.name}. Booking reference: ${b.reference}.` },
    { heading: 'Product', body: `${p.name}${p.brand ? ` by ${p.brand}` : ''}${p.model ? `, model ${p.model}` : ''}. Condition when listed: ${p.condition.replace('_', ' ').toLowerCase()}. Included items: ${p.accessories?.length ? p.accessories.join(', ') : 'none listed'}.` },
    { heading: 'Rental period', body: `${time}. Handover by ${b.fulfilment.toLowerCase()}.` },
    { heading: 'Charges', body: `Rental ${rs(c.rental)}, service fee ${rs(c.serviceFee)}, delivery ${rs(c.deliveryFee)}. Refundable security deposit ${rs(c.deposit)}. Total ${rs(c.total)}. All payments on this platform are simulated.` },
    { heading: 'Late return', body: `Each day after the agreed end date is charged at ${rs(b.lateFeePerDay)}, taken from the security deposit.` },
    { heading: 'Damage', body: 'The renter returns the product in the condition recorded in the handover report, apart from normal wear. Agreed repair costs are deducted from the security deposit, up to its full amount.' },
    { heading: 'Loss', body: 'If the product is lost, stolen or not returned, the full security deposit may be deducted. The owner may seek any remaining value outside this platform.' },
    { heading: 'Cancellation', body: 'A renter who cancels at least 48 hours before the start date gets the full rental back. After that, half is refunded. The service fee is not refunded. If the owner cancels, everything is refunded. The deposit is always returned when a rental does not go ahead.' },
    { heading: 'Return', body: 'The renter returns the product with all included items by the end date. The owner then records an inspection, which the renter can accept or dispute.' },
    { heading: 'Disputes', body: 'Either party can raise a dispute with evidence. A platform administrator reviews both sides and decides how the deposit is settled.' },
    ...(p.terms ? [{ heading: "Owner's terms", body: p.terms }] : []),
  ];
}
export const hashSections = (s: object) => createHash('sha256').update(JSON.stringify(s)).digest('hex');

@Injectable()
export class AgreementsService {
  constructor(
    @InjectModel(RentalAgreement.name) private agreements: Model<RentalAgreement>, @InjectModel(Booking.name) private bookings: Model<Booking>,
    private flow: BookingFlow, private media: MediaService, private notify: NotifyService,
  ) {}

  /** Creates the agreement for a paid booking. Safe to call again if it was interrupted. */
  async generate(bookingId: any, by: UserDocument) {
    await this.flow.forParty(bookingId, by);
    const b = await this.bookings.findById(bookingId).populate('product owner renter').lean<any>();
    if (b.status !== BookingStatus.PAYMENT_SUCCESS) throw new ConflictException('An agreement is created after the booking is paid');
    const sections = agreementSections(b);
    await this.agreements.updateOne(
      { booking: b._id },
      { $setOnInsert: { owner: b.owner._id, renter: b.renter._id, reference: makeReference('AGR'), version: AGREEMENT_VERSION, sections, contentHash: hashSections(sections), auditTrail: [{ action: 'CREATED', at: new Date() }] } },
      { upsert: true },
    );
    await this.flow.move(b._id, [BookingStatus.PAYMENT_SUCCESS], BookingStatus.AGREEMENT_PENDING, by, 'Rental agreement ready to sign');
    for (const u of [b.owner, b.renter]) await this.notify.send(u, 'AGREEMENT_PENDING', 'Sign your rental agreement', `${b.product.name} is waiting for your signature.`, bookingLink(b._id));
    return this.agreements.findOne({ booking: b._id });
  }

  async get(id: string, user: UserDocument) {
    const a = await this.agreements.findById(id).lean();
    if (!a) throw new NotFoundException('Agreement not found');
    const { party } = await this.flow.forParty(a.booking, user);
    if (party !== 'admin') await this.agreements.updateOne({ _id: id }, { $push: { auditTrail: { action: 'VIEWED', user: user._id, at: new Date() } } });
    // Network details stay in the stored record and are only shown to administrators.
    const trim = (s: any) => s && (party === 'admin' ? s : { user: s.user, name: s.name, at: s.at });
    return { ...a, ownerSignature: trim(a.ownerSignature), renterSignature: trim(a.renterSignature), party };
  }

  async sign(id: string, user: UserDocument, name: string, meta: { ip?: string; userAgent?: string }) {
    const a = await this.agreements.findById(id);
    if (!a) throw new NotFoundException('Agreement not found');
    const { booking, party } = await this.flow.forParty(a.booking, user);
    if (party === 'admin') throw new ForbiddenException('Only the owner and renter can sign');
    if (booking.status !== BookingStatus.AGREEMENT_PENDING) throw new ConflictException('This agreement can no longer be signed');
    if (name.trim().toLowerCase() !== user.name.trim().toLowerCase()) throw new ConflictException(`Type your name exactly as on your account: ${user.name}`);
    const field = party === 'owner' ? 'ownerSignature' : 'renterSignature';
    const other = party === 'owner' ? 'renterSignature' : 'ownerSignature';
    const signed = await this.agreements.findOneAndUpdate(
      { _id: id, [field]: { $exists: false } },
      [
        {
          $set: {
            [field]: { user: user._id, name: { $literal: name.trim() }, at: new Date(), ip: { $literal: meta.ip ?? '' }, userAgent: { $literal: meta.userAgent?.slice(0, 200) ?? '' } },
            status: { $cond: [{ $ifNull: [`$${other}`, false] }, 'SIGNED', 'PARTIALLY_SIGNED'] },
            auditTrail: { $concatArrays: ['$auditTrail', [{ action: 'SIGNED', user: user._id, at: new Date() }]] },
          },
        },
      ],
      { new: true, updatePipeline: true },
    );
    if (!signed) throw new ConflictException('You have already signed this agreement');
    const link = bookingLink(a.booking);
    await this.notify.send(party === 'owner' ? a.renter : a.owner, 'AGREEMENT_SIGNED', 'Agreement signed', `${user.name} signed the rental agreement.`, link);
    if (signed.status === 'SIGNED') {
      await this.flow.move(a.booking, [BookingStatus.AGREEMENT_PENDING], BookingStatus.READY_FOR_HANDOVER, user, 'Both parties signed');
      await this.storePdf(signed);
      await this.notify.send(a.owner, 'HANDOVER_REMINDER', 'Prepare the handover', `Record the item's condition before handing it over on ${sayDay(booking.startDate)}.`, link);
      await this.notify.send(a.renter, 'HANDOVER_REMINDER', 'Handover is next', `Your rental starts on ${sayDay(booking.startDate)}.`, link);
    }
    return this.get(id, user);
  }

  /** Returns the stored signed copy, or a draft marked as unsigned. */
  async pdf(id: string, user: UserDocument) {
    const a = await this.agreements.findById(id);
    if (!a) throw new NotFoundException('Agreement not found');
    await this.flow.forParty(a.booking, user);
    if (a.status !== 'SIGNED') return { name: `${a.reference}-draft.pdf`, buffer: await renderAgreementPdf(a) };
    const pdf = a.pdf ?? (await this.storePdf(a));
    return { name: `${a.reference}.pdf`, buffer: await this.media.storage.read(await this.media.get(pdf)) };
  }

  private async storePdf(a: any) {
    const buffer = await renderAgreementPdf(a);
    const m = await this.media.store({ _id: a.owner }, MediaCategory.AGREEMENT, { buffer, originalname: `${a.reference}.pdf` }, { booking: a.booking, linked: true });
    await this.agreements.updateOne({ _id: a._id }, { pdf: m.id });
    return m.id;
  }
}
