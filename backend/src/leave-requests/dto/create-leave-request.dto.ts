import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LeaveType } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsString,
  IsUUID,
  ValidateIf,
} from 'class-validator';

export class CreateLeaveRequestDto {
  @ApiProperty({ enum: LeaveType, enumName: 'LeaveType' })
  @IsEnum(LeaveType)
  type!: LeaveType;

  @ApiProperty({ format: 'date-time' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ format: 'date-time' })
  @IsDateString()
  endDate!: string;

  @ApiPropertyOptional()
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsUUID()
  backupTeamLeaderId?: string;
}
