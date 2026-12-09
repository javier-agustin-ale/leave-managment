import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MinLength } from 'class-validator';

export class UpdateCompanySettingsDto {
  @ApiProperty({ example: 'DE', minLength: 2, maxLength: 2 })
  @IsString()
  @Matches(/^[A-Z]{2}$/)
  countryCode!: string;

  @ApiProperty({ example: 'Germany', minLength: 1 })
  @IsString()
  @MinLength(1)
  countryName!: string;
}
