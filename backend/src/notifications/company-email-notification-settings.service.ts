import { Injectable } from '@nestjs/common';
import type { CompanyNotificationSettings } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { EmailNotificationProvider } from './providers/email/email-notification.provider.js';

export type CompanyEmailNotificationSettingsResponse =
  CompanyNotificationSettings & { senderAddress: string | null };

@Injectable()
export class CompanyEmailNotificationSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emailProvider: EmailNotificationProvider,
  ) {}

  async getCompanySettings(
    companyId: string,
  ): Promise<CompanyEmailNotificationSettingsResponse> {
    const settings = await this.prisma.companyNotificationSettings.upsert({
      where: { companyId },
      create: { companyId },
      update: {},
    });
    return this.withSenderAddress(settings);
  }

  async updateCompanySettings(
    companyId: string,
    emailEnabled: boolean,
  ): Promise<CompanyEmailNotificationSettingsResponse> {
    const settings = await this.prisma.companyNotificationSettings.upsert({
      where: { companyId },
      create: { companyId, emailEnabled },
      update: { emailEnabled },
    });
    return this.withSenderAddress(settings);
  }

  private withSenderAddress(
    settings: CompanyNotificationSettings,
  ): CompanyEmailNotificationSettingsResponse {
    return {
      ...settings,
      senderAddress: this.emailProvider.getSenderAddress(),
    };
  }
}
