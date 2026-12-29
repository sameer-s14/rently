
import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import { ApiExcludeController } from '@nestjs/swagger';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthGuard, Public } from './common/auth';
import { validateEnv } from './common/env';
import { AllExceptionsFilter } from './common/http';
import { DatabaseModule } from './database/database.module';
import { AdminModule } from './modules/admin/admin.module';
import { AgreementsModule } from './modules/agreements/agreements.module';
import { AuthModule } from './modules/auth/auth.module';
import { BookingFlowModule, BookingsModule } from './modules/bookings/bookings.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { CommsModule } from './modules/comms/comms.module';
import { CoreModule } from './modules/core/core.module';
import { DisputesModule } from './modules/disputes/disputes.module';
import { MediaModule } from './modules/media/media.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { ReportsModule } from './modules/reports/reports.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { UsersModule } from './modules/users/users.module';
import { VerificationModule } from './modules/verification/verification.module';

@ApiExcludeController()
@Controller('health')
class HealthController {
  @Public()
  @Get()
  ok() {
    return { ok: true };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),

    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (c: ConfigService) => {
        const uri = c.get<string>('MONGODB_URI');

        console.log('[DB CONFIG]', {
          exists: Boolean(uri),
          protocol: uri?.split(':')[0],
          isLocal: /localhost|127\.0\.0\.1/.test(uri ?? ''),
          nodeEnv: process.env.NODE_ENV,
        });

        return {
          uri,
          serverSelectionTimeoutMS: 5000,
        };
      },
    }),

    JwtModule.register({ global: true }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 300 }],
      skipIf: () =>
        process.env.NODE_ENV === 'test' &&
        process.env.TEST_THROTTLE !== 'on',
    }),

    DatabaseModule,
    CoreModule,
    MediaModule,
    BookingFlowModule,
    CatalogModule,
    AuthModule,
    UsersModule,
    VerificationModule,
    AgreementsModule,
    PaymentsModule,
    BookingsModule,
    ReportsModule,
    DisputesModule,
    ReviewsModule,
    CommsModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
