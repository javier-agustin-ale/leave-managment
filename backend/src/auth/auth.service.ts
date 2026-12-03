import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service.js';
import { LoginDto } from './dto/login.dto.js';
import { AuthenticatedUser } from './interfaces/authenticated-user.interface.js';

interface LoginUser extends AuthenticatedUser {
  fullName: string;
  annualVacationAllowance: number;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async login(loginDto: LoginDto): Promise<{
    accessToken: string;
    user: LoginUser;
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

    const authenticatedUser: LoginUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      teamLeaderId: user.teamLeaderId,
      annualVacationAllowance: user.annualVacationAllowance,
    };

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    return { accessToken, user: authenticatedUser };
  }
}
