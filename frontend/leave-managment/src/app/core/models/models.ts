export type Role = 'EMPLOYEE' | 'TEAM_LEADER' | 'ADMINISTRATOR';

export type LeaveType =
  'VACATION' | 'SICK' | 'CHILD_SICK' | 'EDUCATIONAL_LEAVE' | 'FAMILY_CARE' | 'PERSONAL';

export type RequestableLeaveType = Exclude<LeaveType, 'PERSONAL'>;
export type EntitlementLeaveType = 'CHILD_SICK' | 'EDUCATIONAL_LEAVE' | 'FAMILY_CARE';

export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export type AvailabilityStatus = 'PRESENT' | 'ABSENT';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  teamLeaderId: string | null;
  backupTeamLeaderId?: string | null;
  reviewerId?: string | null;
  annualVacationAllowance: number;
  mustChangePassword: boolean;
  isActive?: boolean;
  teamLeader?: TeamLeaderSummary | null;
}

export interface AdminUser extends User {
  childCount: number;
}

export interface TeamLeaderSummary {
  id: string;
  fullName: string;
}

export interface LeaveRequest {
  id: string;
  userId: string;
  user?: {
    id: string;
    fullName: string;
    email: string;
  };
  type: LeaveType;
  startDate: string;
  endDate: string;
  startAfternoon: boolean;
  endMorning: boolean;
  workingDays: number;
  reason: string | null;
  reviewerComment: string | null;
  reviewer?: TeamLeaderSummary | null;
  reviewedAt?: string | null;
  status: LeaveStatus;
  createdAt: string;
  updatedAt: string;
}

export type AvailabilityLeaveRequest = Pick<
  LeaveRequest,
  | 'id'
  | 'type'
  | 'startDate'
  | 'endDate'
  | 'startAfternoon'
  | 'endMorning'
  | 'workingDays'
  | 'reason'
  | 'status'
>;

export interface UserAvailability extends User {
  isActive: boolean;
  teamLeader: TeamLeaderSummary | null;
  leaveRequests: AvailabilityLeaveRequest[];
  presenceStatus: AvailabilityStatus;
}

export interface LeaveBalances {
  allowance: number;
  used: number;
  pending: number;
  available: number;
  entitlements: Record<EntitlementLeaveType, LeaveEntitlementBalance>;
}

export interface LeaveEntitlementBalance {
  allowance: number;
  used: number;
  pending: number;
  available: number;
}

export interface CompanyAnalyticsPeriod {
  startDate: string;
  endDate: string;
}

export interface CompanyAnalyticsResponse {
  year: number;
  previousYear: number;
  generatedAt: string;
  reportingPeriod: CompanyAnalyticsPeriod & { isPartialYear: boolean };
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

export interface LoginResponse {
  user: User;
}
