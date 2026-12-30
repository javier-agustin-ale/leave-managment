import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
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
import { RequestPasswordResetDto } from './dto/request-password-reset.dto.js';
import { PasswordResetsService } from './password-resets.service.js';

@ApiTags('Password resets')
@Controller('password-resets')
export class PasswordResetsController {
  constructor(private readonly passwordResetsService: PasswordResetsService) {}

  @Post('request')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Request a password reset for an employee account',
  })
  @ApiAcceptedResponse({
    description:
      'Generic response that does not reveal whether the account exists or is active',
  })
  requestReset(@Body() dto: RequestPasswordResetDto) {
    return this.passwordResetsService.requestReset(dto.email);
  }

  @Get('requests')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMINISTRATOR)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'List pending password reset requests for the company',
  })
  @ApiOkResponse({ description: 'Pending password reset requests' })
  listPendingRequests(@CurrentUser() user: AuthenticatedUser) {
    return this.passwordResetsService.listPendingRequests(user.companyId);
  }

  @Post('requests/:id/approve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMINISTRATOR)
  @ApiCookieAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Approve a password reset request and generate a temporary password',
  })
  @ApiOkResponse({
    description:
      'Approved request and temporary password, returned only once to the administrator',
  })
  approveRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) requestId: string,
  ) {
    return this.passwordResetsService.approveRequest(
      user.companyId,
      requestId,
      user.id,
    );
  }
}
