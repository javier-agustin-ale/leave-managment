import { Injectable } from '@nestjs/common';
import type { NotificationProvider } from '../../interfaces/notification-provider.interface.js';
import type {
  NotificationDeliveryResult,
  NotificationLink,
  NotificationMessage,
} from '../../notifications.types.js';
import { SlackIntegrationConfigurationService } from '../../slack-integration-configuration.service.js';

const REQUEST_TIMEOUT_MS = 5_000;
const MAX_SECTION_LENGTH = 3_000;
const MAX_MESSAGE_LENGTH = 30_000;
const MAX_FALLBACK_LENGTH = 39_000;
const MAX_LINKS = 5;

type SlackBlock =
  | {
      type: 'header';
      text: { type: 'plain_text'; text: string; emoji: true };
    }
  | {
      type: 'section';
      text: { type: 'mrkdwn'; text: string };
    }
  | {
      type: 'actions';
      elements: Array<{
        type: 'button';
        text: { type: 'plain_text'; text: string; emoji: true };
        url: string;
      }>;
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

    return this.deliver(webhookUrl, message);
  }

  async sendPasswordResetRequest(
    message: NotificationMessage,
  ): Promise<NotificationDeliveryResult> {
    if (!message.companyId) {
      return { success: false, code: 'missing_company_context' };
    }

    let webhookUrl: string | null;
    try {
      webhookUrl =
        await this.slackIntegrations.getPasswordResetWebhookUrlForDelivery(
          message.companyId,
        );
    } catch {
      return { success: false, code: 'configuration_error' };
    }
    if (!webhookUrl) {
      return { success: false, code: 'not_configured' };
    }

    return this.deliver(webhookUrl, message);
  }

  async testConnection(companyId: string): Promise<NotificationDeliveryResult> {
    if (!companyId) {
      return { success: false, code: 'missing_company_context' };
    }

    let webhookUrl: string | null;
    try {
      webhookUrl =
        await this.slackIntegrations.getWebhookUrlForTesting(companyId);
    } catch {
      return { success: false, code: 'configuration_error' };
    }
    if (!webhookUrl) {
      return { success: false, code: 'not_configured' };
    }

    return this.deliver(webhookUrl, {
      companyId,
      recipient: 'Slack integration test',
      subject: 'TimeOff Slack integration test',
      text: 'This is a test notification. The Slack integration is configured correctly.',
    });
  }

  async testPasswordResetConnection(
    companyId: string,
  ): Promise<NotificationDeliveryResult> {
    if (!companyId) {
      return { success: false, code: 'missing_company_context' };
    }

    let webhookUrl: string | null;
    try {
      webhookUrl =
        await this.slackIntegrations.getPasswordResetWebhookUrlForTesting(
          companyId,
        );
    } catch {
      return { success: false, code: 'configuration_error' };
    }
    if (!webhookUrl) {
      return { success: false, code: 'not_configured' };
    }

    return this.deliver(webhookUrl, {
      companyId,
      recipient: 'Password reset Slack integration test',
      subject: 'TimeOff password reset Slack test',
      text: 'This is a test notification for password reset requests.',
    });
  }

  private async deliver(
    webhookUrl: string,
    message: NotificationMessage,
  ): Promise<NotificationDeliveryResult> {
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
    const links = message.links ?? [];
    if (
      !text ||
      Array.from(text).length > MAX_MESSAGE_LENGTH ||
      (subject && subject.length > 150) ||
      !this.hasValidLinks(links)
    ) {
      return null;
    }

    const blocks: SlackBlock[] = [];
    if (subject) {
      blocks.push({
        type: 'header',
        text: { type: 'plain_text', text: subject, emoji: true },
      });
    }
    for (const section of this.splitSections(text)) {
      blocks.push({
        type: 'section',
        text: { type: 'mrkdwn', text: this.escapeMrkdwn(section) },
      });
    }
    if (links.length > 0) {
      blocks.push({
        type: 'actions',
        elements: links.map((link) => ({
          type: 'button',
          text: { type: 'plain_text', text: link.label, emoji: true },
          url: link.url,
        })),
      });
    }

    const fallbackText = [
      subject,
      text,
      ...links.map(({ label, url }) => `${label}: ${url}`),
    ]
      .filter(Boolean)
      .join('\n');
    if (fallbackText.length > MAX_FALLBACK_LENGTH || blocks.length > 50) {
      return null;
    }

    return {
      text: fallbackText,
      blocks,
    };
  }

  private hasValidLinks(links: NotificationLink[]): boolean {
    if (links.length > MAX_LINKS) {
      return false;
    }

    return links.every((link) => {
      if (
        !link.label.trim() ||
        link.label.length > 75 ||
        link.url.length > 3_000
      ) {
        return false;
      }

      try {
        const url = new URL(link.url);
        return (
          (url.protocol === 'https:' || url.protocol === 'http:') &&
          !url.username &&
          !url.password
        );
      } catch {
        return false;
      }
    });
  }

  private splitSections(text: string): string[] {
    const characters = Array.from(text);
    const sections: string[] = [];
    for (
      let index = 0;
      index < characters.length;
      index += MAX_SECTION_LENGTH
    ) {
      sections.push(
        characters.slice(index, index + MAX_SECTION_LENGTH).join(''),
      );
    }
    return sections;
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
