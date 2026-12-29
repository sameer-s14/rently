import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { addDays, BookingStatus, DATE_HOLDING_STATUSES, eachDay, KycStatus, MediaCategory, ProductStatus, today } from '@rently/shared';
import { Model } from 'mongoose';
import { isAdmin, sameId } from '../../common/auth';
import { escapeRegex, paginate } from '../../common/http';
import { Booking, Category, Product, ProductDocument, UserDocument } from '../../database/schemas';
import { AuditService } from '../core/audit.service';
import { NotifyService } from '../core/notify.service';
import { MediaService } from '../media/media.service';
import { effectiveKyc, PUBLIC_USER } from '../users/user.view';
import { AvailabilityService } from './availability.service';
import type { BlockDatesDto, BrowseQuery, CreateProductDto, ProductDecisionDto, UpdateProductDto } from './catalog.dto';

const LIVE = { status: ProductStatus.APPROVED, deletedAt: null };
const CARD = [{ path: 'category', select: 'name slug' }, { path: 'owner', select: 'name avatarUrl ownerRating ownerRatingCount kycStatus' }];
const SORTS: Record<string, any> = {
  newest: { createdAt: -1, _id: -1 }, price_asc: { 'rates.daily': 1, _id: 1 }, price_desc: { 'rates.daily': -1, _id: 1 }, rating: { ratingAvg: -1, ratingCount: -1, _id: 1 }, popular: { rentalCount: -1, _id: 1 },
};
/** Changing what the item is sends it back to review. Prices and logistics do not. */
const REVIEWED_FIELDS = ['name', 'description', 'category', 'brand', 'model', 'condition', 'images', 'video'];

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name) private products: Model<Product>, @InjectModel(Category.name) private categories: Model<Category>,
    @InjectModel(Booking.name) private bookings: Model<Booking>, private availability: AvailabilityService,
    private media: MediaService, private audit: AuditService, private notify: NotifyService,
  ) {}

  async browse(q: BrowseQuery) {
    const filter: any = { ...LIVE };
    if (q.q?.trim()) {
      // Every word must match somewhere, so "sony camera" finds a Sony in Cameras.
      filter.$and = [];
      for (const word of q.q.trim().split(/\s+/).slice(0, 6)) {
        const re = new RegExp(escapeRegex(word), 'i');
        const cats = await this.categories.find({ name: re }).distinct('_id');
        filter.$and.push({ $or: [{ name: re }, { brand: re }, { model: re }, { description: re }, { city: re }, { category: { $in: cats } }] });
      }
    }
    if (q.category) filter.category = (await this.categories.findOne({ slug: q.category }).select('_id').lean())?._id ?? null;
    if (q.city) filter.city = new RegExp(`^${escapeRegex(q.city.trim())}`, 'i');
    if (q.minPrice != null || q.maxPrice != null) filter['rates.daily'] = { ...(q.minPrice != null && { $gte: q.minPrice }), ...(q.maxPrice != null && { $lte: q.maxPrice }) };
    if (q.condition?.length) filter.condition = { $in: q.condition };
    if (q.minRating) filter.ratingAvg = { $gte: q.minRating };
    if (q.from && q.to) {
      if (q.to < q.from) throw new BadRequestException('The end date must be after the start date');
      filter._id = { $nin: await this.availability.productsBusyBetween(q.from, q.to) };
    }
    const page = await paginate(this.products, filter, { page: q.page, limit: q.limit ?? 12 }, { sort: SORTS[q.sort ?? 'newest'], populate: CARD });
    const busyToday = new Set((await this.availability.productsBusyBetween(today(), today())).map(String));
    page.items = page.items.map((p) => ({ ...p, availableToday: !busyToday.has(String(p._id)) }));
    return page;
  }

  async facets() {
    const [cities, price] = await Promise.all([
      this.products.distinct('city', LIVE), this.products.aggregate([{ $match: LIVE }, { $group: { _id: null, max: { $max: '$rates.daily' } } }]),
    ]);
    return { cities: cities.sort(), maxPrice: price[0]?.max ?? 0 };
  }

  async listCategories(all = false) {
    const [cats, counts] = await Promise.all([
      this.categories.find(all ? {} : { active: true }).sort({ order: 1, name: 1 }).lean(),
      this.products.aggregate([{ $match: LIVE }, { $group: { _id: '$category', n: { $sum: 1 } } }]),
    ]);
    const n = new Map(counts.map((c) => [String(c._id), c.n]));
    return cats.map((c) => ({ ...c, productCount: n.get(String(c._id)) ?? 0 }));
  }

  /** Public detail. Owners and admins may also open listings that are not live. */
  async detail(id: string, viewer?: UserDocument) {
    const p = await this.products.findOne({ _id: id, deletedAt: null }).populate('category', 'name slug').populate('owner', PUBLIC_USER).lean<any>();
    if (!p || (p.status !== ProductStatus.APPROVED && !sameId(p.owner, viewer) && !isAdmin(viewer))) throw new NotFoundException('This product is not available');
    const [unavailableDates, related] = await Promise.all([
      this.availability.unavailable(p._id), this.products.find({ ...LIVE, category: p.category._id, _id: { $ne: p._id } }).sort({ ratingAvg: -1, _id: 1 }).limit(4).populate(CARD).lean(),
    ]);
    return { ...p, unavailableDates, related };
  }

  async create(user: UserDocument, dto: CreateProductDto) {
    this.check(dto);
    await this.checkCategory(dto.category);
    const p = new this.products({ ...this.clean(dto), images: [], video: undefined, owner: user._id });
    p.images = await this.resolveMedia(user, p, dto.images, [], MediaCategory.PRODUCT_IMAGE);
    if (dto.video) [p.video] = await this.resolveMedia(user, p, [dto.video], [], MediaCategory.PRODUCT_VIDEO);
    await p.save();
    return this.editable(String(p._id), user);
  }

  async update(user: UserDocument, id: string, dto: UpdateProductDto) {
    const p = await this.owned(id, user);
    if (p.status === ProductStatus.SUSPENDED) throw new ForbiddenException('This listing is suspended. Contact support to have it reviewed.');
    this.check({ ...p.toObject(), ...dto } as any);
    if (dto.category) await this.checkCategory(dto.category);
    const before = this.fingerprint(p);
    p.set(this.clean(dto));
    if (dto.images) p.images = await this.resolveMedia(user, p, dto.images, p.images, MediaCategory.PRODUCT_IMAGE);
    if (dto.video !== undefined) p.video = dto.video ? (await this.resolveMedia(user, p, [dto.video], p.video ? [p.video] : [], MediaCategory.PRODUCT_VIDEO))[0] : undefined;
    const wasLive = [ProductStatus.APPROVED, ProductStatus.UNAVAILABLE].includes(p.status);
    if (wasLive && !p.images.length) throw new BadRequestException('Add at least one photo');
    if (wasLive && this.fingerprint(p) !== before) {
      p.status = ProductStatus.PENDING_APPROVAL;
      await this.notify.sendToAdmins('LISTING_SUBMITTED', 'Listing changed', `${p.name} was edited and needs another review.`, '/admin/products');
    }
    await p.save();
    return this.editable(id, user);
  }

  async submit(user: UserDocument, id: string) {
    const p = await this.owned(id, user);
    if (effectiveKyc(user) !== KycStatus.VERIFIED) throw new ForbiddenException({ message: 'Verify your identity before publishing a listing', code: 'KYC_REQUIRED' });
    if (!p.images.length) throw new BadRequestException('Add at least one photo before submitting');
    await this.move(id, [ProductStatus.DRAFT, ProductStatus.REJECTED], { status: ProductStatus.PENDING_APPROVAL, $unset: { rejectionReason: 1 } });
    await this.notify.sendToAdmins('LISTING_SUBMITTED', 'Listing waiting for approval', `${user.name} submitted ${p.name}.`, '/admin/products');
    return { id, status: ProductStatus.PENDING_APPROVAL };
  }

  async setPaused(user: UserDocument, id: string, paused: boolean) {
    await this.owned(id, user);
    const [from, to] = paused ? [ProductStatus.APPROVED, ProductStatus.UNAVAILABLE] : [ProductStatus.UNAVAILABLE, ProductStatus.APPROVED];
    await this.move(id, [from], { status: to });
    return { id, status: to };
  }

  async remove(user: UserDocument, id: string) {
    await this.owned(id, user);
    await this.move(id, [ProductStatus.DRAFT, ProductStatus.REJECTED], { deletedAt: new Date() });
    return { ok: true };
  }

  async decide(admin: UserDocument, id: string, dto: ProductDecisionDto) {
    const rule = {
      approve: { from: [ProductStatus.PENDING_APPROVAL], to: ProductStatus.APPROVED, title: 'Your listing is live' },
      reject: { from: [ProductStatus.PENDING_APPROVAL], to: ProductStatus.REJECTED, title: 'Your listing needs changes' },
      suspend: { from: [ProductStatus.APPROVED, ProductStatus.UNAVAILABLE], to: ProductStatus.SUSPENDED, title: 'Your listing was suspended' },
      reinstate: { from: [ProductStatus.SUSPENDED], to: ProductStatus.APPROVED, title: 'Your listing is live again' },
    }[dto.action];
    const needsReason = dto.action === 'reject' || dto.action === 'suspend';
    if (needsReason && !dto.reason?.trim()) throw new BadRequestException('Give a reason so the owner knows what to fix');
    const p = await this.move(id, rule.from, needsReason ? { status: rule.to, rejectionReason: dto.reason } : { status: rule.to, $unset: { rejectionReason: 1 } });
    await this.audit.record(admin, `PRODUCT_${dto.action.toUpperCase()}`, 'Product', id, { name: p.name, reason: dto.reason });
    await this.notify.send(p.owner, 'LISTING_REVIEWED', rule.title, needsReason ? `${p.name}: ${dto.reason}` : p.name, '/owner/products');
    return { id, status: rule.to };
  }

  async mine(user: UserDocument) {
    const items = await this.products.find({ owner: user._id, deletedAt: null }).populate('category', 'name slug').sort({ createdAt: -1 }).lean();
    const open = await this.bookings.aggregate([{ $match: { owner: user._id, status: { $in: [BookingStatus.REQUESTED, ...DATE_HOLDING_STATUSES] } } }, { $group: { _id: '$product', n: { $sum: 1 } } }]);
    const n = new Map(open.map((o) => [String(o._id), o.n]));
    return items.map((p) => ({ ...p, openBookings: n.get(String(p._id)) ?? 0 }));
  }

  async editable(id: string, user: UserDocument) {
    const p = await this.products.findOne({ _id: id, deletedAt: null }).select('+serialNumber').populate('category', 'name slug').lean();
    if (!p) throw new NotFoundException('Listing not found');
    if (!sameId(p.owner, user) && !isAdmin(user)) throw new ForbiddenException('This is not your listing');
    return { ...p, calendar: await this.availability.calendar(p._id) };
  }

  async blockDates(user: UserDocument, id: string, dto: BlockDatesDto) {
    await this.owned(id, user);
    const last = addDays(today(), 365);
    if (dto.dates.some((d) => d < today() || d > last)) throw new BadRequestException('Choose dates within the next year');
    await this.availability.setBlocked(id, dto.dates, dto.blocked);
    return this.availability.calendar(id);
  }

  private async owned(id: string, user: UserDocument): Promise<ProductDocument> {
    const p = await this.products.findOne({ _id: id, deletedAt: null });
    if (!p) throw new NotFoundException('Listing not found');
    if (!sameId(p.owner, user)) throw new ForbiddenException('This is not your listing');
    return p;
  }
  private async move(id: string, from: ProductStatus[], update: any) {
    const p = await this.products.findOneAndUpdate({ _id: id, deletedAt: null, status: { $in: from } }, update, { new: true });
    if (!p) throw new ConflictException('This listing has changed. Refresh and try again.');
    return p;
  }
  private fingerprint(p: any) { return JSON.stringify(REVIEWED_FIELDS.map((f) => (f === 'images' ? p.images.map((i: any) => i.url) : f === 'video' ? p.video?.url ?? null : String(p[f] ?? '')))); }
  private clean(dto: any) {
    const { images: _i, video: _v, ...rest } = dto;
    return rest;
  }
  private check(d: any) {
    if (d.minDays > d.maxDays) throw new BadRequestException('The minimum rental cannot be longer than the maximum');
    if (!d.pickup && !d.delivery) throw new BadRequestException('Offer pickup, delivery or both');
  }
  private async checkCategory(id: string) {
    if (!(await this.categories.exists({ _id: id, active: true }))) throw new BadRequestException('Choose a valid category');
  }
  private async resolveMedia(user: UserDocument, p: any, wanted: string[], current: { media?: any; url: string }[], category: MediaCategory) {
    const kept = new Map(current.map((c) => [c.url, c]));
    const fresh = wanted.filter((w) => !kept.has(w));
    if (fresh.some((id) => !/^[a-f\d]{24}$/i.test(id))) throw new BadRequestException('One of the photos is not a valid upload');
    const claimed = fresh.length ? await this.media.claim(fresh, user, [category], { product: p._id }) : [];
    const byId = new Map(claimed.map((m) => [String(m._id), { media: m._id, url: this.media.storage.url(m) }]));
    return wanted.map((w) => kept.get(w) ?? byId.get(w)!);
  }
}
