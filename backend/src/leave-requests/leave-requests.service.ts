import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { LeaveStatus, LeaveType, Prisma, Role } from '@prisma/client';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto.js';
import { ReviewLeaveRequestDto } from './dto/review-leave-request.dto.js';
import { calculateWorkingDays } from './utils/working-days.util.js';
import { HolidaysService } from '../holidays/holidays.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface UserVacationBalance {
  allowance: number;
  used: number;
  pending: number;
  available: number;
}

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

@Injectable()
export class LeaveRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly holidaysService: HolidaysService,
  ) {}

  async getUserBalance(userId: string): Promise<UserVacationBalance> {
    const currentYear = new Date().getUTCFullYear();
    const userBalanceSelect = {
      annualVacationAllowance: true,
      leaveRequests: {
        where: {
          type: 'VACATION',
          status: { in: ['APPROVED', 'PENDING'] },
          startDate: {
            gte: new Date(Date.UTC(currentYear, 0, 1)),
            lt: new Date(Date.UTC(currentYear + 1, 0, 1)),
          },
        },
        select: {
          status: true,
          workingDays: true,
        },
      },
    } satisfies Prisma.UserSelect;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: userBalanceSelect,
    });

    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const used = user.leaveRequests
      .filter((request) => request.status === LeaveStatus.APPROVED)
      .reduce((total, request) => total + request.workingDays, 0);
    const pending = user.leaveRequests
      .filter((request) => request.status === LeaveStatus.PENDING)
      .reduce((total, request) => total + request.workingDays, 0);
    const allowance = user.annualVacationAllowance;

    return {
      allowance,
      used,
      pending,
      available: allowance - (used + pending),
    };
  }

  getMyRequests(userId: string) {
    return this.prisma.leaveRequest.findMany({
      where: { userId },
      include: { reviewer: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createLeaveRequest(userId: string, dto: CreateLeaveRequestDto) {
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);
    if (endDate < startDate) {
      throw new BadRequestException('endDate must be on or after startDate');
    }
    if (dto.backupTeamLeaderId) {
      await this.validateBackupTeamLeader(userId, dto.backupTeamLeaderId);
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
      const holidays = await this.holidaysService.getPublicHolidays(year);
      for (const holiday of holidays) {
        holidayDates.add(holiday.date);
      }
    }

    const workingDays = calculateWorkingDays(startDate, endDate, holidayDates, {
      startAfternoon,
      endMorning,
    });
    if (workingDays <= 0) {
      throw new BadRequestException(
        'Leave request must include at least one working day',
      );
    }

    const overlappingRequests = await this.prisma.leaveRequest.findMany({
      where: {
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
      const balance = await this.getUserBalance(userId);
      if (workingDays > balance.available) {
        throw new BadRequestException('Insufficient vacation days available');
      }
    }

    return this.prisma.leaveRequest.create({
      data: {
        userId,
        type: dto.type,
        startDate,
        endDate,
        startAfternoon,
        endMorning,
        workingDays,
        reason: dto.reason,
        ...(dto.backupTeamLeaderId
          ? { backupTeamLeaderId: dto.backupTeamLeaderId }
          : {}),
      },
    });
  }

  async cancelLeaveRequest(requestId: string, userId: string) {
    const request = await this.prisma.leaveRequest.findUnique({
      where: { id: requestId },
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
      where: { id: requestId },
      data: { status: LeaveStatus.CANCELLED },
    });
  }

  async getBackupReviewers(userId: string): Promise<BackupReviewerOption[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { teamLeaderId: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    return this.prisma.user.findMany({
      where: {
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

  getTeamPendingRequests(teamLeaderId: string) {
    return this.prisma.leaveRequest.findMany({
      where: {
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

  getAdminPendingRequests() {
    return this.prisma.leaveRequest.findMany({
      where: {
        status: LeaveStatus.PENDING,
        user: { is: { role: Role.TEAM_LEADER, teamLeaderId: null } },
      },
      include: {
        user: { select: { fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async reviewLeaveRequest(
    requestId: string,
    teamLeaderId: string,
    dto: ReviewLeaveRequestDto,
  ) {
    const request = await this.prisma.leaveRequest.findUnique({
      where: { id: requestId },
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
      where: { id: requestId },
      include: { reviewer: { select: { id: true, fullName: true } } },
    });
    if (!reviewedRequest) {
      throw new NotFoundException(`Leave request ${requestId} not found`);
    }
    return reviewedRequest;
  }

  async reviewAdminRequest(
    requestId: string,
    adminId: string,
    dto: ReviewLeaveRequestDto,
  ) {
    const request = await this.prisma.leaveRequest.findUnique({
      where: { id: requestId },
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
      where: { id: requestId },
      include: { reviewer: { select: { id: true, fullName: true } } },
    });
    if (!reviewedRequest) {
      throw new NotFoundException(`Leave request ${requestId} not found`);
    }
    return reviewedRequest;
  }

  private async validateBackupTeamLeader(
    userId: string,
    backupTeamLeaderId: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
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
}
