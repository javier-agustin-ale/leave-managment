import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { LeaveStatus, LeaveType, Prisma, Role } from '@prisma/client';
import {
  CreateLeaveRequestDto,
  RequestableLeaveType,
} from './dto/create-leave-request.dto.js';
import { ReviewLeaveRequestDto } from './dto/review-leave-request.dto.js';
import { calculateWorkingDays } from './utils/working-days.util.js';
import {
  LeaveRequestApprovedEvent,
  LeaveRequestCreatedEvent,
  LeaveRequestRejectedEvent,
} from './events/leave-request-events.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface UserLeaveBalance {
  allowance: number;
  used: number;
  pending: number;
  available: number;
  entitlements: Record<AnnualEntitlementType, LeaveEntitlementBalance>;
}

export interface LeaveEntitlementBalance {
  allowance: number;
  used: number;
  pending: number;
  available: number;
}

type AnnualEntitlementType = 'CHILD_SICK' | 'EDUCATIONAL_LEAVE' | 'FAMILY_CARE';

type AnnualEntitlementBalances = Record<
  AnnualEntitlementType,
  LeaveEntitlementBalance
>;

const ANNUAL_ENTITLEMENT_TYPES: readonly AnnualEntitlementType[] = [
  LeaveType.CHILD_SICK,
  LeaveType.EDUCATIONAL_LEAVE,
  LeaveType.FAMILY_CARE,
];

export interface BackupReviewerOption {
  id: string;
  fullName: string;
}

type LeaveDayPart = 'FULL_DAY' | 'MORNING' | 'AFTERNOON';

interface LeavePeriod {
  startDate: Date;
  endDate: Date;
  startAfternoon: boolean;
  endMorning: boolean;
}

function partOnDate(period: LeavePeriod, date: string): LeaveDayPart {
  const startDate = period.startDate.toISOString().slice(0, 10);
  const endDate = period.endDate.toISOString().slice(0, 10);
  if (date === startDate && date === endDate) {
    return period.startAfternoon
      ? 'AFTERNOON'
      : period.endMorning
        ? 'MORNING'
        : 'FULL_DAY';
  }
  if (date === startDate && period.startAfternoon) {
    return 'AFTERNOON';
  }
  if (date === endDate && period.endMorning) {
    return 'MORNING';
  }
  return 'FULL_DAY';
}

function hasOverlappingLeaveTime(
  existing: LeavePeriod,
  requested: LeavePeriod,
): boolean {
  const existingStart = existing.startDate.toISOString().slice(0, 10);
  const existingEnd = existing.endDate.toISOString().slice(0, 10);
  const requestedStart = requested.startDate.toISOString().slice(0, 10);
  const requestedEnd = requested.endDate.toISOString().slice(0, 10);
  const overlapStart =
    existingStart > requestedStart ? existingStart : requestedStart;
  const overlapEnd = existingEnd < requestedEnd ? existingEnd : requestedEnd;
  if (overlapStart > overlapEnd) {
    return false;
  }

  const overlapDays =
    (Date.parse(`${overlapEnd}T00:00:00.000Z`) -
      Date.parse(`${overlapStart}T00:00:00.000Z`)) /
    86_400_000;
  if (overlapDays > 1) {
    return true;
  }

  const overlapDates =
    overlapStart === overlapEnd ? [overlapStart] : [overlapStart, overlapEnd];
  return overlapDates.some((date) => {
    const existingPart = partOnDate(existing, date);
    const requestedPart = partOnDate(requested, date);
    return (
      existingPart === 'FULL_DAY' ||
      requestedPart === 'FULL_DAY' ||
      existingPart === requestedPart
    );
  });
}

