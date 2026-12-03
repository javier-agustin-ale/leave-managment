import { Injectable, NotFoundException } from '@nestjs/common';
import { LeaveStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';

export interface UserVacationBalance {
  allowance: number;
  used: number;
  pending: number;
  available: number;
}

@Injectable()
export class LeaveRequestsService {
  constructor(private readonly prisma: PrismaService) {}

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
}
