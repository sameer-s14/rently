import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PlatformSettings } from '../../database/schemas';

const DEFAULTS = { serviceFeePercent: 5, lateFeeMultiplier: 1.5, paymentWindowHours: 24 };

@Injectable()
export class SettingsService {
  constructor(@InjectModel(PlatformSettings.name) private model: Model<PlatformSettings>) {}
  async get(): Promise<typeof DEFAULTS> {
    const s = await this.model.findOne({ key: 'default' }).lean();
    return {
      serviceFeePercent: s?.serviceFeePercent ?? DEFAULTS.serviceFeePercent,
      lateFeeMultiplier: s?.lateFeeMultiplier ?? DEFAULTS.lateFeeMultiplier,
      paymentWindowHours: s?.paymentWindowHours ?? DEFAULTS.paymentWindowHours,
    };
  }
  async update(patch: Partial<typeof DEFAULTS>) {
    await this.model.updateOne({ key: 'default' }, { $set: patch }, { upsert: true, runValidators: true });
    return this.get();
  }
}
