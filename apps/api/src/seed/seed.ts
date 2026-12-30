import {
  addDays, BookingStatus as B, DATE_HOLDING_STATUSES, DepositStatus, DisputeStatus, DisputeType, eachDay, EvidenceCategory, Fulfilment, KycLevel, KycStatus, MediaCategory,
  PaymentPurpose, PaymentStatus, ProductStatus, quote, ReportPhase, ReportStatus, Role, today, sayDay } from '@rently/shared';
import { hash } from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import type { Connection, Model } from 'mongoose';
import { join } from 'path';
import * as S from '../database/schemas';
import { AGREEMENT_VERSION, agreementSections, hashSections } from '../modules/agreements/agreements.service';
import { CATEGORIES, PRODUCTS, RENTER_REVIEWS, REVIEWS, type SeedProduct } from './products.data';

/** Stable ids derived from names, so running the seed again finds the same records. */
const oid = (name: string) => createHash('md5').update(`rently:${name}`).digest('hex').slice(0, 24);
const DAY = 86_400_000;

const PEOPLE = [
  ['admin.demo', 'Rently Admin', 'Bengaluru', 'ADMIN', 'VERIFIED'],
  ['owner.demo', 'Ananya Rao', 'Bengaluru', 'OWNER', 'VERIFIED', 'Photographer and weekend cyclist. I rent out the kit I am not using, and I reply quickly.'],
  ['arjun.mehta', 'Arjun Mehta', 'Mumbai', 'OWNER', 'VERIFIED', 'Film editor in Andheri. Everything is tested the evening before you collect it.'],
  ['priya.nair', 'Priya Nair', 'Delhi', 'OWNER', 'VERIFIED', 'I run a small prop and furniture studio for shoots and events.'],
  ['kabir.sethi', 'Kabir Sethi', 'Pune', 'OWNER', 'VERIFIED', 'Drummer, gamer and home gym enthusiast.'],
  ['meera.iyer', 'Meera Iyer', 'Hyderabad', 'OWNER', 'VERIFIED', 'Event planner with homes in Hyderabad, Chennai and Goa, and storage in all three.'],
  ['renter.demo', 'Rohan Kapoor', 'Bengaluru', 'RENTER', 'VERIFIED', 'Freelance designer. I rent for shoots, trips and the occasional party.'],
  ['sneha.kulkarni', 'Sneha Kulkarni', 'Pune', 'RENTER', 'VERIFIED'], ['vikram.singh', 'Vikram Singh', 'Delhi', 'RENTER', 'VERIFIED'], ['aisha.khan', 'Aisha Khan', 'Mumbai', 'RENTER', 'VERIFIED'],
  ['dev.patel', 'Dev Patel', 'Mumbai', 'RENTER', 'VERIFIED'], ['nisha.reddy', 'Nisha Reddy', 'Hyderabad', 'RENTER', 'VERIFIED'], ['farhan.ali', 'Farhan Ali', 'Chennai', 'RENTER', 'PENDING'],
  ['tara.bose', 'Tara Bose', 'Delhi', 'RENTER', 'PENDING'], ['imran.shaikh', 'Imran Shaikh', 'Pune', 'RENTER', 'REJECTED'], ['leela.menon', 'Leela Menon', 'Chennai', 'RENTER', 'NOT_STARTED'],
] as const;
const uid = (handle: string) => oid(`user:${handle}`);
const OWNERS = ['owner.demo', 'arjun.mehta', 'priya.nair', 'kabir.sethi', 'meera.iyer'];
const REGULARS = ['sneha.kulkarni', 'vikram.singh', 'aisha.khan', 'dev.patel', 'nisha.reddy'];

interface Plan { key: string; product: string; renter: string; from: number; to: number; status: B; delivery?: boolean; deduct?: number; note?: string; lost?: 'expired' | 'refund' }
const DEMO = 'renter.demo';

