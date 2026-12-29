import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { MediaCategory } from '@rently/shared';
import { createHash, randomUUID } from 'crypto';
import { Model, Types } from 'mongoose';
import { sameId } from '../../common/auth';
import { MediaAsset, UserDocument } from '../../database/schemas';
import { StorageService } from './storage';

const MB = 1024 * 1024;
export const MAX_UPLOAD_BYTES = 50 * MB;
const IMAGE = ['jpg', 'png', 'webp'];
const VIDEO = ['mp4', 'webm', 'mov'];

const RULES: Record<MediaCategory, { folder: string; isPrivate: boolean; formats: string[] }> = {
  PRODUCT_IMAGE: { folder: 'products/images', isPrivate: false, formats: IMAGE },
  PRODUCT_VIDEO: { folder: 'products/videos', isPrivate: false, formats: VIDEO },
  CONDITION_BEFORE: { folder: 'condition-reports/before', isPrivate: true, formats: [...IMAGE, ...VIDEO] },
  CONDITION_AFTER: { folder: 'condition-reports/after', isPrivate: true, formats: [...IMAGE, ...VIDEO] },
  PROFILE: { folder: 'profiles', isPrivate: false, formats: IMAGE },
  KYC: { folder: 'kyc-private', isPrivate: true, formats: [...IMAGE, 'pdf'] },
  AGREEMENT: { folder: 'rental-agreements', isPrivate: true, formats: ['pdf'] },
};

/** Reads the real type from the file's leading bytes. The declared MIME type is not trusted. */
export function sniffFormat(b: Buffer): string | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (b.toString('latin1', 4, 8) === 'ftyp') return b.toString('latin1', 8, 12) === 'qt  ' ? 'mov' : 'mp4';
  if (b.readUInt32BE(0) === 0x1a45dfa3) return 'webm';
  if (b.toString('latin1', 0, 5) === '%PDF-') return 'pdf';
  return null;
}

@Injectable()
export class MediaService {
  constructor(@InjectModel(MediaAsset.name) private media: Model<MediaAsset>, readonly storage: StorageService) {}

  async store(user: { _id: any }, category: MediaCategory, file: { buffer: Buffer; originalname?: string }, links: { booking?: any; linked?: boolean } = {}) {
    const rule = RULES[category];
    const format = sniffFormat(file.buffer);
    if (!format || !rule.formats.includes(format)) throw new BadRequestException(`This file type is not supported here. Use ${rule.formats.join(', ')}.`);
    const isVideo = VIDEO.includes(format);
    const limit = isVideo ? MAX_UPLOAD_BYTES : 10 * MB;
    if (file.buffer.length > limit) throw new BadRequestException(`The file is too large. The limit is ${limit / MB} MB.`);
    const resourceType = isVideo ? 'video' : format === 'pdf' ? 'raw' : 'image';
    const stored = await this.storage.put({ buffer: file.buffer, publicId: `${rule.folder}/${randomUUID()}`, resourceType, format, isPrivate: rule.isPrivate });
    const doc = await this.media.create({
      ...stored, resourceType, bytes: file.buffer.length, sha256: createHash('sha256').update(file.buffer).digest('hex'),
      originalName: file.originalname?.slice(0, 200), uploadedBy: user._id, category, access: rule.isPrivate ? 'PRIVATE' : 'PUBLIC', ...links,
    });
    return this.view(doc);
  }

  view(m: any) {
    return { id: String(m._id), url: this.storage.url(m), resourceType: m.resourceType, format: m.format, bytes: m.bytes, originalName: m.originalName, category: m.category };
  }

  /**
   * Attaches uploads to a record. Each must belong to the caller, be in an
   * expected category and not be in use already.
   */
  async claim(ids: string[], user: UserDocument, categories: MediaCategory[], links: { booking?: any; product?: any } = {}, reusable = false) {
    const unique = [...new Set(ids)];
    const docs = await this.media.find({ _id: { $in: unique }, uploadedBy: user._id, category: { $in: categories }, ...(!reusable && { linked: false }) });
    if (docs.length !== unique.length) throw new BadRequestException('One of the uploaded files is missing or already in use. Please upload it again.');
    await this.media.updateMany({ _id: { $in: unique } }, { $set: { linked: true, ...links } });
    return unique.map((id) => docs.find((d) => sameId(d, id))!);
  }

  async get(id: string | Types.ObjectId) {
    const m = await this.media.findById(id);
    if (!m) throw new NotFoundException('File not found');
    return m;
  }

  async remove(id: string, user: UserDocument) {
    const m = await this.get(id);
    if (!sameId(m.uploadedBy, user)) throw new ForbiddenException('This is not your file');
    // Claim the deletion atomically so a file cannot be linked to a record meanwhile.
    const gone = await this.media.findOneAndDelete({ _id: id, linked: false });
    if (!gone) throw new ConflictException('This file is part of a record and cannot be deleted');
    await this.storage.remove(m);
    return { ok: true };
  }
}
