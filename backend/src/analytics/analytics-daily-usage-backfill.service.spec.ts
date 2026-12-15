import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HolidaysService } from '../holidays/holidays.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AnalyticsDailyUsageBackfillService } from './analytics-daily-usage-backfill.service.js';

describe('AnalyticsDailyUsageBackfillService', () => {
  const companyId = 'company-id';
  const findMany = vi.fn();
  const findSettings = vi.fn();
  const createMany = vi.fn();
  const getPublicHolidays = vi.fn();
  let service: AnalyticsDailyUsageBackfillService;

  const request = {
    id: 'request-id',
    companyId,
    startDate: new Date('2026-03-06T00:00:00.000Z'),
    endDate: new Date('2026-03-10T00:00:00.000Z'),
    startAfternoon: true,
    endMorning: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    findMany.mockResolvedValue([]);
    findSettings.mockResolvedValue({
      countryCode: 'DE',
      regionCode: 'DE-BY',
    });
    createMany.mockResolvedValue({ count: 2 });
    getPublicHolidays.mockResolvedValue([
      { date: '2026-03-09', name: 'Holiday', localName: 'Holiday' },
    ]);
    service = new AnalyticsDailyUsageBackfillService(
      {
        leaveRequest: { findMany },
        leaveRequestDailyUsage: { createMany },
        companySettings: { findUnique: findSettings },
      } as unknown as PrismaService,
      { getPublicHolidays } as unknown as HolidaysService,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('backfills daily allocations using company settings and is idempotent', async () => {
    findMany.mockResolvedValueOnce([request]).mockResolvedValue([]);

    await expect(service.backfill()).resolves.toBe(1);
    await expect(service.backfill()).resolves.toBe(0);

    expect(findMany).toHaveBeenCalledWith({
      where: { dailyUsages: { none: {} } },
      orderBy: { id: 'asc' },
      take: 100,
      select: {
        id: true,
        companyId: true,
        startDate: true,
        endDate: true,
        startAfternoon: true,
        endMorning: true,
      },
    });
    expect(getPublicHolidays).toHaveBeenCalledWith(
      companyId,
      2026,
      'DE',
      'DE-BY',
    );
    expect(createMany).toHaveBeenCalledWith({
      data: [
        {
          leaveRequestId: 'request-id',
          date: new Date('2026-03-06T00:00:00.000Z'),
          workingDays: 0.5,
        },
        {
          leaveRequestId: 'request-id',
          date: new Date('2026-03-10T00:00:00.000Z'),
          workingDays: 0.5,
        },
      ],
      skipDuplicates: true,
    });
  });

  it('surfaces holiday-provider failures without writing guessed allocations', async () => {
    findMany.mockResolvedValueOnce([request]);
    getPublicHolidays.mockRejectedValue(new Error('calendar unavailable'));

    await expect(service.backfill()).rejects.toThrow('calendar unavailable');
    expect(createMany).not.toHaveBeenCalled();
  });

  it('uses the default country when a company has no holiday settings', async () => {
    findMany.mockResolvedValueOnce([request]).mockResolvedValue([]);
    findSettings.mockResolvedValue(null);

    await service.backfill();

    expect(getPublicHolidays).toHaveBeenCalledWith(
      companyId,
      2026,
      'DE',
      undefined,
    );
  });
});
