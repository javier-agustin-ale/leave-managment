import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { CompanyEmailNotificationSettingsService } from './company-email-notification-settings.service.js';
import { EmailNotificationProvider } from './providers/email/email-notification.provider.js';

describe('CompanyEmailNotificationSettingsService', () => {
  const companyId = 'company-id';
  const upsert = vi.fn();
  const getSenderAddress = vi.fn();
  let service: CompanyEmailNotificationSettingsService;

  beforeEach(() => {
    vi.clearAllMocks();
    getSenderAddress.mockReturnValue('notifications@example.com');
    service = new CompanyEmailNotificationSettingsService(
      {
        companyNotificationSettings: { upsert },
      } as unknown as PrismaService,
      { getSenderAddress } as unknown as EmailNotificationProvider,
    );
  });

  it('gets the authenticated company settings and creates defaults when absent', async () => {
    const settings = { companyId, emailEnabled: false };
    upsert.mockResolvedValue(settings);

    await expect(service.getCompanySettings(companyId)).resolves.toEqual({
      ...settings,
      senderAddress: 'notifications@example.com',
    });
    expect(upsert).toHaveBeenCalledExactlyOnceWith({
      where: { companyId },
      create: { companyId },
      update: {},
    });
  });

  it('updates the company-wide email notification flag', async () => {
    const settings = { companyId, emailEnabled: true };
    upsert.mockResolvedValue(settings);

    await expect(
      service.updateCompanySettings(companyId, true),
    ).resolves.toEqual({
      ...settings,
      senderAddress: 'notifications@example.com',
    });
    expect(upsert).toHaveBeenCalledExactlyOnceWith({
      where: { companyId },
      create: { companyId, emailEnabled: true },
      update: { emailEnabled: true },
    });
  });
});
