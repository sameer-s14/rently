import { Body, Controller, Get, Global, HttpCode, Injectable, Logger, Module, Param, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BookingStatus, Role } from '@rently/shared';
import { Model } from 'mongoose';
import { CurrentUser, Public, Roles } from '../../common/auth';
import { escapeRegex, IdPipe, PageQuery, paginate } from '../../common/http';
import { Booking, UserDocument } from '../../database/schemas';
import { AuditService } from '../core/audit.service';
import { PaymentsModule } from '../payments/payments.module';
import { BookingFlow } from './booking-flow.service';
import { CancelDto, CreateBookingDto, DecisionDto, ExtensionDto, QuoteDto } from './bookings.dto';
import { BookingsService } from './bookings.service';

const POP = [{ path: 'product', select: 'name images city' }, { path: 'owner', select: 'name avatarUrl' }, { path: 'renter', select: 'name avatarUrl renterRating renterRatingCount kycStatus' }];
/** Accepts one status or several separated by commas, ignoring anything unknown. */
const statusFilter = (raw?: string) => {
  const list = String(raw ?? '').split(',').filter((s) => s in BookingStatus);
  return list.length ? { status: { $in: list } } : {};
};

@ApiTags('Bookings') @ApiBearerAuth()
@Controller('bookings')
export class BookingsController {
  constructor(private service: BookingsService, private audit: AuditService, @InjectModel(Booking.name) private bookings: Model<Booking>) {}

  /** Price for a date range. Open to guests. */
  @Public() @Post('quote') @HttpCode(200) quote(@Body() dto: QuoteDto) { return this.service.quote(dto); }
  @Post() create(@CurrentUser() u: UserDocument, @Body() dto: CreateBookingDto) { return this.service.create(u, dto); }
  @Get('renting') renting(@CurrentUser() u: UserDocument, @Query() q: PageQuery, @Query('status') s?: string) { return paginate(this.bookings, { renter: u._id, ...statusFilter(s) }, q, { populate: POP }); }
  @Roles(Role.OWNER) @Get('lending') lending(@CurrentUser() u: UserDocument, @Query() q: PageQuery, @Query('status') s?: string) { return paginate(this.bookings, { owner: u._id, ...statusFilter(s) }, q, { populate: POP }); }
  @Roles(Role.ADMIN) @Get('admin') all(@Query() q: PageQuery, @Query('status') s?: string, @Query('q') text?: string) {
    return paginate(this.bookings, { ...statusFilter(s), ...(text && { reference: new RegExp(escapeRegex(String(text)), 'i') }) }, q, { populate: POP });
  }
  /** Run expiry, overdue and reminder checks now instead of waiting for the schedule. */
  @Roles(Role.ADMIN) @Post('sweep') @HttpCode(200) async sweep(@CurrentUser() u: UserDocument) {
    const result = await this.service.sweep();
    await this.audit.record(u, 'BOOKING_SWEEP', 'Booking', undefined, result);
    return result;
  }
  @Get(':id') detail(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string) { return this.service.detail(id, u); }
  @Post(':id/decision') @HttpCode(200) decide(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: DecisionDto) { return this.service.decide(u, id, dto.accept, dto.reason); }
  @Post(':id/cancel') @HttpCode(200) cancel(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: CancelDto) { return this.service.cancel(u, id, dto.reason); }
  @Post(':id/no-show') @HttpCode(200) noShow(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string) { return this.service.noShow(u, id); }
  @Post(':id/return') @HttpCode(200) requestReturn(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string) { return this.service.requestReturn(u, id); }
  @Post(':id/extension') @HttpCode(200) extend(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: ExtensionDto) { return this.service.requestExtension(u, id, dto.newEndDate); }
  @Post(':id/extension/decision') @HttpCode(200) decideExtension(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: DecisionDto) { return this.service.decideExtension(u, id, dto.accept); }
}

@Injectable()
export class BookingJobs {
  private log = new Logger('Jobs');
  constructor(private service: BookingsService) {}
  @Cron(CronExpression.EVERY_5_MINUTES)
  async run() {
    const n = await this.service.sweep().catch((e) => { this.log.error('Sweep failed', e?.stack); return null; });
    if (n && Object.values(n).some(Boolean)) this.log.log(`Sweep: ${JSON.stringify(n)}`);
  }
}

@Global()
@Module({ providers: [BookingFlow], exports: [BookingFlow] })
export class BookingFlowModule {}

@Module({ imports: [PaymentsModule], controllers: [BookingsController], providers: [BookingsService, BookingJobs], exports: [BookingsService] })
export class BookingsModule {}
