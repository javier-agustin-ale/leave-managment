import { Injectable } from '@nestjs/common';
import type { NotificationProvider } from '../../interfaces/notification-provider.interface.js';
import type {
  NotificationDeliveryResult,
  NotificationMessage,
} from '../../notifications.types.js';
import { SlackIntegrationConfigurationService } from '../../slack-integration-configuration.service.js';

const REQUEST_TIMEOUT_MS = 5_000;

type SlackBlock =
  | {
      type: 'header';
      text: { type: 'plain_text'; text: string; emoji: true };
    }
  | {
      type: 'section';
      text: { type: 'mrkdwn'; text: string };
    };

interface SlackWebhookPayload {
  text: string;
  blocks: SlackBlock[];
}

@Injectable()
export class SlackNotificationProvider implements NotificationProvider {
  readonly channel = 'slack' as const;

  constructor(
    private readonly slackIntegrations: SlackIntegrationConfigurationService,
  ) {}

  async send(
    message: NotificationMessage,
  ): Promise<NotificationDeliveryResult> {
    if (!message.companyId) {
      return { success: false, code: 'missing_company_context' };
    }

    let webhookUrl: string | null;
    try {
      webhookUrl = await this.slackIntegrations.getWebhookUrlForDelivery(
        message.companyId,
      );
    } catch {
      return { success: false, code: 'configuration_error' };
    }
    if (!webhookUrl) {
      return { success: false, code: 'not_configured' };
    }

    const payload = this.createPayload(message);
    if (!payload) {
      return { success: false, code: 'invalid_message' };
    }

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        redirect: 'error',
      });

      if (!response.ok) {
        return { success: false, code: 'http_error' };
      }
      if (response.status !== 200) {
        return { success: false, code: 'invalid_response' };
      }

      const responseBody = await response.text();
      if (responseBody.trim() !== 'ok') {
        return { success: false, code: 'invalid_response' };
      }
      return { success: true };
    } catch (error) {
      return {
        success: false,
        code: this.isTimeout(error) ? 'request_timeout' : 'transport_error',
      };
    }
  }

  private createPayload(
    message: NotificationMessage,
  ): SlackWebhookPayload | null {
    const text = message.text.trim();
    const subject = message.subject?.trim();
    if (!text || text.length > 3_000 || (subject && subject.length > 150)) {
      return null;
    }

    const blocks: SlackBlock[] = [];
    if (subject) {
      blocks.push({
        type: 'header',
        text: { type: 'plain_text', text: subject, emoji: true },
      });
    }
    blocks.push({
      type: 'section',
      text: { type: 'mrkdwn', text: this.escapeMrkdwn(text) },
    });

    return {
      text: subject ? `${subject}\n${text}` : text,
      blocks,
    };
  }

  private escapeMrkdwn(text: string): string {
    return text
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  }

  private isTimeout(error: unknown): boolean {
    return (
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError')
    );
  }
}
