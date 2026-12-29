import { Prop, raw, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  BookingStatus, DepositStatus, DisputeStatus, DisputeType, EvidenceCategory, ExtensionStatus, Fulfilment, KycLevel, KycStatus, MediaCategory,
  PaymentPurpose, PaymentStatus, ProductCondition, ProductStatus, RentalUnit, ReportPhase, ReportStatus, Role,
} from '@rently/shared';
import { HydratedDocument, Schema as S, Types } from 'mongoose';

const Id = S.Types.ObjectId;
const vals = (e: object) => Object.values(e);
const money = { type: Number, min: 0, default: 0 };

@Schema({ timestamps: true, collection: 'users' })
export class User {
  @Prop({ required: true, unique: true, lowercase: true, trim: true }) email: string;
  @Prop({ required: true, trim: true, maxlength: 80 }) name: string;
  @Prop({ select: false }) passwordHash?: string;
  @Prop({ unique: true, sparse: true }) googleId?: string;
  @Prop({ type: [String], enum: vals(Role), default: [Role.RENTER] }) roles: Role[];
  @Prop({ default: false }) emailVerified: boolean;
  @Prop() phone?: string;
  @Prop({ maxlength: 500 }) bio?: string;
  @Prop() city?: string;
  @Prop() avatarUrl?: string;
  @Prop({ type: String, enum: vals(KycStatus), default: KycStatus.NOT_STARTED }) kycStatus: KycStatus;
  @Prop({ type: String, enum: vals(KycLevel) }) kycLevel?: KycLevel;
  @Prop() kycExpiresAt?: Date;
  @Prop({ default: 0 }) ownerRating: number;
  @Prop({ default: 0 }) ownerRatingCount: number;
  @Prop({ default: 0 }) renterRating: number;
  @Prop({ default: 0 }) renterRatingCount: number;
  @Prop({ default: false }) suspended: boolean;
  @Prop() suspendedReason?: string;
  @Prop({ type: Date, default: null }) deletedAt?: Date | null;
  createdAt: Date;
}
export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);
UserSchema.index({ roles: 1, createdAt: -1 });

/** Refresh tokens and single-use email links. Only hashes are stored. */
@Schema({ timestamps: true, collection: 'authTokens' })
export class AuthToken {
  @Prop({ type: Id, ref: 'User', required: true }) user: Types.ObjectId;
  @Prop({ required: true, enum: ['REFRESH', 'VERIFY_EMAIL', 'RESET_PASSWORD'] }) kind: string;
  @Prop({ required: true, unique: true }) hash: string;
  @Prop({ index: true }) family?: string;
  @Prop() usedAt?: Date;
  @Prop({ required: true, expires: 0 }) expiresAt: Date;
}
export const AuthTokenSchema = SchemaFactory.createForClass(AuthToken);

@Schema({ timestamps: true, collection: 'mediaAssets' })
export class MediaAsset {
  @Prop({ required: true, unique: true }) publicId: string;
  @Prop() secureUrl?: string;
  @Prop({ required: true, enum: ['cloudinary', 'local', 'bundled'] }) provider: string;
  @Prop({ required: true, enum: ['image', 'video', 'raw'] }) resourceType: string;
  @Prop({ required: true }) format: string;
  @Prop({ required: true }) bytes: number;
  @Prop({ required: true }) sha256: string;
  @Prop() originalName?: string;
  @Prop({ type: Id, ref: 'User', required: true, index: true }) uploadedBy: Types.ObjectId;
  @Prop({ type: String, enum: vals(MediaCategory), required: true }) category: MediaCategory;
  @Prop({ required: true, enum: ['PUBLIC', 'PRIVATE'] }) access: string;
  @Prop({ type: Id, ref: 'Product' }) product?: Types.ObjectId;
  @Prop({ type: Id, ref: 'Booking' }) booking?: Types.ObjectId;
  /** Set once the file becomes part of a record. Linked files cannot be deleted by users. */
  @Prop({ default: false }) linked: boolean;
}
export type MediaDocument = HydratedDocument<MediaAsset>;
export const MediaAssetSchema = SchemaFactory.createForClass(MediaAsset);

