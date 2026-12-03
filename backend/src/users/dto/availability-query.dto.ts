import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsUUID,
  ValidateIf,
} from 'class-validator';

export enum AvailabilityStatus {
  PRESENT = 'PRESENT',
  ABSENT = 'ABSENT',
}

export class AvailabilityQueryDto {
  @ApiPropertyOptional({ format: 'date-time' })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ enum: AvailabilityStatus })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsEnum(AvailabilityStatus)
  status?: AvailabilityStatus;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsUUID()
  teamLeaderId?: string;
}
