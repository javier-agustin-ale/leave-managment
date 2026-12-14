import { ValidationPipe } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLES_KEY } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface.js';
import { UpdateUserNotificationPreferencesDto } from './dto/update-user-notification-preferences.dto.js';
import { UserNotificationPreferencesController } from './user-notification-preferences.controller.js';
import type { UserNotificationPreferencesService } from './user-notification-preferences.service.js';

describe('UserNotificationPreferencesController', () => {
  const preferences = { emailEnabled: false, emailAvailable: true };
  const getPreferences = vi.fn();
  const updatePreferences = vi.fn();
  let controller: UserNotificationPreferencesController;

  const user: AuthenticatedUser = {
    id: 'authenticated-user-id',
    companyId: 'authenticated-company-id',
    email: 'employee@example.com',
    role: 'EMPLOYEE',
    teamLeaderId: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    getPreferences.mockResolvedValue(preferences);
    updatePreferences.mockResolvedValue(preferences);
    controller = new UserNotificationPreferencesController({
      getPreferences,
      updatePreferences,
    } as unknown as UserNotificationPreferencesService);
  });

  it('only reads and updates the authenticated user preferences', async () => {
    await expect(controller.getPreferences(user)).resolves.toEqual(preferences);
    await expect(
      controller.updatePreferences(user, { emailEnabled: false }),
    ).resolves.toEqual(preferences);

    expect(getPreferences).toHaveBeenCalledExactlyOnceWith(
      user.id,
      user.companyId,
    );
    expect(updatePreferences).toHaveBeenCalledExactlyOnceWith(
      user.id,
      user.companyId,
      false,
    );
  });

  it('allows any authenticated role and validates the preference payload', async () => {
    const reflector = new Reflector();
    expect(
      Reflect.getMetadata(
        GUARDS_METADATA,
        UserNotificationPreferencesController,
      ),
    ).toEqual([JwtAuthGuard, RolesGuard]);

    for (const methodName of ['getPreferences', 'updatePreferences'] as const) {
      const handler = Reflect.get(
        UserNotificationPreferencesController.prototype,
        methodName,
      ) as Function;
      expect(reflector.get(ROLES_KEY, handler)).toBeUndefined();
    }

    const dto = await new ValidationPipe({
      whitelist: true,
      transform: true,
    }).transform(
      { emailEnabled: true, userId: 'another-user-id' },
      {
        type: 'body',
        metatype: UpdateUserNotificationPreferencesDto,
      },
    );

    await controller.updatePreferences(user, dto);
    expect(updatePreferences).toHaveBeenLastCalledWith(
      user.id,
      user.companyId,
      true,
    );
  });
});
