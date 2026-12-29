import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, Injectable, Module, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BookingStatus, DepositStatus, DISPUTABLE_STATUSES, DisputeStatus, DisputeType, MediaCategory, ReportPhase, ReportStatus, Role } from '@rently/shared';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsIn, IsInt, IsMongoId, IsOptional, IsString, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { Model } from 'mongoose';
import { CurrentUser, isAdmin, Roles, sameId } from '../../common/auth';
import { IdPipe, makeReference, PageQuery, paginate } from '../../common/http';
import { ConditionReport, Dispute, DisputeDocument, UserDocument } from '../../database/schemas';
import { BookingFlow, bookingLink } from '../bookings/booking-flow.service';
import { AuditService } from '../core/audit.service';
import { NotifyService } from '../core/notify.service';
import { DepositsService } from '../payments/deposits.service';
import { PaymentsModule } from '../payments/payments.module';
import { EvidenceItemDto, EvidenceService, ReportsModule } from '../reports/reports.module';

export class CreateDisputeDto {
  @IsMongoId() booking: string;
  @IsEnum(DisputeType) type: DisputeType;
  @IsString() @MinLength(20, { message: 'Describe what happened in at least 20 characters' }) @MaxLength(3000) description: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => EvidenceItemDto) evidence?: EvidenceItemDto[];
}
export class DisputeEvidenceDto { @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => EvidenceItemDto) evidence: EvidenceItemDto[] }
export class RespondDto { @IsString() @MinLength(10) @MaxLength(3000) response: string }
export class ResolveDto {
  /** resolve settles the deposit and closes the booking. reject returns the booking to where it was. */
  @IsIn(['resolve', 'reject']) outcome: 'resolve' | 'reject';
  @IsString() @MinLength(10) @MaxLength(2000) decision: string;
  /** Rupees from the deposit that go to the owner. The rest returns to the renter. */
  @IsOptional() @IsInt() @Min(0) deduction?: number;
}
export class DisputeStatusDto { @IsIn([DisputeStatus.UNDER_REVIEW, DisputeStatus.WAITING_FOR_RESPONSE]) status: DisputeStatus }

const OPEN = [DisputeStatus.OPEN, DisputeStatus.UNDER_REVIEW, DisputeStatus.WAITING_FOR_RESPONSE];
const FILES = [MediaCategory.CONDITION_BEFORE, MediaCategory.CONDITION_AFTER];
const POP = [
  { path: 'booking', select: 'reference startDate endDate status charges product', populate: { path: 'product', select: 'name images' } },
  { path: 'raisedBy', select: 'name' }, { path: 'against', select: 'name' }, { path: 'decidedBy', select: 'name' },
];

@Injectable()
export class DisputesService {
  constructor(
    @InjectModel(Dispute.name) private disputes: Model<Dispute>, @InjectModel(ConditionReport.name) private reports: Model<ConditionReport>,
    private flow: BookingFlow, private deposits: DepositsService, private evidence: EvidenceService, private audit: AuditService, private notify: NotifyService,
  ) {}

  async create(user: UserDocument, dto: CreateDisputeDto) {
    const { booking: b, party } = await this.flow.forParty(dto.booking, user);
    if (party === 'admin') throw new ForbiddenException('Only the owner or renter can raise a dispute');
    if (!DISPUTABLE_STATUSES.includes(b.status)) throw new ConflictException('A dispute can be raised from handover until the deposit is settled');
    let d: DisputeDocument;
    try {
      d = await this.disputes.create({
        reference: makeReference('DSP'), booking: b._id, raisedBy: user._id, against: party === 'owner' ? b.renter : b.owner, type: dto.type, description: dto.description,
        openKey: String(b._id), history: [{ action: 'RAISED', by: user._id, at: new Date() }],
      });
    } catch (e: any) {
      if (e?.code === 11000) throw new ConflictException('This booking already has an open dispute');
      throw e;
    }
    try {
      if (dto.evidence?.length) await this.evidence.attach(user, b._id, dto.evidence, FILES, { dispute: d._id });
      await this.flow.move(b._id, [b.status], BookingStatus.DISPUTED, user, `Dispute ${d.reference}`, { set: { statusBeforeDispute: b.status } });
    } catch (e) {
      await this.disputes.deleteOne({ _id: d._id });
      throw e;
    }
    await this.deposits.mark(b._id, DepositStatus.DISPUTED);
    if (b.status === BookingStatus.UNDER_INSPECTION && party === 'renter') await this.reports.updateOne({ booking: b._id, phase: ReportPhase.AFTER }, { status: ReportStatus.DISPUTED, respondedAt: new Date() });
    await this.notify.send(d.against, 'DISPUTE_OPENED', 'A dispute was opened', `${user.name} raised a dispute. Add your side so it can be reviewed.`, bookingLink(b._id));
    await this.notify.sendToAdmins('DISPUTE_OPENED', 'New dispute', `${d.reference} needs review.`, `/admin/disputes/${d._id}`);
    return d;
  }

