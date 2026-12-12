import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { NotificationProvider } from './interfaces/notification-provider.interface.js';
import {
  NOTIFICATION_PROVIDERS,
  type NotificationChannel,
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
  ): Promise<void> {
    const provider = this.providersByChannel.get(channel);
    if (!provider) {
      throw new NotFoundException(
        `No notification provider registered for channel "${channel}"`,
      );
    }

    await provider.send(message);
  }
}
