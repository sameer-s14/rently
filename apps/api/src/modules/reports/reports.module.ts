import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, Injectable, Module, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { addDays, BookingStatus, daysBetween, DepositStatus, EvidenceCategory, MediaCategory, ReportPhase, ReportStatus, Role, today } from '@rently/shared';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsInt, IsMongoId, IsOptional, IsString, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { Model } from 'mongoose';
import { CurrentUser, Roles } from '../../common/auth';
import { IdPipe, PageQuery, paginate } from '../../common/http';
import { Booking, ConditionReport, Evidence, Product, UserDocument } from '../../database/schemas';
import { BookingFlow, bookingLink } from '../bookings/booking-flow.service';
import { NotifyService } from '../core/notify.service';
import { MediaService } from '../media/media.service';
import { DepositsService } from '../payments/deposits.service';
import { PaymentsModule } from '../payments/payments.module';

export class EvidenceItemDto {
  /** Id returned by the media upload */
  @IsMongoId() media: string;
  @IsEnum(EvidenceCategory) category: EvidenceCategory;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
}
export class SubmitReportDto {
  @IsEnum(ReportPhase) phase: ReportPhase;
  @IsString() @MinLength(5) @MaxLength(2000) notes: string;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) existingDefects?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) accessories?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) missingAccessories?: string[];
  /** Never shown to the renter */
  @IsOptional() @IsString() @MaxLength(80) serialNumber?: string;
  @IsOptional() @IsString() @MaxLength(2000) damageNotes?: string;
  /** Repair or replacement cost to take from the deposit. Late fees are added automatically. */
  @IsOptional() @IsInt() @Min(0) proposedDeduction?: number;
  @IsArray() @ArrayMinSize(1, { message: 'Add at least one photo or video' }) @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => EvidenceItemDto) evidence: EvidenceItemDto[];
}
export class AcknowledgeDto { @IsOptional() @IsString() @MaxLength(1000) note?: string }

const S = BookingStatus;
export const lateDays = (endDate: string, returnedAt?: Date) => Math.max(0, daysBetween(endDate, today(returnedAt ?? new Date())));

@Injectable()
export class EvidenceService {
  constructor(@InjectModel(Evidence.name) private evidence: Model<Evidence>, private media: MediaService) {}

  /** Turns uploads into permanent evidence, with a fingerprint of the original file. */
  async attach(user: UserDocument, booking: any, items: EvidenceItemDto[], categories: MediaCategory[], links: { report?: any; dispute?: any }) {
    const files = await this.media.claim(items.map((i) => i.media), user, categories, { booking });
    await this.evidence.insertMany(items.map((i) => {
      const f = files.find((x) => String(x._id) === i.media)!;
      return { booking, uploadedBy: user._id, media: f._id, category: i.category, description: i.description, original: { sha256: f.sha256, originalName: f.originalName, bytes: f.bytes, format: f.format }, ...links };
    }));
  }
  async page(filter: object, q: PageQuery) {
    const r = await paginate(this.evidence, filter, q, { populate: [{ path: 'media' }, { path: 'uploadedBy', select: 'name' }, { path: 'booking', select: 'reference status product', populate: { path: 'product', select: 'name' } }] });
    return { ...r, items: r.items.map((e) => ({ ...e, media: this.media.view(e.media) })) };
  }
}

@Injectable()
export class ReportsService {
  constructor(
    @InjectModel(ConditionReport.name) private reports: Model<ConditionReport>, @InjectModel(Product.name) private products: Model<Product>,
    private flow: BookingFlow, private evidence: EvidenceService, private deposits: DepositsService, private notify: NotifyService,
  ) {}

