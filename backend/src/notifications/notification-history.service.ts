import { Injectable } from '@nestjs/common';
import type {
  NotificationChannel,
  NotificationEventType,
} from '@prisma/client';
import type { NotificationDeliveryResult } from './notifications.types.js';
import type { NotificationHistoryQueryDto } from './dto/notification-history-query.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';

type NotificationFailureCode = Extract<
  NotificationDeliveryResult,
  { success: false }
>['code'];

export interface CreateNotificationAttempt {
  companyId: string;
  leaveRequestId?: string | null;
  recipientUserId?: string | null;
  channel: NotificationChannel;
  eventType: NotificationEventType;
}

@Injectable()
export class NotificationHistoryService {
  constructor(private readonly prisma: PrismaService) {}

  async createAttempt(
    attempt: CreateNotificationAttempt,
  ): Promise<{ id: string }> {
    return this.prisma.notificationDelivery.create({
      data: {
        ...attempt,
        status: 'PENDING',
        attemptCount: 1,
      },
      select: { id: true },
    });
  }

  async markSent(id: string): Promise<void> {
    await this.prisma.notificationDelivery.update({
      where: { id },
      data: { status: 'SENT', errorInfo: null },
    });
  }

  async markFailed(
    id: string,
    errorCode: NotificationFailureCode,
  ): Promise<void> {
    await this.prisma.notificationDelivery.update({
      where: { id },
      data: { status: 'FAILED', errorInfo: errorCode },
    });
  }

  async getCompanyHistory(
    companyId: string,
    query: NotificationHistoryQueryDto,
  ) {
    const skip = (query.page - 1) * query.limit;
    const where = { companyId };
    const [items, total] = await Promise.all([
      this.prisma.notificationDelivery.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: query.limit,
        select: {
          id: true,
          leaveRequestId: true,
          recipientUserId: true,
          channel: true,
          eventType: true,
          status: true,
          errorInfo: true,
          attemptCount: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.notificationDelivery.count({ where }),
    ]);

    return {
      items,
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    };
  }
}
