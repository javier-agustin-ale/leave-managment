import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { hash } from 'bcrypt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AvailabilityStatus } from './dto/availability-query.dto.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UsersService } from './users.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

vi.mock('bcrypt', () => ({ hash: vi.fn() }));

describe('UsersService', () => {
  const companyId = 'company-id';
  const findFirst = vi.fn();
  const findMany = vi.fn();
  const create = vi.fn();
  const update = vi.fn();
  const findUnique = vi.fn();
  let usersService: UsersService;

  beforeEach(() => {
    vi.clearAllMocks();
    usersService = new UsersService({
      user: { findFirst, findMany, create, findUnique, update },
    } as unknown as PrismaService);
    vi.mocked(hash).mockImplementation(async () => 'hashed-password');
  });

  it('creates users with a generated temporary password and a hashed password', async () => {
    const user = {
      id: 'user-id',
      email: 'employee@example.com',
      fullName: 'Example Employee',
      role: Role.EMPLOYEE,
      annualVacationAllowance: 20,
      childCount: 0,
      isActive: true,
      teamLeaderId: null,
      teamLeader: null,
    };

    create.mockResolvedValue(user);

    await expect(
      usersService.create(companyId, {
        email: user.email,
        fullName: user.fullName,
        role: Role.EMPLOYEE,
      } as CreateUserDto),
    ).resolves.toEqual({
      ...user,
      temporaryPassword: 'example.employee',
    });

    expect(hash).toHaveBeenCalledWith('example.employee', 10);

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          companyId,
          password: 'hashed-password',
          mustChangePassword: true,
          childCount: 0,
        }),
        select: expect.not.objectContaining({
          password: true,
          mustChangePassword: true,
        }),
      }),
    );
  });

  it('creates and updates the administrator-managed child count', async () => {
    const user = {
      id: 'employee-id',
      childCount: 2,
    };
    create.mockResolvedValue(user);
    await usersService.create(companyId, {
      email: 'employee@example.com',
      fullName: 'Example Employee',
      role: Role.EMPLOYEE,
      childCount: 2,
    } as CreateUserDto);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ childCount: 2 }),
        select: expect.objectContaining({ childCount: true }),
      }),
    );

    findUnique.mockResolvedValue({ id: user.id });
    update.mockResolvedValue({ ...user, childCount: 3 });
    await usersService.update(companyId, user.id, {
      childCount: 3,
    } as UpdateUserDto);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ childCount: 3 }),
        select: expect.objectContaining({ childCount: true }),
      }),
    );
  });

  it('rejects assignments to an inactive or missing team leader', async () => {
    findFirst.mockResolvedValue(null);

    await expect(
      usersService.create(companyId, {
        email: 'employee@example.com',
        fullName: 'Example Employee',
        role: Role.EMPLOYEE,
        teamLeaderId: 'leader-id',
      } as CreateUserDto),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(create).not.toHaveBeenCalled();
  });

  it('does not update users belonging to another company', async () => {
    findUnique.mockResolvedValue(null);

    await expect(
      usersService.update(companyId, 'other-company-user', {
        fullName: 'Updated name',
      } as UpdateUserDto),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(findUnique).toHaveBeenCalledWith({
      where: { id: 'other-company-user', companyId },
      select: { id: true },
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('accepts only active team leaders as approvers and prevents self-assignment', async () => {
    findFirst.mockResolvedValue({ id: 'leader-id' });
    create.mockResolvedValue({
      id: 'employee-id',
      teamLeaderId: 'leader-id',
    });

    await usersService.create(companyId, {
      email: 'employee@example.com',
      fullName: 'Example Employee',
      role: Role.EMPLOYEE,
      teamLeaderId: 'leader-id',
    } as CreateUserDto);

    expect(findFirst).toHaveBeenCalledWith({
      where: {
        id: 'leader-id',
        companyId,
        isActive: true,
        role: Role.TEAM_LEADER,
      },
      select: { id: true },
    });

    await expect(
      usersService.update(companyId, 'leader-id', {
        teamLeaderId: 'leader-id',
      } as UpdateUserDto),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(update).not.toHaveBeenCalled();
  });

  it('computes and filters availability from overlapping approved leaves', async () => {
    const absentUser = {
      id: 'absent-id',
      email: 'absent@example.com',
      fullName: 'Absent Employee',
      role: Role.EMPLOYEE,
      annualVacationAllowance: 20,
      isActive: true,
      teamLeaderId: 'leader-id',
      teamLeader: { id: 'leader-id', fullName: 'Team Leader' },
      leaveRequests: [
        {
          id: 'leave-id',
          type: 'VACATION',
          startDate: new Date('2026-03-10T00:00:00.000Z'),
          endDate: new Date('2026-03-11T00:00:00.000Z'),
          startAfternoon: false,
          endMorning: false,
          workingDays: 2,
          reason: null,
          status: 'APPROVED',
        },
        {
          id: 'second-leave-id',
          type: 'SICK',
          startDate: new Date('2026-03-10T00:00:00.000Z'),
          endDate: new Date('2026-03-10T23:59:59.999Z'),
          startAfternoon: false,
          endMorning: false,
          workingDays: 1,
          reason: null,
          status: 'APPROVED',
        },
      ],
    };
    const presentUser = { ...absentUser, id: 'present-id', leaveRequests: [] };
    findMany.mockResolvedValue([absentUser, presentUser]);

    await expect(
      usersService.getAvailability(companyId, {
        startDate: '2026-03-10',
        endDate: '2026-03-10',
        status: AvailabilityStatus.ABSENT,
        teamLeaderId: 'leader-id',
      }),
    ).resolves.toEqual([
      { ...absentUser, presenceStatus: AvailabilityStatus.ABSENT },
    ]);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { companyId, isActive: true, teamLeaderId: 'leader-id' },
        select: expect.objectContaining({
          leaveRequests: {
            where: {
              status: 'APPROVED',
              startDate: { lte: new Date('2026-03-10T23:59:59.999Z') },
              endDate: { gte: new Date('2026-03-10T00:00:00.000Z') },
            },
            select: expect.any(Object),
          },
        }),
      }),
    );
  });

  it('rejects user creation when a temporary password cannot be generated', async () => {
    await expect(
      usersService.create(companyId, {
        email: 'employee@example.com',
        fullName: 'John',
        role: Role.EMPLOYEE,
      } as CreateUserDto),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(create).not.toHaveBeenCalled();
    expect(hash).not.toHaveBeenCalled();
  });
});
