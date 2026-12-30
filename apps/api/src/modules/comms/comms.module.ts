import { Body, Controller, ForbiddenException, Get, HttpCode, Module, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { Model } from 'mongoose';
import { CurrentUser, sameId } from '../../common/auth';
import { IdPipe, PageQuery, paginate } from '../../common/http';
import { Booking, Message, Notification, UserDocument } from '../../database/schemas';
import { BookingFlow } from '../bookings/booking-flow.service';
import { NotifyService } from '../core/notify.service';

export class SendMessageDto { @IsString() @MinLength(1) @MaxLength(2000) body: string }
export class ReportMessageDto { @IsString() @MinLength(3) @MaxLength(500) reason: string }

/** Renting and lending are separate areas, so each one asks only for its own side. */
const OWNER_LINK = /^\/owner(\/|$)/;
const sideOfNews = (as?: string) => (as === 'owner' ? { link: OWNER_LINK } : as === 'renter' ? { link: { $not: OWNER_LINK } } : {});
const sideOfChat = async (bookings: Model<Booking>, user: UserDocument, as?: string): Promise<{ booking?: any }> => (as === 'owner' || as === 'renter' ? { booking: { $in: await bookings.distinct('_id', { [as]: user._id }) } } : {});

@ApiTags('Notifications') @ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(@InjectModel(Notification.name) private model: Model<Notification>, @InjectModel(Message.name) private messages: Model<Message>, @InjectModel(Booking.name) private bookings: Model<Booking>) {}
  @Get() list(@CurrentUser() u: UserDocument, @Query() q: PageQuery, @Query('as') as?: string) { return paginate(this.model, { user: u._id, ...sideOfNews(as) }, q); }
  /** Unread totals for the header. */
  @Get('unread') async unread(@CurrentUser() u: UserDocument, @Query('as') as?: string) {
    const [notifications, messages] = await Promise.all([this.model.countDocuments({ user: u._id, readAt: null, ...sideOfNews(as) }), this.messages.countDocuments({ recipient: u._id, readAt: null, ...(await sideOfChat(this.bookings, u, as)) })]);
    return { notifications, messages };
  }
  @Post('read-all') @HttpCode(200) async readAll(@CurrentUser() u: UserDocument, @Query('as') as?: string) { await this.model.updateMany({ user: u._id, readAt: null, ...sideOfNews(as) }, { readAt: new Date() }); return { ok: true }; }
  @Post(':id/read') @HttpCode(200) async read(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string) { await this.model.updateOne({ _id: id, user: u._id, readAt: null }, { readAt: new Date() }); return { ok: true }; }
}

@ApiTags('Messages') @ApiBearerAuth()
@Controller('messages')
export class MessagesController {
  constructor(@InjectModel(Message.name) private model: Model<Message>, @InjectModel(Booking.name) private bookings: Model<Booking>, private flow: BookingFlow, private notify: NotifyService) {}

  /** One conversation per booking, most recent first. */
  @Get() async conversations(@CurrentUser() u: UserDocument, @Query('as') as?: string) {
    const rows = await this.model.aggregate([
      { $match: { $or: [{ sender: u._id }, { recipient: u._id }], ...(await sideOfChat(this.bookings, u, as)) } }, { $sort: { createdAt: -1 } },
      { $group: { _id: '$booking', last: { $first: '$body' }, at: { $first: '$createdAt' }, unread: { $sum: { $cond: [{ $and: [{ $eq: ['$recipient', u._id] }, { $eq: ['$readAt', null] }] }, 1, 0] } } } },
      { $sort: { at: -1 } }, { $limit: 50 },
    ]);
    const bookings = await this.bookings.find({ _id: { $in: rows.map((r) => r._id) } }).select('reference status owner renter product').populate('product', 'name images').populate('owner renter', 'name avatarUrl').lean<any[]>();
    return rows.flatMap((r) => {
      const b = bookings.find((x) => sameId(x, r._id));
      return b ? [{ booking: { _id: b._id, reference: b.reference, status: b.status, product: b.product }, with: sameId(b.owner, u) ? b.renter : b.owner, last: r.last, at: r.at, unread: r.unread }] : [];
    });
  }

  /** Reads a conversation and marks what you received as read. */
  @Get(':bookingId') async thread(@CurrentUser() u: UserDocument, @Param('bookingId', IdPipe) id: string) {
    await this.flow.forParty(id, u);
    await this.model.updateMany({ booking: id, recipient: u._id, readAt: null }, { readAt: new Date() });
    return this.model.find({ booking: id }).sort({ createdAt: -1 }).limit(200).select('-reportReason').lean().then((r) => r.reverse());
  }

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post(':bookingId') async send(@CurrentUser() u: UserDocument, @Param('bookingId', IdPipe) id: string, @Body() dto: SendMessageDto) {
    const { booking: b, party } = await this.flow.forParty(id, u);
    if (party === 'admin') throw new ForbiddenException('Administrators can read but not join a conversation');
    const recipient = party === 'owner' ? b.renter : b.owner;
    const first = !(await this.model.exists({ booking: id, recipient, readAt: null }));
    const m = await this.model.create({ booking: id, sender: u._id, recipient, body: dto.body.trim() });
    // One notification per unread batch, not one per message.
    if (first) await this.notify.send(recipient, 'NEW_MESSAGE', `Message from ${u.name}`, dto.body.slice(0, 120), `/bookings/${id}#messages`);
    return m;
  }

  @Post(':messageId/report') @HttpCode(200) async report(@CurrentUser() u: UserDocument, @Param('messageId', IdPipe) id: string, @Body() dto: ReportMessageDto) {
    const m = await this.model.findOneAndUpdate({ _id: id, recipient: u._id }, { reported: true, reportReason: dto.reason });
    if (!m) throw new NotFoundException('Message not found');
    await this.notify.sendToAdmins('MESSAGE_REPORTED', 'Message reported', dto.reason, `/bookings/${m.booking}#messages`);
    return { ok: true };
  }
}

@Module({ controllers: [NotificationsController, MessagesController] })
export class CommsModule {}
