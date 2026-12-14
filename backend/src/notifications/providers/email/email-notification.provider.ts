import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isEmail } from 'class-validator';
import { Resend } from 'resend';
import type { NotificationProvider } from '../../interfaces/notification-provider.interface.js';
import type {
  NotificationDeliveryResult,
  NotificationMessage,
} from '../../notifications.types.js';

const REQUEST_TIMEOUT_MS = 5_000;

@Injectable()
export class EmailNotificationProvider implements NotificationProvider {
  readonly channel = 'email' as const;

  private readonly resend: Resend | null;
  private readonly fromAddress: string | null;

  constructor(configService: ConfigService) {
    const apiKey = configService.get<string>('RESEND_API_KEY')?.trim();
    const fromAddress = configService.get<string>('EMAIL_FROM_ADDRESS')?.trim();
    this.fromAddress = fromAddress || null;
    this.resend = apiKey && fromAddress ? new Resend(apiKey) : null;
  }

  getSenderAddress(): string | null {
    return this.fromAddress;
  }

  async send(
    message: NotificationMessage,
  ): Promise<NotificationDeliveryResult> {
    if (!this.resend || !this.fromAddress) {
      return { success: false, code: 'not_configured' };
    }

    const subject = message.subject?.trim();
    const text = message.text.trim();
    if (!isEmail(message.recipient) || !subject || !text) {
      return { success: false, code: 'invalid_message' };
    }

    const links = message.links ?? [];
    if (links.some(({ label, url }) => !label.trim() || !this.isHttpUrl(url))) {
      return { success: false, code: 'invalid_message' };
    }

    const emailText = [
      text,
      ...links.map(({ label, url }) => `${label}: ${url}`),
    ].join('\n\n');

    try {
      const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const { data, error } = await this.resend.emails.send(
        {
          from: this.fromAddress,
          to: message.recipient,
          subject,
          text: emailText,
          ...(message.html ? { html: message.html } : {}),
        },
        { signal },
      );

      if (error) {
        return {
          success: false,
          code: signal.aborted
            ? 'request_timeout'
            : error.statusCode === null
              ? 'transport_error'
              : 'http_error',
        };
      }
      if (!data?.id) {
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

  private isHttpUrl(value: string): boolean {
    try {
      const url = new URL(value);
      return (
        (url.protocol === 'https:' || url.protocol === 'http:') &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }

  private isTimeout(error: unknown): boolean {
    return (
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError')
    );
  }
}
