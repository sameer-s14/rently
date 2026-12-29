import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuditLog } from '../../database/schemas';

@Injectable()
export class AuditService {
  constructor(@InjectModel(AuditLog.name) private logs: Model<AuditLog>) {}
  async record(actor: any, action: string, entity?: string, entityId?: any, details?: Record<string, unknown>) {
    await this.logs.create({ actor: actor?._id ?? actor ?? undefined, action, entity, entityId: entityId && String(entityId), details });
  }
}
