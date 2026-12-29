import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { BookingStatus, DepositStatus, today } from '@rently/shared';
import { Model } from 'mongoose';
import { makeReference } from '../../common/http';
import { BookingDocument, Product, SecurityDeposit } from '../../database/schemas';
import { BookingFlow, bookingLink } from '../bookings/booking-flow.service';
import { AvailabilityService } from '../catalog/availability.service';
import { NotifyService } from '../core/notify.service';

const OPEN = [DepositStatus.HELD_SIMULATED, DepositStatus.RELEASE_PENDING, DepositStatus.DISPUTED];
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

@Injectable()
export class DepositsService {
  constructor(
    @InjectModel(SecurityDeposit.name) private deposits: Model<SecurityDeposit>, @InjectModel(Product.name) private products: Model<Product>,
    private flow: BookingFlow, private availability: AvailabilityService, private notify: NotifyService,
  ) {}

  async create(b: BookingDocument) {
    await this.deposits.updateOne({ booking: b._id }, { $setOnInsert: { renter: b.renter, owner: b.owner, amount: b.charges.deposit, status: DepositStatus.PENDING } }, { upsert: true });
  }
  async hold(booking: any) { await this.deposits.updateOne({ booking, status: DepositStatus.PENDING }, { status: DepositStatus.HELD_SIMULATED }); }
  async mark(booking: any, status: DepositStatus.RELEASE_PENDING | DepositStatus.DISPUTED | DepositStatus.HELD_SIMULATED) { await this.deposits.updateOne({ booking, status: { $in: OPEN } }, { status }); }

  /** Returned in full because the rental never happened. */
  async refund(booking: any, reason: string) {
    await this.deposits.deleteOne({ booking, status: DepositStatus.PENDING });
    await this.deposits.updateOne({ booking, status: { $in: OPEN } }, [
      { $set: { status: DepositStatus.REFUNDED, released: '$amount', reason, settledAt: new Date(), settlementReference: makeReference('DEP') } },
    ], { updatePipeline: true });
  }

  /** Settles the deposit once, then closes the booking and frees any remaining days. */
  async settleAndComplete(b: BookingDocument, deduction: number, reason: string, from: BookingStatus[], by: any) {
    if (deduction < 0 || deduction > b.charges.deposit) throw new BadRequestException(`The deduction must be between 0 and ${inr(b.charges.deposit)}`);
    const d = await this.deposits.findOneAndUpdate(
      { booking: b._id, status: { $in: OPEN } },
      {
        status: deduction ? DepositStatus.PARTIALLY_DEDUCTED : DepositStatus.RELEASED, deducted: deduction, released: b.charges.deposit - deduction,
        reason, settledAt: new Date(), settlementReference: makeReference('DEP'),
      },
      { new: true },
    );
    if (!d) throw new ConflictException('This deposit has already been settled');
    const done = await this.flow.move(b._id, from, BookingStatus.COMPLETED, by, reason, { set: { completedAt: new Date() } });
    await this.availability.release(b._id, today());
    await this.products.updateOne({ _id: b.product }, { $inc: { rentalCount: 1 } });
    const text = deduction ? `${inr(deduction)} was deducted and ${inr(d.released)} released (simulated). ${reason}` : `${inr(d.released)} was released in full (simulated).`;
    await this.notify.send(b.renter, 'DEPOSIT_RELEASED', 'Deposit settled', text, bookingLink(b._id));
    await this.notify.send(b.owner, 'DEPOSIT_RELEASED', 'Deposit settled', text, bookingLink(b._id));
    return done;
  }
}
