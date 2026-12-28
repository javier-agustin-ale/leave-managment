import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PasswordResetRequestStatus, Prisma } from '@prisma/client';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { hash } from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';

const GENERIC_REQUEST_MESSAGE =
  'If an active account matches that email address, a password reset request has been submitted.';

export interface PasswordResetRequestedEvent {
  requestId: string;
  companyId: string;
  employeeName: string;
  employeeEmail: string;
  requestedAt: Date;
}

@Injectable()
export class PasswordResetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async requestReset(email: string): Promise<{ message: string }> {
    const normalizedEmail = email.trim().toLowerCase();

    try {
      const request = await this.prisma.$transaction(
        async (transaction) => {
          const user = await transaction.user.findFirst({
            where: {
              email: {
                equals: normalizedEmail,
                mode: 'insensitive',
              },
              isActive: true,
            },
            select: {
              id: true,
              companyId: true,
              email: true,
              fullName: true,
            },
          });

          if (!user) {
            return null;
          }

          const createdRequest = await transaction.passwordResetRequest.create({
            data: {
              companyId: user.companyId,
              userId: user.id,
            },
            select: {
              id: true,
              companyId: true,
              requestedAt: true,
            },
          });

          return {
            ...createdRequest,
            employeeName: user.fullName,
            employeeEmail: user.email,
          };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );

      if (request) {
        this.eventEmitter.emit('password-reset.requested', {
          requestId: request.id,
          companyId: request.companyId,
          employeeName: request.employeeName,
          employeeEmail: request.employeeEmail,
          requestedAt: request.requestedAt,
        } satisfies PasswordResetRequestedEvent);
      }
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        // A pending request already exists for this employee.
        return { message: GENERIC_REQUEST_MESSAGE };
      }

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        // A concurrent account update or request caused a transaction conflict.
        return { message: GENERIC_REQUEST_MESSAGE };
      }

      throw error;
    }

    return { message: GENERIC_REQUEST_MESSAGE };
  }

  async listPendingRequests(companyId: string) {
    return this.prisma.passwordResetRequest.findMany({
      where: {
        companyId,
        status: PasswordResetRequestStatus.PENDING,
        user: {
          is: { isActive: true },
        },
      },
      select: {
        id: true,
        requestedAt: true,
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
      orderBy: { requestedAt: 'asc' },
    });
  }

  async approveRequest(
    companyId: string,
    requestId: string,
    reviewerId: string,
  ): Promise<{
    message: string;
    temporaryPassword: string;
    employee: {
      id: string;
      fullName: string;
      email: string;
    };
  }> {
    const temporaryPassword = randomBytes(24).toString('base64url');
    const hashedPassword = await hash(temporaryPassword, 10);

    const employee = await this.prisma.$transaction(async (transaction) => {
      const request = await transaction.passwordResetRequest.findFirst({
        where: {
          id: requestId,
          companyId,
          status: PasswordResetRequestStatus.PENDING,
          user: {
            is: { isActive: true },
          },
        },
        select: {
          id: true,
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
        },
      });

      if (!request) {
        throw new NotFoundException(
          'Pending password reset request not found.',
        );
      }

      // Claim the request first. This prevents two administrators from
      // approving the same request concurrently.
      const claimedRequest = await transaction.passwordResetRequest.updateMany({
        where: {
          id: request.id,
          companyId,
          status: PasswordResetRequestStatus.PENDING,
          user: {
            is: { isActive: true },
          },
        },
        data: {
          status: PasswordResetRequestStatus.APPROVED,
          reviewerId,
          reviewedAt: new Date(),
        },
      });

      if (claimedRequest.count !== 1) {
        throw new ConflictException(
          'This password reset request has already been processed.',
        );
      }

      // Recheck account activation when changing the password.
      const updatedUser = await transaction.user.updateMany({
        where: {
          id: request.user.id,
          companyId,
          isActive: true,
        },
        data: {
          password: hashedPassword,
          mustChangePassword: true,
        },
      });

      if (updatedUser.count !== 1) {
        throw new ConflictException(
          'The employee account is no longer active.',
        );
      }

      return request.user;
    });

    return {
      message: 'Password reset approved successfully.',
      temporaryPassword,
      employee,
    };
  }
}
