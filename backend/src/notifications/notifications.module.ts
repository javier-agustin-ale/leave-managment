import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import type { NotificationProvider } from './interfaces/notification-provider.interface.js';
import { NotificationsService } from './notifications.service.js';
import { NOTIFICATION_PROVIDERS } from './notifications.types.js';
import { NotificationOrchestrator } from './notification-orchestrator.service.js';
import { CompanyEmailNotificationSettingsController } from './company-email-notification-settings.controller.js';
import { CompanyEmailNotificationSettingsService } from './company-email-notification-settings.service.js';
import { UserNotificationPreferencesController } from './user-notification-preferences.controller.js';
import { UserNotificationPreferencesService } from './user-notification-preferences.service.js';
import { NotificationHistoryController } from './notification-history.controller.js';
import { NotificationHistoryService } from './notification-history.service.js';
import { SlackIntegrationConfigurationService } from './slack-integration-configuration.service.js';
import { SlackIntegrationController } from './slack-integration.controller.js';
import { SlackIntegrationManagementService } from './slack-integration-management.service.js';
import { SlackWebhookEncryptionService } from './slack-webhook-encryption.service.js';
import { LeaveRequestEmailTemplates } from './templates/leave-request-email.templates.js';
import { LeaveRequestSlackTemplates } from './templates/leave-request-slack.templates.js';
import { EmailNotificationProvider } from './providers/email/email-notification.provider.js';
import { SlackNotificationProvider } from './providers/slack/slack-notification.provider.js';
import { PasswordResetSlackNotificationListener } from './password-reset-slack-notification.listener.js';

@Module({
  imports: [AuthModule],
  controllers: [
    SlackIntegrationController,
    CompanyEmailNotificationSettingsController,
    UserNotificationPreferencesController,
    NotificationHistoryController,
  ],
  providers: [
    NotificationsService,
    NotificationOrchestrator,
    PasswordResetSlackNotificationListener,
    CompanyEmailNotificationSettingsService,
    UserNotificationPreferencesService,
    NotificationHistoryService,
    SlackIntegrationConfigurationService,
    SlackIntegrationManagementService,
    SlackWebhookEncryptionService,
    LeaveRequestEmailTemplates,
    LeaveRequestSlackTemplates,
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
