import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { TrustedOriginGuard } from './auth/guards/trusted-origin.guard.js';
import { AnalyticsModule } from './analytics/analytics.module.js';
import { HolidaysModule } from './holidays/holidays.module.js';
import { LeaveRequestsModule } from './leave-requests/leave-requests.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { PasswordResetsModule } from './password-resets/password-resets.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { UsersModule } from './users/users.module.js';
import { validateEnvironment } from './config/environment.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    EventEmitterModule.forRoot(),
    PrismaModule,
    AuthModule,
    AnalyticsModule,
    HolidaysModule,
    LeaveRequestsModule,
    NotificationsModule,
    PasswordResetsModule,
    UsersModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: TrustedOriginGuard,
    },
  ],
})
export class AppModule {}
