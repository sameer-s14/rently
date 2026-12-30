import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Role } from '@rently/shared';
import { Model } from 'mongoose';
import { Booking, Notification, User } from '../../database/schemas';

@Injectable()
export class NotifyService {
  constructor(@InjectModel(Notification.name) private items: Model<Notification>, @InjectModel(User.name) private users: Model<User>, @InjectModel(Booking.name) private bookings: Model<Booking>) {}

  /** `user` may be an id or a populated document. */
  async send(user: any, type: string, title: string, body: string, link?: string) {
    const to = user?._id ?? user;
    // Owners read about their rentals in the owner area, so the link decides which side a notification belongs to.
    const booking = /^\/bookings\/([a-f\d]{24})/.exec(link ?? '')?.[1];
    if (booking && (await this.bookings.exists({ _id: booking, owner: to }))) link = `/owner${link}`;
    await this.items.create({ user: to, type, title, body, link });
  }
  async sendToAdmins(type: string, title: string, body: string, link?: string) {
    for (const a of await this.users.find({ roles: Role.ADMIN }).select('_id').lean()) await this.send(a._id, type, title, body, link);
  }
}
