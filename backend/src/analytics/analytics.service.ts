import { BadRequestException, Injectable } from '@nestjs/common';
import { LeaveStatus, LeaveType, Prisma } from '@prisma/client';
import { HolidaysService } from '../holidays/holidays.service.js';
import type { PublicHoliday } from '../holidays/holidays.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { calculateWorkingDays } from '../leave-requests/utils/working-days.util.js';
import type {
  CompanyAnalyticsResponse,
  MonthlyAbsenceTrend,
} from './interfaces/company-analytics-response.interface.js';

const leaveRequestSelect = {
  type: true,
  startDate: true,
  endDate: true,
  startAfternoon: true,
  endMorning: true,
} satisfies Prisma.LeaveRequestSelect;

type AnalyticsLeaveRequest = Prisma.LeaveRequestGetPayload<{
  select: typeof leaveRequestSelect;
}>;

function utcDate(year: number, monthIndex: number, day: number): Date {
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, monthIndex, day);
  return date;
}

function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function dateKeyToUtcDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function monthStartKey(year: number, month: number): string {
  return dateKey(utcDate(year, month - 1, 1));
}

function monthEndKey(year: number, month: number): string {
  return dateKey(utcDate(year, month, 0));
}

function dateOnly(date: Date): string {
  return dateKey(date);
}

function maxDate(left: string, right: string): string {
  return left > right ? left : right;
}

function minDate(left: string, right: string): string {
  return left < right ? left : right;
}

function emptyCategoryTotals(): Record<LeaveType, number> {
  return Object.fromEntries(
    Object.values(LeaveType).map((leaveType) => [leaveType, 0]),
  ) as Record<LeaveType, number>;
}

function emptyMonths(): MonthlyAbsenceTrend[] {
  return Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    employeeDaysByLeaveType: emptyCategoryTotals(),
  }));
}

