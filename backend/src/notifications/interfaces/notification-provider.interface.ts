import type {
  NotificationChannel,
  NotificationDeliveryResult,
  NotificationMessage,
} from '../notifications.types.js';

export interface NotificationProvider {
  readonly channel: NotificationChannel;
  send: (message: NotificationMessage) => Promise<NotificationDeliveryResult>;
  testConnection?: (companyId: string) => Promise<NotificationDeliveryResult>;
}
