import { Inject, Injectable } from '@nestjs/common';
import type { NotificationProvider } from './interfaces/notification-provider.interface.js';
import {
  NOTIFICATION_PROVIDERS,
  type NotificationChannel,
  type NotificationDeliveryResult,
  type NotificationMessage,
} from './notifications.types.js';

@Injectable()
export class NotificationsService {
  private readonly providersByChannel: ReadonlyMap<
    NotificationChannel,
    NotificationProvider
  >;

  constructor(
    @Inject(NOTIFICATION_PROVIDERS)
    providers: readonly NotificationProvider[],
  ) {
    const providersByChannel = new Map<
      NotificationChannel,
      NotificationProvider
    >();

    for (const provider of providers) {
      if (providersByChannel.has(provider.channel)) {
        throw new Error(
          `Multiple notification providers registered for channel "${provider.channel}"`,
        );
      }
      providersByChannel.set(provider.channel, provider);
    }

    this.providersByChannel = providersByChannel;
  }

  async send(
    channel: NotificationChannel,
    message: NotificationMessage,
  ): Promise<NotificationDeliveryResult> {
    const provider = this.providersByChannel.get(channel);
    if (!provider) {
      return { success: false, code: 'provider_unavailable' };
    }

    return provider.send(message);
  }

  async testConnection(
    channel: NotificationChannel,
    companyId: string,
  ): Promise<NotificationDeliveryResult> {
    const provider = this.providersByChannel.get(channel);
    if (!provider?.testConnection) {
      return { success: false, code: 'provider_unavailable' };
    }

    return provider.testConnection(companyId);
  }
}