function calculateAnnualUsage(
  startDate: Date,
  endDate: Date,
  holidayDates: Set<string>,
  partialDays: { startAfternoon: boolean; endMorning: boolean },
): Array<{ year: number; workingDays: number }> {
  const usage: Array<{ year: number; workingDays: number }> = [];
  for (
    let year = startDate.getUTCFullYear();
    year <= endDate.getUTCFullYear();
    year += 1
  ) {
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const yearEnd = new Date(Date.UTC(year, 11, 31));
    const segmentStart = startDate > yearStart ? startDate : yearStart;
    const segmentEnd = endDate < yearEnd ? endDate : yearEnd;
    const workingDays = calculateWorkingDays(
      segmentStart,
      segmentEnd,
      holidayDates,
      {
        startAfternoon:
          segmentStart.getTime() === startDate.getTime() &&
          partialDays.startAfternoon,
        endMorning:
          segmentEnd.getTime() === endDate.getTime() && partialDays.endMorning,
      },
    );
    if (workingDays > 0) {
      usage.push({ year, workingDays });
    }
  }
  return usage;
}

@Injectable()
export class LeaveRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly holidaysService: HolidaysService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getUserBalance(
    companyId: string,
    userId: string,
    year = new Date().getUTCFullYear(),
  ): Promise<UserLeaveBalance> {
    if (!Number.isInteger(year) || year < 1) {
      throw new BadRequestException('year must be a positive integer');
    }

    const userBalanceSelect = {
      annualVacationAllowance: true,
      childCount: true,
      leaveRequests: {
        where: {
          status: { in: ['APPROVED', 'PENDING'] },
          OR: [
            {
              type: LeaveType.VACATION,
              startDate: {
                gte: new Date(Date.UTC(year, 0, 1)),
                lt: new Date(Date.UTC(year + 1, 0, 1)),
              },
            },
            {
              type: { in: [...ANNUAL_ENTITLEMENT_TYPES] },
              annualUsages: { some: { year } },
            },
          ],
        },
        select: {
          type: true,
          status: true,
          workingDays: true,
          annualUsages: {
            where: { year },
            select: { workingDays: true },
          },
        },
      },
    } satisfies Prisma.UserSelect;

    const user = await this.prisma.user.findUnique({
      where: { id: userId, companyId },
      select: userBalanceSelect,
    });

    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const vacationRequests = user.leaveRequests.filter(
      (request) => request.type === LeaveType.VACATION,
    );
    const used = vacationRequests
      .filter((request) => request.status === LeaveStatus.APPROVED)
      .reduce((total, request) => total + request.workingDays, 0);
    const pending = vacationRequests
      .filter((request) => request.status === LeaveStatus.PENDING)
      .reduce((total, request) => total + request.workingDays, 0);
    const allowance = user.annualVacationAllowance;

    return {
      allowance,
      used,
      pending,
      available: allowance - (used + pending),
      entitlements: this.calculateEntitlementBalances(
        user.childCount,
        user.leaveRequests,
      ),
    };
  }

  getMyRequests(companyId: string, userId: string) {
    return this.prisma.leaveRequest.findMany({
      where: { companyId, userId },
      include: { reviewer: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createLeaveRequest(
    companyId: string,
    userId: string,
    dto: CreateLeaveRequestDto,
  ) {
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);
    if (endDate < startDate) {
      throw new BadRequestException('endDate must be on or after startDate');
    }
    if (dto.backupTeamLeaderId) {
      await this.validateBackupTeamLeader(
        companyId,
        userId,
        dto.backupTeamLeaderId,
      );
    }

    const startAfternoon = dto.startAfternoon ?? false;
    const endMorning = dto.endMorning ?? false;
    const startDateKey = startDate.toISOString().slice(0, 10);
    const endDateKey = endDate.toISOString().slice(0, 10);
    if (startDateKey === endDateKey && startAfternoon && endMorning) {
      throw new BadRequestException(
        'A single-day leave request can select either morning or afternoon, not both',
      );
    }

    const holidayDates = new Set<string>();
    const firstYear = startDate.getUTCFullYear();
    const lastYear = endDate.getUTCFullYear();
    for (let year = firstYear; year <= lastYear; year += 1) {
      const holidays = await this.holidaysService.getPublicHolidays(
        companyId,
        year,
      );
      for (const holiday of holidays) {
        holidayDates.add(holiday.date);
      }
    }

    const annualUsages = calculateAnnualUsage(
      startDate,
      endDate,
      holidayDates,
      { startAfternoon, endMorning },
    );
    const workingDays = annualUsages.reduce(
      (total, usage) => total + usage.workingDays,
      0,
    );
    if (workingDays <= 0) {
      throw new BadRequestException(
        'Leave request must include at least one working day',
      );
    }

    const overlappingRequests = await this.prisma.leaveRequest.findMany({
      where: {
        companyId,
        userId,
        status: { in: [LeaveStatus.PENDING, LeaveStatus.APPROVED] },
        startDate: { lte: endDate },
        endDate: { gte: startDate },
      },
      select: {
        startDate: true,
        endDate: true,
        startAfternoon: true,
        endMorning: true,
      },
    });
    const requestedPeriod: LeavePeriod = {
      startDate,
      endDate,
      startAfternoon,
      endMorning,
    };
    if (
      overlappingRequests.some((request) =>
        hasOverlappingLeaveTime(request, requestedPeriod),
      )
    ) {
      throw new BadRequestException(
        'Leave request overlaps an existing pending or approved request',
      );
    }

    if (dto.type === LeaveType.VACATION) {
      const balance = await this.getUserBalance(
        companyId,
        userId,
        startDate.getUTCFullYear(),
      );
      if (workingDays > balance.available) {
        throw new BadRequestException('Insufficient vacation days available');
      }
    }
    if (this.isAnnualEntitlementType(dto.type)) {
      const balancesByYear = await this.getAnnualEntitlementBalances(
        companyId,
        userId,
        annualUsages.map((usage) => usage.year),
      );
      for (const usage of annualUsages) {
        const balance = balancesByYear.get(usage.year)?.[dto.type];
        if (!balance || usage.workingDays > balance.available) {
          throw new BadRequestException(
            `Insufficient ${this.leaveTypeLabel(dto.type)} days available for ${usage.year}`,
          );
        }
      }
    }

    const leaveRequest = await this.prisma.leaveRequest.create({
      data: {
        companyId,
        userId,
        type: dto.type,
        startDate,
        endDate,
        startAfternoon,
        endMorning,
        workingDays,
        ...(this.isAnnualEntitlementType(dto.type)
          ? { annualUsages: { create: annualUsages } }
          : {}),
        reason: dto.reason,
        ...(dto.backupTeamLeaderId
          ? { backupTeamLeaderId: dto.backupTeamLeaderId }
          : {}),
      },
    });
    this.eventEmitter.emit(
      LeaveRequestCreatedEvent.eventName,
      new LeaveRequestCreatedEvent(companyId, leaveRequest.id),
    );
    return leaveRequest;
  }

  async cancelLeaveRequest(
    companyId: string,
    requestId: string,
    userId: string,
  ) {
    const request = await this.prisma.leaveRequest.findUnique({
      where: { id: requestId, companyId },
      select: { id: true, userId: true, status: true },
    });
    if (!request) {
      throw new NotFoundException(`Leave request ${requestId} not found`);
    }
    if (request.userId !== userId) {
      throw new ForbiddenException(
        'You can only cancel your own leave requests',
      );
    }
    if (request.status !== LeaveStatus.PENDING) {
      throw new BadRequestException(
        'Only pending leave requests can be cancelled',
      );
    }

    return this.prisma.leaveRequest.update({
      where: { id: requestId, companyId },
      data: { status: LeaveStatus.CANCELLED },
    });
  }

  async getBackupReviewers(
    companyId: string,
    userId: string,
  ): Promise<BackupReviewerOption[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId, companyId },
      select: { teamLeaderId: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    return this.prisma.user.findMany({
      where: {
        companyId,
        isActive: true,
        role: Role.TEAM_LEADER,
        id: {
          notIn: [userId, ...(user.teamLeaderId ? [user.teamLeaderId] : [])],
        },
      },
      select: { id: true, fullName: true },
      orderBy: { fullName: 'asc' },
    });
  }

  getTeamPendingRequests(companyId: string, teamLeaderId: string) {
    return this.prisma.leaveRequest.findMany({
      where: {
        companyId,
        status: LeaveStatus.PENDING,
        OR: [
          { user: { is: { teamLeaderId } } },
          { backupTeamLeaderId: teamLeaderId },
        ],
      },
      include: {
        user: { select: { fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  getAdminPendingRequests(companyId: string) {
    return this.prisma.leaveRequest.findMany({
      where: {
        companyId,
        status: LeaveStatus.PENDING,
        user: { is: { role: Role.TEAM_LEADER, teamLeaderId: null } },
      },
      include: {
        user: { select: { fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  countPendingRequests(companyId: string): Promise<number> {
    return this.prisma.leaveRequest.count({
      where: { companyId, status: LeaveStatus.PENDING },
    });
  }

  async reviewLeaveRequest(
    companyId: string,
    requestId: string,
    teamLeaderId: string,
    dto: ReviewLeaveRequestDto,
  ) {
    const request = await this.prisma.leaveRequest.findUnique({
      where: { id: requestId, companyId },
      select: {
        id: true,
        status: true,
        backupTeamLeaderId: true,
        user: { select: { teamLeaderId: true } },
      },
    });
    if (!request) {
      throw new NotFoundException(`Leave request ${requestId} not found`);
    }
    if (
      request.user.teamLeaderId !== teamLeaderId &&
      request.backupTeamLeaderId !== teamLeaderId
    ) {
      throw new ForbiddenException(
        'You can only review requests assigned to you',
      );
    }
    if (request.status !== LeaveStatus.PENDING) {
      throw new BadRequestException(
        'Only pending leave requests can be reviewed',
      );
    }

    const result = await this.prisma.leaveRequest.updateMany({
      where: {
        id: requestId,
        companyId,
        status: LeaveStatus.PENDING,
        OR: [
          { user: { is: { teamLeaderId } } },
          { backupTeamLeaderId: teamLeaderId },
        ],
      },
      data: {
        status: dto.status,
        reviewerComment: dto.reviewerComment,
        reviewerId: teamLeaderId,
      },
    });
    if (result.count !== 1) {
      throw new BadRequestException(
        'Only pending leave requests can be reviewed',
      );
    }

    const reviewedRequest = await this.prisma.leaveRequest.findUnique({
      where: { id: requestId, companyId },
      include: { reviewer: { select: { id: true, fullName: true } } },
    });
    if (!reviewedRequest) {
      throw new NotFoundException(`Leave request ${requestId} not found`);
    }

    if (dto.status === LeaveStatus.APPROVED) {
      this.eventEmitter.emit(
        LeaveRequestApprovedEvent.eventName,
        new LeaveRequestApprovedEvent(companyId, requestId),
      );
    } else {
      this.eventEmitter.emit(
        LeaveRequestRejectedEvent.eventName,
        new LeaveRequestRejectedEvent(companyId, requestId),
      );
    }

    return reviewedRequest;
  }

  async reviewAdminRequest(
    companyId: string,
    requestId: string,
    adminId: string,
    dto: ReviewLeaveRequestDto,
  ) {
    const request = await this.prisma.leaveRequest.findUnique({
      where: { id: requestId, companyId },
      select: {
        id: true,
        status: true,
        user: { select: { role: true, teamLeaderId: true } },
      },
    });
    if (!request) {
      throw new NotFoundException(`Leave request ${requestId} not found`);
    }
    if (
      request.user.role !== Role.TEAM_LEADER ||
      request.user.teamLeaderId !== null
    ) {
      throw new ForbiddenException(
        'Administrators can only review requests from top-level team leaders',
      );
    }
    if (request.status !== LeaveStatus.PENDING) {
      throw new BadRequestException(
        'Only pending leave requests can be reviewed',
      );
    }

    const result = await this.prisma.leaveRequest.updateMany({
      where: {
        id: requestId,
        companyId,
        status: LeaveStatus.PENDING,
        user: { is: { role: Role.TEAM_LEADER, teamLeaderId: null } },
      },
      data: {
        status: dto.status,
        reviewerComment: dto.reviewerComment,
        reviewerId: adminId,
      },
    });
    if (result.count !== 1) {
      throw new BadRequestException(
        'Only pending leave requests can be reviewed',
      );
    }

    const reviewedRequest = await this.prisma.leaveRequest.findUnique({
      where: { id: requestId, companyId },
      include: { reviewer: { select: { id: true, fullName: true } } },
    });
    if (!reviewedRequest) {
      throw new NotFoundException(`Leave request ${requestId} not found`);
    }
    return reviewedRequest;
  }

  private async validateBackupTeamLeader(
    companyId: string,
    userId: string,
    backupTeamLeaderId: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId, companyId },
      select: { teamLeaderId: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    if (userId === backupTeamLeaderId) {
      throw new BadRequestException(
        'You cannot select yourself as an additional reviewer',
      );
    }
    if (user.teamLeaderId === backupTeamLeaderId) {
      throw new BadRequestException(
        'Backup team leader must be different from your assigned team leader',
      );
    }

    const backupTeamLeader = await this.prisma.user.findFirst({
      where: {
        id: backupTeamLeaderId,
        companyId,
        role: Role.TEAM_LEADER,
        isActive: true,
      },
      select: { id: true },
    });
    if (!backupTeamLeader) {
      throw new BadRequestException(
        'Backup reviewer must be an active team leader',
      );
    }
  }

  private calculateEntitlementBalances(
    childCount: number,
    requests: Array<{
      type: LeaveType;
      status: LeaveStatus;
      annualUsages: Array<{ workingDays: number }>;
    }>,
  ): AnnualEntitlementBalances {
    const allowances: AnnualEntitlementBalances = {
      [LeaveType.CHILD_SICK]: this.emptyBalance(childCount * 15),
      [LeaveType.EDUCATIONAL_LEAVE]: this.emptyBalance(5),
      [LeaveType.FAMILY_CARE]: this.emptyBalance(10),
    };

    for (const request of requests) {
      if (!this.isAnnualEntitlementType(request.type)) {
        continue;
      }
      const amount = request.annualUsages.reduce(
        (total, usage) => total + usage.workingDays,
        0,
      );
      allowances[request.type][
        request.status === LeaveStatus.APPROVED ? 'used' : 'pending'
      ] += amount;
    }

    for (const balance of Object.values(allowances)) {
      balance.available = balance.allowance - balance.used - balance.pending;
    }
    return allowances;
  }

  private async getAnnualEntitlementBalances(
    companyId: string,
    userId: string,
    years: number[],
  ): Promise<Map<number, AnnualEntitlementBalances>> {
    const uniqueYears = [...new Set(years)];
    const user = await this.prisma.user.findUnique({
      where: { id: userId, companyId },
      select: {
        childCount: true,
        leaveRequests: {
          where: {
            type: { in: [...ANNUAL_ENTITLEMENT_TYPES] },
            status: { in: [LeaveStatus.APPROVED, LeaveStatus.PENDING] },
            annualUsages: { some: { year: { in: uniqueYears } } },
          },
          select: {
            type: true,
            status: true,
            annualUsages: {
              where: { year: { in: uniqueYears } },
              select: { year: true, workingDays: true },
            },
          },
        },
      },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const balancesByYear = new Map<number, AnnualEntitlementBalances>();
    for (const year of uniqueYears) {
      balancesByYear.set(
        year,
        this.calculateEntitlementBalances(
          user.childCount,
          user.leaveRequests.map((request) => ({
            ...request,
            annualUsages: request.annualUsages.filter(
              (usage) => usage.year === year,
            ),
          })),
        ),
      );
    }
    return balancesByYear;
  }

  private emptyBalance(allowance: number): LeaveEntitlementBalance {
    return { allowance, used: 0, pending: 0, available: allowance };
  }

  private isAnnualEntitlementType(
    type: RequestableLeaveType | LeaveType,
  ): type is AnnualEntitlementType {
    return ANNUAL_ENTITLEMENT_TYPES.some(
      (entitlementType) => type === entitlementType,
    );
  }

  private leaveTypeLabel(type: AnnualEntitlementType): string {
    switch (type) {
      case LeaveType.CHILD_SICK:
        return 'Child Sick';
      case LeaveType.EDUCATIONAL_LEAVE:
        return 'Educational Leave';
      case LeaveType.FAMILY_CARE:
        return 'Family Care';
    }
  }
}
