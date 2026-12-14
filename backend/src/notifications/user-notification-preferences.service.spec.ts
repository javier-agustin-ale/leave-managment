import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { UserNotificationPreferencesService } from './user-notification-preferences.service.js';

describe('UserNotificationPreferencesService', () => {
  const userId = 'user-id';
  const companyId = 'company-id';
  const findPreferences = vi.fn();
  const findCompanySettings = vi.fn();
  const upsert = vi.fn();
  let service: UserNotificationPreferencesService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new UserNotificationPreferencesService({
      userNotificationPreferences: {
        findUnique: findPreferences,
        upsert,
      },
      companyNotificationSettings: { findUnique: findCompanySettings },
    } as unknown as PrismaService);
  });

  it('defaults personal email preference to enabled and honors company availability', async () => {
    findPreferences.mockResolvedValue(null);
    findCompanySettings.mockResolvedValue({ emailEnabled: false });

    await expect(service.getPreferences(userId, companyId)).resolves.toEqual({
      emailEnabled: true,
      emailAvailable: false,
    });
    expect(findPreferences).toHaveBeenCalledWith({
      where: { userId },
      select: { emailEnabled: true },
    });
    expect(findCompanySettings).toHaveBeenCalledWith({
      where: { companyId },
      select: { emailEnabled: true },
    });
  });

  it('persists only the current user email preference', async () => {
    upsert.mockResolvedValue({ userId, emailEnabled: false });
    findPreferences.mockResolvedValue({ emailEnabled: false });
    findCompanySettings.mockResolvedValue({ emailEnabled: true });

    await expect(
      service.updatePreferences(userId, companyId, false),
    ).resolves.toEqual({
      emailEnabled: false,
      emailAvailable: true,
    });
    expect(upsert).toHaveBeenCalledExactlyOnceWith({
      where: { userId },
      create: { userId, emailEnabled: false },
      update: { emailEnabled: false },
    });
  });

  it('defaults company channel availability to disabled when no settings exist', async () => {
    findPreferences.mockResolvedValue({ emailEnabled: false });
    findCompanySettings.mockResolvedValue(null);

    await expect(service.getPreferences(userId, companyId)).resolves.toEqual({
      emailEnabled: false,
      emailAvailable: false,
    });
  });
});
