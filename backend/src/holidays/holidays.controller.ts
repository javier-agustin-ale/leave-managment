import { Body, Controller, Get, Patch, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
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

  @Get('settings')
  @ApiOperation({ summary: 'Get the company holiday country' })
  @ApiOkResponse({ description: 'Current company country settings' })
  getSettings() {
    return this.holidaysService.getSettings();
  }

  @Patch('settings')
  @Roles(Role.ADMINISTRATOR)
  @ApiOperation({ summary: 'Update the company holiday country' })
  @ApiOkResponse({ description: 'Updated company country settings' })
  updateSettings(@Body() dto: UpdateCompanySettingsDto) {
    return this.holidaysService.updateSettings(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List public holidays for a year' })
  @ApiOkResponse({ description: 'Public holidays in the configured country' })
  getPublicHolidays(@Query() query: HolidayYearQueryDto) {
    return this.holidaysService.getPublicHolidays(
      query.year ?? new Date().getUTCFullYear(),
    );
  }
}