  async get(id: string, user: UserDocument) {
    const d = await this.disputes.findById(id).select('-openKey').populate(POP).populate('history.by', 'name').lean<any>();
    if (!d) throw new NotFoundException('Dispute not found');
    if (!isAdmin(user) && ![d.raisedBy, d.against].some((p) => sameId(p, user))) throw new ForbiddenException('You are not part of this dispute');
    const evidence = await this.evidence.page({ booking: d.booking._id }, { page: 1, limit: 100 });
    return { ...d, evidence: evidence.items };
  }

  async addEvidence(user: UserDocument, id: string, items: EvidenceItemDto[]) {
    const d = await this.openDispute(id);
    if (![d.raisedBy, d.against].some((p) => sameId(p, user))) throw new ForbiddenException('You are not part of this dispute');
    await this.evidence.attach(user, d.booking, items, FILES, { dispute: d._id });
    await this.disputes.updateOne({ _id: id }, { $push: { history: { action: 'EVIDENCE_ADDED', by: user._id, at: new Date(), note: `${items.length} file(s)` } } });
    return this.get(id, user);
  }

  async respond(user: UserDocument, id: string, response: string) {
    const d = await this.openDispute(id);
    if (!sameId(d.against, user)) throw new ForbiddenException('Only the other party can respond');
    const r = await this.disputes.updateOne(
      { _id: id, status: { $in: OPEN }, response: { $exists: false } },
      { $set: { response, respondedAt: new Date(), status: DisputeStatus.UNDER_REVIEW }, $push: { history: { action: 'RESPONDED', by: user._id, at: new Date() } } },
    );
    if (!r.modifiedCount) throw new ConflictException('A response was already sent. Add evidence if you have more to share.');
    await this.notify.send(d.raisedBy, 'DISPUTE_UPDATED', 'The other party responded', `${d.reference} is now under review.`, bookingLink(d.booking));
    await this.notify.sendToAdmins('DISPUTE_UPDATED', 'Dispute ready for review', `${d.reference} has a response.`, `/admin/disputes/${id}`);
    return this.get(id, user);
  }

  async setStatus(admin: UserDocument, id: string, status: DisputeStatus) {
    const d = await this.disputes.findOneAndUpdate({ _id: id, status: { $in: OPEN } }, { $set: { status }, $push: { history: { action: status, by: admin._id, at: new Date() } } }, { new: true });
    if (!d) throw new ConflictException('This dispute is no longer open');
    await this.audit.record(admin, 'DISPUTE_STATUS', 'Dispute', id, { status });
    if (status === DisputeStatus.WAITING_FOR_RESPONSE) await this.notify.send(d.against, 'DISPUTE_UPDATED', 'Your response is needed', `Please respond to ${d.reference}.`, bookingLink(d.booking));
    return this.get(id, admin);
  }

  async resolve(admin: UserDocument, id: string, dto: ResolveDto) {
    const d = await this.openDispute(id);
    const { booking: b } = await this.flow.forParty(d.booking, admin);
    const deduction = dto.deduction ?? 0;
    const resolved = dto.outcome === 'resolve';
    if (resolved && deduction > b.charges.deposit) throw new BadRequestException(`The deduction cannot be more than the deposit of ₹${b.charges.deposit}`);
    const status = resolved ? DisputeStatus.RESOLVED : DisputeStatus.REJECTED;
    // Closing the dispute first means two administrators cannot both settle the deposit.
    const closed = await this.disputes.findOneAndUpdate(
      { _id: id, status: { $in: OPEN } },
      { $set: { status, decision: dto.decision, ...(resolved && { deduction }), decidedBy: admin._id, decidedAt: new Date() }, $unset: { openKey: 1 }, $push: { history: { action: status, by: admin._id, at: new Date(), note: dto.decision } } },
    );
    if (!closed) throw new ConflictException('This dispute was already decided');
    if (resolved) await this.deposits.settleAndComplete(b, deduction, dto.decision, [BookingStatus.DISPUTED], admin);
    else await this.restore(b, admin, 'Dispute not upheld');
    await this.audit.record(admin, `DISPUTE_${status}`, 'Dispute', id, { deduction: resolved ? deduction : undefined, decision: dto.decision });
    for (const u of [d.raisedBy, d.against]) await this.notify.send(u, 'DISPUTE_RESOLVED', resolved ? 'Dispute resolved' : 'Dispute not upheld', dto.decision, bookingLink(d.booking));
    return this.get(id, admin);
  }

