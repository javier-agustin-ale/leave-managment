import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role } from '@prisma/client';
import type { Request } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { accessTokenFromCookie, JwtStrategy } from './jwt.strategy.js';

describe('JwtStrategy', () => {
  const findUnique = vi.fn();
  let strategy: JwtStrategy;

  beforeEach(() => {
    vi.clearAllMocks();
    strategy = new JwtStrategy(
      new ConfigService({ JWT_SECRET: 'test-secret' }),
      { user: { findUnique } } as unknown as PrismaService,
    );
  });

  it('extracts only a string access token from request cookies', () => {
    expect(
      accessTokenFromCookie({
        cookies: { access_token: 'cookie-token' },
      } as Request),
    ).toBe('cookie-token');
    expect(accessTokenFromCookie({ cookies: {} } as Request)).toBeNull();
    expect(
      accessTokenFromCookie({
        cookies: { access_token: ['not-a-token'] },
      } as Request),
    ).toBeNull();
  });

  it('attaches the current active user fields from Prisma', async () => {
    findUnique.mockResolvedValue({
      id: 'user-id',
      companyId: 'company-id',
      email: 'employee@example.com',
      role: Role.EMPLOYEE,
      teamLeaderId: 'leader-id',
      isActive: true,
    });

    await expect(strategy.validate({ sub: 'user-id' })).resolves.toEqual({
      id: 'user-id',
      companyId: 'company-id',
      email: 'employee@example.com',
      role: Role.EMPLOYEE,
      teamLeaderId: 'leader-id',
    });
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: 'user-id' },
      select: {
        id: true,
        companyId: true,
        email: true,
        role: true,
        teamLeaderId: true,
        isActive: true,
      },
    });
  });

  it('rejects users that no longer exist or are inactive', async () => {
    findUnique.mockResolvedValue(null);
    await expect(
      strategy.validate({ sub: 'missing-user' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    findUnique.mockResolvedValue({
      id: 'inactive-user',
      companyId: 'company-id',
      email: 'inactive@example.com',
      role: Role.EMPLOYEE,
      teamLeaderId: null,
      isActive: false,
    });
    await expect(
      strategy.validate({ sub: 'inactive-user' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
