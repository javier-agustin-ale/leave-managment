export const NOTIFICATION_CHANNELS = ['email', 'slack'] as const;

export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const NOTIFICATION_FAILURE_CODES = [
  'configuration_error',
  'http_error',
  'invalid_message',
  'invalid_response',
  'missing_company_context',
  'not_configured',
  'provider_unavailable',
  'request_timeout',
  'transport_error',
  'not_implemented',
] as const;

export type NotificationFailureCode =
  (typeof NOTIFICATION_FAILURE_CODES)[number];

export type NotificationDeliveryResult =
  { success: true } | { success: false; code: NotificationFailureCode };

export interface NotificationLink {
  label: string;
  url: string;
}

export interface NotificationMessage {
  companyId: string;
  recipient: string;
  subject?: string;
  text: string;
  html?: string;
  links?: NotificationLink[];
}

export const NOTIFICATION_PROVIDERS = Symbol('NOTIFICATION_PROVIDERS');
