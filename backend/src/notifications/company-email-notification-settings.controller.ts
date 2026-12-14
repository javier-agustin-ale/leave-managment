import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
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
import { UpdateCompanyEmailNotificationSettingsDto } from './dto/update-company-email-notification-settings.dto.js';
import { CompanyEmailNotificationSettingsService } from './company-email-notification-settings.service.js';

@ApiTags('Notifications')
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('notifications/email-settings')
export class CompanyEmailNotificationSettingsController {
  constructor(
    private readonly emailSettings: CompanyEmailNotificationSettingsService,
  ) {}

  @Get()
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({ summary: 'Get company email notification settings' })
  @ApiOkResponse({ description: 'Current company email notification settings' })
  getSettings(@CurrentUser() user: AuthenticatedUser) {
    return this.emailSettings.getCompanySettings(user.companyId);
  }

  @Patch()
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({ summary: 'Update company email notification settings' })
  @ApiOkResponse({ description: 'Updated company email notification settings' })
  updateSettings(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateCompanyEmailNotificationSettingsDto,
  ) {
    return this.emailSettings.updateCompanySettings(
      user.companyId,
      dto.emailEnabled,
    );
  }
}
