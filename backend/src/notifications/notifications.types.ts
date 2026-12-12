export const NOTIFICATION_CHANNELS = ['email', 'slack'] as const;

export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export interface NotificationMessage {
  recipient: string;
  subject?: string;
  text: string;
}

export const NOTIFICATION_PROVIDERS = Symbol('NOTIFICATION_PROVIDERS');
