import { ApiProperty } from '@nestjs/swagger';
import { Role } from '@prisma/client';

export class UserProfileDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  companyId!: string;

  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty()
  fullName!: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  role!: Role;

  @ApiProperty({ type: String, nullable: true })
  teamLeaderId!: string | null;

  @ApiProperty({ minimum: 0 })
  annualVacationAllowance!: number;

  @ApiProperty()
  mustChangePassword!: boolean;
}

export class LoginResponseDto {
  @ApiProperty({ type: UserProfileDto })
  user!: UserProfileDto;
}
