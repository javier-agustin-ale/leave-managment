import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class TrustedOriginGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) {
      return true;
    }

    const trustedOrigin = this.configService.get(
      'FRONTEND_ORIGIN',
      'http://localhost:4200',
    );
    if (request.get('origin') !== trustedOrigin) {
      throw new ForbiddenException('Untrusted request origin');
    }

    return true;
  }
}
