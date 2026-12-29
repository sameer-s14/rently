import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service';
import { NotifyService } from './notify.service';
import { SettingsService } from './settings.service';
import { TxService } from './tx.service';

@Global()
@Module({ providers: [AuditService, NotifyService, SettingsService, TxService], exports: [AuditService, NotifyService, SettingsService, TxService] })
export class CoreModule {}
