import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { LeaveStatus, LeaveType, Role } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto.js';
import { ReviewLeaveRequestDto } from './dto/review-leave-request.dto.js';
import { LeaveRequestsService } from './leave-requests.service.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('LeaveRequestsService workflows', () => {
  const findMany = vi.fn();
  const findFirst = vi.fn();
  const findFirstUser = vi.fn();
  const findUniqueUser = vi.fn();
  const findUniqueRequest = vi.fn();
  const create = vi.fn();
  const update = vi.fn();
  const updateMany = vi.fn();
  const getPublicHolidays = vi.fn();
  let service: LeaveRequestsService;

  beforeEach(() => {
    vi.clearAllMocks();
    findMany.mockResolvedValue([]);
    getPublicHolidays.mockResolvedValue([]);
    service = new LeaveRequestsService(
      {
        user: { findUnique: findUniqueUser, findFirst: findFirstUser },
        leaveRequest: {
          findMany,
          findFirst,
          findUnique: findUniqueRequest,
          create,
          update,
          updateMany,
        },
      } as unknown as PrismaService,
      {
        getPublicHolidays,
      } as unknown as HolidaysService,
    );
  });

  it('creates a vacation request with calculated working days', async () => {
    const dto: CreateLeaveRequestDto = {
      type: LeaveType.VACATION,
      startDate: '2026-03-09',
      endDate: '2026-03-11',
      startAfternoon: true,
      endMorning: true,
      reason: 'Travel',
    };
    const request = { id: 'request-id', workingDays: 3 };
    getPublicHolidays.mockResolvedValue([
      { date: '2026-03-10', localName: 'Holiday', name: 'Holiday' },
    ]);
    findUniqueUser.mockResolvedValue({
      annualVacationAllowance: 20,
      childCount: 0,
      leaveRequests: [],
    });
    create.mockResolvedValue(request);

    await expect(service.createLeaveRequest('user-id', dto)).resolves.toEqual(
      request,
    );

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: { in: [LeaveStatus.PENDING, LeaveStatus.APPROVED] },
          startDate: { lte: new Date('2026-03-11T00:00:00.000Z') },
          endDate: { gte: new Date('2026-03-09T00:00:00.000Z') },
        }),
        select: {
          startDate: true,
          endDate: true,
          startAfternoon: true,
          endMorning: true,
        },
      }),
    );
    expect(create).toHaveBeenCalledWith({
      data: {
        userId: 'user-id',
        type: LeaveType.VACATION,
        startDate: new Date('2026-03-09T00:00:00.000Z'),
        endDate: new Date('2026-03-11T00:00:00.000Z'),
        startAfternoon: true,
        endMorning: true,
        workingDays: 1,
        reason: 'Travel',
      },
    });
  });

  it('creates a single-day half-day request without requiring vacation balance', async () => {
    findMany.mockResolvedValue([
      {
        startDate: new Date('2026-03-09T00:00:00.000Z'),
        endDate: new Date('2026-03-09T00:00:00.000Z'),
        startAfternoon: true,
        endMorning: false,
      },
    ]);
    create.mockResolvedValue({ id: 'request-id', workingDays: 0.5 });

    await expect(
      service.createLeaveRequest('user-id', {
        type: LeaveType.SICK,
        startDate: '2026-03-09',
        endDate: '2026-03-09',
        endMorning: true,
      }),
    ).resolves.toEqual({ id: 'request-id', workingDays: 0.5 });

    expect(create).toHaveBeenCalledWith({
      data: {
        userId: 'user-id',
        type: LeaveType.SICK,
        startDate: new Date('2026-03-09T00:00:00.000Z'),
        endDate: new Date('2026-03-09T00:00:00.000Z'),
        startAfternoon: false,
        endMorning: true,
        workingDays: 0.5,
        reason: undefined,
      },
    });
    expect(findUniqueUser).not.toHaveBeenCalled();
  });

  it('reserves pending annual entitlement usage when validating a new request', async () => {
    findUniqueUser.mockResolvedValue({
      childCount: 0,
      leaveRequests: [
        {
          type: LeaveType.EDUCATIONAL_LEAVE,
          status: LeaveStatus.PENDING,
          annualUsages: [{ year: 2026, workingDays: 1 }],
        },
      ],
    });

    await expect(
      service.createLeaveRequest('user-id', {
        type: LeaveType.EDUCATIONAL_LEAVE,
        startDate: '2026-03-09',
        endDate: '2026-03-13',
      }),
    ).rejects.toThrow('Insufficient Educational Leave days available for 2026');
    expect(create).not.toHaveBeenCalled();
  });

  it('calculates Child Sick allowance from the administrator-managed child count', async () => {
    findUniqueUser.mockResolvedValue({
      childCount: 1,
      leaveRequests: [
        {
          type: LeaveType.CHILD_SICK,
          status: LeaveStatus.APPROVED,
          annualUsages: [{ year: 2026, workingDays: 15 }],
        },
      ],
    });

    await expect(
      service.createLeaveRequest('user-id', {
        type: LeaveType.CHILD_SICK,
        startDate: '2026-03-09',
        endDate: '2026-03-09',
      }),
    ).rejects.toThrow('Insufficient Child Sick days available for 2026');
    expect(create).not.toHaveBeenCalled();
  });

  it('persists entitlement usage split by calendar year and excludes holidays', async () => {
    getPublicHolidays.mockImplementation(async (year: number) =>
      year === 2027
        ? [{ date: '2027-01-01', localName: 'New Year', name: 'New Year' }]
        : [],
    );
    findUniqueUser.mockResolvedValue({ childCount: 0, leaveRequests: [] });
    create.mockResolvedValue({ id: 'request-id', workingDays: 2 });

    await service.createLeaveRequest('user-id', {
      type: LeaveType.FAMILY_CARE,
      startDate: '2026-12-31',
      endDate: '2027-01-04',
    });

    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        workingDays: 2,
        annualUsages: {
          create: [
            { year: 2026, workingDays: 1 },
            { year: 2027, workingDays: 1 },
          ],
        },
      }),
    });
  });

  it('enforces each annual quota independently for a cross-year request', async () => {
    getPublicHolidays.mockImplementation(async (year: number) =>
      year === 2027
        ? [{ date: '2027-01-01', localName: 'New Year', name: 'New Year' }]
        : [],
    );
    findUniqueUser.mockResolvedValue({
      childCount: 0,
      leaveRequests: [
        {
          type: LeaveType.FAMILY_CARE,
          status: LeaveStatus.PENDING,
          annualUsages: [{ year: 2026, workingDays: 10 }],
        },
      ],
    });

    await expect(
      service.createLeaveRequest('user-id', {
        type: LeaveType.FAMILY_CARE,
        startDate: '2026-12-31',
        endDate: '2027-01-04',
      }),
    ).rejects.toThrow('Insufficient Family Care days available for 2026');
    expect(create).not.toHaveBeenCalled();
  });

  it('allows an afternoon request when the existing request covers only the morning', async () => {
    findMany.mockResolvedValue([
      {
        startDate: new Date('2026-03-09T00:00:00.000Z'),
        endDate: new Date('2026-03-09T00:00:00.000Z'),
        startAfternoon: false,
        endMorning: true,
      },
    ]);
    create.mockResolvedValue({ id: 'request-id', workingDays: 0.5 });

    await expect(
      service.createLeaveRequest('user-id', {
        type: LeaveType.SICK,
        startDate: '2026-03-09',
        endDate: '2026-03-09',
        startAfternoon: true,
      }),
    ).resolves.toEqual({ id: 'request-id', workingDays: 0.5 });
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        startAfternoon: true,
        endMorning: false,
        workingDays: 0.5,
      }),
    });
  });

  it('rejects a request for the same half of a day that is already covered', async () => {
    findMany.mockResolvedValue([
      {
        startDate: new Date('2026-03-09T00:00:00.000Z'),
        endDate: new Date('2026-03-09T00:00:00.000Z'),
        startAfternoon: true,
        endMorning: false,
      },
    ]);

    await expect(
      service.createLeaveRequest('user-id', {
        type: LeaveType.SICK,
        startDate: '2026-03-09',
        endDate: '2026-03-09',
        startAfternoon: true,
      }),
    ).rejects.toThrow('overlaps an existing pending or approved request');
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects invalid date ranges, weekends, overlaps, and insufficient balance', async () => {
    const validDto: CreateLeaveRequestDto = {
      type: LeaveType.SICK,
      startDate: '2026-03-09',
      endDate: '2026-03-09',
    };

    await expect(
      service.createLeaveRequest('user-id', {
        type: LeaveType.SICK,
        startDate: '2026-03-10',
        endDate: '2026-03-09',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createLeaveRequest('user-id', {
        type: LeaveType.SICK,
        startDate: '2026-03-07',
        endDate: '2026-03-08',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(findMany).not.toHaveBeenCalled();
    await expect(
      service.createLeaveRequest('user-id', {
        type: LeaveType.SICK,
        startDate: '2026-03-09',
        endDate: '2026-03-09',
        startAfternoon: true,
        endMorning: true,
      }),
    ).rejects.toThrow(
      'A single-day leave request can select either morning or afternoon, not both',
    );
    expect(findMany).not.toHaveBeenCalled();

    findMany.mockResolvedValue([
      {
        startDate: new Date('2026-03-09T00:00:00.000Z'),
        endDate: new Date('2026-03-09T00:00:00.000Z'),
        startAfternoon: false,
        endMorning: false,
      },
    ]);
    await expect(
      service.createLeaveRequest('user-id', validDto),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(create).not.toHaveBeenCalled();

    findMany.mockResolvedValue([]);
    findUniqueUser.mockResolvedValue({
      annualVacationAllowance: 1,
      childCount: 0,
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

  it('validates and stores a selected backup team leader', async () => {
    findUniqueUser.mockResolvedValue({ teamLeaderId: 'primary-leader-id' });
    findFirstUser.mockResolvedValue({ id: 'backup-leader-id' });
    findFirst.mockResolvedValue(null);
    create.mockResolvedValue({ id: 'request-id' });

    await service.createLeaveRequest('user-id', {
      type: LeaveType.SICK,
      startDate: '2026-03-09',
      endDate: '2026-03-09',
      backupTeamLeaderId: 'backup-leader-id',
    });

    expect(findFirstUser).toHaveBeenCalledWith({
      where: {
        id: 'backup-leader-id',
        role: 'TEAM_LEADER',
        isActive: true,
      },
      select: { id: true },
    });
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-id',
        backupTeamLeaderId: 'backup-leader-id',
      }),
    });

    findUniqueUser.mockResolvedValue({ teamLeaderId: 'primary-leader-id' });
    await expect(
      service.createLeaveRequest('user-id', {
        type: LeaveType.SICK,
        startDate: '2026-03-10',
        endDate: '2026-03-10',
        backupTeamLeaderId: 'primary-leader-id',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createLeaveRequest('user-id', {
        type: LeaveType.SICK,
        startDate: '2026-03-10',
        endDate: '2026-03-10',
        backupTeamLeaderId: 'user-id',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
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

  it('lists requests for either leader and records the first authorized decision', async () => {
    findMany.mockResolvedValue([]);
    await service.getTeamPendingRequests('leader-id');
    expect(findMany).toHaveBeenCalledWith({
      where: {
        status: LeaveStatus.PENDING,
        OR: [
          { user: { is: { teamLeaderId: 'leader-id' } } },
          { backupTeamLeaderId: 'leader-id' },
        ],
      },
      include: { user: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });

    findUniqueRequest
      .mockResolvedValueOnce({
        id: 'request-id',
        status: LeaveStatus.PENDING,
        backupTeamLeaderId: 'backup-leader-id',
        user: { teamLeaderId: 'leader-id' },
      })
      .mockResolvedValueOnce({
        id: 'request-id',
        status: LeaveStatus.APPROVED,
        reviewerId: 'backup-leader-id',
        reviewer: { id: 'backup-leader-id', fullName: 'Backup Leader' },
      });
    updateMany.mockResolvedValue({ count: 1 });
    const review: ReviewLeaveRequestDto = {
      status: LeaveStatus.APPROVED,
      reviewerComment: 'Approved',
    };
    await expect(
      service.reviewLeaveRequest('request-id', 'backup-leader-id', review),
    ).resolves.toMatchObject({
      reviewer: { id: 'backup-leader-id', fullName: 'Backup Leader' },
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        id: 'request-id',
        status: LeaveStatus.PENDING,
        OR: [
          { user: { is: { teamLeaderId: 'backup-leader-id' } } },
          { backupTeamLeaderId: 'backup-leader-id' },
        ],
      },
      data: {
        status: LeaveStatus.APPROVED,
        reviewerComment: 'Approved',
        reviewerId: 'backup-leader-id',
      },
    });

    findUniqueRequest.mockResolvedValue({
      id: 'request-id',
      status: LeaveStatus.PENDING,
      user: { teamLeaderId: 'other-leader' },
      backupTeamLeaderId: 'different-backup-id',
    });
    await expect(
      service.reviewLeaveRequest('request-id', 'leader-id', review),
    ).rejects.toBeInstanceOf(ForbiddenException);

    findUniqueRequest.mockResolvedValue({
      id: 'request-id',
      status: LeaveStatus.PENDING,
      user: { teamLeaderId: 'leader-id' },
      backupTeamLeaderId: 'backup-leader-id',
    });
    updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.reviewLeaveRequest('request-id', 'backup-leader-id', review),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(updateMany).toHaveBeenCalledTimes(2);
  });

  it('lists pending requests from top-level team leaders for administrator review', async () => {
    await service.getAdminPendingRequests();

    expect(findMany).toHaveBeenCalledWith({
      where: {
        status: LeaveStatus.PENDING,
        user: { is: { role: Role.TEAM_LEADER, teamLeaderId: null } },
      },
      include: { user: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });
  });

  it('allows administrators to review top-level team-leader requests only', async () => {
    findUniqueRequest
      .mockResolvedValueOnce({
        id: 'request-id',
        status: LeaveStatus.PENDING,
        user: { role: Role.TEAM_LEADER, teamLeaderId: null },
      })
      .mockResolvedValueOnce({
        id: 'request-id',
        status: LeaveStatus.APPROVED,
        reviewer: { id: 'admin-id', fullName: 'Administrator' },
      });
    updateMany.mockResolvedValue({ count: 1 });

    await expect(
      service.reviewAdminRequest('request-id', 'admin-id', {
        status: LeaveStatus.APPROVED,
        reviewerComment: 'Approved',
      }),
    ).resolves.toMatchObject({
      reviewer: { id: 'admin-id', fullName: 'Administrator' },
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        id: 'request-id',
        status: LeaveStatus.PENDING,
        user: { is: { role: Role.TEAM_LEADER, teamLeaderId: null } },
      },
      data: {
        status: LeaveStatus.APPROVED,
        reviewerComment: 'Approved',
        reviewerId: 'admin-id',
      },
    });

    findUniqueRequest.mockResolvedValue({
      id: 'subordinate-request',
      status: LeaveStatus.PENDING,
      user: { role: Role.TEAM_LEADER, teamLeaderId: 'parent-leader-id' },
    });
    await expect(
      service.reviewAdminRequest('subordinate-request', 'admin-id', {
        status: LeaveStatus.REJECTED,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
