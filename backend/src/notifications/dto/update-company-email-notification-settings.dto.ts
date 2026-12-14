import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateCompanyEmailNotificationSettingsDto {
  @ApiProperty({
    description: 'Whether company email notifications are enabled',
  })
  @IsBoolean()
  emailEnabled!: boolean;
}
