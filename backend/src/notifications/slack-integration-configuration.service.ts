import { BadRequestException, Injectable } from '@nestjs/common';
import { SlackConnectionStatus } from '@prisma/client';
import type { CompanySlackIntegration } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { SlackWebhookEncryptionService } from './slack-webhook-encryption.service.js';

export interface ConfigureSlackIntegrationInput {
  enabled?: boolean;
  webhookUrl?: string | null;
  channelName?: string | null;
}

export interface SlackIntegrationConfiguration {
  companyId: string;
  enabled: boolean;
  webhookConfigured: boolean;
  channelName: string | null;
  connectionStatus: SlackConnectionStatus;
  createdAt: Date;
  updatedAt: Date;
}

const SLACK_WEBHOOK_HOSTS = new Set(['hooks.slack.com', 'hooks.slack-gov.com']);

@Injectable()
export class SlackIntegrationConfigurationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: SlackWebhookEncryptionService,
  ) {}

  async getCompanyConfiguration(
    companyId: string,
  ): Promise<SlackIntegrationConfiguration> {
    const configuration = await this.prisma.companySlackIntegration.upsert({
      where: { companyId },
      create: { companyId },
      update: {},
    });

    return this.toPublicConfiguration(configuration);
  }

  async configureCompany(
    companyId: string,
    input: ConfigureSlackIntegrationInput,
  ): Promise<SlackIntegrationConfiguration> {
    if (
      input.enabled === undefined &&
      input.webhookUrl === undefined &&
      input.channelName === undefined
    ) {
      throw new BadRequestException(
        'At least one Slack integration setting must be provided',
      );
    }

    const existing = await this.prisma.companySlackIntegration.findUnique({
      where: { companyId },
    });
    let webhookUrlEncrypted = existing?.webhookUrlEncrypted ?? null;
    let connectionStatus =
      existing?.connectionStatus ?? SlackConnectionStatus.NOT_CONFIGURED;

    if (input.webhookUrl !== undefined) {
      const normalizedWebhookUrl = input.webhookUrl?.trim() ?? '';
      if (normalizedWebhookUrl) {
        const validWebhookUrl =
          this.validateSlackWebhookUrl(normalizedWebhookUrl);
        webhookUrlEncrypted = this.encryption.encrypt(
          validWebhookUrl,
          companyId,
        );
        connectionStatus = SlackConnectionStatus.PENDING;
      } else {
        webhookUrlEncrypted = null;
        connectionStatus = SlackConnectionStatus.NOT_CONFIGURED;
      }
    }

    const clearingWebhook =
      input.webhookUrl !== undefined && !input.webhookUrl?.trim();
    const enabled =
      input.enabled ?? (clearingWebhook ? false : (existing?.enabled ?? false));
    if (enabled && !webhookUrlEncrypted) {
      throw new BadRequestException(
        'A Slack webhook URL is required to enable the integration',
      );
    }

    const channelName =
      input.channelName === undefined
        ? (existing?.channelName ?? null)
        : input.channelName?.trim() || null;
    const configuration = await this.prisma.companySlackIntegration.upsert({
      where: { companyId },
      create: {
        companyId,
        enabled,
        webhookUrlEncrypted,
        channelName,
        connectionStatus,
      },
      update: {
        enabled,
        webhookUrlEncrypted,
        channelName,
        connectionStatus,
      },
    });

    return this.toPublicConfiguration(configuration);
  }

  async getWebhookUrlForDelivery(companyId: string): Promise<string | null> {
    const configuration = await this.prisma.companySlackIntegration.findUnique({
      where: { companyId },
      select: { enabled: true, webhookUrlEncrypted: true },
    });
    if (!configuration?.enabled || !configuration.webhookUrlEncrypted) {
      return null;
    }

    return this.encryption.decrypt(
      configuration.webhookUrlEncrypted,
      companyId,
    );
  }

  async getWebhookUrlForTesting(companyId: string): Promise<string | null> {
    const configuration = await this.prisma.companySlackIntegration.findUnique({
      where: { companyId },
      select: { webhookUrlEncrypted: true },
    });
    if (!configuration?.webhookUrlEncrypted) {
      return null;
    }

    return this.encryption.decrypt(
      configuration.webhookUrlEncrypted,
      companyId,
    );
  }

  async isEnabledForDelivery(companyId: string): Promise<boolean> {
    const configuration = await this.prisma.companySlackIntegration.findUnique({
      where: { companyId },
      select: { enabled: true, webhookUrlEncrypted: true },
    });

    return Boolean(configuration?.enabled && configuration.webhookUrlEncrypted);
  }

  async removeCompanyConfiguration(companyId: string): Promise<void> {
    await this.prisma.companySlackIntegration.deleteMany({
      where: { companyId },
    });
  }

  async updateConnectionStatus(
    companyId: string,
    connectionStatus: SlackConnectionStatus,
  ): Promise<void> {
    await this.prisma.companySlackIntegration.updateMany({
      where: { companyId, webhookUrlEncrypted: { not: null } },
      data: { connectionStatus },
    });
  }

  private validateSlackWebhookUrl(webhookUrl: string): string {
    let url: URL;
    try {
      url = new URL(webhookUrl);
    } catch {
      throw new BadRequestException('Invalid Slack Incoming Webhook URL');
    }

    if (
      url.protocol !== 'https:' ||
      !SLACK_WEBHOOK_HOSTS.has(url.hostname) ||
      url.port !== '' ||
      !/^\/services\/[^/]+\/[^/]+\/[^/]+\/?$/.test(url.pathname) ||
      url.search !== '' ||
      url.hash !== '' ||
      url.username !== '' ||
      url.password !== ''
    ) {
      throw new BadRequestException('Invalid Slack Incoming Webhook URL');
    }

    return url.toString();
  }

  private toPublicConfiguration(
    configuration: CompanySlackIntegration,
  ): SlackIntegrationConfiguration {
    return {
      companyId: configuration.companyId,
      enabled: configuration.enabled,
      webhookConfigured: configuration.webhookUrlEncrypted !== null,
      channelName: configuration.channelName,
      connectionStatus: configuration.connectionStatus,
      createdAt: configuration.createdAt,
      updatedAt: configuration.updatedAt,
    };
  }
}
