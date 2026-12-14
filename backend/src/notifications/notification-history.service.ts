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

const MAX_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 30_000;
const CLAIM_BATCH_SIZE = 20;
const CLAIM_LEASE_MS = 60_000;
const PERMANENT_FAILURE_CODES = new Set<NotificationFailureCode>([
  'invalid_message',
  'missing_company_context',
  'not_implemented',
]);

export interface CreateNotificationAttempt {
  companyId: string;
  leaveRequestId: string;
  recipientUserId: string;
  channel: NotificationChannel;
  eventType: NotificationEventType;
}

export interface ClaimedNotificationDelivery {
  id: string;
  companyId: string;
  leaveRequestId: string | null;
  recipientUserId: string | null;
  channel: NotificationChannel;
  eventType: NotificationEventType;
  attemptCount: number;
  lockedAt: Date;
}

@Injectable()
export class NotificationHistoryService {
  constructor(private readonly prisma: PrismaService) {}

  async createAttempt(
    attempt: CreateNotificationAttempt,
  ): Promise<{ id: string }> {
    return this.prisma.notificationDelivery.upsert({
      where: {
        companyId_leaveRequestId_recipientUserId_channel_eventType: {
          companyId: attempt.companyId,
          leaveRequestId: attempt.leaveRequestId,
          recipientUserId: attempt.recipientUserId,
          channel: attempt.channel,
          eventType: attempt.eventType,
        },
      },
      create: attempt,
      update: {},
      select: { id: true },
    });
  }

  async claimDue(
    id?: string,
    limit = CLAIM_BATCH_SIZE,
  ): Promise<ClaimedNotificationDelivery[]> {
    const now = new Date();
    const staleLockThreshold = new Date(now.getTime() - CLAIM_LEASE_MS);
    const where = {
      ...(id ? { id } : {}),
      status: 'PENDING' as const,
      attemptCount: { lt: MAX_ATTEMPTS },
      nextAttemptAt: { lte: now },
      OR: [{ lockedAt: null }, { lockedAt: { lt: staleLockThreshold } }],
    };
    const candidates = await this.prisma.notificationDelivery.findMany({
      where,
      orderBy: [{ nextAttemptAt: 'asc' }, { createdAt: 'asc' }],
      take: id ? 1 : limit,
      select: {
        id: true,
        companyId: true,
        leaveRequestId: true,
        recipientUserId: true,
        channel: true,
        eventType: true,
        attemptCount: true,
      },
    });

    const claims = await Promise.all(
      candidates.map(async (candidate) => {
        const claimed = await this.prisma.notificationDelivery.updateMany({
          where: {
            id: candidate.id,
            ...where,
          },
          data: {
            lockedAt: now,
            attemptCount: { increment: 1 },
          },
        });
        return claimed.count === 1
          ? {
              ...candidate,
              attemptCount: candidate.attemptCount + 1,
              lockedAt: now,
            }
          : null;
      }),
    );

    return claims.filter(
      (claim): claim is ClaimedNotificationDelivery => claim !== null,
    );
  }

  async markSent(delivery: ClaimedNotificationDelivery): Promise<void> {
    await this.prisma.notificationDelivery.updateMany({
      where: { id: delivery.id, lockedAt: delivery.lockedAt },
      data: {
        status: 'SENT',
        errorInfo: null,
        nextAttemptAt: null,
        lockedAt: null,
      },
    });
  }

  async markFailed(
    delivery: ClaimedNotificationDelivery,
    errorCode: NotificationFailureCode,
  ): Promise<void> {
    const permanent =
      delivery.attemptCount >= MAX_ATTEMPTS ||
      PERMANENT_FAILURE_CODES.has(errorCode);
    const retryDelay = RETRY_BASE_DELAY_MS * 2 ** (delivery.attemptCount - 1);
    await this.prisma.notificationDelivery.updateMany({
      where: { id: delivery.id, lockedAt: delivery.lockedAt },
      data: {
        status: permanent ? 'FAILED' : 'PENDING',
        errorInfo: errorCode,
        nextAttemptAt: permanent ? null : new Date(Date.now() + retryDelay),
        lockedAt: null,
      },
    });
  }

  async markPermanentlyFailed(
    delivery: ClaimedNotificationDelivery,
    errorCode: NotificationFailureCode,
  ): Promise<void> {
    await this.prisma.notificationDelivery.updateMany({
      where: { id: delivery.id, lockedAt: delivery.lockedAt },
      data: {
        status: 'FAILED',
        errorInfo: errorCode,
        nextAttemptAt: null,
        lockedAt: null,
      },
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
          nextAttemptAt: true,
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
