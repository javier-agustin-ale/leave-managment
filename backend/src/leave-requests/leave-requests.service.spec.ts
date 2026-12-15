import { NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LeaveRequestsService } from './leave-requests.service.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('LeaveRequestsService', () => {
  const companyId = 'company-id';
  const findUnique = vi.fn();
  const findMany = vi.fn();
  const count = vi.fn();
  const getPublicHolidays = vi.fn();
  const emit = vi.fn();
  let service: LeaveRequestsService;

  beforeEach(() => {
    vi.clearAllMocks();
    getPublicHolidays.mockResolvedValue([]);
    service = new LeaveRequestsService(
      {
        user: { findUnique, findMany },
        leaveRequest: { count },
      } as unknown as PrismaService,
      {
        getPublicHolidays,
      } as unknown as HolidaysService,
      { emit } as unknown as EventEmitter2,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sums approved and pending vacation days for the current year', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
    findUnique.mockResolvedValue({
      annualVacationAllowance: 20,
      childCount: 2,
      leaveRequests: [
        {
          type: 'VACATION',
          status: 'APPROVED',
          workingDays: 4,
          annualUsages: [],
        },
        {
          type: 'VACATION',
          status: 'APPROVED',
          workingDays: 3.5,
          annualUsages: [],
        },
        {
          type: 'VACATION',
          status: 'PENDING',
          workingDays: 2.5,
          annualUsages: [],
        },
        {
          type: 'CHILD_SICK',
          status: 'APPROVED',
          workingDays: 0,
          annualUsages: [{ workingDays: 3 }],
        },
        {
          type: 'CHILD_SICK',
          status: 'PENDING',
          workingDays: 0,
          annualUsages: [{ workingDays: 2 }],
        },
      ],
    });

    await expect(service.getUserBalance(companyId, 'user-id')).resolves.toEqual(
      {
        allowance: 20,
        used: 7.5,
        pending: 2.5,
        available: 10,
        entitlements: {
          CHILD_SICK: { allowance: 30, used: 3, pending: 2, available: 25 },
          EDUCATIONAL_LEAVE: {
            allowance: 5,
            used: 0,
            pending: 0,
            available: 5,
          },
          FAMILY_CARE: { allowance: 10, used: 0, pending: 0, available: 10 },
        },
      },
    );

    expect(findUnique).toHaveBeenCalledWith({
      where: { id: 'user-id', companyId },
      select: expect.objectContaining({
        leaveRequests: expect.objectContaining({
          where: expect.objectContaining({
            status: { in: ['APPROVED', 'PENDING'] },
            OR: expect.arrayContaining([
              {
                type: 'VACATION',
                startDate: {
                  gte: new Date('2026-01-01T00:00:00.000Z'),
                  lt: new Date('2027-01-01T00:00:00.000Z'),
                },
              },
            ]),
          }),
        }),
      }),
    });
  });

  it('counts pending requests within the current company', async () => {
    count.mockResolvedValue(3);

    await expect(service.countPendingRequests(companyId)).resolves.toBe(3);
    expect(count).toHaveBeenCalledWith({
      where: { companyId, status: 'PENDING' },
    });
  });

  it('uses the requested calendar year for vacation and annual entitlements', async () => {
    const year = 2027;
    findUnique.mockResolvedValue({
      annualVacationAllowance: 20,
      childCount: 1,
      leaveRequests: [
        {
          type: 'VACATION',
          status: 'APPROVED',
          workingDays: 4,
          annualUsages: [],
        },
        {
          type: 'EDUCATIONAL_LEAVE',
          status: 'PENDING',
          workingDays: 0,
          annualUsages: [{ workingDays: 2 }],
        },
      ],
    });

    await expect(
      service.getUserBalance(companyId, 'user-id', year),
    ).resolves.toEqual({
      allowance: 20,
      used: 4,
      pending: 0,
      available: 16,
      entitlements: {
        CHILD_SICK: { allowance: 15, used: 0, pending: 0, available: 15 },
        EDUCATIONAL_LEAVE: { allowance: 5, used: 0, pending: 2, available: 3 },
        FAMILY_CARE: { allowance: 10, used: 0, pending: 0, available: 10 },
      },
    });

    const query = findUnique.mock.calls.at(-1)?.[0];
    expect(query.select.leaveRequests.where.OR).toContainEqual({
      type: 'VACATION',
      startDate: {
        gte: new Date(Date.UTC(year, 0, 1)),
        lt: new Date(Date.UTC(year + 1, 0, 1)),
      },
    });
    expect(query.select.leaveRequests.where.OR).toContainEqual({
      type: { in: ['CHILD_SICK', 'EDUCATIONAL_LEAVE', 'FAMILY_CARE'] },
      annualUsages: { some: { year } },
    });
    expect(query.select.leaveRequests.select.annualUsages.where).toEqual({
      year,
    });
  });

  it('throws when the user does not exist', async () => {
    findUnique.mockResolvedValue(null);

    await expect(
      service.getUserBalance(companyId, 'missing-user'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns active team leaders other than the assigned primary leader', async () => {
    findUnique.mockResolvedValue({ teamLeaderId: 'primary-leader-id' });
    findMany.mockResolvedValue([
      { id: 'backup-leader-id', fullName: 'Backup Leader' },
    ]);

    await expect(
      service.getBackupReviewers(companyId, 'user-id'),
    ).resolves.toEqual([{ id: 'backup-leader-id', fullName: 'Backup Leader' }]);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        companyId,
        isActive: true,
        role: 'TEAM_LEADER',
        id: { notIn: ['user-id', 'primary-leader-id'] },
      },
      select: { id: true, fullName: true },
      orderBy: { fullName: 'asc' },
    });
  });
});