@Schema({ timestamps: true, collection: 'userVerifications' })
export class UserVerification {
  @Prop({ type: Id, ref: 'User', required: true, index: true }) user: Types.ObjectId;
  @Prop({ type: String, enum: vals(KycLevel), default: KycLevel.STANDARD }) level: KycLevel;
  @Prop({ required: true }) fullName: string;
  @Prop({ required: true }) dateOfBirth: string;
  @Prop({ required: true }) address: string;
  @Prop({ required: true }) documentType: string;
  @Prop({ type: Id, ref: 'MediaAsset', required: true }) document: Types.ObjectId;
  @Prop({ type: Id, ref: 'MediaAsset', required: true }) selfie: Types.ObjectId;
  @Prop({ type: Id, ref: 'MediaAsset' }) addressProof?: Types.ObjectId;
  @Prop({ type: String, enum: vals(KycStatus), default: KycStatus.PENDING, index: true }) status: KycStatus;
  @Prop() rejectionReason?: string;
  @Prop({ type: Id, ref: 'User' }) reviewedBy?: Types.ObjectId;
  @Prop() reviewedAt?: Date;
  @Prop() expiresAt?: Date;
}
export const UserVerificationSchema = SchemaFactory.createForClass(UserVerification);
UserVerificationSchema.index({ user: 1 }, { unique: true, partialFilterExpression: { status: 'PENDING' }, name: 'one_pending_per_user' });

@Schema({ timestamps: true, collection: 'categories' })
export class Category {
  @Prop({ required: true, unique: true, trim: true }) name: string;
  @Prop({ required: true, unique: true }) slug: string;
  @Prop() description?: string;
  @Prop() imageUrl?: string;
  @Prop({ default: 0 }) order: number;
  @Prop({ default: true }) active: boolean;
}
export const CategorySchema = SchemaFactory.createForClass(Category);

const mediaRef = { _id: false, media: { type: Id, ref: 'MediaAsset' }, url: { type: String, required: true } };

@Schema({ timestamps: true, collection: 'products' })
export class Product {
  @Prop({ type: Id, ref: 'User', required: true }) owner: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 120 }) name: string;
  @Prop({ required: true, maxlength: 4000 }) description: string;
  @Prop({ type: Id, ref: 'Category', required: true }) category: Types.ObjectId;
  @Prop() brand?: string;
  @Prop() model?: string;
  @Prop({ type: String, enum: vals(ProductCondition), required: true }) condition: ProductCondition;
  @Prop({ type: [raw(mediaRef)], default: [] }) images: { media?: Types.ObjectId; url: string }[];
  @Prop({ type: raw(mediaRef) }) video?: { media?: Types.ObjectId; url: string };
  /** Private. Never selected unless the owner or an admin asks for it. */
  @Prop({ select: false }) serialNumber?: string;
  @Prop({ required: true, trim: true }) city: string;
  @Prop({ trim: true }) area?: string;
  @Prop({ type: raw({ _id: false, hourly: Number, daily: { type: Number, required: true, min: 1 }, weekly: Number, monthly: Number }), required: true })
  rates: { hourly?: number; daily: number; weekly?: number; monthly?: number };
  @Prop({ ...money, required: true }) deposit: number;
  @Prop({ default: 1, min: 1 }) minDays: number;
  @Prop({ default: 30, min: 1, max: 365 }) maxDays: number;
  @Prop({ default: true }) pickup: boolean;
  @Prop({ default: false }) delivery: boolean;
  @Prop(money) deliveryFee: number;
  @Prop({ maxlength: 2000 }) terms?: string;
  @Prop({ type: [String], default: [] }) accessories: string[];
  @Prop({ default: false }) requiresEnhancedKyc: boolean;
  @Prop({ type: String, enum: vals(ProductStatus), default: ProductStatus.DRAFT }) status: ProductStatus;
  @Prop() rejectionReason?: string;
  @Prop({ default: 0 }) ratingAvg: number;
  @Prop({ default: 0 }) ratingCount: number;
  @Prop({ default: 0 }) rentalCount: number;
  @Prop({ type: Date, default: null }) deletedAt?: Date | null;
  createdAt: Date;
}
export type ProductDocument = HydratedDocument<Product>;
export const ProductSchema = SchemaFactory.createForClass(Product);
ProductSchema.index({ status: 1, category: 1, createdAt: -1 });
ProductSchema.index({ status: 1, city: 1 });
ProductSchema.index({ status: 1, 'rates.daily': 1 });
ProductSchema.index({ owner: 1, createdAt: -1 });

