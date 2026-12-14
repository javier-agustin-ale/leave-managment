import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { compare } from 'bcrypt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';

vi.mock('bcrypt', () => ({ compare: vi.fn() }));

describe('AuthService', () => {
  const user = {
    id: 'user-id',
    companyId: 'company-id',
    email: 'employee@example.com',
    password: 'stored-hash',
    fullName: 'Example Employee',
    role: Role.EMPLOYEE,
    teamLeaderId: null,
    annualVacationAllowance: 20,
    isActive: true,
  };
  const findUnique = vi.fn();
  const signAsync = vi.fn();
  let authService: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    authService = new AuthService(
      { user: { findUnique } } as unknown as PrismaService,
      { signAsync } as unknown as JwtService,
    );
    signAsync.mockResolvedValue('signed-token');
    vi.mocked(compare).mockResolvedValue(true);
  });

  it('returns a signed token and the public user fields', async () => {
    findUnique.mockResolvedValue(user);

    await expect(
      authService.login({
        email: user.email,
        password: 'password',
      } as LoginDto),
    ).resolves.toEqual({
      accessToken: 'signed-token',
      user: {
        id: user.id,
        companyId: user.companyId,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        teamLeaderId: user.teamLeaderId,
        annualVacationAllowance: user.annualVacationAllowance,
      },
    });
    expect(compare).toHaveBeenCalledWith('password', user.password);
    expect(signAsync).toHaveBeenCalledWith({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
  });

  it('rejects unknown users without comparing a password', async () => {
    findUnique.mockResolvedValue(null);

    await expect(
      authService.login({
        email: user.email,
        password: 'password',
      } as LoginDto),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(compare).not.toHaveBeenCalled();
  });

  it('rejects inactive users', async () => {
    findUnique.mockResolvedValue({ ...user, isActive: false });

    await expect(
      authService.login({
        email: user.email,
        password: 'password',
      } as LoginDto),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(compare).not.toHaveBeenCalled();
  });

  it('rejects an incorrect password', async () => {
    findUnique.mockResolvedValue(user);
    vi.mocked(compare).mockResolvedValue(false);

    await expect(
      authService.login({
        email: user.email,
        password: 'incorrect',
      } as LoginDto),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('returns a fresh profile without password or active-status fields', async () => {
    findUnique.mockResolvedValue(user);

    await expect(authService.getCurrentUser(user.id)).resolves.toEqual({
      id: user.id,
      companyId: user.companyId,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      teamLeaderId: user.teamLeaderId,
      annualVacationAllowance: user.annualVacationAllowance,
    });
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: user.id },
      select: {
        id: true,
        companyId: true,
        email: true,
        fullName: true,
        role: true,
        teamLeaderId: true,
        annualVacationAllowance: true,
        isActive: true,
      },
    });
  });

  it('rejects a missing or inactive user when loading the current profile', async () => {
    findUnique.mockResolvedValue(null);
    await expect(authService.getCurrentUser(user.id)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    findUnique.mockResolvedValue({ ...user, isActive: false });
    await expect(authService.getCurrentUser(user.id)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
