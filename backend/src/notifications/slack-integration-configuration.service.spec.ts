import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SlackConnectionStatus } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { SlackIntegrationConfigurationService } from './slack-integration-configuration.service.js';
import { SlackWebhookEncryptionService } from './slack-webhook-encryption.service.js';

describe('SlackIntegrationConfigurationService', () => {
  const companyId = 'company-id';
  const webhookUrl =
    'https://hooks.slack.com/services/T00000000/B00000000/secret-token';
  const createdAt = new Date('2026-12-12T10:00:00.000Z');
  const updatedAt = new Date('2026-12-12T11:00:00.000Z');
  const findUnique = vi.fn();
  const upsert = vi.fn();
  const deleteMany = vi.fn();
  const updateMany = vi.fn();
  let encryption: SlackWebhookEncryptionService;
  let service: SlackIntegrationConfigurationService;

  beforeEach(() => {
    vi.clearAllMocks();
    encryption = new SlackWebhookEncryptionService(
      new ConfigService({ SLACK_WEBHOOK_ENCRYPTION_KEY: 'a'.repeat(64) }),
    );
    findUnique.mockResolvedValue(null);
    upsert.mockResolvedValue({
      companyId,
      enabled: true,
      webhookUrlEncrypted: encryption.encrypt(webhookUrl, companyId),
      channelName: 'leave-notifications',
      passwordResetNotificationsEnabled: false,
      passwordResetWebhookUrlEncrypted: null,
      passwordResetChannelName: null,
      connectionStatus: SlackConnectionStatus.PENDING,
      createdAt,
      updatedAt,
    });
    service = new SlackIntegrationConfigurationService(
      {
        companySlackIntegration: { findUnique, upsert, deleteMany, updateMany },
      } as unknown as PrismaService,
      encryption,
    );
  });

  it('persists an encrypted webhook in a company-scoped upsert and returns only safe fields', async () => {
    const configuration = await service.configureCompany(companyId, {
      enabled: true,
      webhookUrl,
      channelName: ' leave-notifications ',
    });

    expect(findUnique).toHaveBeenCalledWith({ where: { companyId } });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { companyId },
        create: expect.objectContaining({
          enabled: true,
          channelName: 'leave-notifications',
          passwordResetNotificationsEnabled: false,
          passwordResetWebhookUrlEncrypted: null,
          passwordResetChannelName: null,
          connectionStatus: SlackConnectionStatus.PENDING,
        }),
      }),
    );
    const persistedData = JSON.stringify(upsert.mock.calls[0]?.[0]);
    expect(persistedData).toContain('webhookUrlEncrypted');
    expect(persistedData).not.toContain(webhookUrl);
    expect(configuration).toEqual({
      companyId,
      enabled: true,
      webhookConfigured: true,
      channelName: 'leave-notifications',
      passwordResetNotificationsEnabled: false,
      passwordResetWebhookConfigured: false,
      passwordResetChannelName: null,
      connectionStatus: SlackConnectionStatus.PENDING,
      createdAt,
      updatedAt,
    });
    expect(configuration).not.toHaveProperty('webhookUrlEncrypted');
    expect(configuration).not.toHaveProperty('webhookUrl');
  });

  it('returns a company-scoped safe configuration without encrypted credentials', async () => {
    const configuration = await service.getCompanyConfiguration(companyId);

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { companyId } }),
    );
    expect(configuration).toMatchObject({
      companyId,
      enabled: true,
      webhookConfigured: true,
      channelName: 'leave-notifications',
      passwordResetNotificationsEnabled: false,
      passwordResetWebhookConfigured: false,
      passwordResetChannelName: null,
      connectionStatus: SlackConnectionStatus.PENDING,
    });
    expect(configuration).not.toHaveProperty('webhookUrlEncrypted');
  });

  it('returns the decrypted URL only to the backend delivery path for the requested company', async () => {
    const encrypted = encryption.encrypt(webhookUrl, companyId);
    findUnique.mockResolvedValue({
      enabled: true,
      webhookUrlEncrypted: encrypted,
    });

    await expect(service.getWebhookUrlForDelivery(companyId)).resolves.toBe(
      webhookUrl,
    );
    expect(findUnique).toHaveBeenCalledWith({
      where: { companyId },
      select: { enabled: true, webhookUrlEncrypted: true },
    });
  });

  it('does not return a URL when the company integration is disabled', async () => {
    findUnique.mockResolvedValue({
      enabled: false,
      webhookUrlEncrypted: encryption.encrypt(webhookUrl, companyId),
    });

    await expect(
      service.getWebhookUrlForDelivery(companyId),
    ).resolves.toBeNull();
  });

  it('checks enabled status by company without decrypting the webhook', async () => {
    findUnique.mockResolvedValue({
      enabled: true,
      webhookUrlEncrypted: 'encrypted-value',
    });

    await expect(service.isEnabledForDelivery(companyId)).resolves.toBe(true);
    expect(findUnique).toHaveBeenCalledWith({
      where: { companyId },
      select: { enabled: true, webhookUrlEncrypted: true },
    });
  });

  it('updates only supplied settings and preserves the existing enablement and credential', async () => {
    const encryptedWebhook = encryption.encrypt(webhookUrl, companyId);
    findUnique.mockResolvedValue({
      enabled: false,
      webhookUrlEncrypted: encryptedWebhook,
      channelName: 'old-channel',
      connectionStatus: SlackConnectionStatus.CONNECTED,
    });

    await service.configureCompany(companyId, { channelName: 'new-channel' });

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { companyId },
        update: {
          enabled: false,
          webhookUrlEncrypted: encryptedWebhook,
          channelName: 'new-channel',
          passwordResetNotificationsEnabled: false,
          passwordResetWebhookUrlEncrypted: null,
          passwordResetChannelName: null,
          connectionStatus: SlackConnectionStatus.CONNECTED,
        },
      }),
    );
  });

  it('clears the webhook and disables the integration when the URL is cleared', async () => {
    findUnique.mockResolvedValue({
      enabled: true,
      webhookUrlEncrypted: encryption.encrypt(webhookUrl, companyId),
      channelName: 'leave-notifications',
      passwordResetNotificationsEnabled: false,
      passwordResetWebhookUrlEncrypted: null,
      passwordResetChannelName: null,
      connectionStatus: SlackConnectionStatus.CONNECTED,
    });

    await service.configureCompany(companyId, { webhookUrl: null });

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          enabled: false,
          webhookUrlEncrypted: null,
          connectionStatus: SlackConnectionStatus.NOT_CONFIGURED,
        }),
      }),
    );
  });

  it('returns a configured webhook for test delivery even when notifications are disabled', async () => {
    const encryptedWebhook = encryption.encrypt(webhookUrl, companyId);
    findUnique.mockResolvedValue({
      webhookUrlEncrypted: encryptedWebhook,
    });

    await expect(service.getWebhookUrlForTesting(companyId)).resolves.toBe(
      webhookUrl,
    );
    expect(findUnique).toHaveBeenCalledWith({
      where: { companyId },
      select: { webhookUrlEncrypted: true },
    });
  });

  it('stores an independent encrypted webhook for password reset notifications', async () => {
    const passwordResetWebhookUrl =
      'https://hooks.slack.com/services/T00000000/B00000000/reset-token';
    const encryptedPasswordResetWebhook = encryption.encrypt(
      passwordResetWebhookUrl,
      companyId,
    );
    upsert.mockResolvedValue({
      companyId,
      enabled: true,
      webhookUrlEncrypted: encryption.encrypt(webhookUrl, companyId),
      channelName: 'leave-notifications',
      passwordResetNotificationsEnabled: true,
      passwordResetWebhookUrlEncrypted: encryptedPasswordResetWebhook,
      passwordResetChannelName: 'password-reset-requests',
      connectionStatus: SlackConnectionStatus.CONNECTED,
      createdAt,
      updatedAt,
    });

    const configuration = await service.configureCompany(companyId, {
      passwordResetNotificationsEnabled: true,
      passwordResetWebhookUrl,
      passwordResetChannelName: ' password-reset-requests ',
    });

    expect(configuration).toMatchObject({
      channelName: 'leave-notifications',
      passwordResetNotificationsEnabled: true,
      passwordResetWebhookConfigured: true,
      passwordResetChannelName: 'password-reset-requests',
    });
    expect(JSON.stringify(upsert.mock.calls[0]?.[0])).not.toContain(
      passwordResetWebhookUrl,
    );

    findUnique.mockResolvedValue({
      passwordResetNotificationsEnabled: true,
      passwordResetWebhookUrlEncrypted: encryptedPasswordResetWebhook,
    });
    await expect(
      service.getPasswordResetWebhookUrlForDelivery(companyId),
    ).resolves.toBe(passwordResetWebhookUrl);
    expect(findUnique).toHaveBeenCalledWith({
      where: { companyId },
      select: {
        passwordResetNotificationsEnabled: true,
        passwordResetWebhookUrlEncrypted: true,
      },
    });
  });

  it('rejects password reset notifications on the leave request channel', async () => {
    await expect(
      service.configureCompany(companyId, {
        enabled: true,
        webhookUrl,
        channelName: 'Leave-Notifications',
        passwordResetNotificationsEnabled: true,
        passwordResetWebhookUrl:
          'https://hooks.slack.com/services/T00000000/B00000000/reset-token',
        passwordResetChannelName: 'leave-notifications',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.configureCompany(companyId, {
        enabled: true,
        webhookUrl,
        channelName: 'leave-notifications',
        passwordResetNotificationsEnabled: true,
        passwordResetWebhookUrl: webhookUrl,
        passwordResetChannelName: 'password-reset-requests',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('removes and updates status only for the requested company', async () => {
    await service.removeCompanyConfiguration(companyId);
    await service.updateConnectionStatus(
      companyId,
      SlackConnectionStatus.CONNECTED,
    );

    expect(deleteMany).toHaveBeenCalledWith({ where: { companyId } });
    expect(updateMany).toHaveBeenCalledWith({
      where: { companyId, webhookUrlEncrypted: { not: null } },
      data: { connectionStatus: SlackConnectionStatus.CONNECTED },
    });
  });

  it('rejects invalid webhook URLs and refuses to enable an unconfigured integration', async () => {
    await expect(
      service.configureCompany(companyId, {
        enabled: true,
        webhookUrl: 'https://attacker.example/webhook',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.configureCompany(companyId, { enabled: true }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.configureCompany(companyId, {
        passwordResetNotificationsEnabled: true,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('rejects an empty configuration update', async () => {
    await expect(
      service.configureCompany(companyId, {}),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(findUnique).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });
});
