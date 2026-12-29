import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { addDays, today } from '@rently/shared';
import { Model, Types } from 'mongoose';
import { ProductAvailability } from '../../database/schemas';

@Injectable()
export class AvailabilityService {
  constructor(@InjectModel(ProductAvailability.name) private days: Model<ProductAvailability>) {}

  /** Unavailable days. Says nothing about why, since guests can read this. */
  async unavailable(product: any, from = today(), to = addDays(from, 365)): Promise<string[]> {
    const rows = await this.days.find({ product, date: { $gte: from, $lte: to } }).sort({ date: 1 }).select('date').lean();
    return rows.map((r) => r.date);
  }

  async isFree(product: any, dates: string[]) { return !(await this.days.exists({ product, date: { $in: dates } })); }

  /**
   * Reserves every day or none. The unique (product, date) index decides the
   * winner when two owners' clicks, bookings or blocks race each other.
   */
  async lock(product: any, dates: string[], booking: any) {
    const own = new Set((await this.days.find({ product, booking, date: { $in: dates } }).select('date').lean()).map((d) => d.date));
    const wanted = dates.filter((d) => !own.has(d));
    if (!wanted.length) return;
    const ids = wanted.map(() => new Types.ObjectId());
    try {
      await this.days.insertMany(wanted.map((date, i) => ({ _id: ids[i], product, date, kind: 'BOOKED', booking })));
    } catch (e: any) {
      // Removes only what this call added. In a transaction the rollback does it instead.
      await this.days.deleteMany({ _id: { $in: ids } }).catch(() => undefined);
      if (e?.code === 11000) throw new ConflictException({ message: 'Some of these dates were just taken', code: 'DATES_TAKEN' });
      throw e;
    }
  }

  /** An overdue item is still out, so hold today if nobody else already has it. */
  async holdIfFree(product: any, date: string, booking: any) {
    await this.days.updateOne({ product, date }, { $setOnInsert: { kind: 'BOOKED', booking } }, { upsert: true }).catch(() => undefined);
  }

  async release(booking: any, from?: string) { await this.days.deleteMany({ booking, ...(from && { date: { $gte: from } }) }); }

  async setBlocked(product: any, dates: string[], blocked: boolean) {
    if (!blocked) {
      await this.days.deleteMany({ product, date: { $in: dates }, kind: 'BLOCKED' });
      return;
    }
    if (await this.days.exists({ product, date: { $in: dates }, kind: 'BOOKED' })) throw new ConflictException('Some of these dates are already booked');
    await this.days.bulkWrite(dates.map((date) => ({ updateOne: { filter: { product, date }, update: { $setOnInsert: { product, date, kind: 'BLOCKED' } }, upsert: true } })) as any);
  }

  calendar(product: any) { return this.days.find({ product, date: { $gte: today() } }).select('date kind booking').sort({ date: 1 }).lean(); }
  productsBusyBetween(from: string, to: string) { return this.days.distinct('product', { date: { $gte: from, $lte: to } }); }
}
