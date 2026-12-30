import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { PasswordResetRequestedEvent } from '../password-resets/password-resets.service.js';
import { SlackNotificationProvider } from './providers/slack/slack-notification.provider.js';

@Injectable()
export class PasswordResetSlackNotificationListener {
  private readonly logger = new Logger(
    PasswordResetSlackNotificationListener.name,
  );

  constructor(private readonly slack: SlackNotificationProvider) {}

  @OnEvent('password-reset.requested')
  async handleRequest(event: PasswordResetRequestedEvent): Promise<void> {
    const result = await this.slack.sendPasswordResetRequest({
      companyId: event.companyId,
      recipient: 'Password reset administrators',
      subject: 'Password reset requested',
      text: `${event.employeeName} (${event.employeeEmail}) requested a password reset at ${event.requestedAt.toISOString()}.`,
    });

    if (!result.success) {
      this.logger.warn(
        `Unable to send password reset Slack notification for company ${event.companyId}: ${result.code}`,
      );
    }
  }
}
