import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface.js';
import { UpdateUserNotificationPreferencesDto } from './dto/update-user-notification-preferences.dto.js';
import { UserNotificationPreferencesService } from './user-notification-preferences.service.js';

@ApiTags('Notifications')
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('notifications/my-preferences')
export class UserNotificationPreferencesController {
  constructor(
    private readonly preferences: UserNotificationPreferencesService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get the current user notification preferences' })
  @ApiOkResponse({ description: 'Current user notification preferences' })
  getPreferences(@CurrentUser() user: AuthenticatedUser) {
    return this.preferences.getPreferences(user.id, user.companyId);
  }

  @Patch()
  @ApiOperation({ summary: 'Update the current user notification preferences' })
  @ApiOkResponse({ description: 'Updated user notification preferences' })
  updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateUserNotificationPreferencesDto,
  ) {
    return this.preferences.updatePreferences(
      user.id,
      user.companyId,
      dto.emailEnabled,
    );
  }
}
