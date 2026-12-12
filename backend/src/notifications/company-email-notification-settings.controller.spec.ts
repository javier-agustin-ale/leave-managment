import { ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLES_KEY } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface.js';
import { UpdateCompanyEmailNotificationSettingsDto } from './dto/update-company-email-notification-settings.dto.js';
import { CompanyEmailNotificationSettingsController } from './company-email-notification-settings.controller.js';
import type { CompanyEmailNotificationSettingsService } from './company-email-notification-settings.service.js';

describe('CompanyEmailNotificationSettingsController', () => {
  const companyId = 'authenticated-company-id';
  const settings = {
    companyId,
    emailEnabled: true,
    senderAddress: 'notifications@example.com',
  };
  const getCompanySettings = vi.fn();
  const updateCompanySettings = vi.fn();
  let controller: CompanyEmailNotificationSettingsController;

  const user: AuthenticatedUser = {
    id: 'admin-id',
    companyId,
    email: 'admin@example.test',
    role: Role.ADMINISTRATOR,
    teamLeaderId: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    getCompanySettings.mockResolvedValue(settings);
    updateCompanySettings.mockResolvedValue(settings);
    controller = new CompanyEmailNotificationSettingsController({
      getCompanySettings,
      updateCompanySettings,
    } as unknown as CompanyEmailNotificationSettingsService);
  });

  it('reads and updates settings for the authenticated company', async () => {
    await expect(controller.getSettings(user)).resolves.toEqual(settings);
    await expect(
      controller.updateSettings(user, { emailEnabled: false }),
    ).resolves.toEqual(settings);

    expect(getCompanySettings).toHaveBeenCalledExactlyOnceWith(companyId);
    expect(updateCompanySettings).toHaveBeenCalledExactlyOnceWith(
      companyId,
      false,
    );
  });

  it('requires administrator role and validates the emailEnabled field', async () => {
    const reflector = new Reflector();

    for (const methodName of ['getSettings', 'updateSettings'] as const) {
      const handler = Reflect.get(
        CompanyEmailNotificationSettingsController.prototype,
        methodName,
      ) as Function;
      expect(reflector.get(ROLES_KEY, handler)).toEqual([Role.ADMINISTRATOR]);
    }

    const dto = await new ValidationPipe({
      whitelist: true,
      transform: true,
    }).transform(
      { emailEnabled: false, companyId: 'another-company-id' },
      {
        type: 'body',
        metatype: UpdateCompanyEmailNotificationSettingsDto,
      },
    );

    await controller.updateSettings(user, dto);
    expect(updateCompanySettings).toHaveBeenLastCalledWith(companyId, false);
  });
});