/** Days are relative to today, so the dashboards always look current after a reset. */
const PLANS: Plan[] = [
  { key: 'd1', product: 'ps5', renter: DEMO, from: 6, to: 8, status: B.REQUESTED, note: 'It is for my brother’s birthday weekend.' },
  { key: 'd2', product: 'sony-a7', renter: DEMO, from: 9, to: 11, status: B.ACCEPTED },
  { key: 'd3', product: 'road-bike-black', renter: DEMO, from: 5, to: 6, status: B.PAYMENT_PENDING },
  { key: 'd4', product: 'projector', renter: DEMO, from: 3, to: 4, status: B.PAYMENT_SUCCESS, delivery: true },
  { key: 'd5', product: 'seafoam-guitar', renter: DEMO, from: 4, to: 10, status: B.AGREEMENT_PENDING },
  { key: 'd6', product: 'tent', renter: DEMO, from: 0, to: 3, status: B.READY_FOR_HANDOVER },
  { key: 'd7', product: 'macbook', renter: DEMO, from: -4, to: 5, status: B.ACTIVE },
  { key: 'd8', product: 'dewalt-drill', renter: DEMO, from: -6, to: -2, status: B.OVERDUE },
  { key: 'd9', product: 'wood-headphones', renter: DEMO, from: -9, to: -3, status: B.UNDER_INSPECTION, deduct: 600 },
  { key: 'd10', product: 'nikon-d750', renter: DEMO, from: -12, to: -8, status: B.DISPUTED, deduct: 4500 },
  { key: 'd11', product: 'ps5', renter: DEMO, from: -20, to: -18, status: B.CANCELLED, lost: 'refund' },
  { key: 'd12', product: 'ipad', renter: DEMO, from: 12, to: 15, status: B.PAYMENT_FAILED },
  { key: 'd13', product: 'sony-a7', renter: DEMO, from: -40, to: -37, status: B.COMPLETED },
  { key: 'd14', product: 'tent', renter: DEMO, from: -75, to: -72, status: B.COMPLETED },
  { key: 'd15', product: 'gravel-bike', renter: DEMO, from: -110, to: -108, status: B.COMPLETED, deduct: 800 },
  { key: 'o1', product: 'drone2', renter: 'vikram.singh', from: 14, to: 16, status: B.REQUESTED, note: 'Filming a resort near Coorg. I hold a remote pilot certificate.' },
  { key: 'o2', product: 'desk', renter: 'sneha.kulkarni', from: 10, to: 30, status: B.REQUESTED, delivery: true },
  { key: 'o3', product: 'washing-machine', renter: 'nisha.reddy', from: -10, to: 14, status: B.ACTIVE, delivery: true },
  { key: 'x1', product: 'electric-guitar', renter: 'dev.patel', from: -3, to: 2, status: B.ACTIVE },
  { key: 'x2', product: 'drums', renter: 'sneha.kulkarni', from: -5, to: -1, status: B.RETURN_REQUESTED },
  { key: 'x3', product: 'sofa', renter: 'vikram.singh', from: -14, to: -12, status: B.REJECTED },
  { key: 'x4', product: 'xbox', renter: 'aisha.khan', from: -8, to: -6, status: B.CANCELLED, lost: 'expired' },
  { key: 'x5', product: 'tv', renter: 'nisha.reddy', from: -9, to: -4, status: B.OVERDUE, delivery: true },
  { key: 'x6', product: 'vr', renter: 'dev.patel', from: 2, to: 4, status: B.ACCEPTED },
  { key: 'x7', product: 'polaroid', renter: 'vikram.singh', from: -6, to: -5, status: B.DISPUTED, deduct: 1200 },
];
// Finished rentals across the last six months give ratings and earnings something real to add up.
const LIVE_PRODUCTS = PRODUCTS.filter((x) => !x.status || x.status === 'APPROVED');
LIVE_PRODUCTS.forEach((prod, i) => {
  const rounds = prod.owner === 0 ? 3 : 1 + (i % 2);
  for (let r = 0; r < rounds; r++) {
    const from = -(48 + ((i * 7 + r * 41) % 118));
    const length = Math.max(prod.minDays ?? 1, 2 + ((i + r) % 4));
    if (PLANS.some((x) => x.product === prod.key && x.from <= from + length && x.to >= from - 1)) continue;
    PLANS.push({ key: `h${prod.key}${r}`, product: prod.key, renter: REGULARS[(i + r * 2) % REGULARS.length], from, to: from + length - 1, status: B.COMPLETED, deduct: (i + r) % 9 === 4 ? 300 : 0 });
  }
});

const PATH: Partial<Record<B, B[]>> = {
  [B.REQUESTED]: [], [B.REJECTED]: [], [B.ACCEPTED]: [], [B.PAYMENT_PENDING]: [B.ACCEPTED], [B.PAYMENT_FAILED]: [B.ACCEPTED, B.PAYMENT_PENDING], [B.PAYMENT_SUCCESS]: [B.ACCEPTED, B.PAYMENT_PENDING],
};
const PAID_PATH = [B.ACCEPTED, B.PAYMENT_PENDING, B.PAYMENT_SUCCESS];
PATH[B.AGREEMENT_PENDING] = PAID_PATH;
PATH[B.READY_FOR_HANDOVER] = [...PAID_PATH, B.AGREEMENT_PENDING];
PATH[B.ACTIVE] = [...PATH[B.READY_FOR_HANDOVER], B.READY_FOR_HANDOVER];
PATH[B.OVERDUE] = [...PATH[B.ACTIVE], B.ACTIVE];
PATH[B.RETURN_REQUESTED] = PATH[B.OVERDUE];
PATH[B.UNDER_INSPECTION] = [...PATH[B.RETURN_REQUESTED]!, B.RETURN_REQUESTED];
PATH[B.DISPUTED] = [...PATH[B.UNDER_INSPECTION], B.UNDER_INSPECTION];
PATH[B.COMPLETED] = PATH[B.DISPUTED];

