import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NotificationProvider } from './interfaces/notification-provider.interface.js';
import { NotificationsService } from './notifications.service.js';
import type { NotificationMessage } from './notifications.types.js';
import { EmailNotificationProvider } from './providers/email/email-notification.provider.js';

describe('NotificationsService', () => {
  const message: NotificationMessage = {
    companyId: 'company-id',
    recipient: 'destination',
    subject: 'TimeOff update',
    text: 'A leave request has changed.',
  };
  const emailProvider: NotificationProvider = {
    channel: 'email',
    send: vi.fn().mockResolvedValue({ success: true }),
  };
  const slackProvider: NotificationProvider = {
    channel: 'slack',
    send: vi.fn().mockResolvedValue({ success: true }),
    testConnection: vi.fn().mockResolvedValue({ success: true }),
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

  it('returns a consistent failure result when no provider is registered', async () => {
    const service = new NotificationsService([]);

    await expect(service.send('email', message)).resolves.toEqual({
      success: false,
      code: 'provider_unavailable',
    });
  });

  it('delegates test connection to the provider registered for the channel', async () => {
    const service = new NotificationsService([emailProvider, slackProvider]);

    await expect(
      service.testConnection('slack', message.companyId),
    ).resolves.toEqual({ success: true });
    expect(slackProvider.testConnection).toHaveBeenCalledExactlyOnceWith(
      message.companyId,
    );
    expect(emailProvider.send).not.toHaveBeenCalled();
  });

  it('returns provider unavailable when a channel has no connection test capability', async () => {
    const service = new NotificationsService([emailProvider]);

    await expect(
      service.testConnection('email', message.companyId),
    ).resolves.toEqual({
      success: false,
      code: 'provider_unavailable',
    });
  });

  it('rejects duplicate providers for the same channel', () => {
    expect(
      () => new NotificationsService([emailProvider, emailProvider]),
    ).toThrow('Multiple notification providers registered for channel "email"');
  });

  it('returns a consistent failure result for the unimplemented email transport', async () => {
    await expect(
      new EmailNotificationProvider().send(message),
    ).resolves.toEqual({ success: false, code: 'not_implemented' });
  });
});