function holidayDateSet(holidays: PublicHoliday[]): Set<string> {
  return new Set(holidays.map((holiday) => holiday.date));
}

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly holidaysService: HolidaysService,
  ) {}

  async getCompanyAnalytics(
    companyId: string,
    requestedYear?: number,
  ): Promise<CompanyAnalyticsResponse> {
    const now = new Date();
    const currentYear = now.getUTCFullYear();
    const year = requestedYear ?? currentYear;
    if (!Number.isInteger(year) || year < 1 || year > currentYear) {
      throw new BadRequestException(
        `year must be an integer between 1 and ${currentYear}`,
      );
    }

    const previousYear = year - 1;
    const selectedStartDate = monthStartKey(year, 1);
    const previousStartDate = monthStartKey(previousYear, 1);
    const selectedYearEndDate = monthEndKey(year, 12);
    const previousYearEndDate = monthEndKey(previousYear, 12);
    const reportingEndDate =
      year === currentYear ? dateKey(now) : selectedYearEndDate;
    const isPartialYear = reportingEndDate < selectedYearEndDate;

    const comparisonPreviousEndDate = isPartialYear
      ? this.equivalentPreviousYearDate(reportingEndDate, previousYear)
      : previousYearEndDate;

    const requests = await this.findApprovedRequests(companyId, [
      { startDate: previousStartDate, endDate: previousYearEndDate },
      { startDate: selectedStartDate, endDate: reportingEndDate },
    ]);

    const [selectedHolidays, previousHolidays] = await Promise.all([
      this.holidaysService.getPublicHolidays(companyId, year),
      this.holidaysService.getPublicHolidays(companyId, previousYear),
    ]);
    const selectedHolidayDates = holidayDateSet(selectedHolidays);
    const previousHolidayDates = holidayDateSet(previousHolidays);

    const selectedMonths = this.allocateMonthlyDays(
      requests,
      year,
      reportingEndDate,
      selectedHolidayDates,
    );
    const previousYearMonths = this.allocateMonthlyDays(
      requests,
      previousYear,
      previousYearEndDate,
      previousHolidayDates,
    );
    const previousComparisonMonths = isPartialYear
      ? this.allocateMonthlyDays(
          requests,
          previousYear,
          comparisonPreviousEndDate,
          previousHolidayDates,
        )
      : previousYearMonths;

    const categories = Object.values(LeaveType);
    const selectedCategoryTotals = emptyCategoryTotals();
    for (const month of selectedMonths) {
      for (const leaveType of categories) {
        selectedCategoryTotals[leaveType] +=
          month.employeeDaysByLeaveType[leaveType];
      }
    }
    const totalApprovedAbsenceDays = categories.reduce(
      (total, leaveType) => total + selectedCategoryTotals[leaveType],
      0,
    );
    const previousYearTotalAbsenceDays = categories.reduce(
      (total, leaveType) =>
        total +
        previousYearMonths.reduce(
          (monthTotal, month) =>
            monthTotal + month.employeeDaysByLeaveType[leaveType],
          0,
        ),
      0,
    );
    const monthsElapsed = Number(reportingEndDate.slice(5, 7));
    const mostCommonAbsenceCategory =
      totalApprovedAbsenceDays === 0
        ? null
        : categories.reduce(
            (mostCommon, leaveType) =>
              selectedCategoryTotals[leaveType] >
              selectedCategoryTotals[mostCommon]
                ? leaveType
                : mostCommon,
            categories[0],
          );

    return {
      year,
      previousYear,
      generatedAt: now.toISOString(),
      reportingPeriod: {
        startDate: selectedStartDate,
        endDate: reportingEndDate,
        isPartialYear,
      },
      comparisonPeriod: {
        selectedYearStartDate: selectedStartDate,
        selectedYearEndDate: reportingEndDate,
        previousYearStartDate: previousStartDate,
        previousYearEndDate: comparisonPreviousEndDate,
        isPartial: isPartialYear,
      },
      categories,
      kpis: {
        totalApprovedAbsenceDays,
        averageMonthlyAbsenceDays: totalApprovedAbsenceDays / monthsElapsed,
        mostCommonAbsenceCategory,
        previousYearTotalAbsenceDays,
      },
      monthlyAbsenceTrends: selectedMonths,
      absenceByCategory: categories.map((leaveType) => ({
        leaveType,
        employeeDays: selectedCategoryTotals[leaveType],
        percentageOfTotal:
          totalApprovedAbsenceDays === 0
            ? 0
            : (selectedCategoryTotals[leaveType] / totalApprovedAbsenceDays) *
              100,
      })),
      yearComparison: selectedMonths.map((month, index) => ({
        month: month.month,
        selectedYearEmployeeDays: categories.reduce(
          (total, leaveType) =>
            total + month.employeeDaysByLeaveType[leaveType],
          0,
        ),
        previousYearEmployeeDays: categories.reduce(
          (total, leaveType) =>
            total +
            previousComparisonMonths[index].employeeDaysByLeaveType[leaveType],
          0,
        ),
        selectedPeriodIncluded:
          monthStartKey(year, month.month) <= reportingEndDate,
        previousPeriodIncluded:
          monthStartKey(previousYear, month.month) <= comparisonPreviousEndDate,
      })),
    };
  }

  private async findApprovedRequests(
    companyId: string,
    windows: Array<{ startDate: string; endDate: string }>,
  ): Promise<AnalyticsLeaveRequest[]> {
    const where = {
      companyId,
      status: LeaveStatus.APPROVED,
      OR: windows.map((window) => ({
        startDate: {
          lte: new Date(`${window.endDate}T23:59:59.999Z`),
        },
        endDate: {
          gte: dateKeyToUtcDate(window.startDate),
        },
      })),
    } satisfies Prisma.LeaveRequestWhereInput;

    return this.prisma.leaveRequest.findMany({
      where,
      select: leaveRequestSelect,
    });
  }

  private allocateMonthlyDays(
    requests: AnalyticsLeaveRequest[],
    year: number,
    periodEndDate: string,
    holidays: Set<string>,
  ): MonthlyAbsenceTrend[] {
    const months = emptyMonths();
    const yearStartDate = monthStartKey(year, 1);

    for (const request of requests) {
      const requestStartDate = dateOnly(request.startDate);
      const requestEndDate = dateOnly(request.endDate);
      if (requestEndDate < yearStartDate || requestStartDate > periodEndDate) {
        continue;
      }

      for (const month of months) {
        const monthStartDate = monthStartKey(year, month.month);
        if (monthStartDate > periodEndDate) {
          break;
        }

        const monthEndDate = minDate(
          monthEndKey(year, month.month),
          periodEndDate,
        );
        const allocationStartDate = maxDate(requestStartDate, monthStartDate);
        const allocationEndDate = minDate(requestEndDate, monthEndDate);
        if (allocationStartDate > allocationEndDate) {
          continue;
        }

        month.employeeDaysByLeaveType[request.type] += calculateWorkingDays(
          dateKeyToUtcDate(allocationStartDate),
          dateKeyToUtcDate(allocationEndDate),
          holidays,
          {
            startAfternoon:
              request.startAfternoon &&
              allocationStartDate === requestStartDate,
            endMorning:
              request.endMorning && allocationEndDate === requestEndDate,
          },
        );
      }
    }

    return months;
  }

  private equivalentPreviousYearDate(
    selectedDate: string,
    previousYear: number,
  ): string {
    const month = Number(selectedDate.slice(5, 7));
    const day = Number(selectedDate.slice(8, 10));
    const lastDayOfMonth = Number(
      monthEndKey(previousYear, month).slice(8, 10),
    );
    return dateKey(
      utcDate(previousYear, month - 1, Math.min(day, lastDayOfMonth)),
    );
  }
}
