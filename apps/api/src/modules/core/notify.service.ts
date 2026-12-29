import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Role } from '@rently/shared';
import { Model } from 'mongoose';
import { Notification, User } from '../../database/schemas';

@Injectable()
export class NotifyService {
  constructor(@InjectModel(Notification.name) private items: Model<Notification>, @InjectModel(User.name) private users: Model<User>) {}

  /** `user` may be an id or a populated document. */
  async send(user: any, type: string, title: string, body: string, link?: string) {
    await this.items.create({ user: user?._id ?? user, type, title, body, link });
  }
  async sendToAdmins(type: string, title: string, body: string, link?: string) {
    for (const a of await this.users.find({ roles: Role.ADMIN }).select('_id').lean()) await this.send(a._id, type, title, body, link);
  }
}