/**
 * One document per product per unavailable day. The unique index is what makes
 * double-booking impossible: two bookings cannot both insert the same day.
 */
@Schema({ timestamps: true, collection: 'productAvailability' })
export class ProductAvailability {
  @Prop({ type: Id, ref: 'Product', required: true }) product: Types.ObjectId;
  @Prop({ required: true }) date: string;
  @Prop({ required: true, enum: ['BOOKED', 'BLOCKED'] }) kind: string;
  @Prop({ type: Id, ref: 'Booking' }) booking?: Types.ObjectId;
}
export const ProductAvailabilitySchema = SchemaFactory.createForClass(ProductAvailability);
ProductAvailabilitySchema.index({ product: 1, date: 1 }, { unique: true });
ProductAvailabilitySchema.index({ booking: 1 });

const chargesShape = { _id: false, rental: money, serviceFee: money, deliveryFee: money, deposit: money, total: money };
export interface Charges { rental: number; serviceFee: number; deliveryFee: number; deposit: number; total: number }

@Schema({ timestamps: true, collection: 'bookings' })
export class Booking {
  @Prop({ required: true, unique: true }) reference: string;
  @Prop({ type: Id, ref: 'Product', required: true }) product: Types.ObjectId;
  @Prop({ type: Id, ref: 'User', required: true }) owner: Types.ObjectId;
  @Prop({ type: Id, ref: 'User', required: true }) renter: Types.ObjectId;
  @Prop({ required: true }) startDate: string;
  @Prop({ required: true }) endDate: string;
  @Prop({ type: String, enum: vals(RentalUnit), default: RentalUnit.DAY }) unit: RentalUnit;
  @Prop() hours?: number;
  @Prop({ type: String, enum: vals(Fulfilment), required: true }) fulfilment: Fulfilment;
  @Prop() deliveryAddress?: string;
  @Prop({ maxlength: 500 }) note?: string;
  /** Price frozen at request time, so later listing edits do not change it. */
  @Prop({ type: raw(chargesShape), required: true }) charges: Charges;
  @Prop({ required: true }) dailyRate: number;
  @Prop({ required: true }) lateFeePerDay: number;
  @Prop({ type: String, enum: vals(BookingStatus), default: BookingStatus.REQUESTED }) status: BookingStatus;
  @Prop({ type: String, enum: vals(BookingStatus) }) statusBeforeDispute?: BookingStatus;
  @Prop() paymentDueAt?: Date;
  @Prop({ type: raw({ _id: false, status: { type: String, enum: vals(ExtensionStatus) }, newEndDate: String, days: Number, rental: Number, serviceFee: Number, total: Number, seq: Number, requestedAt: Date }) })
  extension?: { status: ExtensionStatus; newEndDate: string; days: number; rental: number; serviceFee: number; total: number; seq: number; requestedAt: Date };
  @Prop() handedOverAt?: Date;
  @Prop() returnedAt?: Date;
  @Prop() completedAt?: Date;
  @Prop() cancelReason?: string;
  @Prop({ type: Id, ref: 'User' }) cancelledBy?: Types.ObjectId;
  @Prop({ type: Id, ref: 'User' }) noShowBy?: Types.ObjectId;
  @Prop() reminderSentFor?: string;
  @Prop({ type: [raw({ _id: false, status: String, at: Date, by: { type: Id, ref: 'User' }, note: String })], default: [] })
  timeline: { status: string; at: Date; by?: Types.ObjectId; note?: string }[];
  /** Repeat submissions of the same form resolve to the same booking. */
  @Prop() requestKey?: string;
  createdAt: Date;
}
export type BookingDocument = HydratedDocument<Booking>;
export const BookingSchema = SchemaFactory.createForClass(Booking);
BookingSchema.index({ status: 1, endDate: 1 });
BookingSchema.index({ product: 1, startDate: 1, endDate: 1 });
BookingSchema.index({ renter: 1, createdAt: -1 });
BookingSchema.index({ owner: 1, createdAt: -1 });
BookingSchema.index({ renter: 1, requestKey: 1 }, { unique: true, partialFilterExpression: { requestKey: { $type: 'string' } } });

