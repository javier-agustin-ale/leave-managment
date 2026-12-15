import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { HolidaysService } from '../holidays/holidays.service.js';
import { calculateDailyWorkingDays } from '../leave-requests/utils/working-days.util.js';
import { PrismaService } from '../prisma/prisma.service.js';

const BATCH_SIZE = 100;

const backfillRequestSelect = {
  id: true,
  companyId: true,
  startDate: true,
  endDate: true,
  startAfternoon: true,
  endMorning: true,
} satisfies Prisma.LeaveRequestSelect;

type BackfillRequest = Prisma.LeaveRequestGetPayload<{
  select: typeof backfillRequestSelect;
}>;

interface CompanyHolidaySettings {
  countryCode: string;
  regionCode: string | null;
}

@Injectable()
export class AnalyticsDailyUsageBackfillService {
  private readonly settingsByCompany = new Map<
    string,
    CompanyHolidaySettings
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly holidaysService: HolidaysService,
  ) {}

  async backfill(): Promise<number> {
    let processedRequests = 0;

    while (true) {
      const requests = await this.prisma.leaveRequest.findMany({
        where: { dailyUsages: { none: {} } },
        orderBy: { id: 'asc' },
        take: BATCH_SIZE,
        select: backfillRequestSelect,
      });
      if (requests.length === 0) {
        return processedRequests;
      }

      for (const request of requests) {
        await this.backfillRequest(request);
        processedRequests += 1;
      }
    }
  }

  private async backfillRequest(request: BackfillRequest): Promise<void> {
    const holidayDates = await this.getHolidayDates(request);
    const dailyUsages = calculateDailyWorkingDays(
      request.startDate,
      request.endDate,
      holidayDates,
      {
        startAfternoon: request.startAfternoon,
        endMorning: request.endMorning,
      },
    );
    if (dailyUsages.length === 0) {
      throw new Error(
        `Cannot backfill leave request ${request.id}: no working days were calculated`,
      );
    }

    await this.prisma.leaveRequestDailyUsage.createMany({
      data: dailyUsages.map((usage) => ({
        leaveRequestId: request.id,
        date: new Date(`${usage.date}T00:00:00.000Z`),
        workingDays: usage.workingDays,
      })),
      skipDuplicates: true,
    });
  }

  private async getHolidayDates(
    request: BackfillRequest,
  ): Promise<Set<string>> {
    const settings = await this.getCompanySettings(request.companyId);
    const firstYear = request.startDate.getUTCFullYear();
    const lastYear = request.endDate.getUTCFullYear();
    const holidayDates = new Set<string>();

    for (let year = firstYear; year <= lastYear; year += 1) {
      const holidays = await this.holidaysService.getPublicHolidays(
        request.companyId,
        year,
        settings.countryCode,
        settings.regionCode ?? undefined,
      );
      for (const holiday of holidays) {
        holidayDates.add(holiday.date);
      }
    }

    return holidayDates;
  }

  private async getCompanySettings(
    companyId: string,
  ): Promise<CompanyHolidaySettings> {
    const cachedSettings = this.settingsByCompany.get(companyId);
    if (cachedSettings) {
      return cachedSettings;
    }

    const settings = await this.prisma.companySettings.findUnique({
      where: { companyId },
      select: { countryCode: true, regionCode: true },
    });
    const companySettings = {
      countryCode: settings?.countryCode ?? 'DE',
      regionCode: settings?.regionCode ?? null,
    };
    this.settingsByCompany.set(companyId, companySettings);
    return companySettings;
  }
}
