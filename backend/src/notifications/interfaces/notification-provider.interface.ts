import type {
  NotificationChannel,
  NotificationMessage,
} from '../notifications.types.js';

export interface NotificationProvider {
  readonly channel: NotificationChannel;
  send: (message: NotificationMessage) => Promise<void>;
}
