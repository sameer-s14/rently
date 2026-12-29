import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { BookingStatus } from '@rently/shared';
import { Model } from 'mongoose';
import { isAdmin, sameId } from '../../common/auth';
import { Booking, BookingDocument, UserDocument } from '../../database/schemas';

export type Party = 'owner' | 'renter' | 'admin';

/** The only place booking status changes. Each step is a compare-and-set. */
@Injectable()
export class BookingFlow {
  constructor(@InjectModel(Booking.name) private bookings: Model<Booking>) {}

  async forParty(id: any, user: UserDocument, need?: 'owner' | 'renter'): Promise<{ booking: BookingDocument; party: Party }> {
    const booking = await this.bookings.findById(id);
    if (!booking) throw new NotFoundException('Booking not found');
    const party: Party | null = sameId(booking.owner, user) ? 'owner' : sameId(booking.renter, user) ? 'renter' : isAdmin(user) ? 'admin' : null;
    if (!party) throw new ForbiddenException('You are not part of this booking');
    if (need && party !== need) throw new ForbiddenException(`Only the ${need} can do this`);
    return { booking, party };
  }

  /** Moves the booking only if it is still in one of `from`, so late or repeated clicks cannot skip steps. */
  async move(id: any, from: BookingStatus[], to: BookingStatus, by?: any, note?: string, change: { set?: object; unset?: object; inc?: object; where?: object } = {}): Promise<BookingDocument> {
    const updated = await this.bookings.findOneAndUpdate(
      { _id: id, status: { $in: from }, ...change.where },
      {
        $set: { status: to, ...change.set }, ...(change.unset && { $unset: change.unset }), ...(change.inc && { $inc: change.inc }),
        $push: { timeline: { status: to, at: new Date(), by: by?._id ?? by, note } },
      },
      { new: true },
    );
    if (!updated) throw new ConflictException({ message: 'This booking has moved on. Refresh to see its current state.', code: 'STALE_BOOKING' });
    return updated;
  }
}
export const bookingLink = (id: any) => `/bookings/${id}`;
