import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  Matches,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class UpdateCompanySettingsDto {
  @ApiProperty({ example: 'DE', minLength: 2, maxLength: 2 })
  @IsString()
  @Matches(/^[A-Z]{2}$/)
  countryCode!: string;

  @ApiProperty({ example: 'Germany', minLength: 1 })
  @IsString()
  @MinLength(1)
  countryName!: string;

  @ApiProperty({
    example: 'DE-BE',
    nullable: true,
    required: false,
    description: 'Nager.Date region code, such as a German state code',
  })
  @ValidateIf((_object, value: unknown) => value !== undefined && value !== null)
  @IsString()
  @Matches(/^[A-Z]{2}-[A-Z0-9]{1,6}$/)
  regionCode?: string | null;
}
