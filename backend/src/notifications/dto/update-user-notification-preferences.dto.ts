import { IsBoolean } from 'class-validator';

export class UpdateUserNotificationPreferencesDto {
  @IsBoolean()
  emailEnabled!: boolean;
}
