import { Injectable } from '@nestjs/common';
import type { CompanyNotificationSettings } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class CompanyEmailNotificationSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  getCompanySettings(companyId: string): Promise<CompanyNotificationSettings> {
    return this.prisma.companyNotificationSettings.upsert({
      where: { companyId },
      create: { companyId },
      update: {},
    });
  }

  updateCompanySettings(
    companyId: string,
    emailEnabled: boolean,
  ): Promise<CompanyNotificationSettings> {
    return this.prisma.companyNotificationSettings.upsert({
      where: { companyId },
      create: { companyId, emailEnabled },
      update: { emailEnabled },
    });
  }
}
