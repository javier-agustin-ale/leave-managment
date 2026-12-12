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
      connectionStatus: SlackConnectionStatus.PENDING,
      createdAt,
      updatedAt,
    });
    service = new SlackIntegrationConfigurationService(
      {
        companySlackIntegration: { findUnique, upsert },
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
    expect(upsert).not.toHaveBeenCalled();
  });
});
