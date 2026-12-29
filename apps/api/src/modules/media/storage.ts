import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { createHmac, timingSafeEqual } from 'crypto';
import { promises as fs } from 'fs';
import { dirname, join, resolve } from 'path';

export interface StoredFile { publicId: string; secureUrl?: string; format: string; provider: string }
export interface PutInput { buffer: Buffer; publicId: string; resourceType: 'image' | 'video' | 'raw'; format: string; isPrivate: boolean }
type Ref = { publicId: string; resourceType: string; format: string; provider: string; secureUrl?: string; access?: string };

const LINK_TTL_SECONDS = 600;

/**
 * Uses Cloudinary when its three keys are set, otherwise local disk so the demo
 * runs without an account. Private files are only reachable by short-lived links.
 */
@Injectable()
export class StorageService {
  private log = new Logger('Storage');
  private root = resolve(process.env.LOCAL_STORAGE_DIR || '.storage');
  readonly cloud: boolean;

  constructor(private config: ConfigService) {
    const [cloud_name, api_key, api_secret] = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'].map((k) => config.get<string>(k));
    this.cloud = !!(cloud_name && api_key && api_secret);
    if (this.cloud) cloudinary.config({ cloud_name, api_key, api_secret, secure: true });
    this.log.log(this.cloud ? 'Uploads go to Cloudinary' : 'Cloudinary keys not set: uploads are stored on local disk');
  }

  async put(i: PutInput): Promise<StoredFile> {
    if (!this.cloud) {
      const path = this.path(`${i.publicId}.${i.format}`);
      await fs.mkdir(dirname(path), { recursive: true });
      await fs.writeFile(path, i.buffer);
      return { publicId: i.publicId, format: i.format, provider: 'local' };
    }
    for (let attempt = 1; ; attempt++) {
      try {
        const r = await new Promise<any>((ok, fail) =>
          cloudinary.uploader
            .upload_stream(
              {
                public_id: i.resourceType === 'raw' ? `${i.publicId}.${i.format}` : i.publicId, resource_type: i.resourceType, overwrite: false,
                type: i.isPrivate ? 'authenticated' : 'upload', timeout: 120_000,
              },
              (e, res) => (e ? fail(e) : ok(res)),
            )
            .end(i.buffer),
        );
        return { publicId: r.public_id, secureUrl: i.isPrivate ? undefined : r.secure_url, format: r.format ?? i.format, provider: 'cloudinary' };
      } catch (e: any) {
        this.log.warn(`Cloudinary upload attempt ${attempt} failed: ${e?.message}`);
        if (attempt === 3 || (e?.http_code >= 400 && e.http_code < 500)) throw new ServiceUnavailableException('The file could not be uploaded. Please try again.');
        await new Promise((r) => setTimeout(r, attempt * 500));
      }
    }
  }

  /** Address a browser can load. Private files get a link that expires after ten minutes. */
  url(m: Ref & { _id: any }): string {
    if (m.provider === 'bundled') return m.secureUrl!;
    if (m.provider === 'cloudinary') {
      if (m.access !== 'PRIVATE') return m.secureUrl!;
      return cloudinary.utils.private_download_url(m.publicId, m.resourceType === 'raw' ? '' : m.format, {
        resource_type: m.resourceType, type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + LINK_TTL_SECONDS,
      });
    }
    const base = `/api/media/file/${m._id}`;
    if (m.access !== 'PRIVATE') return base;
    const exp = Math.floor(Date.now() / 1000) + LINK_TTL_SECONDS;
    return `${base}?exp=${exp}&sig=${this.sign(String(m._id), exp)}`;
  }

  verify(id: string, exp: string, sig: string) {
    if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
    const a = Buffer.from(this.sign(id, Number(exp)));
    const b = Buffer.from(String(sig));
    return a.length === b.length && timingSafeEqual(a, b);
  }

  async read(m: Ref & { _id: any }): Promise<Buffer> {
    if (m.provider === 'local') return fs.readFile(this.localPath(m));
    const res = await fetch(this.url(m));
    if (!res.ok) throw new ServiceUnavailableException('The file is not available right now');
    return Buffer.from(await res.arrayBuffer());
  }

  localPath(m: Ref) { return this.path(`${m.publicId}.${m.format}`); }

  async remove(m: Ref) {
    if (m.provider === 'local') await fs.rm(this.localPath(m), { force: true });
    if (m.provider === 'cloudinary') await cloudinary.uploader.destroy(m.publicId, { resource_type: m.resourceType, type: m.access === 'PRIVATE' ? 'authenticated' : 'upload', invalidate: true });
  }

  private sign(id: string, exp: number) {
    return createHmac('sha256', this.config.get<string>('JWT_ACCESS_SECRET')!).update(`media:${id}:${exp}`).digest('hex');
  }
  private path(name: string) {
    const p = resolve(join(this.root, name));
    if (!p.startsWith(this.root)) throw new Error('Invalid storage path');
    return p;
  }
}
