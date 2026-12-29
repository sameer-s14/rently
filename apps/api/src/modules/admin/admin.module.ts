import { BadRequestException, Body, Controller, Get, HttpCode, Module, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BookingStatus, DepositStatus, DisputeStatus, KycStatus, PaymentStatus, ProductStatus, Role } from '@rently/shared';
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Model } from 'mongoose';
import { CurrentUser, isAdmin, Roles } from '../../common/auth';
import { escapeRegex, IdPipe, PageQuery, paginate } from '../../common/http';
import { AuditLog, AuthToken, Booking, Dispute, Notification, Payment, Product, Review, SecurityDeposit, User, UserDocument, UserVerification } from '../../database/schemas';
import { AuditService } from '../core/audit.service';
import { NotifyService } from '../core/notify.service';
import { SettingsService } from '../core/settings.service';

export class SuspendDto {
  @IsBoolean() suspended: boolean;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
export class SettingsDto {
  @IsOptional() @IsNumber() @Min(0) @Max(50) serviceFeePercent?: number;
  @IsOptional() @IsNumber() @Min(1) @Max(5) lateFeeMultiplier?: number;
  @IsOptional() @IsInt() @Min(1) @Max(168) paymentWindowHours?: number;
}
export class AnnouncementDto {
  @IsString() @MinLength(3) @MaxLength(100) title: string;
  @IsString() @MinLength(3) @MaxLength(500) body: string;
  @IsIn(['ALL', 'OWNER', 'RENTER']) audience: string;
}

const PAID = [PaymentStatus.SUCCESS, PaymentStatus.PARTIALLY_REFUNDED, PaymentStatus.REFUNDED];
const OPEN_DISPUTES = [DisputeStatus.OPEN, DisputeStatus.UNDER_REVIEW, DisputeStatus.WAITING_FOR_RESPONSE];
const LIVE = [BookingStatus.ACTIVE, BookingStatus.OVERDUE, BookingStatus.RETURN_REQUESTED, BookingStatus.UNDER_INSPECTION, BookingStatus.DISPUTED];

/** Totals per month for the last six months, with empty months filled in. */
async function monthly(model: Model<any>, match: object, dateField: string, sum: any) {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1)).toISOString().slice(0, 7));
  const rows = await model.aggregate([
    { $match: { ...match, [dateField]: { $gte: new Date(`${months[0]}-01`) } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m', date: `$${dateField}`, timezone: 'Asia/Kolkata' } }, value: { $sum: sum } } },
  ]);
  return months.map((month) => ({ month, value: rows.find((r) => r._id === month)?.value ?? 0 }));
}
const countBy = async (model: Model<any>, match: object) =>
  Object.fromEntries((await model.aggregate([{ $match: match }, { $group: { _id: '$status', n: { $sum: 1 } } }])).map((r) => [r._id, r.n])) as Record<string, number>;
const sumOf = async (model: Model<any>, match: object, field: any) => (await model.aggregate([{ $match: match }, { $group: { _id: null, v: { $sum: field } } }]))[0]?.v ?? 0;

@ApiTags('Admin') @ApiBearerAuth() @Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    @InjectModel(User.name) private users: Model<User>, @InjectModel(Product.name) private products: Model<Product>, @InjectModel(Booking.name) private bookings: Model<Booking>,
    @InjectModel(Payment.name) private payments: Model<Payment>, @InjectModel(SecurityDeposit.name) private deposits: Model<SecurityDeposit>, @InjectModel(Dispute.name) private disputes: Model<Dispute>,
    @InjectModel(UserVerification.name) private kyc: Model<UserVerification>, @InjectModel(AuditLog.name) private logs: Model<AuditLog>, @InjectModel(Review.name) private reviews: Model<Review>,
    @InjectModel(AuthToken.name) private tokens: Model<AuthToken>, @InjectModel(Notification.name) private notifications: Model<Notification>,
    private audit: AuditService, private notify: NotifyService, private settings: SettingsService,
  ) {}

  @Get('overview') async overview() {
    const [users, products, bookings, pendingKyc, openDisputes, reportedReviews, volume, fees, held, trend] = await Promise.all([
      this.users.countDocuments({ deletedAt: null }), countBy(this.products, { deletedAt: null }), countBy(this.bookings, {}), this.kyc.countDocuments({ status: KycStatus.PENDING }),
      this.disputes.countDocuments({ status: { $in: OPEN_DISPUTES } }), this.reviews.countDocuments({ reported: true }),
      sumOf(this.payments, { status: { $in: PAID } }, { $subtract: ['$amount', '$refundedAmount'] }), sumOf(this.payments, { status: { $in: PAID } }, '$breakdown.serviceFee'),
      sumOf(this.deposits, { status: { $in: [DepositStatus.HELD_SIMULATED, DepositStatus.RELEASE_PENDING, DepositStatus.DISPUTED] } }, '$amount'),
      monthly(this.payments, { status: { $in: PAID } }, 'paidAt', '$breakdown.rental'),
    ]);
    return { users, products, bookings, pendingKyc, openDisputes, reportedReviews, volume, fees, held, trend };
  }

  @Get('users') listUsers(@Query() q: PageQuery, @Query('q') text?: string, @Query('role') role?: string) {
    const re = text && new RegExp(escapeRegex(String(text)), 'i');
    return paginate(this.users, { deletedAt: null, ...(re && { $or: [{ name: re }, { email: re }] }), ...(role && role in Role && { roles: role }) }, q);
  }
  /** Suspending signs the user out everywhere and takes their listings offline. */
  @Post('users/:id/suspend') @HttpCode(200) async suspend(@CurrentUser() admin: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: SuspendDto) {
    const u = await this.users.findById(id);
    if (!u) throw new NotFoundException('User not found');
    if (isAdmin(u)) throw new BadRequestException('Administrators cannot be suspended here');
    if (dto.suspended && !dto.reason?.trim()) throw new BadRequestException('Give a reason for the suspension');
    await this.users.updateOne({ _id: id }, dto.suspended ? { $set: { suspended: true, suspendedReason: dto.reason } } : { $set: { suspended: false }, $unset: { suspendedReason: 1 } });
    if (dto.suspended) {
      await this.tokens.deleteMany({ user: id });
      await this.products.updateMany({ owner: id, status: ProductStatus.APPROVED }, { status: ProductStatus.UNAVAILABLE });
    }
    await this.audit.record(admin, dto.suspended ? 'USER_SUSPENDED' : 'USER_REINSTATED', 'User', id, { reason: dto.reason });
    return { id, suspended: dto.suspended };
  }

  @Get('audit-logs') auditLogs(@Query() q: PageQuery, @Query('action') action?: string) {
    return paginate(this.logs, action ? { action: new RegExp(escapeRegex(String(action)), 'i') } : {}, q, { populate: { path: 'actor', select: 'name email' } });
  }
  @Get('notifications') sent(@Query() q: PageQuery) { return paginate(this.notifications, {}, q, { populate: { path: 'user', select: 'name email' } }); }
  /** Send an in-app announcement. */
  @Post('notifications') async announce(@CurrentUser() admin: UserDocument, @Body() dto: AnnouncementDto) {
    const to = await this.users.find({ deletedAt: null, suspended: false, ...(dto.audience !== 'ALL' && { roles: dto.audience as Role }) }).distinct('_id');
    await this.notifications.insertMany(to.map((user) => ({ user, type: 'ANNOUNCEMENT', title: dto.title, body: dto.body })));
    await this.audit.record(admin, 'ANNOUNCEMENT_SENT', 'Notification', undefined, { title: dto.title, audience: dto.audience, recipients: to.length });
    return { recipients: to.length };
  }
  @Get('settings') getSettings() { return this.settings.get(); }
  /** Applies to new bookings only. Existing bookings keep their agreed charges. */
  @Patch('settings') async saveSettings(@CurrentUser() admin: UserDocument, @Body() dto: SettingsDto) {
    const s = await this.settings.update(dto);
    await this.audit.record(admin, 'SETTINGS_UPDATED', 'PlatformSettings', undefined, { ...dto });
    return s;
  }
}

