import { Injectable, NotImplementedException } from '@nestjs/common';
import type { NotificationProvider } from '../../interfaces/notification-provider.interface.js';
import type { NotificationMessage } from '../../notifications.types.js';

@Injectable()
export class SlackNotificationProvider implements NotificationProvider {
  readonly channel = 'slack' as const;

  async send(_message: NotificationMessage): Promise<void> {
    throw new NotImplementedException(
      'Slack notification delivery is not implemented',
    );
  }
}