@Schema({ timestamps: true, collection: 'payments' })
export class Payment {
  @Prop({ required: true, unique: true }) reference: string;
  @Prop({ type: Id, ref: 'Booking', required: true, index: true }) booking: Types.ObjectId;
  @Prop({ type: Id, ref: 'User', required: true, index: true }) payer: Types.ObjectId;
  @Prop({ type: Id, ref: 'User', required: true, index: true }) payee: Types.ObjectId;
  @Prop({ type: String, enum: vals(PaymentPurpose), default: PaymentPurpose.BOOKING }) purpose: PaymentPurpose;
  @Prop({ ...money, required: true }) amount: number;
  @Prop({ type: raw(chargesShape) }) breakdown: Charges;
  @Prop({ type: String, enum: vals(PaymentStatus), default: PaymentStatus.PENDING, index: true }) status: PaymentStatus;
  @Prop({ default: 'SIMULATED' }) provider: string;
  @Prop({ default: true }) simulated: boolean;
  @Prop() failureReason?: string;
  @Prop() paidAt?: Date;
  @Prop(money) refundedAmount: number;
  @Prop({ type: [raw({ _id: false, reference: String, amount: Number, reason: String, at: Date })], default: [] })
  refunds: { reference: string; amount: number; reason: string; at: Date }[];
  /** Present while pending or paid. Unique, so a charge can never be collected twice. */
  @Prop({ unique: true, sparse: true }) activeKey?: string;
}
export type PaymentDocument = HydratedDocument<Payment>;
export const PaymentSchema = SchemaFactory.createForClass(Payment);

@Schema({ timestamps: true, collection: 'securityDeposits' })
export class SecurityDeposit {
  @Prop({ type: Id, ref: 'Booking', required: true, unique: true }) booking: Types.ObjectId;
  @Prop({ type: Id, ref: 'User', required: true, index: true }) renter: Types.ObjectId;
  @Prop({ type: Id, ref: 'User', required: true, index: true }) owner: Types.ObjectId;
  @Prop({ ...money, required: true }) amount: number;
  @Prop(money) deducted: number;
  @Prop(money) released: number;
  @Prop() reason?: string;
  @Prop({ type: String, enum: vals(DepositStatus), default: DepositStatus.PENDING, index: true }) status: DepositStatus;
  @Prop() settledAt?: Date;
  @Prop() settlementReference?: string;
}
export const SecurityDepositSchema = SchemaFactory.createForClass(SecurityDeposit);

const signature = { _id: false, user: { type: Id, ref: 'User' }, name: String, at: Date, ip: String, userAgent: String };
export interface Signature { user: Types.ObjectId; name: string; at: Date; ip?: string; userAgent?: string }

@Schema({ timestamps: true, collection: 'rentalAgreements' })
export class RentalAgreement {
  @Prop({ type: Id, ref: 'Booking', required: true, unique: true }) booking: Types.ObjectId;
  @Prop({ type: Id, ref: 'User', required: true, index: true }) owner: Types.ObjectId;
  @Prop({ type: Id, ref: 'User', required: true, index: true }) renter: Types.ObjectId;
  @Prop({ required: true }) reference: string;
  @Prop({ default: '1.0' }) version: string;
  /** Exact text both parties sign. Its hash is stored next to it. */
  @Prop({ type: [raw({ _id: false, heading: String, body: String })], required: true }) sections: { heading: string; body: string }[];
  @Prop({ required: true }) contentHash: string;
  @Prop({ type: String, enum: ['PENDING', 'PARTIALLY_SIGNED', 'SIGNED'], default: 'PENDING' }) status: string;
  @Prop({ type: raw(signature) }) ownerSignature?: Signature;
  @Prop({ type: raw(signature) }) renterSignature?: Signature;
  @Prop({ type: Id, ref: 'MediaAsset' }) pdf?: Types.ObjectId;
  @Prop({ type: [raw({ _id: false, action: String, user: { type: Id, ref: 'User' }, at: Date })], default: [] }) auditTrail: { action: string; user?: Types.ObjectId; at: Date }[];
}
export const RentalAgreementSchema = SchemaFactory.createForClass(RentalAgreement);

