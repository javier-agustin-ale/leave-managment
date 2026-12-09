import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

export class HolidayCountryQueryDto {
  @ApiProperty({ example: 'DE', minLength: 2, maxLength: 2 })
  @IsString()
  @Matches(/^[A-Z]{2}$/)
  countryCode!: string;
}
