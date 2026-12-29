import { KycStatus } from '@rently/shared';

/** Fields safe to show anyone. */
export const PUBLIC_USER = 'name avatarUrl city bio ownerRating ownerRatingCount renterRating renterRatingCount kycStatus createdAt';

export const effectiveKyc = (u: any): KycStatus =>
  u.kycStatus === KycStatus.VERIFIED && u.kycExpiresAt && new Date(u.kycExpiresAt) < new Date() ? KycStatus.EXPIRED : u.kycStatus;

/** What a signed-in user sees about themselves. */
export function privateUser(u: any) {
  return {
    _id: String(u._id), email: u.email, name: u.name, roles: u.roles, emailVerified: u.emailVerified, phone: u.phone, bio: u.bio, city: u.city, avatarUrl: u.avatarUrl,
    kycStatus: effectiveKyc(u), kycLevel: u.kycLevel, kycExpiresAt: u.kycExpiresAt, ownerRating: u.ownerRating, ownerRatingCount: u.ownerRatingCount,
    renterRating: u.renterRating, renterRatingCount: u.renterRatingCount, createdAt: u.createdAt,
  };
}