export async function resetDatabase(conn: Connection) {
  // Only this app's own collections, never the whole database.
  const existing = new Set((await conn.db!.listCollections().toArray()).map((c) => c.name));
  for (const { schema } of S.MODELS) {
    const name = schema.get('collection')!;
    if (existing.has(name)) await conn.db!.dropCollection(name);
  }
}

/** With a private password, the three demo accounts use it and everyone else gets one nobody knows. */
export async function seedDatabase(conn: Connection, log: (m: string) => void = () => undefined, privatePassword?: string) {
  const m = Object.fromEntries(S.MODELS.map(({ name, schema }) => [name, conn.models[name] ?? conn.model(name, schema as any)])) as Record<string, Model<any>>;
  await Promise.all(Object.values(m).map((x) => x.createIndexes()));
  const now = Date.now();
  const t0 = today();
  /** Inserts only what is missing and reports whether it did. Existing records are left alone. */
  const put = async (model: string, doc: any): Promise<boolean> => {
    if (await m[model].exists({ _id: doc._id })) return false;
    await m[model].create(doc);
    return true;
  };
  const fileInfo = new Map<string, { bytes: number; sha256: string }>();
  const info = (url: string) => {
    if (!fileInfo.has(url)) {
      const path = join(process.cwd(), '../web/public', url);
      const data = existsSync(path) ? readFileSync(path) : Buffer.from(url);
      fileInfo.set(url, { bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') });
    }
    return fileInfo.get(url)!;
  };
  const putMedia = async (key: string, url: string, uploadedBy: string, category: MediaCategory, extra: object = {}) => {
    const _id = oid(`media:${key}`);
    const format = url.split('.').pop()!;
    const isPublic = [MediaCategory.PRODUCT_IMAGE, MediaCategory.PROFILE].includes(category);
    await put('MediaAsset', { _id, publicId: `seed/${key}`, secureUrl: url, provider: 'bundled', resourceType: 'image', format, ...info(url), originalName: url.split('/').pop(), uploadedBy, category, access: isPublic ? 'PUBLIC' : 'PRIVATE', linked: true, ...extra });
    return _id;
  };

  await m.PlatformSettings.updateOne({ key: 'default' }, { $setOnInsert: { serviceFeePercent: 5, lateFeeMultiplier: 1.5, paymentWindowHours: 24 } }, { upsert: true });

  // People and identity checks
  const passwords: Record<string, string> = privatePassword ? { 'renter.demo': privatePassword, 'owner.demo': privatePassword, 'admin.demo': privatePassword } : { 'renter.demo': 'Renter@123', 'owner.demo': 'Owner@123', 'admin.demo': 'Admin@123' };
  const sharedHash = await hash(privatePassword ? randomBytes(32).toString('hex') : 'Demo@1234', 10);
  for (const [i, [handle, name, city, role, kyc, bio]] of PEOPLE.entries()) {
    const _id = uid(handle);
    const joined = new Date(now - (420 - i * 9) * DAY);
    const verified = kyc === 'VERIFIED';
    const added = await put('User', {
      _id, email: `${handle}@rentmarket.test`, name, city, bio, roles: role === 'ADMIN' ? [Role.ADMIN] : role === 'OWNER' ? [Role.RENTER, Role.OWNER] : [Role.RENTER], emailVerified: true,
      phone: `+91 90000 000${String(i).padStart(2, '0')}`, passwordHash: passwords[handle] ? await hash(passwords[handle], 10) : sharedHash, kycStatus: kyc, kycLevel: verified ? KycLevel.STANDARD : undefined,
      kycExpiresAt: verified ? new Date(now + 300 * DAY) : undefined, createdAt: joined,
    });
    if (!added || kyc === 'NOT_STARTED' || role === 'ADMIN') continue;
    await put('UserVerification', {
      _id: oid(`kyc:${handle}`), user: _id, fullName: name, dateOfBirth: `19${85 + (i % 14)}-0${1 + (i % 9)}-15`, address: `Flat ${10 + i}, Sample Residency, ${city}`, documentType: 'DEMO_ID',
      document: await putMedia(`kyc-doc-${handle}`, '/samples/demo-id.svg', _id, MediaCategory.KYC), selfie: await putMedia(`kyc-selfie-${handle}`, '/samples/demo-selfie.svg', _id, MediaCategory.KYC), status: kyc,
      createdAt: new Date(now - (kyc === 'PENDING' ? 1 : 65) * DAY), ...(kyc !== 'PENDING' && { reviewedBy: uid('admin.demo'), reviewedAt: new Date(now - 64 * DAY) }),
      ...(verified && { expiresAt: new Date(now + 300 * DAY) }), ...(kyc === 'REJECTED' && { rejectionReason: 'The document photo is blurred. Please upload a sharper sample.' }),
    });
  }
  log(`${PEOPLE.length} people`);

  for (const [order, [slug, name, description, image]] of CATEGORIES.entries()) await put('Category', { _id: oid(`cat:${slug}`), slug, name, description, order, imageUrl: `/products/${image}.jpg` });

  // Listings
  const byKey = new Map<string, SeedProduct>(PRODUCTS.map((x) => [x.key, x]));
  const pid = (key: string) => oid(`product:${key}`);
  for (const [i, x] of PRODUCTS.entries()) {
    const owner = uid(OWNERS[x.owner]);
    if (await m.Product.exists({ _id: pid(x.key) })) continue;
    const images = [];
    for (const img of [x.key, ...(x.extra ? [x.extra] : [])]) images.push({ media: await putMedia(`product-${x.key}-${img}`, `/products/${img}.jpg`, owner, MediaCategory.PRODUCT_IMAGE, { product: pid(x.key) }), url: `/products/${img}.jpg` });
    await put('Product', {
      _id: pid(x.key), owner, name: x.name, description: x.desc, category: oid(`cat:${x.cat}`), brand: x.brand, model: x.model, condition: x.cond, images, serialNumber: `DEMO-${x.key.toUpperCase()}-${1000 + i}`,
      city: x.city, area: x.area, rates: { ...(x.rates[0] && { hourly: x.rates[0] }), daily: x.rates[1], weekly: x.rates[2], monthly: x.rates[3] }, deposit: x.deposit, minDays: x.minDays ?? 1, maxDays: 60,
      pickup: true, delivery: x.deliveryFee != null, deliveryFee: x.deliveryFee ?? 0, accessories: x.acc, requiresEnhancedKyc: !!x.enhanced, status: x.status ?? ProductStatus.APPROVED, rejectionReason: x.reason,
      terms: 'Bring a photo ID to the handover. Please do not lend the item to anyone else.', createdAt: new Date(now - (190 + ((i * 11) % 60)) * DAY),
    });
  }
  // Two paused examples: one by its owner, one by an administrator.
  for (const [key, status, reason] of [['laptop-slim', ProductStatus.UNAVAILABLE, undefined], ['toolkit', ProductStatus.SUSPENDED, 'Photos do not show the item clearly. Contact support to restore this listing.']] as const)
    await m.Product.updateOne({ _id: pid(key), status: ProductStatus.APPROVED, updatedAt: { $gte: new Date(now) } }, { status, rejectionReason: reason });
  for (const d of [20, 21, 22]) {
    if (await m.ProductAvailability.exists({ _id: oid(`block:${d}`) })) continue;
    await m.ProductAvailability.updateOne({ product: pid('sony-a7'), date: addDays(t0, d) }, { $setOnInsert: { _id: oid(`block:${d}`), kind: 'BLOCKED' } }, { upsert: true });
  }
  log(`${PRODUCTS.length} listings`);

  // Bookings with everything that belongs to them
  let created = 0;
  for (const [i, plan] of PLANS.entries()) {
    const _id = oid(`booking:${plan.key}`);
    if (await m.Booking.exists({ _id })) continue;
    const x = byKey.get(plan.product)!;
    const owner = uid(OWNERS[x.owner]);
    const renter = uid(plan.renter);
    const [startDate, endDate] = [addDays(t0, plan.from), addDays(t0, plan.to)];
    const fulfilment = plan.delivery && x.deliveryFee != null ? Fulfilment.DELIVERY : Fulfilment.PICKUP;
    const { days: _d, ...charges } = quote({ rates: { daily: x.rates[1], weekly: x.rates[2], monthly: x.rates[3] }, deposit: x.deposit, deliveryFee: x.deliveryFee, startDate, endDate, fulfilment, serviceFeePercent: 5 });
    const reached = (s: B) => plan.status === s || (PATH[plan.status] ?? []).includes(s);
    const paid = reached(B.PAYMENT_SUCCESS) || plan.lost === 'refund';
    const handedOver = reached(B.ACTIVE);
    const inspected = reached(B.UNDER_INSPECTION);
    const completed = plan.status === B.COMPLETED;

    const start = Date.parse(`${startDate}T10:00:00+05:30`);
    const end = Date.parse(`${endDate}T18:00:00+05:30`);
    // Requested two days ahead of the start, or yesterday when the start is still to come.
    const requestedAt = Math.min(start - 2.5 * DAY, now - 20 * 3_600_000);
    const at = (s: B) => ({ [B.REQUESTED]: requestedAt, [B.ACTIVE]: start, [B.OVERDUE]: end + DAY * 0.6, [B.RETURN_REQUESTED]: end, [B.UNDER_INSPECTION]: end + 2 * 3_600_000, [B.DISPUTED]: end + 6 * 3_600_000, [B.COMPLETED]: end + 20 * 3_600_000 } as any)[s]
      ?? requestedAt + (1 + [B.ACCEPTED, B.PAYMENT_PENDING, B.PAYMENT_SUCCESS, B.PAYMENT_FAILED, B.AGREEMENT_PENDING, B.READY_FOR_HANDOVER].indexOf(s)) * 2 * 3_600_000;
    const steps: B[] = [B.REQUESTED, ...(plan.lost ? (plan.lost === 'refund' ? PAID_PATH : [B.ACCEPTED]) : PATH[plan.status] ?? []), ...(plan.status === B.REQUESTED ? [] : [plan.status])];
    const actor = (s: B) => ([B.ACCEPTED, B.REJECTED, B.UNDER_INSPECTION].includes(s) ? owner : [B.OVERDUE].includes(s) || plan.lost === 'expired' && s === B.CANCELLED ? undefined : renter);
    const deduction = completed ? plan.deduct ?? 0 : 0;

    const booking = {
      _id, reference: `RNT-DEMO${String(i + 1).padStart(3, '0')}`, product: pid(x.key), owner, renter, startDate, endDate, fulfilment, note: plan.note, charges, dailyRate: x.rates[1], lateFeePerDay: Math.round(x.rates[1] * 1.5),
      deliveryAddress: fulfilment === Fulfilment.DELIVERY ? `12 Sample Street, ${x.city}` : undefined, status: plan.status, statusBeforeDispute: plan.status === B.DISPUTED ? B.UNDER_INSPECTION : undefined,
      paymentDueAt: [B.ACCEPTED, B.PAYMENT_PENDING, B.PAYMENT_FAILED].includes(plan.status) ? new Date(now + 3 * DAY) : undefined,
      handedOverAt: handedOver ? new Date(start) : undefined, returnedAt: reached(B.RETURN_REQUESTED) ? new Date(end) : undefined, completedAt: completed ? new Date(at(B.COMPLETED)) : undefined,
      ...(plan.status === B.CANCELLED && { cancelReason: plan.lost === 'expired' ? 'Payment window expired' : 'Change of plans', cancelledBy: plan.lost === 'expired' ? undefined : renter }),
      ...(plan.status === B.REJECTED && { cancelReason: 'The sofa is being reupholstered that week.' }),
      timeline: steps.map((s) => ({ status: s, at: new Date(s === B.CANCELLED ? requestedAt + DAY : Math.min(at(s), now)), by: actor(s) })), createdAt: new Date(requestedAt),
    };
    await m.Booking.create(booking);
    created++;

    if (DATE_HOLDING_STATUSES.includes(plan.status)) {
      const until = plan.status === B.OVERDUE ? t0 : endDate;
      await m.ProductAvailability.bulkWrite(eachDay(startDate, until).map((date) => ({ updateOne: { filter: { product: pid(x.key), date }, update: { $setOnInsert: { kind: 'BOOKED', booking: _id } }, upsert: true } })) as any);
    }

    if (paid || [B.PAYMENT_PENDING, B.PAYMENT_FAILED].includes(plan.status)) {
      const status = plan.lost === 'refund' ? PaymentStatus.PARTIALLY_REFUNDED : paid ? PaymentStatus.SUCCESS : plan.status === B.PAYMENT_FAILED ? PaymentStatus.FAILED : PaymentStatus.PENDING;
      const back = charges.total - charges.serviceFee;
      await m.Payment.create({
        _id: oid(`payment:${plan.key}`), reference: `SIM-DEMO${String(i + 1).padStart(3, '0')}`, booking: _id, payer: renter, payee: owner, purpose: PaymentPurpose.BOOKING, amount: charges.total, breakdown: charges, status,
        ...(status === PaymentStatus.FAILED ? { failureReason: 'Declined by the simulated bank' } : { activeKey: `${_id}:BOOKING` }), ...(paid && { paidAt: new Date(at(B.PAYMENT_SUCCESS)) }), createdAt: new Date(at(B.PAYMENT_PENDING)),
        ...(plan.lost === 'refund' && { refundedAmount: back, refunds: [{ reference: `REF-DEMO${i + 1}`, amount: back, reason: 'Cancelled by renter: Change of plans', at: new Date(requestedAt + DAY) }] }),
      });
    }
    if (reached(B.ACCEPTED) || paid) {
      const settled = { settledAt: new Date(at(B.COMPLETED)), settlementReference: `DEP-DEMO${i + 1}` };
      const state = plan.lost === 'refund' ? { status: DepositStatus.REFUNDED, released: x.deposit, reason: 'Cancelled by renter', settledAt: new Date(requestedAt + DAY), settlementReference: `DEP-DEMO${i + 1}` }
        : completed ? { status: deduction ? DepositStatus.PARTIALLY_DEDUCTED : DepositStatus.RELEASED, deducted: deduction, released: x.deposit - deduction, reason: deduction ? `Damage or missing items ₹${deduction}` : 'Returned in good condition', ...settled }
          : { status: plan.status === B.DISPUTED ? DepositStatus.DISPUTED : plan.status === B.UNDER_INSPECTION ? DepositStatus.RELEASE_PENDING : paid ? DepositStatus.HELD_SIMULATED : DepositStatus.PENDING };
      await m.SecurityDeposit.create({ _id: oid(`deposit:${plan.key}`), booking: _id, owner, renter, amount: x.deposit, createdAt: new Date(at(B.ACCEPTED)), ...state });
    }
    if (reached(B.AGREEMENT_PENDING)) {
      const [product, o, r] = await Promise.all([m.Product.findById(pid(x.key)).lean(), m.User.findById(owner).lean<any>(), m.User.findById(renter).lean<any>()]);
      const sections = agreementSections({ ...booking, product, owner: o, renter: r });
      const both = reached(B.READY_FOR_HANDOVER);
      const when = new Date(at(B.READY_FOR_HANDOVER));
      await m.RentalAgreement.create({
        _id: oid(`agreement:${plan.key}`), booking: _id, owner, renter, reference: `AGR-DEMO${String(i + 1).padStart(3, '0')}`, version: AGREEMENT_VERSION, sections, contentHash: hashSections(sections), status: both ? 'SIGNED' : 'PARTIALLY_SIGNED',
        ownerSignature: { user: owner, name: o.name, at: when }, renterSignature: both ? { user: renter, name: r.name, at: when } : undefined, createdAt: new Date(at(B.AGREEMENT_PENDING)),
        auditTrail: [{ action: 'CREATED', at: new Date(at(B.AGREEMENT_PENDING)) }, { action: 'SIGNED', user: owner, at: when }, ...(both ? [{ action: 'SIGNED', user: renter, at: when }] : [])],
      });
    }
    const addEvidence = async (key: string, by: string, when: number, category: EvidenceCategory, description: string, mediaCategory: MediaCategory, links: object) => {
      const url = `/products/${x.key}.jpg`;
      const media = await putMedia(`evidence-${plan.key}-${key}`, url, by, mediaCategory, { booking: _id });
      await m.Evidence.create({ _id: oid(`evidence:${plan.key}:${key}`), booking: _id, uploadedBy: by, media, category, description, original: { ...info(url), originalName: `${x.key}.jpg`, format: 'jpg' }, createdAt: new Date(when), ...links });
    };
    if (handedOver || plan.key === 'd6') {
      const report = oid(`report:${plan.key}:before`);
      await m.ConditionReport.create({ _id: report, booking: _id, phase: ReportPhase.BEFORE, submittedBy: owner, notes: 'Checked and working. Photos taken just before handover.', existingDefects: x.cond === 'FAIR' || x.cond === 'GOOD' ? ['Light surface wear'] : [], accessories: x.acc,
        serialNumber: `DEMO-${x.key.toUpperCase()}`, status: handedOver ? ReportStatus.ACCEPTED : ReportStatus.SUBMITTED, respondedAt: handedOver ? new Date(start) : undefined, createdAt: new Date(Math.min(start - 3_600_000, now)) });
      await addEvidence('before', owner, Math.min(start - 3_600_000, now), EvidenceCategory.PRODUCT_PHOTO, 'Overall condition at handover', MediaCategory.CONDITION_BEFORE, { report });
    }
    if (inspected) {
      const report = oid(`report:${plan.key}:after`);
      const cost = plan.deduct ?? 0;
      await m.ConditionReport.create({ _id: report, booking: _id, phase: ReportPhase.AFTER, submittedBy: owner, notes: cost ? 'Returned with a new mark that was not in the handover photos.' : 'Returned complete and working.', accessories: x.acc, damageNotes: cost ? 'Scratch on the body and one accessory missing.' : undefined,
        missingAccessories: cost && x.acc.length ? [x.acc[0]] : [], proposedDeduction: cost, status: completed ? ReportStatus.ACCEPTED : plan.status === B.DISPUTED ? ReportStatus.DISPUTED : ReportStatus.SUBMITTED,
        respondedAt: completed || plan.status === B.DISPUTED ? new Date(at(B.DISPUTED)) : undefined, createdAt: new Date(at(B.UNDER_INSPECTION)) });
      await addEvidence('after', owner, at(B.UNDER_INSPECTION), cost ? EvidenceCategory.DAMAGE : EvidenceCategory.PRODUCT_PHOTO, cost ? 'Condition on return, mark near the edge' : 'Condition on return', MediaCategory.CONDITION_AFTER, { report });
    }
    if (plan.status === B.DISPUTED) {
      const answered = plan.key === 'x7';
      const dispute = oid(`dispute:${plan.key}`);
      await m.Dispute.create({ _id: dispute, reference: `DSP-DEMO${plan.key.toUpperCase()}`, booking: _id, raisedBy: renter, against: owner, type: DisputeType.DEPOSIT_DISAGREEMENT, openKey: _id, createdAt: new Date(at(B.DISPUTED)),
        description: 'The mark was already there when I collected the item, and I returned every accessory in the bag. I do not agree with this deduction.', status: answered ? DisputeStatus.UNDER_REVIEW : DisputeStatus.OPEN,
        ...(answered && { response: 'The handover photo shows no mark in that spot, and the strap was not in the bag when I opened it.', respondedAt: new Date(at(B.DISPUTED) + 5 * 3_600_000) }),
        history: [{ action: 'RAISED', by: renter, at: new Date(at(B.DISPUTED)) }, ...(answered ? [{ action: 'RESPONDED', by: owner, at: new Date(at(B.DISPUTED) + 5 * 3_600_000) }] : [])] });
      await addEvidence('dispute', renter, at(B.DISPUTED), EvidenceCategory.DISPUTE, 'My photo from the day I collected it', MediaCategory.CONDITION_AFTER, { dispute });
    }
    if (completed) {
      const scores = [5, 4, 5, 5, 4, 5, 3, 5, 4, 5];
      const [a, b, c] = [scores[i % 10], scores[(i + 3) % 10], scores[(i + 6) % 10]];
      const avg = (...n: number[]) => Math.round((n.reduce((s, v) => s + v, 0) / n.length) * 10) / 10;
      const when = new Date(at(B.COMPLETED) + 5 * 3_600_000);
      // d13 is left for the demo renter to review.
      if (plan.key !== 'd13') await m.Review.create({ _id: oid(`review:${plan.key}:r`), booking: _id, product: pid(x.key), author: renter, subject: owner, subjectRole: 'OWNER', productRating: a, communicationRating: b, timelinessRating: c, overall: avg(a, b, c), comment: REVIEWS[i % REVIEWS.length], createdAt: when, reported: i % 23 === 7, reportReason: i % 23 === 7 ? 'I think this is about a different item' : undefined });
      if (i % 3 !== 1) await m.Review.create({ _id: oid(`review:${plan.key}:o`), booking: _id, product: pid(x.key), author: owner, subject: renter, subjectRole: 'RENTER', communicationRating: b, timelinessRating: a, overall: avg(a, b), comment: RENTER_REVIEWS[i % RENTER_REVIEWS.length], createdAt: when });
      await m.Product.updateOne({ _id: pid(x.key) }, { $inc: { rentalCount: 1 } });
    }
    const chat: Record<string, [string, string][]> = {
      d1: [[renter, 'Hi! Is the PS5 free that whole weekend? It is a surprise, so I would like to collect it early.'], [owner, 'Hello Rohan, it should be. Is 9 am fine for pickup?']],
      d2: [[owner, 'Accepted. Would you like the 50mm lens or something wider?'], [renter, 'The 50mm is perfect, thank you.']],
      d6: [[owner, 'The tent is packed. I have added the condition report, so please check it when you arrive.'], [renter, 'Great, I will be there around 5.'], [owner, 'See you then. The gate code is on the pickup card.']],
      d7: [[renter, 'Everything works. Thanks for including the hub.'], [owner, 'Glad to hear it. Please sign out of iCloud before you return it.']],
      d8: [[owner, 'Hi, the drill was due two days ago. When can you bring it back?']],
      d10: [[owner, 'There is a new scratch near the grip.'], [renter, 'That was there when I picked it up. I have raised a dispute with my photo.']],
      o1: [[renter, 'Do you include the ND filters? I will be shooting around midday.']],
      x2: [[renter, 'The kit is packed up. Can you collect it this evening?'], [owner, 'Yes, I will be there by 7.']],
    };
    const lines = chat[plan.key] ?? [];
    for (const [n, [from, body]] of lines.entries()) {
      const last = n === lines.length - 1;
      const when = new Date(now - (lines.length - n) * 2 * 3_600_000);
      await m.Message.create({ _id: oid(`message:${plan.key}:${n}`), booking: _id, sender: from, recipient: from === owner ? renter : owner, body, createdAt: when, readAt: last ? null : when });
    }
    const link = `/bookings/${_id}`;
    const news: Partial<Record<B, [string, string, string, string][]>> = {
      [B.REQUESTED]: [[owner, 'NEW_BOOKING', 'New booking request', `${x.name} from ${sayDay(startDate)} to ${sayDay(endDate)}.`]],
      [B.ACCEPTED]: [[renter, 'BOOKING_ACCEPTED', 'Booking accepted', `Pay soon to keep ${x.name}.`]], [B.PAYMENT_PENDING]: [[renter, 'BOOKING_ACCEPTED', 'Finish your payment', `${x.name} is waiting for payment.`]],
      [B.PAYMENT_FAILED]: [[renter, 'PAYMENT_FAILED', 'Payment failed (simulated)', 'Declined by the simulated bank. You can try again.']],
      [B.PAYMENT_SUCCESS]: [[owner, 'PAYMENT_SUCCESS', 'Renter has paid (simulated)', x.name]], [B.AGREEMENT_PENDING]: [[renter, 'AGREEMENT_PENDING', 'Sign your rental agreement', `${x.name} is waiting for your signature.`]],
      [B.READY_FOR_HANDOVER]: [[renter, 'HANDOVER_REMINDER', 'Handover is next', `Your rental of ${x.name} starts on ${sayDay(startDate)}.`]],
      [B.OVERDUE]: [[renter, 'OVERDUE', 'Your rental is overdue', `${x.name} was due on ${sayDay(endDate)}.`], [owner, 'OVERDUE', 'Rental overdue', `${x.name} was due back on ${sayDay(endDate)}.`]],
      [B.RETURN_REQUESTED]: [[owner, 'RETURN_REQUESTED', 'Item is being returned', `Inspect ${x.name} and record its condition.`]], [B.UNDER_INSPECTION]: [[renter, 'RETURN_INSPECTION', 'Return inspected', 'Accept the inspection to settle your deposit, or dispute it.']],
      [B.DISPUTED]: [[owner, 'DISPUTE_OPENED', 'A dispute was opened', `Add your side about ${x.name}.`], [uid('admin.demo'), 'DISPUTE_OPENED', 'New dispute', `${x.name} needs review.`]],
    };
    if (plan.key === 'd13') news[B.COMPLETED] = [[renter, 'DEPOSIT_RELEASED', 'Deposit settled', `Your deposit for ${x.name} was released in full (simulated).`]];
    for (const [n, [user, type, title, body]] of (news[plan.status] ?? []).entries())
      await m.Notification.create({ _id: oid(`notification:${plan.key}:${n}`), user, type, title, body, link: type === 'DISPUTE_OPENED' && user === uid('admin.demo') ? `/admin/disputes/${oid(`dispute:${plan.key}`)}` : link, readAt: plan.status === B.COMPLETED ? new Date() : null, createdAt: new Date(Math.min(at(plan.status), now)) });
  }
  log(`${created} new bookings with payments, deposits, agreements, reports and reviews`);

  if (created) {
    const avg = (f: string) => ({ $avg: f });
    const one = (n: number) => Math.round(n * 10) / 10;
    for (const r of await m.Review.aggregate([{ $match: { subjectRole: 'OWNER', hidden: false } }, { $group: { _id: '$product', a: avg('$productRating'), n: { $sum: 1 } } }])) await m.Product.updateOne({ _id: r._id }, { ratingAvg: one(r.a), ratingCount: r.n });
    for (const r of await m.Review.aggregate([{ $match: { hidden: false } }, { $group: { _id: { u: '$subject', r: '$subjectRole' }, a: avg('$overall'), n: { $sum: 1 } } }]))
      await m.User.updateOne({ _id: r._id.u }, r._id.r === 'OWNER' ? { ownerRating: one(r.a), ownerRatingCount: r.n } : { renterRating: one(r.a), renterRatingCount: r.n });
  }
  const admin = uid('admin.demo');
  const actions: [string, string, string, object][] = [['PRODUCT_APPROVE', 'Product', pid('sony-a7'), { name: 'Sony A7 III with 50mm lens' }], ['PRODUCT_REJECT', 'Product', pid('vacuum'), { name: 'Robot vacuum with charging dock', reason: 'Please add a photo of the charging dock' }],
    ['PRODUCT_SUSPEND', 'Product', pid('toolkit'), { name: 'Workshop plier and cutter set' }], ['KYC_APPROVED', 'UserVerification', oid('kyc:renter.demo'), {}], ['KYC_REJECTED', 'UserVerification', oid('kyc:imran.shaikh'), { reason: 'The document photo is blurred' }]];
  for (const [n, [action, entity, entityId, details]] of actions.entries()) await put('AuditLog', { _id: oid(`audit:${n}`), actor: admin, action, entity, entityId, details, createdAt: new Date(now - (60 - n * 9) * DAY) });
  return { created };
}
