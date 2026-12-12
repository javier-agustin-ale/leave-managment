import { NotFoundException, NotImplementedException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NotificationProvider } from './interfaces/notification-provider.interface.js';
import { NotificationsService } from './notifications.service.js';
import type { NotificationMessage } from './notifications.types.js';
import { EmailNotificationProvider } from './providers/email/email-notification.provider.js';
import { SlackNotificationProvider } from './providers/slack/slack-notification.provider.js';

describe('NotificationsService', () => {
  const message: NotificationMessage = {
    recipient: 'destination',
    subject: 'TimeOff update',
    text: 'A leave request has changed.',
  };
  const emailProvider: NotificationProvider = {
    channel: 'email',
    send: vi.fn().mockResolvedValue(undefined),
  };
  const slackProvider: NotificationProvider = {
    channel: 'slack',
    send: vi.fn().mockResolvedValue(undefined),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('dispatches a message only through the provider for the requested channel', async () => {
    const service = new NotificationsService([emailProvider, slackProvider]);

    await service.send('slack', message);

    expect(slackProvider.send).toHaveBeenCalledExactlyOnceWith(message);
    expect(emailProvider.send).not.toHaveBeenCalled();
  });

  it('fails explicitly when no provider is registered for a channel', async () => {
    const service = new NotificationsService([]);

    await expect(service.send('email', message)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('rejects duplicate providers for the same channel', () => {
    expect(
      () => new NotificationsService([emailProvider, emailProvider]),
    ).toThrow('Multiple notification providers registered for channel "email"');
  });

  it.each([
    ['email', new EmailNotificationProvider()],
    ['slack', new SlackNotificationProvider()],
  ] as const)(
    'reports that the %s transport is not implemented',
    async (_channel, provider) => {
      await expect(provider.send(message)).rejects.toBeInstanceOf(
        NotImplementedException,
      );
    },
  );
});
