import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { compare, hash } from 'bcrypt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';

vi.mock('bcrypt', () => ({
  compare: vi.fn(),
  hash: vi.fn(),
}));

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
    mustChangePassword: true,
  };

  const findUnique = vi.fn();
  const update = vi.fn();
  const signAsync = vi.fn();

  let authService: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();

    authService = new AuthService(
      {
        user: { findUnique, update },
      } as unknown as PrismaService,
      { signAsync } as unknown as JwtService,
    );

    signAsync.mockResolvedValue('signed-token');
    vi.mocked(compare).mockResolvedValue(true as never);
    vi.mocked(hash).mockResolvedValue('new-stored-hash' as never);
  });

  describe('login', () => {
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
          mustChangePassword: user.mustChangePassword,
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
      vi.mocked(compare).mockResolvedValue(false as never);

      await expect(
        authService.login({
          email: user.email,
          password: 'incorrect',
        } as LoginDto),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe('getCurrentUser', () => {
    it('returns a fresh profile including the password-change flag', async () => {
      findUnique.mockResolvedValue(user);

      await expect(authService.getCurrentUser(user.id)).resolves.toEqual({
        id: user.id,
        companyId: user.companyId,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        teamLeaderId: user.teamLeaderId,
        annualVacationAllowance: user.annualVacationAllowance,
        mustChangePassword: user.mustChangePassword,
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
          mustChangePassword: true,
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

  describe('changePassword', () => {
    const changePasswordDto: ChangePasswordDto = {
      currentPassword: 'temporary.password',
      newPassword: 'MyNewSecurePassword123!',
    };

    it('updates the password and clears mustChangePassword', async () => {
      findUnique.mockResolvedValue(user);
      vi.mocked(compare)
        .mockResolvedValueOnce(true as never)
        .mockResolvedValueOnce(false as never);

      update.mockResolvedValue({});

      await expect(
        authService.changePassword(user.id, changePasswordDto),
      ).resolves.toEqual({
        message: 'Password changed successfully',
      });

      expect(compare).toHaveBeenNthCalledWith(
        1,
        changePasswordDto.currentPassword,
        user.password,
      );

      expect(compare).toHaveBeenNthCalledWith(
        2,
        changePasswordDto.newPassword,
        user.password,
      );

      expect(hash).toHaveBeenCalledWith(changePasswordDto.newPassword, 10);

      expect(update).toHaveBeenCalledWith({
        where: { id: user.id },
        data: {
          password: 'new-stored-hash',
          mustChangePassword: false,
        },
      });
    });

    it('rejects an incorrect current password', async () => {
      findUnique.mockResolvedValue(user);
      vi.mocked(compare).mockResolvedValue(false as never);

      await expect(
        authService.changePassword(user.id, changePasswordDto),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(hash).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    });

    it('rejects a new password that matches the current password', async () => {
      findUnique.mockResolvedValue(user);
      vi.mocked(compare)
        .mockResolvedValueOnce(true as never)
        .mockResolvedValueOnce(true as never);

      await expect(
        authService.changePassword(user.id, changePasswordDto),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(hash).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    });

    it('rejects a missing user', async () => {
      findUnique.mockResolvedValue(null);

      await expect(
        authService.changePassword(user.id, changePasswordDto),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(compare).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    });

    it('rejects an inactive user', async () => {
      findUnique.mockResolvedValue({ ...user, isActive: false });

      await expect(
        authService.changePassword(user.id, changePasswordDto),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(compare).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    });
  });
});