  /** The person who raised it can withdraw. An administrator can file away a decided one. */
  async close(user: UserDocument, id: string) {
    const d = await this.disputes.findById(id);
    if (!d) throw new NotFoundException('Dispute not found');
    const admin = isAdmin(user);
    if (!admin && !sameId(d.raisedBy, user)) throw new ForbiddenException('Only the person who raised this dispute can withdraw it');
    const from = admin ? [DisputeStatus.RESOLVED, DisputeStatus.REJECTED] : OPEN;
    const r = await this.disputes.findOneAndUpdate({ _id: id, status: { $in: from } }, { $set: { status: DisputeStatus.CLOSED }, $unset: { openKey: 1 }, $push: { history: { action: admin ? 'CLOSED' : 'WITHDRAWN', by: user._id, at: new Date() } } });
    if (!r) throw new ConflictException(admin ? 'Decide this dispute before closing it' : 'This dispute has already been decided');
    if (admin) await this.audit.record(user, 'DISPUTE_CLOSED', 'Dispute', id);
    else {
      const { booking } = await this.flow.forParty(d.booking, user);
      await this.restore(booking, user, 'Dispute withdrawn');
      await this.notify.send(d.against, 'DISPUTE_RESOLVED', 'Dispute withdrawn', `${d.reference} was withdrawn.`, bookingLink(d.booking));
    }
    return this.get(id, user);
  }

  private async restore(b: any, by: UserDocument, note: string) {
    const back = b.statusBeforeDispute as BookingStatus;
    await this.flow.move(b._id, [BookingStatus.DISPUTED], back, by, note, { unset: { statusBeforeDispute: 1 } });
    const inspecting = back === BookingStatus.UNDER_INSPECTION;
    await this.deposits.mark(b._id, inspecting ? DepositStatus.RELEASE_PENDING : DepositStatus.HELD_SIMULATED);
    if (inspecting) await this.reports.updateOne({ booking: b._id, phase: ReportPhase.AFTER }, { status: ReportStatus.SUBMITTED });
  }
  private async openDispute(id: string) {
    const d = await this.disputes.findById(id);
    if (!d) throw new NotFoundException('Dispute not found');
    if (!OPEN.includes(d.status)) throw new ConflictException('This dispute is already closed');
    return d;
  }
}

@ApiTags('Disputes') @ApiBearerAuth()
@Controller('disputes')
export class DisputesController {
  constructor(private service: DisputesService, @InjectModel(Dispute.name) private model: Model<Dispute>) {}
  @Post() create(@CurrentUser() u: UserDocument, @Body() dto: CreateDisputeDto) { return this.service.create(u, dto); }
  @Get('mine') mine(@CurrentUser() u: UserDocument, @Query() q: PageQuery) { return paginate(this.model, { $or: [{ raisedBy: u._id }, { against: u._id }] }, q, { populate: POP, select: '-openKey' }); }
  @Roles(Role.ADMIN) @Get() all(@Query() q: PageQuery, @Query('status') s?: string) { return paginate(this.model, s && s in DisputeStatus ? { status: s } : {}, q, { populate: POP, select: '-openKey' }); }
  @Get(':id') get(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string) { return this.service.get(id, u); }
  @Post(':id/evidence') evidence(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: DisputeEvidenceDto) { return this.service.addEvidence(u, id, dto.evidence); }
  @Post(':id/respond') @HttpCode(200) respond(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: RespondDto) { return this.service.respond(u, id, dto.response); }
  @Post(':id/close') @HttpCode(200) close(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string) { return this.service.close(u, id); }
  @Roles(Role.ADMIN) @Post(':id/status') @HttpCode(200) status(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: DisputeStatusDto) { return this.service.setStatus(u, id, dto.status); }
  @Roles(Role.ADMIN) @Post(':id/resolve') @HttpCode(200) resolve(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: ResolveDto) { return this.service.resolve(u, id, dto); }
}

@Module({ imports: [PaymentsModule, ReportsModule], controllers: [DisputesController], providers: [DisputesService] })
export class DisputesModule {}
