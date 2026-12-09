import {
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { LeaveStatus, LeaveType } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto.js';
import { ReviewLeaveRequestDto } from './dto/review-leave-request.dto.js';
import { LeaveRequestsService } from './leave-requests.service.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('LeaveRequestsService workflows', () => {
  const findMany = vi.fn();
  const findFirst = vi.fn();
  const findUniqueUser = vi.fn();
  const findUniqueRequest = vi.fn();
  const create = vi.fn();
  const update = vi.fn();
  const getPublicHolidays = vi.fn();
  let service: LeaveRequestsService;

  beforeEach(() => {
    vi.clearAllMocks();
    getPublicHolidays.mockResolvedValue([]);
    service = new LeaveRequestsService({
      user: { findUnique: findUniqueUser },
      leaveRequest: {
        findMany,
        findFirst,
        findUnique: findUniqueRequest,
        create,
        update,
      },
    } as unknown as PrismaService, {
      getPublicHolidays,
    } as unknown as HolidaysService);
  });

  it('creates a vacation request with calculated working days', async () => {
    const dto: CreateLeaveRequestDto = {
      type: LeaveType.VACATION,
      startDate: '2026-03-09',
      endDate: '2026-03-11',
      reason: 'Travel',
    };
    const request = { id: 'request-id', workingDays: 3 };
    getPublicHolidays.mockResolvedValue([
      { date: '2026-03-10', localName: 'Holiday', name: 'Holiday' },
    ]);
    findFirst.mockResolvedValue(null);
    findUniqueUser.mockResolvedValue({
      annualVacationAllowance: 20,
      leaveRequests: [],
    });
    create.mockResolvedValue(request);

    await expect(service.createLeaveRequest('user-id', dto)).resolves.toEqual(
      request,
    );

    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: { in: [LeaveStatus.PENDING, LeaveStatus.APPROVED] },
          startDate: { lte: new Date('2026-03-11T00:00:00.000Z') },
          endDate: { gte: new Date('2026-03-09T00:00:00.000Z') },
        }),
      }),
    );
    expect(create).toHaveBeenCalledWith({
      data: {
        userId: 'user-id',
        type: LeaveType.VACATION,
        startDate: new Date('2026-03-09T00:00:00.000Z'),
        endDate: new Date('2026-03-11T00:00:00.000Z'),
        workingDays: 2,
        reason: 'Travel',
      },
    });
  });

  it('rejects invalid date ranges, weekends, overlaps, and insufficient balance', async () => {
    const validDto: CreateLeaveRequestDto = {
      type: LeaveType.PERSONAL,
      startDate: '2026-03-09',
      endDate: '2026-03-09',
    };

    await expect(
      service.createLeaveRequest('user-id', {
        type: LeaveType.PERSONAL,
        startDate: '2026-03-10',
        endDate: '2026-03-09',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createLeaveRequest('user-id', {
        type: LeaveType.PERSONAL,
        startDate: '2026-03-07',
        endDate: '2026-03-08',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(findFirst).not.toHaveBeenCalled();

    findFirst.mockResolvedValue({ id: 'overlapping-request' });
    await expect(
      service.createLeaveRequest('user-id', validDto),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(create).not.toHaveBeenCalled();

    findFirst.mockResolvedValue(null);
    findUniqueUser.mockResolvedValue({
      annualVacationAllowance: 1,
      leaveRequests: [],
    });
    await expect(
      service.createLeaveRequest('user-id', {
        type: LeaveType.VACATION,
        startDate: '2026-03-09',
        endDate: '2026-03-10',
      }),
    ).rejects.toThrow('Insufficient vacation days available');
    expect(create).not.toHaveBeenCalled();
  });

  it('cancels only the current user pending request', async () => {
    findUniqueRequest.mockResolvedValue({
      id: 'request-id',
      userId: 'user-id',
      status: LeaveStatus.PENDING,
    });
    update.mockResolvedValue({
      id: 'request-id',
      status: LeaveStatus.CANCELLED,
    });

    await expect(
      service.cancelLeaveRequest('request-id', 'user-id'),
    ).resolves.toEqual({
      id: 'request-id',
      status: LeaveStatus.CANCELLED,
    });
    expect(update).toHaveBeenCalledWith({
      where: { id: 'request-id' },
      data: { status: LeaveStatus.CANCELLED },
    });

    findUniqueRequest.mockResolvedValue({
      id: 'request-id',
      userId: 'another-user',
      status: LeaveStatus.PENDING,
    });
    await expect(
      service.cancelLeaveRequest('request-id', 'user-id'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('returns pending requests only for the current team leader and reviews team requests', async () => {
    findMany.mockResolvedValue([]);
    await service.getTeamPendingRequests('leader-id');
    expect(findMany).toHaveBeenCalledWith({
      where: {
        status: LeaveStatus.PENDING,
        user: { is: { teamLeaderId: 'leader-id' } },
      },
      include: { user: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });

    findUniqueRequest.mockResolvedValue({
      id: 'request-id',
      status: LeaveStatus.PENDING,
      user: { teamLeaderId: 'leader-id' },
    });
    const review: ReviewLeaveRequestDto = {
      status: LeaveStatus.APPROVED,
      reviewerComment: 'Approved',
    };
    await service.reviewLeaveRequest('request-id', 'leader-id', review);
    expect(update).toHaveBeenCalledWith({
      where: { id: 'request-id' },
      data: {
        status: LeaveStatus.APPROVED,
        reviewerComment: 'Approved',
      },
    });

    findUniqueRequest.mockResolvedValue({
      id: 'request-id',
      status: LeaveStatus.PENDING,
      user: { teamLeaderId: 'other-leader' },
    });
    await expect(
      service.reviewLeaveRequest('request-id', 'leader-id', review),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
