import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, Module, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BookingStatus, DepositStatus, PaymentPurpose, PaymentStatus, Role } from '@rently/shared';
import { IsEnum, IsIn, IsInt, IsMongoId, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { Model } from 'mongoose';
import { CurrentUser, Roles } from '../../common/auth';
import { IdPipe, PageQuery, paginate } from '../../common/http';
import { Booking, Payment, SecurityDeposit, UserDocument } from '../../database/schemas';
import { AgreementsModule } from '../agreements/agreements.module';
import { AuditService } from '../core/audit.service';
import { DepositsService } from './deposits.service';
import { PAYMENT_PROVIDER, SimulatedPaymentProvider } from './payment-provider';
import { PaymentsService } from './payments.service';

export class InitiatePaymentDto {
  @IsMongoId() booking: string;
  @IsOptional() @IsEnum(PaymentPurpose) purpose?: PaymentPurpose;
}
export class SimulateDto { @IsIn(['success', 'failure']) outcome: 'success' | 'failure' }
export class SettleDto {
  /** Amount kept for the owner, in rupees */
  @IsInt() @Min(0) deduction: number;
  @IsString() @MinLength(5) @MaxLength(500) reason: string;
}
const BOOKING = { path: 'booking', select: 'reference startDate endDate status product', populate: { path: 'product', select: 'name images' } };

@ApiTags('Payments') @ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private service: PaymentsService, @InjectModel(Payment.name) private payments: Model<Payment>) {}

  /** Start a simulated payment. Repeating the call returns the same open payment. */
  @Post() initiate(@CurrentUser() u: UserDocument, @Body() dto: InitiatePaymentDto) { return this.service.initiate(u, dto.booking, dto.purpose); }
  /** Choose how the simulated payment ends. No money moves. */
  @Post(':id/simulate') @HttpCode(200) simulate(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: SimulateDto) { return this.service.confirm(u, id, dto.outcome); }
  @Get('mine') mine(@CurrentUser() u: UserDocument, @Query() q: PageQuery) { return paginate(this.payments, { payer: u._id }, q, { populate: BOOKING }); }
  @Roles(Role.OWNER) @Get('received') received(@CurrentUser() u: UserDocument, @Query() q: PageQuery) {
    return paginate(this.payments, { payee: u._id, status: { $in: [PaymentStatus.SUCCESS, PaymentStatus.REFUNDED, PaymentStatus.PARTIALLY_REFUNDED] } }, q, { populate: BOOKING });
  }
  @Roles(Role.ADMIN) @Get() all(@Query() q: PageQuery, @Query('status') status?: string) {
    const known = Object.values(PaymentStatus).includes(status as PaymentStatus);
    return paginate(this.payments, known ? { status } : {}, q, { populate: [BOOKING, { path: 'payer', select: 'name email' }, { path: 'payee', select: 'name email' }] });
  }
}

@ApiTags('Deposits') @ApiBearerAuth()
@Controller('deposits')
export class DepositsController {
  constructor(
    private service: DepositsService, private audit: AuditService,
    @InjectModel(SecurityDeposit.name) private deposits: Model<SecurityDeposit>, @InjectModel(Booking.name) private bookings: Model<Booking>,
  ) {}
  @Get('mine') mine(@CurrentUser() u: UserDocument, @Query() q: PageQuery, @Query('as') as?: string) {
    return paginate(this.deposits, as === 'owner' ? { owner: u._id } : { renter: u._id }, q, { populate: BOOKING });
  }
  @Roles(Role.ADMIN) @Get() all(@Query() q: PageQuery, @Query('status') status?: string) {
    const known = Object.values(DepositStatus).includes(status as DepositStatus);
    return paginate(this.deposits, known ? { status } : {}, q, { populate: [BOOKING, { path: 'renter', select: 'name' }, { path: 'owner', select: 'name' }] });
  }
  /** Settle a deposit when the two sides have stalled at inspection. Disputes are settled from the dispute. */
  @Roles(Role.ADMIN) @Post(':id/settle') @HttpCode(200)
  async settle(@CurrentUser() admin: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: SettleDto) {
    const d = await this.deposits.findById(id);
    const b = d && (await this.bookings.findById(d.booking));
    if (!d || !b) throw new NotFoundException('Deposit not found');
    if (b.status === BookingStatus.DISPUTED) throw new BadRequestException('Resolve the dispute to settle this deposit');
    if (b.status !== BookingStatus.UNDER_INSPECTION) throw new ConflictException('A deposit can be settled once the item is under inspection');
    await this.service.settleAndComplete(b, dto.deduction, dto.reason, [BookingStatus.UNDER_INSPECTION], admin);
    await this.audit.record(admin, 'DEPOSIT_SETTLED', 'SecurityDeposit', id, { ...dto });
    return this.deposits.findById(id);
  }
}

@Module({
  imports: [AgreementsModule], controllers: [PaymentsController, DepositsController],
  providers: [PaymentsService, DepositsService, { provide: PAYMENT_PROVIDER, useClass: SimulatedPaymentProvider }], exports: [PaymentsService, DepositsService],
})
export class PaymentsModule {}
