import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { hash, compare } from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service.js';
import { LoginDto } from './dto/login.dto.js';
import { AuthenticatedUserProfile } from './interfaces/authenticated-user.interface.js';
import { BadRequestException } from '@nestjs/common';
import { ChangePasswordDto } from './dto/change-password.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async login(loginDto: LoginDto): Promise<{
    accessToken: string;
    user: AuthenticatedUserProfile;
  }> {
    const user = await this.prisma.user.findUnique({
      where: { email: loginDto.email },
    });

    if (
      !user ||
      !user.isActive ||
      !(await compare(loginDto.password, user.password))
    ) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const authenticatedUser: AuthenticatedUserProfile = {
      id: user.id,
      companyId: user.companyId,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      teamLeaderId: user.teamLeaderId,
      annualVacationAllowance: user.annualVacationAllowance,
      mustChangePassword: user.mustChangePassword,
    };

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    return { accessToken, user: authenticatedUser };
  }

  async getCurrentUser(userId: string): Promise<AuthenticatedUserProfile> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        companyId: true,
        email: true,
        fullName: true,
        role: true,
        teamLeaderId: true,
        annualVacationAllowance: true,
        isActive: true,
        mustChangePassword: true,
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException();
    }

    return {
      id: user.id,
      companyId: user.companyId,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      teamLeaderId: user.teamLeaderId,
      annualVacationAllowance: user.annualVacationAllowance,
      mustChangePassword: user.mustChangePassword,
    };
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        password: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException();
    }

    const isCurrentPasswordValid = await compare(
      dto.currentPassword,
      user.password,
    );

    if (!isCurrentPasswordValid) {
      throw new BadRequestException('Current password is incorrect');
    }

    const isSamePassword = await compare(dto.newPassword, user.password);

    if (isSamePassword) {
      throw new BadRequestException(
        'Your new password must be different from your current password',
      );
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        password: await hash(dto.newPassword, 10),
        mustChangePassword: false,
      },
    });

    return { message: 'Password changed successfully' };
  }
}