@ApiTags('Users') @ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(
    @InjectModel(Product.name) private products: Model<Product>, @InjectModel(Booking.name) private bookings: Model<Booking>, @InjectModel(Payment.name) private payments: Model<Payment>,
    @InjectModel(SecurityDeposit.name) private deposits: Model<SecurityDeposit>,
  ) {}

  /** Earnings count completed rentals plus deposit deductions. Everything is simulated. */
  @Roles(Role.OWNER) @Get('owner') async owner(@CurrentUser() u: UserDocument) {
    const owner = u._id;
    const [products, bookings, rentals, deductions, upcoming, trend, held] = await Promise.all([
      countBy(this.products, { owner, deletedAt: null }), countBy(this.bookings, { owner }), sumOf(this.bookings, { owner, status: BookingStatus.COMPLETED }, '$charges.rental'),
      sumOf(this.deposits, { owner }, '$deducted'),
      sumOf(this.bookings, { owner, status: { $in: [BookingStatus.PAYMENT_SUCCESS, BookingStatus.AGREEMENT_PENDING, BookingStatus.READY_FOR_HANDOVER, ...LIVE] } }, '$charges.rental'),
      monthly(this.bookings, { owner, status: BookingStatus.COMPLETED }, 'completedAt', '$charges.rental'),
      sumOf(this.deposits, { owner, status: { $in: [DepositStatus.HELD_SIMULATED, DepositStatus.RELEASE_PENDING, DepositStatus.DISPUTED] } }, '$amount'),
    ]);
    return { products, bookings, earnings: rentals + deductions, rentals, deductions, upcoming, trend, held };
  }

  @Get('renter') async renter(@CurrentUser() u: UserDocument) {
    const renter = u._id;
    const [bookings, spent, held, returned] = await Promise.all([
      countBy(this.bookings, { renter }), sumOf(this.bookings, { renter, status: BookingStatus.COMPLETED }, { $add: ['$charges.rental', '$charges.serviceFee', '$charges.deliveryFee'] }),
      sumOf(this.deposits, { renter, status: { $in: [DepositStatus.HELD_SIMULATED, DepositStatus.RELEASE_PENDING, DepositStatus.DISPUTED] } }, '$amount'), sumOf(this.deposits, { renter }, '$released'),
    ]);
    return { bookings, spent, held, returned };
  }
}

@Module({ controllers: [AdminController, DashboardController] })
export class AdminModule {}
