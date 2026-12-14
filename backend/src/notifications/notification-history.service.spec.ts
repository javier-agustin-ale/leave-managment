import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationHistoryQueryDto } from './dto/notification-history-query.dto.js';
import { NotificationHistoryService } from './notification-history.service.js';

describe('NotificationHistoryService', () => {
  const create = vi.fn();
  const update = vi.fn();
  const findMany = vi.fn();
  const count = vi.fn();
  let service: NotificationHistoryService;

  beforeEach(() => {
    vi.clearAllMocks();
    create.mockResolvedValue({ id: 'attempt-id' });
    update.mockResolvedValue({});
    findMany.mockResolvedValue([]);
    count.mockResolvedValue(0);
    service = new NotificationHistoryService({
      notificationDelivery: { create, update, findMany, count },
    } as unknown as PrismaService);
  });

  it('creates a PENDING attempt and updates it with a sanitized result', async () => {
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
    expect(create).toHaveBeenCalledWith({
      data: { ...attempt, status: 'PENDING', attemptCount: 1 },
      select: { id: true },
    });

    await service.markFailed('attempt-id', 'http_error');
    expect(update).toHaveBeenCalledWith({
      where: { id: 'attempt-id' },
      data: { status: 'FAILED', errorInfo: 'http_error' },
    });

    await service.markSent('attempt-id');
    expect(update).toHaveBeenLastCalledWith({
      where: { id: 'attempt-id' },
      data: { status: 'SENT', errorInfo: null },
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
