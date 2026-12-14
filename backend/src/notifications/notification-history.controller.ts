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
import { NotificationHistoryQueryDto } from './dto/notification-history-query.dto.js';
import { NotificationHistoryService } from './notification-history.service.js';

@ApiTags('Notifications')
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('notifications/history')
export class NotificationHistoryController {
  constructor(private readonly history: NotificationHistoryService) {}

  @Get()
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({
    summary: 'List notification delivery history for the company',
  })
  @ApiOkResponse({ description: 'Paginated notification delivery history' })
  getHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: NotificationHistoryQueryDto,
  ) {
    return this.history.getCompanyHistory(user.companyId, query);
  }
}
