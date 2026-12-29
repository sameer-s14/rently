import { Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, Injectable, Module, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BookingStatus, Role } from '@rently/shared';
import { IsBoolean, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Model, Types } from 'mongoose';
import { CurrentUser, Public, Roles } from '../../common/auth';
import { IdPipe, PageQuery, paginate } from '../../common/http';
import { Product, Review, User, UserDocument } from '../../database/schemas';
import { BookingFlow, bookingLink } from '../bookings/booking-flow.service';
import { AuditService } from '../core/audit.service';
import { NotifyService } from '../core/notify.service';

export class CreateReviewDto {
  @IsMongoId() booking: string;
  /** Only used when a renter reviews */
  @IsOptional() @IsInt() @Min(1) @Max(5) productRating?: number;
  @IsInt() @Min(1) @Max(5) communicationRating: number;
  @IsInt() @Min(1) @Max(5) timelinessRating: number;
  @IsString() @MinLength(10) @MaxLength(2000) comment: string;
}
export class ReportDto { @IsString() @MinLength(3) @MaxLength(500) reason: string }
export class ModerateDto { @IsBoolean() hidden: boolean }

const round = (n?: number) => Math.round((n ?? 0) * 10) / 10;
const POP = [{ path: 'author', select: 'name avatarUrl' }, { path: 'subject', select: 'name' }, { path: 'product', select: 'name images' }];

@Injectable()
export class ReviewsService {
  constructor(
    @InjectModel(Review.name) private reviews: Model<Review>, @InjectModel(Product.name) private products: Model<Product>, @InjectModel(User.name) private users: Model<User>,
    private flow: BookingFlow, private notify: NotifyService, private audit: AuditService,
  ) {}

  async create(user: UserDocument, dto: CreateReviewDto) {
    const { booking: b, party } = await this.flow.forParty(dto.booking, user);
    if (party === 'admin') throw new ForbiddenException('Only the owner or renter can review');
    if (b.status !== BookingStatus.COMPLETED) throw new ConflictException('You can review once the booking is completed');
    const byRenter = party === 'renter';
    if (byRenter && !dto.productRating) throw new ConflictException('Rate the product as well');
    const scores = [dto.communicationRating, dto.timelinessRating, ...(byRenter ? [dto.productRating!] : [])];
    if (await this.reviews.exists({ booking: b._id, author: user._id })) throw new ConflictException('You have already reviewed this booking');
    const r = await this.reviews.create({
      booking: b._id, product: b.product, author: user._id, subject: byRenter ? b.owner : b.renter, subjectRole: byRenter ? 'OWNER' : 'RENTER', productRating: byRenter ? dto.productRating : undefined,
      communicationRating: dto.communicationRating, timelinessRating: dto.timelinessRating, overall: round(scores.reduce((a, c) => a + c, 0) / scores.length), comment: dto.comment,
    });
    await this.recalculate(r);
    await this.notify.send(r.subject, 'NEW_REVIEW', 'You have a new review', `${user.name} reviewed your booking.`, bookingLink(b._id));
    return r;
  }

  async recalculate(r: { product: any; subject: any; subjectRole: string }) {
    const [p] = await this.reviews.aggregate([{ $match: { product: new Types.ObjectId(String(r.product)), subjectRole: 'OWNER', hidden: false } }, { $group: { _id: null, avg: { $avg: '$productRating' }, n: { $sum: 1 } } }]);
    await this.products.updateOne({ _id: r.product }, { ratingAvg: round(p?.avg), ratingCount: p?.n ?? 0 });
    const [u] = await this.reviews.aggregate([{ $match: { subject: new Types.ObjectId(String(r.subject)), subjectRole: r.subjectRole, hidden: false } }, { $group: { _id: null, avg: { $avg: '$overall' }, n: { $sum: 1 } } }]);
    await this.users.updateOne({ _id: r.subject }, r.subjectRole === 'OWNER' ? { ownerRating: round(u?.avg), ownerRatingCount: u?.n ?? 0 } : { renterRating: round(u?.avg), renterRatingCount: u?.n ?? 0 });
  }

  async report(id: string, reason: string) {
    const r = await this.reviews.findOneAndUpdate({ _id: id, hidden: false }, { reported: true, reportReason: reason });
    if (!r) throw new NotFoundException('Review not found');
    await this.notify.sendToAdmins('REVIEW_REPORTED', 'Review reported', reason, '/admin/reviews');
    return { ok: true };
  }

  async moderate(admin: UserDocument, id: string, hidden: boolean) {
    const r = await this.reviews.findByIdAndUpdate(id, { hidden, reported: false }, { new: true });
    if (!r) throw new NotFoundException('Review not found');
    await this.recalculate(r);
    await this.audit.record(admin, hidden ? 'REVIEW_HIDDEN' : 'REVIEW_KEPT', 'Review', id);
    return r;
  }
}

@ApiTags('Reviews')
@Controller('reviews')
export class ReviewsController {
  constructor(private service: ReviewsService, @InjectModel(Review.name) private model: Model<Review>) {}
  @Public() @Get('product/:id') product(@Param('id', IdPipe) id: string, @Query() q: PageQuery) {
    return paginate(this.model, { product: id, subjectRole: 'OWNER', hidden: false }, q, { populate: POP, select: '-reported -reportReason' });
  }
  /** Recent high-rated reviews for the homepage. */
  @Public() @Get('featured') featured() { return this.model.find({ subjectRole: 'OWNER', hidden: false, overall: { $gte: 4 } }).sort({ overall: -1, createdAt: -1 }).limit(6).populate(POP).select('-reported -reportReason').lean(); }
  @ApiBearerAuth() @Get('mine') async mine(@CurrentUser() u: UserDocument) {
    const [written, received] = await Promise.all([
      this.model.find({ author: u._id }).sort({ createdAt: -1 }).limit(50).populate(POP).lean(), this.model.find({ subject: u._id, hidden: false }).sort({ createdAt: -1 }).limit(50).populate(POP).lean(),
    ]);
    return { written, received };
  }
  @ApiBearerAuth() @Roles(Role.ADMIN) @Get() all(@Query() q: PageQuery, @Query('reported') reported?: string) { return paginate(this.model, reported === 'true' ? { reported: true } : {}, q, { populate: POP }); }
  @ApiBearerAuth() @Post() create(@CurrentUser() u: UserDocument, @Body() dto: CreateReviewDto) { return this.service.create(u, dto); }
  @ApiBearerAuth() @Post(':id/report') @HttpCode(200) report(@Param('id', IdPipe) id: string, @Body() dto: ReportDto) { return this.service.report(id, dto.reason); }
  @ApiBearerAuth() @Roles(Role.ADMIN) @Post(':id/moderate') @HttpCode(200) moderate(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: ModerateDto) { return this.service.moderate(u, id, dto.hidden); }
}

@Module({ controllers: [ReviewsController], providers: [ReviewsService] })
export class ReviewsModule {}
