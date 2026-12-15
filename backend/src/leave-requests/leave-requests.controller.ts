import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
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
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto.js';
import { LeaveBalanceQueryDto } from './dto/leave-balance-query.dto.js';
import { ReviewLeaveRequestDto } from './dto/review-leave-request.dto.js';
import { LeaveRequestsService } from './leave-requests.service.js';

@ApiTags('Leave Requests')
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('leave-requests')
export class LeaveRequestsController {
  constructor(private readonly leaveRequestsService: LeaveRequestsService) {}

  @Get('my-balance')
  @Roles(Role.EMPLOYEE, Role.TEAM_LEADER)
  @ApiOperation({ summary: 'Get the current user leave balances for a year' })
  @ApiOkResponse({ description: 'Annual leave balances for the current user' })
  getMyBalance(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: LeaveBalanceQueryDto,
  ) {
    return this.leaveRequestsService.getUserBalance(
      user.companyId,
      user.id,
      query.year,
    );
  }

  @Get('my-requests')
  @Roles(Role.EMPLOYEE, Role.TEAM_LEADER)
  @ApiOperation({ summary: 'List the current user leave requests' })
  @ApiOkResponse({ description: 'Leave requests created by the current user' })
  getMyRequests(@CurrentUser() user: AuthenticatedUser) {
    return this.leaveRequestsService.getMyRequests(user.companyId, user.id);
  }

  @Post()
  @Roles(Role.EMPLOYEE, Role.TEAM_LEADER)
  @ApiOperation({ summary: 'Create a leave request' })
  @ApiCreatedResponse({ description: 'The created leave request' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateLeaveRequestDto,
  ) {
    return this.leaveRequestsService.createLeaveRequest(
      user.companyId,
      user.id,
      dto,
    );
  }

  @Get('backup-reviewers')
  @Roles(Role.EMPLOYEE, Role.TEAM_LEADER)
  @ApiOperation({
    summary: 'List eligible backup team leaders for the current user',
  })
  @ApiOkResponse({
    description: 'Active team leaders eligible for request review',
  })
  getBackupReviewers(@CurrentUser() user: AuthenticatedUser) {
    return this.leaveRequestsService.getBackupReviewers(
      user.companyId,
      user.id,
    );
  }

  @Patch(':id/cancel')
  @Roles(Role.EMPLOYEE, Role.TEAM_LEADER)
  @ApiOperation({ summary: 'Cancel a pending leave request' })
  @ApiOkResponse({ description: 'The cancelled leave request' })
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.leaveRequestsService.cancelLeaveRequest(
      user.companyId,
      id,
      user.id,
    );
  }

  @Get('team-pending')
  @Roles(Role.TEAM_LEADER)
  @ApiOperation({ summary: 'List pending leave requests from team members' })
  @ApiOkResponse({ description: 'Pending leave requests from team members' })
  getTeamPending(@CurrentUser() user: AuthenticatedUser) {
    return this.leaveRequestsService.getTeamPendingRequests(
      user.companyId,
      user.id,
    );
  }

  @Get('pending-count')
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({ summary: 'Count pending leave requests for the company' })
  @ApiOkResponse({ description: 'Number of leave requests awaiting approval' })
  countPendingRequests(@CurrentUser() user: AuthenticatedUser): Promise<number> {
    return this.leaveRequestsService.countPendingRequests(user.companyId);
  }

  @Get('admin-pending')
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({
    summary: 'List pending requests from top-level team leaders',
  })
  @ApiOkResponse({ description: 'Pending requests for administrator review' })
  getAdminPending(@CurrentUser() user: AuthenticatedUser) {
    return this.leaveRequestsService.getAdminPendingRequests(user.companyId);
  }

  @Patch(':id/review')
  @Roles(Role.TEAM_LEADER)
  @ApiOperation({ summary: 'Approve or reject a team member leave request' })
  @ApiOkResponse({ description: 'The reviewed leave request' })
  review(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ReviewLeaveRequestDto,
  ) {
    return this.leaveRequestsService.reviewLeaveRequest(
      user.companyId,
      id,
      user.id,
      dto,
    );
  }

  @Patch(':id/admin-review')
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({
    summary: 'Approve or reject a top-level team leader request',
  })
  @ApiOkResponse({ description: 'The reviewed leave request' })
  reviewAdmin(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ReviewLeaveRequestDto,
  ) {
    return this.leaveRequestsService.reviewAdminRequest(
      user.companyId,
      id,
      user.id,
      dto,
    );
  }
}