@Schema({ timestamps: true, collection: 'conditionReports' })
export class ConditionReport {
  @Prop({ type: Id, ref: 'Booking', required: true }) booking: Types.ObjectId;
  @Prop({ type: String, enum: vals(ReportPhase), required: true }) phase: ReportPhase;
  @Prop({ type: Id, ref: 'User', required: true }) submittedBy: Types.ObjectId;
  @Prop({ required: true, maxlength: 2000 }) notes: string;
  @Prop({ type: [String], default: [] }) existingDefects: string[];
  @Prop({ type: [String], default: [] }) accessories: string[];
  @Prop({ type: [String], default: [] }) missingAccessories: string[];
  @Prop({ select: false }) serialNumber?: string;
  @Prop() damageNotes?: string;
  @Prop(money) proposedDeduction: number;
  @Prop(money) lateFee: number;
  @Prop({ type: String, enum: vals(ReportStatus), default: ReportStatus.SUBMITTED }) status: ReportStatus;
  @Prop() responseNote?: string;
  @Prop() respondedAt?: Date;
}
export const ConditionReportSchema = SchemaFactory.createForClass(ConditionReport);
ConditionReportSchema.index({ booking: 1, phase: 1 }, { unique: true });

@Schema({ timestamps: { createdAt: true, updatedAt: false }, collection: 'evidence' })
export class Evidence {
  @Prop({ type: Id, ref: 'Booking', required: true, index: true }) booking: Types.ObjectId;
  @Prop({ type: Id, ref: 'ConditionReport' }) report?: Types.ObjectId;
  @Prop({ type: Id, ref: 'Dispute' }) dispute?: Types.ObjectId;
  @Prop({ type: Id, ref: 'User', required: true }) uploadedBy: Types.ObjectId;
  @Prop({ type: Id, ref: 'MediaAsset', required: true }) media: Types.ObjectId;
  @Prop({ type: String, enum: vals(EvidenceCategory), required: true }) category: EvidenceCategory;
  @Prop({ maxlength: 500 }) description?: string;
  @Prop({ type: raw({ sha256: String, originalName: String, bytes: Number, format: String }) }) original: { sha256: string; originalName?: string; bytes: number; format: string };
}
export const EvidenceSchema = SchemaFactory.createForClass(Evidence);
/** Evidence is append-only. Only the seed reset may remove it, and it bypasses Mongoose. */
const immutable = () => { throw new Error('Evidence cannot be changed after submission'); };
EvidenceSchema.pre(['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne', 'findOneAndReplace', 'deleteMany', 'findOneAndDelete'], immutable);
EvidenceSchema.pre('deleteOne', { document: true, query: true }, immutable);
EvidenceSchema.pre('save', function () { if (!this.isNew) immutable(); });

@Schema({ timestamps: true, collection: 'disputes' })
export class Dispute {
  @Prop({ required: true, unique: true }) reference: string;
  @Prop({ type: Id, ref: 'Booking', required: true, index: true }) booking: Types.ObjectId;
  @Prop({ type: Id, ref: 'User', required: true, index: true }) raisedBy: Types.ObjectId;
  @Prop({ type: Id, ref: 'User', required: true, index: true }) against: Types.ObjectId;
  @Prop({ type: String, enum: vals(DisputeType), required: true }) type: DisputeType;
  @Prop({ required: true, maxlength: 3000 }) description: string;
  @Prop({ type: String, enum: vals(DisputeStatus), default: DisputeStatus.OPEN, index: true }) status: DisputeStatus;
  @Prop() response?: string;
  @Prop() respondedAt?: Date;
  @Prop() decision?: string;
  @Prop() deduction?: number;
  @Prop({ type: Id, ref: 'User' }) decidedBy?: Types.ObjectId;
  @Prop() decidedAt?: Date;
  @Prop({ type: [raw({ _id: false, action: String, by: { type: Id, ref: 'User' }, at: Date, note: String })], default: [] })
  history: { action: string; by?: Types.ObjectId; at: Date; note?: string }[];
  /** Booking id while unresolved. Unique, so a booking has at most one open dispute. */
  @Prop({ unique: true, sparse: true }) openKey?: string;
}
export type DisputeDocument = HydratedDocument<Dispute>;
export const DisputeSchema = SchemaFactory.createForClass(Dispute);

