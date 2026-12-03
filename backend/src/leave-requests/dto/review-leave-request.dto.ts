import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LeaveStatus } from '@prisma/client';
import { IsIn, IsString, ValidateIf } from 'class-validator';

const reviewableStatuses = [LeaveStatus.APPROVED, LeaveStatus.REJECTED] as const;

export class ReviewLeaveRequestDto {
  @ApiProperty({ enum: reviewableStatuses })
  @IsIn(reviewableStatuses)
  status!: (typeof reviewableStatuses)[number];

  @ApiPropertyOptional()
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString()
  reviewerComment?: string;
}
