import { Injectable, NotImplementedException } from '@nestjs/common';
import type { NotificationProvider } from '../../interfaces/notification-provider.interface.js';
import type { NotificationMessage } from '../../notifications.types.js';

@Injectable()
export class EmailNotificationProvider implements NotificationProvider {
  readonly channel = 'email' as const;

  async send(_message: NotificationMessage): Promise<void> {
    throw new NotImplementedException(
      'Email notification delivery is not implemented',
    );
  }
}