@Schema({ timestamps: true, collection: 'reviews' })
export class Review {
  @Prop({ type: Id, ref: 'Booking', required: true }) booking: Types.ObjectId;
  @Prop({ type: Id, ref: 'Product', required: true }) product: Types.ObjectId;
  @Prop({ type: Id, ref: 'User', required: true }) author: Types.ObjectId;
  @Prop({ type: Id, ref: 'User', required: true }) subject: Types.ObjectId;
  @Prop({ required: true, enum: ['OWNER', 'RENTER'] }) subjectRole: string;
  @Prop({ min: 1, max: 5 }) productRating?: number;
  @Prop({ required: true, min: 1, max: 5 }) communicationRating: number;
  @Prop({ required: true, min: 1, max: 5 }) timelinessRating: number;
  @Prop({ required: true }) overall: number;
  @Prop({ required: true, maxlength: 2000 }) comment: string;
  @Prop({ default: false, index: true }) reported: boolean;
  @Prop() reportReason?: string;
  @Prop({ default: false }) hidden: boolean;
}
export const ReviewSchema = SchemaFactory.createForClass(Review);
ReviewSchema.index({ booking: 1, author: 1 }, { unique: true });
ReviewSchema.index({ product: 1, hidden: 1, createdAt: -1 });
ReviewSchema.index({ subject: 1, subjectRole: 1, hidden: 1 });

@Schema({ timestamps: true, collection: 'notifications' })
export class Notification {
  @Prop({ type: Id, ref: 'User', required: true }) user: Types.ObjectId;
  @Prop({ required: true }) type: string;
  @Prop({ required: true }) title: string;
  @Prop({ required: true }) body: string;
  @Prop() link?: string;
  @Prop({ type: Date, default: null }) readAt?: Date | null;
}
export const NotificationSchema = SchemaFactory.createForClass(Notification);
NotificationSchema.index({ user: 1, readAt: 1, createdAt: -1 });

@Schema({ timestamps: true, collection: 'messages' })
export class Message {
  @Prop({ type: Id, ref: 'Booking', required: true }) booking: Types.ObjectId;
  @Prop({ type: Id, ref: 'User', required: true }) sender: Types.ObjectId;
  @Prop({ type: Id, ref: 'User', required: true }) recipient: Types.ObjectId;
  @Prop({ required: true, maxlength: 2000 }) body: string;
  @Prop({ type: Date, default: null }) readAt?: Date | null;
  @Prop({ default: false }) reported: boolean;
  @Prop() reportReason?: string;
}
export const MessageSchema = SchemaFactory.createForClass(Message);
MessageSchema.index({ booking: 1, createdAt: 1 });
MessageSchema.index({ recipient: 1, readAt: 1 });

@Schema({ timestamps: { createdAt: true, updatedAt: false }, collection: 'auditLogs' })
export class AuditLog {
  @Prop({ type: Id, ref: 'User', index: true }) actor?: Types.ObjectId;
  @Prop({ required: true, index: true }) action: string;
  @Prop() entity?: string;
  @Prop() entityId?: string;
  @Prop({ type: Object }) details?: Record<string, unknown>;
}
export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
AuditLogSchema.index({ createdAt: -1 });

@Schema({ timestamps: true, collection: 'platformSettings' })
export class PlatformSettings {
  @Prop({ default: 'default', unique: true }) key: string;
  @Prop({ default: 5, min: 0, max: 50 }) serviceFeePercent: number;
  @Prop({ default: 1.5, min: 1, max: 5 }) lateFeeMultiplier: number;
  @Prop({ default: 24, min: 1, max: 168 }) paymentWindowHours: number;
}
export const PlatformSettingsSchema = SchemaFactory.createForClass(PlatformSettings);

export const MODELS = [
  { name: User.name, schema: UserSchema }, { name: AuthToken.name, schema: AuthTokenSchema }, { name: MediaAsset.name, schema: MediaAssetSchema },
  { name: UserVerification.name, schema: UserVerificationSchema }, { name: Category.name, schema: CategorySchema }, { name: Product.name, schema: ProductSchema },
  { name: ProductAvailability.name, schema: ProductAvailabilitySchema }, { name: Booking.name, schema: BookingSchema }, { name: Payment.name, schema: PaymentSchema },
  { name: SecurityDeposit.name, schema: SecurityDepositSchema }, { name: RentalAgreement.name, schema: RentalAgreementSchema },
  { name: ConditionReport.name, schema: ConditionReportSchema }, { name: Evidence.name, schema: EvidenceSchema }, { name: Dispute.name, schema: DisputeSchema },
  { name: Review.name, schema: ReviewSchema }, { name: Notification.name, schema: NotificationSchema }, { name: Message.name, schema: MessageSchema },
  { name: AuditLog.name, schema: AuditLogSchema }, { name: PlatformSettings.name, schema: PlatformSettingsSchema },
];
