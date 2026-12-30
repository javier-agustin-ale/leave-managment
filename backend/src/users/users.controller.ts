import {
  Body,
  Controller,
  Delete,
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
import { AvailabilityQueryDto } from './dto/availability-query.dto.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UserAvailability, UsersService } from './users.service.js';

@ApiTags('Users')
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({ summary: 'Create a user' })
  @ApiCreatedResponse({
    description:
      'The created user without a password hash, including the temporary password shown only once',
  })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateUserDto) {
    return this.usersService.create(user.companyId, dto);
  }

  @Get()
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({ summary: 'List all users' })
  @ApiOkResponse({ description: 'Users without passwords' })
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.list(user.companyId);
  }

  @Get('availability')
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({ summary: 'Get the company-wide availability board' })
  @ApiOkResponse({ description: 'Active users with approved leave overlaps' })
  getAvailability(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: AvailabilityQueryDto,
  ): Promise<UserAvailability[]> {
    return this.usersService.getAvailability(user.companyId, query);
  }

  @Patch(':id')
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({ summary: 'Update a user' })
  @ApiOkResponse({ description: 'The updated user without a password' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.usersService.update(user.companyId, id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({ summary: 'Deactivate a user' })
  @ApiOkResponse({ description: 'The deactivated user without a password' })
  deactivate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.usersService.deactivate(user.companyId, id);
  }
}
