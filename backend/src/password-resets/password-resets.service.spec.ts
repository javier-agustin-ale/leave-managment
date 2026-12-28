import { compare } from 'bcrypt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { PasswordResetsService } from './password-resets.service.js';

describe('PasswordResetsService', () => {
  const user = {
    id: 'employee-id',
    companyId: 'company-id',
    email: 'employee@example.com',
    fullName: 'Taylor Employee',
  };
  const requestedAt = new Date('2026-12-27T10:00:00.000Z');
  const findUser = vi.fn();
  const createRequest = vi.fn();
  const findRequest = vi.fn();
  const updateRequest = vi.fn();
  const updateUser = vi.fn();
  const emit = vi.fn();
  const transaction = {
    user: { findFirst: findUser, updateMany: updateUser },
    passwordResetRequest: {
      create: createRequest,
      findFirst: findRequest,
      updateMany: updateRequest,
    },
  };
  const prisma = {
    $transaction: vi.fn(
      async <T>(operation: (client: typeof transaction) => Promise<T>) =>
        operation(transaction),
    ),
  };
  let service: PasswordResetsService;

  beforeEach(() => {
    vi.clearAllMocks();
    findUser.mockResolvedValue(user);
    createRequest.mockResolvedValue({
      id: 'request-id',
      companyId: user.companyId,
      requestedAt,
    });
    findRequest.mockResolvedValue({
      id: 'request-id',
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
      },
    });
    updateRequest.mockResolvedValue({ count: 1 });
    updateUser.mockResolvedValue({ count: 1 });
    service = new PasswordResetsService(
      prisma as unknown as PrismaService,
      { emit } as never,
    );
  });

  it('returns a generic response and emits the request for an active account', async () => {
    await expect(
      service.requestReset(' EMPLOYEE@example.com '),
    ).resolves.toEqual({
      message:
        'If an active account matches that email address, a password reset request has been submitted.',
    });

    expect(findUser).toHaveBeenCalledWith({
      where: {
        email: { equals: 'employee@example.com', mode: 'insensitive' },
        isActive: true,
      },
      select: {
        id: true,
        companyId: true,
        email: true,
        fullName: true,
      },
    });
    expect(createRequest).toHaveBeenCalledWith({
      data: { companyId: user.companyId, userId: user.id },
      select: { id: true, companyId: true, requestedAt: true },
    });
    expect(emit).toHaveBeenCalledWith(
      'password-reset.requested',
      expect.objectContaining({
        requestId: 'request-id',
        companyId: user.companyId,
        employeeName: user.fullName,
        employeeEmail: user.email,
      }),
    );
  });

  it('generates a random password and requires the user to change it', async () => {
    const result = await service.approveRequest(
      user.companyId,
      'request-id',
      'administrator-id',
    );

    expect(result.temporaryPassword).toHaveLength(32);
    expect(result.employee).toEqual({
      id: user.id,
      fullName: user.fullName,
      email: user.email,
    });
    expect(updateRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'request-id',
          companyId: user.companyId,
          status: 'PENDING',
        }),
        data: expect.objectContaining({
          status: 'APPROVED',
          reviewerId: 'administrator-id',
        }),
      }),
    );
    const userUpdate = updateUser.mock.calls[0]?.[0];
    expect(userUpdate).toMatchObject({
      where: { id: user.id, companyId: user.companyId, isActive: true },
      data: { mustChangePassword: true },
    });
    expect(userUpdate?.data.password).not.toBe(result.temporaryPassword);
    await expect(
      compare(result.temporaryPassword, userUpdate?.data.password),
    ).resolves.toBe(true);
  });
});
