import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';

export class ConfigureSlackIntegrationDto {
  @ApiPropertyOptional({
    description: 'Whether Slack notifications are enabled',
  })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({
    description:
      'Whether Slack notifications for password reset requests are enabled',
  })
  @IsOptional()
  @IsBoolean()
  passwordResetNotificationsEnabled?: boolean;

  @ApiPropertyOptional({
    format: 'uri',
    nullable: true,
    maxLength: 2048,
    description: 'Slack Incoming Webhook URL; null clears the URL',
  })
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2048)
  webhookUrl?: string | null;

  @ApiPropertyOptional({
    maxLength: 80,
    nullable: true,
    description: 'Optional Slack channel name for display',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  channelName?: string | null;

  @ApiPropertyOptional({
    format: 'uri',
    nullable: true,
    maxLength: 2048,
    description:
      'Separate Slack Incoming Webhook URL for password reset requests',
  })
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2048)
  passwordResetWebhookUrl?: string | null;

  @ApiPropertyOptional({
    maxLength: 80,
    nullable: true,
    description: 'Optional Slack channel name for password reset notifications',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  passwordResetChannelName?: string | null;
}
