import { Body, Controller, Get, Patch, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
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
import { HolidayCountryQueryDto } from './dto/holiday-country-query.dto.js';
import { HolidayYearQueryDto } from './dto/holiday-year-query.dto.js';
import { UpdateCompanySettingsDto } from './dto/update-company-settings.dto.js';
import { HolidaysService } from './holidays.service.js';

@ApiTags('Holidays & Settings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('holidays')
export class HolidaysController {
  constructor(private readonly holidaysService: HolidaysService) {}

  @Get('countries')
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({ summary: 'List countries supported by Nager.Date' })
  @ApiOkResponse({ description: 'Available countries' })
  getAvailableCountries() {
    return this.holidaysService.getAvailableCountries();
  }

  @Get('regions')
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({ summary: 'List regions with public holidays' })
  @ApiOkResponse({ description: 'Available company regions for a country' })
  getAvailableRegions(@Query() query: HolidayCountryQueryDto) {
    return this.holidaysService.getAvailableRegions(query.countryCode);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get the company holiday country and region' })
  @ApiOkResponse({ description: 'Current company holiday settings' })
  getSettings(@CurrentUser() user: AuthenticatedUser) {
    return this.holidaysService.getSettings(user.companyId);
  }

  @Patch('settings')
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({ summary: 'Update the company holiday country and region' })
  @ApiOkResponse({ description: 'Updated company holiday settings' })
  updateSettings(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateCompanySettingsDto,
  ) {
    return this.holidaysService.updateSettings(user.companyId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List public holidays for a year' })
  @ApiOkResponse({ description: 'Public holidays in the configured region' })
  getPublicHolidays(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: HolidayYearQueryDto,
  ) {
    return this.holidaysService.getPublicHolidays(
      user.companyId,
      query.year ?? new Date().getUTCFullYear(),
    );
  }
}
