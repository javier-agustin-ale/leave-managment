import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiNoContentResponse,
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
import { ConfigureSlackIntegrationDto } from './dto/configure-slack-integration.dto.js';
import { SlackIntegrationManagementService } from './slack-integration-management.service.js';

@ApiTags('Notifications')
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('notifications/slack-integration')
export class SlackIntegrationController {
  constructor(
    private readonly slackIntegrations: SlackIntegrationManagementService,
  ) {}

  @Get()
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({ summary: 'Get the current company Slack integration status' })
  @ApiOkResponse({ description: 'Safe Slack integration configuration' })
  getConfiguration(@CurrentUser() user: AuthenticatedUser) {
    return this.slackIntegrations.getCompanyConfiguration(user.companyId);
  }

  @Patch()
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({
    summary: 'Configure or update the current company Slack integration',
  })
  @ApiOkResponse({
    description: 'Updated safe Slack integration configuration',
  })
  configure(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ConfigureSlackIntegrationDto,
  ) {
    return this.slackIntegrations.configureCompany(user.companyId, dto);
  }

  @Delete()
  @Roles(Role.ADMINISTRATOR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove the current company Slack integration' })
  @ApiNoContentResponse({ description: 'Slack integration removed' })
  async remove(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    await this.slackIntegrations.removeCompanyConfiguration(user.companyId);
  }

  @Post('test')
  @Roles(Role.ADMINISTRATOR)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Send a test message to the current company Slack webhook',
  })
  @ApiOkResponse({ description: 'Safe test delivery result' })
  testConnection(@CurrentUser() user: AuthenticatedUser) {
    return this.slackIntegrations.testConnection(user.companyId);
  }

  @Post('test-password-reset')
  @Roles(Role.ADMINISTRATOR)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Send a test message to the password reset Slack webhook',
  })
  @ApiOkResponse({ description: 'Safe test delivery result' })
  testPasswordResetConnection(@CurrentUser() user: AuthenticatedUser) {
    return this.slackIntegrations.testPasswordResetConnection(user.companyId);
  }
}
