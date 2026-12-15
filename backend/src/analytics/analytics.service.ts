import { BadRequestException, Injectable } from '@nestjs/common';
import { LeaveStatus, LeaveType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  CompanyAnalyticsResponse,
  MonthlyAbsenceTrend,
} from './interfaces/company-analytics-response.interface.js';

const dailyUsageSelect = {
  date: true,
  workingDays: true,
  leaveRequest: { select: { type: true } },
} satisfies Prisma.LeaveRequestDailyUsageSelect;

type AnalyticsDailyUsage = Prisma.LeaveRequestDailyUsageGetPayload<{
  select: typeof dailyUsageSelect;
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

function monthStartKey(year: number, month: number): string {
  return dateKey(utcDate(year, month - 1, 1));
}

function monthEndKey(year: number, month: number): string {
  return dateKey(utcDate(year, month, 0));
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

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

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

    const dailyUsages = await this.findApprovedDailyUsages(companyId, [
      { startDate: previousStartDate, endDate: previousYearEndDate },
      { startDate: selectedStartDate, endDate: reportingEndDate },
    ]);

    const selectedMonths = emptyMonths();
    const previousYearMonths = emptyMonths();
    const previousComparisonMonths = emptyMonths();
    for (const usage of dailyUsages) {
      const usageDate = dateKey(usage.date);
      const usageYear = Number(usageDate.slice(0, 4));
      const month = Number(usageDate.slice(5, 7)) - 1;
      const leaveType = usage.leaveRequest.type;

      if (usageYear === year) {
        selectedMonths[month].employeeDaysByLeaveType[leaveType] +=
          usage.workingDays;
      } else if (usageYear === previousYear) {
        previousYearMonths[month].employeeDaysByLeaveType[leaveType] +=
          usage.workingDays;
        if (usageDate <= comparisonPreviousEndDate) {
          previousComparisonMonths[month].employeeDaysByLeaveType[leaveType] +=
            usage.workingDays;
        }
      }
    }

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

  private async findApprovedDailyUsages(
    companyId: string,
    windows: Array<{ startDate: string; endDate: string }>,
  ): Promise<AnalyticsDailyUsage[]> {
    const where = {
      leaveRequest: {
        is: { companyId, status: LeaveStatus.APPROVED },
      },
      OR: windows.map((window) => ({
        date: {
          gte: new Date(`${window.startDate}T00:00:00.000Z`),
          lte: new Date(`${window.endDate}T00:00:00.000Z`),
        },
      })),
    } satisfies Prisma.LeaveRequestDailyUsageWhereInput;

    return this.prisma.leaveRequestDailyUsage.findMany({
      where,
      select: dailyUsageSelect,
    });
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
