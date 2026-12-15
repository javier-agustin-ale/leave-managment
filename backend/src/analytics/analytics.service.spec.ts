import { BadRequestException } from '@nestjs/common';
import { LeaveType } from '@prisma/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HolidaysService } from '../holidays/holidays.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AnalyticsService } from './analytics.service.js';

describe('AnalyticsService', () => {
  const companyId = 'company-id';
  const findMany = vi.fn();
  const getPublicHolidays = vi.fn();
  let service: AnalyticsService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
    vi.clearAllMocks();
    findMany.mockResolvedValue([]);
    getPublicHolidays.mockResolvedValue([]);
    service = new AnalyticsService(
      { leaveRequest: { findMany } } as unknown as PrismaService,
      { getPublicHolidays } as unknown as HolidaysService,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses only approved requests and scopes every query to the authenticated company', async () => {
    await service.getCompanyAnalytics(companyId, 2025);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          companyId,
          status: 'APPROVED',
        }),
        select: expect.objectContaining({
          type: true,
          startDate: true,
          endDate: true,
        }),
      }),
    );
    expect(findMany.mock.calls[0][0].where).not.toHaveProperty('user.isActive');
    expect(getPublicHolidays).toHaveBeenCalledWith(companyId, 2025);
    expect(getPublicHolidays).toHaveBeenCalledWith(companyId, 2024);
  });

  it('splits approved employee-days across month boundaries', async () => {
    findMany.mockResolvedValue([
      {
        type: LeaveType.VACATION,
        startDate: new Date('2026-03-30T00:00:00.000Z'),
        endDate: new Date('2026-04-02T00:00:00.000Z'),
        startAfternoon: false,
        endMorning: false,
      },
    ]);

    const result = await service.getCompanyAnalytics(companyId, 2026);

    expect(
      result.monthlyAbsenceTrends[2].employeeDaysByLeaveType.VACATION,
    ).toBe(2);
    expect(
      result.monthlyAbsenceTrends[3].employeeDaysByLeaveType.VACATION,
    ).toBe(2);
    expect(result.kpis.totalApprovedAbsenceDays).toBe(4);
    expect(
      result.absenceByCategory.find((item) => item.leaveType === 'VACATION'),
    ).toMatchObject({ employeeDays: 4, percentageOfTotal: 100 });
  });

  it('splits requests crossing a year boundary into each calendar year', async () => {
    findMany.mockResolvedValue([
      {
        type: LeaveType.SICK,
        startDate: new Date('2024-12-31T00:00:00.000Z'),
        endDate: new Date('2025-01-02T00:00:00.000Z'),
        startAfternoon: false,
        endMorning: false,
      },
    ]);

    const result = await service.getCompanyAnalytics(companyId, 2025);

    expect(result.monthlyAbsenceTrends[0].employeeDaysByLeaveType.SICK).toBe(2);
    expect(result.kpis.previousYearTotalAbsenceDays).toBe(1);
    expect(result.yearComparison[11].previousYearEmployeeDays).toBe(1);
  });

  it('preserves half-days and excludes weekends and configured public holidays', async () => {
    findMany.mockResolvedValue([
      {
        type: LeaveType.VACATION,
        startDate: new Date('2026-06-05T00:00:00.000Z'),
        endDate: new Date('2026-06-09T00:00:00.000Z'),
        startAfternoon: true,
        endMorning: true,
      },
    ]);
    getPublicHolidays.mockImplementation(
      async (_companyId: string, year: number) =>
        year === 2026
          ? [{ date: '2026-06-08', name: 'Holiday', localName: 'Holiday' }]
          : [],
    );

    const result = await service.getCompanyAnalytics(companyId, 2026);

    expect(
      result.monthlyAbsenceTrends[5].employeeDaysByLeaveType.VACATION,
    ).toBe(1);
    expect(result.kpis.totalApprovedAbsenceDays).toBe(1);
  });

  it('includes all categories and zero-filled months for an empty company', async () => {
    const result = await service.getCompanyAnalytics(companyId, 2025);

    expect(result.monthlyAbsenceTrends).toHaveLength(12);
    expect(result.yearComparison).toHaveLength(12);
    expect(result.categories).toEqual(Object.values(LeaveType));
    expect(result.monthlyAbsenceTrends[0].employeeDaysByLeaveType).toEqual(
      Object.fromEntries(result.categories.map((leaveType) => [leaveType, 0])),
    );
    expect(
      result.absenceByCategory.every(
        (item) => item.employeeDays === 0 && item.percentageOfTotal === 0,
      ),
    ).toBe(true);
    expect(result.kpis).toMatchObject({
      totalApprovedAbsenceDays: 0,
      averageMonthlyAbsenceDays: 0,
      mostCommonAbsenceCategory: null,
      previousYearTotalAbsenceDays: 0,
    });
  });

  it('compares incomplete years through equivalent dates and clamps leap days', async () => {
    vi.setSystemTime(new Date('2026-02-28T12:00:00.000Z'));

    const result = await service.getCompanyAnalytics(companyId);

    expect(result.reportingPeriod.endDate).toBe('2026-02-28');
    expect(result.comparisonPeriod.previousYearEndDate).toBe('2025-02-28');
    expect(result.yearComparison[1].selectedPeriodIncluded).toBe(true);
    expect(result.yearComparison[2].selectedPeriodIncluded).toBe(false);
    expect(result.yearComparison[2].previousPeriodIncluded).toBe(false);
  });

  it('rejects future or invalid reporting years', async () => {
    await expect(
      service.getCompanyAnalytics(companyId, 2027),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.getCompanyAnalytics(companyId, 2025.5),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(findMany).not.toHaveBeenCalled();
  });
});
