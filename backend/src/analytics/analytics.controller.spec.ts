import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { Role } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { ROLES_KEY } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AnalyticsController } from './analytics.controller.js';
import { AnalyticsService } from './analytics.service.js';
import { CompanyAnalyticsQueryDto } from './dto/company-analytics-query.dto.js';
import type { CompanyAnalyticsResponse } from './interfaces/company-analytics-response.interface.js';

describe('AnalyticsController authorization', () => {
  it('requires authentication and administrator role', () => {
    const handler = Object.getOwnPropertyDescriptor(
      AnalyticsController.prototype,
      'getCompanyAnalytics',
    )?.value;
    if (!handler) {
      throw new Error('Analytics handler metadata is missing');
    }

    expect(Reflect.getMetadata(GUARDS_METADATA, AnalyticsController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
      Role.ADMINISTRATOR,
    ]);
  });

  it('denies a Team Leader through the role guard', () => {
    const handler = Object.getOwnPropertyDescriptor(
      AnalyticsController.prototype,
      'getCompanyAnalytics',
    )?.value;
    if (!handler) {
      throw new Error('Analytics handler metadata is missing');
    }
    const context = new ExecutionContextHost(
      [{ user: { role: Role.TEAM_LEADER } }, {}, () => undefined],
      AnalyticsController,
      handler,
    );

    expect(new RolesGuard(new Reflector()).canActivate(context)).toBe(false);
  });

  it('passes only the authenticated company ID to the analytics service', async () => {
    const analyticsService = new AnalyticsService(
      { leaveRequest: { findMany: vi.fn() } } as unknown as PrismaService,
      { getPublicHolidays: vi.fn() } as unknown as HolidaysService,
    );
    const getCompanyAnalytics = vi
      .spyOn(analyticsService, 'getCompanyAnalytics')
      .mockResolvedValue({} as CompanyAnalyticsResponse);
    const controller = new AnalyticsController(analyticsService);
    const user: AuthenticatedUser = {
      id: 'admin-id',
      companyId: 'authenticated-company',
      email: 'admin@example.com',
      role: Role.ADMINISTRATOR,
      teamLeaderId: null,
    };

    await controller.getCompanyAnalytics(user, {
      year: 2025,
    } as CompanyAnalyticsQueryDto);

    expect(getCompanyAnalytics).toHaveBeenCalledWith(
      'authenticated-company',
      2025,
    );
  });
});
