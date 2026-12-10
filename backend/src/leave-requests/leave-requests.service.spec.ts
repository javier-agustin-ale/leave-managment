import { NotFoundException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LeaveRequestsService } from './leave-requests.service.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('LeaveRequestsService', () => {
  const findUnique = vi.fn();
  const findMany = vi.fn();
  const getPublicHolidays = vi.fn();
  let service: LeaveRequestsService;

  beforeEach(() => {
    vi.clearAllMocks();
    getPublicHolidays.mockResolvedValue([]);
    service = new LeaveRequestsService(
      {
        user: { findUnique, findMany },
      } as unknown as PrismaService,
      {
        getPublicHolidays,
      } as unknown as HolidaysService,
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
      leaveRequests: [
        { status: 'APPROVED', workingDays: 4 },
        { status: 'APPROVED', workingDays: 3.5 },
        { status: 'PENDING', workingDays: 2.5 },
      ],
    });

    await expect(service.getUserBalance('user-id')).resolves.toEqual({
      allowance: 20,
      used: 7.5,
      pending: 2.5,
      available: 10,
    });

    expect(findUnique).toHaveBeenCalledWith({
      where: { id: 'user-id' },
      select: expect.objectContaining({
        leaveRequests: expect.objectContaining({
          where: {
            type: 'VACATION',
            status: { in: ['APPROVED', 'PENDING'] },
            startDate: {
              gte: new Date('2026-01-01T00:00:00.000Z'),
              lt: new Date('2027-01-01T00:00:00.000Z'),
            },
          },
        }),
      }),
    });
  });

  it('throws when the user does not exist', async () => {
    findUnique.mockResolvedValue(null);

    await expect(service.getUserBalance('missing-user')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('returns active team leaders other than the assigned primary leader', async () => {
    findUnique.mockResolvedValue({ teamLeaderId: 'primary-leader-id' });
    findMany.mockResolvedValue([
      { id: 'backup-leader-id', fullName: 'Backup Leader' },
    ]);

    await expect(service.getBackupReviewers('user-id')).resolves.toEqual([
      { id: 'backup-leader-id', fullName: 'Backup Leader' },
    ]);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        isActive: true,
        role: 'TEAM_LEADER',
        id: { notIn: ['user-id', 'primary-leader-id'] },
      },
      select: { id: true, fullName: true },
      orderBy: { fullName: 'asc' },
    });
  });
});
