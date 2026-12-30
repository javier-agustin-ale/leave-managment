import { Injectable } from '@nestjs/common';
import { SlackConnectionStatus } from '@prisma/client';
import { NotificationsService } from './notifications.service.js';
import type {
  ConfigureSlackIntegrationInput,
  SlackIntegrationConfiguration,
} from './slack-integration-configuration.service.js';
import { SlackIntegrationConfigurationService } from './slack-integration-configuration.service.js';
import type { NotificationDeliveryResult } from './notifications.types.js';
import { SlackNotificationProvider } from './providers/slack/slack-notification.provider.js';

@Injectable()
export class SlackIntegrationManagementService {
  constructor(
    private readonly configuration: SlackIntegrationConfigurationService,
    private readonly notifications: NotificationsService,
    private readonly slackProvider: SlackNotificationProvider,
  ) {}

  getCompanyConfiguration(
    companyId: string,
  ): Promise<SlackIntegrationConfiguration> {
    return this.configuration.getCompanyConfiguration(companyId);
  }

  configureCompany(
    companyId: string,
    input: ConfigureSlackIntegrationInput,
  ): Promise<SlackIntegrationConfiguration> {
    return this.configuration.configureCompany(companyId, input);
  }

  removeCompanyConfiguration(companyId: string): Promise<void> {
    return this.configuration.removeCompanyConfiguration(companyId);
  }

  async testConnection(companyId: string): Promise<NotificationDeliveryResult> {
    const result = await this.notifications.testConnection('slack', companyId);
    if (result.success) {
      await this.configuration.updateConnectionStatus(
        companyId,
        SlackConnectionStatus.CONNECTED,
      );
    } else if (
      result.code !== 'not_configured' &&
      result.code !== 'missing_company_context'
    ) {
      await this.configuration.updateConnectionStatus(
        companyId,
        SlackConnectionStatus.FAILED,
      );
    }

    return result;
  }

  testPasswordResetConnection(
    companyId: string,
  ): Promise<NotificationDeliveryResult> {
    return this.slackProvider.testPasswordResetConnection(companyId);
  }
}
