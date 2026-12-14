import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationHistoryQueryDto } from './dto/notification-history-query.dto.js';
import { NotificationHistoryService } from './notification-history.service.js';

describe('NotificationHistoryService', () => {
  const upsert = vi.fn();
  const updateMany = vi.fn();
  const findMany = vi.fn();
  const count = vi.fn();
  let service: NotificationHistoryService;

  beforeEach(() => {
    vi.clearAllMocks();
    upsert.mockResolvedValue({ id: 'attempt-id' });
    updateMany.mockResolvedValue({ count: 1 });
    findMany.mockResolvedValue([]);
    count.mockResolvedValue(0);
    service = new NotificationHistoryService({
      notificationDelivery: { upsert, updateMany, findMany, count },
    } as unknown as PrismaService);
  });

  it('upserts by the logical delivery key so duplicate events reuse one row', async () => {
    const attempt = {
      companyId: 'company-id',
      leaveRequestId: 'leave-request-id',
      recipientUserId: 'recipient-id',
      channel: 'email' as const,
      eventType: 'LEAVE_REQUEST_CREATED' as const,
    };

    await expect(service.createAttempt(attempt)).resolves.toEqual({
      id: 'attempt-id',
    });
    expect(upsert).toHaveBeenCalledWith({
      where: {
        companyId_leaveRequestId_recipientUserId_channel_eventType: attempt,
      },
      create: attempt,
      update: {},
      select: { id: true },
    });
  });

  it('claims a due row once and increments the count atomically', async () => {
    const candidate = {
      id: 'attempt-id',
      companyId: 'company-id',
      leaveRequestId: 'leave-request-id',
      recipientUserId: 'recipient-id',
      channel: 'email',
      eventType: 'LEAVE_REQUEST_CREATED',
      attemptCount: 0,
    };
    findMany.mockResolvedValue([candidate]);
    updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    const firstClaim = await service.claimDue('attempt-id', 1);
    const duplicateClaim = await service.claimDue('attempt-id', 1);

    expect(firstClaim).toHaveLength(1);
    expect(firstClaim[0]).toMatchObject({
      id: 'attempt-id',
      attemptCount: 1,
    });
    expect(duplicateClaim).toEqual([]);
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'attempt-id',
          status: 'PENDING',
          attemptCount: { lt: 3 },
        }),
        data: {
          lockedAt: expect.any(Date),
          attemptCount: { increment: 1 },
        },
      }),
    );
  });

  it('schedules exponential retries and marks the maximum attempt as permanent failure', async () => {
    const startedAt = Date.now();
    const delivery = {
      id: 'attempt-id',
      companyId: 'company-id',
      leaveRequestId: 'leave-request-id',
      recipientUserId: 'recipient-id',
      channel: 'email' as const,
      eventType: 'LEAVE_REQUEST_CREATED' as const,
      attemptCount: 1,
      lockedAt: new Date(),
    };

    await service.markFailed(delivery, 'http_error');
    let update = updateMany.mock.calls.at(-1)?.[0];
    expect(update?.data).toMatchObject({
      status: 'PENDING',
      errorInfo: 'http_error',
      lockedAt: null,
    });
    const firstRetryAt = update?.data?.nextAttemptAt;
    expect(firstRetryAt).toBeInstanceOf(Date);
    if (!(firstRetryAt instanceof Date)) {
      throw new Error('Expected the first retry time to be set');
    }
    expect(firstRetryAt.getTime()).toBeGreaterThanOrEqual(startedAt + 30_000);

    const secondStartedAt = Date.now();
    await service.markFailed({ ...delivery, attemptCount: 2 }, 'http_error');
    update = updateMany.mock.calls.at(-1)?.[0];
    const secondRetryAt = update?.data?.nextAttemptAt;
    expect(secondRetryAt).toBeInstanceOf(Date);
    if (!(secondRetryAt instanceof Date)) {
      throw new Error('Expected the second retry time to be set');
    }
    expect(secondRetryAt.getTime()).toBeGreaterThanOrEqual(
      secondStartedAt + 60_000,
    );

    await service.markFailed(
      { ...delivery, attemptCount: 3 },
      'transport_error',
    );
    update = updateMany.mock.calls.at(-1)?.[0];
    expect(update?.data).toMatchObject({
      status: 'FAILED',
      errorInfo: 'transport_error',
      nextAttemptAt: null,
      lockedAt: null,
    });

    await service.claimDue();
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: 'PENDING',
          attemptCount: { lt: 3 },
        }),
      }),
    );
  });

  it('marks unrecoverable notification metadata as permanently failed', async () => {
    const delivery = {
      id: 'attempt-id',
      companyId: 'company-id',
      leaveRequestId: null,
      recipientUserId: null,
      channel: 'email' as const,
      eventType: 'LEAVE_REQUEST_CREATED' as const,
      attemptCount: 1,
      lockedAt: new Date(),
    };

    await service.markPermanentlyFailed(delivery, 'invalid_message');

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'attempt-id', lockedAt: delivery.lockedAt },
      data: {
        status: 'FAILED',
        errorInfo: 'invalid_message',
        nextAttemptAt: null,
        lockedAt: null,
      },
    });
  });

  it('does not retry provider failures known to be permanent', async () => {
    const delivery = {
      id: 'attempt-id',
      companyId: 'company-id',
      leaveRequestId: 'leave-request-id',
      recipientUserId: 'recipient-id',
      channel: 'email' as const,
      eventType: 'LEAVE_REQUEST_CREATED' as const,
      attemptCount: 1,
      lockedAt: new Date(),
    };

    await service.markFailed(delivery, 'invalid_message');

    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          status: 'FAILED',
          errorInfo: 'invalid_message',
          nextAttemptAt: null,
          lockedAt: null,
        },
      }),
    );
  });

  it('marks a claimed delivery SENT without removing its delivery record', async () => {
    const delivery = {
      id: 'attempt-id',
      companyId: 'company-id',
      leaveRequestId: 'leave-request-id',
      recipientUserId: 'recipient-id',
      channel: 'email' as const,
      eventType: 'LEAVE_REQUEST_CREATED' as const,
      attemptCount: 2,
      lockedAt: new Date(),
    };

    await service.markSent(delivery);

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'attempt-id', lockedAt: delivery.lockedAt },
      data: {
        status: 'SENT',
        errorInfo: null,
        nextAttemptAt: null,
        lockedAt: null,
      },
    });
  });

  it('limits history to the requested company and returns a stable page', async () => {
    count.mockResolvedValue(23);
    const query = Object.assign(new NotificationHistoryQueryDto(), {
      page: 2,
      limit: 10,
    });

    await expect(
      service.getCompanyHistory('authenticated-company-id', query),
    ).resolves.toEqual({
      items: [],
      page: 2,
      limit: 10,
      total: 23,
      totalPages: 3,
    });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { companyId: 'authenticated-company-id' },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: 10,
        take: 10,
      }),
    );
    expect(count).toHaveBeenCalledWith({
      where: { companyId: 'authenticated-company-id' },
    });
  });
});
