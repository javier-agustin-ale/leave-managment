import { LeaveType } from '@prisma/client';

export interface AnalyticsPeriod {
  startDate: string;
  endDate: string;
}

export interface CompanyAnalyticsResponse {
  year: number;
  previousYear: number;
  generatedAt: string;
  reportingPeriod: AnalyticsPeriod & { isPartialYear: boolean };
  comparisonPeriod: {
    selectedYearStartDate: string;
    selectedYearEndDate: string;
    previousYearStartDate: string;
    previousYearEndDate: string;
    isPartial: boolean;
  };
  categories: LeaveType[];
  kpis: {
    totalApprovedAbsenceDays: number;
    averageMonthlyAbsenceDays: number;
    mostCommonAbsenceCategory: LeaveType | null;
    previousYearTotalAbsenceDays: number;
  };
  monthlyAbsenceTrends: MonthlyAbsenceTrend[];
  absenceByCategory: CategoryAbsenceTotal[];
  yearComparison: YearComparisonMonth[];
}

export interface MonthlyAbsenceTrend {
  month: number;
  employeeDaysByLeaveType: Record<LeaveType, number>;
}

export interface CategoryAbsenceTotal {
  leaveType: LeaveType;
  employeeDays: number;
  percentageOfTotal: number;
}

export interface YearComparisonMonth {
  month: number;
  selectedYearEmployeeDays: number;
  previousYearEmployeeDays: number;
  selectedPeriodIncluded: boolean;
  previousPeriodIncluded: boolean;
}
