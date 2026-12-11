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

export interface LoginResponse {
  user: User;
}
