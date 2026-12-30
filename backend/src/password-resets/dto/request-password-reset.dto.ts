import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength } from 'class-validator';

export class RequestPasswordResetDto {
  @ApiProperty({ example: 'employee@company.com', maxLength: 254 })
  @IsString()
  @IsEmail()
  @MaxLength(254)
  email!: string;
}