  async submit(user: UserDocument, bookingId: string, dto: SubmitReportDto) {
    const { booking: b } = await this.flow.forParty(bookingId, user, 'owner');
    const before = dto.phase === ReportPhase.BEFORE;
    if (before && b.status !== S.READY_FOR_HANDOVER) throw new ConflictException('The handover report is recorded after payment and signing, before the rental starts');
    if (!before && b.status !== S.RETURN_REQUESTED) throw new ConflictException('The return report is recorded once the renter starts the return');
    if (await this.reports.exists({ booking: b._id, phase: dto.phase })) throw new ConflictException('This report has already been submitted');
    const damage = before ? 0 : dto.proposedDeduction ?? 0;
    if (damage && !dto.damageNotes?.trim() && !dto.missingAccessories?.length) throw new BadRequestException('Describe the damage or missing items behind the deduction');
    if (damage > b.charges.deposit) throw new BadRequestException('The deduction cannot be more than the security deposit');
    const lateFee = before ? 0 : lateDays(b.endDate, b.returnedAt) * b.lateFeePerDay;
    const serialNumber = before ? dto.serialNumber || (await this.products.findById(b.product).select('+serialNumber'))?.serialNumber : undefined;

    const report = new this.reports({
      booking: b._id, phase: dto.phase, submittedBy: user._id, notes: dto.notes, existingDefects: dto.existingDefects, accessories: dto.accessories,
      missingAccessories: before ? [] : dto.missingAccessories, damageNotes: before ? undefined : dto.damageNotes, serialNumber, proposedDeduction: damage, lateFee,
    });
    // Evidence first: if a file is rejected there must be no report without proof.
    await this.evidence.attach(user, b._id, dto.evidence, [before ? MediaCategory.CONDITION_BEFORE : MediaCategory.CONDITION_AFTER], { report: report._id });
    await report.save();
    if (!before) {
      await this.flow.move(b._id, [S.RETURN_REQUESTED], S.UNDER_INSPECTION, user, 'Return inspection submitted');
      await this.deposits.mark(b._id, DepositStatus.RELEASE_PENDING);
    }
    await this.notify.send(b.renter, before ? 'HANDOVER_REPORT' : 'RETURN_INSPECTION', before ? 'Check the handover report' : 'Return inspected',
      before ? 'Confirm the condition of the item to start your rental.' : 'Accept the inspection to settle your deposit, or dispute it.', bookingLink(b._id));
    return { id: report._id };
  }

  /** The renter agrees. Before handover this starts the rental; after return it settles the deposit. */
  async acknowledge(user: UserDocument, bookingId: string, phase: ReportPhase, note?: string) {
    const { booking: b } = await this.flow.forParty(bookingId, user, 'renter');
    const r = await this.reports.findOne({ booking: b._id, phase });
    if (!r) throw new NotFoundException('The owner has not submitted this report yet');
    if (phase === ReportPhase.BEFORE) {
      if (today() < addDays(b.startDate, -1)) throw new ConflictException('Handover opens the day before the rental starts');
      await this.flow.move(b._id, [S.READY_FOR_HANDOVER], S.ACTIVE, user, 'Handover confirmed by renter', { set: { handedOverAt: new Date() } });
      await this.notify.send(b.owner, 'HANDOVER_CONFIRMED', 'Rental started', `${user.name} confirmed the handover.`, bookingLink(b._id));
    } else {
      const deduction = Math.min(b.charges.deposit, r.proposedDeduction + r.lateFee);
      const why = [r.lateFee && `Late return fee ₹${r.lateFee}`, r.proposedDeduction && `Damage or missing items ₹${r.proposedDeduction}`].filter(Boolean).join('. ') || 'Returned in good condition';
      await this.deposits.settleAndComplete(b, deduction, why, [S.UNDER_INSPECTION], user);
    }
    await this.reports.updateOne({ _id: r._id }, { status: ReportStatus.ACCEPTED, responseNote: note, respondedAt: new Date() });
    return { ok: true };
  }
}

@ApiTags('Condition Reports') @ApiBearerAuth()
@Controller('condition-reports')
export class ReportsController {
  constructor(private service: ReportsService) {}
  /** Owner records the item's condition before handover or after return. */
  @Post(':bookingId') submit(@CurrentUser() u: UserDocument, @Param('bookingId', IdPipe) id: string, @Body() dto: SubmitReportDto) { return this.service.submit(u, id, dto); }
  @Post(':bookingId/before/acknowledge') @HttpCode(200) before(@CurrentUser() u: UserDocument, @Param('bookingId', IdPipe) id: string, @Body() dto: AcknowledgeDto) { return this.service.acknowledge(u, id, ReportPhase.BEFORE, dto.note); }
  @Post(':bookingId/after/acknowledge') @HttpCode(200) after(@CurrentUser() u: UserDocument, @Param('bookingId', IdPipe) id: string, @Body() dto: AcknowledgeDto) { return this.service.acknowledge(u, id, ReportPhase.AFTER, dto.note); }
}

@ApiTags('Evidence') @ApiBearerAuth()
@Controller('evidence')
export class EvidenceController {
  constructor(private service: EvidenceService, @InjectModel(Booking.name) private bookings: Model<Booking>) {}
  /** Evidence on every booking you are part of. Read-only by design. */
  @Get('mine') async mine(@CurrentUser() u: UserDocument, @Query() q: PageQuery) {
    const ids = await this.bookings.distinct('_id', { $or: [{ owner: u._id }, { renter: u._id }] });
    return this.service.page({ booking: { $in: ids } }, q);
  }
  @Roles(Role.ADMIN) @Get() all(@Query() q: PageQuery) { return this.service.page({}, q); }
}

@Module({ imports: [PaymentsModule], controllers: [ReportsController, EvidenceController], providers: [ReportsService, EvidenceService], exports: [EvidenceService] })
export class ReportsModule {}
