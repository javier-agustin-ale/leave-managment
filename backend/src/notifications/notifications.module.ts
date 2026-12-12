import { Module } from '@nestjs/common';
import type { NotificationProvider } from './interfaces/notification-provider.interface.js';
import { NotificationsService } from './notifications.service.js';
import { NOTIFICATION_PROVIDERS } from './notifications.types.js';
import { NotificationOrchestrator } from './notification-orchestrator.service.js';
import { EmailNotificationProvider } from './providers/email/email-notification.provider.js';
import { SlackNotificationProvider } from './providers/slack/slack-notification.provider.js';

@Module({
  providers: [
    NotificationsService,
    NotificationOrchestrator,
    EmailNotificationProvider,
    SlackNotificationProvider,
    {
      provide: NOTIFICATION_PROVIDERS,
      useFactory: (
        emailProvider: EmailNotificationProvider,
        slackProvider: SlackNotificationProvider,
      ): NotificationProvider[] => [emailProvider, slackProvider],
      inject: [EmailNotificationProvider, SlackNotificationProvider],
    },
  ],
  exports: [NotificationsService, NotificationOrchestrator],
})
export class NotificationsModule {}
