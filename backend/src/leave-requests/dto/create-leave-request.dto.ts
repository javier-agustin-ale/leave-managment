import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LeaveType } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  ValidateIf,
} from 'class-validator';

export const REQUESTABLE_LEAVE_TYPES = [
  LeaveType.VACATION,
  LeaveType.SICK,
  LeaveType.CHILD_SICK,
  LeaveType.EDUCATIONAL_LEAVE,
  LeaveType.FAMILY_CARE,
] as const;

export type RequestableLeaveType = (typeof REQUESTABLE_LEAVE_TYPES)[number];

export class CreateLeaveRequestDto {
  @ApiProperty({
    enum: REQUESTABLE_LEAVE_TYPES,
    enumName: 'RequestableLeaveType',
  })
  @IsIn(REQUESTABLE_LEAVE_TYPES)
  type!: RequestableLeaveType;

  @ApiProperty({ format: 'date-time' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ format: 'date-time' })
  @IsDateString()
  endDate!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  startAfternoon?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  endMorning?: boolean;

  @ApiPropertyOptional()
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsUUID()
  backupTeamLeaderId?: string;
}
