import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface.js';
import { CompanyAnalyticsQueryDto } from './dto/company-analytics-query.dto.js';
import { AnalyticsService } from './analytics.service.js';

@ApiTags('Analytics')
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('company')
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({ summary: 'Get company absence analytics' })
  @ApiOkResponse({ description: 'Company-wide approved absence analytics' })
  getCompanyAnalytics(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: CompanyAnalyticsQueryDto,
  ) {
    return this.analyticsService.getCompanyAnalytics(
      user.companyId,
      query.year,
    );
  }
}
