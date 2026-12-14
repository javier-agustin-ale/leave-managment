import { ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface.js';
import { ROLES_KEY } from '../auth/decorators/roles.decorator.js';
import { ConfigureSlackIntegrationDto } from './dto/configure-slack-integration.dto.js';
import { SlackIntegrationController } from './slack-integration.controller.js';
import type { SlackIntegrationManagementService } from './slack-integration-management.service.js';

describe('SlackIntegrationController', () => {
  const companyId = 'authenticated-company-id';
  const configuration = {
    companyId,
    enabled: false,
    webhookConfigured: true,
    channelName: 'leave-notifications',
    connectionStatus: 'PENDING',
    createdAt: new Date('2026-12-12T10:00:00.000Z'),
    updatedAt: new Date('2026-12-12T11:00:00.000Z'),
  };
  const getCompanyConfiguration = vi.fn();
  const configureCompany = vi.fn();
  const removeCompanyConfiguration = vi.fn();
  const testConnection = vi.fn();
  let controller: SlackIntegrationController;

  const user: AuthenticatedUser = {
    id: 'admin-id',
    companyId,
    email: 'admin@example.test',
    role: Role.ADMINISTRATOR,
    teamLeaderId: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    getCompanyConfiguration.mockResolvedValue(configuration);
    configureCompany.mockResolvedValue(configuration);
    removeCompanyConfiguration.mockResolvedValue(undefined);
    testConnection.mockResolvedValue({ success: true });
    controller = new SlackIntegrationController({
      getCompanyConfiguration,
      configureCompany,
      removeCompanyConfiguration,
      testConnection,
    } as unknown as SlackIntegrationManagementService);
  });

  it('gets only the authenticated company configuration without credentials', async () => {
    const response = await controller.getConfiguration(user);
    expect(response).toEqual(configuration);

    expect(getCompanyConfiguration).toHaveBeenCalledExactlyOnceWith(companyId);
    expect(JSON.stringify(response)).not.toContain('webhookUrl');
  });

  it('requires administrator role metadata for every management operation', () => {
    const reflector = new Reflector();

    for (const methodName of [
      'getConfiguration',
      'configure',
      'remove',
      'testConnection',
    ] as const) {
      const handler = Reflect.get(
        SlackIntegrationController.prototype,
        methodName,
      ) as Function;
      expect(reflector.get(ROLES_KEY, handler)).toEqual([Role.ADMINISTRATOR]);
    }
  });

  it('ignores a cross-company ID in the request body after DTO whitelisting', async () => {
    const dto = await new ValidationPipe({
      whitelist: true,
      transform: true,
    }).transform(
      { enabled: false, companyId: 'another-company-id' },
      { type: 'body', metatype: ConfigureSlackIntegrationDto },
    );

    await controller.configure(user, dto);

    expect(configureCompany).toHaveBeenCalledExactlyOnceWith(companyId, {
      enabled: false,
    });
  });

  it('uses the authenticated company for removal and test delivery', async () => {
    await controller.remove(user);
    await controller.testConnection(user);

    expect(removeCompanyConfiguration).toHaveBeenCalledExactlyOnceWith(
      companyId,
    );
    expect(testConnection).toHaveBeenCalledExactlyOnceWith(companyId);
  });
});
