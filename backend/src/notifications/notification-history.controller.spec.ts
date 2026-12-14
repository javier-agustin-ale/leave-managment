import { ValidationPipe } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLES_KEY } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface.js';
import { NotificationHistoryQueryDto } from './dto/notification-history-query.dto.js';
import { NotificationHistoryController } from './notification-history.controller.js';
import type { NotificationHistoryService } from './notification-history.service.js';

describe('NotificationHistoryController', () => {
  const getCompanyHistory = vi.fn();
  let controller: NotificationHistoryController;

  const administrator: AuthenticatedUser = {
    id: 'administrator-id',
    companyId: 'authenticated-company-id',
    email: 'admin@example.test',
    role: Role.ADMINISTRATOR,
    teamLeaderId: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    getCompanyHistory.mockResolvedValue({ items: [], total: 0 });
    controller = new NotificationHistoryController({
      getCompanyHistory,
    } as unknown as NotificationHistoryService);
  });

  it('requires an administrator and scopes the query to their company', async () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, NotificationHistoryController),
    ).toEqual([JwtAuthGuard, RolesGuard]);

    const handler = Reflect.get(
      NotificationHistoryController.prototype,
      'getHistory',
    ) as Function;
    expect(new Reflector().get(ROLES_KEY, handler)).toEqual([
      Role.ADMINISTRATOR,
    ]);

    const query = Object.assign(new NotificationHistoryQueryDto(), {
      page: 2,
      limit: 10,
    });
    await controller.getHistory(administrator, query);

    expect(getCompanyHistory).toHaveBeenCalledExactlyOnceWith(
      administrator.companyId,
      query,
    );
  });

  it('transforms pagination values, strips tenant input, and rejects oversized pages', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      transform: true,
    });
    const query = await pipe.transform(
      { page: '3', limit: '50', companyId: 'other-company-id' },
      {
        type: 'query',
        metatype: NotificationHistoryQueryDto,
      },
    );

    expect(query).toEqual(
      Object.assign(new NotificationHistoryQueryDto(), {
        page: 3,
        limit: 50,
      }),
    );
    await controller.getHistory(administrator, query);
    expect(getCompanyHistory).toHaveBeenLastCalledWith(
      administrator.companyId,
      query,
    );

    await expect(
      pipe.transform(
        { limit: '101' },
        {
          type: 'query',
          metatype: NotificationHistoryQueryDto,
        },
      ),
    ).rejects.toThrow();
  });
});
