import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface UserNotificationPreferencesResponse {
  emailEnabled: boolean;
  emailAvailable: boolean;
}

@Injectable()
export class UserNotificationPreferencesService {
  constructor(private readonly prisma: PrismaService) {}

  async getPreferences(
    userId: string,
    companyId: string,
  ): Promise<UserNotificationPreferencesResponse> {
    const [preferences, companySettings] = await Promise.all([
      this.prisma.userNotificationPreferences.findUnique({
        where: { userId },
        select: { emailEnabled: true },
      }),
      this.prisma.companyNotificationSettings.findUnique({
        where: { companyId },
        select: { emailEnabled: true },
      }),
    ]);

    return {
      emailEnabled: preferences?.emailEnabled ?? true,
      emailAvailable: companySettings?.emailEnabled ?? false,
    };
  }

  async updatePreferences(
    userId: string,
    companyId: string,
    emailEnabled: boolean,
  ): Promise<UserNotificationPreferencesResponse> {
    await this.prisma.userNotificationPreferences.upsert({
      where: { userId },
      create: { userId, emailEnabled },
      update: { emailEnabled },
    });

    return this.getPreferences(userId, companyId);
  }
}
