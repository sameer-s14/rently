import { ArgumentsHost, BadRequestException, Catch, ExceptionFilter, HttpException, Injectable, Logger, PipeTransform } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min, registerDecorator } from 'class-validator';
import { isDay } from '@rently/shared';
import { isValidObjectId, Model } from 'mongoose';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private log = new Logger('Http');
  catch(e: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    const req = host.switchToHttp().getRequest();
    let status = 500;
    let message: string | string[] = 'Something went wrong on our side. Please try again.';
    let code: string | undefined;
    if (e instanceof HttpException) {
      status = e.getStatus();
      const body = e.getResponse() as any;
      message = typeof body === 'string' ? body : body.message ?? e.message;
      code = body?.code;
      if (status === 429) message = 'Too many attempts. Please wait a minute and try again.';
    } else if (e?.code === 11000) {
      status = 409;
      message = 'That already exists';
    } else if (e?.name === 'ValidationError' || e?.name === 'CastError') {
      status = 400;
      message = e.name === 'CastError' ? `Invalid value for ${e.path}` : Object.values<any>(e.errors).map((x) => x.message);
    } else {
      this.log.error(`${req.method} ${req.url}`, e?.stack ?? e);
    }
    if (res.headersSent) return res.end();
    res.status(status).json({ statusCode: status, message, ...(code && { code }) });
  }
}

@Injectable()
export class IdPipe implements PipeTransform {
  transform(v: string) {
    if (!isValidObjectId(v)) throw new BadRequestException('Invalid id');
    return v;
  }
}

export class PageQuery {
  /** Page number, starting at 1 */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  /** Items per page */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number = 20;
}

export interface Page<T> { items: T[]; total: number; page: number; pages: number }

export async function paginate(model: Model<any>, filter: object, q: PageQuery, opts: { sort?: any; populate?: any; select?: any } = {}): Promise<Page<any>> {
  const page = q.page ?? 1;
  const limit = q.limit ?? 20;
  let query = model.find(filter).sort(opts.sort ?? { createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit);
  if (opts.populate) query = query.populate(opts.populate);
  if (opts.select) query = query.select(opts.select);
  const [items, total] = await Promise.all([query.lean(), model.countDocuments(filter)]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

/** A calendar day as YYYY-MM-DD. */
export function IsDay() {
  return (target: object, propertyName: string) =>
    registerDecorator({ name: 'isDay', target: target.constructor, propertyName, validator: { validate: (v) => (Array.isArray(v) ? v.every(isDay) : isDay(v)), defaultMessage: (a) => `${a?.property} must be a date like 2026-01-31` } });
}

export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const makeReference = (prefix: string) =>
  `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 36 ** 4).toString(36).toUpperCase().padStart(4, '0')}`;
