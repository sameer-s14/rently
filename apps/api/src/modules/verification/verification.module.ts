import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, Injectable, Module, NotFoundException, Param, Post } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ID_DOCUMENT_TYPES, KycLevel, KycStatus, MediaCategory, Role, today } from '@rently/shared';
import { IsBoolean, IsEnum, IsIn, IsMongoId, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Model } from 'mongoose';
import { CurrentUser, Roles } from '../../common/auth';
import { IdPipe, IsDay } from '../../common/http';
import { User, UserDocument, UserVerification } from '../../database/schemas';
import { AuditService } from '../core/audit.service';
import { NotifyService } from '../core/notify.service';
import { MediaService } from '../media/media.service';
import { effectiveKyc } from '../users/user.view';

export class SubmitKycDto {
  @IsString() @MinLength(2) @MaxLength(80) fullName: string;
  /** @example 1995-04-23 */
  @IsDay() dateOfBirth: string;
  @IsString() @MinLength(10) @MaxLength(300) address: string;
  @IsIn(ID_DOCUMENT_TYPES as unknown as string[]) documentType: string;
  @IsMongoId() document: string;
  @IsMongoId() selfie: string;
  @IsOptional() @IsEnum(KycLevel) level?: KycLevel;
  /** Required when level is ENHANCED */
  @IsOptional() @IsMongoId() addressProof?: string;
}
export class ReviewKycDto {
  @IsBoolean() approve: boolean;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

const FILES = ['document', 'selfie', 'addressProof'];

@Injectable()
export class VerificationService {
  constructor(
    @InjectModel(UserVerification.name) private items: Model<UserVerification>, @InjectModel(User.name) private users: Model<User>,
    private media: MediaService, private audit: AuditService, private notify: NotifyService,
  ) {}

  async mine(user: UserDocument) {
    const history = await this.items.find({ user: user._id }).sort({ createdAt: -1 }).select('-document -selfie -addressProof').lean();
    return { status: effectiveKyc(user), level: user.kycLevel, expiresAt: user.kycExpiresAt, history };
  }

  async submit(user: UserDocument, dto: SubmitKycDto) {
    const level = dto.level ?? KycLevel.STANDARD;
    if (!user.emailVerified) throw new BadRequestException('Verify your email before submitting identity details');
    if (dto.dateOfBirth > `${Number(today().slice(0, 4)) - 18}${today().slice(4)}`) throw new BadRequestException('You must be at least 18 years old');
    if (level === KycLevel.ENHANCED && !dto.addressProof) throw new BadRequestException('Enhanced verification needs a proof of address');
    if (effectiveKyc(user) === KycStatus.VERIFIED && (user.kycLevel === KycLevel.ENHANCED || level === KycLevel.STANDARD)) throw new ConflictException('You are already verified at this level');
    if (await this.items.exists({ user: user._id, status: KycStatus.PENDING })) throw new ConflictException('Your verification is already being reviewed');
    await this.media.claim([dto.document, dto.selfie, ...(dto.addressProof ? [dto.addressProof] : [])], user, [MediaCategory.KYC]);
    const v = await this.items.create({ ...dto, level, user: user._id });
    // Someone upgrading keeps their existing verified status while the review runs.
    if (effectiveKyc(user) !== KycStatus.VERIFIED) await this.users.updateOne({ _id: user._id }, { kycStatus: KycStatus.PENDING });
    await this.notify.sendToAdmins('KYC_SUBMITTED', 'Identity check waiting', `${user.name} submitted identity details for review.`, '/admin/kyc');
    return { id: v._id, status: v.status };
  }

  async list() {
    const rows = await this.items.find().populate('user', 'name email avatarUrl').populate(FILES).sort({ createdAt: -1 }).limit(100).lean<any[]>();
    return rows.map((r) => ({ ...r, ...Object.fromEntries(FILES.map((f) => [f, r[f] ? this.media.view(r[f]) : undefined])) }));
  }

  async review(admin: UserDocument, id: string, dto: ReviewKycDto) {
    if (!dto.approve && !dto.reason?.trim()) throw new BadRequestException('Give a reason so the user knows what to fix');
    const status = dto.approve ? KycStatus.VERIFIED : KycStatus.REJECTED;
    const expiresAt = dto.approve ? new Date(Date.now() + 365 * 86_400_000) : undefined;
    const v = await this.items.findOneAndUpdate(
      { _id: id, status: KycStatus.PENDING }, { status, rejectionReason: dto.approve ? undefined : dto.reason, reviewedBy: admin._id, reviewedAt: new Date(), expiresAt }, { new: true },
    );
    if (!v) throw (await this.items.exists({ _id: id })) ? new ConflictException('This verification was already reviewed') : new NotFoundException('Verification not found');
    const user = await this.users.findById(v.user);
    if (dto.approve) await this.users.updateOne({ _id: v.user }, { kycStatus: status, kycLevel: v.level, kycExpiresAt: expiresAt });
    else if (user && effectiveKyc(user) !== KycStatus.VERIFIED) await this.users.updateOne({ _id: v.user }, { kycStatus: status });
    await this.audit.record(admin, dto.approve ? 'KYC_APPROVED' : 'KYC_REJECTED', 'UserVerification', id, { user: String(v.user), reason: dto.reason });
    await this.notify.send(v.user, 'KYC_REVIEWED', dto.approve ? 'You are verified' : 'Verification needs attention',
      dto.approve ? 'Your demo identity check is approved. You can now book and list products.' : `We could not approve your details: ${dto.reason}`, user?.roles.includes(Role.OWNER) ? '/owner/profile/kyc' : '/dashboard/kyc');
    return { id, status };
  }
}

@ApiTags('Verification') @ApiBearerAuth()
@Controller('verification')
export class VerificationController {
  constructor(private service: VerificationService) {}
  @Get('me') mine(@CurrentUser() user: UserDocument) { return this.service.mine(user); }
  /** Submit demo identity details. Never upload a real identity document. */
  @Post() submit(@CurrentUser() user: UserDocument, @Body() dto: SubmitKycDto) { return this.service.submit(user, dto); }
  @Roles(Role.ADMIN) @Get() list() { return this.service.list(); }
  @Roles(Role.ADMIN) @Post(':id/review') @HttpCode(200)
  review(@CurrentUser() admin: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: ReviewKycDto) { return this.service.review(admin, id, dto); }
}

@Module({ controllers: [VerificationController], providers: [VerificationService] })
export class VerificationModule {}
