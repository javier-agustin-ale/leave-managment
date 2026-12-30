import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { hash } from 'bcrypt';
import {
  AvailabilityQueryDto,
  AvailabilityStatus,
} from './dto/availability-query.dto.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';

const userSelect = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  annualVacationAllowance: true,
  isActive: true,
  teamLeaderId: true,
  teamLeader: {
    select: {
      id: true,
      fullName: true,
    },
  },
} satisfies Prisma.UserSelect;

const adminUserSelect = {
  ...userSelect,
  childCount: true,
} satisfies Prisma.UserSelect;

const availabilityUserSelect = {
  ...userSelect,
  leaveRequests: {
    where: { status: 'APPROVED' as const },
    select: {
      id: true,
      type: true,
      startDate: true,
      endDate: true,
      startAfternoon: true,
      endMorning: true,
      workingDays: true,
      reason: true,
      status: true,
    },
  },
} satisfies Prisma.UserSelect;

type UserRecord = Prisma.UserGetPayload<{ select: typeof adminUserSelect }>;
type AvailabilityRecord = Prisma.UserGetPayload<{
  select: typeof availabilityUserSelect;
}>;

export type UserAvailability = Omit<AvailabilityRecord, 'leaveRequests'> & {
  leaveRequests: AvailabilityRecord['leaveRequests'];
  presenceStatus: AvailabilityStatus;
};

export type CreateUserResult = UserRecord & {
  temporaryPassword: string;
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    companyId: string,
    dto: CreateUserDto,
  ): Promise<CreateUserResult> {
    if (dto.teamLeaderId) {
      await this.validateActiveTeamLeader(companyId, dto.teamLeaderId);
    }

    const temporaryPassword = this.generateTemporaryPassword(dto.fullName);

    const createdUser = await this.prisma.user.create({
      data: {
        companyId,
        email: dto.email,
        password: await hash(temporaryPassword, 10),
        fullName: dto.fullName,
        role: dto.role,
        annualVacationAllowance: dto.annualVacationAllowance ?? 20,
        childCount: dto.childCount ?? 0,
        teamLeaderId: dto.teamLeaderId,
        mustChangePassword: true,
      },
      select: adminUserSelect,
    });

    return {
      ...createdUser,
      temporaryPassword,
    };
  }

  list(companyId: string): Promise<UserRecord[]> {
    return this.prisma.user.findMany({
      where: { companyId },
      select: adminUserSelect,
      orderBy: { fullName: 'asc' },
    });
  }

  async update(
    companyId: string,
    id: string,
    dto: UpdateUserDto,
  ): Promise<UserRecord> {
    if (dto.teamLeaderId) {
      await this.validateActiveTeamLeader(companyId, dto.teamLeaderId, id);
    }

    await this.ensureUserExists(companyId, id);

    return this.prisma.user.update({
      where: { id, companyId },
      data: {
        fullName: dto.fullName,
        role: dto.role,
        annualVacationAllowance: dto.annualVacationAllowance,
        childCount: dto.childCount,
        teamLeaderId: dto.teamLeaderId,
        isActive: dto.isActive,
      },
      select: adminUserSelect,
    });
  }

  async deactivate(companyId: string, id: string): Promise<UserRecord> {
    await this.ensureUserExists(companyId, id);

    return this.prisma.user.update({
      where: { id, companyId },
      data: { isActive: false },
      select: adminUserSelect,
    });
  }

  async getAvailability(
    companyId: string,
    query: AvailabilityQueryDto,
  ): Promise<UserAvailability[]> {
    const today = new Date().toISOString().slice(0, 10);
    const rawStartDate = query.startDate ?? today;
    const rawEndDate = query.endDate ?? today;
    const startDate = new Date(rawStartDate);
    const endDate = new Date(
      /^\d{4}-\d{2}-\d{2}$/.test(rawEndDate)
        ? `${rawEndDate}T23:59:59.999Z`
        : rawEndDate,
    );

    if (startDate > endDate) {
      throw new BadRequestException('startDate must be on or before endDate');
    }

    const users = await this.prisma.user.findMany({
      where: {
        companyId,
        isActive: true,
        ...(query.teamLeaderId ? { teamLeaderId: query.teamLeaderId } : {}),
      },
      select: {
        ...availabilityUserSelect,
        leaveRequests: {
          ...availabilityUserSelect.leaveRequests,
          where: {
            status: 'APPROVED',
            startDate: { lte: endDate },
            endDate: { gte: startDate },
          },
        },
      },
      orderBy: { fullName: 'asc' },
    });

    return users
      .map((user) => ({
        ...user,
        presenceStatus:
          user.leaveRequests.length > 0
            ? AvailabilityStatus.ABSENT
            : AvailabilityStatus.PRESENT,
      }))
      .filter((user) => !query.status || user.presenceStatus === query.status);
  }

  private async validateActiveTeamLeader(
    companyId: string,
    id: string,
    userId?: string,
  ): Promise<void> {
    if (userId === id) {
      throw new BadRequestException('A user cannot be their own team leader');
    }

    const teamLeader = await this.prisma.user.findFirst({
      where: { id, companyId, isActive: true, role: Role.TEAM_LEADER },
      select: { id: true },
    });

    if (!teamLeader) {
      throw new NotFoundException('Active team leader not found');
    }
  }

  private async ensureUserExists(companyId: string, id: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id, companyId },
      select: { id: true },
    });

    if (!user) {
      throw new NotFoundException(`User ${id} not found`);
    }
  }

  private generateTemporaryPassword(fullName: string): string {
    const nameParts = fullName.trim().split(/\s+/);

    if (nameParts.length < 2) {
      throw new BadRequestException(
        'Full name must contain at least a first name and a last name',
      );
    }

    const normalizeName = (name: string): string =>
      name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ß/g, 'ss')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

    const firstName = normalizeName(nameParts[0]);
    const lastName = normalizeName(nameParts[nameParts.length - 1]);

    if (!firstName || !lastName) {
      throw new BadRequestException(
        'Could not generate a temporary password from the provided name',
      );
    }

    return `${firstName}.${lastName}`;
  }
}
